# 有据（youju）

> **我们不信回执，只信网表与磁盘。**

![案例 1：6 器件 LDO 闭环（程序化生成，ERC 0）](docs/cases/case1-schematic.svg)

上图是 `sch_Document.renderRegion` 在 headless 会话里直出的 SVG（24,784 B），从 496 B 空模板画出，无人工介入。

**#嘉立创EDA AI生态热身赛** · 参赛定位：AI 前端设计总工

---

## 三个可运行案例（已全部跑通）

| # | 案例 | 规模 | ERC | 网表基准 |
|---|---|---|---|---|
| 1 | AMS1117 LDO 电源闭环 | 6 器件 / 4 网络 | 0 | `a97c218d…167c06` |
| 2 | eMMC153 编程器（电源链 + 153 球座子） | 21 器件 + 座子 159 脚 / **12 网络 81 脚** | 0 | `515c2e93…8ed33b` |
| 3 | USB / 电池双输入电源路径管理 + 3.3V | 16 器件 / **10 网络 44 脚** | 0 | `98dc4067…e610b` |

复现命令：

```powershell
# 案例 1：6 器件 + 拒画/拒答闸门 + 证据绑定
pwsh -NoProfile -File E:\Code\youju_run\run.ps1

# 案例 2：电源链 → 座子 21 脚接线 → 138 个未用脚打 NC（三段式，自动逐脚比对）
cd E:\Code\case2_work; pwsh -NoProfile -File .\run_case2.ps1
#   加 -Visible 可让 EDA 窗口在前台打开，看图纸被一行行画出来
#   加 -PowerOnly 只跑纯电源链（58 脚 11 网络，sha 6ffd47ed…551e66）

# 案例 3：双输入电源路径管理
cd E:\Code\case3_work; pwsh -NoProfile -File .\run_case3.ps1
```

三个脚本退出码 0 = 全绿，否则报具体哪一条网络、哪个脚不符。

### 案例 2 的实际效果

| 项 | 值 |
|---|---|
| 网络 / 引脚 | GND 29、SW 3、5V 6、VFB 3、VBST 2、3V3 14、1V8 5、VCCQ 8、VCCQ_SEL 3、ST 3、FB 3、VDDI 2 = **81 脚** |
| 未用引脚 | 137 个置 `noConnected = true`（图上打 ×），悬空告警从 138 组降到 **0** |
| 运行时长 | 电源链 33.9 s + 座子 16.1 s + 打叉 3.2 s |
| 输出 | `case2_seat_nc.png` 421,857 B（座子区）、`case3_powerpath.png` 119,081 B（案例 3） |

### 案例 2 的“从零”复现（另一条证据链）

把已验证工程拷一份、页面清空（删掉 104 个器件 + 81 条走线），再跑 `build_case2.js`：

```
清页 5.4 s → 摆 21 器件 14.0 s → 走线 4.4 s → 旗标 8.3 s → ERC 0.2 s → 网表 1.8 s → 渲染 0.2 s
总计 35,022 ms；11 网络 58 脚；drc = []；png 165,085 B（与已验证基线同字节数）
```

---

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
```

拒答时的输出（截）：

```text
[REFUSE] QUESTION  「ESR 稳定窗口」不报数字
        理由 manual specifies dielectric+value only; no ESR numeric range; library has no ESR field
```

**硬指标**：退出码非 0（3 / 4）；同一请求连跑两次输出逐字节一致（已验）；闸不过时 `P1.esch2` 的 sha256 与 mtime 不变（已验）。

---

## 做了什么 / 不做什么

把「想做一块板」到「原理图可交付」这一段，做成一条**有据可查**的流水线：

```
需求 → 五本账 → 选型 A/B → 规格书核对（带页码） → 人工签核
     → 原理图规划与绘制 → ERC → 电气应力核查 → Layout 约束单（交人布线）
```

- **做**：拆需求、算账、选料、读手册核对、画图、走线、ERC、逐脚网表比对、图像直出；
- **不做**：一句话出整板（含 PCB）、PCB 自动布线、没有出处的数字。Layout 只给约束，实际布线交给人。

### 三层能力边界（说清楚，不夸大）

1. **系统库器件：全自动**。`lib_Device.searchByProperties({ value: '33.2kΩ' })` / `{ supplierId: 'C25804' }` 能拿到 uuid，摆件、接线、ERC、网表、渲染全链路脚本化；
2. **个人库器件：需手拖一次**。`lib_Device.get()` 返回 `undefined`、`getByLcscIds()` 空、headless 下 `search()` 必抛 `Cannot read properties of undefined (reading 'type')`，所以 159 脚 eMMC153 座子只能由人在 GUI 里放一次，放完剩下的全自动（案例 2 就是这样）；
3. **“一句话”这一层**：是人（或 Agent）把话落成 `spec/*.json` 再执行脚本，**不是内置规则引擎自动推选型**。选型依旧要人点头。

---

## 踩过的坑，写成规则

### 原理图短距离连接用网络标签，不要手拉长线

案例 3 前两版都报 `GLOBALNETSHORTED`：

- 干线方案：每个网络一条水平干线，成员的竖线向下坠落时，穿过其他网络的横线，在 T 型端点处被当成连接；
- 旗标方案：器件间距 60、引脚外伸 30 时，相邻器件的线端点直接相碰。

最终方案：**器件间距 ≥ 200，每脚只引 20 单位短线，端点放 `createNetLabel(x, y, name)`**。同名标签自动成网，物理上完全不交叉。坐标取 5 的倍数，否则报 `NETOBJECTONGRID`。

```javascript
await eda.sch_PrimitiveWire.create([pin.x, pin.y, ox, pin.y]);
await eda.sch_PrimitiveAttribute.createNetLabel(ox, pin.y, 'USB5V');
```

### 给未用引脚打不连接标记（×）

文档里查不到 `SCH_PrimitiveComponentPin`（候选只有 `ISCH_PrimitiveComponentPin` / `SCH_PrimitiveComponent` / `SCH_Primitive`），`noConnectPins` 只作为绘图规范文字出现。真实入口是符号编辑器那一套：

```javascript
await eda.sch_PrimitivePin.modify(pinPrimitiveId, { noConnected: true });
```

引脚对象来自 `sch_PrimitiveComponent.getAllPinsByPrimitiveId(compId)`，每个带 `primitiveId` 与 `noConnected`。文档标“仅符号编辑器可用”，但在原理图页对器件引脚同样生效（实测 137 个脚全成功）。

### 位号要显式指定

`create` 之后 EDA 会按前缀自动编号（排针变 H1、电感变 U3），跨器件顺序一错位，网表就全乱。摆完立即 `modify(cid, { designator: 'R3' })`。

### 五个环境坑

1. `open --path` 必须指向 `.eprj3` 文件，给目录报 `INVALID_ARGS`。
2. headless 跑务必带 `--headless true`；要给人看就带 `false`，但跑完别急着 close，否则窗口消失。
3. **不要用 `createProject`**：落盘但会话不认，用 `open --path`。
4. `invoke` 必须带 `--ext-uuid builtin64cb04221b36f19b0d39f468a`；漏了写盘会报“未启用扩展和独立脚本的外部交互权限”，而 CLI 依旧回 `ok:true`。
5. 同一工程上有两个活会话时第二个报 `EXECUTION_ERROR: 获取所有器件失败`；脚本第 0 步只清 `origin=cli` 的残留，**不碰人在 GUI 里开的窗口**。

---

## 重跑一次，哪些数应该对上

| 案例 | 产物 | 稳定到哪一层 | 基准 |
|---|---|---|---|
| 1 | `netlist.txt` | 剥离编辑器内部 `Unique ID` 后一致 | `a97c218d72f42ec3d9d08f8e429068923a3dd35ecbf0d45ca8071e1d09167c06` |
| 1 | `report.md` | 全文逐字节 | `d6f21e0860ddd59a2e6844da64a35fa2324a8d1c9973d0ecb4d4a5c5a9b45b61` |
| 1 | `case1.svg` | 去图元 `id=` 后一致 | `4bfd0c3c766bf2be0a1ce29bc214697daef9c735a4efaddbdd5b17b1d4dbc876` |
| 2 | `case2_seat_netlist.txt` | 全文逐字节 | `515c2e93a98115858b8389677cbd2b0378550e1d2fede033152edfb1598ed33b` |
| 2 | 纯电源链 | 全文逐字节 | `6ffd47eda2ef652b666fbabc17c7e5c0b1da83bca91c0c27fe81dc8815551e66` |
| 3 | `case3_netlist.txt` | 全文逐字节 | `98dc4067204e0bd393835a76742d1044a23fac4c449ed43c750ba5c9b46e610b` |

**不剥离会怎样**：`netlist.txt` 在 6,705 / 6,681 B 之间交替，`case1.svg` 每次哈希都不同。两者都已定位到具体字段：`Unique ID` 是编辑器异步分配的实例编号（`gge1..gge6` 或空），SVG 的 `id` 是随机十六进制。详见 [`docs/finding-netlist-determinism.md`](docs/finding-netlist-determinism.md)。

所有证据数字以 **commit + sha256 + bytes** 三件套为准，不写裸字节数。

---

## 验证边界

任何“接口不可用”的结论，必须同时具备三要素：

1. 报错码原文；
2. 已试过的参数组合清单；
3. 官方文档 / remarks 出处。

缺任一条，只能写“暂未调通”。`renderRegion` 曾被误判为“死通道”，已纠正（见 `docs/api-facts.md` §4）。

### 已知缺口

- ESR 稳定窗口未验证（AMS1117 手册只限定钽 22µF，无 ESR 数值区间，库无 ESR 字段）；
- 输入侧用 `VIN` 符号替代 USB-C 座；
- 应力核查（IR-Drop / 载流温升 / 降额）未实现；
- 案例 2 的 12 个 eMMC 信号脚（DAT0~7 / CLK / CMD / DS / RST_N）尚未引到排针，当前一律打 NC；
- 个人库器件仍无法程序化加载（外部 `.elibz2` 只能解析、不能装载）；
- PNG 位图入仓仍需手动上传（SVG 为纯文本，已入仓）。

---

## 路线图

| 阶段 | 交付 |
|---|---|
| W1–W2 | 图页活动化 / ERC 语义 / 案例 1 ERC 0 / 图像直出 / 证据绑定 / 复现基准 ✅ |
| W3 | 拒画演示（退出码 3/4 + 输出一致 + 不动图）✅ |
| W5–W6 | 案例 2：eMMC153 编程器电源链 + 座子接入 + NC 标记 ✅ |
| W7 | 案例 3：双输入电源路径管理 ✅ |
| W8 | PCB：布局约束单 + 自动布线导入（`PCB_Document.importAutoRouteSesFile`）⏳ |
| W9 | 提交材料：三案例截图链 + 发布会 demo 脚本 ⏳ |

---

## 目录

```
scripts/   build_case2.js  build_seat.js  build_nc.js  build_case3.js
spec/      spec_ams1117.json  spec_case2.json
tools/     run_case2.ps1  run_case3.ps1  design.ps1（拒画闸门）
docs/      cases/（三个案例的实测记录）  api-facts.md  finding-netlist-determinism.md
cases/     case1/（496 B 种子工程）
```

---

## 版权

代码 **MIT**（见 `LICENSE`）；文档保留署名权（`NOTICE.md`）；规格书 PDF 不入仓库，只留 `sha256` 与页数。
