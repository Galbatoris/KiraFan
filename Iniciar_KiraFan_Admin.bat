@echo off
cd /d "%~dp0"
if not exist ".\node_modules\electron\dist\electron.exe" (
  echo Erro: electron.exe nao encontrado!
  pause
  exit /b 1
)
powershell -NoProfile -Command "Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"%CD%\scripts\launch_admin.ps1\"' -WorkingDirectory '%CD%' -Verb RunAs -WindowStyle Hidden"
