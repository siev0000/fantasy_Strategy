@echo off
setlocal
pushd "%~dp0" || exit /b 1
python -X utf8 scripts\monster-art-report.py
set "status=%errorlevel%"
popd
pause
exit /b %status%
