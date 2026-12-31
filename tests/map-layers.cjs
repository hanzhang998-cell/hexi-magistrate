'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const jsPath = path.join(root, 'public/county/map-layers.js');
const cssPath = path.join(root, 'public/county/map-layers.css');
const jsSrc = fs.readFileSync(jsPath, 'utf8');
const cssSrc = fs.readFileSync(cssPath, 'utf8');

// 1. Offline compliance & SwiftShader safety check (identical regex to tests/pc-assets.cjs)
const forbidden = /(?:@import\s|\burl\(\s*["']?(?!data:|#)[^)]*\)|\b(?:fetch|import)\s*\(|new\s+(?:XMLHttpRequest|WebSocket|Audio|Image)\b)/;
assert(!forbidden.test(jsSrc), 'map-layers.js violates offline asset compliance');
assert(!forbidden.test(cssSrc), 'map-layers.css violates offline asset compliance');
assert(!/backdrop-filter\s*:\s*blur/i.test(cssSrc), 'map-layers.css must not use backdrop-filter: blur');

// Load map-layers.js into a clean global context with optional Reign stubs
function loadModule(extraGlobals = {}) {
  const ctx = vm.createContext({
    console,
    Math,
    Map,
    Set,
    Array,
    Object,
    Float32Array,
    Uint8Array,
    Uint16Array,
    Int16Array,
    Number,
    String,
    Boolean,
    JSON,
    innerWidth: 1280,
    innerHeight: 720,
    ...extraGlobals
  });
  ctx.globalThis = ctx;
  vm.runInContext(jsSrc, ctx, { filename: jsPath });
  return ctx.countyMapLayers;
}

const ml = loadModule();
assert(ml, 'countyMapLayers must be exported on globalThis');
assert.equal(ml.layers.length, 10, 'must define exactly 10 thematic layers');
const expectedIds = [
  'population', 'landvalue', 'employment', 'education', 'water',
  'security', 'commerce', 'hazard', 'military', 'transport'
];
assert.deepEqual(Array.from(ml.layers, l => l.id), expectedIds);
assert.equal(ml.tods.length, 4);

// Ground and model fixtures
const ground = (x, z) => {
  if (Math.abs(x - 36) <= 1) return 'river';
  if (z === 0 && x >= 34 && x <= 38) return 'bridge';
  if (z === 0 && Math.abs(x) <= 25) return 'road';
  if (x === 0 && Math.abs(z) <= 20) return 'road';
  if (Math.abs(x) === 23 && Math.abs(z) <= 19) return 'wall';
  if (Math.abs(z) === 19 && Math.abs(x) <= 23) return (x === 0 && z === 19) ? 'gate' : 'wall';
  if (x >= 52 && x <= 56 && z >= 7 && z <= 11) return 'field';
  if (x >= -10 && x <= -6 && z >= -11 && z <= -7) return 'yamen';
  if (x >= -20 && x <= -16 && z >= -13 && z <= -9) return 'camp';
  if (x >= 2 && x <= 6 && z >= 6 && z <= 10) return 'shop';
  return null;
};

const items = [
  { tool: 'house', x: 10, z: 10, w: 3, d: 3, rotation: 0 },
  { tool: 'shop', x: 16, z: 10, w: 5, d: 3, rotation: 0 },
  { tool: 'bazaar', x: -12, z: 8, w: 7, d: 5, rotation: 0 },
  { tool: 'school', x: -6, z: 15, w: 5, d: 5, rotation: 0 },
  { tool: 'academy', x: 14, z: -12, w: 7, d: 5, rotation: 0 },
  { tool: 'clinic', x: -14, z: 14, w: 3, d: 3, rotation: 0 },
  { tool: 'well', x: 50, z: 10, w: 3, d: 3, rotation: 0 },
  { tool: 'workshop', x: 20, z: 4, w: 5, d: 3, rotation: 0 },
  { tool: 'granary', x: 18, z: -4, w: 5, d: 3, rotation: 0 },
  { tool: 'post', x: -28, z: 2, w: 5, d: 5, rotation: 0 },
  { tool: 'fort', x: -34, z: -14, w: 9, d: 7, rotation: 0 },
  { tool: 'watch', x: 0, z: 12, w: 3, d: 3, rotation: 0 },
  { tool: 'road', x: 26, z: 0, w: 1, d: 1, rotation: 0 },
  { tool: 'canal', x: 38, z: 9, w: 1, d: 1, rotation: 0 },
  { tool: 'canal', x: 39, z: 9, w: 1, d: 1, rotation: 0 },
  { tool: 'canal', x: 48, z: 9, w: 1, d: 1, rotation: 0 }, // disconnected segment
  { tool: 'bridge', x: 39, z: 9, w: 1, d: 1, rotation: 0, under: [{ tool: 'canal', x: 39, z: 9, w: 1, d: 1, rotation: 0 }] },
  { tool: 'farm', x: 50, z: 20, w: 5, d: 3, rotation: 0 },
  { tool: 'tree', x: 40, z: -4, w: 1, d: 1, rotation: 0 },
  { tool: 'wall', x: -26, z: 10, w: 1, d: 1, rotation: 0 },
  { tool: 'gate', x: 0, z: 19, w: 5, d: 3, rotation: 0 }
];
const model = { items: () => items };

const sampleState = {
  turn: 42,
  year: 1,
  day: 130,
  homes: 510,
  money: 120,
  grain: 80,
  price: 1.85,
  order: 62,
  defense: 58,
  irrigated: 92,
  drought: false,
  city: { tier: 2 },
  frontier: { stage: 2, ring: 1 },
  living: {
    old: 120,
    waiting: [999],
    people: [{ id: 101, name: '李安', job: '木匠', address: '10,10', money: 3.5, wage: 0.45 }],
    houses: [{ x: 10, z: 10, level: 2, capacity: 12, ids: [101, 102, 103] }]
  },
  privateWorks: { lots: [{ x: 16, z: 10, tool: 'shop', owner: '河西商会' }] },
  tenure: { history: [{ action: '征地' }] },
  employment: {
    employed: 42,
    slots: 80,
    workers: { 101: { site: '20,4', distance: 8 } },
    sites: [
      { key: '20,4', x: 20, z: 4, tool: 'workshop', built: true, name: '工坊', capacity: 12, bonus: 40, open: true, ids: [101, 102] },
      { key: '-12,8', x: -12, z: 8, tool: 'bazaar', built: true, name: '西域大市', capacity: 15, bonus: 39, open: false, ids: [] }
    ]
  },
  education: {
    graduates: 5,
    schools: [
      { key: 'school@-6,15', kind: 'school', name: '乡学', x: -6, z: 15, capacity: 12, active: true, ids: [101, 102, 103] },
      { key: 'academy@14,-12', kind: 'academy', name: '州学', x: 14, z: -12, capacity: 16, active: false, ids: [] }
    ],
    children: { 101: { id: 101, school: 'school@-6,15', qualification: '' } }
  },
  watershed: {
    weather: 'flood',
    bank: false,
    sick: 3,
    priority: 5,
    pump: { field: 5, end: 50 },
    regions: {
      willow: { open: true, trust: 64 },
      bridge: { open: false, trust: 40 },
      other: { open: true, trust: 70 }
    },
    fields: Array.from({ length: 17 }, (_, i) => ({
      id: i + 1, crop: i % 3 === 0 ? 'wheat' : i % 3 === 1 ? 'millet' : 'bean',
      soil: 82 + (i % 6), salt: 8 + (i % 10) * 2
    }))
  },
  villages: {
    homes: {
      willow: { name: '柳湾村', x: 17, z: 47 },
      bridge: { name: '桥头村', x: 49, z: -12 },
      spring: { name: '榆泉村', x: -43, z: -28 },
      city: { name: '县城老坊', x: 0, z: 0 }
    },
    rows: [
      { id: 1, home: 'willow', work: true, school: 'willow', sick: 0, displaced: false, debt: 0, wage: 0.2 },
      { id: 2, home: 'bridge', work: false, school: '', sick: 2, displaced: true, debt: 4, wage: 0 }
    ],
    schools: [{ id: 'night-6,15', x: -6, z: 15, name: '乡学夜课', tool: 'school' }],
    moves: 2
  },
  market: {
    stock: 140,
    open: true,
    caravans: [
      { id: 1, grain: 48, public: false, due: 49, route: '西出商道', rerouted: false },
      { id: 2, grain: 60, public: true, due: 47, route: '官运粮车', rerouted: false }
    ]
  },
  justice: { cases: [{ kind: 'lease', title: '田契争诉', status: 'open' }] },
  border: { roster: [{ id: 1 }, { id: 2 }, { id: 3 }] }
};

// Stub Canvas2D context that records & checks for NaN coordinates
function makeStubCtx() {
  const ops = [];
  const checkNums = (name, args) => {
    for (const a of args) {
      if (typeof a === 'number') {
        assert(Number.isFinite(a), 'Canvas2D ' + name + ' received non-finite coord: ' + a);
      }
    }
    ops.push(name);
  };
  return {
    ops,
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    beginPath() { ops.push('beginPath'); },
    closePath() {},
    moveTo(...a) { checkNums('moveTo', a); },
    lineTo(...a) { checkNums('lineTo', a); },
    fill() { ops.push('fill'); },
    stroke() { ops.push('stroke'); },
    fillRect(...a) { checkNums('fillRect', a); },
    strokeRect(...a) { checkNums('strokeRect', a); },
    arc(...a) { checkNums('arc', a); },
    ellipse(...a) { checkNums('ellipse', a); },
    fillText(t, x, y) { checkNums('fillText', [x, y]); },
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

function makeCam(scaleVal = 16, sizeVal = 40) {
  return {
    view: { x: 0, z: 0, size: sizeVal, a: 0.2, p: 0.85 },
    scale: () => scaleVal,
    point: (u, v) => ({ x: (u - 640) / scaleVal, z: (v - 360) / scaleVal }),
    screen: (x, z, y = 0) => [640 + x * scaleVal, 360 + (z - y * 0.5) * scaleVal * 0.85]
  };
}

// 2. Test all 10 layers across standard, compact, vast bounds + free-build (s === null)
const boundsList = [
  { name: 'compact', bounds: { minX: -48, maxX: 48, minZ: -36, maxZ: 36 } },
  { name: 'standard', bounds: { minX: -68, maxX: 68, minZ: -55, maxZ: 55 } },
  { name: 'vast', bounds: { minX: -84, maxX: 84, minZ: -68, maxZ: 68 } }
];

for (const { name: bName, bounds } of boundsList) {
  const expectedLen = (bounds.maxX - bounds.minX + 1) * (bounds.maxZ - bounds.minZ + 1);
  for (const mode of [{ label: 'free', state: null }, { label: 'reign', state: sampleState }]) {
    const snapBefore = mode.state ? JSON.stringify(mode.state) : '';
    for (const layer of ml.layers) {
      const data = ml.compute(layer.id, mode.state, model, ground, bounds);
      assert(data, layer.id + ' should return data');
      assert.equal(data.cells.length, expectedLen, layer.id + ' cells length on ' + bName);
      assert.equal(data.values.length, expectedLen, layer.id + ' values length on ' + bName);
      assert.equal(data.colors.length, expectedLen, layer.id + ' colors length on ' + bName);
      assert(data.legend.length >= 3, layer.id + ' legend should have entries');
      assert(typeof data.summary === 'string' && data.summary.length > 0, layer.id + ' summary required');
      for (let i = 0; i < data.cells.length; i++) {
        const v = data.cells[i];
        assert(Number.isFinite(v) && v >= 0 && v <= 1, layer.id + ' cell out of 0..1: ' + v);
        assert(typeof data.colors[i] === 'string' && data.colors[i].startsWith('#'), layer.id + ' color invalid');
      }
      // describeCell check
      const tip = ml.describeCell(data, 10, 10);
      assert(tip.includes('东10 南10'), layer.id + ' tooltip missing coords: ' + tip);
      assert(ml.describeCell(data, 999, 999).includes('县境之外'));

      // Cache hit check
      const hit = ml.compute(layer.id, mode.state, model, ground, bounds);
      assert.strictEqual(hit, data, layer.id + ' repeated compute must hit static cache');

      // Render overlay & mini checks (zero NaN coords)
      const ctxOverlay = makeStubCtx();
      const ctxMini = makeStubCtx();
      ml.drawOverlay(ctxOverlay, makeCam(bName === 'vast' ? 7 : 16), data, { width: 1280, height: 720 });
      ml.drawMini(ctxMini, bounds, 360, 264, data);
      assert(ctxOverlay.ops.includes('save') && ctxOverlay.ops.includes('restore'));
      assert(ctxMini.ops.includes('fillRect'));
    }
    if (mode.state) {
      assert.equal(JSON.stringify(mode.state), snapBefore, 'compute() must never mutate game state');
    }
  }
}

// 3. Cache invalidation & clearCache() test
const stdBounds = boundsList[1].bounds;
const lv1 = ml.compute('landvalue', sampleState, model, ground, stdBounds);
ml.clearCache();
const lv2 = ml.compute('landvalue', sampleState, model, ground, stdBounds);
assert.notStrictEqual(lv1, lv2, 'clearCache() must force recomputation');
const lv3 = ml.compute('landvalue', { ...sampleState, turn: 43 }, model, ground, stdBounds);
assert.notStrictEqual(lv2, lv3, 'turn change must invalidate cache');
const wa1 = ml.compute('water', sampleState, model, ground, stdBounds);
const wa2 = ml.compute('water', { ...sampleState, watershed: { ...sampleState.watershed, weather: 'dry' } }, model, ground, stdBounds);
assert.notStrictEqual(wa1, wa2, 'weather change must invalidate cache');

// 4. Optional ReignGrowth / ReignPlan / ReignEconomy / ReignTenure integration check
const mlWithReign = loadModule({
  ReignGrowth: {
    evaluateGrid: (_s, _m, _g, eb) => ({
      bounds: eb,
      landValue: () => 9,
      shopAppeal: () => 14,
      roadDist: () => 1,
      jobDist: () => 3,
      zoneAt: () => 'commercial'
    })
  },
  ReignPlan: { zoneAt: () => 'commercial' },
  ReignEconomy: { register: () => Array.from({ length: 17 }, (_, i) => ({ field: i + 1, homes: 6, water: 4 })) },
  ReignTenure: { cell: () => ({ kind: 'trade', owner: '河西商会', id: 0 }) }
});
const lvReign = mlWithReign.compute('landvalue', sampleState, model, ground, stdBounds);
assert(mlWithReign.describeCell(lvReign, 10, 10).includes('商地'), 'should display tenure kind');
assert(mlWithReign.describeCell(lvReign, 10, 10).includes('9'), 'should reflect ReignGrowth.evaluateGrid landValue');
const waReign = mlWithReign.compute('water', sampleState, model, ground, stdBounds);
assert(mlWithReign.describeCell(waReign, 54, 9).includes('得水'), 'should display field water ratio');

// 5. buildContext() & renderContextHtml() across all 5 entity kinds + XSS escaping
const xss = '<script>alert("x")</script>';
const ctxTests = [
  { kind: 'person', person: { id: 101 } },
  { kind: 'person', person: { name: xss, job: '木匠', money: 1.5 } },
  { kind: 'caravan', caravan: { id: 7, firm: xss, route: '西出商道', good: '布匹', grain: 35, due: 48, public: false } },
  { kind: 'building', item: { tool: 'school', x: -6, z: 15, w: 5, d: 5 } },
  { kind: 'building', item: { tool: 'academy', x: 14, z: -12, w: 7, d: 5 } },
  { kind: 'building', item: { tool: 'clinic', x: -14, z: 14, w: 3, d: 3 } },
  { kind: 'building', item: { tool: 'granary', x: 18, z: -4, w: 5, d: 3 } },
  { kind: 'building', item: { tool: 'wall', x: -26, z: 10, w: 1, d: 1 } },
  { kind: 'building', item: { tool: 'gate', x: 0, z: 19, w: 5, d: 3 } },
  { kind: 'building', item: { tool: 'house', x: 10, z: 10, w: 3, d: 3 } },
  { kind: 'building', item: { tool: 'shop', x: 16, z: 10, w: 5, d: 3 } },
  { kind: 'building', item: { tool: 'well', x: 50, z: 10, w: 3, d: 3 } },
  { kind: 'building', item: { tool: 'workshop', x: 20, z: 4, w: 5, d: 3 } },
  { kind: 'building', item: { tool: 'post', x: -28, z: 2, w: 5, d: 5 } },
  { kind: 'building', item: { tool: 'fort', x: -34, z: -14, w: 9, d: 7 } },
  { kind: 'building', place: { kind: 'ruin', label: '废址', x: 12, z: -20 } },
  { kind: 'building', place: { kind: 'rock', label: '荒石', x: -20, z: 22 } },
  { kind: 'building', item: { tool: 'tree', x: 40, z: -4, w: 1, d: 1 } },
  { kind: 'field', fieldId: 5 },
  { kind: 'field', item: { tool: 'farm', x: 50, z: 20, w: 5, d: 3 } },
  { kind: 'village', villageId: 'bridge', name: '桥头村', x: 49, z: -12 }
];

for (const target of ctxTests) {
  const ctx = ml.buildContext(target, sampleState, model, ground);
  assert.equal(ctx.kind, target.kind);
  assert(ctx.title && ctx.rows.length >= 2 && ctx.actions.length >= 2, 'incomplete context for ' + target.kind);
  const html = ml.renderContextHtml(ctx);
  assert(html.includes('ml-ctx') && html.includes('ml-ctx-rows') && html.includes('ml-ctx-actions'));
  assert(!html.includes('<script>'), 'renderContextHtml must escape HTML');

  // Also test free-build (s === null) safety
  const freeCtx = ml.buildContext(target, null, model, ground);
  assert.equal(freeCtx.kind, target.kind);
  assert(ml.renderContextHtml(freeCtx).includes('ml-ctx'));
}

// Specific action ID assertions
const fieldCtx = ml.buildContext({ kind: 'field', fieldId: 5 }, sampleState, model, ground);
assert(fieldCtx.actions.some(a => a.cmd === 'crop:5:wheat'));
assert(fieldCtx.actions.some(a => a.cmd === 'crop:5:millet'));
assert(fieldCtx.actions.some(a => a.cmd === 'crop:5:bean'));
assert(fieldCtx.actions.some(a => a.cmd === 'draw:5'));
assert(fieldCtx.actions.some(a => a.cmd === 'dredge:5'));
assert(fieldCtx.actions.some(a => a.cmd === 'priority:5'));
assert(fieldCtx.actions.some(a => a.cmd === 'gate:bridge:on'));

const vilCtx = ml.buildContext({ kind: 'village', villageId: 'bridge' }, sampleState, model, ground);
assert(vilCtx.actions.some(a => a.cmd === 'aid:bridge'));
assert(vilCtx.actions.some(a => a.cmd === 'loan:bridge'));
assert(vilCtx.actions.some(a => a.cmd === 'return'));
assert(vilCtx.actions.some(a => a.cmd === 'plant'));

const carCtx = ml.buildContext({ kind: 'caravan', caravan: { id: 1, grain: 48, due: 49 } }, sampleState, model, ground);
assert(carCtx.actions.some(a => a.cmd === 'economy:guard'));

const personCtx = ml.buildContext({ kind: 'person', person: { id: 101 } }, sampleState, model, ground);
assert(personCtx.rows.some(([k, v]) => k === '做工处' && v.includes('工坊')), 'person context should resolve employment site');
assert(personCtx.rows.some(([k, v]) => k === '子弟学业' && v.includes('乡学')), 'person context should resolve school name');

// Verify empty layer / off returns null and mount default state via minimal DOM stub
assert.equal(ml.compute('', sampleState, model, ground, stdBounds), null);
{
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
  const mlDom = loadModule({
    document: hud.ownerDocument,
    addEventListener: (t, fn) => { listeners[t] = fn; },
    removeEventListener: (t) => { delete listeners[t]; }
  });
  const layerEvents = [], todEvents = [];
  const ctrl = mlDom.mount({ hud, onLayer: id => layerEvents.push(id), onTod: t => todEvents.push(t) });
  assert.equal(ctrl.getLayer(), '', 'default layer must be empty (off)');
  assert.equal(ctrl.isOpen(), false, 'drawer must be collapsed by default');
  assert.equal(ctrl.getTod(), 'day');
  ctrl.setLayer('water');
  assert.equal(ctrl.getLayer(), 'water');
  ctrl.setTod('night');
  assert.equal(ctrl.getTod(), 'night');
  assert(listeners.keydown, 'V key shortcut must be registered');
  listeners.keydown({ key: 'v', target: { tagName: 'BODY' }, preventDefault() {} });
  assert.equal(ctrl.isOpen(), true);
  listeners.keydown({ key: 'Escape', target: { tagName: 'BODY' }, preventDefault() {} });
  assert.equal(ctrl.isOpen(), false);
  ctrl.setHover('东10 南10 · 地价 7 两（商地）');
  ctrl.sync(wa1);
  ctrl.dispose();
  assert.equal(listeners.keydown, undefined, 'dispose must clean up listeners');
  assert.deepEqual(layerEvents, ['water']);
  assert.deepEqual(todEvents, ['night']);
}

console.log('M5 map-layers tests passed:', ml.layers.length, 'layers,', boundsList.length, 'bounds sizes,', ctxTests.length, 'context targets.');
