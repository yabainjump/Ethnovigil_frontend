$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$jdkDirectory = Join-Path $projectRoot '.tools\jdk-21'
$javaExecutable = Join-Path $jdkDirectory 'bin\java.exe'
if (-not (Test-Path -LiteralPath $javaExecutable)) {
    throw 'Project JDK 21 is missing. Run npm run android:setup-jdk first.'
}

$version = & $javaExecutable --version | Out-String
if ($version -notmatch '(?:version\s+"?|openjdk\s+)21[\.]') {
    throw "Android build requires the project-local JDK 21 at $jdkDirectory"
}

$env:JAVA_HOME = $jdkDirectory
$env:Path = "$jdkDirectory\bin;$env:Path"

Push-Location $projectRoot
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend production build failed.' }
    & npx.cmd cap sync android
    if ($LASTEXITCODE -ne 0) { throw 'Capacitor Android sync failed.' }
}
finally {
    Pop-Location
}

Push-Location (Join-Path $projectRoot 'android')
try {
    & .\gradlew.bat assembleDebug
    if ($LASTEXITCODE -ne 0) { throw 'Android debug build failed.' }
}
finally {
    Pop-Location
}

Write-Output 'Android debug APK built successfully.'
