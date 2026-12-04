param(
  [string]$Project = 'E:\Code\probe_demo\probe_demo.eprj3',
  [string]$Script  = (Join-Path $PSScriptRoot 'sch_build_dividers.js'),
  [int]$Timeout    = 300000
)

$ErrorActionPreference = 'Stop'
$exe = 'D:\lceda-pro\lceda-pro.exe'

if (-not (Test-Path -LiteralPath $Project)) { throw "工程不存在: $Project" }
if (-not (Test-Path -LiteralPath $Script))  { throw "脚本不存在: $Script" }

Write-Host "[1/3] open --path $Project"
$openRaw = & $exe open --path $Project --headless true
$open = $openRaw | ConvertFrom-Json
if (-not $open.ok) { throw "open 失败: $openRaw" }
$sid = $open.value.sessionId
Write-Host "      sessionId = $sid"

try {
  Write-Host '[2/3] invoke (画图 + 连线 + 保存 + ERC)'
  $code = Get-Content -LiteralPath $Script -Raw -Encoding UTF8
  $raw = & $exe invoke --session $sid --ext-uuid eda --code $code --timeout $Timeout
  $res = $raw | ConvertFrom-Json
  if (-not $res.ok) { throw "invoke 失败: $raw" }

  $v = $res.value
  Write-Host '[3/3] 结果'
  Write-Host "      projectId   = $($v.projectId)"
  Write-Host "      page        = $($v.schematic) / $($v.pageUuid)"
  Write-Host "      tabId       = $($v.tabId)"
  Write-Host "      saved       = $($v.save)"
  Write-Host "      drc.passed  = $($v.drc.passed)"
  Write-Host "      violations  = $(($v.drc.violations | Measure-Object).Count)"
  if ($v.drc.violations) { $v.drc.violations | ForEach-Object { Write-Host "        - $($_.rule) [$($_.type)] pins: $($_.pins -join ', ')" } }
  Write-Host '      netlist:'
  ($v.netlist -split "`r`n") | Where-Object { $_.Trim() } | ForEach-Object { Write-Host "        $_" }
}
finally {
  & $exe session close --session $sid --destroy | Out-Null
  Write-Host '      session closed'
}
