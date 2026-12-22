$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.IO.Compression.FileSystem
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$binDir = Join-Path $scriptDir 'bin'
$tmpDir = Join-Path $scriptDir 'tmp'

New-Item -ItemType Directory -Force -Path $binDir | Out-Null
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

$visited = @{}
$builtinSkip = @(
    'System.Management',
    'Microsoft.NETFramework.ReferenceAssemblies',
    'NETStandard.Library'
)

function Fetch-NuGetPackage($packageId, $version) {
    $idLower = $packageId.ToLowerInvariant()
    # Clean NuGet version range syntax like [1.0.7, ) -> 1.0.7
    $cleanVer = ($version -replace '[\[\]\(\)]', '').Split(',')[0].Trim()
    $verLower = $cleanVer.ToLowerInvariant()
    $key = "$idLower@$verLower"
    if ($visited.ContainsKey($key)) { return $null }
    $visited[$key] = $true

    $nupkg = Join-Path $tmpDir "$idLower.$verLower.nupkg"
    $extractDir = Join-Path $tmpDir "$idLower.$verLower"
    if (-not (Test-Path $nupkg)) {
        $url = "https://api.nuget.org/v3-flatcontainer/$idLower/$verLower/$idLower.$verLower.nupkg"
        Write-Host "Downloading $packageId $cleanVer..."
        Invoke-WebRequest -Uri $url -OutFile $nupkg -UseBasicParsing
    }
    if (-not (Test-Path $extractDir)) {
        [System.IO.Compression.ZipFile]::ExtractToDirectory($nupkg, $extractDir)
    }

    # Copy all runtime DLLs for net472/net462/netstandard2.0
    $preferredFrameworks = @('net472', 'net471', 'net47', 'net462', 'net461', 'net46', 'net45', 'netstandard2.0', 'net35')
    $roots = @(
        (Join-Path $extractDir 'runtimes\win-x64\lib'),
        (Join-Path $extractDir 'runtimes\win\lib'),
        (Join-Path $extractDir 'lib')
    )
    $copiedAny = $false
    foreach ($root in $roots) {
        if (-not (Test-Path $root)) { continue }
        foreach ($fw in $preferredFrameworks) {
            $fwDir = Join-Path $root $fw
            if (Test-Path $fwDir) {
                $dlls = Get-ChildItem -Path $fwDir -Filter '*.dll' -ErrorAction SilentlyContinue
                if ($dlls.Count -gt 0) {
                    foreach ($dll in $dlls) {
                        Copy-Item $dll.FullName (Join-Path $binDir $dll.Name) -Force
                        Write-Host "  Copied $($dll.Name) ($fw)"
                    }
                    $copiedAny = $true
                    break
                }
            }
        }
        if ($copiedAny) { break }
    }

    # Recursively inspect nuspec dependencies for .NETFramework4.7.2 / 4.6.2 / .NETStandard2.0
    $nuspecFile = Get-ChildItem -Path $extractDir -Filter '*.nuspec' | Select-Object -First 1
    if ($nuspecFile) {
        [xml]$nuspec = Get-Content $nuspecFile.FullName
        $groups = @($nuspec.package.metadata.dependencies.group)
        $targetGroup = $groups | Where-Object { $_.targetFramework -match '4\.7\.2|net472' } | Select-Object -First 1
        if (-not $targetGroup) { $targetGroup = $groups | Where-Object { $_.targetFramework -match '4\.6\.2|net462' } | Select-Object -First 1 }
        if (-not $targetGroup) { $targetGroup = $groups | Where-Object { $_.targetFramework -match '4\.6\.1|net461' } | Select-Object -First 1 }
        if (-not $targetGroup) { $targetGroup = $groups | Where-Object { $_.targetFramework -match 'Standard2\.0|netstandard2\.0' } | Select-Object -First 1 }
        if ($targetGroup -and $targetGroup.dependency) {
            foreach ($dep in @($targetGroup.dependency)) {
                if ($builtinSkip -contains $dep.id) { continue }
                Fetch-NuGetPackage $dep.id $dep.version | Out-Null
            }
        } elseif ($nuspec.package.metadata.dependencies.dependency) {
            foreach ($dep in @($nuspec.package.metadata.dependencies.dependency)) {
                if ($builtinSkip -contains $dep.id) { continue }
                Fetch-NuGetPackage $dep.id $dep.version | Out-Null
            }
        }
    }

    return $extractDir
}

# Clean old DLLs first so we only ship exact 0.9.6 runtime graph
Remove-Item (Join-Path $binDir '*.dll') -Force -ErrorAction SilentlyContinue

Fetch-NuGetPackage 'LibreHardwareMonitorLib' '0.9.6' | Out-Null

Write-Host "=== Final DLLs in bin ==="
Get-ChildItem $binDir -Filter '*.dll' | Sort-Object Name | ForEach-Object {
    $v = [System.Reflection.AssemblyName]::GetAssemblyName($_.FullName).Version
    Write-Host "  $($_.Name)  AssemblyVersion=$v  Size=$([Math]::Round($_.Length/1KB,1))KB"
}
