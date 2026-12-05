# 案例 2：从空白工程一键生成电源链（从零跑通记录）

日期 2026-12-06。本记录证明：给定已定稿的器件选型（spec/spec_case2.json），从**完全空白的原理图页**到**ERC 0 条 + 网表 + 渲染图**全链路可自动跑通，无需人工点击。

## 环境

- JLCEDA Pro `4.1.126.e878aa07`，API `4.1.93`，HALF_OFFLINE
- 工程 `E:\Code\case2_demo\case2.eprj3`（从已验证工程复制的副本，页面先清空）
- 系统库 uuid `0819f05c4eef4c71ace90d822a990e87`（libraryType `3`）

## 步骤

```powershell
# 0. 清空页面（本次实测删除 104 个器件 + 81 条走线，剩 0）
lceda-pro open --path E:\Code\case2_demo\case2.eprj3 --headless false
lceda-pro invoke --session <sid> --ext-uuid builtin64cb04221b36f19b0d39f468a \
  --code-file E:\Code\case2_demo\clean_all.js --timeout 180000

# 1. 一句话需求 → 生成原理图（摆放 + 走线 + 网络旗标 + ERC + 网表 + PNG）
lceda-pro invoke --session <sid> --ext-uuid builtin64cb04221b36f19b0d39f468a \
  --code-file E:\Code\case2_demo\build_demo.js --timeout 240000
```

## 实测结果

| 项 | 值 |
|---|---|
| 总耗时 | 35022 ms（清页 5.4s / 摆器件 14s / 走线 4.4s / 旗标 8.3s / ERC 0.2s / 网表 1.8s / 渲染 0.2s） |
| 器件 | 21 个（U1 TPS562201、U2 TPS73701、U3 TPS2116、L1 3.3µH、J1 4P、R1~R6、C1~C10） |
| 走线 | 58 段，线段交叉 0 处 |
| ERC | `drc: []`，0 条（error 0 / warn 0） |
| 网表 | 11 网络 / 58 引脚，`demo_netlist.txt` 22803 B |
| 渲染 | `demo_full.png` 165085 B |

网表成员与已验证基线逐脚一致：

```
GND      U1-1 C1-2 C2-2 C7-2 C8-2 R2-2 C4-1 C5-1 C6-2 U3-1 J1-4 U2-3 U2-6 C9-1 C10-1 R4-2 R6-2
SW       U1-2 C3-2 L1-1
5V       U1-3 U1-5 C1-1 C2-1 U3-5 J1-2
VFB      U1-4 R1-2 R2-1
VBST     U1-6 C3-1
3V3      L1-2 C7-1 C8-1 R1-1 C4-2 U3-3 U2-1 U2-5 C9-2 R5-1
1V8      C5-2 U3-6 U2-2 C10-2 R3-1
VCCQ     C6-1 U3-2 U3-7
VCCQ_SEL U3-4 J1-3 R6-1
ST       U3-8 J1-1 R5-2
FB       U2-4 R3-2 R4-1
```

## 引脚不连接标记（NC ×）的 API

`SCH_PrimitiveComponentPin` 在文档里查不到（提示候选只有 `ISCH_PrimitiveComponentPin` / `SCH_PrimitiveComponent` / `SCH_Primitive`），`noConnectPins` 仅作为绘图规范文字出现。实际可用入口是符号编辑器那一套：

```javascript
await eda.sch_PrimitivePin.modify(pinPrimitiveId, { noConnected: true });
```

引脚对象来自 `eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(compId)`，每个元素带 `primitiveId` 与 `noConnected` 字段。该接口文档标注“仅符号编辑器可用”，但在原理图页对器件引脚同样生效：实测座子 137 个未用脚逐个置位全部成功，`noConnected` 由 `false` 变 `true`，悬空告警从 138 组降到 0。

## 已知边界

- **个人库器件拿不到**：`lib_Device.get(<uuid>)` 返回 `undefined`、`getByLcscIds()` 空、`search()` headless 必抛 `Cannot read properties of undefined (reading 'type')`、`lib_LibrariesList.getPersonalLibraryUuid()` 返回 `undefined`。因此 159 脚 eMMC153 座子只能由用户在 GUI 里手动放置一次，其余步骤自动。
- **系统库器件可以全自动**：`lib_Device.searchByProperties({ value: '33.2kΩ' })` 等按值检索可用（值须带单位，`33.2K` 检索不到）。
- “一句话”这一层目前是 Agent 现场产出 spec + 脚本，不是内置的规则引擎；器件选型仍依赖人工确认料号。
