import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loginOK} from './bridge/runner.mjs'
import {appState} from './bridge/app-status.mjs'
const auth={loggedIn:true,authMethod:'claude.ai',apiProvider:'firstParty'}
assert(loginOK('claude',JSON.stringify(auth)))
for(const fields of [{loggedIn:false},{apiKeySource:'env'},{authMethod:'apiKey'},{apiProvider:'bedrock'}])assert(!loginOK('claude',JSON.stringify({...auth,...fields})))
assert(!loginOK('codex','Logged in using API key'))
const entry={runtimeName:'Gmail',enabled:true,callable:true}
assert.equal(appState([entry],'Gmail'),'ready')
assert.equal(appState([entry,entry],'Gmail'),'multiple')
assert.equal(appState([{...entry,enabled:false}],'Gmail'),'restricted')
const windows=readFileSync('bridge/runner.mjs','utf8')
 .replace("process.platform==='win32'",'true')
 .replace("import { existsSync } from 'node:fs'","const existsSync=p=>p.endsWith('/.local/bin/claude.exe')||p.endsWith('/.local/bin/codex.exe')")
 .replace("import { spawn, execFile } from 'node:child_process'","import { spawn } from 'node:child_process'; const execFile=(file,args,options,cb)=>{globalThis.command={file,args,options};cb(null)}")
Object.assign(process.env,{SystemRoot:'Windows',ProgramFiles:'Programs',LOCALAPPDATA:'local',ANTHROPIC_API_KEY:'fixture',OPENAI_API_KEY:'fixture'})
const test=await import('data:text/javascript;base64,'+Buffer.from(windows).toString('base64'))
for(const action of ['codex','claude','session']){
 await test.openConsole(action)
 const {file,args,options:{env}}=globalThis.command
 assert(file.endsWith('powershell.exe'))
 assert(env.YC_EXEC.endsWith(action==='codex'?'codex.exe':'claude.exe'))
 assert(!env.ANTHROPIC_API_KEY&&!env.OPENAI_API_KEY)
 assert(args.at(-1).includes(['forced_login_method=chatgpt','auth login --claudeai','USERPROFILE'][['codex','claude','session'].indexOf(action)]))
}
await assert.rejects(test.openConsole('custom'))
console.log('PASS simulated Windows commands, isolated environment, login and connector states')
