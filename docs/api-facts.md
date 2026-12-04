# API 事实表（实测，可复跑）

> 题记：**我们不信回执，只信网表与磁盘。**
> 下表每一行都是本机（JLCEDA Pro 4.1.93 · headless）亲跑出来的，不是文档抄录。

## 1. `sch_Drc.check` 八组合矩阵

签名：`check(strict: boolean, userInterface: boolean, includeVerboseError: boolean)`（三个位置参数，不接 projectId）。

| 调用 | 干净页返回 | 脏页（1 颗悬空 R9）返回 |
|---|---|---|
| `check(true,true,true)` | `array`, len=0 | `array`, len=1 `CHECKFLOATPIN` |
| `check(true,true,false)` | `true` | `false` |
| `check(true,false,true)` | `array`, len=0 | `array`, len=1 `CHECKFLOATPIN` |
| `check(true,false,false)` | `true` | `false` |
| `check(false,true,true)` | `array`, len=0 | `array`, len=1 `CHECKFLOATPIN` |
| `check(false,true,false)` | `true` | **`true`** |
| `check(false,false,true)` | `array`, len=0 | `array`, len=1 `CHECKFLOATPIN` |
| `check(false,false,false)` | `true` | **`true`** |

结论（照这个写，不然一定错）：

1. **第 3 个参数决定返回类型**：`true` → 违规数组；`false` → 布尔。
2. **第 1 个参数 `strict` 决定“警告算不算失败”**：`strict=true` 时 `CHECKFLOATPIN`（warn）判失败；`strict=false` 时同一颗悬空件**仍返回 `true`**。
   → 所以 `false` 不一定是“没问题”，可能是“不严格”。归一时必须用 `check(true,false,false)` 取结论，用 `check(true,false,true)` 取明细。
3. **第 2 个参数 `userInterface` 在本机未观察到对返回值的影响**（8 组合结果一致）。这一条标“未观察差异”，不当作结论。
4. **未 `openDocument(pageUuid)` 时，8 种组合全部报同一个错**：`SCH_DrcUtil: doctype(0) not support check sch drc`。
   → ERC 的失败模式不是参数错误，而是“该图页不在标签页里”。

## 2. 文档/工程

| 事实 | 证据 |
|---|---|
| `open --path` 必须指向 `.eprj3` 文件，给目录报 `INVALID_ARGS: unsupported file type` | 实跑 |
| 干净的 `.eprj3`（496 B、空 `source`）一 open 即自动生成 `sch/` `pcb/` `panel/` 文档树 | `cases/case1/case1.eprj3` 实测：开图后 `Schematic1` / `P1` 出现，4–5 次轮询（约 4 s） |
| `createProject` 不可用 | 返回合法 pid、磁盘建目录，但 `getProjectsPaths()` 为 `[]`、`getAllProjectsUuid()` 恒 `[]`、`openProject(pid)` 为 `false` |
| `dmt_EditorControl.openDocument(pageUuid)` 是位置参数，返回 `tabId` | 传对象静默返回 `undefined` |
| `getDocumentReadyState()` 在本机恒为 `notLoaded`，不可作为就绪判据 | 工程图页已生成时仍报 `notLoaded`；应轮询 `getCurrentProjectInfo().data[0].schematic.page` |

## 3. 图元：回执会骗人

| 事实 | 证据 |
|---|---|
| `sch_PrimitiveWire.create` 返回的 `primitiveId` 会因同网合并而重复 | 第一次 7 次建线只拿到 3 个不同 id；案例 1 v2 的 13 次建线仍出现重复 |
| 连线是否成功，只能看网表 | `getNetlistFile(name,'Protel2')` |
| 同一符号内同名引脚不自动互联 | AMS1117 的 `VOUT=pin2/pin4` 各自独立，未接时网表漏脚 + `CHECKFLOATPIN` |
| 钽电容符号引脚编号与电阻相反 | `CA45A-A-16V-22UF-M`：pin1 在下、pin2 在上，间距 30（电阻为 40） |

## 4. 图像导出：四次尝试均失败（如实记录）

| 尝试 | 返回 |
|---|---|
| `sch_ManufactureData.getPngFile('name')` | `{}`（空对象） |
| `sch_ManufactureData.getPngFile('name', 1)` | `{}` |
| `sch_ManufactureData.getExportDocumentFile('name')` | `{}` |
| `dmt_EditorControl.getCurrentRenderedAreaImage()` | `{}` |
| `sch_Document.renderRegion([0,0,1170,825])`、`renderRegion(0,0,1170,825)`、`renderRegion({minX:0,minY:0,maxX:1170,maxY:825})`、`renderRegion([[0,0],[1170,825]])` | 均返回 `{ok:false, error:{code:'PARAM_REQUIRED', message:'缺少必填参数 region（minX/minY/maxX/maxY）'}}` |

→ **图像导出通道未打通（4 种参数形状全试过）**，当前可视化证据为零。需要打开可见窗口手工导出，或等官方文档补充 `region` 的真实传参形式。
