#!/bin/zsh
set -eu
cd "${0:A:h}"
umask 077
arch=x64
if [[ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" == 1 ]];then arch=arm64;fi
case "$arch" in
  arm64) hash=3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b ;;
  x64) hash=c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741 ;;
esac
echo "YC Office Bridge 0.9.3 · macOS $arch"
d=$(/usr/bin/mktemp -d)
trap '/bin/rm -rf "$d"' EXIT
file=node-v22.24.0-darwin-$arch
/usr/bin/curl -q --proto '=https' --proto-redir '=https' -fSL --retry 2 --max-time 300 "https://nodejs.org/dist/v22.24.0/$file.tar.gz" -o "$d/node.tar.gz"
(cd "$d"; echo "$hash  node.tar.gz" | /usr/bin/shasum -a 256 -c -)
/usr/bin/tar -xzf "$d/node.tar.gz" -C "$d" "$file/bin/node"
"$d/$file/bin/node" --experimental-strip-types bridge/setup/install.mjs install
