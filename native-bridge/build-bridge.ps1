$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$binDir = Join-Path $scriptDir 'bin'
$tmpDir = Join-Path $scriptDir 'tmp'

New-Item -ItemType Directory -Force -Path $binDir | Out-Null
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

function Download-NuGetDll($packageId, $version, $targetFramework, $dllName) {
    $nupkg = Join-Path $tmpDir "$packageId.$version.nupkg"
    $extractDir = Join-Path $tmpDir "$packageId.$version"
    if (-not (Test-Path $nupkg)) {
        $url = "https://www.nuget.org/api/v2/package/$packageId/$version"
        Write-Host "Downloading $packageId $version..."
        Invoke-WebRequest -Uri $url -OutFile $nupkg -UseBasicParsing
    }
    if (-not (Test-Path $extractDir)) {
        [System.IO.Compression.ZipFile]::ExtractToDirectory($nupkg, $extractDir)
    }
    $dllPath = Join-Path $extractDir "lib\$targetFramework\$dllName"
    if (-not (Test-Path $dllPath)) {
        $found = Get-ChildItem -Path $extractDir -Filter $dllName -Recurse | Select-Object -First 1
        if ($found) { $dllPath = $found.FullName }
    }
    if (-not (Test-Path $dllPath)) {
        throw "Could not find $dllName in $packageId"
    }
    Copy-Item $dllPath (Join-Path $binDir $dllName) -Force
    Write-Host "Copied $dllName to $binDir"
}

Download-NuGetDll 'LibreHardwareMonitorLib' '0.9.4' 'net472' 'LibreHardwareMonitorLib.dll'
Download-NuGetDll 'HidSharp' '2.1.0' 'net35' 'HidSharp.dll'

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) {
    throw "csc.exe not found at $csc"
}

$src = Join-Path $scriptDir 'HardwareBridge.cs'
$outExe = Join-Path $binDir 'HardwareBridge.exe'
$lhmDll = Join-Path $binDir 'LibreHardwareMonitorLib.dll'
$hidDll = Join-Path $binDir 'HidSharp.dll'

Write-Host "Compiling HardwareBridge.exe..."
& $csc /nologo /platform:x64 /optimize+ /out:$outExe /r:$lhmDll /r:$hidDll /r:System.Web.Extensions.dll $src

if ($LASTEXITCODE -ne 0) {
    throw "csc.exe failed with exit code $LASTEXITCODE"
}

Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
Write-Host "Successfully built $outExe"
