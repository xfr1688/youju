// 案例 1：6 器件 LDO 3.3V 闭环（输入 10µF → AMS1117-3.3 → 输出 10µF+100nF → 监测分压）
// 前置：lceda-pro open --path <工程>.eprj3 --headless true，再 invoke 执行本脚本。
out = {};
delay = ms => new Promise(r => setTimeout(r, ms));
LIB = '0819f05c4eef4c71ace90d822a990e87';
P10U  = { libraryType: '3', libraryUuid: LIB, uuid: '80646d555bcf4558bdde69f7f0e5dc8d' };
P100N = { libraryType: '3', libraryUuid: LIB, uuid: '96b39256cc3f4d80bd3b503deb4f3328' };
P1K   = { libraryType: '3', libraryUuid: LIB, uuid: '18db11499a04403ba8c98e2f7a687fbc' };
P10K  = { libraryType: '3', libraryUuid: LIB, uuid: 'b948db94476e4027ac8953235755ec96' };
PAMS  = { libraryType: '3', libraryUuid: LIB, uuid: '9f9c6cb41c7449fd8acf96aceed2661a' };

p = null;
for (i = 0; i < 12; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) { out.infoErr = String(e.message || e).slice(0, 150); }
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page && p.data[0].schematic.page.length) break;
  await delay(1500);
}
if (!p || !p.data || !p.data.length) { out.fail = 'document tree not ready'; return out; }
out.pageUuid = p.data[0].schematic.page[0].uuid;
out.tabId = await eda.dmt_EditorControl.openDocument(out.pageUuid);
await delay(2000);

oldC = await eda.sch_PrimitiveComponent.getAll();
for (const x of oldC) { try { await eda.sch_PrimitiveComponent.delete(x.getState_PrimitiveId ? x.getState_PrimitiveId() : x); } catch (e) {} }
oldW = await eda.sch_PrimitiveWire.getAll();
for (const x of oldW) { try { await eda.sch_PrimitiveWire.delete(x.getState_PrimitiveId ? x.getState_PrimitiveId() : x); } catch (e) {} }
await eda.sch_Document.save();
await delay(3000);

out.placed = [];
for (const [ref, lib, x, y, rot] of [['C1', P10U, 450, 640, 90], ['U1', PAMS, 600, 650, 0], ['C2', P10U, 700, 630, 90], ['C3', P100N, 800, 630, 90], ['R1', P1K, 900, 600, 90], ['R2', P10K, 900, 500, 90]]) {
  c = await eda.sch_PrimitiveComponent.create(lib, x, y, undefined, rot, false, true, true);
  id = c.getState_PrimitiveId();
  pre = (await eda.sch_PrimitiveComponent.get(id)).getState_OtherProperty();
  await eda.sch_PrimitiveComponent.modify(id, { designator: ref, otherProperty: pre });
  pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id);
  out.placed.push({ ref, id, pins: pins.map(q => ({ n: q.pinNumber, name: q.pinName, x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 })) });
}

out.flags = [];
for (const [type, name, x, y] of [['Power', 'VIN', 450, 700], ['Power', '3V3', 900, 650], ['Power', '3V3', 530, 650],
                                  ['Ground', 'GND', 450, 580], ['Ground', 'GND', 555, 700], ['Ground', 'GND', 700, 570],
                                  ['Ground', 'GND', 800, 570], ['Ground', 'GND', 900, 440]]) {
  f = await eda.sch_PrimitiveComponent.createNetFlag(type, name, x, y, 0, false);
  out.flags.push({ name, x, y, id: f.getState_PrimitiveId() });
}

out.wires = [];
for (const [tag, line] of [
  ['VIN->C1.1', [[450, 700, 450, 660]]],
  ['C1.1->U1.VIN', [[450, 660, 450, 640, 555, 640]]],
  ['U1.GND->GND', [[555, 660, 555, 700]]],
  ['C1.2->GND', [[450, 620, 450, 580]]],
  ['U1.VOUT->C2.1', [[555, 650, 645, 650, 700, 650]]],
  ['U1.VOUT2->3V3', [[555, 650, 530, 650]]],
  ['C2.2->GND', [[700, 610, 700, 570]]],
  ['C2.1->C3.1', [[700, 650, 800, 650]]],
  ['C3.2->GND', [[800, 610, 800, 570]]],
  ['C3.1->3V3', [[800, 650, 900, 650]]],
  ['R1.1->3V3', [[900, 620, 900, 650]]],
  ['R1.2->R2.1', [[900, 580, 900, 520]]],
  ['R2.2->GND', [[900, 480, 900, 440]]]
]) {
  try { out.wires.push({ tag, id: (await eda.sch_PrimitiveWire.create(line)).getState_PrimitiveId() }); }
  catch (e) { out.wires.push({ tag, err: String(e.message || e).slice(0, 140) }); }
}

out.save = String(await eda.sch_Document.save());
await delay(9000);
try {
  v = await eda.sch_Drc.check(true, false, true);
  out.drc = { violations: (v || []).map(x => ({ rule: x.rule, type: x.type, pins: (x.primitives || []).map(q => q.name) })) };
} catch (e) { out.drc = { error: String(e.message || e).slice(0, 250) }; }
out.drc.passed = await eda.sch_Drc.check(true, false, false);

net = await eda.sch_ManufactureData.getNetlistFile('case1_NET', 'Protel2');
txt = await net.text();
out.netlist = txt.slice(txt.lastIndexOf('\r\n(\r\n')).trim();
return out;
