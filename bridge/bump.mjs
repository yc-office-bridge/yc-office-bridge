import {readFileSync,writeFileSync} from 'node:fs'
import {newer} from './bridge/verify.mjs'
const version=process.argv[2]
if(!/^\d+\.\d+\.\d+$/.test(version)||version.split('.').some(x=>Number(x)>65535||String(Number(x))!==x))throw Error('Expected MAJOR.MINOR.PATCH')
const paths=['build-linux.sh','build.sh','register-downloads.mjs','setup.nsi','Install.cmd','Install.command','bridge/app-status.mjs','bridge/app-runner.mjs','bridge/runner.mjs','bridge/service.mjs','bridge/server.mjs','bridge/setup/install.mjs']
const files=paths.map(name=>new URL(name,import.meta.url))
const old=readFileSync(new URL('bridge/server.mjs',import.meta.url),'utf8').match(/const base='([\d.]+)'/)[1]
if(!newer(version,old))throw Error('Choose a higher version than '+old)
const changes=files.map(f=>{const s=readFileSync(f,'utf8');if(!s.includes(old))throw Error(f.pathname);return s.replaceAll(old,version)})
files.forEach((f,i)=>writeFileSync(f,changes[i]))
