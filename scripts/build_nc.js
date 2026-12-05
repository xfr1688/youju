out = { done: 0, skip: 0, fail: 0, errs: [] };
delay = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now();

let p = null;
for (let i = 0; i < 20; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) {}
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page.length) break;
  p = null; await delay(700);
}
const pg = p.data[0].schematic.page[0];
await eda.dmt_EditorControl.openDocument(pg.uuid);
await delay(1800);

let seat = null;
for (const c of await eda.sch_PrimitiveComponent.getAll()) {
  const id = c.getState_PrimitiveId();
  let pins = [];
  try { pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id); } catch (e) {}
  if (pins.length > 100) { seat = { id, pins }; break; }
}
if (!seat) { out.fail = 'no seat'; return out; }

const USED = new Set(['VCC', 'VCCQ', 'VSS', 'VSSQ', 'VDDI']);
for (const q of seat.pins) {
  const nm = String(q.pinName || '').trim();
  const isMech = /^\d+$/.test(String(q.pinNumber || ''));
  const used = USED.has(nm) || nm === '';
  if (used && !isMech) { out.skip++; continue; }
  if (q.noConnected) { out.skip++; continue; }
  try {
    await eda.sch_PrimitivePin.modify(q.primitiveId, { noConnected: true });
    out.done++;
  } catch (e) {
    out.fail++;
    if (out.errs.length < 3) out.errs.push(String((e && e.message) || e).slice(0, 80));
  }
  if (out.done % 20 === 0) await delay(120);
}
await eda.sch_Document.save();
await delay(1200);

try { const drc = await eda.sch_Drc.check(true, false, true) || []; out.drcTotal = drc.length; out.drcRules = drc.map(x => x.rule + ':' + (x.primitives || []).length); } catch (e) { out.drcErr = String((e && e.message) || e).slice(0, 120); }
out.ms = Date.now() - T0;

try {
  const rr = await eda.sch_Document.renderRegion({ projectId: p.uuid, schematicName: p.data[0].schematic.name, pageName: pg.name, region: { minX: 0, minY: -1180, maxX: 480, maxY: -260 }, width: 1500, format: 'png' });
  if (rr && rr.ok) { out.pngBytes = rr.value.size; out.pngSaved = await eda.sys_FileSystem.saveFileToFileSystem('E:\\Code\\case2_work\\case2_seat_nc.png', rr.value); }
  else out.renderErr = JSON.stringify(rr && rr.error).slice(0, 160);
} catch (e) { out.renderThrow = String((e && e.message) || e).slice(0, 120); }
return out;
