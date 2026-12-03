@echo off
setlocal
pushd "%~dp0"
node scripts/docker-local.mjs stop
if errorlevel 1 pause
popd
