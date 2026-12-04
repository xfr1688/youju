# 案例 1：6 器件 LDO 3.3V 闭环

> 目标：验证「需求 → 选型 → 画图 → 连线 → ERC 0」在**无人工鼠标点击**下可复跑。
> 时间：2026-12-04 · JLCEDA Pro 4.1.93 · headless

## 设计意图

```
VIN ──┬── C1 10µF ──┐
     └── U1 VIN    │
                  GND
3V3 ──┬── C2 10µF ──┐
      ├── C3 100nF  │
      └── R1 1k ─ R2 10k ─ GND   (输出监测分压，中点 3.0 V)
```

| 位号 | 料号 | 参数依据 |
|---|---|---|
| C1 | C19702 CL10A106KP8NNNC | 10µF ±10% 10V X5R 0603，Basic Part，手册 `.../CL10A106KP8NNNC/20411.html` |
| U1 | C6186 AMS1117-3.3 | 3.3V 1A，15V 输入上限，Dropout 1.1V@800mA，PSRR 72dB@120Hz |
| C2 | C19702 | 同上 |
| C3 | C14663 CC0603KRX7R9BB104 | 100nF ±10% 50V X7R |
| R1 | C21190 0603WAF1001T5E | 1kΩ ±1% 100mW 75V |
| R2 | C25804 0603WAF1002T5E | 10kΩ ±1% 100mW 75V |

选 10µF 而不是 100nF 作输入/输出电容，依据是 AMS1117 手册对输出电容的要求（稳定性所需容值），不是习惯值。

## 实测结果

网表（`getNetlistFile('case1_NET','Protel2')`）：

```
( VIN  C1-1  U1-3 )
( GND  C1-2  U1-1  C2-2  C3-2  R2-2 )
( 3V3  U1-2  U1-4  C2-1  C3-1  R1-1 )
( $R1_2  R1-2  R2-1 )
```

- `sch_Drc.check(true,false,true)` → `[]`
- `sch_Drc.check(true,false,false)` → `true`

| 位号 | primitiveId | 引脚 |
|---|---|---|
| C1 | `abf2c85ad0ccfa3c` | 1 (450,660) / 2 (450,620) |
| U1 | `67b8dca53b2505f1` | 1 GND (555,660) / 2 VOUT (555,650) / 3 VIN (555,640) / 4 VOUT (645,650) |
| C2 | `a2356070c09cffc9` | 1 (700,650) / 2 (700,610) |
| C3 | `266769ed7aa74dbf` | 1 (800,650) / 2 (800,610) |
| R1 | `6d92f04a08d6b9a5` | 1 (900,620) / 2 (900,580) |
| R2 | `ef9c42957b6fc7d3` | 1 (900,520) / 2 (900,480) |

## 本轮新踩到的坑

1. **AMS1117 符号的两个 VOUT 脚（pin2 / pin4）不自动相连**。首次画完 ERC 报 `CHECKFLOATPIN pins:["2"]`，网表 `3V3` 只有 `U1-4`。补一段引线并在 `(530,650)` 放同名 `3V3` 标签后，`U1-2` 归入 `3V3`，ERC 转 0。
2. 清页要 `getAll()` 逐个 `delete`，`save()` 后再等 3 s，否则新旧器件撞坐标。
3. 输入侧仍是**电源符号替代连接器**：`VIN` 是 `Power` 网络标签，不是真实 USB-C 座（座子需 16 pin 选型与引脚映射）。这是已知简化，不是遗漏。

## 复跑

```powershell
cd scripts
pwsh ./run_sch_erc.ps1 -Project E:\Code\probe_demo\probe_demo.eprj3 -Script ./sch_case1_ldo.js
```
