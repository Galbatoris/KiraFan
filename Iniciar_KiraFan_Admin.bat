@echo off
cd /d "%~dp0"
if not exist ".\node_modules\electron\dist\electron.exe" (
  echo Erro: electron.exe nao encontrado!
  pause
  exit /b 1
)
powershell -NoProfile -Command "Start-Process -FilePath '.\node_modules\electron\dist\electron.exe' -ArgumentList '.' -WorkingDirectory (Get-Location).Path -Verb RunAs"
