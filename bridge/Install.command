#!/bin/zsh
set -eu
cd "${0:A:h}"
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
[[ $EUID -ne 0 && "$HOME" = /* && -d "$HOME/Library" && -w "$HOME/Library" ]] || { echo 'YC-Bridge [M04] 로그인한 사용자로 실행하세요.' >&2; exit 1; }
mkdir -p "$HOME/Library/Logs"
log="$HOME/Library/Logs/YC-Office-Bridge-install.log"
[[ ! -L "$log" ]] || exit 1
say(){ print -r -- "YC-Bridge $*" | tee -a "$log" >&2; }
fail(){ say "[$1] $2"; exit 1; }
version=$(sw_vers -productVersion)
cpu=$(uname -m)
if [[ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" == 1 ]];then cpu=arm64;fi
say "0.9.5 · macOS $version · $cpu"
[[ "${version%%.*}" -ge 11 ]] || fail M05 'macOS 버전이 지원 범위보다 낮습니다.'
case "$cpu" in
  arm64) arch=arm64; hash=3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b ;;
  x86_64) arch=x64; hash=c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741 ;;
  *) fail M06 'Intel 또는 Apple Silicon Mac이 필요합니다.' ;;
esac
root="$HOME/Library/Application Support/YC Office Bridge"
[[ ! -e "$root/bridge/manual-install" ]] || fail M07 '이전 ZIP 설치본이 있습니다. 진행 중인 업무를 확인하고 원래 제거 도구를 사용하세요.'
cache="$HOME/Library/Caches/com.remaxyc.officebridge"
mkdir -p "$cache" || fail M08 '캐시 폴더 쓰기 권한을 확인하세요.'
d=$(mktemp -d "$cache/setup.XXXXXXXX")
trap 'rm -rf "$d"' EXIT
file=node-v22.24.0-darwin-$arch
valid(){ [[ -f "$1" ]] && [[ "$(shasum -a 256 "$1" | cut -d ' ' -f1)" == "$hash" ]]; }
if [[ -f "node-archives/$file.tar.gz" ]]; then
  say "[M09] 설치 파일에 포함된 Node.js 확인 중"
  cp "node-archives/$file.tar.gz" "$d/node.tar.gz" || fail M08 "임시 파일 쓰기 실패"
elif valid "$cache/$file.tar.gz"; then
  cp "$cache/$file.tar.gz" "$d/node.tar.gz"
  say '[M10] 이전에 검증한 Node.js 파일 재사용'
else
  say '[M11] Node.js 다운로드 중'
  curl -q --proto '=https' --proto-redir '=https' -fsSL --retry 2 --connect-timeout 15 --max-time 100 "https://nodejs.org/dist/v22.24.0/$file.tar.gz" -o "$d/node.tar.gz" || fail M12 'nodejs.org 연결을 확인하세요.'
fi
valid "$d/node.tar.gz" || fail M13 'Node.js 파일 확인값이 일치하지 않습니다.'
tar -xzf "$d/node.tar.gz" -C "$d" "$file/bin/node" || fail M14 '압축 해제에 실패했습니다. 저장 공간을 확인하세요.'
mv -f "$d/node.tar.gz" "$cache/$file.tar.gz"
node="$d/$file/bin/node"
[[ "$("$node" -p 'process.arch')" == "$arch" ]] || fail M15 '이 macOS에서 Node.js를 실행할 수 없습니다.'
say '[M16] Bridge와 AI 도구 확인 중'
"$node" --experimental-strip-types bridge/setup/install.mjs install || fail M17 '설치 중단. 바로 위의 오류 번호를 담당자에게 알려 주세요.'
