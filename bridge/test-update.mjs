import {spawn} from 'node:child_process'
import {mkdtempSync,cpSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {generateKeyPairSync,sign} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {decode,newer} from './bridge/verify.mjs'
const bytes=readFileSync('stable.json'),key=readFileSync('bridge/release.pem')
const release=decode(bytes,key)
const bump=n=>release.version.replace(/\d+$/,v=>String(Number(v)+n))
assert.throws(()=>decode(bytes.toString().replace(release.version,bump(1)),key))
assert(newer('0.10.0','0.9.1')&&!newer('0.6.9','0.9.1')&&!newer('0.9.1','0.9.1'))
const tmp=mkdtempSync(join(tmpdir(),'yc-test-'))
for(const dir of ['bridge','workspace'])cpSync(dir,join(tmp,dir),{recursive:true})
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const write=(n,v)=>writeFileSync(join(tmp,n),v)
write('bridge/release.pem',publicKey.export({format:'pem',type:'spki'}))
const server=readFileSync('bridge/server.mjs','utf8').replaceAll('37881','39872').replace('wait(60000)','wait(100)').replace('wait(30000)','wait(50)').replace('await fetch(url,','await fetch("data:application/json,"+encodeURIComponent(readFileSync("feed","utf8")),')
write('bridge/server.mjs',server)
const service=release.files['bridge/service.mjs'].replaceAll('37881','39872')
write('bridge/service.mjs',service.replace('>300000','>800'))
function feed(version,content){
 const payload=JSON.stringify({product:'YC-Office-Bridge/1',version,files:{...release.files,'bridge/service.mjs':content}})
 return JSON.stringify({payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64')})
}
async function until(ready){
 for(let i=0;i<120;i++){
   if(child.exitCode!==null)throw Error("Bridge test process stopped early")
   if(await ready())return
   await wait(50)
 }
 throw Error("Bridge test startup timeout")
}
let child
function run(){
 child=spawn(process.execPath,['--experimental-strip-types','bridge/server.mjs'],{cwd:tmp,stdio:'ignore'})
 return Promise.race([once(child,'exit'),wait(8000,null,{ref:false}).then(()=>{throw Error('timeout')})])
}
try{
 write('feed',feed(bump(1),service.replace(release.version,bump(1))))
 const exit=run()
 await until(()=>existsSync(join(tmp,'bridge/next.json')))
 assert(existsSync(join(tmp,'bridge/next.json')))
 assert.equal(child.exitCode,null)
 assert.equal((await exit)[0],0)
 const done=run()

 const health=async()=> (await (await fetch('http://127.0.0.1:39872/health')).json()).version
 await until(async()=>await health().catch(()=>null)===bump(1) && existsSync(join(tmp,"bridge/active.json")))
 assert.equal(await health(),bump(1))
 assert(existsSync(join(tmp,'bridge/active.json')))
 child.kill()
 await done
 write('bridge/next.json',feed(bump(2),'throw Error("failed trial")'))
 assert.equal((await run())[0],1)
 const last=run()

 await until(async()=>await health().catch(()=>null)===bump(1) && existsSync(join(tmp,"bridge/active.json")))
 assert.equal(await health(),bump(1))
 child.kill()
 await last
 console.log('PASS verified signature, tamper rejection, downgrade guard, idle delay, signed activation and rollback')
}finally{child?.kill();rmSync(tmp,{recursive:true,force:true})}
