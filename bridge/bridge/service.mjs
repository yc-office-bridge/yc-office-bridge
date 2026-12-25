import {execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import {TEAM_FLOOR} from '../workspace/team-floor.ts'
import {appWork} from './app-runner.mjs'
import {appStatus} from './app-status.mjs'
import {connected,run,installed,openConsole} from './runner.mjs'

const base='http://127.0.0.1:37881'
const offices=new Set(['http://127.0.0.1:8090','http://localhost:8090','https://office.example.invalid'])
const staff=Object.entries(TEAM_FLOOR).flatMap(([team,rooms])=>rooms.filter(r=>r.kind==='desks'&&!r.hidden)
  .flatMap(r=>r.agents.map(({id,name,role,ai,manual})=>({team,room:r.name,id,name,role,ai,manual}))))
const pages=new Map()
let busy=false
let pending
function confirmAction(page,action,signal){
  return new Promise(resolve=>{
    const id=randomUUID()
    const finish=ok=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      if(pending?.id===id)pending=undefined
      resolve(ok)
    }
    const cancel=()=>finish(false)
    const timer=setTimeout(cancel,180000)
    pending={page,id,action,finish}
    signal.addEventListener('abort',cancel,{once:true})
    if(signal.aborted)cancel()
  })
}
// Keep only a short-lived digest to match a verified search to its immediate review.
let searchProof,appProof
function rememberAppReview(team,request,{answer,evidence}){
  clearTimeout(appProof?.timer)
  appProof={hash:digest(team,JSON.stringify({request,draft:answer})),evidence,
    until:Date.now()+180000,timer:setTimeout(()=>{appProof=undefined},180000).unref()}
}
function takeAppReview(team,task){
  if(!appProof||appProof.until<=Date.now()||appProof.hash!==digest(team,task))return
  const {evidence,timer}=appProof
  clearTimeout(timer)
  appProof=undefined
  return evidence
}
const digest=(team,task)=>createHash('sha256').update(JSON.stringify([team,task])).digest('hex')
const files={'/direct':'direct.html','/direct.js':'direct.js','/':'index.html','/app.js':'app.js','/style.css':'style.css'}
let lastUse=Date.now()
export const idle=()=>!busy&&!pending&&Date.now()-lastUse>300000
export const server=createServer(async (req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(data))}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
  res.setHeader('Referrer-Policy','no-referrer')
  if(req.headers.host!==new URL(base).host || req.socket.remoteAddress!=='127.0.0.1')return reply(403,{})
  try{
    if(req.method==='GET'&&req.url==='/health')return reply(200,{service:'YC Office Bridge',version:'0.9.3',busy})
    const appCheck=req.url.startsWith('/app-status?') && ['http://127.0.0.1:8090','http://localhost:8090','https://office.example.invalid'].includes(req.headers.origin)
    if((appCheck || (req.url==='/availability'&&offices.has(req.headers.origin)))&&['GET','OPTIONS'].includes(req.method)){
      res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
      res.setHeader('Access-Control-Allow-Methods','GET')
      res.setHeader('Access-Control-Allow-Private-Network','true')
      res.setHeader('Vary','Origin')
      if(req.method==='OPTIONS')return reply(204,{})
      if(appCheck)return reply(200,{state:await appStatus(new URL(req.url,base).searchParams.get('name'))})
      const [codex,claude]=await Promise.all(['codex','claude'].map(connected))
      return reply(200,{codex,claude})
    }
    if(req.method==='GET'&&Object.hasOwn(files,req.url)){
      const file=files[req.url]
      res.setHeader('Content-Type',({'direct.html':'text/html','direct.js':'text/javascript','index.html':'text/html','app.js':'text/javascript','style.css':'text/css'})[file]+'; charset=utf-8')
      return res.end(readFileSync(new URL(file,import.meta.url)))
    }
    lastUse=Date.now()
    if(req.method!=='POST'||req.headers.origin!==base||req.headers['content-type']!=='application/json'||req.headers['x-yc-bridge']!=='1')return reply(403,{})
    if(Number(req.headers['content-length'])>300000||!req.headers['content-length'])return reply(413,{})
    let raw=''
    req.setEncoding('utf8')
    for await(const chunk of req)raw+=chunk
    const body=JSON.parse(raw)
    if(req.url==='/app-action'){
      if(!pending||pending.page!==body.page)return reply(200,{})
      if(body.id!==undefined){
        if(body.id!==pending.id||typeof body.allow!=='boolean')return reply(409,{error:'승인이 만료되었습니다.'})
        pending.finish(body.allow)
        return reply(200,{})
      }
      return reply(200,{id:pending.id,action:pending.action})
    }
    if(req.url==='/status'){
      const [codex,claude]=await Promise.all(['codex','claude'].map(connected))
      for(const [id,expiry] of pages)if(expiry<Date.now())pages.delete(id)
      const page=randomUUID()
      pages.set(page,Date.now()+3600000)
      return reply(200,{staff,codex,claude,page,installed:{codex:installed("codex"),claude:installed("claude")},platform:process.platform})
    }
    if(req.url==='/console'&&pages.get(body.page)>Date.now()){
      if(busy||!['codex','claude','session'].includes(body.action))return reply(409,{error:'진행 중인 업무 또는 요청을 확인하세요.'})
      if(body.action==='session'&&!await connected('claude'))return reply(409,{error:'Claude Code 로그인을 다시 확인하세요.'})
      try{await openConsole(body.action);return reply(200,{opened:true})}
      catch{return reply(409,{error:'터미널을 열 수 없습니다. 설치 경로와 실행 권한을 확인하세요.'})}
    }
    if(req.url==='/connections'&&pages.get(body.page)>Date.now()){
      if(!await connected('codex'))return reply(409,{error:'ChatGPT 로그인이 필요합니다.'})
      const apps=['Google Drive','Google Calendar','Google Contacts','Gmail','Notion','Dropbox','YouTube','Slack','Figma','Canva','GitHub','Airtable','Linear']
      return reply(200,{apps:Object.fromEntries(await Promise.all(apps.map(async name=>[name,await appStatus(name)])))})
    }
    if(req.url==='/open-app'&&pages.get(body.page)>Date.now()){
      const app=body.provider==='codex'?'ChatGPT':body.provider==='claude'?'Claude':null
      if(!app||process.platform!=='darwin')return reply(400,{error:'Mac 앱을 확인하세요.'})
      return execFile('/usr/bin/open',['-a','/Applications/'+app+'.app'],{timeout:5000},err=>
        err?reply(409,{error:'앱 설치 여부를 확인하세요.'}):reply(200,{opened:true}))
    }
    if(req.url!=='/run'||!(pages.get(body.page)>Date.now()))return reply(403,{error:'로그인 상태를 다시 확인해 주세요.'})
    if(busy)return reply(409,{error:'이 컴퓨터에서 이미 업무가 실행 중입니다.'})
    let agent=staff.find(a=>a.id===body.id&&a.team===body.team)
    if(body.employee){
      const a=body.employee
      if(typeof a.team!=='string'||! /^(hq|yt|kr|team-[a-zA-Z0-9_-]{1,110})$/.test(a.team)||a.id!==body.id||a.team!==body.team||
        !['id','name','room','role','manual'].every(k=>typeof a[k]==='string'&&a[k].length<=(k==='manual'?12000:500)))return reply(400,{error:'직원 정보를 확인하세요.'})
      if ((a.memory!==undefined&&(typeof a.memory!=='string'||a.memory.length>24000))||
          (a.departmentRules!==undefined&&(typeof a.departmentRules!=='string'||a.departmentRules.length>24000))||
          (a.departmentMemory!==undefined&&(!Array.isArray(a.departmentMemory)||!a.departmentMemory.every(x=>typeof x==='string')||JSON.stringify(a.departmentMemory).length>64000))||
          (a.skills!==undefined&&(!Array.isArray(a.skills)||a.skills.length>50||!a.skills.every(x=>typeof x==='string'&&x.length<=160)))||
          (a.plugins!==undefined&&(!Array.isArray(a.plugins)||a.plugins.length>50||!a.plugins.every(x=>x&&typeof x.name==='string'&&x.name.length<=80&&
            (x.nativeId===undefined||typeof x.nativeId==='string'&&/^[a-z0-9][a-z0-9_.-]*@[a-z0-9][a-z0-9_.-]*$/i.test(x.nativeId)&&x.nativeId.length<=150)))))
        return reply(400,{error:'직원 업무 맥락을 확인하세요.'})
      agent=a
    }
    if(!agent||!['codex','claude'].includes(body.provider)||typeof body.task!=='string'||!body.task.trim()||body.task.length>(body.review===true?100000:12000))
      return reply(400,{error:'직원과 업무 내용을 확인해 주세요.'})
    if((body.trackStart===true&&body.review)||(body.web===true&&(body.review||body.provider==='claude'&&(body.employee?.strictProfile!==true||body.trackStart!==true))))return reply(400,{error:'업무 실행 정보를 확인하세요.'})
    pages.delete(body.page)
    busy=true
    const controller=new AbortController()
    res.on('close',()=>{if(!res.writableEnded)controller.abort()})
    let started=false
    const onStarted=body.trackStart===true?()=>{
      if(started||controller.signal.aborted)return
      started=true
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'})
      res.write(JSON.stringify({type:'started'})+'\n')
    }:undefined
    const finish=(status,data)=>started?res.end(JSON.stringify({type:'finished',...data})+'\n'):reply(status,data)
    try{
      const web=body.web===true&&!body.review
      const verified=body.review===true&&searchProof?.until>Date.now()&&searchProof.hash===digest(body.team,body.task)
      const evidence=body.review===true?takeAppReview(body.team,body.task):undefined
      if(verified)searchProof=undefined
      const appMode=body.apps!==undefined
      if(appMode&&(body.review||web||body.provider!=='codex'||!Array.isArray(body.apps)))throw Error('restricted')
      const access=body.appAccess
      if(access!==undefined&&(!appMode||!access||Array.isArray(access)||typeof access!=='object'||
        Object.keys(access).length!==body.apps.length||
        !body.apps.every(name=>Object.hasOwn(access,name)&&['read','write'].includes(access[name]))))throw Error('restricted')
      let result
      if(appMode){
        const execution=await appWork(agent,body.task,body.apps,controller.signal,
          action=>confirmAction(body.page,action,controller.signal),undefined,onStarted,access)
        rememberAppReview(body.team,body.task,execution)
        result=execution.answer
      }else{
        result=await run(body.provider,agent,body.task,controller.signal,web,body.review===true,verified,evidence,onStarted)
      }
      if(web)searchProof={hash:digest(body.team,JSON.stringify({request:body.task,draft:result})),until:Date.now()+180000}
      if(onStarted&&!started)throw Error("missing-start")
      finish(200,{result,usage:{provider:body.provider,...(web&&body.provider==='claude'?{search:'WebSearch'}:{}),skills:agent.strictProfile===true?agent.skills:[],plugins:appMode?body.apps:[]}})
    }catch(e){
      finish(502,{expired:e.message==='expired',error:({'missing-start':'AI 실행 시작을 확인하지 못했습니다.',metadata:'설치된 스킬과 플러그인을 확인하지 못했습니다.',plugin:'업무에 필요한 플러그인이 선택한 AI에 설치·활성화되어 있는지 확인하세요.',restricted:'앱 연결 또는 사용 권한이 변경되었습니다. 다시 확인하세요.',denied:'실행이 거절되었거나 승인 시간이 지났습니다.',plan:'실행할 대상이나 작업을 확인할 수 없습니다. 지시와 대상 정보를 확인하세요.',evidence:'요청한 모든 앱의 실행을 확인하지 못했습니다.',runtime:'앱 실행을 확인하지 못했습니다. 재시도 전에 해당 앱을 확인하세요.',operation:'앱이 작업 성공을 확인하지 않았습니다. 접근 권한과 실행 내역을 확인하세요.',duplicate:'같은 변경의 반복 실행을 중단했습니다.',search:'웹 검색 실행을 확인하지 못했습니다. 결과를 저장하지 않았습니다.',expired:(body.provider==='claude'?'Claude Code':'Codex')+' 인증이 만료됐습니다. 터미널에서 '+(body.provider==='claude'?'claude auth login':'codex login')+' 후 로그인 확인을 누르세요.',login:'구독 로그인을 확인하지 못해 중단했습니다.',limit:'사용 한도에 도달했습니다. 한도 초기화 후 다시 시도하세요.'})[e.message]||'실행 실패 또는 시간 초과입니다. 앱 로그인과 사용 한도를 확인하세요. 자동 재시도하지 않습니다.'})
    }finally{busy=false}
  }catch{reply(400,{error:'요청을 처리할 수 없습니다.'})}
}).listen(37881,'127.0.0.1',()=>console.log('YC Office Bridge · '+base))
