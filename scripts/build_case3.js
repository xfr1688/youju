// 案例 3 v5：模块化排版 —— 三模块各一实线框、框底居中标注、框高统一、器件竖直居中
// 依据：TPS2116 SLVSFG1A p10 真值表、p12 §7.6.1（MODE 接 VIN1、PR1 分压）
//       TPS63020 SLVS916I p4 引脚表、p14-16 §8.2.3 输出分压与 Table 4 外围
// 排版约束（本版新增）：
//   1) 一个功能模块 = 一个矩形框（fillColor none、lineWidth 2、实线）
//   2) 框按模块内所有引脚包围盒自动生成，PAD=80，底部预留 TITLE=55 的标题带
//   3) 三个框 TOP 取最大值、H 取最大值 → 顶边底边全齐、标题同一水平线
//   4) 框内器件按 YOFF 竖直居中，偏移量取 10 的整数倍（非栅格会触发 NETOBJECTONGRID）
//   5) 电感 90° 旋转，其余 0°；标签由引脚向器件外侧引出，避免文字压线
out = { log: [], routes: 0, errs: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now();
const mark = k => out.log.push(k + '@' + (Date.now() - T0));
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const DIR = 'E:\\Code\\case3_work\\';
const dev = u => ({ libraryType: '3', libraryUuid: LIB, uuid: u });
const D = {
  U1: '8592af79dc8f4a1d887640d6fd71120e',
  U2: 'f143f9fd30b14615af82675219556c44',
  L1: '9ad770c647414304b135073b417a7fed',
  J1: 'a8ab073886ea4fd18b9f67493056e243',
  R56K: 'e38061e3a6d34c548586d3baede68704',
  R33K: '97d7e8d1eeb04a19aaa596d814eb2292',
  R10K: 'b948db94476e4027ac8953235755ec96',
  C10U: '80646d555bcf4558bdde69f7f0e5dc8d',
  C100N: '96b39256cc3f4d80bd3b503deb4f3328',
  C22U: '4eec3b6cb4fa4e0fb2f6a4d8b8aba7e9'
};

let p = null;
for (let i = 0; i < 25; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) {}
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page.length) break;
  p = null; await delay(800);
}
if (!p) { out.fail = 'no page'; return out; }
const pg = p.data[0].schematic.page[0];
out.projectId = p.uuid; out.schematicName = p.data[0].schematic.name; out.pageName = pg.name;
await eda.dmt_EditorControl.openDocument(pg.uuid);
await delay(1500);

for (const c of await eda.sch_PrimitiveComponent.getAll()) { try { await eda.sch_PrimitiveComponent.delete(c.getState_PrimitiveId()); } catch (e) {} await delay(25); }
for (const w of await eda.sch_PrimitiveWire.getAll()) { try { await eda.sch_PrimitiveWire.delete(w.getState_PrimitiveId()); } catch (e) {} await delay(12); }
for (const r of (await eda.sch_PrimitiveRectangle.getAll()) || []) { try { await eda.sch_PrimitiveRectangle.delete(r.getState_PrimitiveId()); } catch (e) {} }
for (const t of (await eda.sch_PrimitiveText.getAll()) || []) { try { await eda.sch_PrimitiveText.delete(t.getState_PrimitiveId()); } catch (e) {} }
await eda.sch_Document.save();
mark('cleared');

// ---------- 摆件（模块内网格；无源件 0°，电感 90°） ----------
const PLACE = [
  ['J1', 'J1', 240, 480, 0],
  ['C1', 'C10U', 440, 480, 0],
  ['C4', 'C10U', 240, 320, 0],
  ['C2', 'C100N', 440, 320, 0],

  ['R3', 'R33K', 710, 500, 0],
  ['R4', 'R10K', 710, 370, 0],
  ['U1', 'U1', 940, 410, 0],
  ['C3', 'C22U', 940, 265, 0],
  ['R5', 'R10K', 1100, 470, 0],

  ['L1', 'L1', 1350, 420, 90],
  ['C5', 'C22U', 1500, 555, 0],
  ['C6', 'C22U', 1620, 555, 0],
  ['U2', 'U2', 1650, 410, 0],
  ['C7', 'C100N', 1500, 270, 0],
  ['C8', 'C10U', 1620, 270, 0],
  ['R1', 'R56K', 1900, 500, 0],
  ['R2', 'R10K', 1900, 370, 0]
];
const P = {}; const CENTER = {};
// 竖直居中偏移，必须是 10 的整数倍，否则引脚落不到栅格上（NETOBJECTONGRID warn）
const YOFF = { J1: -30, C1: -30, C4: -30, C2: -30, R3: 40, R4: 40, U1: 40, C3: 40, R5: 40 };
for (const [des, key, x, y0, rot] of PLACE) {
  const y = y0 + (YOFF[des] || 0);
  let comp = null;
  try { comp = await eda.sch_PrimitiveComponent.create(dev(D[key]), x, y, undefined, rot, false, true, true); }
  catch (e) { out.errs.push('place ' + des); }
  const cid = comp && (comp.getState_PrimitiveId ? comp.getState_PrimitiveId() : comp.primitiveId);
  if (!cid) { out.errs.push('no id ' + des); continue; }
  try { await eda.sch_PrimitiveComponent.modify(cid, { designator: des }); } catch (e) { out.errs.push('des ' + des); }
  await delay(240);
  let pins = [];
  try { pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(cid); } catch (e) {}
  P[des] = pins.map(q => ({ n: String(q.pinNumber), nm: String(q.pinName || '').trim(), x: q.x, y: q.y, pid: q.primitiveId }));
  CENTER[des] = { x, y };
}
mark('placed');
out.devicePins = Object.keys(P).reduce((a, k) => { a[k] = P[k].length; return a; }, {});
if (out.errs.length) { out.fail = 'place-stage'; return out; }

// ---------- 模块框：按引脚包围盒自动生成，框高统一 ----------
const MODS = [
  { label: '输入接口与滤波', items: ['J1', 'C1', 'C4', 'C2'] },
  { label: '电源路径切换 TPS2116', items: ['R3', 'R4', 'U1', 'C3', 'R5'] },
  { label: '3.3V 升降压 TPS63020', items: ['L1', 'C5', 'C6', 'U2', 'C7', 'C8', 'R1', 'R2'] }
];
const PAD = 80, TITLE = 55;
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
    w: Math.round((maxX - minX + PAD * 2) / 5) * 5,
    bottom: Math.round((minY - PAD - TITLE) / 5) * 5,
    top: Math.round((maxY + PAD) / 5) * 5
  });
}
const TOP = Math.max.apply(null, geo.map(g => g.top));
const H = Math.max.apply(null, geo.map(g => g.top - g.bottom));
const BOTTOM = TOP - H;
out.boxes = [];
for (const g of geo) {
  const h = H;
  try {
    await eda.sch_PrimitiveRectangle.create(g.x, TOP, g.w, h, 0, 0, '#000000', 'none', 2, null, null, null);
    out.boxes.push({ label: g.label, x: g.x, top: TOP, w: g.w, h, bottom: BOTTOM });
  } catch (e) { out.errs.push('rect ' + String((e && e.message) || e).slice(0, 50)); }
  await delay(120);
  const fs = 34;
  try {
    await eda.sch_PrimitiveText.create(g.x + Math.round(g.w / 2), BOTTOM + Math.round(TITLE / 2) - 14, g.label, 0, null, null, fs, true, false, false, 5);
  } catch (e) { out.errs.push('text ' + String((e && e.message) || e).slice(0, 50)); }
  await delay(120);
}
mark('boxes');

function pinOf(ref) {
  const [des, key] = ref.split('.');
  const list = P[des] || [];
  let q = list.find(v => v.n === key) || list.find(v => v.nm === key);
  return q ? { des, x: q.x, y: q.y, ref } : null;
}

const NETS = [
  ['USB5V', 'Power', ['J1.1', 'U1.VIN1', 'U1.MODE', 'R3.1', 'C1.1', 'C2.1']],
  ['VBAT', 'Power', ['J1.3', 'U1.VIN2', 'C4.1']],
  ['VOUT', 'Power', ['U1.VOUT', 'C3.1', 'C7.1', 'U2.10', 'U2.11', 'U2.1', 'U2.12']],
  ['PR1', 'Power', ['U1.PR1', 'R3.2', 'R4.1']],
  ['ST', 'Power', ['U1.ST', 'R5.2']],
  ['SW', 'Power', ['U2.8', 'U2.9', 'L1.1']],
  ['LX2', 'Power', ['U2.6', 'U2.7', 'L1.2']],
  ['3V3', 'Power', ['U2.4', 'U2.5', 'R1.1', 'R5.1', 'C5.1', 'C6.1', 'C8.1']],
  ['VFB', 'Power', ['U2.3', 'R1.2', 'R2.1']],
  ['GND', 'Ground', ['U1.GND', 'J1.2', 'J1.4', 'C1.2', 'C2.2', 'C3.2', 'C4.2', 'C7.2', 'U2.2', 'U2.15', 'U2.13', 'R2.2', 'R4.2', 'C5.2', 'C6.2', 'C8.2']]
];

const voutPins = (P.U1 || []).filter(q => q.nm === 'VOUT');
const snap = v => Math.round(v / 5) * 5;
for (let ni = 0; ni < NETS.length; ni++) {
  const [name, type, refs] = NETS[ni];
  const pts = [];
  for (const r of refs) { const q = pinOf(r); if (!q) { out.errs.push('pin-miss ' + r); continue; } pts.push(q); }
  if (name === 'VOUT' && voutPins.length > 1) {
    for (const q of voutPins) if (!pts.some(o => Math.abs(o.x - q.x) < 0.5 && Math.abs(o.y - q.y) < 0.5)) pts.push({ des: 'U1', x: q.x, y: q.y, ref: 'U1.VOUT#' + q.n });
  }
  for (const q of pts) {
    const dir = q.x >= (CENTER[q.des] || { x: q.x }).x ? 1 : -1;
    const ox = snap(q.x + dir * 20);
    try { await eda.sch_PrimitiveWire.create([q.x, q.y, ox, q.y]); out.routes++; } catch (e) { out.errs.push('wire ' + name); }
    await delay(12);
    try { await eda.sch_PrimitiveAttribute.createNetLabel(ox, q.y, name); out.labels = (out.labels || 0) + 1; }
    catch (e) { out.errs.push('label ' + name); }
    await delay(20);
  }
}
const pgPin = (P.U2 || []).find(q => q.n === '14');
out.pgNc = false;
if (pgPin && pgPin.pid) {
  try { await eda.sch_PrimitivePin.modify(pgPin.pid, { noConnected: true }); out.pgNc = true; }
  catch (e) { out.errs.push('nc-pg'); }
}
await eda.sch_Document.save();
await delay(1200);
mark('wired');

try { out.drc = (await eda.sch_Drc.check(true, false, true) || []).map(x => ({ rule: x.rule, type: x.type })); } catch (e) { out.drcErr = String((e && e.message) || e).slice(0, 120); }
mark('erc');

try {
  const nf = await eda.sch_ManufactureData.getNetlistFile('case3_full', 'Protel2');
  const txt = await nf.text();
  out.netlistChars = txt.length;
  out.netlistSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case3_netlist.txt', nf);
} catch (e) { out.netErr = String((e && e.message) || e).slice(0, 140); }
mark('netlist');

try {
  const rr = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 100, minY: 85, maxX: 2110, maxY: 700 }, width: 3600, format: 'png' });
  if (rr && rr.ok) { out.pngBytes = rr.value.size; out.pngSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case3_full.png', rr.value); }
  else out.renderErr = JSON.stringify(rr && rr.error).slice(0, 200);
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 140); }
mark('render');
return out;
