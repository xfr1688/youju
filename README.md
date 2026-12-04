# 有据（youju）

> **我们不信回执，只信网表与磁盘。**

The commit history of this repository is the primary evidence for its authorship. See `.git`.

**#嘉立创EDA AI生态热身赛**

## 这是什么

把「想做一块板」到「画出原理图」这一段，做成一条**有据可查**的流水线：

```
需求 → 五本账 → 选型 A/B → 规格书核对（带页码） → 人工签核
     → 原理图规划与绘制 → ERC → 电气应力核查 → Layout 约束单（交人布线）
```

AI 负责拆需求、算账、选料、读手册核对、画图与纠错；
**Layout 只输出约束，实际布线交给人。**

## 不做什么

- 不做「一句话出整板」；
- 不做 PCB 自动布线，只给约束；
- 不输出没有出处的数字——算不出来的，标「未验证」，对应电路段**拒绝生成**。

## 当前状态

### 已验证（有实测证据）

| 能力 | 证据 |
|---|---|
| 器件参数来自库字段 | `otherProperty` 直出 `Value` / `Voltage Rating` / `Tolerance` / `Temperature Coefficient` / `Power(Watts)` / `PSRR` / `Voltage Dropout`（C14663、C21190、C25804、C6186、C19702、C3202861） |
| 手册可程序化获取 | 器件页 → `atta.szlcsc.com/**/*.pdf` → 真 PDF 95,151 B / 8 页，`sha256 189a2651...` |
| 参数可指到页码 | AMS1117：`Output Current` p1、`Dropout 1.3V` p1、`Min Load 10mA` p3、`22µF solid tantalum` p4；见 [`spec/spec_ams1117.json`](spec/spec_ams1117.json) |
| 图页可程序化活动化 | `openDocument(pageUuid)` 位置参数 → `tabId` |
| 程序化画图 + 连线 | `create` / `modify` / `createNetFlag` / `sch_PrimitiveWire.create` |
| ERC 可跑且语义已测清 | 八组合矩阵（含 `strict=false` 会把悬空脚判成 `true` 的坑）：[`docs/api-facts.md`](docs/api-facts.md) |
| **案例 1（v2）：6 器件 LDO 闭环 ERC 0** | 22µF 钽 + 100Ω/220Ω 最小负载，四网成员与设计一致，见 [`docs/cases/case1-ldo-3v3.md`](docs/cases/case1-ldo-3v3.md) |

### 未验证 / 已知缺口

- **图像导出通道未打通**：`getPngFile` / `getCurrentRenderedAreaImage` / `renderRegion` 本机均未取到图像；仓库目前**没有任何原理图截图**，演示视频素材为空；
- **ESR 稳定窗口未验证**：手册只限定「22 µF solid tantalum」，未给 ESR 数值区间，库也无 ESR 字段；
- 输入侧用 `VIN` 网络符号替代 USB-C 座；
- 应力核查（IR-Drop / 载流温升 / 降额）未实现；
- 拒画机制（抓不到手册就不画）未做成可复跑演示；
- 证据统计（X% 库字段 / Y% 手册页码 / 0% 模型推断）未接入输出。

## 四个复现坑

1. `open --path` 必须指向 `.eprj3` 文件，给目录报 `INVALID_ARGS`。
2. 裸 `open --headless true` 会话里源数据接口不可用（60 s 超时）。
3. **不要用 `createProject`**：落盘但会话不认（`getProjectsPaths()` 为空、`getAllProjectsUuid()` 恒 `[]`）。用 `open --path`。
4. `open --path` 后文档树有延迟，要轮询 `schematic.page` 非空；ERC 前必须 `save()`，且必须先 `openDocument`（否则 `doctype(0)`）。

## 复跑（只给一个 `.eprj3`，不需要建工程）

```powershell
cd scripts
pwsh ./run_sch_erc.ps1   # 默认打开 ../cases/case1/case1.eprj3
```

输出 `erc.passed`、违规条目、四个网络成员。

## 路线图

| 阶段 | 交付 |
|---|---|
| W1 | 图页活动化 + ERC 语义测清 ✅ |
| W2 | 案例 1 按手册修正并 ERC 0 ✅；`spec.json` 最小样例 ✅；图像导出待解 ❌ |
| W3 | 五本账与选型 A/B 落盘格式 |
| W4 | 拒画机制（抓不到手册 → 输出未验证项而非图纸） |
| W5–W6 | 案例 2：真实板反演（ESP32-S3 + IMU） |
| W7–W8 | 应力核查 + Layout 约束单 |
| W9–W10 | 打样、实物验证、演示视频 |

## 三个测试案例

1. **6 器件电源最小闭环** ✅ ERC 0（输入侧以 `VIN` 符号替代 USB-C 座）；
2. **真实板反演**：以作者的 ESP32-S3 九轴 IMU 回传板为答案，由未看过该板的一方生成需求并冻结；
3. **blind（555 呼吸灯）**：不看作者设计，凭需求从零生成。

> 三拓扑（并联分支 / 电源符号真走线 / 跨页标签）降级为 `tests/regression/` 回归集，不作为案例。

## 版权

- 代码 **MIT**（见 `LICENSE`），便于评委会后直接采用/集成；
- 文档与方法体系保留署名权，详见 `NOTICE.md`；
- 规格书 PDF 仅本地缓存，**不入仓库、不再分发**，仓库只留 `sha256` 与页数。
