# 有据（youju）

> AI 当前端设计总工：先把账算清、把数标到页码，再动笔。

**#嘉立创EDA AI生态热身赛**

## 这是什么

把「想做一块板」到「画出原理图」这一段，做成一条**有据可查**的流水线：

```
需求 → 五本账 → 选型 A/B → 规格书核对（带页码） → 人工签核
     → 原理图规划与绘制 → ERC → 电气应力核查 → Layout 约束单（交人布线）
```

AI 负责拆需求、算账、选料、读手册核对、画图与纠错；
**Layout 只输出约束，实际布线交给人。**

## 不做什么（边界，先说清）

- 不做「一句话出整板」——那是另一个问题，且现有工具已占位；
- 不做 PCB 自动布线——只给线宽/间距/关键网络约束；
- 不输出没有出处的数字——算不出来的，标「未验证」，对应电路段**拒绝生成**。

## 当前状态（只写跑过的）

### 已验证

| 能力 | 证据 |
|---|---|
| 器件库带结构化参数 | `otherProperty` 直出 `Value` / `Voltage Rating` / `Tolerance` / `Temperature Coefficient` / `Power(Watts)` / `PSRR` / `Voltage Dropout`（实测 C14663、C21190、C25804、C6186） |
| 器件库带手册入口 | 每颗器件带 `Datasheet: https://item.szlcsc.com/datasheet/<MPN>/<id>.html` |
| 规格书可程序化获取 | 器件页 → `atta.szlcsc.com/**/*.pdf` → 真 PDF 95,151 B / 8 页，首页命中 `AMS1117`、`Advanced Monolithic Systems`、`3.3V`、`1A` |
| 参数可定位到页码 | `15V` → p2；`Absolute Maximum` → p3；`Output Current` → p1 |
| 图页可程序化活动化 | `dmt_EditorControl.openDocument(pageUuid)`（**位置参数**）返回 `tabId`，标签页由 1 增到 2，`doctype(0)` 报错消失 |
| 器件可程序化落到原理图 | `sch_PrimitiveComponent.create` + `modify({designator})`，`P1.esch2` 模板空页 → 182,207 B（4 器件 + 2 网络标签） |
| 连线与网络可验证 | `sch_PrimitiveWire.create` 后取 Protel2 网表，三网成员与设计意图一致（VCC=R1-1/R3-1，GND=R2-2/C1-2/R3-2，中点=R1-2/R2-1/C1-1） |
| ERC 可跑且非空跑 | `sch_Drc.check(true,false,false)` → `true`；负向注入悬空器件 → `CHECKFLOATPIN` 警告、返回 `false`；删除后恢复 `true` |

详细对账数据（坐标、primitiveId、网表、反向对照）见 [`docs/probe/sch-erc-headless-ok.md`](docs/probe/sch-erc-headless-ok.md)。

### 未验证（正在做，不假装有）

- 6 器件电源闭环（USB-C → 输入电容 → LDO → 输出电容 → 分压电阻）尚未跑 ERC；
- 8 器件三拓扑（并联分支 / 电源符号真走线 / 跨页网络标签）尚未覆盖；
- 应力核查（IR-Drop / 载流温升 / 降额）的精度带尚未标定；
- 抓不到手册时的「拒绝生成」分支尚未做成可复跑的录像。

## 四个复现坑（照做会卡住，先写在这）

1. `lceda-pro open --path` **必须指向 `.eprj3` 文件**，给文件夹会报 `INVALID_ARGS: unsupported file type`。
2. 直接 `open --headless true` 得到的是裸编辑器会话，在其中调用 `sch_SourcePrimitiveComponent.add` 会 **60 秒超时**（`工程可能未打开，或工程 worker 正忙`）。必须先 `open --path <工程>.eprj3`，源数据接口才可用。
3. **不要用 `createProject` 建工程**：它返回合法 pid、磁盘也建出目录，但 `getAllProjectsUuid()` 恒为 `[]`、`openProject(pid)` 返回 `false`，因为 `getProjectsPaths()` 为空、会话不认这个工程。用 `open --path` 打开磁盘上已存在的工程。
4. `open --path` 之后文档树**不是立刻就有**，要轮询等 `schematic.page` 非空（实测 1.5 s × ≤12 次）；且 `sch_Drc.check` 前必须先 `sch_Document.save()` 再等 8–10 秒。

## 复跑

```powershell
cd scripts
pwsh ./run_sch_erc.ps1 -Project E:\Code\probe_demo\probe_demo.eprj3
```

输出 `drc.passed`、违规条目、以及三个网络的成员清单。

## 路线图

| 阶段 | 交付 |
|---|---|
| W1 | ~~图页活动化 + ERC 归一化~~；4 器件分压滤波 ERC 0 ✅ |
| W2 | 6 器件电源闭环 + 8 器件三拓扑（并联分支 / 电源符号真走线 / 跨页标签） |
| W3 | 五本账与选型 A/B 落盘格式 |
| W4 | 规格书核对（T0/T1/T2 三级）+ 拒画机制 |
| W5–W6 | 反演测试（需求由未看过该板的一方冻结生成） |
| W7–W8 | 应力核查 + Layout 约束单 |
| W9–W10 | 打样、实物验证、演示视频 |

## 三个测试案例（目标）

1. **6 器件电源最小闭环**：USB-C → 输入电容 → LDO → 输出电容 → 两颗电阻；
2. **8 器件三拓扑**：并联分支、电源符号必须真走线、跨页网络标签；
3. **反演**：以作者本人的 ESP32-S3 九轴 IMU 回传板为答案，由未看过该板的一方生成需求并冻结。

## 版权与引用

- 代码以 **AGPL-3.0** 授权（见 `LICENSE`）；文档与方法体系保留署名权；
- 商用需另行书面授权，详见 `NOTICE.md`；
- 引用请注明仓库地址与 commit；
- 本仓库 commit 历史与 GitHub 时间戳即为创作时间证据。

## 数据与许可

- 规格书 PDF 仅本地缓存用于参数抽取，**不入仓库、不再分发**；仓库只保留 `sha256` / 页数 / 抓取时间等元信息。
