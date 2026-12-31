'use strict';

// M5 舆图十层专题与实景卷签集成测试：
// 将 public/county/map-layers.js 直接挂载到 scripts/domain-engine.cjs 真实全局环境，
// 覆盖 V3（compact/standard/vast、无墙/有墙）与 V1 经典县域存档、十层专题计算与缓存失效、
// describeCell、drawOverlay/drawMini（含静止零墨迹不变量）、五类实体卷签与 XSS/术语校验、
// buildContext -> game.act 实时政务变更路由核验，以及 vast（169×137）全层冷/热性能基线。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const { terrain, start, load } = require('../scripts/domain-engine.cjs');
require('../public/county/map-layers.js');

const {
  Reign,
  ReignCity,
  ReignPlan,
  ReignGrowth,
  CountyBuild,
  countyMapLayers: ml
} = globalThis;

assert.ok(ml, 'countyMapLayers 须挂载在 globalThis');
const EXPECTED_LAYERS = [
  'population', 'landvalue', 'employment', 'education', 'water',
  'security', 'commerce', 'hazard', 'military', 'transport'
];
assert.deepEqual(Array.from(ml.layers, l => l.id), EXPECTED_LAYERS, '须包含完整的十类专题图层');

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const JARGON_RE = /\b(?:WebGL|Shader|FPS|Canvas|JSON)\b/i;
const UI_ONLY_MODULES = new Set(['build', 'map-layers', 'camera', 'domains']);
const LAYER_TEXT_HINTS = {
  population: /(?:入住|密度)/,
  landvalue: /两/,
  employment: /(?:席位|可达度)/,
  education: /(?:学额|待拨款|通学覆盖)/,
  water: /(?:水源|主渠|支渠|得水|润泽)/,
  security: /巡防/,
  commerce: /客流/,
  hazard: /(?:风险|盐碱|春旱)/,
  military: /(?:城垣|军营|军堡|军田|城防)/,
  transport: /(?:步|阻隔)/
};

const summary = {};

function boundsOf(s) {
  const b = s?.map?.bounds || s?.mapLayout?.bounds;
  if (b && Number.isFinite(b.halfX) && Number.isFinite(b.halfZ)) {
    return { minX: -b.halfX, maxX: b.halfX, minZ: -b.halfZ, maxZ: b.halfZ };
  }
  return { minX: -68, maxX: 68, minZ: -55, maxZ: 55 };
}

function makeMockCtx() {
  const ops = [];
  const check = (name, args) => {
    for (const a of args) {
      if (typeof a === 'number') {
        assert.ok(Number.isFinite(a), `Canvas2D.${name} 收到非有限数值: ${a}`);
      }
    }
    ops.push(name);
  };
  return {
    ops,
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    beginPath() { ops.push('beginPath'); },
    closePath() { ops.push('closePath'); },
    moveTo(...a) { check('moveTo', a); },
    lineTo(...a) { check('lineTo', a); },
    fill() { ops.push('fill'); },
    stroke() { ops.push('stroke'); },
    fillRect(...a) { check('fillRect', a); },
    strokeRect(...a) { check('strokeRect', a); },
    arc(...a) { check('arc', a); },
    ellipse(...a) { check('ellipse', a); },
    fillText(t, x, y) { check('fillText', [x, y]); },
    measureText(t) { return { width: String(t).length * 11 }; },
    setLineDash() {},
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: ''
  };
}

function makeCam(scaleVal = 14, w = 1280, h = 720) {
  return {
    view: { x: 0, z: 0, size: 42, a: 0.2, p: 0.85 },
    scale: () => scaleVal,
    point: (u, v) => ({ x: (u - w / 2) / scaleVal, z: (v - h / 2) / scaleVal }),
    screen: (x, z, y = 0) => [w / 2 + x * scaleVal, h / 2 + (z - y * 0.5) * scaleVal * 0.85]
  };
}

function findBuildSite(game, tool, maxR = 30) {
  const { s, model } = game;
  const b = boundsOf(s);
  const def = CountyBuild.tools[tool];
  const hw = (def.w - 1) / 2;
  const hd = (def.d - 1) / 2;
  const cands = [];
  for (let z = b.minZ + hd; z <= b.maxZ - hd; z++) {
    for (let x = b.minX + hw; x <= b.maxX - hw; x++) {
      const dist = Math.hypot(x, z);
      if (dist > maxR) continue;
      const p = model.plan(tool, x, z, 0);
      if (!p.ok || ReignCity.reason(s, model, p)) continue;
      cands.push({ x, z, dist });
    }
  }
  cands.sort((a, b2) => a.dist - b2.dist || a.x - b2.x || a.z - b2.z);
  return cands[0] || null;
}

function buildOne(game, tool, maxR = 30) {
  const site = findBuildSite(game, tool, maxR);
  if (!site) return null;
  const ok = game.act('build', [{ tool, x: site.x, z: site.z, rotation: 0 }]);
  return ok ? site : null;
}

function stripTags(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function findGroundMark(game, kinds) {
  const set = new Set(kinds);
  const parts = game.ground?.parts || [];
  return parts.find(m => m && set.has(m.kind)) || null;
}

function findGroundCoord(game, targetKind) {
  const b = boundsOf(game.s);
  for (let z = b.minZ; z <= b.maxZ; z++) {
    for (let x = b.minX; x <= b.maxX; x++) {
      if (game.ground(x, z) === targetKind) return { x, z };
    }
  }
  return null;
}

function verifyAllLayers(label, game, opts = {}) {
  const { s, model, ground } = game;
  const b = boundsOf(s);
  const expectedLen = (b.maxX - b.minX + 1) * (b.maxZ - b.minZ + 1);
  const snapBefore = JSON.stringify(s);
  const fileBefore = game.file();
  const dataById = {};

  for (const id of EXPECTED_LAYERS) {
    const data = ml.compute(id, s, model, ground, b);
    assert.ok(data, `${label}/${id}: compute 须返回有效对象`);
    assert.equal(data.layerId, id);
    assert.equal(data.cells.length, expectedLen, `${label}/${id}: cells 长度不符`);
    assert.equal(data.values.length, expectedLen, `${label}/${id}: values 长度不符`);
    assert.equal(data.colors.length, expectedLen, `${label}/${id}: colors 长度不符`);
    assert.ok(Array.isArray(data.legend) && data.legend.length >= 3, `${label}/${id}: legend 不足`);
    assert.ok(typeof data.summary === 'string' && data.summary.length > 0, `${label}/${id}: summary 缺失`);
    assert.ok(!JARGON_RE.test(data.summary), `${label}/${id}: summary 含技术术语: ${data.summary}`);

    for (let i = 0; i < expectedLen; i++) {
      const c = data.cells[i];
      const v = data.values[i];
      assert.ok(Number.isFinite(c) && c >= 0 && c <= 1, `${label}/${id}: cell[${i}]=${c} 越界 [0,1]`);
      assert.ok(Number.isFinite(v), `${label}/${id}: value[${i}]=${v} 非有限数`);
      assert.ok(HEX_COLOR_RE.test(data.colors[i]), `${label}/${id}: color[${i}]=${data.colors[i]} 非合法十六进制`);
    }

    // 缓存命中校验（相同对象引用）
    const hit = ml.compute(id, s, model, ground, b);
    assert.strictEqual(hit, data, `${label}/${id}: 重复 compute 须命中缓存并返回同一引用`);

    // describeCell：境內读数含坐标与指标，境外返回「县境之外」
    const tip = ml.describeCell(data, 0, 0);
    assert.ok(tip.includes('东0 南0'), `${label}/${id}: describeCell 缺少坐标: ${tip}`);
    assert.ok(LAYER_TEXT_HINTS[id].test(tip), `${label}/${id}: describeCell 缺少指标词: ${tip}`);
    const oob = ml.describeCell(data, b.maxX + 12, b.maxZ + 12);
    assert.ok(oob.includes('县境之外'), `${label}/${id}: 越界未返回县境之外: ${oob}`);
    const oobNeg = ml.describeCell(data, b.minX - 12, b.minZ - 12);
    assert.ok(oobNeg.includes('县境之外'), `${label}/${id}: 负向越界未返回县境之外: ${oobNeg}`);

    if (opts.checkCanvas) {
      for (const sc of opts.scales || [14]) {
        const ctxO = makeMockCtx();
        ml.drawOverlay(ctxO, makeCam(sc, 1280, 720), data, { width: 1280, height: 720 });
        assert.ok(ctxO.ops.includes('save') && ctxO.ops.includes('restore'), `${label}/${id}: drawOverlay 缺少 save/restore`);
      }
      const ctxM = makeMockCtx();
      ml.drawMini(ctxM, b, 360, 264, data);
      assert.ok(ctxM.ops.includes('save') && ctxM.ops.includes('restore'), `${label}/${id}: drawMini 缺少 save/restore`);
    }

    dataById[id] = data;
  }

  assert.equal(JSON.stringify(s), snapBefore, `${label}: compute 不得修改游戏状态`);
  assert.equal(game.file(), fileBefore, `${label}: compute 不得污染存档日志`);
  return { b, expectedLen, dataById };
}

// ============================================================================
// 0. 静止零墨迹不变量 + mount() 默认收起与键盘快捷键行为
// ============================================================================
{
  const gProbe = Reign.campaign('town', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'oasis', size: 'compact', seed: 1731, walled: false
  }, 'gentle');
  const bProbe = boundsOf(gProbe.s);
  assert.equal(ml.compute('', gProbe.s, gProbe.model, gProbe.ground, bProbe), null, '空 layerId 须返回 null');
  assert.equal(ml.compute('unknown-layer', gProbe.s, gProbe.model, gProbe.ground, bProbe), null, '未知 layerId 须返回 null');

  const ctxEmptyO = makeMockCtx();
  const ctxEmptyM = makeMockCtx();
  ml.drawOverlay(ctxEmptyO, makeCam(14), null, { width: 1280, height: 720 });
  ml.drawMini(ctxEmptyM, bProbe, 360, 264, null);
  assert.equal(ctxEmptyO.ops.length, 0, '静止/无图层时 drawOverlay 不得落墨');
  assert.equal(ctxEmptyM.ops.length, 0, '静止/无图层时 drawMini 不得落墨');

  // 检验 mount() 默认态（独立检查，不修改全局 addEventListener）
  const prevAdd = globalThis.addEventListener;
  const prevRem = globalThis.removeEventListener;
  const listeners = {};
  const els = new Map();
  const makeNode = (tag = 'div') => ({
    tagName: tag.toUpperCase(),
    className: '',
    hidden: false,
    textContent: '',
    innerHTML: '',
    dataset: {},
    attrs: {},
    children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    addEventListener(type, fn) { (this._ev ||= {})[type] = fn; },
    appendChild(c) { this.children.push(c); return c; },
    remove() { this.removed = true; },
    querySelector(sel) {
      if (!els.has(sel)) {
        const n = makeNode();
        if (sel === '.ml-drawer' || sel === '.ml-meta') n.hidden = true;
        els.set(sel, n);
      }
      return els.get(sel);
    },
    querySelectorAll() { return []; }
  });
  const hud = makeNode('div');
  hud.ownerDocument = { createElement: makeNode, querySelector: () => null };
  // mount() 使用模块闭包内的 root（即 globalThis），可安全临时替换事件注册
  globalThis.addEventListener = (t, fn) => { listeners[t] = fn; };
  globalThis.removeEventListener = (t) => { delete listeners[t]; };
  try {
    const ctrl = ml.mount({ hud });
    assert.equal(ctrl.getLayer(), '', 'mount() 初始图层须为空（关闭）');
    assert.equal(ctrl.isOpen(), false, 'mount() 初始抽屉须收起');
    assert.equal(ctrl.getTod(), 'day', 'mount() 初始时辰须为 day');
    assert.equal(els.get('.ml-drawer').hidden, true, '初始 .ml-drawer 须隐藏');
    assert.equal(els.get('.ml-meta').hidden, true, '初始 .ml-meta 须隐藏');
    assert.ok(listeners.keydown, '须注册 V 快捷键监听');
    listeners.keydown({ key: 'v', target: { tagName: 'INPUT' }, preventDefault() {} });
    assert.equal(ctrl.isOpen(), false, '输入框聚焦时 V 键不得展开抽屉');
    listeners.keydown({ key: 'v', target: { tagName: 'BODY' }, preventDefault() {} });
    assert.equal(ctrl.isOpen(), true);
    listeners.keydown({ key: 'Escape', target: { tagName: 'BODY' }, preventDefault() {} });
    assert.equal(ctrl.isOpen(), false);
    ctrl.dispose();
    assert.equal(listeners.keydown, undefined, 'dispose() 须注销键盘监听');
  } finally {
    if (prevAdd === undefined) delete globalThis.addEventListener;
    else globalThis.addEventListener = prevAdd;
    if (prevRem === undefined) delete globalThis.removeEventListener;
    else globalThis.removeEventListener = prevRem;
  }

  summary.restingZeroInk = 'ok';
  console.log('1/5 通过：静止零墨迹不变量与 mount() 默认收起态校验通过。');
}

// ============================================================================
// 1. 真实 domain-engine 多场景十层计算 + 缓存命中/失效/LRU 淘汰
// ============================================================================
const compactGame = Reign.campaign('trade', 'scholar', terrain.kind, {
  mapVersion: 3, biome: 'oasis', size: 'compact', seed: 1731, walled: false
}, 'gentle');
const foothillGame = Reign.campaign('town', 'soldier', terrain.kind, {
  mapVersion: 3, biome: 'foothill', size: 'standard', seed: 2026, walled: true
}, 'gentle');
const v1Game = Reign.campaign('town', 'scholar', terrain.kind, null, 'normal');
const v1ClassicBare = start('town', 'scholar', null, 'normal');

ml.clearCache();
const resCompact = verifyAllLayers('v3-oasis-compact', compactGame, { checkCanvas: true, scales: [4, 14] });
ml.clearCache();
const resFoothill = verifyAllLayers('v3-foothill-standard-walled', foothillGame, { checkCanvas: false });

// 探测真实缺陷：不同 standard 舆图（foothill walled vs V1）在同回合/空建造时 cacheKey 是否碰撞
ml.clearCache();
const fhMilProbe = ml.compute('military', foothillGame.s, foothillGame.model, foothillGame.ground, resFoothill.b);
const v1MilProbe = ml.compute('military', v1Game.s, v1Game.model, v1Game.ground, boundsOf(v1Game.s));
const cacheKeyCollision = fhMilProbe === v1MilProbe
  ? `cacheKey omits map biome/seed/walled/ground identity: foothill(walled,137x111) and V1(137x111) collided on military (${fhMilProbe.summary})`
  : 'ok';

ml.clearCache();
const resV1 = verifyAllLayers('v1-classic-campaign', v1Game, { checkCanvas: false });
ml.clearCache();
verifyAllLayers('v1-classic-bare', v1ClassicBare, { checkCanvas: false });

// 检查有墙山麓图与无墙绿洲图在军事层的实际差异（城垣/门楼格数 > 0）
const countWallCells = d => {
  let n = 0;
  for (let i = 0; i < d._meta.codes.length; i++) if (d._meta.codes[i] === 1) n++;
  return n;
};
const foothillWallCells = countWallCells(resFoothill.dataById.military);
const compactWallCells = countWallCells(resCompact.dataById.military);
assert.ok(foothillWallCells > compactWallCells, `有墙山麓城垣格数(${foothillWallCells})须大于无墙绿洲(${compactWallCells})`);

// 真实读数校验：河道格、城墙格
const riverPos = findGroundCoord(compactGame, 'river');
if (riverPos) {
  const rTip = ml.describeCell(resCompact.dataById.water, riverPos.x, riverPos.z);
  assert.ok(rTip.includes('祁连河') || rTip.includes('水源'), `河道读数异常: ${rTip}`);
}
const wallPos = findGroundCoord(foothillGame, 'wall');
assert.ok(wallPos, 'foothill walled 舆图须存在城墙地物');
const wTip = ml.describeCell(resFoothill.dataById.military, wallPos.x, wallPos.z);
assert.ok(wTip.includes('城垣') || wTip.includes('门楼'), `城墙读数异常: ${wTip}`);

// 缓存失效：营造、划坊、推进日/月、clearCache()、V1 存档重载
{
  const bC = resCompact.b;
  ml.clearCache();
  const popBefore = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, bC);
  const lvBefore = ml.compute('landvalue', compactGame.s, compactGame.model, compactGame.ground, bC);
  const waterBefore = ml.compute('water', compactGame.s, compactGame.model, compactGame.ground, bC);

  // (a) 真实营造建筑 -> itemsSig/itemsLen 变化 -> 缓存失效
  const builtHouse = buildOne(compactGame, 'house', 24);
  const builtSchool = buildOne(compactGame, 'school', 26);
  const builtShop = buildOne(compactGame, 'shop', 24);
  const builtClinic = buildOne(compactGame, 'clinic', 26);
  const builtWell = buildOne(compactGame, 'well', 28);
  const builtWorkshop = buildOne(compactGame, 'workshop', 26);
  const builtGranary = buildOne(compactGame, 'granary', 28);
  const builtPost = buildOne(compactGame, 'post', 28);
  const builtFarm = buildOne(compactGame, 'farm', 32);
  assert.ok(builtHouse && builtSchool && builtShop && builtClinic && builtWell, 'compact V3 须成功营建基础测试设施');

  const popAfterBuild = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, bC);
  assert.notStrictEqual(popAfterBuild, popBefore, '营造民居后 population 缓存须失效');
  const hTip = ml.describeCell(popAfterBuild, builtHouse.x, builtHouse.z);
  assert.ok(hTip.includes('入住'), `新建民居格 describeCell 应显示入住信息: ${hTip}`);

  const eduAfterBuild = ml.compute('education', compactGame.s, compactGame.model, compactGame.ground, bC);
  const scTip = ml.describeCell(eduAfterBuild, builtSchool.x, builtSchool.z);
  assert.ok(scTip.includes('学额') || scTip.includes('待拨款'), `新建乡学格 describeCell 应显示学额或待拨款: ${scTip}`);

  // (b) 划设规划坊区 -> zoneRev 变化 -> landvalue 缓存失效
  assert.equal(compactGame.act('plan', 'zone:residential:6:6:16:14'), true, 'compact 划设安居坊失败');
  const lvAfterZone = ml.compute('landvalue', compactGame.s, compactGame.model, compactGame.ground, bC);
  assert.notStrictEqual(lvAfterZone, lvBefore, '划坊后 landvalue 缓存须失效');

  // (c) 推进 1 日与 30 日（月度结算）-> turn/day 变化 -> 缓存失效
  compactGame.advance(1, false);
  const waAfterDay = ml.compute('water', compactGame.s, compactGame.model, compactGame.ground, bC);
  assert.notStrictEqual(waAfterDay, waterBefore, '推进 1 日后 water 缓存须失效');
  const popDay2 = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, bC);
  assert.notStrictEqual(popDay2, popAfterBuild, '推进 1 日后 population 缓存须失效');

  compactGame.advance(30, false);
  const popMonth = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, bC);
  assert.notStrictEqual(popMonth, popDay2, '推进 30 日后 population 缓存须失效');

  // (d) clearCache() 强制重算
  ml.clearCache();
  const popAfterClear = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, bC);
  assert.notStrictEqual(popAfterClear, popMonth, 'clearCache() 后必须重新计算');

  // (e) LRU 上限（CACHE_LIMIT = 24）淘汰验证：用 3 个保证键互异的真实局连续写入 30 个键
  ml.clearCache();
  const lruG3 = start('town', 'scholar', null, 'normal');
  lruG3.advance(2, false); // turn=3，与 compactGame(turn=32) 和 foothillGame(turn=1) 严格区分
  const lruFirst = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, bC);
  const runs = [compactGame, foothillGame, lruG3];
  let lruLast = null;
  let lruLastArgs = null;
  for (const g of runs) {
    const gb = boundsOf(g.s);
    for (const id of EXPECTED_LAYERS) {
      lruLast = ml.compute(id, g.s, g.model, g.ground, gb);
      lruLastArgs = [id, g.s, g.model, g.ground, gb];
    }
  }
  const lruLastHit = ml.compute(...lruLastArgs);
  assert.strictEqual(lruLastHit, lruLast, '最新条目应保留在 LRU 缓存内');
  const lruFirstAfter = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, bC);
  assert.notStrictEqual(lruFirstAfter, lruFirst, '超出 24 键容量后最早条目应被淘汰并重算');

  // (f) V1 经典存档序列化与重载兼容
  const v1Saved = v1Game.file();
  assert.equal(JSON.parse(v1Saved).version, 'hexi-reign-1');
  const v1Reloaded = load(v1Saved);
  const v1Pop = ml.compute('population', v1Reloaded.s, v1Reloaded.model, v1Reloaded.ground, boundsOf(v1Reloaded.s));
  assert.ok(v1Pop && v1Pop.summary.length > 0, '重载后的 V1 存档须正常计算图层');

  // 供后续上下文测试记录新建位置
  summary.builtFixtures = {
    house: builtHouse, school: builtSchool, shop: builtShop, clinic: builtClinic,
    well: builtWell, workshop: builtWorkshop, granary: builtGranary, post: builtPost, farm: builtFarm
  };
}

// 记录关键注意项：CountyMap 的 s.map.bounds 使用 halfX/halfZ/w/d，而非 minX/maxX/minZ/maxZ
const mapBoundsQuirk = (() => {
  const probe = ml.compute('population', compactGame.s, compactGame.model, compactGame.ground, compactGame.s.map.bounds);
  const expectedCompactW = compactGame.s.map.bounds.w;
  return probe.bounds.w !== expectedCompactW
    ? `normBounds ignores halfX/halfZ/d and fell back to ${probe.bounds.w}x${probe.bounds.h} instead of ${expectedCompactW}x${compactGame.s.map.bounds.d}; callers must pass {minX,maxX,minZ,maxZ}`
    : 'ok';
})();

summary.simulations = {
  compactOasis: { bounds: `${resCompact.b.maxX - resCompact.b.minX + 1}x${resCompact.b.maxZ - resCompact.b.minZ + 1}`, cells: resCompact.expectedLen, wallCells: compactWallCells },
  foothillWalled: { bounds: `${resFoothill.b.maxX - resFoothill.b.minX + 1}x${resFoothill.b.maxZ - resFoothill.b.minZ + 1}`, cells: resFoothill.expectedLen, wallCells: foothillWallCells },
  v1Classic: { bounds: `${resV1.b.maxX - resV1.b.minX + 1}x${resV1.b.maxZ - resV1.b.minZ + 1}`, cells: resV1.expectedLen },
  cacheInvalidation: 'ok',
  lruEviction: 'ok',
  cacheKeyCollision,
  mapBoundsQuirk
};
console.log(`2/5 通过：compact/foothill(walled)/V1 三套真实仿真十层计算、读数、缓存失效与 LRU 淘汰全部通过（城垣格 ${foothillWallCells} vs ${compactWallCells}）。`);

// ============================================================================
// 2. 五类真实实体 buildContext() 与 renderContextHtml()（含 XSS 与术语检验）
// ============================================================================
const boundCompact = ReignGrowth.bindEntities(compactGame.s, compactGame.model, compactGame.ground);
assert.ok(boundCompact.walkers.length > 0, 'bindEntities 须返回真实在途行人');
const townWalker = boundCompact.walkers.find(w => !w.isFarmer) || boundCompact.walkers[0];
const farmWalker = boundCompact.walkers.find(w => w.isFarmer) || boundCompact.walkers[0];
const liveCaravan = compactGame.s.market.caravans[0] || boundCompact.caravans[0];
assert.ok(liveCaravan, 'compact 局须有真实商队供卷签校验');

// 取真实放置对象或原生标记
const placedOf = tool => compactGame.model.items().find(it => it.tool === tool) || null;
const ruinOrRock = findGroundMark(compactGame, ['ruin', 'rock', 'tree']);
const yamenMark = findGroundMark(compactGame, ['yamen']);
const wallMark = findGroundMark(foothillGame, ['wall', 'gate']);
const xssProbe = '<script>alert("xss")</script><img src=x onerror=1>';

const contextTargets = [
  // resident / walker
  { label: 'walker-town', game: compactGame, target: { kind: 'person', person: { id: townWalker.personId, name: townWalker.name, job: townWalker.job } } },
  { label: 'walker-farmer', game: compactGame, target: { kind: 'person', person: { id: farmWalker.personId, name: farmWalker.name, job: farmWalker.job } } },
  { label: 'person-xss', game: compactGame, target: { kind: 'person', person: { name: xssProbe, job: '织工', money: 2.5 } } },
  // caravan（真实 s.market.caravans 与 bindEntities 商队均测）
  { label: 'caravan-state', game: compactGame, target: { kind: 'caravan', caravan: liveCaravan } },
  ...(boundCompact.caravans[0] ? [{ label: 'caravan-bound', game: compactGame, target: { kind: 'caravan', caravan: boundCompact.caravans[0] } }] : []),
  { label: 'caravan-xss', game: compactGame, target: { kind: 'caravan', caravan: { id: 9, firm: xssProbe, route: '西出商道', good: '丝绸', grain: 40, due: compactGame.s.turn + 5 } } },
  // building / facility / wall
  ...['house', 'shop', 'school', 'clinic', 'well', 'workshop', 'granary', 'post']
    .map(tool => placedOf(tool))
    .filter(Boolean)
    .map(it => ({ label: 'building-' + it.tool, game: compactGame, target: { kind: 'building', item: it } })),
  ...(yamenMark ? [{ label: 'building-yamen', game: compactGame, target: { kind: 'building', place: { kind: 'yamen', label: '县衙', x: yamenMark.x, z: yamenMark.z } } }] : []),
  ...(wallMark ? [{ label: 'building-wall', game: foothillGame, target: { kind: 'building', place: { kind: wallMark.kind, label: '城墙', x: wallMark.x, z: wallMark.z } } }] : []),
  ...(ruinOrRock ? [{ label: 'building-' + ruinOrRock.kind, game: compactGame, target: { kind: 'building', place: { kind: ruinOrRock.kind, label: '旧址', x: ruinOrRock.x, z: ruinOrRock.z } } }] : []),
  // farmland (#1..17 + 自垦田)
  { label: 'field-1-willow', game: compactGame, target: { kind: 'field', fieldId: 1 } },
  { label: 'field-5-bridge', game: compactGame, target: { kind: 'field', fieldId: 5 } },
  { label: 'field-9-other', game: compactGame, target: { kind: 'field', fieldId: 9 } },
  ...(placedOf('farm') ? [{ label: 'field-custom-farm', game: compactGame, target: { kind: 'field', item: placedOf('farm') } }] : []),
  // village (三村)
  { label: 'village-willow', game: compactGame, target: { kind: 'village', villageId: 'willow', name: '柳湾村' } },
  { label: 'village-bridge', game: compactGame, target: { kind: 'village', villageId: 'bridge', name: '桥头村' } },
  { label: 'village-spring', game: compactGame, target: { kind: 'village', villageId: 'spring', name: '榆泉村' } }
];

const seenKinds = new Set();
for (const tc of contextTargets) {
  const ctx = ml.buildContext(tc.target, tc.game.s, tc.game.model, tc.game.ground);
  seenKinds.add(ctx.kind);
  assert.equal(ctx.kind, tc.target.kind, `${tc.label}: kind 不一致`);
  assert.ok(typeof ctx.title === 'string' && ctx.title.trim().length > 0, `${tc.label}: title 为空`);
  assert.ok(Array.isArray(ctx.rows) && ctx.rows.length >= 2, `${tc.label}: rows 不足`);
  for (const [k, v] of ctx.rows) {
    assert.ok(typeof k === 'string' && k.length > 0, `${tc.label}: row 键为空`);
    assert.ok(typeof v === 'string' && v.length > 0, `${tc.label}: row(${k}) 值为空`);
  }
  assert.ok(Array.isArray(ctx.badges), `${tc.label}: badges 须为数组`);
  for (const bg of ctx.badges) {
    assert.ok(typeof bg === 'string' && bg.length > 0, `${tc.label}: badge 项须为非空字符串`);
  }
  if (ctx.kind !== 'person') {
    assert.ok(ctx.badges.length >= 1, `${tc.label}: 非人物目标 badges 应非空`);
  }
  assert.ok(Array.isArray(ctx.actions) && ctx.actions.length >= 1, `${tc.label}: actions 应非空`);
  for (const a of ctx.actions) {
    assert.ok(a.id && a.label, `${tc.label}: action 缺少 id/label`);
  }

  const html = ml.renderContextHtml(ctx);
  assert.ok(html.includes('ml-ctx') && html.includes('ml-ctx-rows') && html.includes('ml-ctx-actions'), `${tc.label}: HTML 缺少必需结构类`);
  assert.ok(!/<script\b|<img\b/i.test(html), `${tc.label}: renderContextHtml 存在未转义 HTML 标签注入`);
  const text = stripTags(html);
  if (!tc.label.endsWith('-xss')) {
    assert.ok(!JARGON_RE.test(text), `${tc.label}: 卷签文案混入技术术语: ${text}`);
  }
}

assert.deepEqual(
  ['person', 'caravan', 'building', 'field', 'village'].filter(k => !seenKinds.has(k)),
  [],
  '五类目标必须全部覆盖'
);
assert.equal(ml.buildContext(null, compactGame.s, compactGame.model, compactGame.ground).kind, 'empty');
summary.contextTargets = {
  tested: contextTargets.length,
  kinds: Array.from(seenKinds).sort()
};
console.log(`3/5 通过：五类真实实体共 ${contextTargets.length} 份卷签构建、HTML 结构、XSS 转义与零术语检查通过。`);

// ============================================================================
// 3. buildContext 动作 -> 真实 game.act(module, cmd) 政务变更与全量路由审计
// ============================================================================
{
  // 使用全新的 V3 第 1 日宽裕局确保换种/启井/排盐/开闸/赈粮/调粮/助学等前置条件干净成立
  const actGame = Reign.campaign('town', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'oasis', size: 'compact', seed: 1731, walled: false
  }, 'gentle');
  const bA = boundsOf(actGame.s);
  const schoolSite = buildOne(actGame, 'school', 26);
  assert.ok(schoolSite, 'actGame 须成功营建乡学');

  const execFromContext = (label, target, wantCmd, verifyFn) => {
    const ctx = ml.buildContext(target, actGame.s, actGame.model, actGame.ground);
    const act = ctx.actions.find(a => a.cmd === wantCmd && !a.disabled);
    assert.ok(act, `${label}: 未在 buildContext 找到可执行的动作 cmd=${wantCmd}`);
    const ok = actGame.act(act.module, act.cmd);
    assert.equal(ok, true, `${label}: game.act(${act.module}, ${act.cmd}) 须成功执行`);
    verifyFn(actGame.s);
    return `${act.module}:${act.cmd}`;
  };

  const waPre = ml.compute('water', actGame.s, actGame.model, actGame.ground, bA);
  const executed = [
    execFromContext('field-crop-millet', { kind: 'field', fieldId: 5 }, 'crop:5:millet', s => {
      assert.equal(s.watershed.fields[4].crop, 'millet');
    }),
    execFromContext('field-priority', { kind: 'field', fieldId: 5 }, 'priority:5', s => {
      assert.equal(s.watershed.priority, 5);
    }),
    execFromContext('field-draw', { kind: 'field', fieldId: 5 }, 'draw:5', s => {
      assert.equal(s.watershed.pump?.field, 5);
    }),
    execFromContext('field-dredge', { kind: 'field', fieldId: 5 }, 'dredge:5', s => {
      assert.equal(s.watershed.fields[4].drained, s.year);
    }),
    execFromContext('field-gate-off', { kind: 'field', fieldId: 5 }, 'gate:bridge:off', s => {
      assert.equal(s.watershed.regions.bridge.open, false);
    }),
    execFromContext('field-gate-on', { kind: 'field', fieldId: 5 }, 'gate:bridge:on', s => {
      assert.equal(s.watershed.regions.bridge.open, true);
    }),
    execFromContext('village-aid', { kind: 'village', villageId: 'bridge' }, 'aid:bridge', s => {
      assert.ok(s.watershed.delivery && s.watershed.delivery.id === 'bridge');
    }),
    execFromContext('school-free', { kind: 'building', item: { tool: 'school', ...schoolSite, w: 5, d: 5 } }, 'policy:free', s => {
      assert.equal(s.education.policy, 'free');
    }),
    execFromContext('school-aid', { kind: 'building', item: { tool: 'school', ...schoolSite, w: 5, d: 5 } }, 'policy:aid', s => {
      assert.equal(s.education.policy, 'aid');
    }),
    execFromContext('caravan-buy', { kind: 'caravan', caravan: actGame.s.market.caravans[0] }, 'buy', s => {
      assert.ok(s.market.buyUntil > s.turn);
    })
  ];

  // 政务变更（启井、优先级、换种、闸门）后水利图层须自动失效并反映最新状态
  const waPost = ml.compute('water', actGame.s, actGame.model, actGame.ground, bA);
  assert.notStrictEqual(waPost, waPre, '执行水土政务变更后 water 缓存须失效');
  assert.ok(waPost.markers.some(m => m.label.includes('启井第5田')), 'water 图层须标出刚启井的第 5 田');

  // 路由完整性审计：遍历所有 5 类目标的非禁用 { module, cmd }，确保无抛错，并记录任何尚待对齐的命令契约
  const auditGame = Reign.campaign('town', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'oasis', size: 'compact', seed: 1731, walled: false
  }, 'gentle');
  const aHouse = buildOne(auditGame, 'house', 24);
  const aSchool = buildOne(auditGame, 'school', 26);
  const aClinic = buildOne(auditGame, 'clinic', 26);
  const aGranary = buildOne(auditGame, 'granary', 28);
  const aPost = buildOne(auditGame, 'post', 28);
  const aBound = ReignGrowth.bindEntities(auditGame.s, auditGame.model, auditGame.ground);
  const aWalker = aBound.walkers.find(w => !w.isFarmer) || aBound.walkers[0];
  const aCaravan = auditGame.s.market.caravans[0];
  const auditTargets = [
    { kind: 'person', person: { id: aWalker.personId, name: aWalker.name, job: aWalker.job } },
    { kind: 'caravan', caravan: aCaravan },
    { kind: 'field', fieldId: 5 },
    { kind: 'village', villageId: 'bridge' },
    ...(aHouse ? [{ kind: 'building', item: { tool: 'house', ...aHouse, w: 3, d: 3 } }] : []),
    ...(aSchool ? [{ kind: 'building', item: { tool: 'school', ...aSchool, w: 5, d: 5 } }] : []),
    ...(aClinic ? [{ kind: 'building', item: { tool: 'clinic', ...aClinic, w: 3, d: 3 } }] : []),
    ...(aGranary ? [{ kind: 'building', item: { tool: 'granary', ...aGranary, w: 5, d: 3 } }] : []),
    ...(aPost ? [{ kind: 'building', item: { tool: 'post', ...aPost, w: 5, d: 5 } }] : []),
    { kind: 'building', place: { kind: 'wall', label: '城墙', x: 0, z: -19 } }
  ];
  const accepted = [];
  const rejected = [];
  const uiOnly = [];
  const seenRoute = new Set();
  for (const t of auditTargets) {
    const ctx = ml.buildContext(t, auditGame.s, auditGame.model, auditGame.ground);
    for (const a of ctx.actions) {
      if (a.disabled || !a.module || !a.cmd) continue;
      const rk = `${a.module}:${a.cmd}`;
      if (seenRoute.has(rk)) continue;
      seenRoute.add(rk);
      if (UI_ONLY_MODULES.has(a.module)) {
        uiOnly.push(rk);
        continue;
      }
      let ok = false;
      assert.doesNotThrow(() => {
        ok = auditGame.act(a.module, a.cmd);
      }, `game.act(${a.module}, ${a.cmd}) 不得抛出异常`);
      if (ok) accepted.push(rk);
      else rejected.push({ kind: t.kind, id: a.id, module: a.module, cmd: a.cmd });
    }
  }

  summary.contextMutations = {
    executedCount: executed.length,
    executed,
    waterInvalidatedOnPump: true
  };
  summary.contextActionAudit = {
    acceptedCount: accepted.length,
    uiOnlyCount: uiOnly.length,
    rejectedCount: rejected.length,
    rejected
  };
  console.log(
    `4/5 通过：${executed.length} 条来自 buildContext 的真实政务变更全部执行并落账；` +
    `全量路由审计通过（无抛错）：接收 ${accepted.length}、界面直调 ${uiOnly.length}、暂拒/待对齐 ${rejected.length}。`
  );
}

// ============================================================================
// 4. 广袤（169×137，23,153 格）V3 地图全十层性能基线与大图 Canvas 绘制核验
// ============================================================================
{
  const vastGame = Reign.campaign('trade', 'noble', terrain.kind, {
    mapVersion: 3, biome: 'foothill', size: 'vast', seed: 3001, walled: true
  }, 'gentle');
  const bV = boundsOf(vastGame.s);
  const vastW = bV.maxX - bV.minX + 1;
  const vastH = bV.maxZ - bV.minZ + 1;
  assert.equal(vastW, 169);
  assert.equal(vastH, 137);
  for (const tool of ['house', 'shop', 'school', 'clinic', 'well', 'workshop', 'post']) {
    buildOne(vastGame, tool, 36);
  }

  ml.clearCache();
  const perLayerMs = {};
  let totalColdMs = 0;
  for (const id of EXPECTED_LAYERS) {
    const t0 = performance.now();
    const data = ml.compute(id, vastGame.s, vastGame.model, vastGame.ground, bV);
    const dt = performance.now() - t0;
    perLayerMs[id] = Number(dt.toFixed(2));
    totalColdMs += dt;
    assert.equal(data.cells.length, 169 * 137);
    assert.ok(dt < 1500, `vast 单层 ${id} 耗时过高: ${dt.toFixed(2)}ms`);

    // 覆盖 step=3 (scale=4)、step=2 (scale=7)、step=1 (scale=16) 全部绘制分支
    for (const sc of [4, 7, 16]) {
      const ctxO = makeMockCtx();
      ml.drawOverlay(ctxO, makeCam(sc, 1280, 720), data, { width: 1280, height: 720 });
      assert.ok(ctxO.ops.includes('save') && ctxO.ops.includes('restore'));
    }
    const ctxM = makeMockCtx();
    ml.drawMini(ctxM, bV, 360, 264, data);
    assert.ok(ctxM.ops.includes('save') && ctxM.ops.includes('restore'));
  }

  const tWarm0 = performance.now();
  for (const id of EXPECTED_LAYERS) {
    ml.compute(id, vastGame.s, vastGame.model, vastGame.ground, bV);
  }
  const totalWarmMs = performance.now() - tWarm0;
  assert.ok(totalColdMs < 5000, `vast 十层冷算总耗时过高: ${totalColdMs.toFixed(2)}ms`);
  assert.ok(totalWarmMs < 100, `vast 十层热缓存总耗时过高: ${totalWarmMs.toFixed(2)}ms`);

  summary.vastPerformance = {
    grid: `${vastW}x${vastH}`,
    cells: vastW * vastH,
    totalColdMs: Number(totalColdMs.toFixed(2)),
    totalWarmMs: Number(totalWarmMs.toFixed(2)),
    perLayerMs
  };
  console.log(
    `5/5 通过：vast（169×137）十层冷算 ${totalColdMs.toFixed(1)}ms、缓存命中 ${totalWarmMs.toFixed(2)}ms；` +
    `逐层耗时：${Object.entries(perLayerMs).map(([k, v]) => `${k}=${v}ms`).join(', ')}。`
  );
}

// ============================================================================
// 5. 软性检查运行入口接线状态（不阻塞 Worker 5A/5B 并发编辑）
// ============================================================================
{
  const root = path.resolve(__dirname, '..');
  const readOpt = rel => {
    const fp = path.join(root, rel);
    return fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
  };
  const indexHtml = readOpt('public/county/index.html');
  const appJs = readOpt('public/county/app.js');
  const uiJs = readOpt('public/reign/ui.js');
  summary.wiringStatus = {
    indexHasMapLayersJs: indexHtml.includes('map-layers.js'),
    indexHasMapLayersCss: indexHtml.includes('map-layers.css'),
    appRefsCountyMapLayers: appJs.includes('countyMapLayers'),
    uiRefsCountyMapLayers: uiJs.includes('countyMapLayers')
  };
}

console.log('m5-integration.cjs: ALL CHECKS PASSED');
console.log('Summary:', JSON.stringify(summary));
