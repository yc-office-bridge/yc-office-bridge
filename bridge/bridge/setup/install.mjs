import {execFileSync,spawn,spawnSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,cpSync,copyFileSync,mkdirSync,rmSync,renameSync,mkdtempSync,chmodSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {createHash} from 'node:crypto'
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
  writeFileSync(flag,'0.9.4')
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
 if(existsSync(bundled))return bundled
 const existing=join(homedir(),'.local/bin',executable)
 if(existsSync(existing)&&spawnSync(existing,['--version'],{env:environment()}).status===0)return existing
 const meta=JSON.parse(readFileSync(join(src,'bridge/setup/codex.json'),'utf8'))[process.platform+'-'+process.arch]
 const archive=join(stage,'codex.tgz')
 console.log('Downloading the official Codex CLI. Checking SHA-512 before installing.')
 execFileSync(join(sys,win?'curl.exe':'curl'),['-q','-fSL','--proto','=https','--proto-redir','=https','--retry','2','--max-time','300',meta.url,'-o',archive],{stdio:'ignore'})
 if('sha512-'+createHash('sha512').update(readFileSync(archive)).digest('base64')!==meta.integrity)throw Error('Codex integrity mismatch')
 execFileSync(join(sys,win?'tar.exe':'tar'),['-xzf',archive,'-C',stage])
 const target=(process.arch==='arm64'?'aarch64':'x86_64')+(win?'-pc-windows-msvc':'-apple-darwin')
 const vendor=join(stage,'package/vendor',target)
 execFileSync(join(vendor,'bin',executable),['--version'],{env:environment()})
 if(existsSync(join(root,'runtime')))throw Error('Incomplete runtime. Remove Bridge and reinstall.')
 renameSync(vendor,join(root,'runtime'))
 return bundled
}
async function main(){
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
 mkdirSync(root,{recursive:true,mode:0o700})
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
  if((await health())?.version==='0.9.4'){
   console.log('YC Office Bridge 0.9.4 is running. Automatic startup enabled.')
   console.log('Open http://127.0.0.1:37881 to check your AI accounts.')
   return
  }
 }
 throw Error('Automatic startup was not confirmed. Check login item settings.')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
