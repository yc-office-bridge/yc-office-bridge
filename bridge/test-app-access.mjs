import assert from 'node:assert/strict'
import {appWork} from './bridge/app-runner.mjs'
const connected=async()=>true
const apps=[{runtimeName:'Notion',id:'fixture',enabled:true,callable:true}]
const makeTool=(name,readOnlyHint)=>({name,inputSchema:{type:'object'},annotations:{readOnlyHint},_meta:{connector_id:'fixture',connector_name:'Notion'}})
const tools=[makeTool('notion.read',true),makeTool('notion.write',false)]
const signal=new AbortController().signal
const worker={name:'Editor',team:'yt',memory:'Saved memory',manual:'Saved manual'}
let calls=0
const withRuntime=(_signal,work)=>work(apps,tools,async tool=>{calls++;assert.equal(tool,'notion.read');return {ok:true}})
const denied={connected,withRuntime,planApp:async()=>({tool:'notion.write',arguments:{}})}
await assert.rejects(appWork(worker,'Read Notion',['Notion'],signal,()=>true,denied,undefined,{Notion:'read'}),/plan/)
assert.equal(calls,0)
let steps=0
const allowed={connected,withRuntime,planApp:async input=>{
  assert.match(input,/Saved memory/)
  assert.match(input,/Saved manual/)
  return steps++===0?{tool:'notion.read',arguments:{}}:{answer:'Observed'}
}}
const result=await appWork(worker,'Read Notion',['Notion'],signal,()=>true,allowed,undefined,{Notion:'read'})
assert.equal(result.answer,'Observed')
assert.equal(calls,1)
console.log('PASS installed callable connector, read-only grant, per-action approval and profile use')
