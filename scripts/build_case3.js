// 案例 3 v2：USB / 电池双输入 → TPS2116 路径切换 → TPS63020 buck-boost 3.3V
// 依据：TPS2116 SLVSFG1A p10 真值表、p12 §7.6.1（MODE 接 VIN1、PR1 分压）
//       TPS63020 SLVS916I p4 引脚表、p14-16 §8.2.3 输出分压与 Table 4 外围
// 相对 v1 的变更：U2 由 TPS562201（VIN 最低 4.5V）换成 TPS63020（1.8~5.5V，单节锂电可用）；
//                去掉自举电容，改为 L1/L2 单电感；PR1 阈值从 2.0V 抬到 4.3V。
out = { log: [], routes: 0, errs: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now();
const mark = k => out.log.push(k + '@' + (Date.now() - T0));
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const DIR = 'E:\\Code\\case3_work\\';
const dev = u => ({ libraryType: '3', libraryUuid: LIB, uuid: u });
const D = {
  U1: '8592af79dc8f4a1d887640d6fd71120e',   // TPS2116DRLR
  U2: 'f143f9fd30b14615af82675219556c44',   // TPS63020DSJR  C15483
  L1: '9ad770c647414304b135073b417a7fed',   // 1.5uH 5A      C268339
  J1: 'a8ab073886ea4fd18b9f67493056e243',
  R56K: 'e38061e3a6d34c548586d3baede68704',  // 56.2k 1%
  R33K: '97d7e8d1eeb04a19aaa596d814eb2292',  // 33.2k 1%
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
for (const w of await eda.sch_PrimitiveWire.getAll()) { try { await eda.sch_PrimitiveWire.delete(w.getState_PrimitiveId()); } catch (e) {} await delay(15); }
await eda.sch_Document.save();
mark('cleared');

// 器件间距 ≥200，每脚只引 20 单位短线，端点挂同名网络标签
const PLACE = [
  ['J1', 'J1', 200, 420],
  ['C1', 'C10U', 420, 420],
  ['C2', 'C100N', 640, 420],
  ['C3', 'C22U', 860, 420],
  ['C4', 'C10U', 1080, 420],
  ['C5', 'C22U', 1300, 420],
  ['R3', 'R33K', 200, 260],
  ['R4', 'R10K', 420, 260],
  ['U1', 'U1', 680, 260],
  ['R5', 'R10K', 900, 260],
  ['C6', 'C22U', 1120, 260],
  ['C7', 'C100N', 1340, 260],
  ['U2', 'U2', 300, 100],
  ['L1', 'L1', 560, 100],
  ['R1', 'R56K', 820, 100],
  ['R2', 'R10K', 1040, 100],
  ['C8', 'C10U', 1260, 100]
];
const P = {}; const CENTER = {};
for (const [des, key, x, y] of PLACE) {
  let comp = null;
  try { comp = await eda.sch_PrimitiveComponent.create(dev(D[key]), x, y); }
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

function pinOf(ref) {
  const [des, key] = ref.split('.');
  const list = P[des] || [];
  let q = list.find(v => v.n === key) || list.find(v => v.nm === key);
  return q ? { des, x: q.x, y: q.y, ref } : null;
}

// U1.MODE 并 USB5V（手册 p12「connect MODE to VIN1」）
// U2: VIN(10/11)/VINA(1)/EN(12) 并 VOUT；L1(8/9)-L2(6/7) 跨单电感；PS/SYNC(13) 拉低；PG(14) 悬空打 ×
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
// U1 两个 VOUT 脚
const voutPins = (P.U1 || []).filter(q => q.nm === 'VOUT');
out.voutCount = voutPins.length;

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
    catch (e) { out.errs.push('label ' + name + ' ' + String((e && e.message) || e).slice(0, 40)); }
    await delay(20);
  }
}
// PG（14 脚）开漏未用：打不连接标记
const pgPin = (P.U2 || []).find(q => q.n === '14');
out.pgNc = false;
if (pgPin && pgPin.pid) {
  try { await eda.sch_PrimitivePin.modify(pgPin.pid, { noConnected: true }); out.pgNc = true; }
  catch (e) { out.errs.push('nc-pg ' + String((e && e.message) || e).slice(0, 60)); }
}
await eda.sch_Document.save();
await delay(1200);
mark('wired');

try { out.drc = (await eda.sch_Drc.check(true, false, true) || []).map(x => ({ rule: x.rule, type: x.type, n: (x.primitives || []).map(q => q.designator || q.name).slice(0, 6) })); } catch (e) { out.drcErr = String((e && e.message) || e).slice(0, 120); }
mark('erc');

try {
  const nf = await eda.sch_ManufactureData.getNetlistFile('case3_full', 'Protel2');
  const txt = await nf.text();
  out.netlistChars = txt.length;
  out.netlistSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case3_netlist.txt', nf);
  const i = txt.lastIndexOf('\n]\n');
  out.nets = txt.slice(i + 3).split(/\r?\n\)\r?\n/).map(b => b.replace(/[()]/g, '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)).filter(a => a.length > 1).map(a => a[0] + '{' + a.slice(1).map(s => s.split(' ')[0]).join(',') + '}');
} catch (e) { out.netErr = String((e && e.message) || e).slice(0, 140); }
mark('netlist');

try {
  const rr = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 80, minY: 0, maxX: 1500, maxY: 520 }, width: 3000, format: 'png' });
  if (rr && rr.ok) { out.pngBytes = rr.value.size; out.pngSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case3_full.png', rr.value); }
  else out.renderErr = JSON.stringify(rr && rr.error).slice(0, 200);
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 140); }
try {
  const rs = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 80, minY: 0, maxX: 1500, maxY: 520 }, width: 3000, format: 'svg' });
  if (rs && rs.ok) { out.svgBytes = rs.value.size; out.svgSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case3_full.svg', rs.value); }
  else out.svgErr = JSON.stringify(rs && rs.error).slice(0, 200);
} catch (e) { out.svgThrow = String((e && e.message) || e).slice(0, 140); }
mark('render');
return out;
