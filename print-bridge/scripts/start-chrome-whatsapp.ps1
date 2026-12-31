# Mo Chrome voi cong remote debugging + profile rieng, vao WhatsApp Web.
# Chrome 136+ KHONG cho bat remote debugging tren profile mac dinh, nen bat buoc dung --user-data-dir rieng.
# Lan dau can quet QR dang nhap; cac lan sau profile nay giu phien dang nhap.
param(
  [int]$Port = 9222,
  [string]$ProfileDir = (Join-Path $PSScriptRoot '..\data\chrome-profile')
)

$candidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chrome = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $chrome) { Write-Error 'Khong tim thay chrome.exe. Cai Google Chrome truoc.'; exit 1 }

$ProfileDir = [System.IO.Path]::GetFullPath($ProfileDir)
New-Item -ItemType Directory -Force $ProfileDir | Out-Null

# Chi cho phep ket noi debug tu loopback (mac dinh cua Chrome). Khong mo cong nay ra LAN.
Start-Process $chrome -ArgumentList @(
  "--remote-debugging-port=$Port",
  "--user-data-dir=`"$ProfileDir`"",
  '--no-first-run',
  '--no-default-browser-check',
  'https://web.whatsapp.com'
)
Write-Host "Da mo Chrome (profile: $ProfileDir, debug port: $Port)."
Write-Host 'Quet QR dang nhap WhatsApp Web neu duoc hoi, roi bam "Kiem tra tab Chrome" tren UI bridge.'
