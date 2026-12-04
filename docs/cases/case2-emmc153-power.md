# 案例 2：eMMC153 编程器电源链

> 三颗 IC，全部手册页码定位完毕。还没画图——先把证据立住。

## 架构（待人工签核）

```
USB-C 5V ──> U1 TPS562201 (降压 2A) ──[L1]──> 3V3
                                              ├──> U2 TPS73701 (LDO) ──> 1V8
                                              └──> U3 TPS2116 VIN1
                                           U2.OUT ──> U3 TPS2116 VIN2
                                                        │
                                            JP1(PR1) ──┴──> U3.VOUT = VCCQ ──> eMMC
```

## 三个器件（已通过 `lib_Device.getByLcscIds` 拿到）

| 位号 | C 编号 | 型号 | 封装 | device uuid | 手册 | 页数 |
|---|---|---|---|---|---|---|
| U1 | C90061 | TPS562201DDCR | TSOT-23-6 | `b776d530…ff8f9` | `tps562201.pdf` | 28 |
| U2 | C56848 | TPS73701DCQR | SOT-223-6 | `8dfe556f…471a` | `tps737.pdf` | 53 |
| U3 | C3235557 | TPS2116DRLR | SOT-583-8 | `8592af79…120e` | `tps2116.pdf` | 25 |

系统库 uuid：`0819f05c4eef4c71ace90d822a990e87`。手册 sha256 全在 `spec/spec_case2.json`。

## 引脚（实测坐标，原点为器件锚点，10 mil）

| 位号 | 引脚 |
|---|---|
| U1 | 1 GND、2 SW、3 VIN、4 VFB、5 EN、6 VBST（左三右三） |
| U2 | 1 IN、2 OUT、3 GND、4 FB、5 EN、6 EP |
| U3 | 1 GND、2 VOUT、3 VIN1、4 PR1、5 MODE、6 VIN2、7 VOUT、8 ST |

**坑：U3 的两个 VOUT（第 2、7 脚）** 符号上分开画，网表里必须是同一网络。与 AMS1117 的 `VOUT=pin2/pin4` 同类。

## 证据表（全部 page-cited）

### U1 TPS562201

| 参数 | 值 | 页 | 原文 |
|---|---|---|---|
| Vin 推荐 | 4.5~17V | 4 | `VIN Supply input voltage 4.5 17 V` |
| Vin 绝对最大 | 19V | 4 | `VIN, EN –0.3 19 V` |
| VBST 绝对最大 | 25V | 4 | `VBST –0.3 25 V` |
| SW 绝对最大 | -2~19V | 4 | `SW –2 19 V` |
| 开关频率 | 580kHz | 1 | `• 580kHz switching frequency` |
| 反馈基准 | 0.768V | 13 | `R1V 0.768 1 R2`（下标被拆开，字串不完整） |

### U2 TPS73701

| 参数 | 值 | 页 | 原文 |
|---|---|---|---|
| Vin 推荐 | 2.2~5.5V | 4 | `VIN Input supply voltage 2.2 5.5 V` |
| Vin 绝对最大 | 6V | 4 | `Input, VIN –0.3 6` |
| Iout | 0~1A | 4 | `IOUT Output current 0 1 A` |
| 压差 | **500mV max（legacy）/ 250mV（new）@1A** | 6 | `VDO Dropout voltage(5) … IOUT = 1A, legacy silicon 130 500 mV` |
| 限流 | 1.05~2.2A | 6 | `ICL Output current limit … 1.05 1.6 2.2 A` |
| NR 电容上限 | 0.1uF | 18 | `performance. Limit this capacitor to 0.1 µF.` |

### U3 TPS2116

| 参数 | 值 | 页 | 原文 |
|---|---|---|---|
| Vin 推荐 | 1.6~5.5V | 4 | `VIN1, VIN2 Input Voltage 1.6 5.5 V` |
| 绝对最大 | 6V | 4 | `VIN1, VIN2 Input Voltage –0.3 6 V` |
| 最大电流 | 2.5A | 4 | `IMAX Maximum Current 2.5 A` |
| PR1 逻辑 | 高→VIN1，低→VIN2 | 3 | `When PR1 is high VIN1 is selected, and when PR1 is low VIN2 is selected.` |
| MODE 逻辑 | 接 VIN1→优先级模式；外部上拉→手动模式 | 3 | `Device is put into Priority mode when MODE is tied to VIN1…` |
| 优先级行为 | VIN1 掉电切 VIN2 | 10 | `prioritizes the supply connected to VIN1 and switches over to VIN2 when VIN1 drops` |

## 两个未定项（画图前必须拍）

1. **PR1 由谁驱动**。已拍：**手动模式 + 跳线**（编程器要人工选 VCCQ = 3.3V / 1.8V），所以 MODE 需外部上拉，PR1 接 JP1。
2. **D-CAP2 的 L1 与输出电容取值**。**不猜**：本项目没定纹波/瞬态指标，所以 L1 在图上标未验证占位，`gate.ps1` 遇到就报 `REFUSE`，不写数值。

## 已验证的方法学副产品

`eda.lib_Device.getByLcscIds('C90061')` 可用——**只要有 C 编号就能拿到 device uuid / symbolUuid / footprintName**，不需要关键字搜索。

对照：`eda.lib_Device.search('TPS562201', …)` 在 headless 下 5 种参数组合全部报 `TypeError: Cannot read properties of undefined (reading 'type')`，与本项目早前“综合库在 headless 侧封死”的结论一致——但 `getByLcscIds` 是个例外口子。
