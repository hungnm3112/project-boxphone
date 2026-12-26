# Script khoi chay nhanh He thong BoxPhone LAN tren Windows (Port 1860 & 1300)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "=== KHOI DONG HE THONG BOXPHONE ORCHESTRATOR LAN ===" -ForegroundColor Cyan

$mongoConn = Get-NetTCPConnection -LocalPort 27017 -State Listen -ErrorAction SilentlyContinue
if (-not $mongoConn) {
  Write-Warning "Chua phat hien MongoDB tren cong 27017. Vui long kiem tra dich vu MongoDB!"
} else {
  Write-Host "[OK] MongoDB dang hoat dong tren cong 27017." -ForegroundColor Green
}

$beListening = Get-NetTCPConnection -LocalPort 1860 -State Listen -ErrorAction SilentlyContinue
if (-not $beListening) {
  Write-Host "[+] Dang mo Backend NestJS (http://localhost:1860/api/v1)..." -ForegroundColor Yellow
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; pnpm --filter backend start:dev"
} else {
  Write-Host "[OK] Backend NestJS da chay san tren cong 1860." -ForegroundColor Green
}

$feListening = Get-NetTCPConnection -LocalPort 1300 -State Listen -ErrorAction SilentlyContinue
if (-not $feListening) {
  Write-Host "[+] Dang mo Frontend Next.js BFF (http://localhost:1300)..." -ForegroundColor Yellow
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; pnpm --filter frontend dev"
} else {
  Write-Host "[OK] Frontend Next.js da chay san tren cong 1300." -ForegroundColor Green
}

Write-Host "Hoan tat! Truy cap giao dien dieu khien tai: http://localhost:1300/screen-wall" -ForegroundColor Cyan
