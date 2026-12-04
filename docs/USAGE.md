# 怎么用 / 怎么测

## 最快：一条命令

```powershell
pwsh -NoProfile -File E:\Code\youju_run\run.ps1
```

它自己干完四件事：清残留会话 → 开工程 → 画图/ERC/网表/SVG → 证据绑定，最后对三个基准值自检。**全绿长这样：**

```
OK   清掉残留会话 0af657b7-...
OK   工程已打开 session=3a8861e3-...
OK   ERC 0 / 网表 6079 B / SVG 24784 B
OK   绑定 7/9 PASS  覆盖 T0 11% / T1 67% / T2 22%  (n=9)
OK   netlist.txt  fb75cdb75379...cd6081
OK   report.md  d6f21e0860dd...a9b45b61
OK   case1.svg(normalized)  4bfd0c3c766b...4dbc876

全部通过：同一工程重跑，输出与基准一致。
```

退出码 0 = 通过，非 0 = 有项不一致。

下面是拆开的三步，想单独跑某一步才需要看。

## 0. 前置

- 立创EDA 专业版：`D:\lceda-pro\lceda-pro.exe`（在 PATH 里，直接敲 `lceda-pro` 也行）
- 工作目录：`E:\Code\youju_run`
- **必须用 `pwsh`（PowerShell 7）**。Windows PowerShell 5.1 按 GBK 读 UTF-8 脚本，会把中文正则读成乱码并直接报 ParserError。

## 1. 打开工程

```powershell
lceda-pro open --path E:\Code\youju_run\case1.eprj3 --headless true
```

返回：

```json
{"ok":true,"value":{"sessionId":"0af657b7-...","renderId":1,"headless":true}}
```

记下 `sessionId`。

**必须 `--headless true`。** 不加会开一个可见窗口，那个窗口会占住工程，后续写盘全部被拒（见第 5 节坑 1）。

## 2. 一条命令：画图 → ERC → 网表 → 出图

```powershell
lceda-pro invoke --session <sessionId> --ext-uuid builtin64cb04221b36f19b0d39f468a --code-file E:\Code\youju_run\build_case1.js --timeout 400000
```

约 8 秒。**通过长这样：**

```json
{"polls":1,"save":"true","drc":[],"ercPolls":0,"drcPassed":true,
 "netlistBytes":6079,"netlistSaved":true,"renderSize":24784,"svgSaved":true}
```

判据就三条：`drc` 是空数组、`netlistSaved:true`、`svgSaved:true`。

同时磁盘多出：

| 文件 | 大小 |
|---|---|
| `sch\Schematic1\P1.esch2` | 约 271 KB（原理图本体） |
| `netlist.txt` | 6,705 B（**事实源**） |
| `case1.svg` | 24,784 B（原理图图） |

`--ext-uuid` 后面这一长串是客户端内置扩展 `eext-common` 的 uuid（`lceda-pro functions --session <id>` 可查，字段 `isAllowExternalInteractions: true`）。

## 3. 证据绑定

```powershell
pwsh -NoProfile -File E:\Code\youju_run\bind.ps1
```

**通过长这样：**

```
T0 11% / T1 67% / T2 22%  (n=9)
pass 7 / fail 0 / total 9
```

生成两个文件：

- `binding.json` —— 每个参数绑到哪个功能引脚/网络、证据层级、校验结果；
- `report.md` —— 人看的一张表（参数 / 值 / 来源 / 页码 / 绑到 / 结果）。

## 4. 怎么证明这两次跑的是同一个东西

重跑一次，然后比对三个基准值（本机 2026-12-04 实测，已内置进 `run.ps1`）：

```powershell
# a) 网表：必须逐字节一致
(Get-FileHash E:\Code\youju_run\netlist.txt -Algorithm SHA256).Hash
#   稳定值 fb75cdb753799909025230e1536597036d5b63d84214e4fe22fda2cdc0cd6081

# b) report.md：必须逐字节一致
(Get-FileHash E:\Code\youju_run\report.md -Algorithm SHA256).Hash
#   稳定值 d6f21e0860ddd59a2e6844da64a35fa2324a8d1c9973d0ecb4d4a5c5a9b45b61

# c) SVG：原始字节每次不同，去 id 后必须一致
$s = Get-Content E:\Code\youju_run\case1.svg -Raw
$n = [regex]::Replace($s,'id="[0-9a-f]{16}(-e\d+)?"','id="X"')
(Get-FileHash -InputStream ([IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes($n))) -Algorithm SHA256).Hash
#   稳定值 4BFD0C3C766BF2BE0A1CE29BC214697DAEF9C735A4EFADDBDD5B17B1D4DBC876
```

为什么 SVG 要先去 id：`renderRegion` 给每个图元生成的 `id` 是随机 16 位十六进制（如 `a1e016e810c6d44e-e3`），几何 `points`、样式、坐标、文字全部稳定。连续两次渲染 361 个 token 中 112 个不同，全部落在 `id=` 上。

所以对外只掉两个数：**网表 sha256**（拓扑稳定）+ **归一化 SVG sha256**（观感稳定）。裸 SVG 字节数不能当证据。

## 5. 出问题怎么办（都是本机实测过的坑）

| 现象 | 原因 | 处理 |
|---|---|---|
| `ok:true` 但 `netErr/renderThrow: 错误：未启用扩展和独立脚本的外部交互权限！` | `invoke` 漏了 `--ext-uuid`，跑在“独立脚本权限”下，被禁止写盘 | 补上 `--ext-uuid builtin64cb04221b36f19b0d39f468a`。**注意 CLI 的 `ok:true` 只代表代码跑完了，不代表动作成功**——必须看 `netlistSaved/svgSaved` |
| 写盘被拒，即使带了 `--ext-uuid` | 之前 `open` 没加 `--headless true`，一个可见窗口占住了工程 | `lceda-pro session list` 找那条 `headless:false` 的，`lceda-pro session close --session <id> --destroy true`，再用 `--headless true` 重开 |
| `EXECUTION_ERROR: 获取所有器件失败` | 同一个工程上还有另一个活会话抢着文档 | 先 `lceda-pro session list` 把同路径的活会话全 `close --destroy true`（`run.ps1` 第 0 步已自动做） |
| `bind.ps1` 报 `Unexpected token '$('` / 中文变`鏈熸湜` | 用 Windows PowerShell 5.1 跑的 | 用 `pwsh -File` |
| `document tree not ready` | 工程刚复制，或上一份被占用 | 重开 `open --path`，等 5 秒再跑（脚本已内置 30 次轮询） |
| `doctype(0) not support check sch drc` | 图页没进标签页 | 脚本已内置 `openDocument`；若仍报，确认 `open` 的路径是 `.eprj3` 文件而不是文件夹 |
| `PARAM_REQUIRED ... region` | `renderRegion` 把 `region` 裸传了 | 照 `build_case1.js` 第 72 行抄：`region` 整体包进 options，且 `projectId/schematicName/pageName` 三个必填 |
| 网表里某颗电容引脚网络反了 | 无极性电容符号 pin1/pin2 与电阻相反（钽电容 pin1 在下） | 正常，但**必须报出来**——`bind.ps1` 已做成引脚级核对（`C2-2=3V3 / C2-1=GND`） |
| `getLibrariesPaths` 报“非全离线客户端环境无法调用本接口” | 综合库数据在 GUI 的 IndexedDB 里，CLI 侧读不到 | 外部库/自绘封装只能在 GUI 导入一次 |

## 6. 证据怎么记

不要写裸字节数。每次跑完记三件套：

```powershell
Get-FileHash E:\Code\youju_run\sch\Schematic1\P1.esch2 -Algorithm SHA256
```

`commit + sha256 + bytes` 一起进 `manifest.json`。
