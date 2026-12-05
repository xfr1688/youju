param(
  [string]$Dir = 'E:\Code\youju_run',
  [string]$Ext = 'builtin64cb04221b36f19b0d39f468a',
  [switch]$NoReset,
  [switch]$KeepSession
)
$ErrorActionPreference = 'Stop'
function Fail($m) { Write-Host "FAIL: $m" -ForegroundColor Red; exit 1 }
function Ok($m) { Write-Host "OK   $m" -ForegroundColor Green }

# 期望基准
# 2026-12-06 重算：EDA 升到 4.1.126 后 SVG 里的 pattern 编号从 1..6 变成 2..7，
# 归一化规则相应加强（同时抹掉 id 与 pattern 编号），新基准已连跑两次一致。
$EXP_NET = 'a97c218d72f42ec3d9d08f8e429068923a3dd35ecbf0d45ca8071e1d09167c06'
$EXP_REP = 'd6f21e0860ddd59a2e6844da64a35fa2324a8d1c9973d0ecb4d4a5c5a9b45b61'
$EXP_SVG = '3c974b1a61242be784d18a1f5e94019dad9caa3c1f2d3d14390cf3da4121e894'

$eprj = Join-Path $Dir 'case1.eprj3'
$seed = Join-Path $Dir 'seed\case1.eprj3'
if (-not (Test-Path $seed)) { Fail "找不到种子模板 $seed（496 B 空工程，永不修改；从 cases/case1/case1.eprj3 拷一份过来）" }

# 0a. 同工程残留会话会抢文档，先清掉
$alive = (lceda-pro session list | Out-String | ConvertFrom-Json).value |
  Where-Object { $_.status -eq 'alive' -and $_.path -eq $eprj }
foreach ($s in $alive) {
  lceda-pro session close --session $s.sessionId --destroy true | Out-Null
  Ok "清掉残留会话 $($s.sessionId)"
}

# 0b. 从种子重建工程（保证每次起点相同；-NoReset 可跳过）
if (-not $NoReset) {
  foreach ($d in @('sch', 'pcb', 'panel')) {
    $p = Join-Path $Dir $d
    if (Test-Path $p) { Remove-Item $p -Recurse -Force }
  }
  Copy-Item $seed $eprj -Force
  Ok "工程已重置为种子（$((Get-Item $seed).Length) B）"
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
  Ok "ERC 0 / 网表 $($v.netlistBytes) 字符 / SVG $($v.renderSize) B"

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
# 网表归一化：剥离编辑器内部分配的 Unique ID（gge1..gge6 或空，非设计数据）
# 不剥离则原始字节会在 6,705 / 6,681 B 之间飘
$nl = Get-Content (Join-Path $Dir 'netlist.txt')
$keep = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $nl.Count; $i++) {
  $keep.Add($nl[$i])
  if ($nl[$i] -eq 'Unique ID') { $i++ }
}
$netH = ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash(
  [Text.Encoding]::UTF8.GetBytes(($keep -join "`n") + "`n")))).Replace('-', '').ToLower()
$repH = (Get-FileHash (Join-Path $Dir 'report.md') -Algorithm SHA256).Hash.ToLower()
$svg = Get-Content (Join-Path $Dir 'case1.svg') -Raw
$svgN = [regex]::Replace($svg, 'id="[0-9a-f]{16}(-e\d+)?"', 'id="X"')
# 第二个随机源：填充 pattern 的编号由渲染器按需分配，起始值随版本变化（旧版 1..6，4.1.126 起 2..7）
$svgN = [regex]::Replace($svgN, 'shapeFillStylePattern\d+', 'shapeFillStylePatternN')
$ms = [IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes($svgN))
$svgH = ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($ms))).Replace('-', '').ToLower()

$bad = 0
foreach ($p in @(@('netlist.txt(normalized)', $netH, $EXP_NET), @('report.md', $repH, $EXP_REP), @('case1.svg(normalized)', $svgH, $EXP_SVG))) {
  if ($p[1] -eq $p[2]) { Ok ("{0}  {1}" -f $p[0], $p[1]) } else { Write-Host ("DIFF {0}  实际 {1}  期望 {2}" -f $p[0], $p[1], $p[2]) -ForegroundColor Yellow; $bad++ }
}
if ($bad -eq 0) { Write-Host "`n全部通过：同一工程重跑，输出与基准一致。" -ForegroundColor Green }
else { Write-Host "`n$bad 项与基准不一致——先别改图，先查随机源。" -ForegroundColor Yellow; exit 1 }
