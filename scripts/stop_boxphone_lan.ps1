# Script dung an toan 2 Server Web BoxPhone (Port 1300 & 1860) — Khong can thiep ADB Daemon hay MongoDB
$ports = @(1300, 1860)
$pids = Get-NetTCPConnection -LocalPort $ports -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique

if ($pids) {
  foreach ($procId in $pids) {
    taskkill /PID $procId /T /F 2>$null | Out-Null
  }
  Write-Host "Da dung sach 2 server BoxPhone tren cong 1300 va 1860 (giu nguyen ket noi ADB & MongoDB)." -ForegroundColor Green
} else {
  Write-Host "Hai cong 1300 va 1860 hien dang ranh." -ForegroundColor Cyan
}
