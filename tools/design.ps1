param(
  [Parameter(Mandatory = $true)][string]$Request,
  [string]$Question,
  [string]$Dir = 'E:\Code\youju_run'
)
# youju design 0.1 -- 先过闸，再画图。闸不过，一个字节都不动。
$ErrorActionPreference = 'Stop'

$esch = Join-Path $Dir 'sch\Schematic1\P1.esch2'
$before = if (Test-Path $esch) { (Get-FileHash $esch -Algorithm SHA256).Hash.ToLower() } else { 'absent' }

$gateArgs = @('-NoProfile', '-File', (Join-Path $Dir 'gate.ps1'), '-Request', $Request)
if ($Question) { $gateArgs += @('-Question', $Question) }
& pwsh @gateArgs
$code = $LASTEXITCODE

if ($code -ne 0) {
  $after = if (Test-Path $esch) { (Get-FileHash $esch -Algorithm SHA256).Hash.ToLower() } else { 'absent' }
  Write-Host ""
  Write-Host "命令: gate 退出码 $code -> 不进入画图阶段" -ForegroundColor Yellow
  Write-Host "原理图未改动: $($before -eq $after)  ($before)" -ForegroundColor Yellow
  exit $code
}

Write-Host ""
Write-Host "命令: gate 放行 -> 进入画图阶段" -ForegroundColor Green
& pwsh -NoProfile -File (Join-Path $Dir 'run.ps1')
exit $LASTEXITCODE
