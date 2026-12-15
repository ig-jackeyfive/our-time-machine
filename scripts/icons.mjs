import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
const require = createRequire(import.meta.url)
const sharp = createRequire(new URL('../server/package.json', import.meta.url))('sharp')
const root = dirname(require.resolve('lucide-static/package.json'))
const output = new URL('../src/static/icons/', import.meta.url)
await mkdir(output, { recursive: true })
const icons = ['aperture','lock-keyhole','shield-check','image','arrow-right','users-round','arrow-up-right','align-left','layout-grid','plus','trash-2','heart','message-circle','arrow-down','camera','x','calendar-days','user-plus','arrow-up','map-pin','pencil','ellipsis','sun','coffee','cloud-moon','cloud-rain','check','smile','calendar-heart','chevron-right','search','quote','hand','circle-play','settings-2','puzzle','messages-square','house','history','paw-print','heart-handshake']
for (const name of icons) {
  const svg = (await readFile(join(root,'icons',`${name}.svg`),'utf8')).replaceAll('currentColor','#53647c')
  await sharp(Buffer.from(svg)).resize(72,72).png().toFile(new URL(`${name}.png`,output).pathname)
}
for (const name of ['house','history','paw-print','heart-handshake']) {
  const svg = (await readFile(join(root,'icons',`${name}.svg`),'utf8')).replaceAll('currentColor','#3162ed')
  await sharp(Buffer.from(svg)).resize(72,72).png().toFile(new URL(`${name}-active.png`,output).pathname)
}
await copyFile(join(root,'LICENSE'),new URL('../src/static/icons/LICENSE',import.meta.url))
await writeFile(new URL('../src/static/icons/SOURCE.txt',import.meta.url),'Lucide icon library — https://lucide.dev — ISC license. Rasterized for WeChat compatibility.\n')
console.log(`Generated ${icons.length} Lucide icons`)
