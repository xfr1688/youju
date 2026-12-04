// 案例 1 v2：6 器件 LDO 3.3V 闭环（按 AMS1117 手册修正：22µF 钽 + 10.3mA 最小负载）
// 前置：lceda-pro open --path <工程>.eprj3 --headless true
// 原则：不靠固定 sleep，全部轮询文档树；连线不靠回执，只靠网表。

out = {};
delay = ms => new Promise(r => setTimeout(r, ms));
LIB = '0819f05c4eef4c71ace90d822a990e87';
P10U  = { libraryType: '3', libraryUuid: LIB, uuid: '80646d555bcf4558bdde69f7f0e5dc8d' }; // C19702 10µF X5R
P22U  = { libraryType: '3', libraryUuid: LIB, uuid: 'aacaf62bb4a648f2a2b49a0f56812b38' }; // C3202861 22µF 16V 钽
P100N = { libraryType: '3', libraryUuid: LIB, uuid: '96b39256cc3f4d80bd3b503deb4f3328' }; // C14663 100nF X7R
P100R = { libraryType: '3', libraryUuid: LIB, uuid: '5303080f43d74b41ae76fc5142aa97e5' }; // C22775 100Ω
P220R = { libraryType: '3', libraryUuid: LIB, uuid: '5838c5089bf2441c9c491337f593e7a2' }; // C22962 220Ω
PAMS  = { libraryType: '3', libraryUuid: LIB, uuid: '9f9c6cb41c7449fd8acf96aceed2661a' }; // C6186 AMS1117-3.3

// 1) 轮询文档树（不用 sleep 猜）
let p = null, i = 0;
for (i = 0; i < 30; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) { out.infoErr = String(e.message || e).slice(0, 150); }
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page && p.data[0].schematic.page.length) break;
  await delay(1000);
}
if (!p || !p.data || !p.data.length) { out.fail = 'document tree not ready within 30s'; return out; }
out.polls = i + 1;
out.projectId = p.uuid;
out.schematic = p.data[0].schematic.name;
out.pageUuid = p.data[0].schematic.page[0].uuid;

// 2) 图页活动化（位置参数），并轮询到 tab 真出现
out.tabId = await eda.dmt_EditorControl.openDocument(out.pageUuid);
for (let k = 0; k < 10; k++) {
  const tree = await eda.dmt_EditorControl.getSplitScreenTree();
  if (tree && tree.tabs && tree.tabs.length >= 2) { out.tabsSeen = tree.tabs.length; break; }
  await delay(500);
}

// 3) 清页
for (const x of await eda.sch_PrimitiveComponent.getAll()) { try { await eda.sch_PrimitiveComponent.delete(x.getState_PrimitiveId ? x.getState_PrimitiveId() : x); } catch (e) {} }
for (const x of await eda.sch_PrimitiveWire.getAll()) { try { await eda.sch_PrimitiveWire.delete(x.getState_PrimitiveId ? x.getState_PrimitiveId() : x); } catch (e) {} }
await eda.sch_Document.save();

// 4) 放 6 器件并读回真实引脚坐标（不猜）
const spec = [['C1', P10U, 450, 640, 90], ['U1', PAMS, 600, 650, 0], ['C2', P22U, 720, 630, 90], ['C3', P100N, 850, 630, 90], ['R1', P100R, 980, 600, 90], ['R2', P220R, 980, 500, 90]];
const pins = {};
out.placed = [];
for (const [ref, lib, x, y, rot] of spec) {
  const c = await eda.sch_PrimitiveComponent.create(lib, x, y, undefined, rot, false, true, true);
  const id = c.getState_PrimitiveId();
  const pre = (await eda.sch_PrimitiveComponent.get(id)).getState_OtherProperty();
  await eda.sch_PrimitiveComponent.modify(id, { designator: ref, otherProperty: pre });
  const ps = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id);
  pins[ref] = ps.map(q => ({ n: String(q.pinNumber), name: q.pinName, x: Math.round(q.x), y: Math.round(q.y) }));
  out.placed.push({ ref, id, pins: pins[ref] });
}

const top = ref => pins[ref].reduce((a, b) => (b.y > a.y ? b : a));
const bot = ref => pins[ref].reduce((a, b) => (b.y < a.y ? b : a));
const flag = async (type, name, x, y) => { const f = await eda.sch_PrimitiveComponent.createNetFlag(type, name, x, y, 0, false); return f.getState_PrimitiveId(); };
const wire = async (pts) => (await eda.sch_PrimitiveWire.create([pts])).getState_PrimitiveId();

out.flags = [];
out.wires = [];
// 两脚器件：上脚接位、下脚接地（钽电容编号反但位置不反，所以用坐标而不是编号）
for (const [ref, upName] of [['C1', 'VIN'], ['C2', '3V3'], ['C3', '3V3']]) {
  const t = top(ref), b = bot(ref);
  out.flags.push({ ref, name: upName, id: await flag('Power', upName, t.x, t.y + 40) });
  out.flags.push({ ref, name: 'GND', id: await flag('Ground', 'GND', b.x, b.y - 40) });
  out.wires.push({ tag: ref + '.top', id: await wire([t.x, t.y, t.x, t.y + 40]) });
  out.wires.push({ tag: ref + '.bot', id: await wire([b.x, b.y, b.x, b.y - 40]) });
}
// U1 按引脚名前缀拄位
const u = pins['U1'];
const gnd = u.find(q => q.name === 'GND'), vin = u.find(q => q.name === 'VIN'), v1 = u.find(q => q.name === 'VOUT' && q.x < 600), v2 = u.find(q => q.name === 'VOUT' && q.x > 600);
out.flags.push({ ref: 'U1', name: 'GND', id: await flag('Ground', 'GND', gnd.x, gnd.y + 40) });
out.flags.push({ ref: 'U1', name: 'VIN', id: await flag('Power', 'VIN', vin.x - 25, vin.y) });
out.flags.push({ ref: 'U1', name: '3V3', id: await flag('Power', '3V3', v1.x - 25, v1.y) });
out.flags.push({ ref: 'U1', name: '3V3', id: await flag('Power', '3V3', v2.x, v2.y + 50) });
out.wires.push({ tag: 'U1.GND', id: await wire([gnd.x, gnd.y, gnd.x, gnd.y + 40]) });
out.wires.push({ tag: 'U1.VIN', id: await wire([vin.x, vin.y, vin.x - 25, vin.y]) });
out.wires.push({ tag: 'U1.VOUT1', id: await wire([v1.x, v1.y, v1.x - 25, v1.y]) });
out.wires.push({ tag: 'U1.VOUT2', id: await wire([v2.x, v2.y, v2.x, v2.y + 50]) });
// R1/R2 串成最小负载分压：R1 下脚 → R2 上脚
const r1b = bot('R1'), r2t = top('R2');
out.flags.push({ ref: 'R1', name: '3V3', id: await flag('Power', '3V3', top('R1').x, top('R1').y + 50) });
out.flags.push({ ref: 'R2', name: 'GND', id: await flag('Ground', 'GND', bot('R2').x, bot('R2').y - 40) });
out.wires.push({ tag: 'R1.top', id: await wire([top('R1').x, top('R1').y, top('R1').x, top('R1').y + 50]) });
out.wires.push({ tag: 'R1-R2', id: await wire([r1b.x, r1b.y, r2t.x, r2t.y]) });
out.wires.push({ tag: 'R2.bot', id: await wire([bot('R2').x, bot('R2').y, bot('R2').x, bot('R2').y - 40]) });

// 5) 保存 → ERC（轮询直到不再报 doctype，最多 20 s）
out.save = String(await eda.sch_Document.save());
let ok = false, errs = [];
for (let k = 0; k < 20; k++) {
  try { const v = await eda.sch_Drc.check(true, false, true); out.drc = { violations: (v || []).map(x => ({ rule: x.rule, type: x.type, pins: (x.primitives || []).map(q => q.name) })) }; ok = true; break; }
  catch (e) { errs.push(String(e.message || e).slice(0, 80)); await delay(1000); }
}
out.pollsToErc = errs.length;
out.ercErrSample = errs[0];
if (!ok) out.drc = { error: errs[errs.length - 1] };
if (ok) out.drc.passed = await eda.sch_Drc.check(true, false, false); // strict=true 才是真结论

// 6) 网表：唯一可信判据
net = await eda.sch_ManufactureData.getNetlistFile('case1_nets', 'Protel2');
txt = await net.text();
out.netlistBytes = txt.length;
out.nets = txt.slice(txt.indexOf('\r\n(\r\n')).trim();
return out;
