// 案例 2 排版收尾：电源链一整框 + 座子一整框，各自框底居中标题
// 说明：案例 2 的 83 条走线是按坐标硬编码的固定路径（非标签法），
//      三个功能簇在 x 方向交错（R5/R6 夹在组间），拆三框必然重叠，故按“电源链 / 座子”两块处理。
// 将来若改用网络标签法重写案例 2 布线层，即可拆成 5V降压 / VCCQ切换 / 1.8V LDO 三框。
out = { errs: [], boxes: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
let p = null;
for (let i = 0; i < 30; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) {}
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page.length) break;
  p = null; await delay(1000);
}
if (!p) { out.fail = 'no page'; return out; }
const pg = p.data[0].schematic.page[0];
out.projectId = p.uuid; out.schematicName = p.data[0].schematic.name; out.pageName = pg.name;
await eda.dmt_EditorControl.openDocument(pg.uuid);
await delay(1500);

// 清掉上次画的框与标题，避免叠加
for (const r of (await eda.sch_PrimitiveRectangle.getAll()) || []) { try { await eda.sch_PrimitiveRectangle.delete(r.getState_PrimitiveId()); } catch (e) {} }
for (const t of (await eda.sch_PrimitiveText.getAll()) || []) { try { await eda.sch_PrimitiveText.delete(t.getState_PrimitiveId()); } catch (e) {} }
await delay(300);

const DIR = 'E:\\Code\\case2_work\\';
const PAD = 70, TITLE = 70;
// [标题, 内容 x 范围, 内容 y 范围]
const ZONES = [
  { label: 'eMMC153 编程器 · 电源链（21 器件 / 12 网络）', x0: 160, x1: 1250, y0: 250, y1: 810 },
  { label: 'eMMC153 座子（159 脚）', x0: 20, x1: 260, y0: -1160, y1: -320 }
];

for (const z of ZONES) {
  const x = Math.round((z.x0 - PAD) / 5) * 5;
  const w = Math.round((z.x1 - z.x0 + PAD * 2) / 5) * 5;
  const top = Math.round((z.y1 + PAD) / 5) * 5;
  const bottom = Math.round((z.y0 - PAD - TITLE) / 5) * 5;
  const h = top - bottom;
  try {
    await eda.sch_PrimitiveRectangle.create(x, top, w, h, 0, 0, '#000000', 'none', 2, null, null, null);
    out.boxes.push({ label: z.label, x, top, w, h, bottom });
  } catch (e) { out.errs.push('rect ' + String((e && e.message) || e).slice(0, 60)); }
  await delay(150);
  // 字号按框宽自适应，系数 1.1 保证中文标题不溢出框
  const fs = Math.max(14, Math.min(40, Math.floor(w / (z.label.length * 1.1))));
  try {
    await eda.sch_PrimitiveText.create(x + Math.round(w / 2), bottom + Math.round(TITLE / 2) - 18, z.label, 0, null, null, fs, true, false, false, 5);
  } catch (e) { out.errs.push('text ' + String((e && e.message) || e).slice(0, 60)); }
  await delay(150);
}
await eda.sch_Document.save();
await delay(800);

// 电源链
try {
  const rr = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 60, minY: 30, maxX: 1350, maxY: 920 }, width: 3000, format: 'png' });
  if (rr && rr.ok) { out.chainBytes = rr.value.size; out.chainSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case2_full.png', rr.value); }
  else out.chainErr = JSON.stringify(rr && rr.error).slice(0, 160);
} catch (e) { out.chainThrow = String(e).slice(0, 140); }

// 座子
try {
  const rs = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: -110, minY: -1300, maxX: 400, maxY: -200 }, width: 1400, format: 'png' });
  if (rs && rs.ok) { out.seatBytes = rs.value.size; out.seatSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case2_seat_nc.png', rs.value); }
  else out.seatErr = JSON.stringify(rs && rs.error).slice(0, 160);
} catch (e) { out.seatThrow = String(e).slice(0, 140); }

try { out.drc = (await eda.sch_Drc.check(true, false, true) || []).length; } catch (e) { out.drcErr = String(e).slice(0, 80); }
return out;
