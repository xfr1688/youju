param(
  [Parameter(Mandatory = $true)][string]$Request,
  [string]$Question,
  [string]$Spec = 'E:\Code\youju_run\spec_ams1117.json'
)
# youju gate 0.1 -- 先算账，再画图。算不出来或越界，就不画。
# 退出码: 0=放行  3=拒画(有参数越界)  4=拒答(问到未验证项)
$ErrorActionPreference = 'Stop'

$specData = Get-Content $Spec -Raw -Encoding UTF8 | ConvertFrom-Json
function P($field) { $specData.params | Where-Object { $_.field -eq $field } | Select-Object -First 1 }
function Num($s) { if ($s -match '([0-9]+(?:\.[0-9]+)?)') { [double]$Matches[1] } else { $null } }
# 统一成基准单位: V / A（函数名避开 si 别名 = Set-Item）
function AsBase($s) {
  $n = Num $s; if ($null -eq $n) { return $null }
  if ("$s" -match '^\s*[0-9.]+\s*m[AV]') { return $n / 1000 }
  return $n
}

$req = $Request | ConvertFrom-Json
$pVin = P 'Vin max'
$pIout = P 'Output Current'
$pImin = P 'Min Load Current'
$pDrop = P 'Dropout Voltage'
$part = $specData.part

$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("youju gate 0.1  part=$($part.lcsc) $($part.mpn)  spec=$($specData.schema)")
$lines.Add("request  vin=$($req.vin) vout=$($req.vout) iout=$($req.iout)")

$blocked = 0; $passed = 0; $skipped = 0
function Ev($p) {
  $t = "        证据 $($p.field) = $($p.value)  (page $($p.page), $($p.confidence))"
  if ($p.quote) { $t = $t + " `"$($p.quote)`"" }
  return $t
}

# 1) 输入电压上限
$vin = AsBase $req.vin
if ($null -eq $vin) { $lines.Add("[SKIP]  VIN_MAX   请求没给 vin"); $skipped++ }
elseif ($vin -gt (Num $pVin.value)) {
  $lines.Add("[BLOCK] VIN_MAX   要求 vin <= $(Num $pVin.value)V，实际 $($req.vin)")
  $lines.Add((Ev $pVin)); $blocked++
}
else { $lines.Add("[PASS]  VIN_MAX   $($req.vin) <= $($pVin.value)"); $lines.Add((Ev $pVin)); $passed++ }

# 2) 输出电流上限
$iout = AsBase $req.iout
if ($null -eq $iout) { $lines.Add("[SKIP]  IOUT_MAX  请求没给 iout"); $skipped++ }
elseif ($iout -gt (Num $pIout.value)) {
  $lines.Add("[BLOCK] IOUT_MAX  要求 iout <= $(Num $pIout.value)A，实际 $($req.iout)")
  $lines.Add((Ev $pIout)); $blocked++
}
else { $lines.Add("[PASS]  IOUT_MAX   $($req.iout) <= $($pIout.value)"); $lines.Add((Ev $pIout)); $passed++ }

# 3) 最小负载（手册 p3 Note 5）
if ($null -eq $iout) { $lines.Add("[SKIP]  IOUT_MIN  请求没给 iout"); $skipped++ }
elseif ($iout -lt (AsBase $pImin.value)) {
  $lines.Add("[BLOCK] IOUT_MIN  要求 iout >= $($pImin.value)，实际 $($req.iout)")
  $lines.Add((Ev $pImin)); $blocked++
}
else { $lines.Add("[PASS]  IOUT_MIN   $($req.iout) >= $($pImin.value)"); $lines.Add((Ev $pImin)); $passed++ }

# 4) 压差
$vout = Num $req.vout
if ($null -eq $vin -or $null -eq $vout) { $lines.Add("[SKIP]  DROPOUT   缺 vin 或 vout"); $skipped++ }
else {
  $need = (Num $pDrop.value)
  $margin = $vin - $vout
  if ($margin -lt $need) { $lines.Add("[BLOCK] DROPOUT   要求 vin-vout >= ${need}V，实际 $($margin)V"); $lines.Add((Ev $pDrop)); $blocked++ }
  else { $lines.Add("[PASS]  DROPOUT   vin-vout = $($margin)V >= ${need}V"); $lines.Add((Ev $pDrop)); $passed++ }
}

# 5) 问到未验证项 -> 拒答，不给数字
$refused = 0
if ($Question) {
  $hit = $specData.unverified | Where-Object { $Question -match [regex]::Escape($_.item) -or $_.item -match [regex]::Escape($Question) } | Select-Object -First 1
  if (-not $hit) { $hit = $specData.unverified | Where-Object { $Question -match ($_.item -replace '[^\w]', '') } | Select-Object -First 1 }
  if ($hit) {
    $lines.Add("[REFUSE] QUESTION  「$($hit.item)」不报数字")
    $lines.Add("        理由 $($hit.reason)")
    $refused++
  }
  else { $lines.Add("[PASS]  QUESTION  未命中已知未验证项，但也不代表可给出数字") }
}

$lines.Add("summary   pass=$passed block=$blocked skip=$skipped refuse=$refused")

$code = 0
if ($blocked -gt 0) { $lines.Add("结论  拒画：设计需求与本器件规格冲突，不生成原理图。"); $code = 3 }
elseif ($refused -gt 0) { $lines.Add("结论  拒答：该参数无出处，不报数字、不据此画图。"); $code = 4 }
else { $lines.Add("结论  放行：全部参数有出处且未越界，可进入画图。"); $code = 0 }

# 逐字节可复现：固定 LF、UTF8 无 BOM
$out = ($lines -join "`n") + "`n"
[IO.File]::WriteAllText([IO.Path]::Combine($env:TEMP, 'youju_gate_out.txt'), $out, (New-Object Text.UTF8Encoding($false)))
$out
exit $code
