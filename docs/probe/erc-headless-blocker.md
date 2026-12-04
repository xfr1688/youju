# ERC 在 headless 会话下的阻断点

环境：`JLCEDA Pro 4.1.93.be2a4d1d`（HALF_OFFLINE，`--headless true`）
日期：2026-12-04

## 现象

```
eda.sch_Drc.check({projectId, schematicName:'Schematic1', pageName:'P1'})
→ Error: SCH_DrcUtil: doctype(0) not support check sch drc
```

## 探测过程（每一步都是实测）

| 尝试 | 返回 |
|---|---|
| `dmt_EditorControl.openDocument({documentUuid: 'a77eaf053cfe3796'})` | `undefined` |
| `openDocument({documentType: 1, uuid: 'a77eaf053cfe3796'})` | `undefined` |
| `openDocument({documentType: 1, uuid, parentProjectUuid})` | `undefined` |
| `activateDocument({...})` | `false` |
| `getDocumentReadyState(...)` | `"notLoaded"` |
| `waitForDocumentReady(...)` | `false`（满 60s 超时） |

## 决定性证据

```
 getSplitScreenTree() → {
   id: "editor-window-main",
   tabs: [{ title: "Start Page", tabId: "tab_page1", data: { doctype: -1 } }]
 }
```

**标签页里只有 Start Page（doctype -1），工程文档从未被打开。**
所以 `doctype(0)` 不是参数错误，而是「当前没有活动文档」。

## 结论

headless 会话的能力边界：

| 可用 | 不可用 |
|---|---|
| 源数据接口：`sch_SourcePrimitiveComponent.add`（实测落盘 77,768→99,295 B） | `sch_Drc.check`（依赖活动文档） |
| `sch_Netlist.getNetlist`（可调用，但无连线时返回空串 `""`） | `dmt_EditorControl.openDocument / activateDocument` 在 headless 下无效 |
| 器件库 / 工程文档树 / 文件同步 | 任何需要渲染画布的能力 |

## 两条出路

**A. 可见窗口跑 ERC**：`lceda-pro open --path <工程>.eprj3`（不带 `--headless`），等文档加载后 `activateDocument` 才有效。代价：需要弹一个 EDA 窗口。

**B. 自建检查**：不依赖 GUI，从源数据（器件、引脚几何、导线、网络标签）自行构建连通性并跑规则。代价：工作量大，且“ERC 0”要重新定义成“自研检查 0 违规”，说服力不同。

待定。
