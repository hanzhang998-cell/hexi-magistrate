'use strict';

// M1–M6 全县舆图重构端到端无头回归测试：
// 1. 6 地貌 × 3 尺寸（18 套）全县程序化舆图生成、边界、水系/道路/三村/十七田连通性核验
// 2. 自由城郭规划（ReignPlan）：无墙开局、依势拟城 autoWall:1、六坊与劝农区护田、清理收料
// 3. 有机演进（ReignGrowth）：多月自然扩张、动态地价 ReignTenure.price、实时实体绑定
// 4. 十层专题舆图 + 五类实体卷签 + desktop/files.cjs hexi-reign-3 正负校验
// 5. 6 份新增 docs/map/县域存档/*.json 全覆盖、逐字节重放与可玩性核验
// 6. 22 份既有历史示例存档（hexi-reign-1/2）逐字节重放零回归核验
// 7. docs/map/丝路山麓-营造图.json（countyWorks version: 3）零告警读回核验
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const tStart = performance.now();
const { terrain, load } = require('../scripts/domain-engine.cjs');
require('../public/county/map-layers.js');
const { valid: validSave } = require('../desktop/files.cjs');

const {
  CountyBuild,
  CountyMap,
  Reign,
  ReignCity,
  ReignEconomy,
  ReignGrowth,
  ReignPlan,
  ReignTenure,
  countyMapLayers: ml
} = globalThis;

const BIOMES = ['oasis', 'gobi', 'foothill', 'valley', 'frontier', 'steppe'];
const SIZES = ['compact', 'standard', 'vast'];
const VILLAGE_IDS = ['willow', 'bridge', 'spring'];
const ZONES = ['residential', 'commercial', 'industrial', 'civic', 'military', 'agricultural'];
const EXPECTED_LAYERS = [
  'population', 'landvalue', 'employment', 'education', 'water',
  'security', 'commerce', 'hazard', 'military', 'transport'
];
const BASE_PRICES = { public: 2, family: 3, trade: 5, estate: 4, army: 5, temple: 4, wild: 1 };

function boundsBox(s) {
  const b = s?.map?.bounds || s?.mapLayout?.bounds;
  if (b && Number.isFinite(b.halfX) && Number.isFinite(b.halfZ)) {
    return { minX: -b.halfX, maxX: b.halfX, minZ: -b.halfZ, maxZ: b.halfZ };
  }
  return { minX: -68, maxX: 68, minZ: -55, maxZ: 55 };
}

function findBuildSite(game, tool, maxR = 28) {
  const { s, model } = game;
  const { halfX, halfZ } = s.map.bounds;
  const def = CountyBuild.tools[tool];
  const hw = (def.w - 1) / 2;
  const hd = (def.d - 1) / 2;
  for (let r = 0; r <= maxR; r++) {
    for (let z = -r; z <= r; z++) {
      for (let x = -r; x <= r; x++) {
        if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
        if (Math.abs(x) + hw > halfX || Math.abs(z) + hd > halfZ) continue;
        const p = model.plan(tool, x, z, 0);
        if (!p.ok || ReignCity.reason(s, model, p)) continue;
        return { tool, x, z, rotation: 0 };
      }
    }
  }
  return null;
}

function findClearRect(game, minDx, maxDx, minDz, maxDz) {
  const { ground, s } = game;
  const { halfX, halfZ } = s.map.bounds;
  for (let cz = -20; cz <= 20; cz++) {
    for (let cx = -24; cx <= 24; cx++) {
      const x1 = cx + minDx, x2 = cx + maxDx;
      const z1 = cz + minDz, z2 = cz + maxDz;
      if (x1 < -halfX || x2 > halfX || z1 < -halfZ || z2 > halfZ) continue;
      let ok = true;
      for (let z = z1; z <= z2 && ok; z++) {
        for (let x = x1; x <= x2 && ok; x++) {
          if (ground(x, z) !== null) ok = false;
          if (ground.tierAt && ground.tierAt(x, z) >= 4) ok = false;
        }
      }
      if (ok && ground.slopeOk && !ground.slopeOk(cx, cz, maxDx - minDx + 1, maxDz - minDz + 1)) ok = false;
      if (ok) return { cx, cz, x1, z1, x2, z2 };
    }
  }
  return null;
}

function salvageMarks(game, targetWood, targetStone, skipIds = new Set()) {
  const marks = game.ground.parts || [];
  const cleared = new Set(game.s.plan.cleared || []);
  const pool = marks.filter(m =>
    m && m.id && !cleared.has(m.id) && !skipIds.has(m.id) && Object.hasOwn(ReignPlan.supply, m.kind)
  );
  const picked = [];
  let wood = game.s.plan.wood;
  let stone = game.s.plan.stone;
  for (const kind of ['ruin', 'rock', 'tree']) {
    for (const m of pool) {
      if (m.kind !== kind) continue;
      if (wood >= targetWood && stone >= targetStone) break;
      const e = ReignPlan.supply[m.kind];
      picked.push(m.id);
      wood += e.wood;
      stone += e.stone;
    }
  }
  while (picked.length) {
    const batch = [];
    let len = 6;
    while (picked.length && batch.length < 40) {
      const next = String(picked[0]);
      if (batch.length && len + 1 + next.length > 580) break;
      picked.shift();
      batch.push(next);
      len += (batch.length > 1 ? 1 : 0) + next.length;
    }
    if (!game.act('plan', 'clear:' + batch.join(','))) break;
  }
}

// ============================================================================
// 1. 6 地貌 × 3 尺寸 = 18 组程序化舆图：边界、水系、路网、三村、十七田连通性
// ============================================================================
{
  let count = 0;
  for (const biome of BIOMES) {
    for (const size of SIZES) {
      const seed = 3100 + count * 37;
      const walled = count % 2 === 1;
      const tag = `${biome}/${size}/walled=${walled}/seed=${seed}`;
      const g = Reign.campaign('town', 'scholar', terrain.kind, {
        mapVersion: 3, biome, size, seed, walled
      }, 'normal');
      const { s, ground } = g;
      const b = CountyMap.sizes[size];
      assert.equal(s.map.bounds.halfX, b.halfX, `${tag}: halfX`);
      assert.equal(s.map.bounds.halfZ, b.halfZ, `${tag}: halfZ`);
      assert.equal(s.map.bounds.w, b.w, `${tag}: w`);
      assert.equal(s.map.bounds.d, b.d, `${tag}: d`);
      assert.equal(Object.getOwnPropertyDescriptor(s, 'mapLayout')?.enumerable, false, `${tag}: mapLayout non-enumerable`);

      // 检查河道与道路存在且均在边界内
      const marks = s.mapLayout.marks;
      const rivers = marks.filter(m => m.kind === 'river');
      const roads = marks.filter(m => m.kind === 'road');
      assert.ok(rivers.length > 0, `${tag}: river marks missing`);
      assert.ok(roads.length > 0, `${tag}: road marks missing`);
      for (const m of rivers) {
        assert.ok(Math.abs(m.x) <= b.halfX && Math.abs(m.z) <= b.halfZ, `${tag}: river out of bounds`);
      }
      for (const m of roads) {
        assert.ok(Math.abs(m.x) <= b.halfX && Math.abs(m.z) <= b.halfZ, `${tag}: road out of bounds`);
      }

      // 三村均与县城连通且坐标一致
      assert.equal(s.mapLayout.villages.length, 3, `${tag}: villages count`);
      for (const vid of VILLAGE_IDS) {
        const mv = s.mapLayout.villages.find(v => v.id === vid);
        assert.ok(mv, `${tag}: missing village ${vid}`);
        assert.ok(Math.abs(mv.x) <= b.halfX && Math.abs(mv.z) <= b.halfZ, `${tag}: village ${vid} out of bounds`);
        const dist = s.villages.routes[vid]?.city;
        assert.ok(Number.isFinite(dist) && dist < 999, `${tag}: village ${vid} disconnected (${dist})`);
      }

      // 十七块农田齐备且在边界内，田契注册齐备
      assert.equal(s.mapLayout.fields.length, 17, `${tag}: fields count`);
      assert.equal(s.watershed.fields.length, 17, `${tag}: watershed fields count`);
      assert.equal(ReignEconomy.register(s).length, 17, `${tag}: economy register count`);
      for (const f of s.watershed.fields) {
        assert.ok(Math.abs(f.x) <= b.halfX && Math.abs(f.z) <= b.halfZ, `${tag}: field ${f.id} out of bounds`);
      }

      // 动态地界校验（四角与越界）
      assert.ok(ReignTenure.cell(s, -b.halfX, -b.halfZ), `${tag}: inside corner NW`);
      assert.ok(ReignTenure.cell(s, b.halfX, b.halfZ), `${tag}: inside corner SE`);
      assert.equal(ReignTenure.cell(s, b.halfX + 1, 0), null, `${tag}: outside E`);
      assert.equal(ReignTenure.cell(s, 0, -b.halfZ - 1), null, `${tag}: outside N`);
      assert.equal(typeof ground(0, 0), 'string', `${tag}: center terrain valid`);
      count++;
    }
  }
  assert.equal(count, 18);
  console.log('1/7 通过：6 地貌 × 3 尺寸共 18 组舆图边界、水系、道路、三村连通与十七田全部通过。');
}

// ============================================================================
// 2. 自由城郭规划（ReignPlan）：无墙开局、autoWall:1、劝农区护田、清理收料
// ============================================================================
{
  const g = Reign.campaign('new', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'foothill', size: 'compact', seed: 2468, walled: false
  }, 'normal');
  const { s, model, ground } = g;
  assert.equal(s.plan.enclosure.closed, false, '2: unwalled start enclosure must be open');

  // 清理收料校验（ruin / rock / tree）
  const ruin = ground.parts.find(m => m.kind === 'ruin' && m.id && (!ground.tierAt || ground.tierAt(m.x, m.z) < 4));
  const rock = ground.parts.find(m => m.kind === 'rock' && m.id && (!ground.tierAt || ground.tierAt(m.x, m.z) < 4));
  const tree = ground.parts.find(m => m.kind === 'tree' && m.id && (!ground.tierAt || ground.tierAt(m.x, m.z) < 4));
  assert.ok(ruin && rock && tree, '2: expected clearable ruin, rock, and tree');
  const w0 = s.plan.wood, st0 = s.plan.stone;
  assert.equal(g.act('plan', 'clear:' + ruin.id), true);
  assert.equal(g.act('plan', 'clear:' + rock.id), true);
  assert.equal(g.act('plan', 'clear:' + tree.id), true);
  assert.equal(s.plan.wood, w0 + ReignPlan.supply.ruin.wood + ReignPlan.supply.tree.wood);
  assert.equal(s.plan.stone, st0 + ReignPlan.supply.ruin.stone + ReignPlan.supply.rock.stone);
  assert.equal(ground(ruin.x, ruin.z), null);
  assert.equal(ground(rock.x, rock.z), null);
  assert.equal(ground(tree.x, tree.z), null);

  // autoWall:1 筑城
  let qAuto = ReignPlan.quoteAutoWall(s, model, ground, 1);
  assert.ok(qAuto && qAuto.walls.length > 0 && qAuto.gates.length >= 1);
  if (!qAuto.ok && s.money < qAuto.cost) {
    salvageMarks(g, qAuto.wood, qAuto.stone);
    qAuto = ReignPlan.quoteAutoWall(s, model, ground, 1);
  }
  assert.ok(qAuto.ok, '2: autoWall(1) should be executable');
  assert.equal(g.act('plan', 'autoWall:1'), true);
  const days = Math.max(1, s.plan.project.finish - s.turn + 1);
  assert.equal(g.advance(days, false).ran, days);
  assert.equal(s.plan.enclosure.closed, true, '2: autoWall(1) must close enclosure');
  assert.ok(ReignPlan.defenseBonus(s) > 0, '2: closed enclosure grants defense bonus');

  // 劝农区护田：禁建 house / shop，允许 farm，清除划区后恢复可建
  const ag = findClearRect(g, -2, 2, -1, 1);
  assert.ok(ag, '2: clear rect for agricultural zone');
  assert.equal(g.act('plan', `zone:agricultural:${ag.x1}:${ag.z1}:${ag.x2}:${ag.z2}`), true);
  const hp = model.plan('house', ag.cx, ag.cz, 0);
  const sp = model.plan('shop', ag.cx, ag.cz, 0);
  const fp = model.plan('farm', ag.cx, ag.cz, 0);
  assert.match(ReignCity.reason(s, model, hp), /劝农/);
  assert.match(ReignCity.reason(s, model, sp), /劝农/);
  assert.equal(ReignCity.reason(s, model, fp), '');
  assert.equal(g.act('plan', `zone:clear:${ag.x1}:${ag.z1}:${ag.x2}:${ag.z2}`), true);
  assert.equal(ReignCity.reason(s, model, model.plan('house', ag.cx, ag.cz, 0)), '');
  console.log('2/7 通过：自由规划（无墙开局、清理收料、autoWall:1 闭环、劝农区护田与清除复原）全部通过。');
}

// ============================================================================
// 3. 有机演进（ReignGrowth）：多月进展、动态地价、实体绑定
// ============================================================================
{
  const g = Reign.campaign('trade', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'oasis', size: 'compact', seed: 1731, walled: false
  }, 'gentle');
  const { s, model, ground } = g;
  const initScore = s.growth.score;
  assert.equal(g.act('economy', 'light'), true);
  assert.equal(g.act('plan', 'zone:residential:5:5:15:13'), true);
  assert.equal(g.act('plan', 'zone:commercial:5:-12:14:-5'), true);
  for (const tool of ['well', 'clinic', 'workshop', 'granary', 'house', 'shop']) {
    const p = findBuildSite(g, tool, 24);
    assert.ok(p, `3: site for ${tool}`);
    assert.equal(g.act('build', [p]), true, `3: build ${tool}`);
  }
  for (let m = 0; m < 12; m++) {
    g.advance(30, false);
    if (s.review) break;
    while (s.petitions.length) {
      const c = s.petitions[0];
      const tried = ['probe', 'judge', 'divide', 'report', 'house', 'inn', 'bridge', 'feed', 'remit', 'supply', 'escort', 'fort'];
      if (!tried.some(id => g.act('case', id))) break;
    }
    if (s.money > 180) g.act('living', 'invite');
  }
  assert.ok(s.growth.score > initScore, `3: expected growth score rise (${initScore} -> ${s.growth.score})`);
  assert.ok(s.privateWorks.lots.length > 0, '3: expected organic private lots within 12 months');

  // 动态地价核验
  const field = ReignGrowth.evaluateGrid(s, model, ground);
  const { halfX, halfZ } = s.map.bounds;
  let corePub = null, coreLv = -1, wildCell = null, wildLv = Infinity;
  for (let z = -halfZ; z <= halfZ; z++) {
    for (let x = -halfX; x <= halfX; x++) {
      const lv = field.landValue(x, z);
      if (Math.abs(x) <= 20 && Math.abs(z) <= 16) {
        const c = ReignTenure.cell(s, x, z);
        if (c && c.kind === 'public' && lv > coreLv) { coreLv = lv; corePub = c; }
      }
      if (Math.abs(x) >= halfX - 8 && Math.abs(z) >= halfZ - 8) {
        const c = ReignTenure.cell(s, x, z);
        if (c && c.kind === 'wild' && !c.tool && !c.ground && lv < wildLv) { wildLv = lv; wildCell = c; }
      }
    }
  }
  assert.ok(corePub && wildCell, '3: expected core public & distant wild cells');
  assert.ok(corePub.price > wildCell.price, `3: dynamic price core (${corePub.price}) > wild (${wildCell.price})`);
  assert.equal(corePub.price, Math.max(1, BASE_PRICES.public + Math.min(6, Math.floor(coreLv / 3))));

  // 实时实体绑定
  const bound = ReignGrowth.bindEntities(s, model, ground);
  assert.ok(bound.walkers.length > 0, '3: bindEntities walkers non-empty');
  assert.ok(bound.walkers.some(w => !w.isFarmer) && bound.walkers.some(w => w.isFarmer), '3: walkers include town & farmer');
  for (const w of bound.walkers) {
    assert.ok(Math.abs(w.homeX) <= halfX && Math.abs(w.homeZ) <= halfZ);
    assert.ok(Math.abs(w.workX) <= halfX && Math.abs(w.workZ) <= halfZ);
  }
  console.log(`3/7 通过：12 月有机演进（评分 ${initScore}→${s.growth.score}，民建 ${s.privateWorks.lots.length} 座）、动态地价与实体绑定通过。`);
}

// ============================================================================
// 4. 十层专题舆图 + 五类实体卷签 + desktop/files.cjs 正负校验
// ============================================================================
{
  const g = Reign.campaign('town', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'oasis', size: 'compact', seed: 1731, walled: false
  }, 'gentle');
  const { s, model, ground } = g;
  const b = boundsBox(s);
  const expectedLen = (b.maxX - b.minX + 1) * (b.maxZ - b.minZ + 1);
  ml.clearCache();
  assert.deepEqual(Array.from(ml.layers, l => l.id), EXPECTED_LAYERS);
  for (const id of EXPECTED_LAYERS) {
    const data = ml.compute(id, s, model, ground, b);
    assert.equal(data.cells.length, expectedLen, `4: layer ${id} length`);
    assert.ok(data.legend.length >= 3 && data.summary.length > 0, `4: layer ${id} meta`);
    const tip = ml.describeCell(data, 0, 0);
    assert.ok(tip.includes('东0 南0'), `4: layer ${id} describeCell`);
  }

  // 五类卷签目标
  const bound = ReignGrowth.bindEntities(s, model, ground);
  const walker = bound.walkers[0];
  const caravan = s.market.caravans[0];
  const houseSite = findBuildSite(g, 'house', 24);
  assert.ok(houseSite && g.act('build', [houseSite]));
  const targets = [
    { kind: 'person', person: { id: walker.personId, name: walker.name, job: walker.job } },
    { kind: 'caravan', caravan },
    { kind: 'building', item: model.items().find(it => it.tool === 'house') },
    { kind: 'field', fieldId: 1 },
    { kind: 'village', villageId: 'willow', name: '柳湾村' }
  ];
  const kinds = new Set();
  for (const t of targets) {
    const c = ml.buildContext(t, s, model, ground);
    kinds.add(c.kind);
    assert.equal(c.kind, t.kind);
    assert.ok(c.title && c.rows.length >= 2 && c.actions.length >= 1);
    const html = ml.renderContextHtml(c);
    assert.ok(html.includes('ml-ctx'));
  }
  assert.deepEqual([...kinds].sort(), ['building', 'caravan', 'field', 'person', 'village']);

  // desktop/files.cjs 正负校验
  const raw = g.file();
  const parsed = JSON.parse(raw);
  assert.equal(validSave(raw), true);
  assert.equal(validSave(JSON.stringify({ ...parsed, mapVersion: 2 })), false);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, biome: 'invalid' } })), false);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, size: 'giant' } })), false);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, seed: 1000000 } })), false);
  assert.equal(validSave(JSON.stringify({ ...parsed, map: { ...parsed.map, walled: 1 } })), false);
  console.log('4/7 通过：十层专题计算、五类实体卷签与 hexi-reign-3 存档正负校验全部通过。');
}

// ============================================================================
// 5. 6 份新增 docs/map/县域存档/*.json 全覆盖、逐字节重放与动态核验
// ============================================================================
{
  const savesDir = path.resolve(__dirname, '../docs/map/县域存档');
  const files = fs.readdirSync(savesDir).filter(f => f.endsWith('.json')).sort();
  assert.equal(files.length, 6, `5: expected 6 sample saves in docs/map/县域存档, got ${files.length}`);

  const seenBiomes = new Set();
  const seenSizes = new Set();
  const seenWalled = new Set();
  for (const name of files) {
    const raw = fs.readFileSync(path.join(savesDir, name), 'utf8');
    assert.equal(validSave(raw), true, `5: ${name} rejected by desktop/files.cjs`);
    const parsed = JSON.parse(raw);
    assert.equal(parsed.version, 'hexi-reign-3', `5: ${name} version`);
    assert.equal(parsed.mapVersion, 3, `5: ${name} mapVersion`);
    seenBiomes.add(parsed.map.biome);
    seenSizes.add(parsed.map.size);
    seenWalled.add(parsed.map.walled);

    const copy = Reign.load(raw, terrain.kind);
    assert.equal(copy.file(), raw, `5: ${name} byte-for-byte replay mismatch`);
    assert.ok(!copy.s.ending && !copy.s.review, `5: ${name} must be actively playable`);
    assert.equal(copy.advance(1, false).ran, 1, `5: ${name} advance(1) failed`);

    // 针对 06-草原繁城五载 核验 60 月有机演进、动态地价与实体绑定
    if (name.includes('06-')) {
      assert.ok(copy.s.year >= 6, `5: ${name} expected year >= 6 (60 months), got ${copy.s.year}`);
      assert.ok(copy.s.growth.stage >= 3, `5: ${name} expected growth stage >= 3, got ${copy.s.growth.stage}`);
      assert.ok(copy.s.privateWorks.lots.length >= 6, `5: ${name} expected private lots >= 6`);
      const eb = ReignGrowth.bindEntities(copy.s, copy.model, copy.ground);
      assert.ok(eb.walkers.length > 0, `5: ${name} bindEntities walkers`);
    }
    if (name.includes('04-')) {
      assert.ok(copy.s.plan.enclosure.inner && copy.s.plan.enclosure.outer, `5: ${name} expected dual ring`);
    }
    if (name.includes('02-')) {
      assert.equal(copy.s.plan.enclosure.closed, true, `5: ${name} expected closed palisade`);
    }
  }
  assert.deepEqual([...seenBiomes].sort(), BIOMES.slice().sort(), '5: must cover all 6 biomes');
  assert.deepEqual([...seenSizes].sort(), SIZES.slice().sort(), '5: must cover all 3 sizes');
  assert.deepEqual([...seenWalled].sort(), [false, true], '5: must cover both walled=false and walled=true');
  console.log(`5/7 通过：6 份 V3 县域样档覆盖全 6 地貌/3 尺寸/有无城墙，均通过校验与逐字节重放。`);
}

// ============================================================================
// 6. 22 份既有历史示例存档（hexi-reign-1 / hexi-reign-2）逐字节重放零回归
// ============================================================================
{
  const legacyDirs = [
    'docs/domains/六曹存档',
    'docs/civic/民生存档',
    'docs/households/街坊存档',
    'docs/frontier/城防存档',
    'docs/city/示例存档',
    'docs/reign/示例存档'
  ];
  let legacyCount = 0;
  for (const rel of legacyDirs) {
    const full = path.resolve(__dirname, '..', rel);
    const list = fs.readdirSync(full).filter(f => f.endsWith('.json')).sort();
    for (const fileName of list) {
      const raw = fs.readFileSync(path.join(full, fileName), 'utf8');
      const parsed = JSON.parse(raw);
      if (!['hexi-reign-1', 'hexi-reign-2'].includes(parsed?.version)) continue;
      assert.equal(validSave(raw), true, `6: ${rel}/${fileName} invalid`);
      const replayed = load(raw);
      assert.equal(replayed.file(), raw, `6: ${rel}/${fileName} byte-for-byte replay mismatch`);
      assert.equal(replayed.s.map, undefined, `6: ${rel}/${fileName} leaked s.map`);
      assert.equal(replayed.s.mapLayout, undefined, `6: ${rel}/${fileName} leaked s.mapLayout`);
      assert.equal(replayed.s.growth, undefined, `6: ${rel}/${fileName} leaked s.growth`);
      legacyCount++;
    }
  }
  assert.equal(legacyCount, 22, `6: expected 22 legacy saves, got ${legacyCount}`);
  console.log(`6/7 通过：全部 ${legacyCount} 份历史示例存档逐字节重放零回归。`);
}

// ============================================================================
// 7. docs/map/丝路山麓-营造图.json（countyWorks version: 3）零告警读回校验
// ============================================================================
{
  const bpPath = path.resolve(__dirname, '../docs/map/丝路山麓-营造图.json');
  const raw = fs.readFileSync(bpPath, 'utf8');
  const parsed = JSON.parse(raw);
  assert.equal(parsed.version, 3, '7: blueprint version must be 3');
  assert.deepEqual(parsed.map, { biome: 'foothill', size: 'standard', seed: 2468, walled: false });
  assert.ok(parsed.zones && typeof parsed.zones === 'object' && !Array.isArray(parsed.zones), '7: zones must be plain map object');
  const zoneKinds = new Set(Object.values(parsed.zones));
  for (const zid of ZONES) {
    assert.ok(zoneKinds.has(zid), `7: blueprint zones missing ${zid}`);
  }
  assert.ok(Array.isArray(parsed.buildings) && parsed.buildings.length >= 40, '7: blueprint buildings count');

  const storage = new Map();
  const ctx = vm.createContext({
    performance: { now: () => 0 },
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    CountyMap,
    CountyBuild
  });
  ctx.window = ctx;
  for (const rel of ['demo/three.min', 'county/world']) {
    const fp = require.resolve('../public/' + rel + '.js');
    vm.runInContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
  }
  const wt = ctx.countyTerrain();
  wt.captureLand();
  const works = ctx.countyWorks(wt);
  assert.equal(works.load(raw), true, '7: countyWorks.load(blueprint) failed');
  assert.equal(works.warning(), '', '7: countyWorks reported warning');
  assert.equal(works.file(), raw, '7: blueprint roundtrip mismatch');
  assert.equal(wt.isV3, true, '7: world terrain switched to V3');
  console.log(`7/7 通过：丝路山麓-营造图.json（version: 3，${parsed.buildings.length} 座建筑，${Object.keys(parsed.zones).length} 格坊区）零告警读回一致。`);
}

console.log(`map-overhaul-sim.cjs: ALL 7 SUITES PASSED in ${((performance.now() - tStart) / 1000).toFixed(2)}s`);
