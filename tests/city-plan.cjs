'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.join(__dirname, '..');
const overlayPath = path.join(rootDir, 'public/county/city-overlay.js');
const planPath = path.join(rootDir, 'public/reign/city-plan.js');
const buildPath = path.join(rootDir, 'public/county/build.js');

const overlaySrc = fs.readFileSync(overlayPath, 'utf8');
const planSrc = fs.readFileSync(planPath, 'utf8');
const buildSrc = fs.readFileSync(buildPath, 'utf8');

// 1. 离线合规检测（与 tests/pc-assets.cjs 一致）。
const forbiddenRe = /(?:@import\s|\burl\(\s*["']?(?!data:|#)[^)]*\)|\b(?:fetch|import)\s*\(|new\s+(?:XMLHttpRequest|WebSocket|Audio|Image)\b)/;
assert(!forbiddenRe.test(overlaySrc), 'city-overlay.js contains forbidden offline pattern');
assert(!forbiddenRe.test(planSrc), 'city-plan.js contains forbidden offline pattern');

function makeMockCtx() {
  const ops = [];
  return {
    ops,
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    beginPath() { ops.push('beginPath'); },
    moveTo() {},
    lineTo() {},
    closePath() {},
    rect() {},
    fill() { ops.push('fill'); },
    stroke() { ops.push('stroke'); },
    setLineDash(d) { ops.push('dash:' + d.join(',')); },
    measureText(t) { return { width: t.length * 12 }; },
    fillText(t) { ops.push('text:' + t); }
  };
}

function makeCam(scale = 12) {
  return {
    scale: () => scale,
    screen: (x, z, y = 0) => [640 + x * scale, 360 + z * scale - y * scale * 0.5]
  };
}

function wallCell(x, z, stage) {
  const item = { tool: 'wall', x, z, w: 1, d: 1, rotation: 0 };
  if (stage !== undefined) item.stage = stage;
  return item;
}

function rectRing(x1, z1, x2, z2, stage) {
  const out = [];
  for (let x = x1; x <= x2; x++) {
    out.push(wallCell(x, z1, stage));
    out.push(wallCell(x, z2, stage));
  }
  for (let z = z1 + 1; z < z2; z++) {
    out.push(wallCell(x1, z, stage));
    out.push(wallCell(x2, z, stage));
  }
  return out;
}

function lShapeRing(stage) {
  // 外边界：左侧竖翼 x=-10..-2, z=-8..8；右下横翼 x=-2..8, z=0..8
  const set = new Set();
  const add = (x, z) => set.add(x + ',' + z);
  for (let x = -10; x <= -2; x++) add(x, -8);
  for (let z = -8; z <= 0; z++) add(-2, z);
  for (let x = -2; x <= 8; x++) add(x, 0);
  for (let z = 0; z <= 8; z++) add(8, z);
  for (let x = -10; x <= 8; x++) add(x, 8);
  for (let z = -8; z <= 8; z++) add(-10, z);
  return Array.from(set).map(k => {
    const [x, z] = k.split(',').map(Number);
    return wallCell(x, z, stage);
  });
}

function octagonRing(r, cut, stage) {
  // 4连通阶梯八角形：|x|<=r, |z|<=r, |x|+|z|<=2*r-cut
  const inside = (x, z) => Math.abs(x) <= r && Math.abs(z) <= r && (Math.abs(x) + Math.abs(z)) <= (2 * r - cut);
  const walls = [];
  for (let z = -r - 1; z <= r + 1; z++) {
    for (let x = -r - 1; x <= r + 1; x++) {
      if (inside(x, z)) continue;
      let touch = false;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (inside(x + dx, z + dz)) { touch = true; break; }
        }
        if (touch) break;
      }
      if (touch) walls.push(wallCell(x, z, stage));
    }
  }
  return walls;
}

// 2. 独立加载 CountyCityOverlay（无 Reign* 全局对象）。
{
  const soloCtx = { console, Math, Set, Map, Uint8Array, Int32Array, Object, Array, Number, isFinite };
  soloCtx.globalThis = soloCtx;
  vm.runInNewContext(overlaySrc, soloCtx, { filename: 'city-overlay.js' });
  const O = soloCtx.CountyCityOverlay;
  assert(O && !soloCtx.ReignPlan, 'CountyCityOverlay must work standalone without ReignPlan');

  // 街区检测：道路+木桥+城门围合两块街区，外沿不计入。
  const items = [
    ...Array.from({ length: 11 }, (_, i) => ({ tool: 'road', x: i - 5, z: -4, w: 1, d: 1 })),
    ...Array.from({ length: 11 }, (_, i) => ({ tool: 'road', x: i - 5, z: 4, w: 1, d: 1 })),
    ...Array.from({ length: 7 }, (_, i) => ({ tool: 'road', x: -5, z: i - 3, w: 1, d: 1 })),
    ...Array.from({ length: 7 }, (_, i) => ({ tool: 'road', x: 5, z: i - 3, w: 1, d: 1 })),
    // 中间竖路（北段木桥、南段城门）。
    { tool: 'bridge', x: 0, z: -3, w: 1, d: 1 },
    { tool: 'road', x: 0, z: -2, w: 1, d: 1 },
    { tool: 'road', x: 0, z: -1, w: 1, d: 1 },
    { tool: 'gate', x: 0, z: 1, w: 1, d: 3 },
    { tool: 'road', x: 0, z: 3, w: 1, d: 1 }
  ];
  const blocks = O.detectBlocks(items, null, { x: 15, z: 15 }, { '-3,0': 'commercial', '-2,0': 'commercial', '3,0': 'residential' });
  assert.equal(blocks.length, 2, 'Should detect 2 road/bridge/gate enclosed blocks');
  assert.equal(blocks[0].count, 4 * 7, 'Left block area');
  assert.equal(blocks[0].dominantZone, 'commercial');
  assert.equal(blocks[1].count, 4 * 7, 'Right block area');
  assert.equal(blocks[1].dominantZone, 'residential');

  // 墙体拓扑。
  const box = rectRing(-2, -2, 2, 2, 1);
  box.push({ tool: 'road', x: 0, z: -3, w: 1, d: 1 });
  box.push({ tool: 'wall', x: 0, z: -1, w: 1, d: 1, stage: 2 }); // T-junction at (0,-2)
  const topo = O.wallTopology(box, null, { '-2,-2': 3 });
  assert.equal(topo.get('-2,-2').mask, 2 | 4); // E | S
  assert.equal(topo.get('-2,-2').corner, true);
  assert.equal(topo.get('-2,-2').tower, true);
  assert.equal(topo.get('-2,-2').stage, 3);
  assert.equal(topo.get('0,-2').junction, true);
  assert.equal(topo.get('0,-2').tower, true);
  assert.equal(topo.get('0,-2').roadAdjacent, true);
  assert.equal(topo.get('2,0').mask, 1 | 4); // N | S
  assert.equal(topo.get('2,0').corner, false);
  assert.equal(topo.get('2,0').tower, false);

  // 道路等级。
  const trunkItems = [
    // 2格宽通衢主街
    { tool: 'road', x: 0, z: 0, w: 9, d: 2 },
    // 1格宽自建石板路
    { tool: 'road', x: 0, z: 4, w: 1, d: 5 }
  ];
  const groundRoad = (x, z) => (x === 6 && z >= -2 && z <= 2) ? 'road' : null;
  const rh = O.roadHierarchy(trunkItems, groundRoad, { x: 10, z: 10 });
  assert.equal(rh.get('0,0'), 3, '2-wide road should be tier 3 通衢主街');
  assert.equal(rh.get('0,4'), 2, '1-wide built road should be tier 2 石板街');
  assert.equal(rh.get('6,0'), 1, '1-wide ground lane should be tier 1 土巷');

  // Canvas2D 叠层渲染冒烟测试（无 Reign*）。
  const ctx = makeMockCtx();
  O.drawOverlay(ctx, makeCam(14), {
    zones: { '0,0': 'residential', '1,0': 'residential', '0,1': 'residential', '1,1': 'residential' },
    enclosure: {
      outer: { bounds: { minX: -2, maxX: 2, minZ: -2, maxZ: 2 }, walls: box.slice(0, 8), mask: new Uint8Array(25).fill(1) },
      inner: { bounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 }, walls: [], mask: new Uint8Array(9).fill(1) }
    },
    project: { kind: 'wall', stage: 2, cells: [{ x: 2, z: 2 }], days: 5, start: 1, finish: 5 }
  }, {
    showZones: true,
    showEnclosure: true,
    turn: 3,
    previewWalls: { walls: [{ x: 4, z: 4 }], gates: [{ x: 5, z: 4 }] },
    zoneBrush: { x1: -1, z1: -1, x2: 2, z2: 1, zoneId: 'commercial' }
  });
  assert(ctx.ops.includes('fill') && ctx.ops.includes('stroke'), 'Overlay should issue fill/stroke calls');
  assert(ctx.ops.some(op => op.includes('市肆坊')), 'Overlay should render zone brush label');
  assert(ctx.ops.some(op => op.includes('外郭')) && ctx.ops.some(op => op.includes('内城')), 'Overlay should render ring labels');
  assert(ctx.ops.some(op => op.includes('筑城夯土墙')), 'Overlay should render project progress badge');
}

// 3. 联合加载 CountyBuild + CountyCityOverlay + ReignPlan 测试完整业务。
const env = { console, Math, Set, Map, Uint8Array, Int32Array, Object, Array, Number, isFinite };
env.globalThis = env;
vm.runInNewContext(buildSrc, env, { filename: 'build.js' });
vm.runInNewContext(overlaySrc, env, { filename: 'city-overlay.js' });
vm.runInNewContext(planSrc, env, { filename: 'city-plan.js' });

const P = env.ReignPlan;
const B = env.CountyBuild;
const logs = [];
const logFn = m => logs.push(m);

// 3.1 无墙开局 + 基础常量。
{
  const s = { turn: 1, money: 1000, city: { tier: 0 } };
  P.init(s, { x: 40, z: 32 });
  assert.deepEqual(Array.from(P.wallLevels), ['无墙', '木栅', '夯土墙', '包砖城墙']);
  assert.equal(Object.keys(P.zones).length, 6);
  assert.equal(s.plan.enclosure.closed, false);
  assert.equal(s.plan.enclosure.defense, 0);
  assert.equal(P.wallLevel(s, 0, 0), 0);
  assert.equal(P.defenseBonus(s), 0);

  const emptyModel = B.create(() => null);
  assert(emptyModel.plan('wall', 0, 0).ok, 'Freeform wall placement allowed at stage 0');
  assert(emptyModel.plan('gate', 0, 0).ok, 'Freeform gate placement allowed at stage 0');
  P.sync(s, emptyModel, () => null);
  assert.equal(s.plan.enclosure.closed, false);
  assert.equal(s.plan.enclosure.wallCount, 0);
}

// 3.2 不规则 L 型闭环城墙（含缺门警告与补门）及 6 角楼检测。
{
  const s = { turn: 1, money: 500 };
  P.init(s, { x: 25, z: 25 });
  const lWalls = lShapeRing(2);
  const encNoGate = P.analyzeEnclosure(lWalls, null, { x: 25, z: 25 }, s);
  assert.equal(encNoGate.closed, true, 'L-shape must be closed');
  assert.equal(encNoGate.missingGates, true, 'Missing gate warning when gates===0');
  assert.equal(encNoGate.gates, 0);
  assert.equal(encNoGate.towers, 6, 'L-shape has exactly 6 corners/towers');
  // 内部面积：z=-7..-1 为 x=-9..-3 (7*7=49)，z=0 为 x=-9..-3 (7)，z=1..7 为 x=-9..7 (7*17=119) => 175
  assert.equal(encNoGate.outerArea, 175, 'Exact L-shape interior area');
  assert(encNoGate.defense > 0);

  // 加上城门。
  const withGate = [...lWalls.filter(w => !(w.x === -6 && w.z === 8)), { tool: 'gate', x: -6, z: 8, w: 5, d: 3, rotation: 0 }];
  const encGate = P.analyzeEnclosure(withGate, null, { x: 25, z: 25 }, s);
  assert.equal(encGate.closed, true);
  assert.equal(encGate.gates, 1);
  assert.equal(encGate.missingGates, false);

  // 缺 1 格直墙即判定未合龙。
  const broken = lWalls.filter(w => !(w.x === -6 && w.z === -8));
  const encBroken = P.analyzeEnclosure(broken, null, { x: 25, z: 25 }, s);
  assert.equal(encBroken.closed, false, '1-cell straight wall breach must break closure');
  assert.equal(encBroken.defense, 0);
}

// 3.3 阶梯八角形闭环城墙（去重角楼）。
{
  const s = { turn: 1, money: 500 };
  P.init(s, { x: 25, z: 25 });
  const oct = octagonRing(10, 5, 2);
  const enc = P.analyzeEnclosure(oct, null, { x: 25, z: 25 }, s);
  assert.equal(enc.closed, true, 'Octagon must be closed');
  assert.equal(enc.missingGates, true);
  assert(enc.towers >= 6 && enc.towers <= 28, 'Octagon towers declustered realistically, got ' + enc.towers);
  assert(enc.outerArea > 200 && enc.outerArea < 400);
}

// 3.4 内外双城识别（同级剥离法 + 混级共边法 + 防双厚单墙误判）。
{
  const s = { turn: 1, money: 1000 };
  P.init(s, { x: 30, z: 30 });
  const concentric = [
    ...rectRing(-14, -14, 14, 14, 2),
    ...rectRing(-6, -6, 6, 6, 2),
    { tool: 'gate', x: 0, z: 14, w: 5, d: 3, rotation: 0 },
    { tool: 'gate', x: 0, z: 6, w: 5, d: 3, rotation: 0 }
  ];
  const enc = P.analyzeEnclosure(concentric, null, { x: 30, z: 30 }, s);
  assert.equal(enc.closed, true);
  assert(enc.outer && enc.inner, 'Both inner and outer rings must be detected');
  assert.equal(enc.outerArea, 27 * 27, 'Outer interior area includes inner city');
  assert.equal(enc.innerArea, 11 * 11, 'Inner interior area');
  assert.equal(enc.outer.gates, 1, 'Outer gate count excludes inner gate');
  assert.equal(enc.inner.gates, 1, 'Inner gate count');
  assert.equal(enc.gates, 2, 'Total active gates across both rings');
  assert.equal(enc.rings.length, 2);

  // 混级共边：外郭木栅(1)，内城夯土(2)且共用西侧墙。
  const sharedSide = [
    ...rectRing(-10, -10, 10, 10, 1),
    ...rectRing(-10, -10, 0, 0, 2)
  ];
  const encShared = P.analyzeEnclosure(sharedSide, null, { x: 20, z: 20 }, s);
  assert.equal(encShared.closed, true);
  assert(encShared.outer && encShared.inner, 'Shared-side mixed-stage concentric rings detected');
  assert(encShared.innerArea < encShared.outerArea);

  // 双格厚单墙不应误判为内外双城。
  const thickWall = [...rectRing(-10, -10, 10, 10, 2), ...rectRing(-9, -9, 9, 9, 2)];
  const encThick = P.analyzeEnclosure(thickWall, null, { x: 20, z: 20 }, s);
  assert.equal(encThick.closed, true);
  assert.equal(encThick.inner, null, '2-cell thick single wall must NOT trigger false inner ring');

  // 序列化体检：mask 为不可枚举属性，JSON 不膨胀。
  const json = JSON.stringify(enc);
  assert(json.length < 15000, 'Serialized enclosure must not include Uint8Array mask, got len=' + json.length);
}

// 3.5 高地守备加成与包砖双城上限验证。
{
  const s = { turn: 1, money: 5000 };
  P.init(s, { x: 35, z: 35 });
  const flatGround = { kind: () => null, tierAt: () => 1 };
  const highGround = { kind: () => null, tierAt: () => 3 };

  const single = rectRing(-8, -8, 8, 8, 2);
  const encFlat = P.analyzeEnclosure(single, flatGround, { x: 35, z: 35 }, s);
  const encHigh = P.analyzeEnclosure(single, highGround, { x: 35, z: 35 }, s);
  assert(encHigh.defense > encFlat.defense, `High ground defense (${encHigh.defense}) must exceed flat (${encFlat.defense})`);

  const brickDual = [...rectRing(-20, -20, 20, 20, 3), ...rectRing(-9, -9, 9, 9, 3)];
  const encMax = P.analyzeEnclosure(brickDual, highGround, { x: 35, z: 35 }, s);
  assert(encMax.defense >= 42 && encMax.defense <= 48, 'Strong concentric brick city on high ground should approach ~48, got ' + encMax.defense);
}

// 3.6 收料、分期升筑（cell / chain / ring:inner / ring:outer / all）及日报竣工。
{
  const s = { turn: 1, money: 2000 };
  P.init(s, { x: 25, z: 25 });
  const marks = [
    { id: 1, kind: 'ruin', x: 1, z: 1, w: 3, d: 3 },
    { id: 2, kind: 'rock', x: 5, z: 1, w: 1, d: 1 },
    { id: 3, kind: 'tree', x: 7, z: 1, w: 1, d: 1 }
  ];
  const grd = { parts: marks, kind: () => null };
  assert.deepEqual({ ...P.salvage(marks, [1]) }, { title: '清理残垣', wage: 5, wood: 3, stone: 4, area: 9 });
  assert.equal(P.salvage(marks, [1, 1]), null, 'Duplicate ids rejected');
  assert(P.act(s, 'clear:1,2,3', null, grd, logFn));
  assert.equal(s.plan.wood, 7);
  assert.equal(s.plan.stone, 8);
  assert.equal(s.money, 1990);
  assert.equal(P.act(s, 'clear:1', null, grd, logFn), false, 'Cannot clear same mark twice');

  const model = B.create(() => null);
  for (const w of rectRing(-10, -10, 10, 10, 1)) model.apply(model.plan('wall', w.x, w.z));
  for (const w of rectRing(-5, -5, 5, 5, 1)) model.apply(model.plan('wall', w.x, w.z));
  for (const w of [...rectRing(-10, -10, 10, 10), ...rectRing(-5, -5, 5, 5)]) s.plan.wallLevels[P.key(w.x, w.z)] = 1;
  P.sync(s, model, grd);

  // 单格 1→2。
  const qCell = P.quoteUpgrade(s, model, 'cell:-10,-10', 2, grd);
  assert(qCell.ok && qCell.cells.length === 1);
  assert.equal(qCell.wage, 4);
  assert.equal(qCell.wood, 1);
  assert.equal(qCell.stone, 1);
  assert.equal(qCell.buyWood, 0);
  assert.equal(qCell.buyStone, 0);

  // 链式连接检查。
  const innerChain = P.chainOf(model.items(), -5, -5, grd);
  assert.equal(innerChain.length, 40, 'Inner 11x11 perimeter has 40 connected cells');
  const qChain = P.quoteUpgrade(s, model, 'chain:-5,-5', 2, grd);
  assert.equal(qChain.cells.length, 40);

  // 按环升筑内城 1→3（先扣现有木石）。
  const woodBefore = s.plan.wood, stoneBefore = s.plan.stone, moneyBefore = s.money;
  const qInner = P.quoteUpgrade(s, model, 'ring:inner', 3, grd);
  assert(qInner.ok && qInner.cells.length === 40);
  assert(qInner.powerGain > 0);
  assert(P.act(s, 'upgrade:ring:inner:3', model, grd, logFn));
  assert.equal(s.plan.wood, 0, 'Existing wood deducted');
  assert.equal(s.plan.stone, 0, 'Existing stone deducted');
  assert.equal(s.money, moneyBefore - qInner.cost);
  assert(woodBefore > 0 && stoneBefore > 0);
  assert.equal(P.quoteUpgrade(s, model, 'ring:outer', 2, grd).ok, false, 'Blocked while project active');

  // 推进日期直至竣工。
  const finish = s.plan.project.finish;
  assert.equal(P.daily(s, model, grd, logFn), false);
  s.turn = finish;
  assert.equal(P.daily(s, model, grd, logFn), true);
  assert.equal(s.plan.project, null);
  assert.equal(P.wallLevel(s, -5, -5, model, grd), 3);
  assert.equal(P.wallLevel(s, -10, -10, model, grd), 1);

  // 升筑外郭 1→2。
  const qOuter = P.quoteUpgrade(s, model, 'ring:outer', 2, grd);
  assert.equal(qOuter.cells.length, 80);
  assert(P.act(s, 'upgrade:ring:outer:2', model, grd, logFn));
  s.turn = s.plan.project.finish;
  assert(P.daily(s, model, grd, logFn));
  assert.equal(P.wallLevel(s, -10, -10, model, grd), 2);

  // 全城升至 3。
  const qAll = P.quoteUpgrade(s, model, 'all', 3, grd);
  assert.equal(qAll.cells.length, 80, 'Only outer 80 cells remain below stage 3');
  assert.equal(qAll.ok, false, 'Insufficient funds blocks upgrade');
  s.money = 5000;
  assert(P.act(s, 'upgrade:all:3', model, grd, logFn));
  s.turn = s.plan.project.finish;
  assert(P.daily(s, model, grd, logFn));
  assert.equal(P.wallLevel(s, -10, -10, model, grd), 3);
}

// 3.7 六大功能坊划区、清除、增益及劝农区保护 + 动态 canBuildUrban。
{
  const s = { turn: 1, money: 500, city: { tier: 0 } };
  const bounds = { x: 84, z: 68 };
  P.init(s, bounds);

  assert.equal(P.act(s, 'zone:invalid:0:0:2:2', null, null, logFn), false);
  assert.equal(P.act(s, 'zone:residential:200:200:210:210', null, null, logFn), false);
  assert(P.act(s, 'zone:residential:40:0:45:5', null, null, logFn));
  assert.equal(s.plan.zoneRev, 1);
  assert.equal(P.zoneAt(s, 42, 2), 'residential');
  assert.equal(P.zoneCounts(s).residential, 36);
  assert(P.zoneBonus(s, 'residential') > 0);
  assert.equal(P.zoneBonus(s, 'commercial'), 0);

  // 越界矩形自动裁剪。
  assert(P.act(s, 'zone:agricultural:-5:-5:-2:-2', null, null, logFn));
  assert(P.act(s, 'zone:commercial:82:66:90:80', null, null, logFn));
  assert.equal(P.zoneAt(s, 84, 68), 'commercial');
  assert.equal(P.zoneAt(s, 85, 69), null);
  assert.equal(P.zoneCounts(s).commercial, 9);

  // 清除划区。
  assert(P.act(s, 'zone:clear:82:66:84:68', null, null, logFn));
  assert.equal(P.zoneCounts(s).commercial, 0);

  // 动态城建许可。
  const model = B.create(() => null);
  assert.equal(P.canBuildUrban(s, { tool: 'house', x: 0, z: 0, w: 3, d: 3 }, bounds, 0, model), true, 'Allowed inside tier radius');
  assert.equal(P.canBuildUrban(s, { tool: 'house', x: 50, z: 40, w: 3, d: 3 }, bounds, 0, model), false, 'Denied outside radius, wall, and zone');
  assert.equal(P.canBuildUrban(s, { tool: 'house', x: 42, z: 2, w: 3, d: 3 }, bounds, 0, model), true, 'Allowed inside zoned district beyond tier radius');
  assert.equal(P.canBuildUrban(s, { tool: 'house', x: -3, z: -3, w: 3, d: 3 }, bounds, 0, model), false, 'Denied on agricultural zone');
  assert.match(P.urbanReason(s, { tool: 'house', x: -3, z: -3, w: 3, d: 3 }, bounds, 0, model), /劝农/);
  for (const exempt of ['farm', 'road', 'canal', 'bridge', 'well']) {
    assert.equal(P.canBuildUrban(s, { tool: exempt, x: -3, z: -3, w: 1, d: 1 }, bounds, 0, model), true, exempt + ' allowed on agricultural zone');
  }
  // 在城阶豁免圈外筑城闭环，闭环内允许建城建。
  for (const w of rectRing(52, 42, 62, 52, 2)) model.apply(model.plan('wall', w.x, w.z));
  P.sync(s, model, { bounds, kind: () => null });
  assert.equal(P.canBuildUrban(s, { tool: 'shop', x: 57, z: 47, w: 3, d: 3 }, bounds, 0, model), true, 'Allowed inside enclosed outer wall beyond tier radius');
}

// 3.8 依势拟城 suggestEnclosure（L 型 + 避河 + 道路门洞）与 autoWall 施工。
{
  const s = { turn: 1, money: 5000 };
  const bounds = { x: 25, z: 25 };
  P.init(s, bounds);
  const groundFn = (x, z) => (x === 11 ? 'river' : null);
  const m2 = B.create(groundFn);
  for (let z = -18; z <= 18; z++) assert(m2.apply(m2.plan('road', -4, z, 0)));
  // L 型聚落（留空东北象限）。
  assert(m2.apply(m2.plan('house', -7, -6, 0)), 'NW house placed');
  assert(m2.apply(m2.plan('house', -7, 4, 0)), 'SW house placed');
  assert(m2.apply(m2.plan('shop', 4, 4, 0)), 'SE shop placed');

  const sug = P.suggestEnclosure(m2.items(), groundFn, bounds, 3);
  assert(sug.walls.length > 20, 'Suggested enclosure has walls');
  assert(sug.gates.length >= 1, 'Road crossing should yield gate');
  // 验证不会跨越河流 x=11。
  assert(sug.walls.every(w => w.x !== 11), 'Suggested walls skip river');
  assert(sug.gates.every(g => g.x !== 11), 'Suggested gates skip river');
  // 验证并非简单外接矩形（东北角 (4,-6) 不应在轮廓包围内）。
  const hasNE = sug.walls.some(w => w.x >= 2 && w.z <= -6);
  assert.equal(hasNE, false, 'L-shape contour must NOT wrap empty NE quadrant');

  const qAuto = P.quoteAutoWall(s, m2, groundFn, 2);
  assert(qAuto.ok, 'quoteAutoWall should succeed: ' + qAuto.missing.join(','));
  assert(P.act(s, 'autoWall:2', m2, groundFn, logFn));
  assert(s.plan.project && s.plan.project.kind === 'wall');
  assert.equal(s.plan.enclosure.closed, true, 'Auto-wall placed via CountyBuild should enclose settlement');
  assert(s.plan.enclosure.gates >= 1, 'Auto-wall should include placed gate');
  assert.equal(P.wallLevel(s, qAuto.walls[0].x, qAuto.walls[0].z, m2, groundFn), 1, 'Scaffolding starts at stage 1');
  s.turn = s.plan.project.finish;
  assert(P.daily(s, m2, groundFn, logFn));
  assert.equal(P.wallLevel(s, qAuto.walls[0].x, qAuto.walls[0].z, m2, groundFn), 2, 'Auto-wall finishes at target stage 2');

  // ReignPlan.roadTier 验证（0=非路, 1=土巷, 2=石板街, 3=通衢主街）。
  const rItems = [
    { tool: 'road', x: 0, z: 0, w: 6, d: 2 },
    { tool: 'road', x: 0, z: 4, w: 1, d: 3 }
  ];
  const rGround = (x, z) => (x === 8 && z >= -2 && z <= 2) ? 'road' : null;
  assert.equal(P.roadTier(rItems, rGround, 5, 5), 0);
  assert.equal(P.roadTier(rItems, rGround, 8, 0), 1);
  assert.equal(P.roadTier(rItems, rGround, 0, 4), 2);
  assert.equal(P.roadTier(rItems, rGround, 0, 0), 3);
}

// 3.9 巨型地图 169×137 性能压测。
{
  const vastBounds = { x: 84, z: 68 }; // 169 x 137 = 23,153 cells
  const s = { turn: 1, money: 10000 };
  P.init(s, vastBounds);
  const items = [
    ...rectRing(-50, -40, 50, 40, 2),
    ...rectRing(-20, -18, 20, 18, 3),
    ...Array.from({ length: 101 }, (_, i) => ({ tool: 'road', x: i - 50, z: 0, w: 1, d: 1 })),
    ...Array.from({ length: 81 }, (_, i) => ({ tool: 'road', x: 0, z: i - 40, w: 1, d: 1 })),
    ...Array.from({ length: 99 }, (_, i) => ({ tool: 'road', x: i - 49, z: -39, w: 1, d: 1 })),
    ...Array.from({ length: 99 }, (_, i) => ({ tool: 'road', x: i - 49, z: 39, w: 1, d: 1 })),
    ...Array.from({ length: 79 }, (_, i) => ({ tool: 'road', x: -49, z: i - 39, w: 1, d: 1 })),
    ...Array.from({ length: 79 }, (_, i) => ({ tool: 'road', x: 49, z: i - 39, w: 1, d: 1 })),
    { tool: 'house', x: -10, z: -10, w: 3, d: 3 },
    { tool: 'shop', x: 10, z: 10, w: 5, d: 3 }
  ];
  const grd = { bounds: vastBounds, kind: () => null, tierAt: (x, z) => (x > 30 ? 3 : 1) };

  const t0 = performance.now();
  const enc = P.analyzeEnclosure(items, grd, vastBounds, s);
  const t1 = performance.now();
  const blocks = P.detectBlocks(items, grd, vastBounds, s.plan.zones);
  const t2 = performance.now();
  const rh = env.CountyCityOverlay.roadHierarchy(items, grd, vastBounds);
  const t3 = performance.now();
  const sug = P.suggestEnclosure(items, grd, vastBounds, 3);
  const t4 = performance.now();

  assert.equal(enc.closed, true);
  assert(enc.inner && enc.outer);
  assert(blocks.length >= 4, 'Crossroad divides vast walled city into >=4 blocks, got ' + blocks.length);
  assert(rh.size > 150);
  assert(sug.walls.length > 50);

  const encMs = +(t1 - t0).toFixed(2);
  const blkMs = +(t2 - t1).toFixed(2);
  const rhMs = +(t3 - t2).toFixed(2);
  const sugMs = +(t4 - t3).toFixed(2);
  assert(encMs < 200 && blkMs < 200 && rhMs < 200 && sugMs < 300,
    `Vast map timings too slow: enc=${encMs}ms blk=${blkMs}ms rh=${rhMs}ms sug=${sugMs}ms`);
  console.log(`PASS city-plan (169×137 perf: enclosure=${encMs}ms, blocks=${blkMs}ms, roadHierarchy=${rhMs}ms, suggest=${sugMs}ms)`);
}
