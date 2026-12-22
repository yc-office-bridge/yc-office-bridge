import {verify} from 'node:crypto'
export const names=['bridge/service.mjs','bridge/app-runner.mjs','bridge/app-status.mjs','bridge/runner.mjs','bridge/app.js','bridge/direct.js','bridge/style.css','bridge/index.html','bridge/direct.html','workspace/team-floor.ts']
export function newer(a,b){
 const x=a.split('.').map(Number),y=b.split('.').map(Number)
 return x.some((v,i)=>v>y[i]&&x.slice(0,i).every((n,j)=>n===y[j]))
}
export function decode(bytes,key){
 const {payload,signature}=JSON.parse(bytes)
 if(typeof payload!=='string'||!verify(null,Buffer.from(payload),key,Buffer.from(signature,'base64')))throw Error('Invalid signature')
 const {product,version,files}=JSON.parse(payload)
 if(product!=='YC-Office-Bridge/1'||typeof version!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)||
    Object.keys(files).length!==names.length||!names.every(n=>typeof files[n]==='string'&&files[n].length>0))throw Error('Invalid release')
 return {version,files}
}
