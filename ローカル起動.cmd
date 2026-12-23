@echo off
setlocal
pushd "%~dp0" || exit /b 1
powershell.exe -NoProfile -File "scripts\start-local.ps1"
set "status=%errorlevel%"
popd
if /i not "%~1"=="--no-pause" pause
exit /b %status%
