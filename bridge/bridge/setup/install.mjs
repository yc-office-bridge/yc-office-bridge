import {decode,newer} from '../verify.mjs'
import {execFileSync,spawn,spawnSync} from 'node:child_process'
import {appendFileSync,existsSync,readFileSync,writeFileSync,cpSync,copyFileSync,mkdirSync,rmSync,renameSync,mkdtempSync,chmodSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {createHash,verify} from 'node:crypto'
import {environment} from '../runner.mjs'
const win=process.platform==='win32'
if(!win&&process.platform!=='darwin')throw Error('macOS or Windows 11 required')
const src=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const root=join(win?process.env.LOCALAPPDATA:join(homedir(),'Library/Application Support'),'YC Office Bridge')
const service='com.remaxyc.officebridge'
const domain=win?'':'gui/'+process.getuid()
const plist=join(homedir(),'Library/LaunchAgents',service+'.plist')
const sys=win?join(process.env.SystemRoot,'System32'):'/usr/bin'
const startDir=win?execFileSync(join(sys,'WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',"[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false);[Environment]::GetFolderPath('Startup')"],{encoding:'utf8'}).trim():''
if(win&&!startDir)throw Error('Windows Startup folder unavailable')
const legacy=join(startDir,'YC Office Bridge 0.6.exe')
const watch=join(startDir,'YC Office Bridge.exe')
const flag=join(root,'enabled')
const node=win?'node.exe':'node'
const local='http://127.0.0.1:37881'
const cmd=process.argv[2]||'install'
const health=async()=>{try{
 const r=await fetch(local+'/health',{signal:AbortSignal.timeout(1600),redirect:'error'})
 if(!r.ok)return {unknown:true}
 const h=await r.json()
 return h.service==='YC Office Bridge'?h:{unknown:true}
}catch(e){if(e.cause?.code==='ECONNREFUSED')return null;return {unknown:true}}}
async function stop(){
 if(win){
  rmSync(flag,{force:true})
  for(let i=0;i<30;i++){
   try{rmSync(legacy,{force:true});rmSync(watch,{force:true});return}catch{await wait(400)}
  }
  throw Error('Close the previous YC Office Bridge and try again.')
 }
 if(existsSync(plist)){
  spawnSync('/bin/launchctl',['bootout',domain+'/'+service])
  rmSync(plist,{force:true})
 }
}
function start(){
 if(win){
  mkdirSync(startDir,{recursive:true})
  copyFileSync(join(src,'watch-'+process.arch+'.exe'),watch)
  writeFileSync(flag,'0.9.5')
  const child=spawn(watch,[],{detached:true,stdio:'ignore',windowsHide:true,cwd:root})
  child.unref()
  return
 }
 mkdirSync(dirname(plist),{recursive:true})
 const config={Label:service,ProgramArguments:[join(root,node),'--experimental-strip-types',join(root,'bridge/server.mjs')],WorkingDirectory:root,RunAtLoad:true,KeepAlive:true,ThrottleInterval:10,ProcessType:'Background',Umask:63,EnvironmentVariables:{HOME:homedir(),PATH:environment().PATH}}
 writeFileSync(plist,JSON.stringify(config),{mode:0o600})
 execFileSync('/usr/bin/plutil',['-convert','xml1',plist])
 execFileSync('/bin/launchctl',['bootstrap',domain,plist])
}
function prepareCodex(stage){
 const executable=win?'codex.exe':'codex'
 const bundled=join(root,'runtime/bin',executable)
 if(win&&existsSync(bundled))return bundled
 const existing=join(homedir(),'.local/bin',executable)
 if(win&&existsSync(existing)&&spawnSync(existing,['--version'],{env:environment()}).status===0)return existing
 const meta=JSON.parse(readFileSync(join(src,'bridge/setup/codex.json'),'utf8'))[process.platform+'-'+process.arch]
 const archive=join(stage,'codex.tgz')
 console.log('Downloading the official Codex CLI. Checking SHA-512 before installing.')
 execFileSync(join(sys,win?'curl.exe':'curl'),['-q','-fSL','--proto','=https','--proto-redir','=https','--retry','2','--connect-timeout','15','--max-time',win?'300':'90',meta.url,'-o',archive],{stdio:'ignore'})
 if('sha512-'+createHash('sha512').update(readFileSync(archive)).digest('base64')!==meta.integrity)throw Error('Codex integrity mismatch')
 execFileSync(join(sys,win?'tar.exe':'tar'),['-xzf',archive,'-C',stage])
 const target=(process.arch==='arm64'?'aarch64':'x86_64')+(win?'-pc-windows-msvc':'-apple-darwin')
 const vendor=join(stage,'package/vendor',target)
 execFileSync(join(vendor,'bin',executable),['--version'],{env:environment()})
 if(!win){renameSync(vendor,join(stage,'runtime'));return join(stage,'runtime/bin/codex')}
 if(existsSync(join(root,'runtime')))throw Error('Incomplete runtime. Remove Bridge and reinstall.')
 renameSync(vendor,join(root,'runtime'))
 return bundled
}
function report(code,message){
 const line='YC-Bridge ['+code+'] '+message
 console.log(line)
 try{appendFileSync(join(homedir(),'Library/Logs/YC-Office-Bridge-install.log'),line+'\n',{mode:0o600})}catch{}
}
async function waitForHealth(expected){
 for(let i=0;i<60;i++){
  const result=await health()
  if(expected===null?result===null:result?.version===expected)return true
  await wait(350)
 }
 return false
}
// Trust this historic issuer only for identifying the already installed 0.9.2.
// No code from its envelope is copied into the new installation or update feed.
const previous092='7acacbfe5da776acb95a90519646911a8746ac48143d32e48398ccca83e0cd61'
function installedRelease(active){
 const bytes=readFileSync(active)
 const currentKey=readFileSync(join(src,'bridge/release.pem'))
 try{return {version:decode(bytes,currentKey).version,legacy:false}}
 catch(err){
  if(err.message!=='Invalid signature')throw err
  const oldKey=readFileSync(join(root,'bridge/release.pem'))
  if(createHash('sha256').update(oldKey).digest('hex')!==previous092)throw err
  const {payload,signature}=JSON.parse(bytes)
  if(typeof payload!=='string'||typeof signature!=='string'||!verify(null,Buffer.from(payload),oldKey,Buffer.from(signature,'base64')))throw err
  const meta=JSON.parse(payload)
  if(meta.product!=='YC-Office-Bridge/1'||meta.version!=='0.9.2')throw Error('Invalid release')
  return {version:meta.version,legacy:true}
 }
}
let phase='start'
function reason(e){
 const allowed=['EACCES','EPERM','ENOENT','ENOSPC','EEXIST','EIO','ENOTDIR','EROFS','EDQUOT','EBUSY','EMFILE','ELOOP','EINVAL','ENAMETOOLONG']
 if(allowed.includes(e.code))return e.code
 if(e.message==='Invalid signature')return 'SIGNATURE'
 if(e.message==='Invalid release'||e instanceof SyntaxError)return 'FORMAT'
 return 'OTHER'
}
async function installMac(){
 phase='directory'
 const version='0.9.5'
 if(existsSync(join(root,'bridge/manual-install')))return failMac('M07','ZIP 설치본을 먼저 확인하세요.')
 if(!existsSync(root))mkdirSync(root,{recursive:true,mode:0o700})
 const lock=join(root,'.setup-lock')
 phase='lock'
 try{mkdirSync(lock)}catch(e){
  if(e.code==='EEXIST')return failMac('M20','설치 잠금 폴더가 있습니다. 이전 설치 상태를 확인하세요.')
  throw e
 }
 try{
 phase='health'
 const before=await health()
 if(before?.busy)return failMac('M21','진행 중인 업무가 끝난 뒤 다시 시도하세요.')
 if(before?.unknown||before&&!existsSync(plist))return failMac('M22','37881 포트를 다른 프로그램이 사용 중입니다.')
 if(before&&(typeof before.version!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(before.version)))return failMac('M41','기존 Bridge 버전을 확인하지 못했습니다. 기존 설치를 유지합니다.')
 if(before&&newer(before.version,version))return failMac('M23','더 최신 버전이 실행 중입니다. 기존 버전을 유지합니다.')
 phase='active'
 const active=join(root,'bridge/active.json')
 const previous=existsSync(active)?installedRelease(active):null
 if(previous?.legacy)report('M50','이전 0.9.2 업데이트 서명 확인 완료')
 if(previous&&newer(previous.version,version))
  return failMac('M23','기존 업데이트 버전이 더 높습니다.')
 phase='stage'
 const stage=mkdtempSync(join(root,'.install-'))
 const backup=join(stage,'backup')
 let retain=false
 try{
  phase='cli'
  const cli=join(root,'runtime/bin/codex')
  const checkCli=p=>existsSync(p)&&spawnSync(p,['--version'],{env:environment(),timeout:15000}).status===0
  let ready=checkCli(cli)||checkCli(join(homedir(),'.local/bin/codex'))
  report('M24','Codex 설치 상태 확인')
  if(!ready){
   try{ready=checkCli(prepareCodex(stage))}
   catch(e){report('M25',e.message==='Codex integrity mismatch'?'Codex 확인값 불일치. 해당 파일을 사용하지 않습니다.':'Codex 준비 실패. 공식 설치 안내에서 별도 설치 후 연결을 확인하세요.')}
  }
  if(!ready)report('M26','Codex를 사용할 수 없습니다. Bridge만 설치하고 계정 연결은 별도 확인합니다.')
  const replaceRuntime=ready&&existsSync(join(stage,'runtime'))
  if(before?.version===version&&!replaceRuntime&&!previous?.legacy){
   report('M27','동일한 버전이 정상 실행 중입니다. 중복 설치를 생략합니다.')
   return
  }
  phase='copy'
  for(const name of ['bridge','workspace'])cpSync(join(src,name),join(stage,name),{recursive:true})
  copyFileSync(process.execPath,join(stage,node))
  chmodSync(join(stage,node),0o755)
  execFileSync(join(stage,node),['--experimental-strip-types','--check',join(stage,'bridge/server.mjs')])
  const now=await health()
  if(now?.busy||now?.unknown||now?.version!==before?.version)return failMac('M28','실행 상태가 바뀌어 설치를 중단했습니다.')
  phase='backup'
  mkdirSync(backup,{mode:0o700})
  const hadPlist=existsSync(plist)
  if(hadPlist)copyFileSync(plist,join(backup,'old.plist'))
  const saved=[],added=[]
  try{
   report('M30','기존 실행 파일 보존 및 자동 시작 등록')
   await stop()
   if(!await waitForHealth(null))throw Error('port')
   for(const name of ['bridge','workspace',node,...(replaceRuntime?['runtime']:[]),'installed-0.6']){
    const target=join(root,name)
    if(existsSync(target)){renameSync(target,join(backup,name));saved.push(name)}
    if(name==='installed-0.6')writeFileSync(target,'YC Office Bridge')
    else renameSync(join(stage,name),target)
    added.push(name)
   }
   start()
   if(!await waitForHealth(version))throw Error('health')
   if(previous?.legacy){
    renameSync(backup,join(root,'.previous-0.9.2-'+stage.slice(-6)))
    try{report('M51','이전 0.9.2 설치 백업 보존 완료')}catch{}
   }
   try{report('M31','Bridge 0.9.5 실행 확인 완료 · 127.0.0.1:37881')}catch{}
  }catch(e){
   report(e.message==='port'?'M32':e.message==='health'?'M33':'M34','교체 또는 자동 시작 실패. 이전 설치로 복구합니다.')
   try{
    await stop()
    for(const name of added.reverse())renameSync(join(root,name),join(stage,name))
    for(const name of saved)renameSync(join(backup,name),join(root,name))
    if(hadPlist){
     copyFileSync(join(backup,'old.plist'),plist)
     if(spawnSync('/bin/launchctl',['print',domain+'/'+service]).status!==0)execFileSync('/bin/launchctl',['bootstrap',domain,plist])
    }
    if(before&&!await waitForHealth(before.version))throw Error('previous')
    report('M35','이전 상태 복구 완료')
   }catch{retain=true;report('M36','복구 확인 실패. 백업을 유지했습니다. 담당자에게 문의하세요.')}
   throw Error('install')
  }
 }finally{if(!retain)rmSync(stage,{recursive:true,force:true})}
 }finally{rmSync(lock,{recursive:true,force:true})}
}
function failMac(code,message){report(code,message);throw Error('install')}

async function main(){
 if(!win&&cmd==='install')return installMac()
 if(existsSync(join(root,'bridge/manual-install')))throw Error('Remove the ZIP edition with its own Remove command before installing this edition.')
 const before=await health()
 if(before?.busy)throw Error('An office job is running. Wait until it finishes.')
 if(cmd==='remove'){
  await stop()
  if(existsSync(join(root,'installed-0.6')))rmSync(root,{force:true,recursive:true,maxRetries:5,retryDelay:400})
  console.log('YC Office Bridge automatic startup removed. Codex login is unchanged.')
  return
 }
 if(before?.unknown||before&&!(win?(existsSync(watch)||existsSync(legacy)):existsSync(plist)))throw Error('Port 37881 is busy. Stop any older Bridge terminal first.')
 if(src===root)throw Error('Run the installer from the extracted download.')
 if(!existsSync(root))mkdirSync(root,{recursive:true,mode:0o700})
 const stage=mkdtempSync(join(root,'.install-'))
 try{
  try{prepareCodex(stage)}catch(e){if(!existsSync(join(homedir(),'.local/bin',win?'claude.exe':'claude')))throw e;console.warn('Codex unavailable. Check the connection panel.')}
  for(const dir of ['bridge','workspace'])cpSync(join(src,dir),join(stage,dir),{recursive:true})
  copyFileSync(process.execPath,join(stage,node))
  if(!win)chmodSync(join(stage,node),0o755)
  execFileSync(join(stage,node),['--experimental-strip-types','--check',join(stage,'bridge/server.mjs')])
  await stop()
  for(let i=0;i<20&&await health();i++)await wait(250)
  if(await health())throw Error('The previous service is still running.')
  for(const name of ['bridge','workspace',node]){
   rmSync(join(root,name),{force:true,recursive:true,maxRetries:5,retryDelay:300})
   renameSync(join(stage,name),join(root,name))
  }
  writeFileSync(join(root,'installed-0.6'),'YC Office Bridge')
  start()
 }finally{rmSync(stage,{recursive:true,force:true})}
 for(let i=0;i<50;i++){
  await wait(400)
  if((await health())?.version==='0.9.5'){
   console.log('YC Office Bridge 0.9.5 is running. Automatic startup enabled.')
   console.log('Open http://127.0.0.1:37881 to check your AI accounts.')
   return
  }
 }
 throw Error('Automatic startup was not confirmed. Check login item settings.')
}
main().catch(e=>{if(win)console.error(e.message);else if(e.message!=='install'){
 const info={directory:['M42','설치 폴더 준비'],lock:['M43','설치 잠금'],health:['M44','실행 상태 확인'],active:['M45','이전 업데이트 확인'],stage:['M46','임시 폴더 생성'],cli:['M47','AI 도구 확인'],copy:['M48','실행 파일 준비'],backup:['M49','기존 설치 백업']}
 const [id,label]=info[phase]||['M40','설치 준비']
 report(id,label+' 실패 ('+reason(e)+'). 이 번호와 괄호 안 코드만 담당자에게 알려 주세요.')
};process.exitCode=1})
