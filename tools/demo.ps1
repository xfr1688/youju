param(
  [string]$Only = '',
  [switch]$Visible
)
$ErrorActionPreference = 'Continue'
$rows = @()

function Run-One($name, $dir, $script, $extraArgs) {
  if ($Only -and $Only -ne $name) { return }
  Write-Host ("`n===== {0} =====" -f $name) -ForegroundColor Cyan
  if (-not (Test-Path (Join-Path $dir $script))) {
    Write-Host ("  跳过：找不到 {0}" -f (Join-Path $dir $script)) -ForegroundColor Yellow
    $script:rows += [pscustomobject]@{ 案例 = $name; 结果 = 'SKIP'; 耗时 = '-'; ERC = '-'; 网表哈希 = '-' }
    return
  }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  Push-Location $dir
  $out = & pwsh -NoLogo -NoProfile -File (Join-Path $dir $script) @extraArgs 2>&1 | Out-String
  $code = $LASTEXITCODE
  Pop-Location
  $sw.Stop()

  $out -split "`r?`n" | Where-Object { $_ -match '^(OK|FAIL|MISS|DIFF)' } | ForEach-Object { "  $_" }

  $hash = ([regex]::Match($out, 'sha256\s+([0-9a-f]{64})')).Groups[1].Value
  if (-not $hash) { $hash = ([regex]::Match($out, '([0-9a-f]{64})')).Groups[1].Value }
  $erc = if ($out -match 'ERC 0') { 'ERC 0' } else { '见输出' }
  $result = if ($code -eq 0) { 'PASS' } else { "FAIL($code)" }
  $color = if ($code -eq 0) { 'Green' } else { 'Red' }
  Write-Host ("  结果 {0} / {1:N1}s" -f $result, $sw.Elapsed.TotalSeconds) -ForegroundColor $color

  $script:rows += [pscustomobject]@{
    案例   = $name
    结果   = $result
    耗时   = ('{0:N1}s' -f $sw.Elapsed.TotalSeconds)
    ERC    = $erc
    网表哈希 = $(if ($hash) { $hash.Substring(0, 12) + '…' } else { '-' })
  }
}

$vis = @()
if ($Visible) { $vis = @('-Visible') }

Run-One '案例1 AMS1117 LDO' 'E:\Code\youju_run' 'run.ps1' @()
Run-One '案例2 eMMC153 编程器' 'E:\Code\case2_work' 'run_case2.ps1' $vis
Run-One '案例3 双输入电源路径' 'E:\Code\case3_work' 'run_case3.ps1' $vis

Write-Host "`n===== 汇总 =====" -ForegroundColor Cyan
$rows | Format-Table -AutoSize | Out-String | Write-Host
$fail = @($rows | Where-Object { $_.结果 -like 'FAIL*' }).Count
if ($fail -eq 0) { Write-Host '全部通过' -ForegroundColor Green; exit 0 }
Write-Host ("有 {0} 个案例失败" -f $fail) -ForegroundColor Red
exit 1
