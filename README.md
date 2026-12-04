# 有据（youju）

> **我们不信回执，只信网表与磁盘。**

![案例 1：6 器件 LDO 闭环（程序化生成，ERC 0）](docs/cases/case1-schematic.svg)

上图是 `sch_Document.renderRegion` 在 headless 会话里直出的 SVG（24,784 B），从 496 B 空模板画出，无人工介入。

**#嘉立创EDA AI生态热身赛**

## 三步跑通（怎么用、怎么测）

```powershell
# 1. 开工程（唯一权威副本）
D:\lceda-pro\lceda-pro.exe open --path E:\Code\youju_run\case1.eprj3 --headless true

# 2. 画图 + ERC + 取网表 + 出图（把上一步的 sessionId 填进去）
D:\lceda-pro\lceda-pro.exe invoke --session <sessionId> --ext-uuid eda --code-file E:\Code\youju_run\build_case1.js --timeout 400000

# 3. 证据绑定（纯本地，不需要 EDA）
pwsh -NoProfile -File E:\Code\youju_run\bind.ps1
```

**看什么算通过：**

| 步骤 | 通过条件 |
|---|---|
| 2 | 返回 `drc: []`、`drcPassed: true`、`netlistBytes: 6079`、`renderSize: 24784` |
| 2 | 磁盘长出 `sch/Schematic1/P1.esch2`（271,013 B）、`netlist.txt`（6,705 B）、`case1.svg`（24,784 B） |
| 3 | 输出 `T0 11% / T1 67% / T2 22% (n=9)`，`pass 7 / fail 0` |
| 3 | 生成 `binding.json`（4,135 B）与 `report.md`（1,043 B） |

所有证据数字以 **commit + sha256 + bytes** 三件套为准（见 `youju_run/manifest.json`），不再写裸字节数。

详见 [`docs/USAGE.md`](docs/USAGE.md)。

## 这是什么

把「想做一块板」到「画出原理图」这一段，做成一条**有据可查**的流水线：

```
需求 → 五本账 → 选型 A/B → 规格书核对（带页码） → 人工签核
     → 原理图规划与绘制 → ERC → 电气应力核查 → Layout 约束单（交人布线）
```

AI 负责拆需求、算账、选料、读手册核对、画图与纠错；**Layout 只输出约束，实际布线交给人。**

## 不做什么

- 不做「一句话出整板」；
- 不做 PCB 自动布线，只给约束；
- 不输出没有出处的数字——算不出来的，标「未验证」，对应电路段**拒绝生成**。

### 证伪门槛（写进原则，避免再犯）

任何「接口不可用」的结论，必须同时具备三要素：

1. 报错码原文；
2. 已试过的参数组合清单；
3. 官方文档 / remarks 出处。

缺任一条，只能写「暂未调通」。**本次 `renderRegion` 曾被误判为「死通道」，已纠正（见 `docs/api-facts.md` §4）。**

## 当前状态

### 已验证（有实测证据）

| 能力 | 证据 |
|---|---|
| 器件参数来自库字段 | `otherProperty` 直出 `Value` / `Voltage Rating` / `Tolerance` / `Power(Watts)` / `PSRR` / `Voltage Dropout` |
| 手册可程序化获取 | 器件页 → `atta.szlcsc.com/**/*.pdf` → 真 PDF 95,151 B / 8 页，`sha256 189a2651...` |
| 参数可指到页码 | AMS1117：`Output Current` p1、`Min Load 10mA` p3、`22µF solid tantalum` p4；见 `spec/spec_ams1117.json` |
| 程序化画图 + 真走线 | 引脚绝对坐标来自 `getAllPinsByPrimitiveId`，不用猜符号几何 |
| ERC 语义已测清 | 八组合矩阵，含 `strict=false` 把悬空脚当成 `true` 的坑 |
| **原理图可直出图像** | `renderRegion({projectId,schematicName,pageName,region,width,format})` → png 53,025 B / svg 24,784 B |
| **案例 1：6 器件真走线 + ERC 0** | 四网成员与设计一致，网表 6,705 B（文件） |
| **证据绑定表可验** | `binding.json` + `report.md` + 覆盖率，7 条参数全部在网表上找到对应引脚 |

### 未验证 / 已知缺口

- **ESR 稳定窗口未验证**（手册只限定钽 22µF，无 ESR 数值区间，库无 ESR 字段）；
- 输入侧用 `VIN` 符号替代 USB-C 座；
- 应力核查（IR-Drop / 载流温升 / 降额）未实现；
- 拒画机制未做成“一行命令、两次输出逐字节一致”的演示；
- **综合库在 headless 会话内不可编程**（详见 `docs/api-facts.md` §5）：外部库 `.elibz2` 只能解析、不能装载；
- 首屏图与 PNG 需网页上传（矢量/二进制不支持 MCP 提交）。

## 四个复现坑

1. `open --path` 必须指向 `.eprj3` 文件，给目录报 `INVALID_ARGS`。
2. 裸 `open --headless true` 会话里源数据接口不可用（60 s 超时）。
3. **不要用 `createProject`**：落盘但会话不认。用 `open --path`。
4. `open --path` 后文档树有延迟，要轮询 `schematic.page` 非空；ERC 前必须 `save()` 且必须先 `openDocument`。

### 副本治理

同一个 fixture 被多次 open/写入会出现“三份文件、三个字节数”。规矩：

- 仓库内 `cases/case1/` 只留 496 B 的 `.eprj3` 模板；
- 画图只在**一个**工作目录（`E:\Code\youju_run`）进行，用完弃；
- 证据一律 `commit + sha256 + bytes`，不写裸字节数。

## 路线图

| 阶段 | 交付 |
|---|---|
| W1 | 图页活动化 + ERC 语义测清 ✅ |
| W2 | 案例 1 ERC 0 ✅；`spec.json` ✅；图像直出 ✅；证据绑定 ✅ |
| W3 | 拒画演示（一行命令、输出一致）+ 引脚级等价性检查 |
| W4 | 五本账与选型 A/B 落盘 |
| W5–W6 | 案例 2：真实板反演（eMMC153 编程器电源链） |
| W7–W8 | 应力核查 + Layout 约束单 |

## 三个测试案例

1. **6 器件电源最小闭环** ✅ ERC 0，真走线；
2. **真实板反演**：eMMC153 编程器（TPS562201 → 3.3V、TPS73701 → 1.8V、TPS2116 → VCCQ）；
3. **blind（555 呼吸灯）**。

> 三拓扑降级为 `tests/regression/` 回归集，不作为案例。

## 版权

代码 **MIT**（见 `LICENSE`）；文档保留署名权（`NOTICE.md`）；规格书 PDF 不入仓库，只留 `sha256` 与页数。
