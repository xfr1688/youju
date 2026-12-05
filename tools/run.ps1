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
# 2026-12-06 重算：案例 1 改为模块框版（网络标签连接），拓扑未变但坐标全换，三项基准随之更新，
# 新基准已连跑两次逐字节一致。SVG 另需抹掉 id 与 shapeFillStylePattern 两处随机源。
$EXP_NET = 'bdb251e4db9b9f0739cdb30cadbf0c66c7a4f014676835a844bf921dcee17d45'
$EXP_REP = '18d1a09b634996d08c371dead865e4cfc835b3a8775987163e202e21eb5c74eb'
$EXP_SVG = '044e0badb35ad62b2dd597fb8ff878ae8428a2e9190ddd5cb602de03c5c2890c'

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
  # EDA 冷启动后首次 invoke 偶发 ERC 报 2 条（文档/库索引未就绪），重跑一次即可归零；
  # 第二次仍报错就是真错，直接 Fail。只允许一次重试，不允许“重试到通过”。
  $v = $null
  for ($attempt = 1; $attempt -le 2; $attempt++) {
    $invRaw = lceda-pro invoke --session $sid --ext-uuid $Ext --code-file (Join-Path $Dir 'build_case1.js') --timeout 400000 | Out-String
    $inv = $invRaw | ConvertFrom-Json
    if (-not $inv.ok) { Fail "invoke 抛错: $invRaw" }
    $v = $inv.value
    if (-not $v.drc -or @($v.drc).Count -eq 0) { break }
    if ($attempt -eq 1) { Ok ("首次 ERC " + @($v.drc).Count + " 条（冷启动抖动），重跑一次") }
  }
  if ($v.netErr) { Fail "网表未落盘: $($v.netErr)" }
  if ($v.renderThrow) { Fail "SVG 未落盘: $($v.renderThrow)" }
  if (-not $v.netlistSaved) { Fail 'netlistSaved 不是 true' }
  if (-not $v.svgSaved) { Fail 'svgSaved 不是 true' }
  if (@($v.drc).Count -ne 0) { Fail ("ERC 报错 " + @($v.drc).Count + " 条：" + ((@($v.drc) | ForEach-Object { $_.rule }) -join ', ')) }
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
