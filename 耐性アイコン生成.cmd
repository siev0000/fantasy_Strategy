@echo off
setlocal
pushd "%~dp0" || exit /b 1
node scripts\generate-skill-icons.mjs --resistance
set "result=%errorlevel%"
popd
if not "%~1"=="--no-pause" pause
exit /b %result%
