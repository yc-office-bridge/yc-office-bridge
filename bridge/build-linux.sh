#!/bin/bash
# Flat, scripts-only macOS component package and NSIS Windows installer.
set -Eeu -o pipefail
trap 'echo "Packaging failed at line $LINENO" >&2' ERR
cd "$(dirname "$0")"
node configure-origin.mjs "${1:?HTTPS site required}"
mkdir -p out
version=$(sed -n "s/^const base='\([0-9.]*\)'$/\1/p" bridge/server.mjs)
test "$version" = 0.9.5
for pair in amd64:x64 arm64:arm64; do
  GOOS=windows GOARCH="${pair%:*}" CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H windowsgui" -o "watch-${pair#*:}.exe" windows/watch_windows.go
done
node release.mjs
cp stable.json out/
bash package-mac.sh
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
makensis -V3 setup.nsi
7z t -tNsis "out/YC-Office-Bridge-$version.exe"
7z x -tNsis -y "out/YC-Office-Bridge-$version.exe" -o"$stage/windows"
# 7-Zip may retain the NSIS $PLUGINSDIR prefix in the extracted paths.
mapfile -t installers < <(find "$stage/windows" -type f -name Install.cmd)
test "${#installers[@]}" = 1
win=$(dirname "${installers[0]}")
for name in Install.cmd watch-x64.exe watch-arm64.exe Go-LICENSE.txt; do
  cmp "$name" "$win/$name"
done
diff -qr bridge "$win/bridge"
diff -qr workspace "$win/workspace"
echo "Windows archive round-trip OK"
node register-downloads.mjs
