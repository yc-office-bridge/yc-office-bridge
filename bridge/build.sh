#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
command -v go >/dev/null
command -v pkgbuild >/dev/null
command -v makensis >/dev/null
node configure-origin.mjs "${1:?Provide the new site HTTPS origin}"
mkdir -p out
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H windowsgui" -o watch-x64.exe windows/watch_windows.go
GOOS=windows GOARCH=arm64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H windowsgui" -o watch-arm64.exe windows/watch_windows.go
node release.mjs
cp stable.json out/
scripts="$(mktemp -d)"
cp -R bridge workspace Install.command postinstall "$scripts/"
bash bundle-mac.sh "$scripts"
chmod +x "$scripts/postinstall"
pkgbuild --nopayload --scripts "$scripts" --identifier com.remaxyc.officebridge.setup --version 0.9.5 out/YC-Office-Bridge-0.9.5.pkg
makensis -V2 setup.nsi
node register-downloads.mjs
