param(
  [string]$Dir = 'E:\Code\case3_work',
  [string]$Ext = 'builtin64cb04221b36f19b0d39f468a',
  [int]$InvTimeout = 240000,
  [switch]$Visible
)
$ErrorActionPreference = 'Stop'
function Fail($m) { Write-Host "FAIL: $m" -ForegroundColor Red; exit 1 }
function Ok($m) { Write-Host "OK   $m" -ForegroundColor Green }

$eprj = Join-Path $Dir 'case3.eprj3'
$js = Join-Path $Dir 'build_case3.js'
$nl = Join-Path $Dir 'case3_netlist.txt'
$png = Join-Path $Dir 'case3_full.png'
if (-not (Test-Path $eprj)) { Fail "找不到工程 $eprj" }
if (-not (Test-Path $js)) { Fail "找不到脚本 $js" }

$alive = (lceda-pro session list | Out-String | ConvertFrom-Json).value | Where-Object { $_.status -eq 'alive' -and $_.origin -eq 'cli' }
foreach ($s in $alive) { lceda-pro session close --session $s.sessionId --destroy true | Out-Null; Ok "清掉残留会话 $($s.sessionId)" }

$headlessFlag = if ($Visible) { 'false' } else { 'true' }
$open = (lceda-pro open --path $eprj --headless $headlessFlag | Out-String | ConvertFrom-Json)
if (-not $open.ok) { Fail 'open 失败' }
$sid = $open.value.sessionId
Ok "工程已打开 session=$sid"

$inv = (lceda-pro invoke --session $sid --ext-uuid $Ext --code-file $js --timeout $InvTimeout | Out-String | ConvertFrom-Json)
if (-not $inv.ok) { Fail ("invoke 抛错: " + $inv.error.message) }
$v = $inv.value
if ($v.errs.Count -gt 0) { Fail ("脚本内报错: " + ($v.errs -join ' | ')) }
Ok ("生成 $($inv.durationMs) ms / 走线 $($v.routes) 段 / 网络标签 $($v.labels) 个")
if ($v.drc.Count -gt 0) { Fail ("ERC 有 " + $v.drc.Count + " 条: " + (($v.drc | ForEach-Object { $_.rule }) -join ', ')) }
Ok 'ERC 0 条（无短路、无悬空）'
if (-not $v.netlistSaved) { Fail '网表未保存' }
if (-not $v.pngSaved) { Fail '渲染图未保存' }

# --- 网表逐脚比对 ---
$net = Get-Content $nl -Raw -Encoding UTF8
$expect = [ordered]@{
  'USB5V' = @('J1-1','C1-1','C2-1','R3-1','U1-3','U1-5')
  'GND'   = @('J1-2','J1-4','C1-2','C2-2','C3-2','C4-2','C5-2','R4-2','U1-1','C6-2','C7-2','U2-2','U2-13','U2-15','R2-2','C8-2')
  'VBAT'  = @('J1-3','C4-1','U1-6')
  'VOUT'  = @('C3-1','U1-2','U1-7','C7-1','U2-1','U2-10','U2-11','U2-12')
  'PR1'   = @('R3-2','R4-1','U1-4')
  'ST'    = @('U1-8','R5-2')
  '3V3'   = @('C5-1','R5-1','C6-1','U2-4','U2-5','R1-1','C8-1')
  'VFB'   = @('U2-3','R1-2','R2-1')
  'LX2'   = @('U2-6','U2-7','L1-2')
  'SW'    = @('U2-8','U2-9','L1-1')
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
  Ok ("网络 {0,-6} {1,2} 脚" -f $k, $expect[$k].Count)
}
Ok "网络 $($expect.Count) 个 / 引脚 $pinTotal 个全部闭合"
Ok "netlist sha256 $((Get-FileHash $nl -Algorithm SHA256).Hash.ToLower())"
Ok "png $((Get-Item $png).Length) B"

if ($Visible) { Ok '前台窗口保持打开' } else { lceda-pro session close --session $sid --destroy true | Out-Null }
Write-Host ("`n全部通过：$png") -ForegroundColor Cyan
