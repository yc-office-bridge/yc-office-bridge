export async function readRunResponse(response,onStarted){
  if(!onStarted||!response.ok)return response.json()
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer='',reported=false
  try{
    for(;;){
      const {value,done}=await reader.read()
      if(done)throw Error('Bridge 실행 결과가 끊겼습니다.')
      const lines=(buffer+value).split('\n')
      buffer=lines.pop()
      for(const line of lines){
        const frame=JSON.parse(line)
        if(frame.type==='started'&&!reported){
          reported=true
          await onStarted()
        }
        if(frame.type==='finished'&&reported)return frame
      }
    }
  }finally{await reader.cancel().catch(()=>{})}
}

if(document.getElementById('stage')){
const origin=decodeURIComponent(location.hash.slice(1))
const trusted=['http://localhost:8090','http://127.0.0.1:8090','https://office.example.invalid']
const status=document.getElementById('stage')
const controller=new AbortController()
document.getElementById('stop').onclick=()=>{controller.abort();window.close()}
async function api(path,body={},onStarted){
  const res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-YC-Bridge':'1'},body:JSON.stringify(body),signal:controller.signal})
  const data=await readRunResponse(res,onStarted)
  if(!res.ok||data.error)throw Error(data.error||'Bridge 오류')
  return data
}
if(!window.opener||!trusted.includes(origin)){
  status.textContent='사무실에서 업무를 지시하세요.'
}else{
  const send=data=>window.opener?.postMessage(data,origin)
  let busy=false
  const seen=new Set()
  const check=()=>api('status')
  async function execute(page,body,onStarted){
    const panel=document.getElementById('approval')
    let finished=false,displayed=''
    const poll=async()=>{
      if(finished)return
      try{
        const {id,action}=await api('app-action',{page})
        if(finished||!action||displayed===id)return
        displayed=id
        status.textContent=action.employee+' · '+action.app
        document.getElementById('detail').textContent=action.read?'이 조회를 한 번 허용할까요?':'외부 앱의 내용이 변경되거나 발송될 수 있습니다. 대상과 내용을 확인하세요.'
        document.getElementById('request').textContent=action.task
        document.getElementById('operation').textContent=action.tool+'\n'+JSON.stringify(action.arguments,null,2)
        panel.hidden=false
        window.focus()
        const decide=async allow=>{
          if(panel.hidden)return
          panel.hidden=true
          status.textContent=allow?'승인한 작업 실행 중…':'중단 중…'
          document.getElementById('detail').textContent='창을 닫지 마세요. 다음 작업이 있으면 다시 승인을 요청합니다.'
          try{await api('app-action',{page,id,allow})}catch{controller.abort()}
        }
        const ok=document.getElementById('allow')
        ok.textContent=action.read?'조회 승인':'내용 확인 후 실행 승인'
        ok.onclick=e=>{if(e.isTrusted)void decide(true)}
        document.getElementById('deny').onclick=()=>void decide(false)
      }catch{if(!finished)controller.abort()}
      finally{if(!finished)setTimeout(poll,650)}
    }
    if(body.apps)void poll()
    try{return await api('run',{...body,page,trackStart:Boolean(onStarted)},onStarted)}
    finally{finished=true;panel.hidden=true}
  }
  window.addEventListener('message',async event=>{
    if(event.origin!==origin||event.source!==window.opener||event.data?.type!=='yc-work'||busy)return
    const {id,employee,review,task}=event.data
    if(seen.has(id))return
    seen.add(id);busy=true
    try{
      status.textContent=employee.name+(review?' · 팀장 검토 중':' · 실행 준비 중')
      const provider=event.data.provider??'codex'
      if(!['codex','claude'].includes(provider))throw Error('직원 AI 설정을 확인하세요.')
      const state=await check()
      if(!state[provider])throw Error(provider==='claude'?'Claude Code에서 claude auth login을 실행하세요.':'Codex에서 codex login을 실행하세요.')
      const {page}=state
      const onStarted=event.data.trackStart===true&&!review?()=>{
        status.textContent=employee.name+' · 초안 작성 중'
        send({type:'yc-started',id})
      }:undefined
      const {result,usage}=await execute(page,{apps:event.data.apps,appAccess:event.data.appAccess,id:employee.id,team:employee.team,provider,employee,task,review,web:event.data.web===true&&!review},onStarted)
      send({type:'yc-output',id,result,usage})
      status.textContent='사무실에 저장 중…'
    }catch(error){send({type:'yc-output',id,error:error.message})}
    finally{busy=false}
  })
  try{const state=await check();send({type:'yc-ready',web:true,claudeWeb:true,apps:true,executionStart:true,profileContext:true,strictProfile:true,providers:{codex:state.codex,claude:state.claude}});status.textContent='업무를 받는 중…';window.opener.focus()}
  catch(error){send({type:'yc-error',error:error.message})}
}
}
