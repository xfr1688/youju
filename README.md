# 有据（youju）

> **我们不信回执，只信网表与磁盘。**

![案例 1：6 器件 LDO 闭环（程序化生成，ERC 0）](docs/cases/case1-schematic.svg)

上图是 `sch_Document.renderRegion` 在 headless 会话里直出的 SVG，从 496 B 空模板画出，无人工介入。

**#嘉立创EDA AI生态热身赛** · 参赛定位：AI 前端设计总工

> **流水线定义**：从一句许愿到可布线的 11 个阶段（含三道人工门禁）→ [`docs/WORKFLOW.md`](docs/WORKFLOW.md)

---

## 三个可运行案例（已全部跑通）

| # | 案例 | 规模 | ERC | 网表基准 |
|---|---|---|---|---|
| 1 | AMS1117 LDO 电源闭环 | 6 器件 / 4 网络 | 0 | `a97c218d…167c06` |
| 2 | eMMC153 编程器（电源链 + 153 球座子） | 21 器件 + 座子 159 脚 / **12 网络 81 脚** | 0 | `515c2e93…8ed33b` |
| 3 | USB / 电池双输入电源路径管理 + 3.3V | 17 器件 / **10 网络 54 脚** | 0 | `013a1159…0eb4` |

### 一键播放

```powershell
pwsh -NoProfile -File tools\demo.ps1          # 依次跑三个案例并汇总
pwsh -NoProfile -File tools\demo.ps1 -Visible # 同时把 EDA 窗口摆到前台，能看图纸被画出来
```

输出：每案例的 ERC / 耗时 / 网表哈希，全部 PASS 时退出码 0。目前实测案例 1≈26 s、案例 2≈62 s、案例 3≈27 s。

### 单独跑

```powershell
pwsh -NoProfile -File E:\Code\youju_run\run.ps1            # 案例 1
cd E:\Code\case2_work; pwsh -NoProfile -File .\run_case2.ps1  # 案例 2，-Visible / -PowerOnly 可选
cd E:\Code\case3_work; pwsh -NoProfile -File .\run_case3.ps1  # 案例 3
```

### 案例 3 是怎么被“人工核查”改出来的（S10 实例）

初版用 TPS562201 做降压，经手册逐条核对后查出两处硬错，已修正：

| 问题 | 手册怎么说 | 原接法 | 现在的做法 |
|---|---|---|---|
| 自举电容接错 | TPS562201 p3：0.1µF 接在 **VBST 与 SW 之间** | 接成 VBST→GND，高边 MOS 无驱动 | 换芯片后不再需要自举电容 |
| 输入电压不够 | TPS562201 p4：V_IN 最低 **4.5 V** | 单节锂电 3.0–4.2 V 直连，电池供电不起机 | U2 换 **TPS63020**（1.8–5.5 V buck-boost，C15483） |
| 切换阈值偏低 | TPS2116 p6：VREF 0.92/1/1.08 V | PR1 10k/10k → 2.0 V 才切，后级先崩 | **33.2k/10k → 4.3 V 切** |

TPS63020 外围按手册 p14–16 取值：L1 1.5 µH（5 A）、输出 22+22+10 µF、VINA 旁路 100 nF、FB 分压 **56.2k/10k**（0.5 × 6.62 = 3.31 V，手册允许 R2 ≤ 200 kΩ；1 MΩ 贴片在系统库搜不到）。PG（14 脚）开漏未用，已打 ×。

### 案例 2 的实际效果

| 项 | 值 |
|---|---|
| 网络 / 引脚 | GND 29、SW 3、5V 6、VFB 3、VBST 2、3V3 14、1V8 5、VCCQ 8、VCCQ_SEL 3、ST 3、FB 3、VDDI 2 = **81 脚** |
| 未用引脚 | 137 个置 `noConnected = true`（图上打 ×），悬空告警从 138 组降到 **0** |
| 节奏 | 电源链 33.9 s + 座子 16.1 s + 打叉 3.2 s |
| 输出 | `case2_seat_nc.png` 421,857 B |

### 案例 2 的“从零”复现（另一条证据链）

把已验证工程拷一份、页面清空（删掉 104 个器件 + 81 条走线），再跑 `build_case2.js`：

```
清页 5.4 s → 摆 21 器件 14.0 s → 走线 4.4 s → 旗标 8.3 s → ERC 0.2 s → 网表 1.8 s → 渲染 0.2 s
总计 35,022 ms；11 网络 58 脚；drc = []；png 165,085 B（与已验证基线同字节数）
```

---

## 拒画：算不出来，就不画

闸门先拿需求去撞规格书，每条结论都引到页码：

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

**硬指标**：退出码非 0（3 / 4）；同一请求连跑两次输出逐字节一致（已验）；闸不过时 `P1.esch2` 的 sha256 与 mtime 不变（已验）。

---

## 做了什么 / 不做什么

```
需求 → 五本账 → 选型 A/B → 规格书核对（带页码） → 人工签核
     → 原理图规划与绘制 → ERC → 电气应力核查 → Layout 约束单（交人布线）
```

- **做**：拆需求、算账、选料、读手册核对、画图、走线、ERC、逐脚网表比对、图像直出；
- **不做**：一句话出整板（含 PCB）、PCB 自动布线、没有出处的数字。Layout 只给约束，实际布线交给人。

### 三层能力边界（说清楚，不夸大）

1. **系统库器件：全自动**。`lib_Device.search(key, …)` 位置参数、`searchByProperties({ supplierId })` 能拿到 uuid，摆件、接线、ERC、网表、渲染全链路脚本化。**注意：EDA 冷启动后库列表有约 2 秒初始化窗口，期间调用报 `DOCUMENT_NOT_READY`，退避 1.5 s 重试即可**（早前“headless 搜不到器件”的结论是把冷启动报错当成了永久失败）；
2. **个人库器件：需手拖一次**。`lib_Device.get()` 返回 `undefined`、`getByLcscIds()` 空，所以 159 脚 eMMC153 座子只能由人在 GUI 里放一次，放完剩下的全自动（案例 2 就是这样）；
3. **“一句话”这一层**：是人（或 Agent）把话落成 `spec/*.json` 再执行脚本，**不是内置规则引擎自动推选型**。选型依旧要人点头。

---

## 踩过的坑，写成规则

### 原理图短距离连接用网络标签，不要手拉长线

案例 3 前两版都报 `GLOBALNETSHORTED`：干线方案的竖线向下坠落时穿过其他横线，在 T 型端点处被当成连接；旗标方案在器件间距 60、引脚外伸 30 时端点相碰。

最终方案：**器件间距 ≥ 200，每脚只引 20 单位短线，端点放 `createNetLabel(x, y, name)`**。坐标取 5 的倍数，否则报 `NETOBJECTONGRID`。

```javascript
await eda.sch_PrimitiveWire.create([pin.x, pin.y, ox, pin.y]);
await eda.sch_PrimitiveAttribute.createNetLabel(ox, pin.y, 'USB5V');
```

### 给未用引脚打不连接标记（×）

```javascript
await eda.sch_PrimitivePin.modify(pinPrimitiveId, { noConnected: true });
```

引脚对象来自 `sch_PrimitiveComponent.getAllPinsByPrimitiveId(compId)`，每个带 `primitiveId` 与 `noConnected`。文档标“仅符号编辑器可用”，但在原理图页对器件引脚同样生效（实测 137 个脚全成功）。

### 位号要显式指定

`create` 之后 EDA 会按前缀自动编号（排针变 H1、电感变 U3），跨器件顺序一错位网表就乱。摆完立即 `modify(cid, { designator: 'R3' })`。

### 多引脚器件必须用脚号，不要用脚名

TPS63020 的 VIN/VOUT/L1/L2 都是双脚。用 `U2.VIN` 只会连到其中一个，另一个悬空。正确写法是 `U2.10`、`U2.11` 逐个列出。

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
| 1 | `case1.svg` | 抹掉图元 `id` 与 `shapeFillStylePattern` 编号后一致 | `3c974b1a61242be784d18a1f5e94019dad9caa3c1f2d3d14390cf3da4121e894` |
| 2 | `case2_seat_netlist.txt` | 全文逐字节 | `515c2e93a98115858b8389677cbd2b0378550e1d2fede033152edfb1598ed33b` |
| 2 | 纯电源链 | 全文逐字节 | `6ffd47eda2ef652b666fbabc17c7e5c0b1da83bca91c0c27fe81dc8815551e66` |
| 3 | `case3_netlist.txt` | 全文逐字节（TPS63020 方案，连跑两次一致） | `013a1159f6e80b8e60197c9929a78175656bee30f28e98fd3a706a519dc90eb4` |

**SVG 有两个随机源，不是一个**：图元 `id` 是随机十六进制；`shapeFillStylePattern` 的编号由渲染器按需分配，且在 4.1.126 版从 `1..6` 变成 `2..7`（旧基准因此失效，已把两类都纳入归一化）。网表的随机源是 `Unique ID`（`gge1..gge6` 或空）。详见 [`docs/finding-netlist-determinism.md`](docs/finding-netlist-determinism.md)。

所有证据数字以 **commit + sha256 + bytes** 三件套为准，不写裸字节数。

---

## 验证边界

任何“接口不可用”的结论，必须同时具备三要素：报错码原文、已试过的参数组合清单、官方文档 / remarks 出处。缺任一条，只能写“暂未调通”。`renderRegion` 曾被误判为“死通道”，已纠正（见 `docs/api-facts.md` §4）；`lib_Device.search` 也曾被误判为“headless 必抛”，实际是冷启动窗口，见上文三层边界第 1 条。

### 已知缺口

- ESR 稳定窗口未验证（AMS1117 手册只限定钽 22µF，无 ESR 数值区间，库无 ESR 字段）；
- 输入侧用 `VIN` 符号替代 USB-C 座；
- 应力核查（IR-Drop / 载流温升 / 降额）未实现；
- 案例 2 的 12 个 eMMC 信号脚（DAT0~7 / CLK / CMD / DS / RST_N）尚未引到排针，当前一律打 NC；
- 个人库器件仍无法程序化加载（外部 `.elibz2` 只能解析、不能装载）；
- **案例 1、2 的 S10 人工核查仍未签核**（案例 3 已核查并修正，见上文 S10 实例）；

---

## 路线图

| 阶段 | 交付 |
|---|---|
| W1–W2 | 图页活动化 / ERC 语义 / 案例 1 ERC 0 / 图像直出 / 证据绑定 / 复现基准 ✅ |
| W3 | 拒画演示（退出码 3/4 + 输出一致 + 不动图）✅ |
| W5–W6 | 案例 2：eMMC153 编程器电源链 + 座子接入 + NC 标记 ✅ |
| W7 | 案例 3：双输入电源路径管理 ✅；流程文档 + 门禁脚本 ✅；一键播放 ✅ |
| W8 | 案例 3 S10 人工核查 → 查出 2 个 P0 并修正（TPS63020）✅；案例 1/2 S10 ⏳ |
| W9 | PCB：布局约束单 + 自动布线导入（`PCB_Document.importAutoRouteSesFile`）⏳ |
| W10 | 提交材料定稿 ⏳ |

---

## 目录

```
scripts/   build_case2.js  build_seat.js  build_nc.js  build_case3.js
spec/      spec_ams1117.json  spec_case2.json
tools/     run.ps1(案例1)  run_case2.ps1  run_case3.ps1  demo.ps1  flow.ps1  design.ps1
docs/      WORKFLOW.md（11 阶段门禁）  cases/（三案例实测记录）  api-facts.md  finding-netlist-determinism.md
cases/     case1/（496 B 种子工程）
```

### 流程脚手架

```powershell
pwsh -NoProfile -File tools\flow.ps1 -Action init   -Name myboard   # 建项目夹 + 模板
pwsh -NoProfile -File tools\flow.ps1 -Action status -Name myboard   # 看走到哪一步
pwsh -NoProfile -File tools\flow.ps1 -Action gate   -Stage 8 -Name myboard  # 门禁，不过退出码 2
```

门禁不是看文件在不在，而是看内容：`manifest.json` 没条目、`human-review.md` 没写“结论：通过”，都算 MISS。

---

## 版权

代码 **MIT**（见 `LICENSE`）；文档保留署名权（`NOTICE.md`）；规格书 PDF 不入仓库，只留 `sha256` 与页数。
