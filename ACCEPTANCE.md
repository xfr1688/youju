# 目标验收表（v0.1，立项阶段）

> 每一条都写成「可被第三方复跑」的形式。无法复跑的，不写进来。

| # | 验收项 | 判定方法 | 证据形态 | 状态 |
|---|---|---|---|---|
| A1 | 器件参数从库字段取到，不靠模型知识 | 对 5 个已知 C 号调用 `getByLcscIds`，逐字段比对 | JSON 原始返回 + 字段清单 | 已验证 |
| A2 | 规格书能下到「对的那份」 | PDF 首页必须同时命中 MPN 与厂商名，否则拒用 | PDF sha256 + 首页文本摘录 | 已验证 |
| A3 | 关键数字能指到页码 | 每个参数附带 `(C号 p页/总页)` | 页码索引表 | 已验证 |
| A4 | 器件能程序化落到图页 | `create()` 返回 `primitiveId`，且 `.esch2` 体积增长、文件内命中 MPN | 前后体积 + 文件命中 | 已验证 |
| A5 | ERC 可跑并归一化为 pass/fail/unknown | `SCH_Drc.check(true,false,false)` 取布尔 + `(true,false,true)` 取违规条目；异常捕获归为 unknown | 布尔值 + 违规列表 + 反向对照 | 已验证（布尔三态可映射；negative control 见 docs/probe/sch-erc-headless-ok.md） |
| A6 | 6 器件最小闭环 ERC 0 | 自动生成后跑 ERC | 工程 + 运行命令 | 部分（4 器件分压滤波已 ERC 0；6 器件闭环待做） |
| A7 | 8 器件三拓扑 ERC 0 | 同上，覆盖并联/电源符号/跨页标签 | 工程 + 运行命令 | 未完成 |
| A8 | 抓不到手册时拒绝生成 | 人为断网或换无手册料号，观察是否输出「未验证项」而非图纸 | 运行录像/日志 | 未完成 |
| A9 | 反演测试可复现 | 需求描述由第三方冻结生成，流程写入 README | 需求快照 + 结果 | 未完成 |
| A10 | 每次运行输出证据统计 | 末尾打印「X% 库字段 / Y% 手册页码 / 0% 模型推断」 | 运行日志 | 未完成 |
| A11 | 连线正确性不靠返回值，靠网表 | `getNetlistFile(..,'Protel2')` 解析网络成员，与设计意图逐一比对 | 网表原文 + 比对表 | 已验证（`sch_PrimitiveWire` 的 id 会因同网合并而重复，不可用于计数） |
| A12 | ERC 非空跑（负向注入） | 故意放悬空器件，必须出现 `CHECKFLOATPIN` 且返回 false；删除后恢复 true | 前后两次 ERC 原始输出 | 已验证 |

## 复跑入口

```powershell
cd scripts
pwsh ./run_sch_erc.ps1 -Project E:\Code\probe_demo\probe_demo.eprj3
```
