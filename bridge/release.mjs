import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {sign,generateKeyPairSync,createPublicKey} from 'node:crypto'
import {homedir} from 'node:os'
import {names,decode} from './bridge/verify.mjs'
const path=homedir()+'/.yc-office-release'
mkdirSync(path,{recursive:true,mode:0o700})
const pem=path+'/bridge-ed25519.pem'
if(!existsSync(pem)&&!existsSync('bridge/release.pem')){
 const {privateKey}=generateKeyPairSync('ed25519')
 writeFileSync(pem,privateKey.export({format:'pem',type:'pkcs8'}),{flag:'wx',mode:0o600})
}
const key=readFileSync(pem)
const pub=createPublicKey(key).export({format:'pem',type:'spki'})
if(existsSync('bridge/release.pem')&&readFileSync('bridge/release.pem','utf8')!==pub)throw Error('Key mismatch')
writeFileSync('bridge/release.pem',pub)
const files=Object.fromEntries(names.map(n=>[n,readFileSync(n,'utf8')]))
const version=files['bridge/service.mjs'].match(/version:'(\d+\.\d+\.\d+)'/)[1]
const payload=JSON.stringify({product:'YC-Office-Bridge/1',version,files})
const bytes=JSON.stringify({payload,signature:sign(null,Buffer.from(payload),key).toString('base64')})
decode(bytes,pub)
writeFileSync('stable.json',bytes)
