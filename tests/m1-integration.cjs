'use strict';

// M1 全县舆图 V3 集成测试：覆盖六地貌×三尺寸×有/无城墙、模拟推进、建造与政令、存档重放与旧档兼容。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

if (!globalThis.CountyMap) require('../public/county/county-map.js');
const { terrain, load } = require('../scripts/domain-engine.cjs');
const { valid: validSave } = require('../desktop/files.cjs');

const {
  CountyMap,
  Reign,
  ReignEconomy,
  ReignTenure,
  ReignEmployment,
  ReignPrivate,
  ReignHistory
} = globalThis;

const BIOMES = ['oasis', 'gobi', 'foothill', 'valley', 'frontier', 'steppe'];
const SIZES = ['compact', 'standard', 'vast'];
const VILLAGE_IDS = ['willow', 'bridge', 'spring'];

function findBuildSite(game, tool, rotation = 0) {
  const { model, ground, s } = game;
  const { halfX, halfZ } = s.map.bounds;
  // 优先在核心附近寻找无遮挡、坡度合格、且为官地/荒地（无需高额征地费）的可建地块。
  for (let rad = 2; rad <= Math.max(halfX, halfZ); rad++) {
    for (let dz = -rad; dz <= rad; dz++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
        if (Math.abs(dx) > halfX || Math.abs(dz) > halfZ) continue;
        const p = model.plan(tool, dx, dz, rotation);
        if (!p.ok) continue;
        if (tool !== 'road' && ground.slopeOk && !ground.slopeOk(p.x, p.z, p.w, p.d)) continue;
        const c = ReignTenure.cell(s, p.x, p.z);
        if (!c || !c.free) continue;
        const q = game.quote([p]);
        if (q && q.money <= s.money) return { plan: p, quote: q };
      }
    }
  }
  return null;
}

function findLandTarget(game) {
  const { s } = game;
  const candidates = s.mapLayout.estates || [];
  // 优先从初始田契区块挑选可按价征收的非官非荒且无占地的单格（rank=0 时避开军田）。
  for (const [kind, cx, cz, w, d] of candidates) {
    if (kind === 'public' || kind === 'wild' || (kind === 'army' && s.rank < 1)) continue;
    const x0 = cx - (w - 1) / 2;
    const z0 = cz - (d - 1) / 2;
    for (let z = z0; z < z0 + d; z++) {
      for (let x = x0; x < x0 + w; x++) {
        const c = ReignTenure.cell(s, x, z);
        if (!c || c.blocked || c.kind === 'public' || c.kind === 'wild') continue;
        if (c.kind === 'army' && s.rank < 1) continue;
        if (c.price <= s.money) return c;
      }
    }
  }
  return null;
}

function assertSameState(actual, expected, label) {
  const keys = ['year', 'day', 'turn', 'money', 'grain', 'homes', 'defense', 'irrigated'];
  for (const k of keys) {
    assert.equal(actual.s[k], expected.s[k], `${label}: ${k} mismatch`);
  }
  assert.equal(actual.model.items().length, expected.model.items().length, `${label}: model.items().length mismatch`);
  assert.deepEqual(actual.model.items(), expected.model.items(), `${label}: model.items() mismatch`);
  assert.deepEqual(actual.s.map, expected.s.map, `${label}: s.map mismatch`);
}

function assertV3Combo(biome, size, walled, seed) {
  const tag = `${biome}/${size}/walled=${walled}/seed=${seed}`;
  const selection = { mapVersion: 3, biome, size, seed, walled };
  const game = Reign.campaign('town', 'scholar', terrain.kind, selection, 'normal');
  const { s, model, ground } = game;
  const expectedBounds = CountyMap.sizes[size];

  // 1a. s.map 与动态边界核对
  assert.equal(s.map.version, 3, `${tag}: s.map.version`);
  assert.equal(s.map.biome, biome, `${tag}: s.map.biome`);
  assert.equal(s.map.size, size, `${tag}: s.map.size`);
  assert.equal(s.map.seed, seed, `${tag}: s.map.seed`);
  assert.equal(s.map.walled, walled, `${tag}: s.map.walled`);
  for (const k of ['id', 'name', 'halfX', 'halfZ', 'w', 'd']) {
    assert.equal(s.map.bounds[k], expectedBounds[k], `${tag}: s.map.bounds.${k}`);
  }
  assert.equal(s.map.bounds.x, expectedBounds.halfX, `${tag}: s.map.bounds.x`);
  assert.equal(s.map.bounds.z, expectedBounds.halfZ, `${tag}: s.map.bounds.z`);
  assert.equal(model.bounds.x, expectedBounds.halfX, `${tag}: model.bounds.x`);
  assert.equal(model.bounds.z, expectedBounds.halfZ, `${tag}: model.bounds.z`);

  // 1b. s.mapLayout 不可枚举，不泄露进 JSON.stringify(s)
  assert.ok(s.mapLayout, `${tag}: s.mapLayout exists`);
  const desc = Object.getOwnPropertyDescriptor(s, 'mapLayout');
  assert.equal(desc?.enumerable, false, `${tag}: s.mapLayout must be non-enumerable`);
  assert.ok(!Object.keys(s).includes('mapLayout'), `${tag}: mapLayout in Object.keys(s)`);
  const serialized = JSON.stringify(s);
  assert.ok(!serialized.includes('"mapLayout"'), `${tag}: mapLayout leaked into JSON.stringify(s)`);

  // 1c. 17 块田亩与 mapLayout.fields 对齐，ReignEconomy.register(s) 含 17 项
  const sortedFields = s.mapLayout.fields.slice().sort((a, b) => a.fieldId - b.fieldId);
  assert.equal(sortedFields.length, 17, `${tag}: mapLayout.fields length`);
  assert.equal(s.watershed.fields.length, 17, `${tag}: watershed.fields length`);
  for (let i = 0; i < 17; i++) {
    assert.equal(s.watershed.fields[i].id, sortedFields[i].fieldId, `${tag}: field[${i}].id`);
    assert.equal(s.watershed.fields[i].x, sortedFields[i].x, `${tag}: field[${i}].x`);
    assert.equal(s.watershed.fields[i].z, sortedFields[i].z, `${tag}: field[${i}].z`);
  }
  const register = ReignEconomy.register(s);
  assert.equal(register.length, 17, `${tag}: ReignEconomy.register(s) length`);

  // 1d. 三村坐标与 mapLayout.villages 对齐，且全部连通县城
  assert.equal(s.mapLayout.villages.length, 3, `${tag}: mapLayout.villages length`);
  for (const id of VILLAGE_IDS) {
    const mv = s.mapLayout.villages.find(v => v.id === id);
    const vh = s.villages.homes[id];
    assert.ok(mv, `${tag}: missing mapLayout village ${id}`);
    assert.ok(vh, `${tag}: missing s.villages.homes.${id}`);
    assert.equal(vh.name, mv.name, `${tag}: village ${id} name`);
    assert.equal(vh.x, mv.x, `${tag}: village ${id} x`);
    assert.equal(vh.z, mv.z, `${tag}: village ${id} z`);
    const dist = s.villages.routes[id]?.city;
    assert.ok(Number.isFinite(dist) && dist < 999, `${tag}: village ${id} disconnected (city=${dist})`);
  }

  // 1e. ReignTenure.cell 覆盖动态全界，越界一格返回 null
  const { halfX, halfZ } = expectedBounds;
  const insidePoints = [
    [0, 0],
    [-halfX, -halfZ],
    [halfX, -halfZ],
    [-halfX, halfZ],
    [halfX, halfZ],
    [halfX, 0],
    [-halfX, 0],
    [0, halfZ],
    [0, -halfZ]
  ];
  for (const [x, z] of insidePoints) {
    const c = ReignTenure.cell(s, x, z);
    assert.ok(c && c.x === x && c.z === z, `${tag}: ReignTenure.cell inside (${x},${z})`);
  }
  const outsidePoints = [
    [halfX + 1, 0],
    [-halfX - 1, 0],
    [0, halfZ + 1],
    [0, -halfZ - 1],
    [halfX + 1, halfZ + 1],
    [-halfX - 1, -halfZ - 1]
  ];
  for (const [x, z] of outsidePoints) {
    assert.equal(ReignTenure.cell(s, x, z), null, `${tag}: ReignTenure.cell outside (${x},${z})`);
  }

  // 1f. ReignEmployment 与 ReignPrivate 初始化与运行无报错
  assert.ok(s.employment && Array.isArray(s.employment.sites) && s.employment.sites.length > 0, `${tag}: employment initialized`);
  assert.ok(s.employment.slots > 0, `${tag}: employment slots > 0`);
  ReignEmployment.sync(s, model, ground);
  if (s.living.people.length > 0) {
    const p0 = s.living.people[0];
    const dist = ReignEmployment.distance(s, p0, 0, 0);
    assert.ok(Number.isInteger(dist), `${tag}: employment.distance integer`);
    assert.ok(Array.isArray(ReignEmployment.offers(s, p0)), `${tag}: employment.offers array`);
  }
  assert.ok(s.privateWorks && typeof s.privateWorks.cash === 'number', `${tag}: privateWorks initialized`);
  const privPlan = ReignPrivate.plan(s, model, ground);
  assert.equal(typeof privPlan.ok, 'boolean', `${tag}: privateWorks.plan returns ok flag`);

  return game;
}

// 1. 6 地貌 × 3 尺寸 × 有/无城墙 = 36 组组合全覆盖
let comboCount = 0;
for (const biome of BIOMES) {
  for (const size of SIZES) {
    for (const walled of [false, true]) {
      assertV3Combo(biome, size, walled, 1731 + comboCount);
      comboCount++;
    }
  }
}
assert.equal(comboCount, 36);
console.log(`1/4 通过：全部 ${comboCount} 组 V3 地貌×尺寸×城墙组合校验完毕。`);

// 2. 在广袤有城（foothill/vast/walled）与紧凑无城（gobi/compact/unwalled）上推进 180 天并执行营造、水土与土地政令
function exerciseV3Run(label, selection) {
  const game = Reign.campaign('town', 'scholar', terrain.kind, selection, 'normal');

  // 第 1 天：真实建造（石板路 + 民居）与水土换种/核查 + 土地征收（如有合资格单格）
  const roadSite = findBuildSite(game, 'road', 0);
  assert.ok(roadSite, `${label}: failed to find free sloped-OK road tile`);
  assert.equal(game.act('build', [roadSite.plan]), true, `${label}: build road failed`);

  const houseSite = findBuildSite(game, 'house', 0);
  assert.ok(houseSite, `${label}: failed to find free sloped-OK house tile`);
  assert.equal(game.act('build', [houseSite.plan]), true, `${label}: build house failed`);
  assert.equal(game.model.items().length, 2, `${label}: expected 2 built items`);

  // 水土政令（第 1 日正月内可换种，并可核查第 1 田）
  assert.equal(game.act('watershed', 'crop:1:millet'), true, `${label}: watershed crop:1:millet failed`);
  assert.equal(game.s.watershed.fields[0].crop, 'millet', `${label}: field 1 crop updated`);
  assert.equal(game.act('watershed', 'inspect:1'), true, `${label}: watershed inspect:1 failed`);

  // 地契政令（若地图生成出合资格单格私有/机构田契，按价征收 1 格）
  const landTarget = findLandTarget(game);
  assert.ok(landTarget, `${label}: expected at least one non-common acquirable estate cell`);
  assert.equal(game.act('land', `fair:${landTarget.x}:${landTarget.z}:1`), true, `${label}: land fair acquisition failed`);
  assert.equal(ReignTenure.cell(game.s, landTarget.x, landTarget.z).kind, 'public', `${label}: acquired cell should be public`);

  // 推进 180 天，覆盖春沙（64日）、东岸汛期（123日）、夏收（150日）、夏疫（171日）
  const stepRes = game.advance(180, false);
  assert.equal(stepRes.ran, 180, `${label}: advance(180, false) ran full 180 days`);
  assert.equal(game.s.day, 181, `${label}: day should reach 181`);
  assert.equal(game.s.watershed.weather, 'plague', `${label}: day 181 should be in plague window`);
  assert.ok(game.s.output > 0, `${label}: summer harvest output should be > 0`);

  // 3. hexi-reign-3 存档导出、desktop/files.cjs 校验、重放一致与历史快照
  const saved = game.file();
  const parsed = JSON.parse(saved);
  assert.equal(parsed.version, 'hexi-reign-3', `${label}: save version`);
  assert.equal(parsed.mapVersion, 3, `${label}: save mapVersion`);
  assert.equal(parsed.map.biome, selection.biome, `${label}: save map.biome`);
  assert.equal(parsed.map.size, selection.size, `${label}: save map.size`);
  assert.equal(parsed.map.seed, selection.seed, `${label}: save map.seed`);
  assert.equal(parsed.map.walled, selection.walled, `${label}: save map.walled`);
  assert.equal(validSave(saved), true, `${label}: desktop/files.cjs valid() rejected hexi-reign-3 save`);

  // 负向校验：非法 V3 存档应被 desktop/files.cjs 拒绝
  assert.equal(validSave(JSON.stringify({ ...parsed, mapVersion: 2 })), false, `${label}: invalid mapVersion should fail`);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, biome: 'desert' } })), false, `${label}: invalid biome should fail`);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, size: 'huge' } })), false, `${label}: invalid size should fail`);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, seed: 0 } })), false, `${label}: invalid seed should fail`);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, walled: 'yes' } })), false, `${label}: invalid walled should fail`);

  const reloaded = Reign.load(saved, terrain.kind);
  assertSameState(reloaded, game, label);
  assert.equal(reloaded.file(), saved, `${label}: reloaded file() matches original`);

  const year0 = ReignHistory.at(game, 0, terrain.kind);
  assert.ok(year0, `${label}: ReignHistory.at(game, 0) returned snapshot`);
  assert.equal(year0.s.year, 1, `${label}: history year0.year`);
  assert.equal(year0.s.day, 1, `${label}: history year0.day`);
  assert.equal(year0.s.turn, 1, `${label}: history year0.turn`);
  assert.equal(year0.model.items().length, 0, `${label}: history year0 has no player builds`);
  assert.deepEqual(year0.s.map, game.s.map, `${label}: history year0 preserves map config`);
}

exerciseV3Run('foothill-vast-walled', { mapVersion: 3, biome: 'foothill', size: 'vast', seed: 2026, walled: true });
exerciseV3Run('gobi-compact-unwalled', { mapVersion: 3, biome: 'gobi', size: 'compact', seed: 8808, walled: false });
console.log('2/4 & 3/4 通过：广袤有城与紧凑无城均完成 180 天推进、营造/水土/征地、hexi-reign-3 存档校验、重放核对与开局历史快照。');

// 4. 向后兼容：加载并重放所有历史示例存档（22 份 hexi-reign-1 / hexi-reign-2）
const sampleDirs = [
  'docs/reign/示例存档',
  'docs/city/示例存档',
  'docs/frontier/城防存档',
  'docs/households/街坊存档',
  'docs/civic/民生存档',
  'docs/domains/六曹存档'
];

let legacyCount = 0;
for (const relDir of sampleDirs) {
  const fullDir = path.resolve(__dirname, '..', relDir);
  const files = fs.readdirSync(fullDir).filter(name => name.endsWith('.json')).sort();
  for (const fileName of files) {
    const raw = fs.readFileSync(path.join(fullDir, fileName), 'utf8');
    const parsed = JSON.parse(raw);
    if (!['hexi-reign-1', 'hexi-reign-2'].includes(parsed?.version)) continue;

    assert.equal(validSave(raw), true, `${relDir}/${fileName}: desktop/files.cjs valid() failed`);
    const replayed = load(raw);
    const reExported = replayed.file();
    const reParsed = JSON.parse(reExported);
    assert.equal(reParsed.version, parsed.version, `${relDir}/${fileName}: version changed on re-export`);
    assert.equal(replayed.s.map, undefined, `${relDir}/${fileName}: legacy save must not gain s.map`);
    assert.equal(replayed.s.mapLayout, undefined, `${relDir}/${fileName}: legacy save must not gain s.mapLayout`);
    legacyCount++;
  }
}
assert.equal(legacyCount, 22, `expected 22 legacy reign saves, got ${legacyCount}`);
console.log(`4/4 通过：${legacyCount} 份 hexi-reign-1/hexi-reign-2 历史样档全部重放成功且导出版本号原样保留。`);
