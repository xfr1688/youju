# 有据（youju）

> **我们不信回执，只信网表与磁盘。**

![案例 1：6 器件 LDO 闭环（程序化生成，ERC 0）](docs/cases/case1-schematic.svg)

上图是 `sch_Document.renderRegion` 在 headless 会话里直出的 SVG（24,784 B），从 496 B 空模板画出，无人工介入。

**#嘉立创EDA AI生态热身赛**

## 一条命令跑通

```powershell
pwsh -NoProfile -File E:\Code\youju_run\run.ps1
```

它自己干：清残留会话 → 从 496 B 种子重建工程 → 画图/ERC/网表/SVG → 证据绑定 → 对三个基准值自检。全绿输出：

```
OK   工程已重置为种子（496 B）
OK   ERC 0 / 网表 6055 字符 / SVG 24784 B
OK   绑定 7/9 PASS  覆盖 T0 11% / T1 67% / T2 22%  (n=9)
OK   netlist.txt(normalized)  a97c218d72f4…167c06
OK   report.md                d6f21e0860dd…b45b61
OK   case1.svg(normalized)    4bfd0c3c766b…bc876
```

退出码 0 = 通过。拆开的三步 / 故障对照表见 [`docs/USAGE.md`](docs/USAGE.md)。

## 拒画：算不出来，就不画

这是「有据」与其他 AI 画图工具的根本区别。闸门先拿需求去撞规格书，每条结论都引到页码：

```powershell
# ① 24V 输入 -> AMS1117 的 15V 上限撞墙，退出码 3
pwsh -NoProfile -File tools\design.ps1 -Request '{"vin":"24V","vout":"3.3V","iout":"0.5A"}'

# ② 问 ESR -> 手册没有 ESR 区间，拒答，退出码 4
pwsh -NoProfile -File tools\design.ps1 -Request '{"vin":"5V","vout":"3.3V","iout":"0.5A"}' -Question 'ESR 稳定窗口'

# ③ 5V/0.5A -> 放行，一路画到 ERC 0，退出码 0
pwsh -NoProfile -File tools\design.ps1 -Request '{"vin":"5V","vout":"3.3V","iout":"0.5A"}'
```

拒画时的输出（截）：

```text
[BLOCK] VIN_MAX   要求 vin <= 15V，实际 24V
        证据 Vin max = 15V  (page 2, library+page-located)
summary   pass=3 block=1 skip=0 refuse=0
结论  拒画：设计需求与本器件规格冲突，不生成原理图。

命令: gate 退出码 3 -> 不进入画图阶段
原理图未改动: True  (6aa948de886f…2a5aaac3)
```

拒答时的输出（截）：

```text
[REFUSE] QUESTION  「ESR 稳定窗口」不报数字
        理由 manual specifies dielectric+value only; no ESR numeric range; library has no ESR field
结论  拒答：该参数无出处，不报数字、不据此画图。
```

**硬指标**：退出码非 0（3 / 4）；同一个请求连跑两次，输出逐字节一致（已验）；闸不过时 `P1.esch2` 的 sha256 与 mtime 不变（已验）。

## 重跑一次，哪些数应该对上

| 产物 | 稳定到哪一层 | 归一化后基准 |
|---|---|---|
| `netlist.txt` | 剥离编辑器内部的 `Unique ID` 后一致 | `a97c218d72f42ec3d9d08f8e429068923a3dd35ecbf0d45ca8071e1d09167c06` |
| `report.md` | 全文逐字节 | `d6f21e0860ddd59a2e6844da64a35fa2324a8d1c9973d0ecb4d4a5c5a9b45b61` |
| `case1.svg` | 去图元 `id=` 后一致 | `4bfd0c3c766bf2be0a1ce29bc214697daef9c735a4efaddbdd5b17b1d4dbc876` |

**不剥离会怎样**：`netlist.txt` 在 6,705 / 6,681 B 之间交替，`case1.svg` 每次哈希都不同。两者都已定位到具体字段，不是玄学：`Unique ID` 是编辑器异步分配的实例编号（`gge1..gge6` 或空），SVG 的 `id` 是随机十六进制。详见 [`docs/finding-netlist-determinism.md`](docs/finding-netlist-determinism.md)。

所有证据数字以 **commit + sha256 + bytes** 三件套为准，不写裸字节数。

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
| **案例 1：6 器件真走线 + ERC 0** | 四网成员与设计一致，网表归一化后 sha 恒定 |
| **证据绑定表可验** | `binding.json` + `report.md` + 覆盖率，7 条参数全部在网表上找到对应引脚 |
| **拒画 / 拒答可验** | 退出码 3 / 4，两次输出逐字节一致，原理图 sha 与 mtime 不变 |
| **链路可复现** | 从 496 B 种子重建，网表 / report / SVG 三项归一化基准恒定 |

### 未验证 / 已知缺口

- **ESR 稳定窗口未验证**（手册只限定钽 22µF，无 ESR 数值区间，库无 ESR 字段）；
- 输入侧用 `VIN` 符号替代 USB-C 座；
- 应力核查（IR-Drop / 载流温升 / 降额）未实现；
- 拒画目前只挂了 4 条规则（`Vin max` / `Output Current` / `Min Load` / `Dropout`），扩到多器件需补 spec；
- **综合库在 headless 会话内不可编程**（详见 `docs/api-facts.md` §5）：外部库 `.elibz2` 只能解析、不能装载；
- PNG 位图首屏图仍需网页上传（SVG 为纯文本，已入仓）。

## 五个复现坑

1. `open --path` 必须指向 `.eprj3` 文件，给目录报 `INVALID_ARGS`。
2. `open` 必须带 `--headless true`；不带会开一个可见窗口并占住工程，后续写盘全被拒。
3. **不要用 `createProject`**：落盘但会话不认。用 `open --path`。
4. `invoke` 必须带 `--ext-uuid builtin64cb04221b36f19b0d39f468a`；漏了就退化成“独立脚本权限”，写盘报 `错误：未启用扩展和独立脚本的外部交互权限！`，而 **CLI 依旧回 `ok:true`**（它只说代码跑完了）。
5. 同一工程上有两个活会话时，第二个报 `EXECUTION_ERROR: 获取所有器件失败`；`run.ps1` 第 0 步已自动清。

### 副本治理

同一个 fixture 被多次 open/写入会出现“三份文件、三个字节数”。规矩：

- 仓库内 `cases/case1/` 只留 496 B 的 `.eprj3` 模板；工作目录用 `seed/case1.eprj3` 作为只读种子，每跑一次从它重建；
- 画图只在**一个**工作目录（`E:\Code\youju_run`）进行；
- 证据一律 `commit + sha256 + bytes`，不写裸字节数。

## 路线图

| 阶段 | 交付 |
|---|---|
| W1 | 图页活动化 + ERC 语义测清 ✅ |
| W2 | 案例 1 ERC 0 ✅；`spec.json` ✅；图像直出 ✅；证据绑定 ✅；复现基准 ✅ |
| W3 | 拒画演示 ✅（退出码 3/4 + 输出一致 + 不动图）；引脚级等价性报告 ⏳ |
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
