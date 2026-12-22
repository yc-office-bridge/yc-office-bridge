@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "dest=%TEMP%\YCRemove-%RANDOM%-%RANDOM%"
mkdir "%dest%" || exit /b 1
copy /Y "%LOCALAPPDATA%\YC Office Bridge\node.exe" "%dest%\node.exe" >nul || exit /b 1
"%dest%\node.exe" --experimental-strip-types bridge/setup/install.mjs remove
set "rc=%errorlevel%"
del "%dest%\node.exe"
rd "%dest%"
popd
pause
exit /b %rc%
