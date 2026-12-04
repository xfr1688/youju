param(
  [string]$Dir = 'E:\Code\youju_run',
  [string]$Ext = 'builtin64cb04221b36f19b0d39f468a',
  [switch]$KeepSession
)
$ErrorActionPreference = 'Stop'
function Fail($m) { Write-Host "FAIL: $m" -ForegroundColor Red; exit 1 }
function Ok($m) { Write-Host "OK   $m" -ForegroundColor Green }

# 期望基准（2026-12-04 实测）
$EXP_NET = 'fb75cdb753799909025230e1536597036d5b63d84214e4fe22fda2cdc0cd6081'
$EXP_REP = 'd6f21e0860ddd59a2e6844da64a35fa2324a8d1c9973d0ecb4d4a5c5a9b45b61'
$EXP_SVG = '4bfd0c3c766bf2be0a1ce29bc214697daef9c735a4efaddbdd5b17b1d4dbc876'

$eprj = Join-Path $Dir 'case1.eprj3'
if (-not (Test-Path $eprj)) { Fail "找不到 $eprj" }

# 0. 同一个工程上残留的会话会抢文档，先清掉
$alive = (lceda-pro session list | Out-String | ConvertFrom-Json).value |
  Where-Object { $_.status -eq 'alive' -and $_.path -eq $eprj }
foreach ($s in $alive) {
  lceda-pro session close --session $s.sessionId --destroy true | Out-Null
  Ok "清掉残留会话 $($s.sessionId)"
}

# 1. 开工程（headless）
$openRaw = lceda-pro open --path $eprj --headless true | Out-String
$open = $openRaw | ConvertFrom-Json
if (-not $open.ok) { Fail "open 失败: $openRaw" }
$sid = $open.value.sessionId
Ok "工程已打开 session=$sid"

try {
  # 2. 画图 + ERC + 网表 + SVG
  $invRaw = lceda-pro invoke --session $sid --ext-uuid $Ext --code-file (Join-Path $Dir 'build_case1.js') --timeout 400000 | Out-String
  $inv = $invRaw | ConvertFrom-Json
  if (-not $inv.ok) { Fail "invoke 抛错: $invRaw" }
  $v = $inv.value
  if ($v.netErr) { Fail "网表未落盘: $($v.netErr)" }
  if ($v.renderThrow) { Fail "SVG 未落盘: $($v.renderThrow)" }
  if (-not $v.netlistSaved) { Fail 'netlistSaved 不是 true' }
  if (-not $v.svgSaved) { Fail 'svgSaved 不是 true' }
  if ($v.drc.Count -ne 0) { Fail "ERC 报错 $($v.drc.Count) 条" }
  if ($v.drcPassed -ne $true) { Fail 'drcPassed 不是 true' }
  Ok "ERC 0 / 网表 $($v.netlistBytes) B / SVG $($v.renderSize) B"

  # 3. 证据绑定
  $bindOut = & pwsh -NoProfile -File (Join-Path $Dir 'bind.ps1') | Out-String
  $j = $bindOut | ConvertFrom-Json
  if ($j.fail -ne 0) { Fail "绑定有 $($j.fail) 条 FAIL" }
  Ok "绑定 $($j.pass)/$($j.total) PASS  覆盖 $($j.coverage)"
}
finally {
  if (-not $KeepSession) { lceda-pro session close --session $sid --destroy true | Out-Null }
}

# 4. 复现基准
$netH = (Get-FileHash (Join-Path $Dir 'netlist.txt') -Algorithm SHA256).Hash.ToLower()
$repH = (Get-FileHash (Join-Path $Dir 'report.md') -Algorithm SHA256).Hash.ToLower()
$svg = Get-Content (Join-Path $Dir 'case1.svg') -Raw
$svgN = [regex]::Replace($svg, 'id="[0-9a-f]{16}(-e\d+)?"', 'id="X"')
$ms = [IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes($svgN))
$svgH = ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($ms))).Replace('-', '').ToLower()

$bad = 0
foreach ($p in @(@('netlist.txt', $netH, $EXP_NET), @('report.md', $repH, $EXP_REP), @('case1.svg(normalized)', $svgH, $EXP_SVG))) {
  if ($p[1] -eq $p[2]) { Ok ("{0}  {1}" -f $p[0], $p[1]) } else { Write-Host ("DIFF {0}  实际 {1}  期望 {2}" -f $p[0], $p[1], $p[2]) -ForegroundColor Yellow; $bad++ }
}
if ($bad -eq 0) { Write-Host "`n全部通过：同一工程重跑，输出与基准一致。" -ForegroundColor Green }
else { Write-Host "`n$bad 项与基准不一致——先别改图，先查随机源。" -ForegroundColor Yellow; exit 1 }
