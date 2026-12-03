@echo off
setlocal
pushd "%~dp0"
node scripts/docker-local.mjs start
if errorlevel 1 goto failed
start "" "http://localhost:18080"
popd
exit /b 0
:failed
echo Revisa Docker Desktop y el mensaje anterior.
pause
popd
exit /b 1
