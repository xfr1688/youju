# 怎么用 / 怎么测

只三条命令，不需要懂原理图，也不需要改脚本。

## 0. 前置

- 立创EDA 专业版已安装：`D:\lceda-pro\lceda-pro.exe`
- 工作目录：`E:\Code\youju_run`

## 1. 打开工程

```powershell
D:\lceda-pro\lceda-pro.exe open --path E:\Code\youju_run\case1.eprj3 --headless true
```

返回一行 JSON，记下 `sessionId`（形如 `6e6bb0da-...`）。

## 2. 画图 → ERC → 网表 → 出图

```powershell
D:\lceda-pro\lceda-pro.exe invoke --session <sessionId> --ext-uuid eda --code-file E:\Code\youju_run\build_case1.js --timeout 400000
```

约 12 秒，返回一行 JSON。**通过长这样：**

```json
{"drc":[],"drcPassed":true,"netlistBytes":6079,"netlistSaved":true,"renderSize":24784,"svgSaved":true}
```

同时磁盘会多出：

| 文件 | 大小 |
|---|---|
| `sch\Schematic1\P1.esch2` | 271,013 B（原理图本体） |
| `netlist.txt` | 6,705 B（网表，事实源） |
| `case1.svg` | 24,784 B（原理图图） |

## 3. 证据绑定

```powershell
pwsh -NoProfile -File E:\Code\youju_run\bind.ps1
```

**通过长这样：**

```
T0 11% / T1 67% / T2 22%  (n=9)
pass 7 / fail 0 / total 9
```

并生成两个文件：

- `binding.json` —— 每个参数绑到哪个功能引脚/网络、证据层级、校验结果；
- `report.md` —— 人看的一张表（参数 / 值 / 来源 / 页码 / 绑到 / 结果）。

## 出问题怎么办

| 现象 | 原因 | 处理 |
|---|---|---|
| `document tree not ready` | 工程刚复制、或上一份被占用 | 重新 `open --path`，等 5 秒再跑 |
| `doctype(0) not support check sch drc` | 图页没进标签页 | 脚本已内置 `openDocument`；若仍报，确认 `open` 的路径是 `.eprj3` 文件 |
| `PARAM_REQUIRED ... region` | `renderRegion` 漏写 `projectId/schematicName/pageName` | 照 `build_case1.js` 里那段直接抄 |
| 网表里某颗电容引脚网络反了 | 无极性电容符号 pin1/pin2 与电阻相反 | 正常，但**必须报出来**（引脚级检查，见 W3） |
| `getLibrariesPaths` 报“非全离线客户端” | 库系统不在 CLI 侧 | 外部库/自绘封装需 GUI 导入一次 |

## 证据怎么记

不要写裸字节数。每次跑完执行：

```powershell
Get-FileHash E:\Code\youju_run\sch\Schematic1\P1.esch2 -Algorithm SHA256
```

把 `commit + sha256 + bytes` 三件套一起记（参考 `youju_run/manifest.json`）。
