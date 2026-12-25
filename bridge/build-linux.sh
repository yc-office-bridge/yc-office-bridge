#!/bin/bash
# Flat, scripts-only macOS component package and NSIS Windows installer.
set -Eeu -o pipefail
trap 'echo "Packaging failed at line $LINENO" >&2' ERR
cd "$(dirname "$0")"
node configure-origin.mjs "${1:?HTTPS site required}"
mkdir -p out
version=$(sed -n "s/^const base='\([0-9.]*\)'$/\1/p" bridge/server.mjs)
test "$version" = 0.9.3
for pair in amd64:x64 arm64:arm64; do
  GOOS=windows GOARCH="${pair%:*}" CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H windowsgui" -o "watch-${pair#*:}.exe" windows/watch_windows.go
done
node release.mjs
cp stable.json out/
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/scripts" "$stage/package" "$stage/check"
cp -R bridge workspace Install.command postinstall "$stage/scripts/"
chmod +x "$stage/scripts/postinstall" "$stage/scripts/Install.command"
pkg="$PWD/out/YC-Office-Bridge-$version.pkg"
(
 cd "$stage/scripts"
 find . -print0 | LC_ALL=C sort -z | cpio --quiet --null -o -H odc --owner=0:0 | gzip -n > ../package/Scripts
 cd ../package
 cat > PackageInfo <<XML
<?xml version="1.0" encoding="utf-8"?>
<pkg-info format-version="2" identifier="com.remaxyc.officebridge.setup" version="$version" install-location="/" auth="root">
  <payload numberOfFiles="0" installKBytes="0"/>
  <scripts><postinstall file="./postinstall" timeout="600"/></scripts>
</pkg-info>
XML
 bsdtar --format=xar -cf "$pkg" PackageInfo Scripts
 cd ../check
 bsdtar -xf "$pkg"
 cmp PackageInfo ../package/PackageInfo
 mkdir extracted
 bsdtar -xf Scripts -C extracted
 test -x extracted/postinstall
 diff -r ../scripts extracted
 python3 -c 'import xml.etree.ElementTree as ET; assert ET.parse("PackageInfo").find("scripts/postinstall").get("file")=="./postinstall"'
)
echo 'Mac archive round-trip OK'
makensis -V3 setup.nsi
7z t -tNsis "out/YC-Office-Bridge-$version.exe"
7z x -tNsis -y "out/YC-Office-Bridge-$version.exe" -o"$stage/windows"
cmp bridge/release.pem "$stage/windows/bridge/release.pem"
cmp bridge/server.mjs "$stage/windows/bridge/server.mjs"
cmp Install.cmd "$stage/windows/Install.cmd"
cmp watch-arm64.exe "$stage/windows/watch-arm64.exe"
cmp watch-x64.exe "$stage/windows/watch-x64.exe"
node register-downloads.mjs
