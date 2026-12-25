@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "system=%SystemRoot%\System32"
set "cpu=%PROCESSOR_ARCHITECTURE%"
if defined PROCESSOR_ARCHITEW6432 set "cpu=%PROCESSOR_ARCHITEW6432%"
set "target="
if /I "%cpu%"=="AMD64" set "target=x64"
if /I "%cpu%"=="ARM64" set "target=arm64"
if not defined target goto unsupported
"%system%\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "if ([Environment]::OSVersion.Version.Build -lt 22000) {exit 1}" || goto unsupported
echo YC Office Bridge 0.9.4 - Windows %target%
if "%target%"=="x64" set "expected=4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366"
if "%target%"=="arm64" set "expected=05f458a6f16a9f035b1ee8e007416892b081fc3e3ce89f8f60feba99a8efae61"
set "workdir=%TEMP%\YCBridge-%RANDOM%-%RANDOM%"
mkdir "%workdir%" || goto fail
set "filename=node-v22.24.0-win-%target%"
"%system%\curl.exe" -q --proto "=https" --proto-redir "=https" -fSL --retry 2 --max-time 300 "https://nodejs.org/dist/v22.24.0/%filename%.zip" -o "%workdir%\node.zip" || goto fail
"%system%\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; if ((Get-FileHash -LiteralPath (Join-Path $env:workdir 'node.zip') -Algorithm SHA256).Hash -ne $env:expected) {throw 'Node SHA256 mismatch'}" || goto fail
"%system%\tar.exe" -xf "%workdir%\node.zip" -C "%workdir%" "%filename%/node.exe" || goto fail
"%workdir%\%filename%\node.exe" --experimental-strip-types bridge/setup/install.mjs install
set "rc=%errorlevel%"
del "%workdir%\node.zip"
del "%workdir%\%filename%\node.exe"
rd "%workdir%\%filename%"
rd "%workdir%"
goto end
:unsupported
echo Windows 11 or newer with x64 or ARM64 is required.
:fail
set "rc=1"
echo Setup failed. Check your network and contact your administrator.
:end
popd
exit /b %rc%
