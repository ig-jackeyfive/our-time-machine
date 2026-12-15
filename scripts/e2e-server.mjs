import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { buildApp } from '../server/dist/app.js'
await mkdir(new URL('../artifacts/',import.meta.url),{recursive:true})
const dataDir=await mkdtemp(new URL('../artifacts/e2e-',import.meta.url).pathname)
const app=await buildApp({dataDir,production:false,publicBase:'http://127.0.0.1:8790',webOrigin:'http://127.0.0.1:5179',mediaSecret:'e2e-only-abcdefghijklmnopqrstuvwxyz',devKey:'local-preview-only'})
await app.listen({host:'127.0.0.1',port:8790})
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,async()=>{await app.close();await rm(dataDir,{recursive:true,force:true});process.exit(0)})
