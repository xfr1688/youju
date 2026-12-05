param(
  [string]$Dir = 'E:\Code\case2_work',
  [string]$Ext = 'builtin64cb04221b36f19b0d39f468a',
  [int]$InvTimeout = 120000,
  [switch]$PowerOnly,
  [switch]$Visible
)
$ErrorActionPreference = 'Stop'
function Fail($m) { Write-Host "FAIL: $m" -ForegroundColor Red; exit 1 }
function Ok($m) { Write-Host "OK   $m" -ForegroundColor Green }

$eprj = Join-Path $Dir 'case2.eprj3'
$js1 = Join-Path $Dir 'build_case2.js'
$js2 = Join-Path $Dir 'build_seat.js'
$nl = Join-Path $Dir 'case2_netlist.txt'
$png = Join-Path $Dir 'case2_full.png'
if (-not (Test-Path $eprj)) { Fail "找不到工程 $eprj" }

# 只清理 CLI 自己开的残留会话，不碰用户在 GUI 里手动开的窗口
$alive = (lceda-pro session list | Out-String | ConvertFrom-Json).value | Where-Object { $_.status -eq 'alive' -and $_.origin -eq 'cli' }
foreach ($s in $alive) { lceda-pro session close --session $s.sessionId --destroy true | Out-Null; Ok "清掉残留会话 $($s.sessionId)" }

$headlessFlag = if ($Visible) { 'false' } else { 'true' }
$openRaw = lceda-pro open --path $eprj --headless $headlessFlag | Out-String
$open = $openRaw | ConvertFrom-Json
if (-not $open.ok) { Fail "open 失败: $openRaw" }
$sid = $open.value.sessionId
Ok "工程已打开 session=$sid"

# --- 第一段：电源链（保留 20 脚以上的大器件，即座子）---
$invRaw = lceda-pro invoke --session $sid --ext-uuid $Ext --code-file $js1 --timeout $InvTimeout | Out-String
$inv = $invRaw | ConvertFrom-Json
if (-not $inv.ok) { Fail "电源链 invoke 抛错: $invRaw" }
$v = $inv.value
if ($v.fail) { Fail "电源链脚本内部失败: $($v.fail)" }
Ok ("电源链 " + $inv.durationMs + " ms / 器件引脚 " + ($v.pins.PSObject.Properties.Name).Count + " 个 / 走线 " + $v.routeCount + " 段")
if ($v.kept) { Ok ("保留大器件 " + $v.kept.Count + " 个（座子）") }
if ($v.collisions.Count -gt 0) { Fail ("电源链线段交叉 " + $v.collisions.Count + " 处：" + ($v.collisions -join ' | ')) }
$pErr = @($v.drc | Where-Object { $_.type -ne 'warn' })
if ($pErr.Count -gt 0) { Fail ("电源链 ERC error：" + (($pErr | ForEach-Object { $_.rule }) -join ', ')) }
Ok ("电源链 ERC error 0 条（warn " + $v.drc.Count + " 组，来自座子未接脚）")

if ($PowerOnly) { lceda-pro session close --session $sid --destroy true | Out-Null; Write-Host "`n仅电源链通过：$png" -ForegroundColor Cyan; exit 0 }

# --- 第二段：座子电源接入 ---
if (-not (Test-Path $js2)) { Fail "找不到 $js2" }
$inv2Raw = lceda-pro invoke --session $sid --ext-uuid $Ext --code-file $js2 --timeout $InvTimeout | Out-String
$inv2 = $inv2Raw | ConvertFrom-Json
if (-not $inv2.ok) { Fail "座子 invoke 抛错: $inv2Raw" }
$v2 = $inv2.value
if ($v2.fail) { Fail "座子脚本内部失败: $($v2.fail)" }
Ok ("座子 " + $inv2.durationMs + " ms / 有效脚 " + $v2.routes + " 条线 / VDDI 电容 " + $v2.vddiCap)
if (-not $v2.netlistSaved) { Fail '座位网表未保存' }
if (-not $v2.pngSaved) { Fail '座位渲染未保存' }

$err = 0
foreach ($d in $v2.drc) { if ($d.type -ne 'warn') { $err++ } }
if ($err -gt 0) { Fail ("ERC error " + $err + " 条") }

# --- 第三段：给未使用引脚打不连接标记（×）---
$js3 = Join-Path $Dir 'build_nc.js'
if (-not (Test-Path $js3)) { Fail "找不到 $js3" }
$inv3Raw = lceda-pro invoke --session $sid --ext-uuid $Ext --code-file $js3 --timeout $InvTimeout | Out-String
$inv3 = $inv3Raw | ConvertFrom-Json
if (-not $inv3.ok) { Fail "打叉 invoke 抛错: $inv3Raw" }
$v3 = $inv3.value
if ($v3.fail) { Fail "打叉脚本内部失败: $($v3.fail)" }
if ($v3.fail -gt 0) { Fail ("打叉失败 " + $v3.fail + " 个：" + ($v3.errs -join ' | ')) }
Ok ("不连接标记 " + $v3.done + " 个新打 / " + $v3.skip + " 个已接或已标 / 用时 " + $v3.ms + " ms")
if ($v3.drcTotal -ne 0) { Fail ("打叉后 ERC 仍有 " + $v3.drcTotal + " 条：" + ($v3.drcRules -join ', ')) }
Ok "打叉后 ERC 0 条（悬空告警已清零）"
if (-not $v3.pngSaved) { Fail '打叉版渲染未保存' }

# --- 第三段半：模块框 + 框底居中标题 ---
$js4 = Join-Path $Dir 'build_boxes2.js'
if (-not (Test-Path $js4)) { Fail "找不到 $js4" }
$inv4Raw = lceda-pro invoke --session $sid --ext-uuid $Ext --code-file $js4 --timeout $InvTimeout | Out-String
$inv4 = $inv4Raw | ConvertFrom-Json
if (-not $inv4.ok) { Fail "加框 invoke 抛错: $inv4Raw" }
$v4 = $inv4.value
if ($v4.fail) { Fail "加框脚本内部失败: $($v4.fail)" }
if ($v4.errs -and @($v4.errs).Count -gt 0) { Fail ("加框报错: " + (@($v4.errs) -join ' | ')) }
if ($v4.drc -ne 0) { Fail ("加框后 ERC " + $v4.drc + " 条") }
Ok ("模块框 " + @($v4.boxes).Count + " 个 / 电源链 " + $v4.chainBytes + " B / 座子 " + $v4.seatBytes + " B")

# --- 网表逐脚比对（12 网络）---
$net = Get-Content (Join-Path $Dir 'case2_seat_netlist.txt') -Raw -Encoding UTF8
$expect = [ordered]@{
  'GND'      = @('U1-1','C1-2','C2-2','C7-2','C8-2','R2-2','C4-1','C5-1','C6-2','U3-1','J1-4','U2-3','U2-6','C9-1','C10-1','R4-2','R6-2','U4-A6','U4-C4','U4-E7','U4-G5','U4-H10','U4-J5','U4-K8','U4-N2','U4-N5','U4-P4','U4-P6','C11-2')
  'SW'       = @('U1-2','C3-2','L1-1')
  '5V'       = @('U1-3','U1-5','C1-1','C2-1','U3-5','J1-2')
  'VFB'      = @('U1-4','R1-2','R2-1')
  'VBST'     = @('U1-6','C3-1')
  '3V3'      = @('L1-2','C7-1','C8-1','R1-1','C4-2','U3-3','U2-1','U2-5','C9-2','R5-1','U4-E6','U4-F5','U4-J10','U4-K9')
  '1V8'      = @('C5-2','U3-6','U2-2','C10-2','R3-1')
  'VCCQ'     = @('C6-1','U3-2','U3-7','U4-C6','U4-M4','U4-N4','U4-P3','U4-P5')
  'VCCQ_SEL' = @('U3-4','J1-3','R6-1')
  'ST'       = @('U3-8','J1-1','R5-2')
  'FB'       = @('U2-4','R3-2','R4-1')
  'VDDI'     = @('U4-C2','C11-1')
}
$blocks = [regex]::Matches($net, '(?m)^\(\r?\n(\S+)[^\r\n]*\r?\n((?:[A-Z]+\d+-[\w\-]+[^\r\n]*\r?\n)+)\)')
$got = @{}
foreach ($b in $blocks) {
  $n = $b.Groups[1].Value.Trim()
  $got[$n] = @([regex]::Matches($b.Groups[2].Value, '(?m)^([A-Z]+\d+-[\w\-]+)') | ForEach-Object { $_.Groups[1].Value })
}
$extra = @($got.Keys | Where-Object { -not $expect.Contains($_) -and $_ -notlike '$*' })
if ($extra.Count -gt 0) { Fail ("网表出现多余网络：" + ($extra -join ', ')) }
$pinTotal = 0
foreach ($k in $expect.Keys) {
  if (-not $got.ContainsKey($k)) { Fail "网表缺网络 $k" }
  $a = ($got[$k] | Sort-Object) -join ','
  $b = ($expect[$k] | Sort-Object) -join ','
  if ($a -ne $b) { Fail "网络 $k 成员不符：`n  实际[$a]`n  期望[$b]" }
  $pinTotal += $expect[$k].Count
  Ok ("网络 {0,-8} {1,2} 脚" -f $k, $expect[$k].Count)
}
Ok "网络 $($expect.Count) 个 / 引脚 $pinTotal 个全部闭合"

Ok "seat netlist sha256 $((Get-FileHash (Join-Path $Dir 'case2_seat_netlist.txt') -Algorithm SHA256).Hash.ToLower())"
Ok "seat png $((Get-Item (Join-Path $Dir 'case2_seat.png')).Length) B"
if (Test-Path (Join-Path $Dir 'case2_seat_nc.png')) { Ok "seat-nc png $((Get-Item (Join-Path $Dir 'case2_seat_nc.png')).Length) B" }

if ($Visible) {
  Ok ('前台窗口保持打开（session ' + $sid + '），可直接在 EDA 里看图纸')
} else {
  lceda-pro session close --session $sid --destroy true | Out-Null
}

Write-Host ("`n全部通过：$Dir\case2_seat_nc.png") -ForegroundColor Cyan
