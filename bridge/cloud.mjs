// Runs in a clean checkout. Only files in the dedicated distribution tree are published.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,existsSync} from 'node:fs'
import {createHash,createPrivateKey,createPublicKey} from 'node:crypto'
import {join,resolve} from 'node:path'
import {decode,newer} from './bridge/verify.mjs'
const [mode,dir,origin]=process.argv.slice(2)
const read=p=>readFileSync(p,'utf8')
const manifest=join(dir,'manifest.json')
const previous=existsSync(manifest)?JSON.parse(read(manifest)):null
if(new URL(origin).origin!==origin||!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(origin)||origin.endsWith('.invalid'))throw Error('Expected a canonical HTTPS site origin')
if(previous && previous.origin!==origin)throw Error('Different site. Use a separate distribution repository.')
if(mode==='key'){
 const key=createPrivateKey(process.env.BRIDGE_KEY||'')
 if(key.asymmetricKeyType!=='ed25519')throw Error('Expected an Ed25519 signing key')
 const pub=createPublicKey(key).export({type:'spki',format:'pem'})
 if(previous && previous.publicKey!==pub)throw Error('Signing identity changed')
 const folder=resolve(process.env.HOME,'.yc-office-release')
 mkdirSync(folder,{recursive:true,mode:0o700})
 writeFileSync(join(folder,'bridge-ed25519.pem'),key.export({format:'pem',type:'pkcs8'}),{flag:'wx',mode:0o600})
}else if(mode==='stage'){
 const pub=read('bridge/bridge/release.pem')
 const source='public/downloads/bridge/'
 const {version,files}=decode(read(source+'stable.json'),pub)
 if(previous && (pub!==previous.publicKey || !newer(version,previous.version)))throw Error('Keep signing key and increment Bridge version')
 const loader=read('bridge/bridge/server.mjs')
 if(origin==='https://ai.yc-realty-6578.chatgpt.site'&&!loader.includes('https://raw.githubusercontent.com/yc-office-bridge/yc-office-bridge/bridge-dist/stable.json'))throw Error('Missing public signed feed')
 if(!loader.includes(origin+'/downloads/bridge/stable.json'))throw Error('Wrong update URL')
 for(const name of ['bridge/service.mjs','bridge/direct.js','bridge/app.js'])if(!files[name].includes(origin))throw Error('Wrong site '+name)
 const downloads=JSON.parse(read('workspace/bridge-downloads.json'))
 mkdirSync(dir,{recursive:true})
 for(const [os,ext,magic] of [['macOS','pkg','xar!'],['Windows','exe','MZ']]){
   const {file,size,sha256}=downloads[os]
   if(file!=='YC-Office-Bridge-'+version+'.'+ext)throw Error('Version mismatch')
   const data=readFileSync(source+file)
   if(data.length!==size||data.subarray(0,magic.length).toString()!==magic||createHash('sha256').update(data).digest('hex')!==sha256)throw Error('Invalid '+os)
   copyFileSync(source+file,join(dir,file))
 }
 for(const file of ['stable.json','SHA256SUMS.txt'])copyFileSync(source+file,join(dir,file))
 writeFileSync(manifest,JSON.stringify({origin,version,publicKey:pub,downloads},null,2)+'\n')
 console.log('Verified Bridge '+version+' for '+origin)
}else throw Error('Expected key or stage')
