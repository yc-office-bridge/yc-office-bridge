import assert from 'node:assert/strict'
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const root=await mkdtemp(join(tmpdir(),'yc-profile-test-'))
const binary=join(root,'provider')
const skill=join(root,'SKILL.md')
await writeFile(skill,'Use the verified profile checklist.')
await writeFile(binary,'#!/usr/bin/env node\n'+`
const fs=require('node:fs');
const readline=require('node:readline');
const args=process.argv.slice(2);
if(args[0]==='login')return console.log('Logged in using ChatGPT');
if(args[0]==='auth')return console.log(JSON.stringify({loggedIn:true,authMethod:'claude.ai',apiProvider:'firstParty'}));
if(args[0]==='app-server'){
  readline.createInterface({input:process.stdin}).on('line',line=>{
    const q=JSON.parse(line);
    const result=q.id===1?{}:q.id===2?{data:[{skills:[{name:'policy-check',path:${JSON.stringify(skill)},enabled:true}]}]}:
      {marketplaces:[{plugins:[{id:'qa@market',name:'QA',enabled:true,installed:true}]}]};
    if(q.id)console.log(JSON.stringify({id:q.id,result}));
  });
  return;
}
const prompt=fs.readFileSync(0,'utf8');
if(args[args.indexOf('--tools')+1]==='WebSearch'){
  if(!args.includes('--restricted')||args[args.indexOf('--allowedTools')+1]!=='WebSearch'||!args.includes('--strict-mcp-config')||prompt.includes('FIXTURE'))process.exit(10);
  const emit=x=>console.log(JSON.stringify(x));
  emit({type:'stream_event',event:{type:'message_start'}});
  emit({type:'assistant',message:{content:[{type:'tool_use',id:'a',name:'WebSearch'}]}});
  emit({type:'user',message:{content:[{type:'tool_result',tool_use_id:prompt.includes('mismatch')?'b':'a',is_error:prompt.includes('denied'),content:'Links: [{"url":"https://example.org/"}]'}]}});
  return emit({type:'result',subtype:'success',result:'https://example.org/'});
}
if(!prompt.includes('MANUAL_FIXTURE')||!prompt.includes('MEMORY_FIXTURE'))process.exit(7);
if(args[0]==='exec'){
  if(!prompt.includes('Use the verified profile checklist.')||!prompt.includes('verifiedPlugins'))process.exit(8);
  console.log('{"type":"turn.started"}');
  console.log('{"type":"item.completed","item":{"type":"agent_message","text":"Codex result"}}');
  console.log('{"type":"turn.completed"}');
}else{
  if(!args.includes('--restricted')||!args.includes('--strict-mcp-config')||!args.includes('--no-session-persistence')||
     args[args.indexOf('--tools')+1]!=='')process.exit(9);
  console.log('{"type":"system","subtype":"init"}');
  console.log('{"type":"stream_event","event":{"type":"message_start"}}');
  console.log(JSON.stringify({type:'result',subtype:'success',result:prompt.includes('https://example.org/')?'See https://example.org/':'Claude result'}));
}
`,{mode:0o700})
try {
  const path=join(root,'runner.mjs')
  const source=await readFile(new URL('./bridge/runner.mjs',import.meta.url),'utf8')
  await writeFile(path, source.replace('function findCLI(name){','function findCLI(name){return '+JSON.stringify(binary)+';'))
  const {run}=await import(path)
  const staff={team:'yt',room:'Test',name:'Editor',role:'Draft',manual:'MANUAL_FIXTURE',memory:'MEMORY_FIXTURE'}
  let starts=0
  const signal=new AbortController().signal
  const start=()=>starts++
  assert.equal(await run('codex',{...staff,skills:['policy-check'],plugins:[{name:'QA',nativeId:'qa@market'}]},'Draft',signal,false,false,false,undefined,start),'Codex result')
  assert.equal(await run('claude',staff,'Draft',signal,false,false,false,undefined,start),'Claude result')
  assert.equal(starts,2)
  await assert.rejects(run('codex',{...staff,plugins:[{name:'Missing'}]},'Draft',signal),/plugin/)
  await assert.rejects(run('claude',staff,'Draft',signal,true),/restricted/)
  const strict={...staff,strictProfile:true}
  assert.match(await run('claude',strict,'Public search',signal,true,false,false,undefined,start),/WebSearch/)
  assert.equal(starts,3)
  for(const failure of ['mismatch','denied'])await assert.rejects(run('claude',strict,failure,signal,true),/search/)
  await assert.rejects(run('claude',strict,'review',signal,true,true),/restricted/)
  console.log('PASS saved profile, scoped installed skills/plugins, Codex and Claude routing and real start event parsing (fixture)')
} finally {
  await rm(root,{recursive:true,force:true})
}
