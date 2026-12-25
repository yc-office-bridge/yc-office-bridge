Unicode true
Name "YC Office Bridge 0.9.4"
OutFile "out/YC-Office-Bridge-0.9.4.exe"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
Page instfiles
VIProductVersion "0.9.4.0"
VIAddVersionKey "FileVersion" "0.9.4"
VIAddVersionKey "ProductVersion" "0.9.4"
VIAddVersionKey "FileDescription" "YC Office Bridge"
VIAddVersionKey "LegalCopyright" "REMAX YC Realty"
Section
 InitPluginsDir
 SetOutPath "$PLUGINSDIR"
 File "Install.cmd"
 File "watch-x64.exe"
 File "watch-arm64.exe"
 File "Go-LICENSE.txt"
 File /r "bridge" "workspace"
 DetailPrint "Installing Bridge for this Windows user. Open Bridge to check your AI connections."
 ExecWait '"$SYSDIR\cmd.exe" /D /C Install.cmd' $0
 IfErrors failed
 StrCmp $0 0 done
 failed:
 MessageBox MB_ICONSTOP "Setup could not finish. Check your connection, close active Bridge jobs, then try again."
 SetErrorLevel 1
 Abort
 done:
 DetailPrint "Installed. Sign-in startup and automatic Bridge updates enabled."
SectionEnd
