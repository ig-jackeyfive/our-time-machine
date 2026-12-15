import Fastify, { type FastifyRequest } from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { unlink, stat } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { openDatabase } from './db.js'

export interface Config {
  dataDir: string; publicBase: string; webOrigin: string; production: boolean;
  mediaSecret: string; devKey?: string; appId?: string; appSecret?: string;
  exchangeCode?: (code: string) => Promise<string>;
}
type Row = Record<string, any>
type PostInput = {
  content: string
  happenedOn: string
  mediaIds?: string[]
  location?: { name: string; address?: string } | null
}
export const MAX_PHOTO_BYTES = 200 * 1024 * 1024
const PHOTO_TOO_LARGE = '单张原图不能超过 200 MB，请选择其他照片'
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const now = () => new Date().toISOString()
const fail = (statusCode: number, message: string): never => { throw Object.assign(new Error(message), { statusCode }) }
function same(a: string, b: string) { const aa=Buffer.from(a), bb=Buffer.from(b); return aa.length === bb.length && timingSafeEqual(aa, bb) }
function string(value: unknown, max: number, label: string, required = true) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) return fail(400, `${label}格式不正确`)
  return value.trim()
}
function date(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fail(400, '请选择有效日期')
  const parsed = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) return fail(400, '请选择有效日期')
  return value
}
function postInput(body: PostInput) {
  const content = string(body?.content, 2000, '文字', false)
  const happenedOn = date(body?.happenedOn)
  const { mediaIds = [], location } = body
  if (!Array.isArray(mediaIds) || mediaIds.length > 9 || new Set(mediaIds).size !== mediaIds.length || mediaIds.some(id => typeof id !== 'string')) return fail(400, '每条动态最多可添加 9 张不同照片')
  const locationName = location == null ? null : string(location.name, 100, '地点名称')
  const locationAddress = location?.address === undefined ? null : string(location.address, 240, '详细地址', false)
  if (!content && !mediaIds.length && !locationName) return fail(400, '请填写文字、添加照片或选择位置')
  return { content, happenedOn, mediaIds, locationName, locationAddress }
}

export async function buildApp(config: Config) {
  if (config.production && (config.mediaSecret.length < 32 || !config.appId || !config.appSecret || !config.publicBase.startsWith('https://'))) throw new Error('生产环境需要微信配置、HTTPS 地址和至少 32 字符的 MEDIA_SECRET')
  const db = openDatabase(config.dataDir)
  const app = Fastify({ bodyLimit: 64 * 1024, requestTimeout: 600_000, logger: false })
  await app.register(cors, { origin: config.webOrigin, methods: ['GET','POST','PUT','DELETE'], allowedHeaders: ['Authorization','Content-Type','X-Dev-Key'] })
  await app.register(multipart, { limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0 } })
  app.addHook('onClose', async () => { db.close() })
  app.addHook('onSend', async (_req, reply) => { reply.header('Cache-Control', 'no-store').header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer') })
  app.setErrorHandler((caught, _req, reply) => {
    const error = caught as { statusCode?: number; message?: string; code?: string }
    if (error.code === 'FST_REQ_FILE_TOO_LARGE') {
      return reply.code(413).send({ message: PHOTO_TOO_LARGE })
    }
    const status = error.statusCode && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500
    reply.code(status).send({ message: status === 500 ? '暂时无法完成，请稍后重试' : error.message })
  })
  // Bound in-memory rate limiter; the application runs as one process for one couple.
  const attempts = new Map<string, { count: number; until: number }>()
  app.addHook('onRequest', async (req) => {
    if (req.method === 'GET' || req.method === 'OPTIONS') return
    const time = Date.now()
    if (attempts.size > 1000) for (const [key, value] of attempts) if (value.until < time) attempts.delete(key)
    if (attempts.size > 10000) return fail(429, '请稍后再试')
    const key = `${req.ip}:${req.url.split('?')[0]}`
    const state = attempts.get(key)
    if (!state || state.until < time) attempts.set(key, { count: 1, until: time + 60000 })
    else if (++state.count > 40) fail(429, '操作有点频繁，请稍后再试')
  })
  const one = (sql: string, ...args: any[]): Row | undefined => db.prepare(sql).get(...args)
  const all = (sql: string, ...args: any[]): Row[] => db.prepare(sql).all(...args)
  const run = (sql: string, ...args: any[]) => db.prepare(sql).run(...args)
  function transaction<T>(fn: () => T) {
    db.exec('BEGIN IMMEDIATE')
    try { const result = fn(); db.exec('COMMIT'); return result } catch (e) { db.exec('ROLLBACK'); throw e }
  }
  function user(req: FastifyRequest) {
    const token = req.headers.authorization?.replace(/^Bearer /, '') || ''
    const row = one('SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.hash=? AND sessions.expires>?', hash(token), Date.now())
    return row ?? fail(401, '请重新登录')
  }
  function member(req: FastifyRequest): Row & { roomId: string } {
    const u = user(req)
    const m = one('SELECT room_id FROM members WHERE user_id=?', u.id)
    if (!m) return fail(403, '请先创建或加入你们的空间')
    return { ...u, roomId: m.room_id }
  }
  function person(row: Row, viewerId: string) {
    let avatarUrl: string | null = null
    if (row.avatar_id) {
      const expires = Date.now() + 3600000
      const sig = createHmac('sha256', config.mediaSecret).update(`avatar:${row.id}:${row.avatar_id}:${viewerId}:${expires}`).digest('hex')
      avatarUrl = `${config.publicBase}/api/avatars/${row.id}/${row.avatar_id}?u=${viewerId}&e=${expires}&s=${sig}`
    }
    return { id: row.id, name: row.name, avatarUrl }
  }
  function roomFor(userId: string) {
    const room = one('SELECT rooms.* FROM rooms JOIN members ON members.room_id=rooms.id WHERE members.user_id=?', userId)
    if (!room) return null
    return { id: room.id, name: room.name, members: all('SELECT users.* FROM users JOIN members ON members.user_id=users.id WHERE members.room_id=?', room.id).map(m => person(m, userId)) }
  }
  function login(openid: string, initialName = '时光旅人') {
    let u = one('SELECT * FROM users WHERE openid=?', openid)
    if (!u) { const id = randomUUID(); run('INSERT INTO users(id,openid,name,created_at) VALUES(?,?,?,?)', id, openid, initialName, now()); u = one('SELECT * FROM users WHERE id=?', id)! }
    const token = randomBytes(32).toString('hex')
    run('DELETE FROM sessions WHERE expires<?', Date.now())
    run('INSERT INTO sessions VALUES(?,?,?)', hash(token), u.id, Date.now() + 30 * 86400000)
    return { token, user: person(u, u.id), room: roomFor(u.id) }
  }
  function postFor(id: string, roomId: string) { return one('SELECT * FROM posts WHERE id=? AND room_id=? AND deleted_at IS NULL', id, roomId) ?? fail(404, '这条动态不存在或已删除') }
  function savePostMedia(postId: string, userId: string, roomId: string, mediaIds: string[]) {
    for (const id of mediaIds) {
      if (!one('SELECT id FROM media WHERE id=? AND user_id=? AND room_id=? AND removed_at IS NULL AND (post_id IS NULL OR post_id=?)', id, userId, roomId, postId)) return fail(400, '照片不可用，请重新选择')
    }
    const removedAt = now()
    for (const { id } of all('SELECT id FROM media WHERE post_id=?', postId)) {
      if (!mediaIds.includes(id)) run('UPDATE media SET post_id=NULL,removed_at=? WHERE id=?', removedAt, id)
    }
    mediaIds.forEach((id, position) => run('UPDATE media SET post_id=?,position=? WHERE id=?', postId, position, id))
  }
  function mediaUrl(id: string, userId: string, variant: string) {
    const expires = Date.now() + 3600000
    const sig = createHmac('sha256', config.mediaSecret).update(`${id}:${userId}:${variant}:${expires}`).digest('hex')
    return `${config.publicBase}/api/media/${id}/${variant}?u=${userId}&e=${expires}&s=${sig}`
  }
  function serialize(p: Row, userId: string) {
    return { id: p.id, seq: p.seq, content: p.content, happenedOn: p.happened_on, createdAt: p.created_at,
      location: p.location_name ? { name: p.location_name, address: p.location_address ?? '' } : null,
      author: person(one('SELECT * FROM users WHERE id=?', p.user_id)!, userId),
      images: all('SELECT * FROM media WHERE post_id=? ORDER BY position', p.id).map(m => ({ id: m.id, width: m.width, height: m.height, originalPreserved: Boolean(m.original_preserved), byteSize: m.byte_size, url: mediaUrl(m.id, userId, 'full'), thumbnail: mediaUrl(m.id, userId, 'thumb') })),
      likes: all('SELECT users.* FROM likes JOIN users ON users.id=likes.user_id WHERE post_id=?', p.id).map(u => person(u, userId)),
      comments: all('SELECT comments.*,users.name,users.avatar_id FROM comments JOIN users ON users.id=comments.user_id WHERE post_id=? ORDER BY seq', p.id).map(c => ({ id: c.id, content: c.content, createdAt: c.created_at, author: person({ id: c.user_id, name: c.name, avatar_id: c.avatar_id }, userId) })) }
  }
  app.get('/api/health', async () => ({ ok: true }))
  app.post<{ Body: { code: string } }>('/api/auth/wechat', async req => {
    const code = string(req.body?.code, 256, '登录凭证')
    let openid: string
    if (config.exchangeCode) openid = await config.exchangeCode(code)
    else {
      if (!config.appId || !config.appSecret) return fail(503, '服务端尚未配置微信登录')
      const query = new URLSearchParams({ appid: config.appId, secret: config.appSecret, js_code: code, grant_type: 'authorization_code' })
      const res = await fetch(`https://api.weixin.qq.com/sns/jscode2session?${query}`, { signal: AbortSignal.timeout(10000) })
      const data = await res.json() as { openid?: string; errcode?: number }
      if (!res.ok || !data.openid || data.errcode) return fail(401, '微信登录未成功，请重试')
      openid = data.openid
    }
    return login(openid)
  })
  if (!config.production && config.devKey) app.post<{ Body: { identity: string } }>('/api/auth/dev', async req => {
    if (!same(String(req.headers['x-dev-key'] || ''), config.devKey!)) return fail(403, '本地调试凭证不正确')
    const identity = string(req.body?.identity, 32, '调试身份')
    if (!['alice','bob','outsider'].includes(identity)) return fail(400, '未知调试身份')
    return login(`dev:${identity}`, identity === 'alice' ? '小南' : identity === 'bob' ? '阿北' : '访客')
  })
  app.get('/api/me', async req => { const u = user(req); return { user: person(u, u.id), room: roomFor(u.id) } })
  app.post('/api/logout', async req => { user(req); run('DELETE FROM sessions WHERE hash=?', hash(req.headers.authorization!.replace(/^Bearer /, ''))); return { ok: true } })
  app.put<{ Body: { name: string } }>('/api/me', async req => { const u = user(req); run('UPDATE users SET name=? WHERE id=?', string(req.body?.name, 24, '昵称'), u.id); return { ok: true } })
  app.post('/api/me/avatar', async req => {
    const u = user(req)
    const file = await req.file()
    if (!file) return fail(400, '请选择头像')
    const id = randomUUID()
    const original = join(config.dataDir, 'avatars', `${id}.original`)
    const thumbnail = join(config.dataDir, 'avatars', `${id}.jpg`)
    try {
      await pipeline(file.file, createWriteStream(original, { flags: 'wx' }))
      if (file.file.truncated) return fail(413, PHOTO_TOO_LARGE)
      const input = sharp(original, { limitInputPixels: 100_000_000, animated: false })
      const info = await input.metadata()
      if (!['jpeg', 'png', 'webp'].includes(info.format || '')) return fail(400, '头像支持 JPG、PNG、WebP 图片')
      // Keep the uploaded source; crop only the separate avatar used for display.
      await input.rotate().resize(384, 384, { fit: 'cover' }).jpeg({ quality: 85 }).toFile(thumbnail)
    } catch (e) {
      await Promise.allSettled([unlink(original), unlink(thumbnail)])
      if ((e as any).statusCode) throw e
      return fail(400, '无法读取头像，请选择完整的 JPG、PNG 或 WebP 图片，最多 1 亿像素')
    }
    let previous: string | null
    try {
      previous = one('SELECT avatar_id FROM users WHERE id=?', u.id)!.avatar_id
      run('UPDATE users SET avatar_id=? WHERE id=?', id, u.id)
    } catch (e) { await Promise.allSettled([unlink(original), unlink(thumbnail)]); throw e }
    if (previous) await Promise.allSettled([
      unlink(join(config.dataDir, 'avatars', `${previous}.original`)),
      unlink(join(config.dataDir, 'avatars', `${previous}.jpg`)),
    ])
    return person(one('SELECT * FROM users WHERE id=?', u.id)!, u.id)
  })
  app.get<{ Params: { userId: string; id: string }; Querystring: { u: string; e: string; s: string } }>('/api/avatars/:userId/:id', async (req, reply) => {
    const { userId, id } = req.params; const { u, e, s } = req.query
    if (!u || !e || !s || !Number.isFinite(Number(e)) || Number(e) < Date.now()) return fail(403, '头像链接已过期，请刷新')
    const expected = createHmac('sha256', config.mediaSecret).update(`avatar:${userId}:${id}:${u}:${e}`).digest('hex')
    if (!same(expected, s)) return fail(403, '无效头像链接')
    const owner = one('SELECT * FROM users WHERE id=? AND avatar_id=?', userId, id)
    const shared = u === userId || one('SELECT 1 FROM members a JOIN members b ON a.room_id=b.room_id WHERE a.user_id=? AND b.user_id=?', u, userId)
    if (!owner || !shared) return fail(404, '头像不存在')
    return reply.type('image/jpeg').send(createReadStream(join(config.dataDir, 'avatars', `${owner.avatar_id}.jpg`)))
  })
  app.post('/api/rooms', async req => {
    const u = user(req)
    return transaction(() => {
      if (roomFor(u.id)) return fail(409, '你已经有一个空间了')
      const id = randomUUID(); run('INSERT INTO rooms VALUES(?,?,?)', id, '我们的时光机', now()); run('INSERT INTO members VALUES(?,?)', u.id, id)
      return roomFor(u.id)
    })
  })
  app.post('/api/invites', async req => {
    const u = member(req)
    if (Number(one('SELECT COUNT(*) AS n FROM members WHERE room_id=?', u.roomId)!.n) >= 2) return fail(409, '空间已经有两位成员')
    const code = randomBytes(8).toString('hex'); const expires = Date.now() + 86400000
    transaction(() => { run('DELETE FROM invites WHERE room_id=? OR expires<?', u.roomId, Date.now()); run('INSERT INTO invites VALUES(?,?,?)', hash(code), u.roomId, expires) })
    return { code, expires }
  })
  app.post<{ Body: { code: string } }>('/api/rooms/join', async req => {
    const u = user(req); const code = string(req.body?.code, 32, '邀请码').toLowerCase()
    return transaction(() => {
      if (roomFor(u.id)) return fail(409, '你已经加入了一个空间')
      const invite = one('SELECT * FROM invites WHERE hash=? AND expires>?', hash(code), Date.now())
      if (!invite) return fail(400, '邀请码已失效或不正确')
      if (Number(one('SELECT COUNT(*) AS n FROM members WHERE room_id=?', invite.room_id)!.n) >= 2) return fail(409, '空间已经满员')
      run('INSERT INTO members VALUES(?,?)', u.id, invite.room_id); run('DELETE FROM invites WHERE room_id=?', invite.room_id)
      return roomFor(u.id)
    })
  })
  app.post('/api/media', async req => {
    const u = member(req)
    const file = await req.file()
    if (!file) return fail(400, '请选择照片')
    const id = randomUUID(); const full = join(config.dataDir, 'media', `${id}.original`); const thumb = join(config.dataDir, 'media', `${id}-thumb.jpg`)
    try {
      // Stream unchanged bytes to disk; only the separate thumbnail is re-encoded.
      await pipeline(file.file, createWriteStream(full, { flags: 'wx' }))
      if (file.file.truncated) return fail(413, PHOTO_TOO_LARGE)
      const byteSize = (await stat(full)).size
      const input = sharp(full, { limitInputPixels: 100_000_000, animated: false })
      const info = await input.metadata()
      const formats: Record<string, { mime: string; ext: string }> = {
        jpeg: { mime: 'image/jpeg', ext: 'jpg' }, png: { mime: 'image/png', ext: 'png' }, webp: { mime: 'image/webp', ext: 'webp' },
      }
      const format = formats[info.format || '']
      if (!format) return fail(400, '当前支持 JPG、PNG、WebP 原图；其他格式暂不支持，不会自动转换原文件')
      await input.rotate().resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toFile(thumb)
      const rotated = [5,6,7,8].includes(info.orientation || 1)
      const width = rotated ? info.height! : info.width!, height = rotated ? info.width! : info.height!
      run('INSERT INTO media(id,room_id,user_id,width,height,created_at,original_preserved,mime_type,original_ext,byte_size) VALUES(?,?,?,?,?,?,?,?,?,?)', id, u.roomId, u.id, width, height, now(), 1, format.mime, format.ext, byteSize)
      return { id, url: mediaUrl(id, u.id, 'full'), thumbnail: mediaUrl(id, u.id, 'thumb'), width, height, originalPreserved: true, byteSize }
    } catch (e) {
      await Promise.allSettled([unlink(full), unlink(thumb)])
      if ((e as any).statusCode) throw e
      return fail(400, '无法生成缩略图，请检查照片格式与完整性；支持 JPG、PNG、WebP，最多 1 亿像素')
    }
  })
  app.get<{ Params: { id: string; variant: string }; Querystring: { u: string; e: string; s: string } }>('/api/media/:id/:variant', async (req, reply) => {
    const { id, variant } = req.params; const { u, e, s } = req.query
    if (!['full','thumb'].includes(variant) || !u || !e || !s || !Number.isFinite(Number(e)) || Number(e) < Date.now()) return fail(403, '照片链接已过期，请刷新')
    const expected = createHmac('sha256', config.mediaSecret).update(`${id}:${u}:${variant}:${e}`).digest('hex')
    if (!same(expected, s)) return fail(403, '无效照片链接')
    const m = one('SELECT media.* FROM media JOIN members ON members.room_id=media.room_id WHERE media.id=? AND members.user_id=?', id, u)
    if (!m || m.removed_at || (!m.post_id && m.user_id !== u)) return fail(404, '照片不存在')
    if (m.post_id && !one('SELECT id FROM posts WHERE id=? AND deleted_at IS NULL', m.post_id)) return fail(404, '照片已删除')
    const filename = variant === 'thumb' ? `${m.id}-thumb.jpg` : `${m.id}.${m.original_preserved ? 'original' : 'jpg'}`
    const mime = variant === 'thumb' ? 'image/jpeg' : m.mime_type
    reply.header('Content-Disposition', `inline; filename="${m.id}.${variant === 'thumb' ? 'jpg' : m.original_ext}"`)
    return reply.type(mime).send(createReadStream(join(config.dataDir, 'media', filename)))
  })
  app.get<{ Querystring: { before?: string } }>('/api/posts', async req => {
    const u = member(req); const before = req.query.before ? Number(req.query.before) : Number.MAX_SAFE_INTEGER
    if (!Number.isSafeInteger(before) || before <= 0) return fail(400, '分页参数不正确')
    const rows = all('SELECT * FROM posts WHERE room_id=? AND deleted_at IS NULL AND seq<? ORDER BY seq DESC LIMIT 21', u.roomId, before)
    return { posts: rows.slice(0,20).map(p => serialize(p, u.id)), next: rows.length > 20 ? rows[19].seq : null,
      stats: one('SELECT COUNT(*) AS posts, (SELECT COUNT(*) FROM media JOIN posts p ON p.id=media.post_id WHERE p.room_id=? AND p.deleted_at IS NULL) AS photos FROM posts WHERE room_id=? AND deleted_at IS NULL', u.roomId, u.roomId) }
  })
  app.post<{ Body: PostInput & { clientId: string } }>('/api/posts', async req => {
    const u = member(req); const b = req.body
    const { content, happenedOn, mediaIds, locationName, locationAddress } = postInput(b)
    const clientId = string(b.clientId, 100, '请求标识')
    return transaction(() => {
      const previous = one('SELECT * FROM posts WHERE user_id=? AND client_id=?', u.id, clientId)
      if (previous) { if (previous.deleted_at) return fail(409, '这条动态已经删除'); return serialize(previous, u.id) }
      const id = randomUUID()
      run('INSERT INTO posts(id,room_id,user_id,content,happened_on,created_at,client_id,location_name,location_address) VALUES(?,?,?,?,?,?,?,?,?)', id, u.roomId, u.id, content, happenedOn, now(), clientId, locationName, locationAddress)
      savePostMedia(id, u.id, u.roomId, mediaIds)
      return serialize(postFor(id, u.roomId), u.id)
    })
  })
  app.put<{ Params: { id: string }; Body: PostInput }>('/api/posts/:id', async req => {
    const u = member(req)
    return transaction(() => {
      const post = postFor(req.params.id, u.roomId)
      if (post.user_id !== u.id) return fail(403, '只能编辑自己发布的动态')
      const { content, happenedOn, mediaIds, locationName, locationAddress } = postInput(req.body)
      savePostMedia(post.id, u.id, u.roomId, mediaIds)
      run('UPDATE posts SET content=?,happened_on=?,location_name=?,location_address=? WHERE id=?', content, happenedOn, locationName, locationAddress, post.id)
      return serialize(postFor(post.id, u.roomId), u.id)
    })
  })
  app.delete<{ Params: { id: string } }>('/api/posts/:id', async req => {
    const u = member(req); const p = postFor(req.params.id, u.roomId)
    if (p.user_id !== u.id) return fail(403, '只能删除自己发布的动态')
    run('UPDATE posts SET deleted_at=? WHERE id=?', now(), p.id); return { ok: true }
  })
  app.post<{ Params: { id: string }; Body: { liked: boolean } }>('/api/posts/:id/like', async req => {
    const u = member(req); const p = postFor(req.params.id, u.roomId)
    if (typeof req.body?.liked !== 'boolean') return fail(400, '点赞状态不正确')
    if (req.body.liked) run('INSERT OR IGNORE INTO likes VALUES(?,?)', p.id, u.id)
    else run('DELETE FROM likes WHERE post_id=? AND user_id=?', p.id, u.id)
    return serialize(p, u.id)
  })
  app.post<{ Params: { id: string }; Body: { content: string; clientId: string } }>('/api/posts/:id/comments', async req => {
    const u = member(req); const p = postFor(req.params.id, u.roomId); const content = string(req.body?.content, 500, '评论'); const clientId = string(req.body?.clientId, 100, '请求标识')
    const previous = one('SELECT * FROM comments WHERE user_id=? AND client_id=?', u.id, clientId)
    if (previous && previous.post_id !== p.id) return fail(409, '评论标识已使用')
    if (!previous) {
      if (Number(one('SELECT COUNT(*) AS n FROM comments WHERE post_id=?', p.id)!.n) >= 200) return fail(400, '这条动态已有 200 条评论')
      run('INSERT INTO comments(id,post_id,user_id,content,created_at,client_id) VALUES(?,?,?,?,?,?)', randomUUID(), p.id, u.id, content, now(), clientId)
    }
    return serialize(p, u.id)
  })
  app.delete<{ Params: { id: string } }>('/api/comments/:id', async req => {
    const u = member(req); const c = one('SELECT comments.* FROM comments JOIN posts ON posts.id=comments.post_id WHERE comments.id=? AND posts.room_id=? AND posts.deleted_at IS NULL', req.params.id, u.roomId)
    if (!c) return fail(404, '评论不存在')
    if (c.user_id !== u.id) return fail(403, '只能删除自己的评论')
    run('DELETE FROM comments WHERE id=?', c.id); return { ok: true }
  })
  return app
}
