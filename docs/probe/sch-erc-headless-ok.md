# 探针：headless 下程序化画原理图 + ERC 已打通

> 时间：2026-12-04 · 环境：JLCEDA Pro 4.1.93.be2a4d1d（`isClient=true`，HALF_OFFLINE）· 全程 headless，无鼠标点击

## 结论

一条命令链即可完成「建工程 → 绘图页 → 放器件 → 加电源/地符号 → 连线 → 保存 → ERC → 取网表」，**且 ERC 返回真值**（不是空跑）。

本轮实测电路：4 器件分压 + 滤波（R1 1k / R2 10k / C1 100nF / R3 1k 假负载，0603）。

## 五条必须照抄的调用形状

上一阶段所有失败都源于参数形状，不是 headless 能力不足。

1. **打开工程只能用 `open --path <工程>.eprj3`**
   ```powershell
   lceda-pro open --path E:\Code\probe_demo\probe_demo.eprj3 --headless true
   ```
   返回 `sessionId`。给文件夹报 `INVALID_ARGS: unsupported file type`。

2. **`openDocument` 是位置参数**，直接传 pageUuid 字符串，返回 `tabId`：
   ```js
   tabId = await eda.dmt_EditorControl.openDocument(pageUuid);
   ```
   传对象（`{documentUuid}`）会静默返回 undefined，图页永远不进标签页——这正是此前 `SCH_DrcUtil: doctype(0) not support check sch drc` 的真正根因。

3. **`sch_PrimitiveComponent.create` 的第 5 参是旋转角**，交付前必须 `modify` 位号：
   ```js
   c = await eda.sch_PrimitiveComponent.create(lib, x, y, undefined, 90, false, true, true);
   id = c.getState_PrimitiveId();
   pre = (await eda.sch_PrimitiveComponent.get(id)).getState_OtherProperty();
   await eda.sch_PrimitiveComponent.modify(id, { designator: 'R1', otherProperty: pre });
   ```
   `otherProperty` 必须回填，否则库里带出的参数会被清空。

4. **`sch_Drc.check` 是三个位置布尔**：`(strict, userInterface, includeVerboseError)`，不接 projectId。
   调用前必须 `sch_Document.save()` 并等 8–10 秒落盘，否则扫的是旧数据。

5. **坐标系**：10 mil 单位、原点左下、Y 向上，A4 页 1170×825。

## 实测数据（可直接对账）

器件与坐标（`create` 后从 `getAllPinsByPrimitiveId` 读回）：

| 位号 | 料号 | primitiveId | 引脚坐标 |
|---|---|---|---|
| R1 | C21190 0603WAF1001T5E | `83659d7f8c8ac98d` | p1 (400,630) / p2 (400,590) |
| R2 | C25804 0603WAF1002T5E | `923305f1cad9cef1` | p1 (400,530) / p2 (400,490) |
| C1 | C14663 CC0603KRX7R9BB104 | `4923c8280c744aa0` | p1 (650,530) / p2 (650,490) |
| R3 | C21190 | `e62a2e73825d4352` | p1 (150,630) / p2 (150,590) |
| VCC | Power 网络标签 | `d99236a4ecacefcf` | (400,660) |
| GND | Ground 网络标签 | `8ae299ccade4e3d1` | (650,410) |

工程落盘：`sch/Schematic1/P1.esch2` 从模板空页 → **182,207 B**（4 器件 + 2 网络标签 + 3 个网络）。

网表（`sch_ManufactureData.getNetlistFile('probe_demo_NET','Protel2')`，Protel2 格式）：

```
( VCC  R1-1  R3-1 )
( GND  R2-2  C1-2  R3-2 )
( $C1_1  R1-2  R2-1  C1-1 )
```

ERC：

```
sch_Drc.check(true, false, true)  → []        // 0 违规，verbose 无条目
sch_Drc.check(true, false, false) → true     // 通过
```

## 反向对照（证明 ERC 不是空跑）

空数组可能是「跑过且干净」，也可能是「根本没跑」。所以做了一次负向注入：

- 放一颗悬空 R4（不连线）→ `[{ rule: 'CHECKFLOATPIN', type: 'warn', primitives: ['2','1'] }]`，`check(...)` 返回 **false**；
- 删除 R4 重新保存 → 违规列表回到 `[]`，返回 **true**。

即：ERC 真实执行，且能定位到具体引脚号。上表的 0 违规是真通过。

## 新踩的四个坑（照做会卡住）

1. **`createProject` 不要用**：在裸编辑器会话里它返回合法 pid、磁盘上也建出了目录，但 `getAllProjectsUuid()` 恒为 `[]`、`openProject(pid)` 返回 `false`、`getCurrentProjectInfo()` 为 `undefined`。根因是 `sys_FileSystem.getProjectsPaths()` 返回 `[]`，工程不在“已配置工程路径”里，会话就不认。→ 改用 `open --path` 打开磁盘上已存在的 `.eprj3`。
2. **`open --path` 之后文档树不是立刻就有**：刚 open 时 `getCurrentProjectInfo().data` 为空，直接取 `data[0].schematic` 会报 `Cannot read properties of undefined`。要轮询等 `schematic.page` 非空（实测 1.5 s × 最多 12 次内到齐）。
3. **`sch_PrimitiveWire.getAll()` 计数 ≠ create 次数**：7 次 `create` 只得到 3 个导线对象，且返回的 primitiveId 会重复（同一网络内的线段被合并）。→ 判断连线是否成功**只能看网表**，不能靠 id 去重或对象计数。
4. 位号 `R1` 等必须在 `modify` 里显式写，`create` 自动分配的位号在 headless 下不保证。

## 复跑

```powershell
cd scripts
pwsh ./run_sch_erc.ps1 -Project E:\Code\probe_demo\probe_demo.eprj3
```

脚本会依次：open → 轮询等文档树 → `openDocument(pageUuid)` → 放 4 器件 → 加 VCC/GND → 连 7 段线 → save → 等 9 s → ERC → 取网表，最后打印 `drc.passed` 与三个网络的成员。
