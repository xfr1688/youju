// 案例 1 v4：模块化排版 —— 整幅一个实线框 + 框底居中标注 + 网络标签连接
// 器件：AMS1117-3.3（SOT-223）、C1 10uF 输入、C2 22uF + C3 100nF 输出、R1 100R + R2 220R 假负载
// 排版规则与案例 3 一致；案例 1 只有一个功能电路，故整幅一框（拆多框必定空瑁）
// 注意：钽电容 C2（CA45A）符号 pin1 为正极，正极必须接高电位 3V3
out = { log: [], routes: 0, labels: 0, errs: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now();
const mark = k => out.log.push(k + '@' + (Date.now() - T0));
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const DIR = 'E:\\Code\\youju_run\\';
const dev = u => ({ libraryType: '3', libraryUuid: LIB, uuid: u });
const D = {
  U1: '9f9c6cb41c7449fd8acf96aceed2661a',   // AMS1117-3.3
  C10U: '80646d555bcf4558bdde69f7f0e5dc8d',
  C22U: 'aacaf62bb4a648f2a2b49a0f56812b38',
  C100N: '96b39256cc3f4d80bd3b503deb4f3328',
  R100: '5303080f43d74b41ae76fc5142aa97e5',
  R220: '5838c5089bf2441c9c491337f593e7a2'
};

let p = null;
for (let i = 0; i < 30; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) {}
  if (p && p.data && p.data.length && p.data[0].schematic) break;
  p = null; await delay(1000);
}
if (!p) { out.fail = 'no page'; return out; }
const pg = p.data[0].schematic.page[0];
out.projectId = p.uuid; out.schematicName = p.data[0].schematic.name; out.pageName = pg.name;
await eda.dmt_EditorControl.openDocument(pg.uuid);
await delay(1500);

for (const c of await eda.sch_PrimitiveComponent.getAll()) { try { await eda.sch_PrimitiveComponent.delete(c.getState_PrimitiveId()); } catch (e) {} await delay(30); }
for (const w of await eda.sch_PrimitiveWire.getAll()) { try { await eda.sch_PrimitiveWire.delete(w.getState_PrimitiveId()); } catch (e) {} await delay(15); }
for (const r of (await eda.sch_PrimitiveRectangle.getAll()) || []) { try { await eda.sch_PrimitiveRectangle.delete(r.getState_PrimitiveId()); } catch (e) {} }
for (const t of (await eda.sch_PrimitiveText.getAll()) || []) { try { await eda.sch_PrimitiveText.delete(t.getState_PrimitiveId()); } catch (e) {} }
await eda.sch_Document.save();
mark('cleared');

// 摆件：输入 / 稳压 / 输出 三列
const PLACE = [
  ['C1', 'C10U', 260, 470, 0],
  ['U1', 'U1', 560, 470, 0],
  ['C2', 'C22U', 960, 500, 0],
  ['C3', 'C100N', 1130, 500, 0],
  ['R1', 'R100', 960, 370, 0],
  ['R2', 'R220', 1130, 370, 0]
];
const P = {}; const CENTER = {};
for (const [des, key, x, y, rot] of PLACE) {
  let comp = null;
  try { comp = await eda.sch_PrimitiveComponent.create(dev(D[key]), x, y, undefined, rot, false, true, true); }
  catch (e) { out.errs.push('place ' + des); }
  const cid = comp && (comp.getState_PrimitiveId ? comp.getState_PrimitiveId() : comp.primitiveId);
  if (!cid) { out.errs.push('no id ' + des); continue; }
  try { await eda.sch_PrimitiveComponent.modify(cid, { designator: des }); } catch (e) { out.errs.push('des ' + des); }
  await delay(260);
  let pins = [];
  try { pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(cid); } catch (e) {}
  P[des] = pins.map(q => ({ n: String(q.pinNumber), nm: String(q.pinName || '').trim(), x: q.x, y: q.y, pid: q.primitiveId }));
  CENTER[des] = { x, y };
}
mark('placed');
out.pinsSeen = Object.keys(P).reduce((a, k) => { a[k] = P[k].map(q => q.n + ':' + q.nm).join('|'); return a; }, {});
if (out.errs.length) { out.fail = 'place-stage'; return out; }

// ---------- 模块框 ----------
// 案例 1 只有一个功能电路：整幅一个模块框，内部左→右为 输入 / 稳压 / 输出
const MODS = [
  { label: 'AMS1117-3.3V LDO 电源（6 器件 / 4 网络）', items: ['C1', 'U1', 'C2', 'C3', 'R1', 'R2'] }
];
const PAD = 90, TITLE = 65;
const geo = [];
for (const m of MODS) {
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const d of m.items) for (const q of (P[d] || [])) {
    if (q.x < minX) minX = q.x; if (q.x > maxX) maxX = q.x;
    if (q.y < minY) minY = q.y; if (q.y > maxY) maxY = q.y;
  }
  if (minX > maxX) continue;
  geo.push({
    label: m.label,
    x: Math.round((minX - PAD) / 5) * 5,
    w: Math.round(Math.max(maxX - minX + PAD * 2, 380) / 5) * 5,
    bottom: Math.round((minY - PAD - TITLE) / 5) * 5,
    top: Math.round((maxY + PAD) / 5) * 5
  });
}
const TOP = Math.max.apply(null, geo.map(g => g.top));
const H = Math.max.apply(null, geo.map(g => g.top - g.bottom));
const BOTTOM = TOP - H;
out.boxes = [];
for (const g of geo) {
  try {
    await eda.sch_PrimitiveRectangle.create(g.x, TOP, g.w, H, 0, 0, '#000000', 'none', 2, null, null, null);
    out.boxes.push({ label: g.label, x: g.x, top: TOP, w: g.w, h: H, bottom: BOTTOM });
  } catch (e) { out.errs.push('rect ' + String((e && e.message) || e).slice(0, 50)); }
  await delay(120);
  const fs = Math.max(22, Math.min(34, Math.floor(g.w / (g.label.length * 1.25))));
  try {
    await eda.sch_PrimitiveText.create(g.x + Math.round(g.w / 2), BOTTOM + Math.round(TITLE / 2) - 14, g.label, 0, null, null, fs, true, false, false, 5);
  } catch (e) { out.errs.push('text ' + String((e && e.message) || e).slice(0, 50)); }
  await delay(120);
}
mark('boxes');

// ---------- 网络 ----------
function pinOf(ref) {
  const [des, key] = ref.split('.');
  const list = P[des] || [];
  let q = list.find(v => v.n === key) || list.find(v => v.nm === key);
  if (!q) q = list.find(v => v.nm.toUpperCase().indexOf(key.toUpperCase()) === 0);
  return q ? { des, x: q.x, y: q.y, ref } : null;
}
const NETS = [
  ['VIN', 'Power', ['C1.1', 'U1.VIN']],
  ['3V3', 'Power', ['U1.VOUT', 'U1.4', 'C2.1', 'C3.1', 'R1.1']],
  ['MID', 'Power', ['R1.2', 'R2.1']],
  ['GND', 'Ground', ['C1.2', 'U1.GND', 'C2.2', 'C3.2', 'R2.2']]
];
// U1 若有两个 GND / OUT 脚，补齐
for (const nm of ['GND', 'OUT', 'IN']) {
  const extra = (P.U1 || []).filter(q => q.nm === nm);
  out['u1_' + nm] = extra.map(q => q.n).join(',');
}
const snap = v => Math.round(v / 5) * 5;
for (const [name, type, refs] of NETS) {
  const pts = [];
  for (const r of refs) { const q = pinOf(r); if (!q) { out.errs.push('pin-miss ' + r); continue; } pts.push(q); }
  for (const q of pts) {
    const dir = q.x >= (CENTER[q.des] || { x: q.x }).x ? 1 : -1;
    const ox = snap(q.x + dir * 20);
    try { await eda.sch_PrimitiveWire.create([q.x, q.y, ox, q.y]); out.routes++; } catch (e) { out.errs.push('wire ' + name); }
    await delay(15);
    try { await eda.sch_PrimitiveAttribute.createNetLabel(ox, q.y, name); out.labels++; }
    catch (e) { out.errs.push('label ' + name); }
    await delay(25);
  }
}
await eda.sch_Document.save();
await delay(1200);
mark('wired');

try { out.drc = (await eda.sch_Drc.check(true, false, true) || []).map(x => ({ rule: x.rule, type: x.type })); } catch (e) { out.drcErr = String((e && e.message) || e).slice(0, 120); }
try { out.drcPassed = await eda.sch_Drc.check(true, false, false); } catch (e) { out.drcPassed = false; }
mark('erc');

try {
  const nf = await eda.sch_ManufactureData.getNetlistFile('case1_v3', 'Protel2');
  const txt = await nf.text();
  out.netlistBytes = txt.length; out.netlistChars = txt.length;
  out.netlistSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'netlist.txt', nf);
} catch (e) { out.netErr = String((e && e.message) || e).slice(0, 140); }
mark('netlist');

try {
  const rr = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 100, minY: 180, maxX: 1330, maxY: 640 }, width: 2600, format: 'png' });
  if (rr && rr.ok) { out.pngBytes = rr.value.size; out.pngSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case1.png', rr.value); }
  else out.renderErr = JSON.stringify(rr && rr.error).slice(0, 200);
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 140); }

try {
  const rs = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 100, minY: 180, maxX: 1330, maxY: 640 }, width: 2600, format: 'svg' });
  if (rs && rs.ok) { out.renderSize = rs.value.size; out.svgSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case1.svg', rs.value); }
  else out.svgErr = JSON.stringify(rs && rs.error).slice(0, 200);
} catch (e) { out.svgThrow = String((e && e.message) || e).slice(0, 140); }
mark('render');
return out;
