import {existsSync,readFileSync,writeFileSync,renameSync,rmSync,mkdirSync,mkdtempSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {decode,newer} from './verify.mjs'

const dir=dirname(fileURLToPath(import.meta.url))
const base='0.9.4'
const key=readFileSync(join(dir,'release.pem'))
const next=join(dir,'next.json'), active=join(dir,'active.json'), trial=join(dir,'trial.json')
const read=file=>decode(readFileSync(file),key)
// The hosted office requires a browser session. This public feed is verified
// with the Ed25519 key embedded in the installer before any files are used.
const url='https://office.example.invalid'==='https://ai.yc-realty-6578.chatgpt.site'
 ? 'https://raw.githubusercontent.com/yc-office-bridge/yc-office-bridge/bridge-dist/stable.json'
 : 'https://office.example.invalid/downloads/bridge/stable.json'
const current=existsSync(active)?read(active):null
let selected=current
// An unconfirmed trial never replaces the last successful release.
if(existsSync(trial))renameSync(trial,join(dir,'failed.json'))
if(existsSync(next)){
 const candidate=read(next)
 if(newer(candidate.version,current?.version||base)){
   renameSync(next,trial)
   selected=candidate
 }else rmSync(next)
}
const version=selected?.version||base
let path=join(dir,'service.mjs')
if(selected){
 const runtime=join(dir,'runtime-'+version)
 if(!existsSync(runtime)){
   const stage=mkdtempSync(join(dir,'stage-'))
   for(const [name,data] of Object.entries(selected.files)){
     mkdirSync(dirname(join(stage,name)),{recursive:true})
     writeFileSync(join(stage,name),data)
   }
   renameSync(stage,runtime)
 }
 path=join(runtime,'bridge/service.mjs')
}
const {server,idle}=await import(pathToFileURL(path))
if(!server.listening)await once(server,'listening')
if(selected!==current){
 const health=await (await fetch('http://127.0.0.1:37881/health',{redirect:'error',signal:AbortSignal.timeout(5000)})).json()
 if(health.service!=='YC Office Bridge'||health.version!==version)process.exit(1)
 renameSync(trial,active)
}
async function check(){
 const res=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)})
 if(!res.ok)throw Error('feed unavailable')
 const parts=[]
 let size=0
 for await(const chunk of res.body){
   if((size+=chunk.length)>4000000)throw Error('oversize')
   parts.push(chunk)
 }
 const bytes=Buffer.concat(parts)
 const update=decode(bytes,key)
 if(!newer(update.version,version))return
 const failed=join(dir,'failed.json')
 if(existsSync(failed)&&!newer(update.version,read(failed).version))return
 writeFileSync(next+'.tmp',bytes,{mode:0o600})
 renameSync(next+'.tmp',next)
 while(!idle())await wait(30000)
 server.close(()=>process.exit(0))
}
await wait(60000)
for(;;){
 try{await check()}catch{console.warn('Bridge update unavailable. Retrying later.')}
 await wait(6*3600000)
}
