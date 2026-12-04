# 怎么用 / 怎么测

## 最快：一条命令

```powershell
pwsh -NoProfile -File E:\Code\youju_run\run.ps1
```

它自己干完：清残留会话 → 从 496 B 种子重建工程 → 画图/ERC/网表/SVG → 证据绑定 → 对三个基准值自检。

全绿长这样：

```
OK   工程已重置为种子（496 B）
OK   工程已打开 session=bb27f7f3-...
OK   ERC 0 / 网表 6055 字符 / SVG 24784 B
OK   绑定 7/9 PASS  覆盖 T0 11% / T1 67% / T2 22%  (n=9)
OK   netlist.txt(normalized)  a97c218d72f4...167c06
OK   report.md                d6f21e0860dd...b45b61
OK   case1.svg(normalized)    4bfd0c3c766b...bc876

全部通过：同一工程重跑，输出与基准一致。
```

退出码 0 = 通过，非 0 = 有项不一致。

## 拒画：算不出来，就不画

```powershell
# 拒画（退出码 3）：24V 超过 AMS1117 的 15V 上限
pwsh -NoProfile -File E:\Code\youju_run\design.ps1 -Request '{"vin":"24V","vout":"3.3V","iout":"0.5A"}'

# 拒答（退出码 4）：ESR 手册没给区间
pwsh -NoProfile -File E:\Code\youju_run\design.ps1 -Request '{"vin":"5V","vout":"3.3V","iout":"0.5A"}' -Question 'ESR 稳定窗口'

# 放行（退出码 0）：一路画到 ERC 0
pwsh -NoProfile -File E:\Code\youju_run\design.ps1 -Request '{"vin":"5V","vout":"3.3V","iout":"0.5A"}'
```

只要跑 `gate.ps1` 而不想画图，把 `design.ps1` 换成 `gate.ps1`，参数一样。

## 0. 前置

- 立创EDA 专业版：`D:\lceda-pro\lceda-pro.exe`（在 PATH 里，直接敲 `lceda-pro` 也行）
- 工作目录：`E:\Code\youju_run`
- 种子：`E:\Code\youju_run\seed\case1.eprj3`（496 B，从仓库 `cases/case1/case1.eprj3` 拷一份过来，永不修改）
- **必须用 `pwsh`（PowerShell 7）**。Windows PowerShell 5.1 按 GBK 读 UTF-8 脚本，会把中文正则读成乱码并直接报 ParserError。

## 1. 拆开看：打开工程

```powershell
lceda-pro open --path E:\Code\youju_run\case1.eprj3 --headless true
```

返回 `{"ok":true,"value":{"sessionId":"...","headless":true}}`，记下 `sessionId`。

**必须 `--headless true`。** 不加会开一个可见窗口占住工程，后续写盘全被拒（见第 5 节）。

## 2. 拆开看：画图 → ERC → 网表 → 出图

```powershell
lceda-pro invoke --session <sessionId> --ext-uuid builtin64cb04221b36f19b0d39f468a --code-file E:\Code\youju_run\build_case1.js --timeout 400000
```

约 8 秒。**通过长这样：**

```json
{"polls":1,"save":"true","drc":[],"ercPolls":0,"drcPassed":true,
 "netlistSaved":true,"renderSize":24784,"svgSaved":true}
```

判据：`drc` 空数组、`netlistSaved:true`、`svgSaved:true`。

`--ext-uuid` 那串是内置扩展 `eext-common` 的 uuid（`lceda-pro functions --session <id>` 可查，字段 `isAllowExternalInteractions: true`）。

## 3. 拆开看：证据绑定

```powershell
pwsh -NoProfile -File E:\Code\youju_run\bind.ps1
```

**通过长这样：** `T0 11% / T1 67% / T2 22% (n=9)`、`pass 7 / fail 0 / total 9`。

产出：

- `binding.json` —— 每个参数绑到哪个功能引脚/网络、证据层级、校验结果；
- `report.md` —— 人看的表（参数 / 值 / 来源 / 页码 / 绑到 / 结果）。

## 4. 三个基准值（哪些数应该对上）

| 产物 | 稳定到哪一层 | 基准 |
|---|---|---|
| `netlist.txt` | 剥离编辑器内部的 `Unique ID` 后一致 | `a97c218d72f42ec3d9d08f8e429068923a3dd35ecbf0d45ca8071e1d09167c06` |
| `report.md` | 全文逐字节 | `d6f21e0860ddd59a2e6844da64a35fa2324a8d1c9973d0ecb4d4a5c5a9b45b61` |
| `case1.svg` | 去图元 `id=` 后一致 | `4bfd0c3c766bf2be0a1ce29bc214697daef9c735a4efaddbdd5b17b1d4dbc876` |

**不剥离会怎样：**`netlist.txt` 在 6,705 / 6,681 B 之间交替，`case1.svg` 每次哈希都不同。两者都已定位到具体字段（`Unique ID` 是编辑器异步分配的 `ggeN`；SVG 的 `id` 是随机十六进制），详见 `docs/finding-netlist-determinism.md`。

归一化代码：

```powershell
# 网表：跳过 "Unique ID" 后面那一行
$nl = Get-Content netlist.txt; $keep = @()
for ($i = 0; $i -lt $nl.Count; $i++) { $keep += $nl[$i]; if ($nl[$i] -eq 'Unique ID') { $i++ } }

# SVG：把图元 id 全部替成 X
$s = Get-Content case1.svg -Raw
$n = [regex]::Replace($s,'id="[0-9a-f]{16}(-e\d+)?"','id="X"')
```

## 5. 出问题怎么办（都是本机实测过的坑）

| 现象 | 原因 | 处理 |
|---|---|---|
| `ok:true` 但 `netErr/renderThrow: 错误：未启用扩展和独立脚本的外部交互权限！` | `invoke` 漏了 `--ext-uuid`，跑在“独立脚本权限”下，禁止写盘 | 补上 `--ext-uuid builtin64cb04221b36f19b0d39f468a`。**CLI 的 `ok:true` 只代表代码跑完了** |
| 写盘被拒，即使带了 `--ext-uuid` | 之前 `open` 没加 `--headless true`，可见窗口占住工程 | `lceda-pro session list` 找 `headless:false` 的，`session close --session <id> --destroy true`，再重开 |
| `EXECUTION_ERROR: 获取所有器件失败` | 同工程上还有另一个活会话 | 先 `session list` 把同路径活会话全关（`run.ps1` 第 0 步已自动做） |
| `bind.ps1` 报 `Unexpected token '$('` / 中文变 `鏈熸湜` | 用 Windows PowerShell 5.1 跑的 | 用 `pwsh -File` |
| `document tree not ready` | 工程刚建，或上一份被占用 | 重开 `open --path`，等 5 秒（脚本已内置 30 次轮询） |
| `doctype(0) not support check sch drc` | 图页没进标签页 | 脚本已内置 `openDocument`；若仍报，确认 `open` 路径是 `.eprj3` 文件不是文件夹 |
| `PARAM_REQUIRED ... region` | `renderRegion` 把 `region` 裸传了 | 照 `build_case1.js` 第 72 行：`region` 包进 options，且 `projectId/schematicName/pageName` 三必填 |
| 网表 sha 变了但拓扑看着对 | `Unique ID` 飘了 | 先按第 4 节剥离再比；差得更多就 diff 看是哪几行 |
| 网表里电容引脚网络反了 | 无极性电容符号 pin1/pin2 与电阻相反（钽电容 pin1 在下） | 正常，但必须报出来（`bind.ps1` 已做 `C2-2=3V3 / C2-1=GND` 逐脚核对） |
| `getLibrariesPaths` 报“非全离线客户端环境” | 综合库在 GUI 的 IndexedDB 里，CLI 读不到 | 外部库/自绘封装只能在 GUI 导入一次 |

## 6. 证据怎么记

不要写裸字节数。每次跑完记三件套：

```powershell
Get-FileHash E:\Code\youju_run\sch\Schematic1\P1.esch2 -Algorithm SHA256
```

`commit + sha256 + bytes` 一起进 `manifest.json`。
