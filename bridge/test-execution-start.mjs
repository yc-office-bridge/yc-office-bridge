import assert from 'node:assert/strict'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {chmodSync,copyFileSync,cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'

const fixture=mkdtempSync(join(tmpdir(),'yc-execution-start-'))
const port=39886
const origin='http://127.0.0.1:'+port
const headers={Origin:origin,'Content-Type':'application/json','X-YC-Bridge':'1'}
const post=(route,data)=>fetch(origin+route,{method:'POST',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(9000)})
let server
const stopped=()=>once(server,'exit')
try{
 for(const dir of ['bridge','workspace'])cpSync(dir,join(fixture,dir),{recursive:true})
 const service=join(fixture,'bridge/service.mjs')
 writeFileSync(service,readFileSync(service,'utf8').replaceAll('37881',String(port)))
 copyFileSync(process.execPath,join(fixture,'node'))
 chmodSync(join(fixture,'node'),0o755)
 mkdirSync(join(fixture,'runtime/bin'),{recursive:true})
 const fakeCodex=join(fixture,'runtime/bin/codex')
 writeFileSync(fakeCodex,`#!/bin/sh
if [ "$1" = login ]; then
  if [ -e '${join(fixture,'login-disabled')}' ]; then exit 1; fi
  printf '%s\n' 'Logged in using ChatGPT'
  exit 0
fi
cat >/dev/null
printf '%s\n' '{"type":"thread.started"}'
sleep 0.4
printf '%s' '{"type":"turn.'
sleep 0.2
printf '%s\n' 'started"}'
sleep 0.7
printf '%s\n' '{"type":"item.completed","item":{"type":"agent_message","text":"실행 결과"}}' '{"type":"turn.completed"}'
`,{mode:0o755})
 server=spawn(join(fixture,'node'),['--experimental-strip-types','bridge/service.mjs'],{cwd:fixture,stdio:'ignore'})
 let ready
 for(let i=0;i<40;i++){
   try {ready=await (await fetch(origin+'/health')).json();break}catch{await pause(75)}
 }
 assert.equal(ready?.busy,false)
 const {page:first,staff}=await (await post('/status',{})).json()
 const {page:second}=await (await post('/status',{})).json()
 const {team,id}=staff.find(item=>item.team==='yt')
 const input={team,id,task:'검수 테스트',provider:'codex',trackStart:true}
 let started=false
 const firstResponse=post('/run',{...input,page:first}).then(response=>{started=true;return response})
 for(let i=0;i<20;i++){
   if((await (await fetch(origin+'/health')).json()).busy)break
   await pause(20)
 }
 assert.equal(started,false,'A CLI thread without a turn must not report a start')
 const rejected=await post('/run',{...input,page:second})
 assert.equal(rejected.status,409)
 assert.match((await rejected.json()).error,/이미 업무/)
 const response=await firstResponse
 assert.match(response.headers.get('content-type'),/ndjson/)
 const reader=response.body.getReader()
 const {value}=await reader.read()
 assert.deepEqual(JSON.parse(Buffer.from(value).toString()),{type:'started'})
 let tail=''
 for(;;){
   const chunk=await reader.read()
   if(chunk.done)break
   tail+=Buffer.from(chunk.value).toString()
 }
 assert.deepEqual(JSON.parse(tail),{type:'finished',result:'실행 결과',usage:{provider:'codex',skills:[],plugins:[]}})
 writeFileSync(join(fixture,'login-disabled'),'')
 const blocked=await post('/run',{...input,page:second})
 assert.equal(blocked.status,502)
 assert.match((await blocked.json()).error,/로그인/)
 console.log('PASS busy and failed login emit no start; Codex turn event emits exactly one start before result')
}finally{
 if(server&&server.exitCode===null){const exit=stopped();server.kill();await exit}
 rmSync(fixture,{recursive:true,force:true})
}
