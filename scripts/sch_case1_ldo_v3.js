// 案例 1 v3：6 器件 LDO 闭环，真走线版（无长网络符号拼贴）
// 用法：lceda-pro invoke --session <sid> --ext-uuid eda --code-file ./sch_case1_ldo_v3.js --timeout 400000
// 前置：会话已 open --path cases/case1/case1.eprj3（或任意空工程）；SVG/PNG 落盘路径见 SAVE_* 常量。
out = {};
delay = ms => new Promise(r => setTimeout(r, ms));
LIB = '0819f05c4eef4c71ace90d822a990e87';
P10U  = { libraryType: '3', libraryUuid: LIB, uuid: '80646d555bcf4558bdde69f7f0e5dc8d' };
P22U  = { libraryType: '3', libraryUuid: LIB, uuid: 'aacaf62bb4a648f2a2b49a0f56812b38' };
P100N = { libraryType: '3', libraryUuid: LIB, uuid: '96b39256cc3f4d80bd3b503deb4f3328' };
P100R = { libraryType: '3', libraryUuid: LIB, uuid: '5303080f43d74b41ae76fc5142aa97e5' };
P220R = { libraryType: '3', libraryUuid: LIB, uuid: '5838c5089bf2441c9c491337f593e7a2' };
PAMS  = { libraryType: '3', libraryUuid: LIB, uuid: '9f9c6cb41c7449fd8acf96aceed2661a' };
SAVE_SVG = 'case1-schematic.svg'; // 改成绝对路径才会落盘

let p = null, i = 0;
for (i = 0; i < 30; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) {}
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page && p.data[0].schematic.page.length) break;
  await delay(1000);
}
if (!p) { out.fail = 'document tree not ready'; return out; }
out.polls = i + 1;
out.projectId = p.uuid;
out.schematicName = p.data[0].schematic.name;
out.pageName = p.data[0].schematic.page[0].name;
out.pageUuid = p.data[0].schematic.page[0].uuid;
out.tabId = await eda.dmt_EditorControl.openDocument(out.pageUuid);
await delay(1200);

for (const x of await eda.sch_PrimitiveComponent.getAll()) { try { await eda.sch_PrimitiveComponent.delete(x.getState_PrimitiveId ? x.getState_PrimitiveId() : x); } catch (e) {} }
for (const x of await eda.sch_PrimitiveWire.getAll()) { try { await eda.sch_PrimitiveWire.delete(x.getState_PrimitiveId ? x.getState_PrimitiveId() : x); } catch (e) {} }
await eda.sch_Document.save();

// 10 mil 网格：C1 300 | U1 480（左三右一）| C2 640 | C3 700 | R1/R2 820
const spec = [['C1', P10U, 300, 680, 90], ['U1', PAMS, 480, 620, 0], ['C2', P22U, 640, 685, 90], ['C3', P100N, 700, 680, 90], ['R1', P100R, 820, 680, 90], ['R2', P220R, 820, 600, 90]];
const pins = {};
out.placed = [];
for (const [ref, lib, x, y, rot] of spec) {
  const c = await eda.sch_PrimitiveComponent.create(lib, x, y, undefined, rot, false, true, true);
  const id = c.getState_PrimitiveId();
  const pre = (await eda.sch_PrimitiveComponent.get(id)).getState_OtherProperty();
  await eda.sch_PrimitiveComponent.modify(id, { designator: ref, otherProperty: pre });
  pins[ref] = (await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id)).map(q => ({ n: String(q.pinNumber), nm: q.pinName, x: Math.round(q.x), y: Math.round(q.y) }));
  out.placed.push({ ref, id, px: pins[ref] });
}
const flag = async (type, name, x, y, rot) => (await eda.sch_PrimitiveComponent.createNetFlag(type, name, x, y, rot || 0, false)).getState_PrimitiveId();
const wire = async (pts) => (await eda.sch_PrimitiveWire.create([pts])).getState_PrimitiveId();
const W = [], F = [];
W.push({ t: 'VIN.flag', id: await wire([300, 700, 300, 740]) }); F.push({ net: 'VIN', id: await flag('Power', 'VIN', 300, 740) });
W.push({ t: 'VIN.to.U1', id: await wire([300, 700, 405, 700, 405, 610, 435, 610]) });
W.push({ t: 'GND.C1', id: await wire([300, 660, 300, 540]) }); F.push({ net: 'GND', id: await flag('Ground', 'GND', 300, 540) });
W.push({ t: 'GND.U1', id: await wire([435, 630, 415, 630, 415, 540]) }); F.push({ net: 'GND', id: await flag('Ground', 'GND', 415, 540) });
W.push({ t: 'U1.VOUT2.stub', id: await wire([435, 620, 410, 620, 410, 650]) }); F.push({ net: '3V3', id: await flag('Power', '3V3', 410, 650) });
W.push({ t: '3V3.rail', id: await wire([525, 620, 560, 620, 560, 700, 820, 700]) });
W.push({ t: '3V3.flag', id: await wire([820, 700, 820, 740]) }); F.push({ net: '3V3', id: await flag('Power', '3V3', 820, 740) });
W.push({ t: 'GND.C2', id: await wire([640, 670, 640, 540]) }); F.push({ net: 'GND', id: await flag('Ground', 'GND', 640, 540) });
W.push({ t: 'GND.C3', id: await wire([700, 660, 700, 540]) }); F.push({ net: 'GND', id: await flag('Ground', 'GND', 700, 540) });
W.push({ t: 'R1.R2', id: await wire([820, 660, 820, 620]) });
W.push({ t: 'GND.R2', id: await wire([820, 580, 820, 540]) }); F.push({ net: 'GND', id: await flag('Ground', 'GND', 820, 540) });
out.wires = W; out.flags = F;

out.save = String(await eda.sch_Document.save());
let ok = false, errs = [];
for (let k = 0; k < 20; k++) {
  try { const v = await eda.sch_Drc.check(true, false, true); out.drc = (v || []).map(x => ({ rule: x.rule, type: x.type, pins: (x.primitives || []).map(q => q.name) })); ok = true; break; }
  catch (e) { errs.push(String((e && e.message) || e).slice(0, 80)); await delay(1000); }
}
out.ercPolls = errs.length; out.ercErrSample = errs[0];
if (ok) out.drcPassed = await eda.sch_Drc.check(true, false, false);

try { const n = await eda.sch_ManufactureData.getNetlistFile('case1_v3', 'Protel2'); out.netlist = (await n.text()); out.netlistBytes = out.netlist.length; } catch (e) { out.netErr = String((e && e.message) || e).slice(0, 120); }

try {
  const r = await eda.sch_Document.renderRegion({ projectId: out.projectId, schematicName: out.schematicName, pageName: out.pageName, region: { minX: 255, minY: 520, maxX: 880, maxY: 770 }, width: 1800, format: 'svg' });
  if (r && r.ok) {
    out.renderSize = r.value.size;
    try { out.saved = await eda.sys_FileSystem.saveFileToFileSystem(SAVE_SVG, r.value); } catch (e) { out.saveErr = String((e && e.message) || e).slice(0, 120); }
  } else { out.renderErr = JSON.stringify(r && r.error).slice(0, 200); }
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 150); }
return out;
