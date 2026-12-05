out = { log: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now();
const mark = k => out.log.push(k + '@' + (Date.now() - T0));
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const DIR = 'E:\\Code\\case2_work\\';
const C100N = '96b39256cc3f4d80bd3b503deb4f3328';

let p = null;
for (let i = 0; i < 20; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) {}
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page.length) break;
  p = null; await delay(700);
}
if (!p) { out.fail = 'no page'; return out; }
const pg = p.data[0].schematic.page[0];
out.projectId = p.uuid; out.schematicName = p.data[0].schematic.name; out.pageName = pg.name;
await eda.dmt_EditorControl.openDocument(pg.uuid);
await delay(1800);

// 1) 找座子并取有效脚
let seatId = null, seatPins = [];
for (const c of await eda.sch_PrimitiveComponent.getAll()) {
  const id = c.getState_PrimitiveId();
  let pins = [];
  try { pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id); } catch (e) {}
  if (pins.length > 100) { seatId = id; seatPins = pins; break; }
}
if (!seatId) { out.fail = 'seat not found'; return out; }
out.seatPins = seatPins.length;

const NETMAP = { VCC: '3V3', VCCQ: 'VCCQ', VSS: 'GND', VSSQ: 'GND', VDDI: 'VDDI' };
const routes = [];
const detail = [];
for (const q of seatPins) {
  const nm = String(q.pinName || '').trim();
  if (!NETMAP[nm]) continue;
  const x = Math.round(q.x), y = Math.round(q.y);
  const left = x < 185;
  const xe = left ? x - 40 : x + 40;
  routes.push([NETMAP[nm], NETMAP[nm] === 'GND' ? 'Ground' : 'Power', [[x, y], [xe, y]]]);
  detail.push({ pin: q.pinNumber, name: nm, net: NETMAP[nm], x, y, xe });
}
out.routes = routes.length;
out.detail = detail;

// 2) VDDI 落一颗 0603 陶瓷电容（TCC0603X7R105K100CT，1uF X7R，与其余 0603 同封装）
const capDev = '5d1dbea7e889421c90c07484fc5249cb';
const capName = 'TCC0603X7R105K100CT';
out.vddiCap = capName;

const cc = await eda.sch_PrimitiveComponent.create({ libraryType: '3', libraryUuid: LIB, uuid: capDev }, 40, -645, undefined, 90, false, true, true);
const ccId = cc.getState_PrimitiveId();
const ccCur = await eda.sch_PrimitiveComponent.get(ccId);
await eda.sch_PrimitiveComponent.modify(ccId, { designator: 'C11', otherProperty: ccCur.getState_OtherProperty() });
const ccPins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(ccId);
const cp = {};
for (const q of ccPins) cp[q.pinNumber] = [Math.round(q.x), Math.round(q.y)];
out.c11 = cp;
routes.push(['VDDI', 'Power', [cp['1'], [40, -605]]]);
routes.push(['GND', 'Ground', [cp['2'], [40, -685]]]);
mark('placed');

// 3) 碰撞预检 + 画线
const segs = [];
routes.forEach(r => { const path = r[2]; for (let i = 1; i < path.length; i++) segs.push({ net: r[0], a: path[i - 1], b: path[i] }); });
for (let i = 0; i < segs.length; i++) {
  for (let j = i + 1; j < segs.length; j++) {
    const s = segs[i], t = segs[j];
    if (s.net === t.net) continue;
    const hs = s.a[1] === s.b[1], ht = t.a[1] === t.b[1];
    if (hs && ht && s.a[1] === t.a[1]) {
      const lo = Math.max(Math.min(s.a[0], s.b[0]), Math.min(t.a[0], t.b[0]));
      const hi = Math.min(Math.max(s.a[0], s.b[0]), Math.max(t.a[0], t.b[0]));
      if (hi >= lo) out.log.push('共线 ' + s.net + '~' + t.net + ' y=' + s.a[1]);
    } else if (!hs && !ht && s.a[0] === t.a[0]) {
      const lo = Math.max(Math.min(s.a[1], s.b[1]), Math.min(t.a[1], t.b[1]));
      const hi = Math.min(Math.max(s.a[1], s.b[1]), Math.max(t.a[1], t.b[1]));
      if (hi >= lo) out.log.push('共线 ' + s.net + '~' + t.net + ' x=' + s.a[0]);
    }
  }
}

for (const [net, type, path] of routes) {
  const pts = [];
  for (const pt of path) pts.push(pt[0], pt[1]);
  try { await eda.sch_PrimitiveWire.create([pts]); } catch (e) { out.log.push('wireERR ' + net + ' ' + String((e && e.message) || e).slice(0, 60)); }
  await delay(30);
}
await eda.sch_Document.save();
await delay(800);
mark('wired');

for (const [net, type, path] of routes) {
  const b = path[path.length - 1];
  try { await eda.sch_PrimitiveComponent.createNetFlag(type, net, b[0], b[1], 0, false); } catch (e) { out.log.push('flagERR ' + net + ' ' + String((e && e.message) || e).slice(0, 60)); }
  await delay(60);
}
await eda.sch_Document.save();
await delay(600);
mark('flagged');

try { out.drc = (await eda.sch_Drc.check(true, false, true) || []).map(x => ({ rule: x.rule, type: x.type, n: (x.primitives || []).length })); } catch (e) { out.drcErr = String((e && e.message) || e).slice(0, 120); }
mark('erc');

try {
  const nf = await eda.sch_ManufactureData.getNetlistFile('case2_seat', 'Protel2');
  const txt = await nf.text();
  out.netlistChars = txt.length;
  out.netlistSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case2_seat_netlist.txt', nf);
  const i = txt.lastIndexOf('\n]\n');
  out.nets = txt.slice(i + 3).split(/\r?\n\)\r?\n/).map(b => b.replace(/[()]/g, '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)).filter(a => a.length > 1).map(a => a[0] + '{' + a.slice(1).map(s => s.split(' ')[0]).join(',') + '}');
} catch (e) { out.netErr = String((e && e.message) || e).slice(0, 140); }
mark('netlist');

try {
  const rr = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 0, minY: -1180, maxX: 480, maxY: -260 }, width: 1500, format: 'png' });
  if (rr && rr.ok) { out.pngBytes = rr.value.size; out.pngSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case2_seat.png', rr.value); }
  else out.renderErr = JSON.stringify(rr && rr.error).slice(0, 200);
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 140); }
mark('render');
return out;
