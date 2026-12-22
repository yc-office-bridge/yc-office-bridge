// Windows and macOS. Never print private key material or place it in the checkout.
import {generateKeyPairSync,createPublicKey} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
const repo=process.argv[2]
if(!/^[\w-]+\/[\w.-]+$/.test(repo||'')||repo.toLowerCase()==='ychanminyun/remax-yc-office-handoff')throw Error('Use your own OWNER/REPO')
const gh=(args,input)=>execFileSync('gh',args,{input,encoding:'utf8'})
const info=JSON.parse(gh(['api','repos/'+repo]))
if(info.full_name.toLowerCase()!==repo.toLowerCase()||info.private||!info.permissions.admin)throw Error('Use your own public repository')
const dir=join(homedir(),'.yc-office-release',repo)
mkdirSync(dir,{recursive:true,mode:0o700})
const path=join(dir,'bridge-ed25519.pem')
const branches=gh(['api','--paginate','repos/'+repo+'/branches','--jq','.[].name']).split('\n')
const existing=gh(['secret','list','-R',repo,'--json','name','--jq','.[].name']).split('\n').includes('BRIDGE_KEY')
if(existing)throw Error('BRIDGE_KEY already configured. Do not rotate it.')
if(!existsSync(path)){
 if(branches.includes('bridge-dist'))throw Error('Restore the original private key from backup')
 writeFileSync(path,generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600,flag:'wx'})
}
const key=readFileSync(path)
if(branches.includes('bridge-dist')){
 const prev=JSON.parse(gh(['api','repos/'+repo+'/contents/manifest.json?ref=bridge-dist','-H','Accept: application/vnd.github.raw+json']))
 if(createPublicKey(key).export({format:'pem',type:'spki'})!==prev.publicKey)throw Error('Key mismatch')
}
gh(['secret','set','BRIDGE_KEY','-R',repo],key)
console.log('BRIDGE_KEY registered. Back up the local key privately.')
