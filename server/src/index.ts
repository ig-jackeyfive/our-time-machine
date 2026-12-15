import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { buildApp } from './app.js'
const production = process.env.NODE_ENV === 'production'
const host = process.env.HOST || '127.0.0.1'
if (!production && !['127.0.0.1', 'localhost'].includes(host)) throw new Error('调试登录仅允许本机监听；对外部署请使用生产模式')
const app = await buildApp({
  production, dataDir: resolve(process.env.DATA_DIR || './data'),
  publicBase: (process.env.PUBLIC_BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, ''),
  webOrigin: process.env.WEB_ORIGIN || 'http://127.0.0.1:5178',
  mediaSecret: process.env.MEDIA_SECRET || (production ? '' : randomBytes(32).toString('hex')),
  devKey: process.env.DEV_LOGIN_KEY || (!production ? 'local-preview-only' : undefined),
  appId: process.env.WECHAT_APP_ID, appSecret: process.env.WECHAT_APP_SECRET,
})
await app.listen({ host, port: Number(process.env.PORT || 8787) })
console.log(`Time Machine API listening on ${host}:${process.env.PORT || 8787}`)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await app.close(); process.exit(0) })
