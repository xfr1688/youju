param(
  [string]$Dir = 'E:\Code\case2_work',
  [string]$Ext = 'builtin64cb04221b36f19b0d39f468a',
  [int]$InvTimeout = 120000
)
$ErrorActionPreference = 'Stop'
function Fail($m) { Write-Host "FAIL: $m" -ForegroundColor Red; exit 1 }
function Ok($m) { Write-Host "OK   $m" -ForegroundColor Green }

$eprj = Join-Path $Dir 'case2.eprj3'
$js = Join-Path $Dir 'build_case2.js'
$nl = Join-Path $Dir 'case2_netlist.txt'
$png = Join-Path $Dir 'case2_full.png'
if (-not (Test-Path $eprj)) { Fail "找不到工程 $eprj" }
if (-not (Test-Path $js)) { Fail "找不到脚本 $js" }

$alive = (lceda-pro session list | Out-String | ConvertFrom-Json).value | Where-Object { $_.status -eq 'alive' }
foreach ($s in $alive) { lceda-pro session close --session $s.sessionId --destroy true | Out-Null; Ok "清掉残留会话 $($s.sessionId)" }

$openRaw = lceda-pro open --path $eprj --headless true | Out-String
$open = $openRaw | ConvertFrom-Json
if (-not $open.ok) { Fail "open 失败: $openRaw" }
$sid = $open.value.sessionId
Ok "工程已打开 session=$sid"

$invRaw = lceda-pro invoke --session $sid --ext-uuid $Ext --code-file $js --timeout $InvTimeout | Out-String
$inv = $invRaw | ConvertFrom-Json
if (-not $inv.ok) { Fail "invoke 抛错: $invRaw" }
$v = $inv.value
if ($v.fail) { Fail "脚本内部失败: $($v.fail)" }
Ok ("耗时 " + $inv.durationMs + " ms / 器件引脚 " + ($v.pins.PSObject.Properties.Name).Count + " 个 / 走线 " + $v.routeCount + " 段")
if (-not $v.netlistSaved) { Fail 'netlistSaved 不是 true' }
if (-not $v.pngSaved) { Fail 'pngSaved 不是 true' }

if ($v.collisions.Count -gt 0) { Write-Host ("注意：线段交叉 " + $v.collisions.Count + " 处：" + ($v.collisions -join ' | ')) -ForegroundColor Yellow }
if ($v.drc.Count -eq 0) { Ok 'ERC 0 条' } else { Fail ("ERC 有 " + $v.drc.Count + " 条：" + (($v.drc | ForEach-Object { $_.rule }) -join ', ')) }

$net = Get-Content $nl -Raw -Encoding UTF8
$expect = [ordered]@{
  'GND'      = @('U1-1','C1-2','C2-2','C7-2','C8-2','R2-2','C4-1','C5-1','C6-2','U3-1','J1-4','U2-3','U2-6','C9-1','C10-1','R4-2')
  'SW'       = @('U1-2','C3-2','L1-1')
  '5V'       = @('U1-3','U1-5','C1-1','C2-1','U3-5','J1-2')
  'VFB'      = @('U1-4','R1-2','R2-1')
  'VBST'     = @('U1-6','C3-1')
  '3V3'      = @('L1-2','C7-1','C8-1','R1-1','C4-2','U3-3','U2-1','U2-5','C9-2')
  '1V8'      = @('C5-2','U3-6','U2-2','C10-2','R3-1')
  'VCCQ'     = @('C6-1','U3-2','U3-7')
  'VCCQ_SEL' = @('U3-4','J1-3')
  'ST'       = @('U3-8','J1-1')
  'FB'       = @('U2-4','R3-2','R4-1')
}
$blocks = [regex]::Matches($net, '(?m)^\(\r?\n(\S+)[^\r\n]*\r?\n((?:[A-Z]+\d+-[\w\-]+[^\r\n]*\r?\n)+)\)')
$got = @{}
foreach ($b in $blocks) {
  $n = $b.Groups[1].Value.Trim()
  $got[$n] = @([regex]::Matches($b.Groups[2].Value, '(?m)^([A-Z]+\d+-\d+)') | ForEach-Object { $_.Groups[1].Value })
}
$extra = @($got.Keys | Where-Object { -not $expect.Contains($_) -and $_ -notlike '$*' })
if ($extra.Count -gt 0) { Fail ("网表出现多余网络：" + ($extra -join ', ')) }
$pinTotal = 0
foreach ($k in $expect.Keys) {
  if (-not $got.ContainsKey($k)) { Fail "网表缺网络 $k" }
  $a = ($got[$k] | Sort-Object) -join ','
  $b = ($expect[$k] | Sort-Object) -join ','
  if ($a -ne $b) { Fail "网络 $k 成员不符：实际[$a] 期望[$b]" }
  $pinTotal += $expect[$k].Count
  Ok ("网络 {0,-8} {1,2} 脚" -f $k, $expect[$k].Count)
}
Ok "网络 $($expect.Count) 个 / 引脚 $pinTotal 个全部闭合"

Ok "netlist sha256 $((Get-FileHash $nl -Algorithm SHA256).Hash.ToLower())"
Ok "png $((Get-Item $png).Length) B"

lceda-pro session close --session $sid --destroy true | Out-Null
Write-Host "`n全部通过：$png / $nl" -ForegroundColor Cyan