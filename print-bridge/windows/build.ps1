# Build GAM Print Bridge cho Windows bằng trình biên dịch C# có sẵn trong Windows (.NET Framework 4). Không cần cài gì thêm.
#   .\build.ps1          build dist\PrintBridge.exe
#   .\build.ps1 -Test    build rồi chạy bộ test
param([switch]$Test)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
if (-not (Test-Path $csc)) { throw 'Không tìm thấy csc.exe của .NET Framework 4' }

$common = @('/nologo', '/codepage:65001', '/warn:4', '/optimize+', '/target:exe',
  '/r:System.dll', '/r:System.Core.dll', '/r:System.Drawing.dll', '/r:System.Security.dll',
  '/r:System.ServiceProcess.dll', '/r:System.Web.Extensions.dll', '/resource:src\ui.html,ui.html')
New-Item -ItemType Directory -Force dist | Out-Null

& $csc @common '/out:dist\PrintBridge.exe' '/main:Program' 'src\*.cs'
if ($LASTEXITCODE -ne 0) { throw 'Build thất bại' }
$exe = Get-Item dist\PrintBridge.exe
"Đã build $($exe.FullName) ($([math]::Round($exe.Length / 1KB)) KB)"

# Bản Windows Forms: một exe độc lập (tự cài service riêng, khay hệ thống, mục gỡ trong Apps).
# Dùng lại lõi in trong src\ mà không sửa file nào ở đó; điểm vào là Setup trong tray\.
& $csc @($common -replace '^/target:exe$', '/target:winexe') '/r:System.Windows.Forms.dll' '/main:Setup' '/out:dist\PrintBridgeApp.exe' 'src\*.cs' 'tray\*.cs'
if ($LASTEXITCODE -ne 0) { throw 'Build bản Windows Forms thất bại' }
$tray = Get-Item dist\PrintBridgeApp.exe
"Đã build $($tray.FullName) ($([math]::Round($tray.Length / 1KB)) KB)"

if ($Test) {
  & $csc @common '/out:dist\PrintBridgeTests.exe' '/main:Tests' 'src\*.cs' 'test\*.cs'
  if ($LASTEXITCODE -ne 0) { throw 'Build test thất bại' }
  & dist\PrintBridgeTests.exe
  if ($LASTEXITCODE -ne 0) { throw 'Có test không qua' }
}
