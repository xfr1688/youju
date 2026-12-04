// 在已 open --path 的 headless 会话里执行：画 4 器件分压+滤波，连线，保存，ERC，取网表。
// 用法见 run_sch_erc.ps1。评判只看两处：drc.passed 与 netlist。

out = {};
delay = ms => new Promise(r => setTimeout(r, ms));
LIB = '0819f05c4eef4c71ace90d822a990e87';
R1K  = { libraryType: '3', libraryUuid: LIB, uuid: '18db11499a04403ba8c98e2f7a687fbc' }; // C21190
R10K = { libraryType: '3', libraryUuid: LIB, uuid: 'b948db94476e4027ac8953235755ec96' }; // C25804
C100N = { libraryType: '3', libraryUuid: LIB, uuid: '96b39256cc3f4d80bd3b503deb4f3328' }; // C14663

// 1) 等文档树就绪：open --path 之后不是立刻有 schematic
p = null;
for (i = 0; i < 12; i++) {
  try { p = await eda.dmt_Project.getCurrentProjectInfo(); } catch (e) { out.infoErr = String(e.message || e).slice(0, 150); }
  if (p && p.data && p.data.length && p.data[0].schematic && p.data[0].schematic.page && p.data[0].schematic.page.length) break;
  await delay(1500);
}
if (!p || !p.data || !p.data.length) { out.fail = 'document tree not ready'; return out; }
out.projectId = p.uuid;
out.schematic = p.data[0].schematic.name;
out.pageUuid = p.data[0].schematic.page[0].uuid;

// 2) 图页活动化：位置参数，传 pageUuid 字符串，返回 tabId
out.tabId = await eda.dmt_EditorControl.openDocument(out.pageUuid);
await delay(2000);

// 3) 放器件 + 回填位号与 otherProperty
out.placed = [];
for (const [ref, lib, x, y] of [['R1', R1K, 400, 610], ['R2', R10K, 400, 510], ['C1', C100N, 650, 510], ['R3', R1K, 150, 610]]) {
  try {
    c = await eda.sch_PrimitiveComponent.create(lib, x, y, undefined, 90, false, true, true);
    id = c.getState_PrimitiveId();
    pre = (await eda.sch_PrimitiveComponent.get(id)).getState_OtherProperty();
    await eda.sch_PrimitiveComponent.modify(id, { designator: ref, otherProperty: pre });
    pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id);
    out.placed.push({ ref, id, pins: pins.map(q => ({ n: q.pinNumber, x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 })) });
  } catch (e) { out.placed.push({ ref, err: String(e.message || e).slice(0, 160) }); }
}

// 4) 电源/地符号
out.vcc = (await eda.sch_PrimitiveComponent.createNetFlag('Power', 'VCC', 400, 660, 0, false)).getState_PrimitiveId();
out.gnd = (await eda.sch_PrimitiveComponent.createNetFlag('Ground', 'GND', 650, 410, 0, false)).getState_PrimitiveId();

// 5) 连线（7 段，交给同一网络自动合并；成功与否只看网表）
out.wires = [];
for (const [tag, line] of [
  ['VCC->R1.1', [[400, 660, 400, 630]]],
  ['R1.2->R2.1', [[400, 590, 400, 530]]],
  ['C1.1->MID', [[650, 530, 400, 530]]],
  ['C1.2->GND', [[650, 490, 650, 410]]],
  ['R2.2->GND', [[400, 490, 400, 410, 650, 410]]],
  ['R3.1->VCC', [[150, 630, 150, 660, 400, 660]]],
  ['R3.2->GND', [[150, 590, 150, 410, 400, 410]]]
]) {
  try { out.wires.push({ tag, id: (await eda.sch_PrimitiveWire.create(line)).getState_PrimitiveId() }); }
  catch (e) { out.wires.push({ tag, err: String(e.message || e).slice(0, 140) }); }
}

// 6) 保存后必须等落盘，再 ERC（三个位置布尔）
out.save = String(await eda.sch_Document.save());
await delay(9000);
try {
  verbose = await eda.sch_Drc.check(true, false, true);
  out.drc = { violations: (verbose || []).map(x => ({ rule: x.rule, type: x.type, pins: (x.primitives || []).map(q => q.name) })) };
} catch (e) { out.drc = { error: String(e.message || e).slice(0, 250) }; }
out.drc.passed = await eda.sch_Drc.check(true, false, false);

// 7) 网表：连线的唯一可信判据
net = await eda.sch_ManufactureData.getNetlistFile('youju_probe_NET', 'Protel2');
txt = await net.text();
out.netlist = txt.slice(txt.indexOf('(\r\n') >= 0 ? txt.lastIndexOf('*\r\n]') + 4 : 0).trim();
return out;
