@echo off
setlocal
pushd "%~dp0"
wsl.exe -d Ubuntu-24.04 -- bash scripts/presentacion-wsl.sh stop
if errorlevel 1 pause
popd
