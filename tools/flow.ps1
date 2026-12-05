param(
  [Parameter(Mandatory = $true)][ValidateSet('init', 'status', 'gate')][string]$Action,
  [string]$Name = '',
  [int]$Stage = 0,
  [string]$Root = 'E:\Code\studies'
)
$ErrorActionPreference = 'Stop'
function Ok($m) { Write-Host "OK   $m" -ForegroundColor Green }
function Ng($m) { Write-Host "MISS $m" -ForegroundColor Yellow }
function Bad($m) { Write-Host "FAIL $m" -ForegroundColor Red; exit 1 }

function New-Dir($p) { if (-not (Test-Path $p)) { New-Item -ItemType Directory -Force $p | Out-Null } }

function Init-Study($n) {
  if (-not $n) { Bad 'init 需要 -Name' }
  $d = Join-Path $Root $n
  foreach ($s in '', 'spec', 'datasheet', 'plan', 'sch', 'evidence') { New-Dir (Join-Path $d $s) }

  $tpl = @{
    '00-wish.md' = "# 许愿（原文，不改写）`n`n> 在这里贴用户原话`n`n- 时间：`n- 记录人：`n"
    '01-breakdown.md' = @'
# S1 拆解

## 功能
- 输入：
- 输出：
- 做什么：

## 电气
| 指标 | 值 | 出处 |
|---|---|---|
| Vin | | |
| Vout | | |
| Iout | | |
| 纹波 | | |
| 精度 | | |

## 接口
- 连接器：
- 信号电平：
- 通信：

## 成本
- 打样预算：
- 器件等级（Basic/Extended）：
- 现货要求：
'@
    '02-assessment.md' = @'
# S2 评估

## 实现难度
- 器件数：
- 层数：
- 高频/大电流：
- 个人库器件（决定自动化程度）：

## 矛盾检测
| 编号 | 矛盾 | 处置 |
|---|---|---|
| | | |

## 应用场景
-

## 风险清单
| 风险 | 影响 | 是否推翻方案 |
|---|---|---|
| | | |
'@
    'spec\spec_sample.json' = "{`n  `"case`": `"$n`",`n  `"status`": `"draft — 无 TBD 才放行`"`n}`n"
    'spec\CHANGELOG.md' = "# spec 变更记录`n`n| 轮次 | 改动 | 原因 |`n|---|---|---|`n"
    'datasheet\manifest.json' = "{`n  `"_comment`": `"每个器件：file / sha256 / pages / keyFacts[{fact,page}]`"`n}`n"
    'plan\review.md' = @'
# S8 规划审查

- [ ] 每个器件关键脚都分配了网络
- [ ] 上拉/下拉/使能/自举/反馈阻容值有出处
- [ ] 开漏脚有上拉
- [ ] 输入输出都有去耦，容值耐压对得上
- [ ] 接插件引脚定义写清楚

用户签核：____（时间 / 原话）
'@
    'evidence\human-review.md' = @'
# S10 人工核查（不许 AI 代签）

| 核查项 | 手册页 | 我们的接法 | 结论 |
|---|---|---|---|
| 电源脚 | | | |
| 反馈分压位置 | | | |
| 使能/模式电平 | | | |
| 开漏上拉 | | | |

结论：____（通过 / 打回）
时间：
'@
  }
  foreach ($k in $tpl.Keys) {
    $p = Join-Path $d $k
    if (-not (Test-Path $p)) { Set-Content -LiteralPath $p -Value $tpl[$k] -Encoding UTF8 }
  }
  Ok "项目夹已建：$d"
  Ok '下一步：填 00-wish.md 原话，再走 01 拆解'
}

function Get-StageState($d) {
  $need = [ordered]@{
    'S0 许愿'      = @('00-wish.md')
    'S1 拆解'      = @('01-breakdown.md')
    'S2 评估'      = @('02-assessment.md')
    'S4 spec'      = @('spec\CHANGELOG.md')
    'S6 资料'      = @('datasheet\manifest.json')
    'S8 审查'      = @('plan\review.md')
    'S9 网表'      = @('evidence\netlist.txt')
    'S10 人工核查' = @('evidence\human-review.md')
    'S11 约束单'   = @('plan\layout-constraints.md')
  }
  $res = [ordered]@{}
  foreach ($k in $need.Keys) {
    $missing = @()
    foreach ($f in $need[$k]) {
      $p = Join-Path $d $f
      if (-not (Test-Path $p)) { $missing += $f }
      elseif ((Get-Item $p).Length -lt 40) { $missing += "$f(空)" }
    }
    if ($k -eq 'S4 spec') {
      $js = Get-ChildItem (Join-Path $d 'spec') -Filter *.json -ErrorAction SilentlyContinue
      if (-not $js) { $missing += 'spec\*.json' }
    }
    if ($k -eq 'S6 资料') {
      $mf = Join-Path $d 'datasheet\manifest.json'
      if ((Test-Path $mf) -and ((Get-Content $mf -Raw -Encoding UTF8) -notmatch '"file"')) { $missing += 'manifest(无条目)' }
    }
    if ($k -eq 'S10 人工核查') {
      $hr = Join-Path $d 'evidence\human-review.md'
      if ((Test-Path $hr) -and ((Get-Content $hr -Raw -Encoding UTF8) -notmatch '结论：\s*通过')) { $missing += 'human-review(未签核)' }
    }
    $res[$k] = $missing
  }
  $res
}

switch ($Action) {
  'init' { Init-Study $Name }
  'status' {
    if (-not $Name) { Bad 'status 需要 -Name' }
    $d = Join-Path $Root $Name
    if (-not (Test-Path $d)) { Bad "项目夹不存在：$d" }
    $st = Get-StageState $d
    Write-Host "`n项目：$d`n" -ForegroundColor Cyan
    foreach ($k in $st.Keys) {
      if ($st[$k].Count -eq 0) { Ok $k } else { Ng ("{0}  缺 {1}" -f $k, ($st[$k] -join ', ')) }
    }
    $done = @($st.Keys | Where-Object { $st[$_].Count -eq 0 }).Count
    Write-Host ("`n完成 {0}/{1} 个阶段`n" -f $done, $st.Keys.Count) -ForegroundColor Cyan
  }
  'gate' {
    if (-not $Name) { Bad 'gate 需要 -Name' }
    if ($Stage -le 0) { Bad 'gate 需要 -Stage <0-11>' }
    $d = Join-Path $Root $Name
    if (-not (Test-Path $d)) { Bad "项目夹不存在：$d" }
    $all = Get-StageState $d
    $bad = @()
    foreach ($k in @($all.Keys)) {
      $num = [int]([regex]::Match($k, 'S(\d+)').Groups[1].Value)
      if ($num -le $Stage -and $all[$k].Count -gt 0) { $bad += ("{0} 缺 {1}" -f $k, ($all[$k] -join ',')) }
    }
    if ($bad.Count -gt 0) { Write-Host ("`n未通过 S0..S{0} 门禁：" -f $Stage) -ForegroundColor Red; $bad | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }; exit 2 }
    Ok "S0..S$Stage 门禁通过，可以进入下一阶段"
  }
}
