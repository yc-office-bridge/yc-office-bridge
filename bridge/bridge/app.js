import {readRunResponse} from './direct.js'

const $=id=>document.getElementById(id)
const providers=['codex','claude']
const preset=new URLSearchParams(location.hash.slice(1))
let data,provider,abort,employee
const local='http://127.0.0.1:8090'
const hosted='https://office.example.invalid'
const office=preset.get('origin')===hosted?hosted:local
let requested,workflow
function progress(step,fields={}){
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>done(false),15000)
    function done(ok){
      clearTimeout(timeout)
      window.removeEventListener('message',listen)
      if(ok)resolve()
      else reject(Error('사이트 저장을 확인하지 못했습니다. 원래 창과 기록을 확인하세요.'))
    }
    function listen(e){
      if(e.origin===office&&e.source===window.opener&&e.data?.type==='saved'&&e.data.id===workflow.id&&e.data.step===step)done(e.data.ok)
    }
    window.addEventListener('message',listen)
    window.opener?.postMessage({type:'progress',id:workflow.id,step,...fields},office)
  })
}
const profile=preset.get('profile')==='1'
const expired=new Set()
if(profile){
  window.addEventListener('message',event=>{
    if(event.source!==window.opener||event.origin!==office||event.data?.type!=='employee'||employee)return
    employee=event.data.employee
    $('search').disabled=true
    $('search-label').title='직원 프로필의 권한에 따라 조사 요청 시 자동으로 적용됩니다.'
    getPolicy($('task').value).then(p=>{$('search').disabled=!(p.web||p.ask);$('search').checked=(p.web||p.ask)&&p.search}).catch(()=>{})
    if(providers.includes(event.data.provider))requested=event.data.provider
    if(typeof event.data.task==='string')$('task').value=event.data.task.slice(0,12000)
    $('agent').disabled=$('team').disabled=true
    document.querySelector('footer').textContent='직원 프로필 · 실행하면 역할, 매뉴얼, 지시 내용을 선택한 AI로 보냅니다. 결과는 요청한 직원 프로필에도 표시됩니다.'
    if(event.data.workflow){
      workflow=event.data.workflow
      requested='codex'
      $('task').readOnly=true
      $('flow-info').textContent='초안 작성 후 '+workflow.lead.name+' 검토까지 Codex를 두 번 실행합니다. '+(workflow.demo?'이 브라우저의 데모 기록에 저장됩니다.':'사무실에 업무와 결과가 공유됩니다.')
      document.querySelector('footer').textContent='결과 저장을 위해 원래 사이트와 이 창을 계속 열어 두세요.'
    }
    check(true)
  })
  $('state').textContent='직원 프로필을 기다립니다. 연결되지 않으면 사무실에서 다시 열어 주세요.'
  window.opener?.postMessage({type:'ready',workflow:1,access:true,executionStart:true},office)
}
const history=[]
async function api(route,payload={},onStarted){
  const response=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-YC-Bridge':'1'},body:JSON.stringify(payload),signal:route==='run'?abort.signal:undefined})
  const body=await readRunResponse(response,onStarted)
  if(body.expired)expired.add(payload.provider)
  if(!response.ok||body.error)throw Error(body.error||'연결을 확인해 주세요.')
  return body
}
const current=()=>data.staff.find(a=>a.team===$('team').value&&a.id===$('agent').value)
function choose(p){
  if(workflow)p='codex'
  if(!p)return
  $('search-label').hidden=p!=='codex'
  provider=p
  providers.forEach(id=>$(id).setAttribute('aria-pressed',String(id===p)))
  $('go').disabled=false
  $('go').textContent=current().name+' · '+(p==='codex'?'Codex':'Claude Code')+(data[p]?(p==='claude'?'에서 직접 보내기':' 실행'):' 연결하기')
}
function select(){
  const a=current()
  $('role').textContent=[a.role,a.manual].filter(Boolean).join(' · ')
  choose(localStorage.getItem('yc.provider.'+a.team+'.'+a.id)==='codex'?'codex':
    localStorage.getItem('yc.provider.'+a.team+'.'+a.id)==='claude'?'claude':
    data.codex||!data.claude?'codex':'claude')
}
function list(){
  renderLinks()
  $('agent').replaceChildren(...data.staff.filter(a=>a.team===$('team').value).map(a=>new Option(a.room+' · '+a.name,a.id)))
  select()
}
async function check(initial=false){
  $('fields').disabled=$('check').disabled=true
  try{
    data=await api('status')
    $('inventory').replaceChildren()
    $('version').textContent=(await (await fetch('/health')).json()).version
    $('native').hidden=data.platform!=='darwin'
    if(employee)data.staff=[employee]
    for(const p of providers){
      if(expired.has(p))data[p]=false
      const state=data[p]?'연결됨':!data.installed[p]?'설치 필요':expired.has(p)?'인증 만료':'로그인 확인 필요'
      $(p).disabled=!!workflow&&p!=='codex'
      $(p).querySelector('small').textContent=$(p).disabled?'자동 검토는 Codex 전용':state
      $(p+'-state').textContent=state
      $(p+'-state').dataset.ok=String(data[p])
      const button=$('login-'+p)
      button.textContent=data[p]?'선택':data.installed[p]?'로그인':'설치 안내'
      button.disabled=!!workflow&&p==='claude'
    }
    if(initial||!current()){
      const a=employee||data.staff.find(a=>a.team===preset.get('team'))
      if(a)$('team').value=a.team
      list()
      if(a){$('agent').value=a.id;select();if(a.ai==='chatgpt'||a.ai==='claude')choose(a.ai==='chatgpt'?'codex':'claude')}
    }else choose(provider)
    if(initial&&requested)choose(requested)
    if(employee)window.opener?.postMessage({type:'availability',codex:data.codex,claude:data.claude},office)
    $('fields').disabled=false
    if(initial)$('state').textContent=employee?'직원과 업무 내용을 확인한 뒤 실행하세요.':'담당 직원과 AI를 선택하세요.'
    $('guide').textContent=workflow?'자동 검토는 Codex 전용입니다.':'Codex는 자동 실행하며 Claude Code는 공식 터미널에서 직접 전송합니다.'
    return true
  }catch{$('state').textContent='Bridge 연결을 확인하세요.';return false}
  finally{$('check').disabled=false}
}
$('team').onchange=list
$('agent').onchange=select
for(const p of providers){
  $(p).onclick=()=>{choose(p);if(!data[p]){$('notice').textContent='위 연결 카드에서 설치 또는 로그인을 진행하세요.';$('login-'+p).focus()}}
  $('login-'+p).onclick=()=>{if(!data||abort||pending||$('check').disabled)return;choose(p);if(!data[p])connect(p);else $('task').focus()}
}
$('check').onclick=async()=>{if(profile&&!employee)return;expired.clear();if(await check())$('state').textContent='로그인 상태를 업데이트했습니다.'}
function show(item){
  $('state').textContent=item.label
  $('output').textContent=item.result
  $('copy').disabled=false
}
function getPolicy(task){
  return new Promise((resolve,reject)=>{
    const nonce=crypto.randomUUID()
    const timer=setTimeout(()=>{window.removeEventListener('message',listen);reject(Error('직원 권한을 확인하지 못했습니다.'))},8000)
    function listen(e){
      if(e.origin!==office||e.source!==window.opener||e.data?.type!=='yc-policy'||e.data.nonce!==nonce)return
      clearTimeout(timer);window.removeEventListener('message',listen);resolve(e.data)
    }
    window.addEventListener('message',listen)
    window.opener?.postMessage({type:'yc-access',nonce,task},office)
  })
}
$('form').onsubmit=async e=>{
  e.preventDefault()
  if(abort||!$('task').value.trim())return
  if(!data[provider])return connect(provider)
  if(provider==='claude')return handoff()
  const a=current(),task=$('task').value.trim()
  const label=[a.team.toUpperCase(),a.name,provider].join(' · ')
  localStorage.setItem('yc.provider.'+a.team+'.'+a.id,provider)
  abort=new AbortController()
  $('fields').disabled=$('check').disabled=$('copy').disabled=$('clear').disabled=true
  $('stop').hidden=false
  $('state').textContent=label+(workflow?' · 실행 준비 중':' · 실행 중')
  $('output').textContent='결과를 기다리고 있습니다.'
  if(matchMedia('(max-width:760px)').matches)$('stop').scrollIntoView({block:'start'})
  let started=false,draft=''
  try{
    if(profile&&provider==='codex'){
      const policy=await getPolicy(task)
      if(policy.ask&&(policy.search||$('search').checked)){
        if(!confirm(a.name+' · 이번 업무에 공개 웹 검색을 허용할까요? 검색어가 외부로 전송됩니다.'))throw Error('검색 승인을 거절했습니다.')
        policy.web=true
      }
      if(!policy.web&&($('search').checked||policy.search))throw Error('직원 프로필에서 공개 웹 검색 권한을 허용하세요.')
      $('search').checked=policy.web&&(policy.search||$('search').checked)
    }
    const onStarted=workflow?async ()=>{
      await progress('start',{executionStarted:true})
      started=true
      $('state').textContent=label+' · 실행 중'
    }:undefined
    const {result}=await api('run',{id:a.id,team:a.team,provider,task,page:data.page,employee,web:$('search').checked,trackStart:Boolean(onStarted)},onStarted)
    if(workflow){
      draft=result
      $('output').textContent=result
      $('state').textContent='초안 저장 · 팀장 검토 중'
      await progress('draft',{result})
      if(abort.signal.aborted)throw Error('cancel')
      const lead=workflow.lead
      const fresh=await api('status')
      const reviewed=await api('run',{team:a.team,id:lead.id,employee:lead,provider:'codex',review:true,task:JSON.stringify({request:task,draft}),page:fresh.page})
      const decision=JSON.parse(reviewed.result.replace(/^```(?:json)?\s*|\s*```$/g,''))
      if(typeof decision.pass!=='boolean'||!decision.review?.trim())throw Error('검토 형식 오류')
      await progress('review',{pass:decision.pass,review:decision.review})
      started=false
      show({label:label+(decision.pass?' · 검토 완료':' · 수정 필요'),result:draft+'\n\n'+lead.name+' · '+decision.review})
      return
    }
    const item={label:label+($('search').checked&&provider==='codex'?' · 웹 검색 확인':'')+' · 완료',result}
    if(employee)window.opener?.postMessage({type:'result',team:a.team,id:a.id,result,provider},office)
    show(item)
    history.unshift(item)
    const button=document.createElement('button')
    button.textContent=label+' — '+task.slice(0,45)
    button.onclick=()=>{if(!abort)show(item)}
    $('history').prepend(button)
    if(history.length>20){history.pop();$('history').lastChild.remove()}
  }catch(err){
    $('state').textContent=label+' · '+(abort.signal.aborted?'중단됨':'실행 실패')
    if(started)await progress('fail').catch(()=>{})
    $('output').textContent=(draft?draft+'\n\n':'')+(abort.signal.aborted?'이미 사용된 분량은 차감될 수 있습니다.':err.message)
    if(draft)$('copy').disabled=false
  }finally{
    $('stop').hidden=true
    $('clear').disabled=false
    if(workflow){$('check').disabled=true;$('fields').disabled=true}else await check()
    abort=null
  }
}
$('stop').onclick=()=>abort?.abort()
$('clear').onclick=()=>{history.length=0;$('history').replaceChildren();$('output').textContent='';$('copy').disabled=true;$('state').textContent='기록을 비웠습니다.';$('task').value=''}
$('copy').onclick=async()=>{await navigator.clipboard.writeText($('output').textContent);$('copy').textContent='복사됨';setTimeout(()=>$('copy').textContent='복사',1400)}
for(const id of providers)$('open-'+id).onclick=async()=>{
  const a=data&&current()
  if(!a||abort||!$('task').value.trim()){
    $('native-state').textContent='연결 확인 후 업무 내용을 입력하세요.'
    return
  }
  try{
    await navigator.clipboard.writeText([a.room+' · '+a.name,a.role,a.manual,$('task').value.trim()].filter(Boolean).join('\n\n'))
    await api('open-app',{page:data.page,provider:id})
    $('native-state').textContent='복사했습니다. 전송 전 앱의 개인 계정을 확인하세요.'
  }catch{$('native-state').textContent='앱 설치와 클립보드 권한을 확인한 후 다시 시도하세요.'}
}
let pending,loginTimer
async function connect(p){
  if(!data.installed[p]){
    window.open(p==='claude'?'https://code.claude.com/docs/en/setup':'https://developers.openai.com/codex/cli/','_blank','noopener,noreferrer')
    $('notice').textContent='공식 CLI 설치 후 연결 다시 확인을 누르세요.'
    return
  }
  try{
    await api('console',{page:data.page,action:p})
    $('notice').textContent='공식 터미널에서 구독 로그인을 완료하세요. 인증 코드는 Bridge에 입력하지 마세요.'
    clearInterval(loginTimer)
    let count=0
    loginTimer=setInterval(async()=>{
      if(++count>36||abort||pending)return clearInterval(loginTimer)
      if($('check').disabled)return
      expired.delete(p)
      if(await check()&&data[p]){
        clearInterval(loginTimer)
        $('notice').textContent=(p==='codex'?'ChatGPT':'Claude')+' 연결을 확인했습니다.'
      }
    },5000)
  }catch(e){$('notice').textContent=e.message}
}
async function handoff(){
  if(workflow||pending)return
  const a=current()
  const prompt=['직원 업무 지시 · 텍스트로만 답변해 주세요. 도구 사용, 파일 변경, 외부 전송 금지.',a.room,a.name,a.role,a.manual,$('task').value.trim()].filter(Boolean).join('\n\n')
  if(!confirm('직원 역할과 지시문을 클립보드에 복사하고 Claude Code를 열까요? 공식 앱에서 계정과 사용량을 확인한 후 직접 붙여넣어 전송하세요.'))return
  $('fields').disabled=$('check').disabled=$('clear').disabled=true
  pending=a
  try{
    await navigator.clipboard.writeText(prompt)
    await api('console',{page:data.page,action:'session'})
    $('state').textContent='Claude Code 입력창을 확인한 뒤 붙여넣고 전송하세요. 일반 셸에는 붙여넣지 마세요. 답변을 아래에 붙여넣으면 결과에 반영됩니다.'
    $('manual').hidden=false
    $('answer').scrollIntoView({block:'center'})
  }catch(e){$('state').textContent=e.message;endManual()}
}
function endManual(){
  pending=null
  $('manual').hidden=true
  $('answer').value=''
  $('fields').disabled=$('check').disabled=$('clear').disabled=false
}
$('discard').onclick=()=>{endManual();$('state').textContent='결과 입력을 취소했습니다. 열린 터미널은 직접 종료하세요.'}
$('return').onclick=()=>{
  const result=$('answer').value.trim()
  if(!pending||!result)return
  if(employee&&!confirm('직접 입력한 결과를 사무실 창에도 보낼까요?'))return
  show({label:pending.name+' · Claude Code · 직접 입력',result})
  if(employee)window.opener?.postMessage({type:'result',team:pending.team,id:pending.id,result,provider:'claude',manual:true},office)
  endManual()
}

const catalog={'Google':'https://myaccount.google.com/','Gmail':'https://mail.google.com/','Google Drive':'https://drive.google.com/','Google Calendar':'https://calendar.google.com/','Google Contacts':'https://contacts.google.com/',YouTube:'https://www.youtube.com/account',Notion:'https://www.notion.so/',Dropbox:'https://www.dropbox.com/home',Slack:'https://slack.com/signin',Figma:'https://www.figma.com/',Canva:'https://www.canva.com/',GitHub:'https://github.com/',Linear:'https://linear.app/',Airtable:'https://airtable.com/'}
for(const name of Object.keys(catalog))$('service').add(new Option(name,name))
const pinKey=()=>'yc.links.'+$('team').value
function links(){
  try{const list=JSON.parse(localStorage.getItem(pinKey())||'[]');return list.filter(v=>v&&Object.hasOwn(catalog,v.name)&&typeof v.alias==='string').slice(0,30)}catch{return []}
}
function save(list){
  try{localStorage.setItem(pinKey(),JSON.stringify(list));renderLinks()}catch{$('notice').textContent='브라우저 저장 권한을 확인하세요.'}
}
function renderLinks(){
  $('pins').textContent=$('team').selectedOptions[0]?.text+' · 내 바로가기'
  $('shortcuts').replaceChildren()
  const list=links()
  list.forEach(({name,alias},i)=>{
    const row=document.createElement('div'),link=document.createElement('a'),del=document.createElement('button')
    link.href=catalog[name];link.target='_blank';link.rel='noreferrer';link.textContent=[name,alias].filter(Boolean).join(' · ')
    del.textContent='삭제';del.onclick=()=>save(list.filter((_,n)=>n!==i))
    row.append(link,del);$('shortcuts').append(row)
  })
}
$('add').onsubmit=e=>{
  e.preventDefault()
  const name=$('service').value,alias=$('alias').value.trim(),list=links()
  if(list.some(v=>v.name===name&&v.alias===alias)||list.length>=30)return
  save([...list,{name,alias}]);$('alias').value=''
}
$('refresh').onclick=async()=>{
  $('refresh').disabled=true
  $('inventory').textContent='연결 상태를 조회하고 있습니다…'
  try{
    const {apps}=await api('connections',{page:data.page})
    $('inventory').replaceChildren()
    for(const [name,state] of Object.entries(apps)){
      const row=document.createElement('span')
      row.dataset.ok=String(state==='ready')
      row.textContent=name+' · '+({ready:'호출 가능',missing:'미등록',restricted:'권한 제한',multiple:'계정 선택 필요',unknown:'확인 불가'}[state])+(name==='YouTube'?' (자동 실행 미지원)':'')
      $('inventory').append(row)
    }
  }catch(e){$('inventory').textContent=e.message}
  finally{$('refresh').disabled=false}
}
if(preset.get('status')==='1'&&window.opener&&office===hosted){
  document.querySelector('main').textContent='이 컴퓨터의 구독 로그인을 확인하고 있습니다. 업무는 실행하지 않습니다.'
  document.querySelector('footer').textContent='사무실에 설치 상태, Bridge 버전과 로그인 여부를 전달합니다.'
  try{
    const {codex,claude,installed,platform}=await api('status')
    const {version}=await (await fetch('/health',{cache:'no-store'})).json()
    window.opener.postMessage({type:'availability',codex,claude,installed,platform,version,strictProfile:true},office)
    document.querySelector('main').textContent='확인 완료 · 사무실로 돌아가세요.'
  }catch{document.querySelector('main').textContent='로그인 확인 실패 · Bridge를 다시 시작하세요.'}
}else if(!profile)await check(true)
