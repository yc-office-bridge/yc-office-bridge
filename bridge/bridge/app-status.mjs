import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { tmpdir } from "node:os";
import { codexPath, environment } from "./runner.mjs";

export const supported = new Set(["Gmail", "Google Drive", "Notion", "Google Calendar", "Google Contacts",
  "Slack", "Figma", "Dropbox", "Canva", "GitHub", "Airtable", "Linear"]);
export function appState(apps, name) {
  if (!Array.isArray(apps) || !apps.length) return "unknown";
  const matches = apps.filter(a => a.runtimeName?.toLowerCase() === name.toLowerCase());
  if (matches.filter(a=>a.enabled && a.callable).length>1) return "multiple";
  if (matches.some(a => a.enabled === true && a.callable === true)) return "ready";
  return matches.length ? "restricted" : "missing";
}

// Read runtime metadata only. Never run a model turn or return the connector inventory.
async function installed() {
  const child = spawn(codexPath(), ["app-server","--enable","apps"], {
    cwd: tmpdir(), windowsHide:true, env: environment(), stdio:["pipe","pipe","ignore"]
  });
  const lines = createInterface({ input:child.stdout });
  const timer = setTimeout(() => child.kill(), 15000);
  const send = message => child.stdin.write(JSON.stringify({jsonrpc:"2.0", ...message})+"\n");
  try {
    const failed = new Promise((_,reject)=>{
      child.once("error",reject);
      child.stdin.once("error",reject);
    });
    async function read(){
      send({id:1,method:"initialize",params:{clientInfo:{name:"yc_office",version:"0.9.2"},capabilities:{experimentalApi:true}}});
      for await (const line of lines) {
        const msg = JSON.parse(line);
        if (msg.error) return;
        if (msg.id === 1) {
          send({method:"initialized"});
          send({id:2,method:"app/installed",params:{forceRefresh:true}});
        }
        if (msg.id === 2) return msg.result?.apps;
      }
    }
    return await Promise.race([read(),failed]);
  } finally {
    clearTimeout(timer);
    lines.close();
    child.kill();
  }
}
let checking;
export async function appStatus(name) {
  if (!supported.has(name) && name!=="YouTube") return "unknown";
  checking ??= installed().catch(()=>undefined).finally(()=>{ checking=undefined; });
  return appState(await checking,name);
}
