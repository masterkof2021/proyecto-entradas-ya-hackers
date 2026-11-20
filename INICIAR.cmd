@echo off
setlocal
pushd "%~dp0"
wsl.exe -d Ubuntu-24.04 -- bash scripts/presentacion-wsl.sh start
if errorlevel 1 goto failed
for /f "delims=" %%U in ('wsl.exe -d Ubuntu-24.04 -- bash scripts/presentacion-wsl.sh url') do start "" "%%U"
popd
exit /b 0
:failed
echo No se pudo iniciar. Revisa el mensaje anterior y docs/presentacion-local.md.
pause
popd
exit /b 1
