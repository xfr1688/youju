# 案例 1 fixture

- `case1.eprj3`：496 B，`source` 为空，由 JLCEDA Pro 4.1.93 headless 生成、**从未打开过**。
- 实测：`open --path` 后会自动生成 `sch/` `pcb/` `panel/` 文档树，`Schematic1` / `P1` 出现（约 4 s，5 次轮询）。
- 不要手改 `profile` 内的 uuid；重跑时脚本会先清空该页图元再重画。
- 因此仓库不需要提交 182 KB 的 `P1.esch2`，给这一个模板文件即可复跑。
