import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { createHash, createHmac } from 'node:crypto'
import { Readable } from 'node:stream'
import { buildApp, MAX_PHOTO_BYTES, type Config } from '../src/app.js'

async function fixture(t: any, options: Partial<Config> = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'time-machine-test-'))
  const config: Config = { dataDir, publicBase:'http://localhost', webOrigin:'http://localhost', production:false, mediaSecret:'test-secret-abcdefghijklmnopqrstuvwxyz', devKey:'test', ...options }
  const app = await buildApp(config)
  t.after(async () => { await app.close(); await rm(dataDir, { recursive:true, force:true }) })
  const login = async (identity: string) => {
    const response = await app.inject({ method:'POST',url:'/api/auth/dev',headers:{'x-dev-key':'test'},payload:{identity} })
    assert.equal(response.statusCode,200); return response.json()
  }
  const call = (who: any, method: any, url: string, payload?: any) => app.inject({ method,url,headers:{authorization:`Bearer ${who.token}`},payload })
  const alice = await login('alice'), bob = await login('bob'), outsider = await login('outsider')
  assert.equal((await call(alice,'POST','/api/rooms')).statusCode,200)
  const code = (await call(alice,'POST','/api/invites')).json().code
  assert.equal((await call(bob,'POST','/api/rooms/join',{code})).statusCode,200)
  await call(outsider,'POST','/api/rooms')
  async function media(who = alice, data?: Buffer) {
    const photo = data || await sharp({create:{width:24,height:32,channels:3,background:'#b5c8e7'}}).png().toBuffer()
    const boundary = 'testboundary987'
    const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n`),photo,Buffer.from(`\r\n--${boundary}--\r\n`)])
    return app.inject({ method:'POST',url:'/api/media',headers:{authorization:`Bearer ${who.token}`,'content-type':`multipart/form-data; boundary=${boundary}`},payload:body })
  }
  async function post(who=alice, clientId='post-one') {
    const image = await media(who); assert.equal(image.statusCode,200,image.body)
    const payload = { content:'今天的晚风',happenedOn:'2026-11-09',mediaIds:[image.json().id],clientId }
    const response = await call(who,'POST','/api/posts',payload); assert.equal(response.statusCode,200,response.body)
    return { result:response.json(),payload }
  }
  return { app,call,alice,bob,outsider,media,post,config,login,code }
}

test('200 MiB originals survive byte-for-byte; larger files are rejected and cleaned up',async t=>{
  const f=await fixture(t)
  assert.equal(MAX_PHOTO_BYTES,200*1024*1024)
  const address=await f.app.listen({host:'127.0.0.1',port:0})
  const seed=await sharp({create:{width:24,height:32,channels:3,background:'#b5c8e7'}}).png().toBuffer()
  const chunk=Buffer.alloc(64*1024,0)
  async function send(size:number) {
    const boundary='stream-boundary-123'
    async function* body() {
      yield Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n`)
      yield seed
      for(let remaining=size-seed.length;remaining>0;remaining-=chunk.length) yield chunk.subarray(0,Math.min(remaining,chunk.length))
      yield Buffer.from(`\r\n--${boundary}--\r\n`)
    }
    return fetch(`${address}/api/media`,{method:'POST',headers:{authorization:`Bearer ${f.alice.token}`,'content-type':`multipart/form-data; boundary=${boundary}`},body:Readable.from(body()),duplex:'half'} as any)
  }
  const accepted=await send(MAX_PHOTO_BYTES)
  assert.equal(accepted.status,200)
  const photo=await accepted.json() as any
  assert.equal(photo.byteSize,MAX_PHOTO_BYTES)
  assert.equal(photo.originalPreserved,true)
  const url=new URL(photo.url)
  const original=await fetch(address+url.pathname+url.search)
  assert.equal(original.headers.get('content-type'),'image/png')
  const actual=createHash('sha256')
  for await(const piece of original.body! as any) actual.update(piece)
  const expected=createHash('sha256').update(seed)
  for(let remaining=MAX_PHOTO_BYTES-seed.length;remaining>0;remaining-=chunk.length) expected.update(chunk.subarray(0,Math.min(remaining,chunk.length)))
  assert.equal(actual.digest('hex'),expected.digest('hex'))
  const response=await send(MAX_PHOTO_BYTES+1)
  assert.equal(response.status,413)
  assert.equal((await response.json() as any).message,'单张原图不能超过 200 MB，请选择其他照片')
  assert.equal((await readdir(join(f.config.dataDir,'media'))).length,2)
  assert.equal((await f.call(f.alice,'GET','/api/posts')).json().stats.photos,0)
})

test('JPEG metadata and pixels are kept in original while thumbnail is separate and oriented',async t=>{
  const f=await fixture(t)
  const source=await sharp({create:{width:1000,height:600,channels:3,background:'#234567'}}).jpeg({quality:95}).withMetadata({orientation:6}).toBuffer()
  const response=await f.media(f.alice,source)
  assert.equal(response.statusCode,200,response.body)
  const photo=response.json()
  const url=new URL(photo.url),thumb=new URL(photo.thumbnail)
  const original=await f.app.inject(url.pathname+url.search)
  assert.deepEqual(original.rawPayload,source)
  assert.equal((await sharp(original.rawPayload).metadata()).orientation,6)
  const small=await f.app.inject(thumb.pathname+thumb.search)
  const info=await sharp(small.rawPayload).metadata()
  assert.equal(info.format,'jpeg');assert.equal(info.width,432);assert.equal(info.height,720)
  assert.equal(info.exif,undefined)
  assert.equal(photo.width,600);assert.equal(photo.height,1000)
})

test('two members share photos, comments and idempotent likes; a stranger sees no records',async t=>{
  const f=await fixture(t); const { result }=await f.post()
  const feed=(await f.call(f.bob,'GET','/api/posts')).json()
  assert.equal(feed.posts[0].id,result.id); assert.equal(feed.stats.photos,1)
  assert.equal((await f.call(f.outsider,'GET','/api/posts')).json().posts.length,0)
  assert.equal((await f.call(f.outsider,'POST',`/api/posts/${result.id}/comments`,{content:'偷看',clientId:'x'})).statusCode,404)
  const comment={content:'我也记得这阵风',clientId:'comment-one'}
  await f.call(f.bob,'POST',`/api/posts/${result.id}/comments`,comment)
  const again=(await f.call(f.bob,'POST',`/api/posts/${result.id}/comments`,comment)).json()
  assert.equal(again.comments.length,1);assert.equal(again.comments[0].author.id,f.bob.user.id)
  await f.call(f.bob,'POST',`/api/posts/${result.id}/like`,{liked:true})
  const liked=(await f.call(f.bob,'POST',`/api/posts/${result.id}/like`,{liked:true})).json()
  assert.equal(liked.likes.length,1)
  assert.equal((await f.call(f.bob,'POST',`/api/posts/${result.id}/like`,{liked:false})).json().likes.length,0)
})
test('private media rejects unsigned, altered and expired URLs; deleting a post revokes access',async t=>{
  const f=await fixture(t);const { result }=await f.post()
  const photo=result.images[0], url=new URL(photo.url)
  const good=await f.app.inject(url.pathname+url.search)
  assert.equal(good.statusCode,200);assert.equal(good.headers['content-type'],'image/png')
  assert.equal(good.headers['cache-control'],'no-store')
  assert.equal((await f.app.inject(url.pathname)).statusCode,403)
  url.searchParams.set('u',f.outsider.user.id);assert.equal((await f.app.inject(url.pathname+url.search)).statusCode,403)
  const expired=new URL(photo.url);expired.searchParams.set('e','1');assert.equal((await f.app.inject(expired.pathname+expired.search)).statusCode,403)
  assert.equal((await f.call(f.bob,'DELETE',`/api/posts/${result.id}`)).statusCode,403)
  assert.equal((await f.call(f.alice,'DELETE',`/api/posts/${result.id}`)).statusCode,200)
  const old=new URL(photo.url);assert.equal((await f.app.inject(old.pathname+old.search)).statusCode,404)
  assert.equal((await f.call(f.alice,'GET','/api/posts')).json().stats.photos,0)
})
test('publish retries are idempotent; cross-user uploads and reused media are rejected',async t=>{
  const f=await fixture(t); const { result,payload }=await f.post()
  assert.equal(result.location,null)
  assert.equal((await f.call(f.alice,'POST','/api/posts',payload)).json().id,result.id)
  assert.equal((await f.call(f.alice,'GET','/api/posts')).json().posts.length,1)
  assert.equal((await f.call(f.alice,'POST','/api/posts',{...payload,clientId:'new'})).statusCode,400)
  const bobsImage=(await f.media(f.bob)).json()
  assert.equal((await f.call(f.alice,'POST','/api/posts',{...payload,clientId:'stolen',mediaIds:[bobsImage.id]})).statusCode,400)
})
test('post locations are validated and visible only within the shared space', async t => {
  const f = await fixture(t)
  const image = (await f.media(f.alice)).json()
  const payload = { content: '', happenedOn: '2026-11-09', mediaIds: [image.id], clientId: 'located-post' }
  const publish = (location: unknown) => f.call(f.alice, 'POST', '/api/posts', { ...payload, location })
  assert.equal((await publish({ name: '   ' })).statusCode, 400)
  assert.equal((await publish({ name: '西湖', address: '长'.repeat(241) })).statusCode, 400)
  const response = await publish({ name: ' 西湖 ', address: ' 杭州市西湖区 ', latitude: 30.25, longitude: 120.15 })
  assert.equal(response.statusCode, 200)
  const location = { name: '西湖', address: '杭州市西湖区' }
  assert.deepEqual(response.json().location, location)
  assert.deepEqual((await publish({ name: '其他地点' })).json().location, location)
  assert.deepEqual((await f.call(f.bob, 'GET', '/api/posts')).json().posts[0].location, location)
  assert.deepEqual((await f.call(f.outsider, 'GET', '/api/posts')).json().posts, [])
})
test('text and locations can be posted without photos, while blank posts are rejected', async t => {
  const f = await fixture(t)
  const draft = { content: '  ', happenedOn: '2026-11-09', mediaIds: [], clientId: 'text-post' }
  const publish = (payload: object) => f.call(f.alice, 'POST', '/api/posts', payload)
  assert.equal((await publish(draft)).statusCode, 400)
  assert.equal((await publish({ ...draft, content: '今天出门走了一圈', mediaIds: null })).statusCode, 400)
  const textPost = await publish({ ...draft, content: '  今天出门走了一圈  ' })
  assert.equal(textPost.statusCode, 200)
  assert.equal(textPost.json().content, '今天出门走了一圈')
  assert.deepEqual(textPost.json().images, [])
  const location = { name: '西湖', address: '' }
  const locationPost = await publish({ content: '', happenedOn: draft.happenedOn, clientId: 'location-post', location })
  assert.equal(locationPost.statusCode, 200)
  assert.deepEqual(locationPost.json().location, location)
  assert.deepEqual(locationPost.json().images, [])
  const feed = (await f.call(f.bob, 'GET', '/api/posts')).json()
  assert.deepEqual(feed.posts.map((post: { id: string }) => post.id), [locationPost.json().id, textPost.json().id])
  assert.deepEqual(feed.stats, { posts: 2, photos: 0 })
})
test('editing is author-only and preserves interactions while replacing photos atomically', async t => {
  const f = await fixture(t)
  const { result, payload } = await f.post()
  const path = `/api/posts/${result.id}`
  await f.call(f.bob, 'POST', `${path}/like`, { liked: true })
  await f.call(f.bob, 'POST', `${path}/comments`, { content: '我也记得', clientId: 'edit-test-comment' })
  const originalForBob = (await f.call(f.bob, 'GET', '/api/posts')).json().posts[0]
  const replacement = (await f.media()).json()
  const foreignPhoto = (await f.media(f.bob)).json()
  const update = { content: '散步时的晚风', happenedOn: '2026-11-10', mediaIds: [replacement.id], location: { name: '西湖' } }
  assert.equal((await f.call(f.bob, 'PUT', path, update)).statusCode, 403)
  assert.equal((await f.call(f.outsider, 'PUT', path, update)).statusCode, 404)
  assert.equal((await f.call(f.alice, 'PUT', path, { ...update, mediaIds: [replacement.id, foreignPhoto.id] })).statusCode, 400)
  const unchanged = (await f.call(f.bob, 'GET', '/api/posts')).json().posts[0]
  assert.equal(unchanged.content, result.content)
  assert.equal(unchanged.images[0].id, result.images[0].id)
  const response = await f.call(f.alice, 'PUT', path, update)
  assert.equal(response.statusCode, 200)
  const edited = response.json()
  assert.equal(edited.id, result.id)
  assert.equal(edited.seq, result.seq)
  assert.equal(edited.createdAt, result.createdAt)
  assert.equal(edited.content, update.content)
  assert.equal(edited.happenedOn, update.happenedOn)
  assert.deepEqual(edited.location, { name: '西湖', address: '' })
  assert.deepEqual(edited.images.map((photo: { id: string }) => photo.id), [replacement.id])
  assert.equal(edited.likes[0].id, f.bob.user.id)
  assert.equal(edited.comments[0].content, '我也记得')
  for (const photo of [result.images[0], originalForBob.images[0]]) {
    const oldUrl = new URL(photo.url)
    assert.equal((await f.app.inject(oldUrl.pathname + oldUrl.search)).statusCode, 404)
  }
  assert.equal((await f.call(f.alice, 'PUT', path, update)).statusCode, 200)
  assert.equal((await f.call(f.alice, 'POST', '/api/posts', { ...payload, clientId: 'reuse-removed' })).statusCode, 400)
  assert.equal((await f.call(f.alice, 'PUT', path, { ...update, mediaIds: [], location: null })).statusCode, 200)
  const feed = (await f.call(f.bob, 'GET', '/api/posts')).json()
  assert.deepEqual(feed.posts[0].images, [])
  assert.equal(feed.posts[0].location, null)
  assert.deepEqual(feed.stats, { posts: 1, photos: 0 })
})
test('invalid image bytes and malformed dates are rejected',async t=>{
  const f=await fixture(t)
  assert.equal((await f.media(f.alice,Buffer.from('<script>alert(1)</script>'))).statusCode,400)
  const base={content:'text',happenedOn:'2026-11-09',mediaIds:[],clientId:'bad'}
  assert.equal((await f.call(f.alice,'POST','/api/posts',{...base,happenedOn:'2026-02-31'})).statusCode,400)
  assert.equal((await f.call(f.alice,'GET','/api/posts?before=NaN')).statusCode,400)
})
test('comments can only be deleted by their author and empty comments fail validation',async t=>{
  const f=await fixture(t);const { result }=await f.post()
  const path=`/api/posts/${result.id}/comments`
  assert.equal((await f.call(f.bob,'POST',path,{content:'   ',clientId:'empty'})).statusCode,400)
  const c=(await f.call(f.bob,'POST',path,{content:'晚风很好',clientId:'one'})).json().comments[0]
  assert.equal((await f.call(f.alice,'DELETE',`/api/comments/${c.id}`)).statusCode,403)
  assert.equal((await f.call(f.bob,'DELETE',`/api/comments/${c.id}`)).statusCode,200)
})
test('invites are single-use, spaces have two members, and unauthenticated requests fail',async t=>{
  const f=await fixture(t)
  assert.equal((await f.call(f.alice,'POST','/api/invites')).statusCode,409)
  assert.equal((await f.call(f.outsider,'POST','/api/rooms/join',{code:f.code})).statusCode,409)
  assert.equal((await f.app.inject('/api/posts')).statusCode,401)
  await f.call(f.alice,'POST','/api/logout')
  assert.equal((await f.call(f.alice,'GET','/api/posts')).statusCode,401)
})
test('production has no development login; WeChat login uses server-provided identity',async t=>{
  const dataDir=await mkdtemp(join(tmpdir(),'time-machine-prod-'))
  const app=await buildApp({dataDir,publicBase:'https://example.com',webOrigin:'https://example.com',production:true,mediaSecret:'a'.repeat(40),devKey:'test',appId:'appid',appSecret:'secret',exchangeCode:async code=>{assert.equal(code,'wx-code');return 'verified-openid'}})
  t.after(async()=>{await app.close();await rm(dataDir,{recursive:true,force:true})})
  assert.equal((await app.inject({method:'POST',url:'/api/auth/dev',payload:{identity:'alice'}})).statusCode,404)
  const res=await app.inject({method:'POST',url:'/api/auth/wechat',payload:{code:'wx-code'}})
  assert.equal(res.statusCode,200);assert.ok(res.json().token);assert.equal(res.json().openid,undefined)
})
test('data survives API restart and session remains usable',async t=>{
  const dataDir=await mkdtemp(join(tmpdir(),'time-machine-durable-'))
  const config:Config={dataDir,publicBase:'http://localhost',webOrigin:'http://localhost',production:false,mediaSecret:'x'.repeat(40),devKey:'test'}
  const app=await buildApp(config)
  const auth=(await app.inject({method:'POST',url:'/api/auth/dev',headers:{'x-dev-key':'test'},payload:{identity:'alice'}})).json()
  await app.inject({method:'POST',url:'/api/rooms',headers:{authorization:`Bearer ${auth.token}`}})
  await app.close()
  const restarted=await buildApp(config)
  t.after(async()=>{await restarted.close();await rm(dataDir,{recursive:true,force:true})})
  const me=(await restarted.inject({url:'/api/me',headers:{authorization:`Bearer ${auth.token}`}})).json()
  assert.equal(me.user.id,auth.user.id);assert.ok(me.room)
})


test('profiles support private custom avatars, replacement, names and room/feed propagation', async t => {
  const f = await fixture(t)
  const source = await sharp({create:{width:600,height:400,channels:3,background:'#234567'}}).png().toBuffer()
  async function avatar(who: any, photo = source) {
    const boundary = 'avatar-boundary'
    const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="avatar.png"\r\nContent-Type: image/png\r\n\r\n`),photo,Buffer.from(`\r\n--${boundary}--\r\n`)])
    return f.app.inject({method:'POST',url:'/api/me/avatar',headers:{authorization:`Bearer ${who.token || ''}`,'content-type':`multipart/form-data; boundary=${boundary}`},payload:body})
  }
  assert.equal((await avatar({})).statusCode,401)
  const uploaded = await avatar(f.alice)
  assert.equal(uploaded.statusCode,200,uploaded.body)
  const profile = uploaded.json()
  assert.equal(profile.id,f.alice.user.id)
  const url = new URL(profile.avatarUrl)
  const picture = await f.app.inject(url.pathname+url.search)
  assert.equal(picture.statusCode,200)
  const info = await sharp(picture.rawPayload).metadata()
  assert.equal(info.width,384); assert.equal(info.height,384)
  const avatarId = url.pathname.split('/').at(-1)!
  assert.deepEqual(await readFile(join(f.config.dataDir,'avatars',`${avatarId}.original`)),source)
  assert.equal((await f.app.inject(url.pathname)).statusCode,403)
  const forged = new URL(url)
  forged.searchParams.set('u',f.outsider.user.id)
  assert.equal((await f.app.inject(forged.pathname+forged.search)).statusCode,403)
  const expires = Date.now()+60000
  const sign = (viewer: string, e: number) => createHmac('sha256',f.config.mediaSecret).update(`avatar:${profile.id}:${avatarId}:${viewer}:${e}`).digest('hex')
  const restricted = `${url.pathname}?u=${f.outsider.user.id}&e=${expires}&s=${sign(f.outsider.user.id,expires)}`
  assert.equal((await f.app.inject(restricted)).statusCode,404)
  const expired = `${url.pathname}?u=${profile.id}&e=1&s=${sign(profile.id,1)}`
  assert.equal((await f.app.inject(expired)).statusCode,403)
  assert.equal((await f.call(f.alice,'PUT','/api/me',{name:' 南南 ', id:f.bob.user.id})).statusCode,200)
  const bobMe = (await f.call(f.bob,'GET','/api/me')).json()
  assert.equal(bobMe.user.name,'阿北')
  const member = bobMe.room.members.find((m:any) => m.id===profile.id)
  assert.equal(member.name,'南南')
  const memberAvatar = new URL(member.avatarUrl)
  assert.equal((await f.app.inject(memberAvatar.pathname+memberAvatar.search)).statusCode,200)
  const post = (await f.post()).result
  assert.equal(post.author.name,'南南'); assert.ok(post.author.avatarUrl)
  await f.call(f.alice,'POST',`/api/posts/${post.id}/like`,{liked:true})
  await f.call(f.alice,'POST',`/api/posts/${post.id}/comments`,{content:'纪念一下',clientId:'profile-comment'})
  const feed = (await f.call(f.bob,'GET','/api/posts')).json().posts[0]
  assert.ok(feed.likes[0].avatarUrl); assert.ok(feed.comments[0].author.avatarUrl)
  assert.equal((await avatar(f.alice,Buffer.from('invalid image'))).statusCode,400)
  assert.equal((await f.app.inject(url.pathname+url.search)).statusCode,200)
  assert.equal((await readdir(join(f.config.dataDir,'avatars'))).length,2)
  const replacement = await avatar(f.alice)
  assert.equal(replacement.statusCode,200)
  assert.equal((await f.app.inject(url.pathname+url.search)).statusCode,404)
  assert.equal((await readdir(join(f.config.dataDir,'avatars'))).length,2)
  assert.equal((await f.login('alice')).user.name,'南南')
  assert.ok((await f.login('alice')).user.avatarUrl)
  assert.equal((await f.call(f.alice,'PUT','/api/me',{name:' '})).statusCode,400)
  assert.equal((await f.call(f.alice,'PUT','/api/me',{name:'南'.repeat(25)})).statusCode,400)
})
