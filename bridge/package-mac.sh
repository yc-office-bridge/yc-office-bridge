#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out
version=$(sed -n "s/^const base='\([0-9.]*\)'$/\1/p" bridge/server.mjs)
test -s bridge/release.pem
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/scripts" "$stage/package" "$stage/check"
cp -R bridge workspace Install.command postinstall "$stage/scripts/"
bash bundle-mac.sh "$stage/scripts"
chmod +x "$stage/scripts/postinstall" "$stage/scripts/Install.command"
pkg="$PWD/out/YC-Office-Bridge-$version.pkg"
(
 cd "$stage/scripts"
 find . -print0 | LC_ALL=C sort -z | cpio --quiet --null -o -H odc --owner=0:0 | gzip -n > ../package/Scripts
 cd ../package
 cat > PackageInfo <<XML
<?xml version="1.0" encoding="utf-8"?>
<pkg-info format-version="2" identifier="com.remaxyc.officebridge.setup" version="$version" install-location="/" auth="root">
  <scripts><postinstall file="./postinstall" timeout="1200"/></scripts>
</pkg-info>
XML
 bsdtar --format=xar --options xar:compression=none -cf "$pkg" PackageInfo Scripts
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
