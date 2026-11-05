param(
    [string]$Configuration = "release",
    [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"

Write-Host "=== CraftPOS / Nikibill Enterprise Windows MSI Builder ===" -ForegroundColor Cyan

# 1. Compile release binary
Write-Host "Building optimized release binary..." -ForegroundColor Yellow
cargo build --release -p nikibill

$BinaryPath = "target\release"
$DistDir = "dist"
if (!(Test-Path $DistDir)) {
    New-Item -ItemType Directory -Path $DistDir | Out-Null
}

$MsiOutput = "$DistDir\CraftPOS-$Version-windows-x64.msi"

# 2. Compile MSI with WiX toolset
Write-Host "Compiling Windows MSI package with WiX..." -ForegroundColor Yellow
wix build -arch x64 packaging\windows\pos.wxs -d BinaryPath="$BinaryPath" -o "$MsiOutput"

Write-Host "✅ Enterprise MSI generated: $MsiOutput" -ForegroundColor Green
Write-Host "Silent unattended install test: msiexec /i `"$MsiOutput`" /qn /norestart" -ForegroundColor Gray
