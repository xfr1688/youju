out = { log: [], collisions: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now();
const mark = k => out.log.push(k + '@' + (Date.now() - T0));
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const DIR = 'E:\\Code\\case2_work\\';
const D = {
  U1: 'b776d530620d47debdec45134a3ff8f9',
  U2: '8dfe556faa2c448889c3274338c2471a',
  U3: '8592af79dc8f4a1d887640d6fd71120e',
  L1: 'b0cac8d4252943829d1454461f7de831',
  J1: 'a8ab073886ea4fd18b9f67493056e243',
  R1: '97d7e8d1eeb04a19aaa596d814eb2292',
  R2: 'b948db94476e4027ac8953235755ec96',
  R3: '662e58c5c49749ea81d0f416822c557c',
  R4: 'e38061e3a6d34c548586d3baede68704',
  C10U: '80646d555bcf4558bdde69f7f0e5dc8d',
  C100N: '96b39256cc3f4d80bd3b503deb4f3328',
  C22U: '4eec3b6cb4fa4e0fb2f6a4d8b8aba7e9'
};
const dev = u => ({ libraryType: '3', libraryUuid: LIB, uuid: u });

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
await delay(1200);
for (const x of await eda.sch_PrimitiveComponent.getAll()) { try { await eda.sch_PrimitiveComponent.delete(x.getState_PrimitiveId()); } catch (e) {} }
for (const x of await eda.sch_PrimitiveWire.getAll()) { try { await eda.sch_PrimitiveWire.delete(x.getState_PrimitiveId()); } catch (e) {} }
await eda.sch_Document.save();
mark('cleared');

const PLAN = [
  ['U1', 'U1', 350, 600, 0],
  ['C1', 'C10U', 180, 700, 90],
  ['C2', 'C10U', 240, 700, 90],
  ['C3', 'C100N', 490, 560, 90],
  ['L1', 'L1', 470, 660, 90],
  ['C7', 'C22U', 550, 700, 90],
  ['C8', 'C22U', 610, 700, 90],
  ['R1', 'R1', 330, 500, 90],
  ['R2', 'R2', 330, 380, 90],
  ['C4', 'C10U', 880, 660, 90],
  ['C5', 'C10U', 960, 660, 90],
  ['C6', 'C100N', 700, 500, 90],
  ['U3', 'U3', 700, 600, 0],
  ['J1', 'J1', 700, 250, 90],
  ['U2', 'U2', 1100, 600, 0],
  ['C9', 'C10U', 1000, 760, 90],
  ['C10', 'C10U', 1230, 700, 90],
  ['R3', 'R3', 1050, 500, 90],
  ['R4', 'R4', 1050, 380, 90]
];
const P = {};
for (const [ref, key, x, y, rot] of PLAN) {
  const c = await eda.sch_PrimitiveComponent.create(dev(D[key]), x, y, undefined, rot, false, true, true);
  const id = c.getState_PrimitiveId();
  const cur = await eda.sch_PrimitiveComponent.get(id);
  await eda.sch_PrimitiveComponent.modify(id, { designator: ref, otherProperty: cur.getState_OtherProperty() });
  for (const q of await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id)) P[ref + '_' + q.pinNumber] = [Math.round(q.x), Math.round(q.y)];
}
out.pins = P;
mark('placed');

const R = [
  ['GND', 'Ground', [P.U1_1, [250, 610], [250, 490]]],
  ['SW', 'Power', [P.U1_2, [265, 600], [265, 520]]],
  ['5V', 'Power', [P.U1_3, [285, 590], [285, 550]]],
  ['VBST', 'Power', [P.U1_6, [450, 610], [450, 490]]],
  ['5V', 'Power', [P.U1_5, [435, 600], [435, 520]]],
  ['VFB', 'Power', [P.U1_4, [420, 590], [420, 550]]],

  ['5V', 'Power', [P.C1_1, [180, 735]]],
  ['GND', 'Ground', [P.C1_2, [180, 665]]],
  ['5V', 'Power', [P.C2_1, [240, 735]]],
  ['GND', 'Ground', [P.C2_2, [240, 665]]],

  ['VBST', 'Power', [P.C3_1, [490, 600]]],
  ['SW', 'Power', [P.C3_2, [490, 520]]],

  ['SW', 'Power', [P.L1_1, [470, 700]]],
  ['3V3', 'Power', [P.L1_2, [470, 620]]],

  ['3V3', 'Power', [P.C7_1, [550, 735]]],
  ['GND', 'Ground', [P.C7_2, [550, 665]]],
  ['3V3', 'Power', [P.C8_1, [610, 735]]],
  ['GND', 'Ground', [P.C8_2, [610, 665]]],

  ['3V3', 'Power', [P.R1_1, [330, 540]]],
  ['VFB', 'Power', [P.R1_2, [330, 465]]],
  ['VFB', 'Power', [P.R2_1, [330, 415]]],
  ['GND', 'Ground', [P.R2_2, [330, 345]]],

  ['3V3', 'Power', [P.C4_2, [880, 620]]],
  ['GND', 'Ground', [P.C4_1, [880, 700]]],
  ['1V8', 'Power', [P.C5_2, [960, 620]]],
  ['GND', 'Ground', [P.C5_1, [960, 700]]],
  ['VCCQ', 'Power', [P.C6_1, [700, 540]]],
  ['GND', 'Ground', [P.C6_2, [700, 460]]],

  ['GND', 'Ground', [P.U3_1, [585, 615], [585, 430]]],
  ['VCCQ', 'Power', [P.U3_2, [610, 605], [610, 470]]],
  ['3V3', 'Power', [P.U3_3, [630, 595], [630, 510]]],
  ['VCCQ_SEL', 'Power', [P.U3_4, [645, 585], [645, 550]]],
  ['5V', 'Power', [P.U3_5, [760, 585], [760, 550]]],
  ['1V8', 'Power', [P.U3_6, [775, 595], [775, 510]]],
  ['VCCQ', 'Power', [P.U3_7, [790, 605], [790, 470]]],
  ['ST', 'Power', [P.U3_8, [805, 615], [805, 430]]],

  ['ST', 'Power', [P.J1_1, [715, 290], [745, 290]]],
  ['5V', 'Power', [P.J1_2, [705, 320], [755, 320]]],
  ['VCCQ_SEL', 'Power', [P.J1_3, [695, 350], [765, 350]]],
  ['GND', 'Ground', [P.J1_4, [685, 380], [815, 380]]],

  ['3V3', 'Power', [P.U2_1, [1010, 625], [1010, 660]]],
  ['3V3', 'Power', [P.U2_5, [1030, 605], [1030, 585]]],
  ['1V8', 'Power', [P.U2_2, [1190, 625], [1190, 660]]],
  ['FB', 'Power', [P.U2_4, [1170, 605], [1170, 585]]],
  ['GND', 'Ground', [P.U2_3, [1060, 565], [1060, 540]]],
  ['GND', 'Ground', [P.U2_6, [1110, 565], [1110, 535]]],

  ['3V3', 'Power', [P.C9_2, [1000, 725]]],
  ['GND', 'Ground', [P.C9_1, [1000, 795]]],
  ['1V8', 'Power', [P.C10_2, [1230, 660]]],
  ['GND', 'Ground', [P.C10_1, [1230, 740]]],

  ['1V8', 'Power', [P.R3_1, [1020, 520], [1020, 545]]],
  ['FB', 'Power', [P.R3_2, [1050, 465]]],
  ['FB', 'Power', [P.R4_1, [1050, 415]]],
  ['GND', 'Ground', [P.R4_2, [1050, 345]]]
];
out.routeCount = R.length;

const segs = [];
R.forEach(([net, type, path]) => { for (let i = 1; i < path.length; i++) segs.push({ net, a: path[i - 1], b: path[i] }); });
for (let i = 0; i < segs.length; i++) {
  for (let j = i + 1; j < segs.length; j++) {
    const s = segs[i], t = segs[j];
    if (s.net === t.net) continue;
    const hs = s.a[1] === s.b[1], ht = t.a[1] === t.b[1];
    if (hs && ht) {
      if (s.a[1] === t.a[1]) {
        const lo = Math.max(Math.min(s.a[0], s.b[0]), Math.min(t.a[0], t.b[0]));
        const hi = Math.min(Math.max(s.a[0], s.b[0]), Math.max(t.a[0], t.b[0]));
        if (hi >= lo) out.collisions.push(s.net + '~' + t.net + ' 共线 y=' + s.a[1]);
      }
    } else if (!hs && !ht) {
      if (s.a[0] === t.a[0]) {
        const lo = Math.max(Math.min(s.a[1], s.b[1]), Math.min(t.a[1], t.b[1]));
        const hi = Math.min(Math.max(s.a[1], s.b[1]), Math.max(t.a[1], t.b[1]));
        if (hi >= lo) out.collisions.push(s.net + '~' + t.net + ' 共线 x=' + s.a[0]);
      }
    } else {
      const h = hs ? s : t, v = hs ? t : s;
      const y = h.a[1], x = v.a[0];
      if (Math.min(h.a[0], h.b[0]) <= x && x <= Math.max(h.a[0], h.b[0]) &&
          Math.min(v.a[1], v.b[1]) <= y && y <= Math.max(v.a[1], v.b[1])) {
        out.collisions.push(h.net + '~' + v.net + ' 交点(' + x + ',' + y + ')');
      }
    }
  }
}
mark('precheck');

for (const [net, type, path] of R) {
  const pts = [];
  for (let i = 0; i < path.length; i++) {
    if (i > 0) { const a = path[i - 1], b = path[i]; if (a[0] !== b[0] && a[1] !== b[1]) out.log.push('nonAxis ' + net); }
    pts.push(path[i][0], path[i][1]);
  }
  try { await eda.sch_PrimitiveWire.create([pts]); } catch (e) { out.log.push('wireERR ' + net + ' ' + String((e && e.message) || e).slice(0, 50)); }
  await delay(40);
}
await eda.sch_Document.save();
await delay(1000);
mark('wiresOnly');

for (const [net, type, path] of R) {
  const b = path[path.length - 1];
  try { await eda.sch_PrimitiveComponent.createNetFlag(type, net, b[0], b[1], 0, false); }
  catch (e) { out.log.push('flagERR ' + net + ' ' + String((e && e.message) || e).slice(0, 50)); }
  await delay(70);
}
await eda.sch_Document.save();
await delay(800);
mark('wired');

try { out.drc = (await eda.sch_Drc.check(true, false, true) || []).map(x => ({ rule: x.rule, type: x.type, n: (x.primitives || []).map(q => q.designator || q.name) })); } catch (e) { out.drcErr = String((e && e.message) || e).slice(0, 120); }
mark('erc');
try {
  const nf = await eda.sch_ManufactureData.getNetlistFile('case2_full', 'Protel2');
  const txt = await nf.text();
  out.netlistChars = txt.length;
  out.netlistSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case2_netlist.txt', nf);
  const i = txt.lastIndexOf('\n]\n');
  out.nets = txt.slice(i + 3).split(/\r?\n\)\r?\n/).map(b => b.replace(/[()]/g, '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)).filter(a => a.length > 1).map(a => a[0] + '{' + a.slice(1).map(s => s.split(' ')[0]).join(',') + '}');
} catch (e) { out.netErr = String((e && e.message) || e).slice(0, 140); }
mark('netlist');
try {
  const rr = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 140, minY: 215, maxX: 1275, maxY: 815 }, width: 2600, format: 'png' });
  if (rr && rr.ok) { out.pngBytes = rr.value.size; out.pngSaved = await eda.sys_FileSystem.saveFileToFileSystem(DIR + 'case2_full.png', rr.value); }
  else out.renderErr = JSON.stringify(rr && rr.error).slice(0, 200);
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 140); }
mark('render');
return out;