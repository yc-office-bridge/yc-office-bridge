set -eu
export HOME=$(mktemp -d)
trap 'rm -rf "$HOME"' EXIT
mkdir "$HOME/src"
cp -R "${1:-bridge}"/{bridge,workspace} "$HOME/src/"
cd "$HOME/src"
mkdir -p "$HOME/Library/Logs" "$HOME/.local/bin"
ln -s "$(which node)" "$HOME/.local/bin/codex"
root="$HOME/Library/Application Support/YC Office Bridge"
mkdir -p "$root/bridge"
echo preserve > "$root/profile"
export ROOT="$root"
node --input-type=module <<'JS'
import {generateKeyPairSync,sign,createHash} from 'node:crypto'
import {writeFileSync,readFileSync} from 'node:fs'
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const key=publicKey.export({format:'pem',type:'spki'})
const fp=createHash('sha256').update(key).digest('hex')
writeFileSync(process.env.ROOT+'/bridge/release.pem',key)
for(const v of ['0.9.2','0.9.3','1.0.0']){
 const payload=JSON.stringify({product:'YC-Office-Bridge/1',version:v,files:{}})
 const signature=sign(null,Buffer.from(payload),privateKey).toString('base64')
 writeFileSync(v,JSON.stringify({payload,signature}))
}
const file='bridge/setup/install.mjs'
writeFileSync(file,readFileSync(file,'utf8').replace(/const previous092='[0-9a-f]{64}'/,"const previous092='"+fp+"'").replace("process.platform!=='darwin'","false").replaceAll("'/bin/launchctl'","'"+process.env.HOME+"/control'").replace("'/usr/bin/plutil'","'/bin/true'"))
JS
cat > "$HOME/control" <<'EOF'
#!/bin/bash
case $1 in
bootstrap) if test -e "$HOME/fail"; then exit 1; fi
cd "$ROOT"
./node --experimental-strip-types bridge/server.mjs </dev/null >"$HOME/out" 2>&1 & echo $! > "$HOME/pid";;
bootout) if test -f "$HOME/pid";then kill "$(cat "$HOME/pid")"; rm "$HOME/pid";fi;;
esac
EOF
chmod +x "$HOME/control"
trap '"$HOME/control" bootout; rm -rf "$HOME"' EXIT
run_test(){ node bridge/setup/install.mjs install; }
for version in 0.9.3 1.0.0;do cp "$version" "$root/bridge/active.json"; if run_test;then exit 1;fi;done
sed s/0.9.3/0.9.2/ 0.9.3 > "$root/bridge/active.json"
if run_test;then exit 1;fi
cp 0.9.2 "$root/bridge/active.json"
touch "$HOME/fail"
if run_test;then exit 1;fi
cmp 0.9.2 "$root/bridge/active.json"
rm "$HOME/fail"
run_test
cmp 0.9.2 "$root"/.previous-0.9.2-*/bridge/active.json
cmp bridge/release.pem "$root/bridge/release.pem"
test ! -e "$root/bridge/active.json"
grep -q preserve "$root/profile"
curl -fsS http://127.0.0.1:37881/health|grep -F 0.9.5
echo PASS
