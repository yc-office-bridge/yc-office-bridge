#!/bin/bash
set -euo pipefail
dest=${1:?staging directory required}
mkdir -p "$dest/node-archives"
for arch in x64 arm64; do
  file="node-v22.24.0-darwin-$arch.tar.gz"
  hash=$(sed -n "s/.*arch=$arch; hash=\\([a-f0-9]*\\) .*/\\1/p" Install.command)
  test "${#hash}" -eq 64
  curl -q --proto '=https' --proto-redir '=https' -fsSL --retry 3 --connect-timeout 15 --max-time 180 "https://nodejs.org/dist/v22.24.0/$file" -o "$dest/node-archives/$file"
  echo "$hash  $dest/node-archives/$file" | shasum -a 256 -c -
  tar -xOzf "$dest/node-archives/$file" "${file%.tar.gz}/bin/node" > "$dest/check-node"; file "$dest/check-node" | grep -iE "Mach-O.*$(if [ "$arch" = x64 ]; then echo x86_64; else echo arm64; fi)"
  rm "$dest/check-node"
done
