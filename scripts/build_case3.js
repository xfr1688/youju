// 案例 3：USB / 电池双输入电源路径管理 + 3.3V 降压
// 依据：TPS2116 手册 p10 真值表、p12 §7.6.1（MODE 接 VIN1、PR1 分压）、p13 §7.6.1.2
out = { log: [], routes: 0, errs: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now();
const mark = k => out.log.push(k + '@' + (Date.now() - T0));
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const DIR = 'E:\\Code\\case3_work\\';
const dev = u => ({ libraryType: '3', libraryUuid: LIB, uuid: u });
const D = {
  U1: '8592af79dc8f4a1d887640d6fd71120e',
  U2: 'b776d530620d47debdec45134a3ff8f9',
  L1: 'b0cac8d4252943829d1454461f7de831',
  J1: 'a8ab073886ea4fd18b9f67493056e243',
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
for (const w of await eda.sch_PrimitiveWire.getAll()) { try { await eda.sch_PrimitiveWire.delete(w.getState_PrimitiveId()); } catch (e) {} await delay(15); }
await eda.sch_Document.save();
mark('cleared');

// 摆件：位号显式指定，避免自动编号错位
const PLACE = [
  ['J1', 'J1', 200, 380],
  ['C1', 'C10U', 420, 380],
  ['C2', 'C100N', 620, 380],
  ['C3', 'C22U', 820, 380],
  ['C4', 'C10U', 1020, 380],
  ['R3', 'R10K', 200, 220],
  ['R4', 'R10K', 400, 220],
  ['U1', 'U1', 660, 220],
  ['C5', 'C100N', 900, 220],
  ['R5', 'R10K', 1100, 220],
  ['U2', 'U2', 300, 80],
  ['L1', 'L1', 560, 80],
  ['R1', 'R33K', 820, 80],
  ['R2', 'R10K', 1020, 80],
  ['C6', 'C22U', 1220, 80],
  ['C7', 'C10U', 1420, 80]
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
  P[des] = pins.map(q => ({ n: String(q.pinNumber), nm: String(q.pinName || '').trim(), x: q.x, y: q.y }));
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

// MODE 接 VIN1（手册 p12），故 MODE 并入 USB5V
const NETS = [
  ['USB5V', 'Power', ['J1.1', 'U1.VIN1', 'U1.MODE', 'R3.1', 'C1.1', 'C2.1']],
  ['VBAT', 'Power', ['J1.3', 'U1.VIN2', 'C4.1']],
  ['VOUT', 'Power', ['U1.VOUT', 'C3.1', 'U2.VIN', 'U2.EN']],
  ['PR1', 'Power', ['U1.PR1', 'R3.2', 'R4.1']],
  ['ST', 'Power', ['U1.ST', 'R5.2']],
  ['SW', 'Power', ['U2.SW', 'L1.1']],
  ['3V3', 'Power', ['L1.2', 'R1.1', 'C6.1', 'C7.1', 'R5.1']],
  ['VFB', 'Power', ['U2.VFB', 'R1.2', 'R2.1']],
  ['VBST', 'Power', ['U2.VBST', 'C5.1']],
  ['GND', 'Ground', ['U1.GND', 'J1.2', 'J1.4', 'C1.2', 'C2.2', 'C3.2', 'C4.2', 'U2.GND', 'R2.2', 'R4.2', 'C5.2', 'C6.2', 'C7.2']]
];
// U1 有 2 个 VOUT 脚，第二个也并入 VOUT
const voutPins = (P.U1 || []).filter(q => q.nm === 'VOUT');
out.voutCount = voutPins.length;

// 布线：每个脚引 20 单位短线到外侧，线端挂同名网络标签（同名自动连通，无长线、无交叉）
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
  const rr = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 80, minY: 0, maxX: 1560, maxY: 460 }, width: 3000, format: 'png' });
  if (rr && rr.ok) { out.pngBytes = rr.value.size; out.pngSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case3_full.png', rr.value); }
  else out.renderErr = JSON.stringify(rr && rr.error).slice(0, 200);
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 140); }
mark('render');
return out;
