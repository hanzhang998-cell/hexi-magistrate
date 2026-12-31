# Run from a checkout using PowerShell 7 on Windows x64.
param([string]$RuntimeDir = 'dist/runtime', [string]$Archive = '')
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'A native Windows system is required.' }
Push-Location (Join-Path $PSScriptRoot '..')
try {
    if (!$Archive) {
        $runtime = 'electron-v45.8.3-win32-x64.zip'
        $runtimePath = Join-Path $RuntimeDir $runtime
        if (!(Test-Path -LiteralPath $runtimePath)) {
            New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
            Invoke-WebRequest -Uri "https://github.com/electron/electron/releases/download/v45.8.3/$runtime" -OutFile $runtimePath
        }
        $Archive = 'dist/HexiMagistrate-Windows-x64.zip'
        python scripts/package-desktop.py win32 $RuntimeDir --archive $Archive
        if ($LASTEXITCODE) { throw 'Packaging failed.' }
    }
    Get-FileHash -Algorithm SHA256 -LiteralPath $Archive | Format-List
    $out = Join-Path 'dist' ("河西验收 " + [guid]::NewGuid().ToString('N'))
    Expand-Archive -LiteralPath $Archive -DestinationPath $out
    $env:HEXI_EXE = (Resolve-Path -LiteralPath "$out/HexiMagistrate/HexiMagistrate.exe").Path
    node tests/desktop-files.cjs
    if ($LASTEXITCODE) { throw 'Save file verification failed.' }
    node tests/desktop-browser.cjs
    if ($LASTEXITCODE) { throw 'Desktop verification failed.' }
} finally {
    Pop-Location
}
