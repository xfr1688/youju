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
| 器件的**绝对引脚坐标**可直接从 `getAllPinsByPrimitiveId(id)` 取 `x/y` | 案例 1 v3 全部走线按实测坐标计算，不用猜符号几何 |

## 4. 图像直出：`renderRegion` 正确传参（此前 4 次失败的真因）

**结论：接口可用，之前是我传错了。** `region` 不能裸传 `{minX..}`，必须整体包进 options，且 `projectId` / `schematicName` / `pageName` 三个字段都是必填。

```js
const r = await eda.sch_Document.renderRegion({
  projectId:      '<project.uuid>',      // getCurrentProjectInfo().uuid
  schematicName:  'Schematic1',
  pageName:       'P1',
  region:         { minX: 255, minY: 520, maxX: 880, maxY: 770 },  // 10 mil 单位，原点左下
  width:          1800,
  format:         'svg'                  // 'png' | 'svg'
});
if (r.ok) await eda.sys_FileSystem.saveFileToFileSystem('D:\\out.svg', r.value);
```

| 事实 | 证据 |
|---|---|
| 返回 `{ok:true, value: File}`；**File 不能穿过 JSON 边界**，必须同一次 invoke 内落盘 | 案例 1 v3：png 53,025 B、svg 24,782 B |
| 只要 `projectId/schematicName/pageName` 任一缺失或写错，就不是图像问题而是 `PARAM_REQUIRED` / `PROJECT_NOT_FOUND` | 4 次历史失败均为 `PARAM_REQUIRED: 缺少必填参数 region`，因为 options 外壳没给 |
| 仍不可用的旧通道 | `getPngFile(...)` / `getExportDocumentFile(...)` / `getCurrentRenderedAreaImage()` 恒返回 `{}`，不要再试 |

## 5. 综合库：headless 不可编程（封死的一条路）

| 事实 | 证据 |
|---|---|
| `getAllLibrariesList()` 恒返回 `[]` | 工程会话内实跑 |
| `getPersonalLibraryUuid()` 抛错（错误体为 `[object Object]`，无 `message` 可读） | 同上 |
| `getLibrariesPaths()` 抛「错误：非全离线客户端环境无法调用本接口！」 | 同上；库数据在 Electron `IndexedDB`（`%LOCALAPPDATA%\\LCEDA-Pro\\cache.x64.3`） |
| `getProjectLibraryUuid()` 返回字面量 `'project'`，`lib_Footprint.create('project', ...)` 只返回一个空壳 id、`getDocumentSource` 长度 0、`getGeometry` 为空、`updateDocumentSource` 抛不透明错 | 工程库只能用 UI 建，脚本侧写不进内容 |
| `lib_LibrariesList.registerExtendLibrary` 明确「仅扩展有效，独立脚本环境内调用将始终 throw」 | 官方文档 remarks |

**推论：外部库（`.elibz2`）与自绘封装，headless 侧只能解析、不能装载。** 封装进入工程仍需 GUI 导入一次，或改用「把封装图元直接落到 PCB 画布」的方式重建（`pcb_PrimitivePad` 等，未验证）。

### 外部库文件格式（已解析，可用于反查）

- `.elibz2` = zip，内含 `<name>.elibu`（文档记录流）+ `footprint2.json`（索引）
- `.elibu` 是 `{"type":"DOCHEAD","ticket":N}||{payload}|` 的行式记录流；footprint 文档里 `PAD` / `FILL` / `POLY` / `PRIMITIVE` / `RULE` 各自带坐标
- 实测样本：`EMMC153烧录座`，159 条 `PAD` 记录、182,095 字符、`docType 4`（footprint），`devices` / `symbols` 均为空——**只有封装，没有符号和器件**
- 结论：这类库不能直接用于原理图放置（原理图要 symbol+device），只能用于 PCB 侧；原理图阶段应按引脚名做逻辑符号（VCC/VCCQ/VSS/DAT0-7/CLK/CMD/RST）
