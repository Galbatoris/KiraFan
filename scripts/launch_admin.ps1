$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Fecha qualquer instancia anterior do KiraFan (mesmo minimizada na bandeja)
# para liberar o driver da placa-mae (Nuvoton / SuperIO) sem conflito
Get-Process -Name 'HardwareBridge_v3','HardwareBridge_v2','HardwareBridge' | Stop-Process -Force
Get-CimInstance Win32_Process -Filter "Name = 'electron.exe'" |
  Where-Object { $_.ExecutablePath -and $_.ExecutablePath -like "$root*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

Start-Sleep -Milliseconds 450

$electronExe = Join-Path $root 'node_modules\electron\dist\electron.exe'
Start-Process -FilePath $electronExe -ArgumentList '.' -WorkingDirectory $root
