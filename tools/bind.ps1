# 证据绑定：spec 参数 → 电路位置（人写的映射，脚本只做校验）
# 用法：pwsh -NoProfile -File tools/bind.ps1
param(
  [string]$Spec = "E:\Code\youju_run\spec_ams1117.json",
  [string]$Netlist = "E:\Code\youju_run\netlist.txt",
  [string]$OutDir = "E:\Code\youju_run"
)

$ErrorActionPreference = 'Stop'
$specObj = Get-Content -LiteralPath $Spec -Raw -Encoding UTF8 | ConvertFrom-Json

# ---- 解析 Protel2 网表：designator-pin -> net 与 net -> pins ----
$lines = (Get-Content -LiteralPath $Netlist -Encoding UTF8) -split "`r?`n"
$pinNet = @{}
$netPins = @{}
$inNet = $false
$curNet = $null
foreach ($ln in $lines) {
  $t = $ln.Trim()
  if ($t -eq '(') { $inNet = $true; $curNet = $null; continue }
  if ($t -eq ')') { $inNet = $false; $curNet = $null; continue }
  if (-not $inNet) { continue }
  if ($null -eq $curNet -and $t -ne '') { $curNet = $t; $netPins[$curNet] = @(); continue }
  if ($t -eq '' -or $null -eq $curNet) { continue }
  $first = ($t -split '\s+')[0]
  if ($first -match '^([A-Za-z][A-Za-z0-9_]*)-(\w+)$') {
    $key = $Matches[1] + '-' + $Matches[2]
    $pinNet[$key] = $curNet
    $netPins[$curNet] += $key
  }
}

# ---- 设计映射：参数 -> 它约束的电路位置 ----
# 注：CA45A 困电容符号 pin1 为正极，正极必须接高电位 3V3；旧版把它接在 GND 侧属极性反接，已纠正。
$map = @(
  @{ field = 'Output Voltage';   kind = 'net';   net = '3V3';  why = '稳压输出节点' },
  @{ field = 'Output Current';   kind = 'net';   net = '3V3';  why = '输出能力挂在 3V3' },
  @{ field = 'Dropout Voltage';  kind = 'net';   net = 'VIN';  why = '压差作用在 VIN->3V3' },
  @{ field = 'Vin max';          kind = 'net';   net = 'VIN';  why = '输入耐压节点' },
  @{ field = 'Min Load Current'; kind = 'chain'; parts = @('R1','R2'); why = '最小负载由 R1+R2 提供' },
  @{ field = 'Output Capacitor'; kind = 'part';  ref = 'C2'; pins = @('1','2'); nets = @('3V3','GND'); why = '22uF 困必须在输出端；CA45A 符号 pin1 为正极，正极必须接高电位 3V3，pin2->GND' },
  @{ field = 'PSRR';             kind = 'part';  ref = 'C2'; pins = @('1'); nets = @('3V3'); why = 'PSRR 指标以 C_OUT=22uF 困为条件' }
)

$rows = @()
foreach ($p in $specObj.params) {
  $m = $map | Where-Object { $_.field -eq $p.field } | Select-Object -First 1
  $tier = if ($p.page) { 'T1' } else { 'T0' }   # T1=有手册页码；T0=仅库字段
  $status = 'UNBOUND'; $bound = @{}; $check = 'no mapping'
  if ($m) {
    if ($m.kind -eq 'net') {
      $pins = @($netPins[$m.net])
      $status = if ($pins.Count -gt 0) { 'PASS' } else { 'FAIL' }
      $bound = @{ net = $m.net; pins = $pins; why = $m.why }
      $check = "$($m.net) 上有 $($pins.Count) 个引脚"
    }
    elseif ($m.kind -eq 'part') {
      $okAll = $true; $detail = @()
      for ($i = 0; $i -lt $m.pins.Count; $i++) {
        $k = "$($m.ref)-$($m.pins[$i])"
        $want = $m.nets[$i]
        $got = $pinNet[$k]
        $ok = ($got -eq $want)
        if (-not $ok) { $okAll = $false }
        $detail += "$k=$got(期望$want)"
      }
      $status = if ($okAll) { 'PASS' } else { 'FAIL' }
      $bound = @{ ref = $m.ref; detail = $detail; why = $m.why }
      $check = $detail -join '; '
    }
    elseif ($m.kind -eq 'chain') {
      $a = $pinNet["$($m.parts[0])-2"]
      $b = $pinNet["$($m.parts[1])-1"]
      $status = if ($a -and $a -eq $b -and $a -notin @('GND','VIN','3V3')) { 'PASS' } else { 'FAIL' }
      $bound = @{ parts = $m.parts; node = $a; why = $m.why }
      $check = "$($m.parts[0])-2 与 $($m.parts[1])-1 同在 $a"
    }
  }
  $rows += [pscustomobject]@{
    field = $p.field; value = $p.value; tier = $tier
    source = $p.source; page = $p.page; quote = $p.quote
    bound_to = ($bound | ConvertTo-Json -Compress -Depth 4)
    check = $check; status = $status
  }
}

foreach ($u in $specObj.unverified) {
  $rows += [pscustomobject]@{
    field = $u.item; value = '未验证'; tier = 'T2'
    source = 'none'; page = $null; quote = $u.reason
    bound_to = '{}'; check = '拒绝给出数值'; status = 'UNVERIFIED'
  }
}

# ---- 覆盖率（三层互斥：T0 库字段 / T1 手册页码 / T2 未验证）----
$tot = $rows.Count
$t0 = ($rows | Where-Object { $_.tier -eq 'T0' }).Count
$t1 = ($rows | Where-Object { $_.tier -eq 'T1' }).Count
$t2 = ($rows | Where-Object { $_.tier -eq 'T2' }).Count
$pass = ($rows | Where-Object { $_.status -eq 'PASS' }).Count
$fail = ($rows | Where-Object { $_.status -eq 'FAIL' -or $_.status -eq 'UNASSIGNED' -or $_.status -eq 'UNBOUND' }).Count
$cov = "T0 {0:N0}% / T1 {1:N0}% / T2 {2:N0}%  (n={3})" -f (100*$t0/$tot), (100*$t1/$tot), (100*$t2/$tot), $tot

# ---- 落盘 ----
$bindJson = [pscustomobject]@{
  schema = 'youju/binding@0.1'
  part = $specObj.part
  datasheet = $specObj.datasheet
  coverage = $cov
  checked = @{ pass = $pass; fail = $fail; total = $tot }
  rows = $rows
}
$bindJson | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $OutDir 'binding.json') -Encoding UTF8

$md = @()
$md += '# 证据绑定表（案例 1 · AMS1117）'
$md += ''
$md += "- 覆盖率：``$cov``"
$md += "- 校验：PASS $pass / FAIL $fail / 共 $tot"
$md += ''
$md += '| 参数 | 值 | 证据层 | 来源 | 页 | 绑到 | 结果 |'
$md += '|---|---|---|---|---|---|---|'
foreach ($r in $rows) {
  $md += "| $($r.field) | $($r.value) | $($r.tier) | $($r.source) | $($r.page) | $($r.check) | $($r.status) |"
}
$md -join "`n" | Set-Content -LiteralPath (Join-Path $OutDir 'report.md') -Encoding UTF8

[pscustomobject]@{
  coverage = $cov
  pass = $pass; fail = $fail; total = $tot
  nets = ($netPins.Keys | Sort-Object)
  rows = ($rows | Select-Object field, tier, status, check)
} | ConvertTo-Json -Depth 5
