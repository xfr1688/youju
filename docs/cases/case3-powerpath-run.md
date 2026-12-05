# 案例 3：USB / 电池双输入电源路径管理 + 3.3V 降压

日期 2026-12-06。赛事第三个可运行案例：输入从两路电源（USB 5V / 单节锂电池）自动二选一，输出 3.3V。本案例完全依赖系统库器件，**不涉及个人库**，所以从选型到成图可以全自动。

## 一句话需求

> 做一块板：USB 插着用 USB 供电，拔了自动切电池，然后降压到 3.3V；要能知道当前跑在哪一路。

## 选型与依据

| 位号 | 型号 | 立创编号 | 作用 |
|---|---|---|---|
| U1 | TPS2116DRLR | C3235557 | 双输入电源多路复用（2.5A） |
| U2 | TPS562201DDCR | C90061 | 5V/电池 → 3.3V 同步降压（2A） |
| L1 | XRIM322512S3R3MBCA | C39846655 | 3.3µH 功率电感 |
| J1 | PZ254V-11-04P | C492403 | 1x4P 2.54 排针：USB5V / GND / VBAT / GND |
| R3/R4 | 10kΩ 0603 | C25804 | PR1 分压（各 10k，VPR1 = VUSB/2） |
| R5 | 10kΩ 0603 | C25804 | ST 开漏上拉到 3V3 |
| R1/R2 | 33.2k / 10k | C6738226 / C25804 | TPS562201 FB 分压，3.3V |
| C1/C2 | 10µF / 100nF | C19702 / C14663 | USB 输入去耦 |
| C4 | 10µF | C19702 | 电池输入去耦 |
| C3 | 22µF | C21243072 | VOUT 储能（TPS2116 手册推荐 100µF 上限内） |
| C5 | 100nF | C14663 | VBST 自举 |
| C6/C7 | 22µF / 10µF | C21243072 / C19702 | 3V3 输出去耦 |

关键接法依据（TPS2116 数据手册 SLVSFG1A）：

- **p10 Table 7-1 真值表**：`MODE` 高 + `VPR1 > VREF` → VIN1；`MODE` 低 + `VPR1 < VREF` + `VIN2 ≥ 1.6V` → VIN2。
- **p12 §7.6.1**：`To configure VIN1 as the priority supply, connect MODE to VIN1 and set the proper threshold through a resistor divider from VIN1 to PR1.`
- **p13 §7.6.1.2**：GPIO 可直接接 PR1；MODE 拉低且 PR1 拉高会进入 shutdown。
- **p6 电气特性**：`VREF,PR1 = 0.92 / 1 / 1.08 V`。R3/R4 取 10k/10k，VUSB=5V 时 VPR1=2.5V，高于 VREF 上限；USB 拔掉 VPR1=0，低于下限 → 切到电池。两个余量都很大。
- **p3 引脚描述**：`ST` 为开漏状态脚，VIN1 未使用时拉低 → 上拉到 3V3 后可直接给 MCU 读。

## 网络表（实测，10 网络 / 44 引脚）

```
USB5V 6  J1-1 C1-1 C2-1 R3-1 U1-3(VIN1) U1-5(MODE)
GND  13  J1-2 J1-4 C1-2 C2-2 C3-2 C4-2 R4-2 U1-1 C5-2 U2-1 R2-2 C6-2 C7-2
VBAT  3  J1-3 C4-1 U1-6(VIN2)
VOUT  5  C3-1 U1-2 U1-7 U2-3(VIN) U2-5(EN)
PR1   3  R3-2 R4-1 U1-4
ST    2  U1-8 R5-2
VBST  2  C5-1 U2-6
3V3   5  R5-1 L1-2 R1-1 C6-1 C7-1
SW    2  U2-2 L1-1
VFB   3  U2-4 R1-2 R2-1
```

## 实测结果

| 项 | 值 |
|---|---|
| 生成耗时 | 24123 ms |
| 器件 | 16 个 |
| 走线 | 44 段（每脚一段 20 单位短线），网络标签 44 个 |
| ERC | 0 条（无短路、无悬空） |
| 网表 | 10 网络 / 44 脚，sha256 `98dc4067204e0bd393835a76742d1044a23fac4c449ed43c750ba5c9b46e610b` |
| 渲染 | `case3_full.png` 119081 B |

## 一个可复用的结论：原理图短距离连接用网络标签，不要用手拉长线

前两版分别用“每网络一条水平干线”和“每脚挂一个网络旗标”，都报了 `GLOBALNETSHORTED`：器件间距小时（≥60 单位），相邻器件的引脚向外伸 30 就会端点相碰，直接短路；干线方案则是下坠竖线穿过别的网络横线，在 T 型端点处误连。

最终方案：**器件至少隔 200 单位摆，每个脚只引 20 单位短线，端点放 `sch_PrimitiveAttribute.createNetLabel(x, y, name)`**。同名标签自动成网，物理上完全不交叉，ERC 直接归零。实测 44 个标签全部生效。

```javascript
await eda.sch_PrimitiveWire.create([pin.x, pin.y, ox, pin.y]);
await eda.sch_PrimitiveAttribute.createNetLabel(ox, pin.y, 'USB5V');
```

网格对齐要取 5 的倍数（`Math.round(v/5)*5`），否则会出 `NETOBJECTONGRID` 告警。
