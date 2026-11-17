$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$toolsDirectory = Join-Path $projectRoot '.tools'
$jdkDirectory = Join-Path $toolsDirectory 'jdk-21'
$javaExecutable = Join-Path $jdkDirectory 'bin\java.exe'

if (Test-Path -LiteralPath $javaExecutable) {
    $version = & $javaExecutable --version | Out-String
    if ($version -match '(?:version\s+"?|openjdk\s+)21[\.]') {
        Write-Output "JDK 21 already available at $jdkDirectory"
        exit 0
    }
    throw "The existing project JDK is not Java 21: $jdkDirectory"
}

New-Item -ItemType Directory -Path $toolsDirectory -Force | Out-Null
$temporaryDirectory = Join-Path ([System.IO.Path]::GetTempPath()) ("ethnovigil-jdk-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temporaryDirectory | Out-Null

try {
    $metadataUri = 'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse'
    $release = @(Invoke-RestMethod -Uri $metadataUri)[0]
    if (-not $release.binary.package.link -or -not $release.binary.package.checksum) {
        throw 'Adoptium did not return a downloadable JDK 21 package and checksum.'
    }

    $archivePath = Join-Path $temporaryDirectory 'jdk.zip'
    Write-Output 'Downloading the current Eclipse Temurin JDK 21 archive...'
    & curl.exe --location --fail --silent --show-error $release.binary.package.link --output $archivePath
    if ($LASTEXITCODE -ne 0) {
        throw 'The JDK download failed.'
    }
    $stream = [System.IO.File]::OpenRead($archivePath)
    try {
        $sha256 = [System.Security.Cryptography.SHA256]::Create()
        $actualChecksum = [System.BitConverter]::ToString($sha256.ComputeHash($stream)).Replace('-', '').ToLowerInvariant()
    }
    finally {
        $stream.Dispose()
        if ($sha256) { $sha256.Dispose() }
    }
    if ($actualChecksum -ne $release.binary.package.checksum.ToLowerInvariant()) {
        throw 'The downloaded JDK archive checksum does not match Adoptium metadata.'
    }

    $expandedPath = Join-Path $temporaryDirectory 'expanded'
    Expand-Archive -LiteralPath $archivePath -DestinationPath $expandedPath
    $jdkSource = Get-ChildItem -LiteralPath $expandedPath -Directory |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'bin\java.exe') } |
        Select-Object -First 1
    if (-not $jdkSource) {
        throw 'No JDK was found in the downloaded archive.'
    }

    Move-Item -LiteralPath $jdkSource.FullName -Destination $jdkDirectory
    Write-Output "JDK 21 installed for this project only at $jdkDirectory"
}
finally {
    if (Test-Path -LiteralPath $temporaryDirectory) {
        Remove-Item -LiteralPath $temporaryDirectory -Recurse -Force
    }
}
