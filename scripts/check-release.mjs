import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(new URL('../src/manifest.json', import.meta.url), 'utf8'))
const env = { ...loadEnv('production', root, 'VITE_'), ...process.env }
const errors = []
if (!/^wx[0-9a-f]{16}$/.test(manifest['mp-weixin']?.appid || '')) errors.push('src/manifest.json 的 mp-weixin.appid 尚未填写有效的小程序 AppID')
if (!/^\d+\.\d+\.\d+$/.test(manifest.versionName || '')) errors.push('manifest.versionName 需要填写版本号，例如 0.1.0')
if (manifest['mp-weixin']?.setting?.urlCheck !== true) errors.push('正式版必须开启 mp-weixin.setting.urlCheck')
try {
  const url = new URL(env.VITE_API_BASE || '')
  const local = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url.hostname)
  const example = /(^|\.)(example\.(com|net|org)|invalid|test|localhost)$/.test(url.hostname)
  if (url.protocol !== 'https:' || local || example || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) throw new Error()
} catch { errors.push('.env.production.local 的 VITE_API_BASE 需要填写正式 HTTPS 域名，不可使用本机地址或示例域名') }
if (errors.length) {
  console.error('暂不能生成微信发布版：\n' + errors.map(error => `- ${error}`).join('\n'))
  process.exitCode = 1
} else {
  console.log(`本地发布配置格式检查通过，版本 ${manifest.versionName}。仍需在微信工具确认正式账号、后端可用、合法域名及真机流程。`)
}
