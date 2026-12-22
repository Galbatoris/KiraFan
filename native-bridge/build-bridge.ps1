$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$binDir = Join-Path $scriptDir 'bin'
$tmpDir = Join-Path $scriptDir 'tmp'

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) {
    throw "csc.exe not found at $csc"
}

$src = Join-Path $scriptDir 'HardwareBridge.cs'
$outExe = Join-Path $binDir 'HardwareBridge_v3.exe'
$lhmDll = Join-Path $binDir 'LibreHardwareMonitorLib.dll'

if (-not (Test-Path $lhmDll)) {
    throw "LibreHardwareMonitorLib.dll not found in $binDir. Run fetch-deps.ps1 first."
}

Write-Host "Compiling HardwareBridge_v3.exe (LibreHardwareMonitorLib 0.9.6 + PawnIO)..."
& $csc /nologo /platform:x64 /optimize+ /out:$outExe /r:$lhmDll /r:System.Web.Extensions.dll /r:System.Management.dll $src

if ($LASTEXITCODE -ne 0) {
    throw "csc.exe failed with exit code $LASTEXITCODE"
}

# Generate app.config with exact assembly binding redirects for EVERY NuGet DLL in bin/
$redirects = @()
Get-ChildItem $binDir -Filter '*.dll' | Sort-Object Name | ForEach-Object {
    if ($_.Name -eq 'LibreHardwareMonitorLib.dll') { return }
    $asmName = [System.Reflection.AssemblyName]::GetAssemblyName($_.FullName)
    $asmShort = $asmName.Name
    $pkt = ($asmName.GetPublicKeyToken() | ForEach-Object { $_.ToString('x2') }) -join ''
    $ver = $asmName.Version.ToString()
    $pktAttr = if ($pkt) { " publicKeyToken=`"$pkt`"" } else { '' }
    $redirects += @"
      <dependentAssembly>
        <assemblyIdentity name="$asmShort"$pktAttr culture="neutral" />
        <bindingRedirect oldVersion="0.0.0.0-$ver" newVersion="$ver" />
      </dependentAssembly>
"@
}

$appConfig = @"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <startup>
    <supportedRuntime version="v4.0" sku=".NETFramework,Version=v4.8" />
  </startup>
  <runtime>
    <assemblyBinding xmlns="urn:schemas-microsoft-com:asm.v1">
$($redirects -join "`n")
    </assemblyBinding>
  </runtime>
</configuration>
"@

$configPath = "$outExe.config"
[System.IO.File]::WriteAllText($configPath, $appConfig, [System.Text.Encoding]::UTF8)
Write-Host "Wrote binding redirects to $configPath"

Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
Write-Host "Successfully built $outExe"
