// node scripts/map-examples.cjs · 生成六份全县舆图 V3 确定性存档（覆盖六地貌、三尺寸、有无城郭）与一份 V3 营造图册。
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const { terrain } = require('./domain-engine.cjs');
const { valid: validSave } = require('../desktop/files.cjs');

const {
  CountyBuild,
  CountyMap,
  Reign,
  ReignCareer,
  ReignCity,
  ReignGrowth,
  ReignPlan
} = globalThis;

const OUT_SAVES_DIR = path.resolve(__dirname, '../docs/map/县域存档');
const OUT_BLUEPRINT = path.resolve(__dirname, '../docs/map/丝路山麓-营造图.json');

const tAll = performance.now();
const summary = [];

function checkLedger(a, label) {
  assert.equal(a.cash, a.opening + a.income + a.rent + a.sales - a.spent, `${label}: 民资账簿须平衡`);
  assert.ok(Number.isSafeInteger(a.cash) && a.cash >= 0, `${label}: 民资现银须为非负整数`);
}

function findBuildSite(game, tool, opts = {}) {
  const { s, model, ground } = game;
  if (ReignCity.limits(s, tool).length) return [];
  const { halfX, halfZ } = s.map.bounds;
  const def = CountyBuild.tools[tool];
  const rot = opts.rotation ?? 0;
  const rotated = rot % 2 === 1;
  const hw = ((rotated ? def.d : def.w) - 1) / 2;
  const hd = ((rotated ? def.w : def.d) - 1) / 2;
  const minR = opts.minR ?? 0;
  const maxR = opts.maxR ?? 30;
  const want = opts.limit ?? Infinity;
  const cands = [];
  for (let r = Math.floor(minR); r <= Math.ceil(maxR); r++) {
    for (let z = -r; z <= r; z++) {
      for (let x = -r; x <= r; x++) {
        if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
        if (Math.abs(x) + hw > halfX || Math.abs(z) + hd > halfZ) continue;
        const dist = Math.hypot(x, z);
        if (dist < minR || dist > maxR) continue;
        if (ground(x, z) !== null || model.at(x, z) !== null) continue;
        const p = model.plan(tool, x, z, rot);
        if (!p.ok || ReignCity.reason(s, model, p)) continue;
        cands.push({ x, z, dist, rotation: rot });
        if (cands.length >= want) return cands;
      }
    }
  }
  cands.sort((a, b) => a.dist - b.dist || a.x - b.x || a.z - b.z);
  return cands;
}

function buildOne(game, tool, opts = {}) {
  const maxR = typeof opts === 'number' ? opts : (opts.maxR ?? 30);
  const rotation = typeof opts === 'object' ? (opts.rotation ?? 0) : 0;
  const minR = typeof opts === 'object' ? (opts.minR ?? 0) : 0;
  for (const c of findBuildSite(game, tool, { minR, maxR, rotation, limit: 8 })) {
    if (game.act('build', [{ tool, x: c.x, z: c.z, rotation: c.rotation }])) return c;
  }
  return null;
}

function salvageMarks(game, targetWood, targetStone) {
  const marks = game.ground.parts || [];
  const cleared = new Set(game.s.plan.cleared || []);
  const pool = marks.filter(m =>
    m && m.id && !cleared.has(m.id) && Object.hasOwn(ReignPlan.supply, m.kind)
  );
  const picked = [];
  let wood = game.s.plan.wood;
  let stone = game.s.plan.stone;
  for (const kind of ['ruin', 'rock', 'tree']) {
    for (const m of pool) {
      if (m.kind !== kind) continue;
      if (wood >= targetWood && stone >= targetStone) break;
      if (kind === 'rock' && stone >= targetStone) continue;
      if (kind === 'tree' && wood >= targetWood) continue;
      if (kind === 'ruin' && wood >= targetWood && stone >= targetStone) continue;
      const entry = ReignPlan.supply[m.kind];
      picked.push(m.id);
      wood += entry.wood;
      stone += entry.stone;
    }
  }
  while (picked.length) {
    const batch = [];
    let len = 6; // 'clear:'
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

function clearMarkAt(game, x, z) {
  const m = (game.ground.parts || []).find(p => {
    if (!p || !p.id || !Object.hasOwn(ReignPlan.supply, p.kind)) return false;
    const hw = ((p.w || 1) - 1) / 2;
    const hd = ((p.d || 1) - 1) / 2;
    return Math.abs(x - p.x) <= hw && Math.abs(z - p.z) <= hd;
  });
  if (m) game.act('plan', 'clear:' + m.id);
}

function advanceProjectToFinish(game, label) {
  const proj = game.s.plan.project;
  assert.ok(proj, `${label}: expected active s.plan.project`);
  const days = Math.max(1, proj.finish - game.s.turn + 1);
  assert.equal(game.advance(days, false).ran, days, `${label}: advance(${days}) failed`);
  assert.equal(game.s.plan.project, null, `${label}: project should complete`);
}

function handlePetitions(game) {
  const s = game.s;
  const prefs = {
    lease: ['probe', 'judge', 'settle', 'favor'],
    cut: ['divide', 'haul', 'report', 'wait'],
    migrant: ['house', 'inn', 'turn'],
    flood: ['bridge', 'ford'],
    famine: ['feed', 'donate', 'bar'],
    levy: ['remit', 'spread', 'waive'],
    winter: ['supply', 'local'],
    caravan: ['escort', 'tax'],
    raid: ['sortie', 'fort', 'pass']
  };
  let guard = 12;
  while (s.petitions.length && guard-- > 0) {
    const c = s.petitions[0];
    const list = prefs[c.kind] || [];
    let acted = false;
    for (const id of list) {
      if (game.act('case', id)) {
        acted = true;
        break;
      }
    }
    if (!acted) break;
  }
}

function handleReview(game) {
  const s = game.s;
  let guard = 6;
  while (s.review && !s.ending && guard-- > 0) {
    const opts = ReignCareer.options(s).filter(o => !o.disabled);
    const pick = ['appeal', 'confirm', 'stay', 'next', 'defer'].find(id => opts.some(o => o.id === id));
    if (!pick || !game.act('career', pick)) break;
  }
}

function stepDays(game, n) {
  for (let i = 0; i < n; i++) {
    if (game.s.ending) break;
    if (game.s.review) handleReview(game);
    if (game.s.petitions.length) handlePetitions(game);
    if (game.s.ending) break;
    game.advance(1, false);
    if (game.s.review) handleReview(game);
  }
  handlePetitions(game);
}

function paintZoneSafe(game, zid, x1, z1, x2, z2) {
  const { halfX, halfZ } = game.s.map.bounds;
  const ax1 = Math.max(-halfX, Math.min(halfX, x1));
  const az1 = Math.max(-halfZ, Math.min(halfZ, z1));
  const ax2 = Math.max(-halfX, Math.min(halfX, x2));
  const az2 = Math.max(-halfZ, Math.min(halfZ, z2));
  assert.equal(game.act('plan', `zone:${zid}:${ax1}:${az1}:${ax2}:${az2}`), true, `paint zone ${zid} failed`);
}

function tryUpgradeWalls(game, targetLevel, reserveSilver = 160) {
  const { s, model, ground } = game;
  if (s.plan.project || !s.plan.enclosure.closed) return false;
  let q = ReignPlan.quoteUpgrade(s, model, 'all', targetLevel, ground);
  if (!q || !q.cells.length) return false;
  if (!q.ok && s.money < q.cost) {
    salvageMarks(game, q.wood, q.stone);
    q = ReignPlan.quoteUpgrade(s, model, 'all', targetLevel, ground);
  }
  if (q.ok && q.cost <= s.money - reserveSilver) {
    return game.act('plan', `upgrade:all:${targetLevel}`);
  }
  return false;
}

function verifyAndSave(fileName, game, tStart) {
  const { s, model } = game;
  assert.ok(!s.ending, `${fileName}: ended prematurely (${s.ending})`);
  assert.ok(!s.review, `${fileName}: stopped inside annual review`);
  const file = game.file();
  const parsed = JSON.parse(file);
  assert.equal(parsed.version, 'hexi-reign-3', `${fileName}: version must be hexi-reign-3`);
  assert.equal(parsed.mapVersion, 3, `${fileName}: mapVersion must be 3`);
  assert.equal(validSave(file), true, `${fileName}: desktop/files.cjs valid() rejected save`);

  const copy = Reign.load(file, terrain.kind);
  assert.deepEqual(copy.s, s, `${fileName}: reloaded state mismatch`);
  assert.deepEqual(copy.model.items(), model.items(), `${fileName}: reloaded model mismatch`);
  assert.equal(copy.file(), file, `${fileName}: byte-for-byte replay mismatch`);
  assert.equal(copy.advance(1, false).ran, 1, `${fileName}: copy must remain playable (+1 day)`);

  fs.mkdirSync(OUT_SAVES_DIR, { recursive: true });
  const dest = path.join(OUT_SAVES_DIR, fileName);
  if (!fs.existsSync(dest) || fs.readFileSync(dest, 'utf8') !== file) {
    fs.writeFileSync(dest, file);
  }
  const ms = Math.round(performance.now() - tStart);
  const info = {
    file: fileName,
    map: `${s.map.biome}/${s.map.size}/${s.map.walled ? 'walled' : 'unwalled'}/seed=${s.map.seed}`,
    date: Reign.date(s.year, s.day),
    stage: `${s.growth.stage}:${s.growth.stageName}(${s.growth.score})`,
    money: s.money,
    homes: s.homes,
    rank: s.rank,
    def: s.defense,
    enc: s.plan.enclosure.closed ? (s.plan.enclosure.inner && s.plan.enclosure.outer ? 'dual' : 'closed') : 'open',
    items: model.items().length,
    lots: s.privateWorks.lots.length,
    bytes: file.length,
    ms
  };
  summary.push(info);
  console.log(
    `[save] ${info.file} | ${info.map} | ${info.date} | ${info.stage} | ` +
    `${info.money}两 ${info.homes}户 rank=${info.rank} def=${info.def} enc=${info.enc} ` +
    `items=${info.items} lots=${info.lots} | ${info.bytes}B (${info.ms}ms)`
  );
}

// ============================================================================
// 1. 01-绿洲无城开局.json (oasis, compact, walled: false, seed 1731)
// ============================================================================
{
  const t0 = performance.now();
  const g = Reign.campaign('new', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'oasis', size: 'compact', seed: 1731, walled: false
  }, 'normal');
  paintZoneSafe(g, 'residential', 6, 6, 16, 14);
  paintZoneSafe(g, 'agricultural', -22, 12, -10, 20);
  const well = buildOne(g, 'well', 22);
  assert.ok(well, '01: well build failed');
  const roadSite = findBuildSite(g, 'road', { maxR: 16 });
  if (roadSite.length >= 3) {
    g.act('build', roadSite.slice(0, 3).map(p => ({ tool: 'road', x: p.x, z: p.z, rotation: 0 })));
  }
  const house = buildOne(g, 'house', 22);
  assert.ok(house, '01: house build failed');
  stepDays(g, 3);
  assert.equal(g.s.day, 4);
  assert.equal(g.s.plan.enclosure.closed, false);
  verifyAndSave('01-绿洲无城开局.json', g, t0);
}

// ============================================================================
// 2. 02-戈壁初筑木栅.json (gobi, standard, walled: false, seed 2468)
// ============================================================================
{
  const t0 = performance.now();
  const g = Reign.campaign('new', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'gobi', size: 'standard', seed: 2468, walled: false
  }, 'normal');
  paintZoneSafe(g, 'residential', 5, 5, 13, 11);
  paintZoneSafe(g, 'commercial', 5, -11, 13, -5);
  paintZoneSafe(g, 'military', -13, -11, -6, -5);

  let qAuto = ReignPlan.quoteAutoWall(g.s, g.model, g.ground, 1);
  assert.ok(qAuto && qAuto.walls.length > 0 && qAuto.gates.length >= 1, '02: quoteAutoWall(1) failed');
  if (!qAuto.ok && g.s.money < qAuto.cost) {
    salvageMarks(g, qAuto.wood, qAuto.stone);
    qAuto = ReignPlan.quoteAutoWall(g.s, g.model, g.ground, 1);
  }
  assert.ok(qAuto.ok, `02: autoWall(1) not affordable: ${qAuto.missing.join(',')}`);
  assert.equal(g.act('plan', 'autoWall:1'), true, '02: autoWall:1 failed');
  advanceProjectToFinish(g, '02-autoWall');
  assert.equal(g.s.plan.enclosure.closed, true, '02: palisade must form closed enclosure');

  assert.ok(buildOne(g, 'well', 22), '02: well failed');
  assert.ok(buildOne(g, 'house', 20), '02: house failed');
  assert.ok(buildOne(g, 'shop', 20), '02: shop failed');
  stepDays(g, 5);
  verifyAndSave('02-戈壁初筑木栅.json', g, t0);
}

// ============================================================================
// 3. 03-山麓初立城郭.json (foothill, compact, walled: true, seed 3579)
// ============================================================================
{
  const t0 = performance.now();
  const g = Reign.campaign('town', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'foothill', size: 'compact', seed: 3579, walled: true
  }, 'normal');
  paintZoneSafe(g, 'residential', 5, 4, 12, 10);
  paintZoneSafe(g, 'commercial', 4, -10, 12, -4);
  paintZoneSafe(g, 'civic', -12, -10, -5, -4);
  paintZoneSafe(g, 'agricultural', -22, 16, -12, 24);

  for (const tool of ['well', 'clinic', 'granary', 'workshop', 'house', 'shop', 'school', 'watch']) {
    buildOne(g, tool, 24);
  }
  // 推进 7 个月并处理政务与水利
  for (let m = 1; m <= 7; m++) {
    stepDays(g, 30);
    if (g.s.money > 300 && g.s.buildings.house < 2) buildOne(g, 'house', 24);
    if (g.s.money > 300 && g.s.buildings.shop < 2) buildOne(g, 'shop', 24);
    if (g.s.money > 240 && g.s.grain < 200 && g.s.turn >= g.s.market.buyUntil) g.act('economy', 'buy');
    const exp = ReignCity.expansion(g.s);
    if (exp && !exp.missing.length) g.act('city', exp.id);
    if (g.s.plan.enclosure.closed && m === 3) tryUpgradeWalls(g, 2, 180);
  }
  stepDays(g, 4);
  assert.equal(g.s.plan.enclosure.closed, true, '03: foothill walled county should remain closed');
  verifyAndSave('03-山麓初立城郭.json', g, t0);
}

// ============================================================================
// 4. 04-河谷双环县城.json (valley, standard, walled: true, seed 4680)
// ============================================================================
{
  const t0 = performance.now();
  const g = Reign.campaign('trade', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'valley', size: 'standard', seed: 4680, walled: true
  }, 'gentle');
  const { s, model } = g;

  paintZoneSafe(g, 'residential', 6, 6, 18, 15);
  paintZoneSafe(g, 'commercial', 6, -15, 18, -6);
  paintZoneSafe(g, 'civic', -18, -15, -6, -6);
  paintZoneSafe(g, 'industrial', -18, 6, -6, 15);
  paintZoneSafe(g, 'agricultural', 24, 18, 36, 28);

  // 河谷县城自带外郭 [-15..15, -13..13]，再于东北空地合围子城 [3..11, -9..-3] 设门楼，形成内外双环！
  // （避开四向官道，以绕行 ReignTenure 对道路占地建门的限制，完全经真实营造政令成环。）
  const keep = { x1: 3, x2: 11, z1: -9, z2: -3 };
  const keepWalls = [];
  for (let x = keep.x1; x <= keep.x2; x++) {
    for (const z of [keep.z1, keep.z2]) {
      keepWalls.push({ tool: 'wall', x, z, rotation: 0 });
    }
  }
  for (let z = keep.z1 + 1; z < keep.z2; z++) {
    for (const x of [keep.x1, keep.x2]) {
      keepWalls.push({ tool: 'wall', x, z, rotation: 0 });
    }
  }
  assert.equal(g.act('build', keepWalls), true, '04: inner keep ring failed');
  const keepGateCandidates = [
    { x: 7, z: -3, rotation: 0 },
    { x: 7, z: -9, rotation: 0 },
    { x: 3, z: -6, rotation: 1 },
    { x: 11, z: -6, rotation: 1 }
  ];
  for (const gt of keepGateCandidates) {
    const p = model.plan('gate', gt.x, gt.z, gt.rotation);
    if (p.ok && !ReignCity.reason(s, model, p) && g.act('build', [{ tool: 'gate', ...gt }])) break;
  }
  assert.equal(s.plan.enclosure.closed, true, '04: dual ring must be closed');
  assert.ok(s.plan.enclosure.inner && s.plan.enclosure.outer, '04: must detect both inner & outer rings');

  // 筑内城衔接石路与设施，并开垦劝农区农田
  for (const tool of ['well', 'clinic', 'granary', 'workshop', 'house', 'shop', 'school', 'watch']) {
    buildOne(g, tool, 26);
  }
  const farmSite = findBuildSite(g, 'farm', { minR: 25, maxR: 44 });
  if (farmSite.length) {
    g.act('build', [{ tool: 'farm', x: farmSite[0].x, z: farmSite[0].z, rotation: 0 }]);
  }

  let up2 = false;
  for (let m = 1; m <= 14; m++) {
    stepDays(g, 30);
    checkLedger(s.privateWorks, `04-m${m}`);
    if (s.market.open && s.money > 260 && s.turn >= s.market.guardUntil) g.act('economy', 'guard');
    if (s.money > 280 && s.buildings.road < 12) {
      const roads = findBuildSite(g, 'road', { maxR: 24 }).slice(0, 4);
      if (roads.length) g.act('build', roads.map(p => ({ tool: 'road', x: p.x, z: p.z, rotation: 0 })));
    }
    if (s.money > 300 && s.buildings.house < 3) buildOne(g, 'house', 24);
    if (s.money > 300 && s.buildings.shop < 3) buildOne(g, 'shop', 24);
    if (s.money > 380 && !s.buildings.post && s.rank >= 1) buildOne(g, 'post', 28);
    if (s.money > 400 && !s.buildings.guild && s.rank >= 1 && s.city.tier >= 2) buildOne(g, 'guild', 28);
    const exp = ReignCity.expansion(s);
    if (exp && !exp.missing.length) g.act('city', exp.id);
    if (!up2 && m >= 2 && s.money > 520) up2 = tryUpgradeWalls(g, 2, 160);
  }
  if (s.plan.project) advanceProjectToFinish(g, '04-final-upgrade');
  stepDays(g, 3);
  assert.ok(s.plan.enclosure.inner && s.plan.enclosure.outer, '04: dual ring must persist');
  verifyAndSave('04-河谷双环县城.json', g, t0);
}

// ============================================================================
// 5. 05-边塞关城守备.json (frontier, vast, walled: true, seed 5791)
// ============================================================================
{
  const t0 = performance.now();
  const g = Reign.campaign('border', 'soldier', terrain.kind, {
    mapVersion: 3, biome: 'frontier', size: 'vast', seed: 5791, walled: true
  }, 'gentle');
  const { s, model, ground } = g;

  paintZoneSafe(g, 'military', -24, -18, -10, -4);
  paintZoneSafe(g, 'residential', 6, 6, 18, 16);
  paintZoneSafe(g, 'commercial', 6, -15, 18, -5);
  paintZoneSafe(g, 'industrial', -18, 6, -6, 15);
  paintZoneSafe(g, 'agricultural', 24, 18, 38, 30);

  for (const tool of ['well', 'clinic', 'granary', 'workshop', 'watch', 'school', 'house', 'shop']) {
    buildOne(g, tool, 28);
  }
  // 边塞军备与防线初整
  if (s.border) {
    g.act('border', 'recruit');
    g.act('border', 'supply');
    g.act('border', 'scout');
  }

  let wallUp3 = false;
  let fortBuilt = false;
  let months = 0;
  for (let m = 1; m <= 18; m++) {
    stepDays(g, 30);
    months = m;
    if (s.ending) break;
    checkLedger(s.privateWorks, `05-m${m}`);
    if (s.market.open && s.money > 240 && s.turn >= s.market.guardUntil) g.act('economy', 'guard');
    if (s.grain < 240 && s.money > 200 && s.turn >= s.market.buyUntil) g.act('economy', 'buy');
    if (s.border && m % 6 === 0 && s.money > 220) {
      g.act('border', 'supply');
      g.act('border', 'scout');
    }
    if (s.money > 280 && s.buildings.road < 12) {
      const roads = findBuildSite(g, 'road', { maxR: 26 }).slice(0, 4);
      if (roads.length) g.act('build', roads.map(p => ({ tool: 'road', x: p.x, z: p.z, rotation: 0 })));
    }
    if (s.money > 320 && s.buildings.house < 3) buildOne(g, 'house', 26);
    if (s.money > 320 && s.buildings.shop < 3) buildOne(g, 'shop', 26);
    if (s.money > 380 && !s.buildings.post && s.rank >= 1) buildOne(g, 'post', 30);
    if (s.money > 400 && !s.buildings.guild && s.rank >= 1 && s.city.tier >= 2) buildOne(g, 'guild', 30);
    if (s.money > 440 && !s.buildings.academy && s.rank >= 1 && s.city.tier >= 2) buildOne(g, 'academy', 30);
    const exp = ReignCity.expansion(s);
    if (exp && !exp.missing.length) g.act('city', exp.id);
    if (!wallUp3 && m >= 2 && !s.plan.project && s.money > 480) {
      wallUp3 = tryUpgradeWalls(g, 3, 180);
    }
  }
  assert.equal(months, 18, '05: expected 18 months run');
  if (s.plan.project) advanceProjectToFinish(g, '05-wall-upgrade');
  // 确保有商队在途，便于体验实景点击商队卷签
  for (let d = 0; d < 40 && s.market.caravans.length === 0; d++) stepDays(g, 1);
  if (s.market.caravans.length === 0) stepDays(g, 2);
  verifyAndSave('05-边塞关城守备.json', g, t0);
}

// ============================================================================
// 6. 06-草原繁城五载.json (steppe, vast, walled: false, seed 6802)
// ============================================================================
{
  const t0 = performance.now();
  const g = Reign.campaign('trade', 'scholar', terrain.kind, {
    mapVersion: 3, biome: 'steppe', size: 'vast', seed: 6802, walled: false
  }, 'gentle');
  const { s, model, ground } = g;

  const initialStage = s.growth.stage;
  assert.equal(g.act('economy', 'light'), true, '06: switch to light tax failed');
  paintZoneSafe(g, 'residential', 6, 6, 18, 16);
  paintZoneSafe(g, 'commercial', 6, -14, 16, -6);
  paintZoneSafe(g, 'civic', -16, -14, -8, -6);
  paintZoneSafe(g, 'agricultural', -34, 18, -22, 28);

  for (const tool of ['well', 'clinic', 'workshop', 'granary', 'house', 'shop', 'school', 'watch']) {
    assert.ok(buildOne(g, tool, 26), `06: initial ${tool} failed`);
  }

  let qAuto = ReignPlan.quoteAutoWall(s, model, ground, 1);
  if (qAuto && !qAuto.ok && s.money < qAuto.cost) {
    salvageMarks(g, qAuto.wood, qAuto.stone);
    qAuto = ReignPlan.quoteAutoWall(s, model, ground, 1);
  }
  if (qAuto && qAuto.ok) g.act('plan', 'autoWall:1');

  let wallUp2 = false;
  let wallUp3 = false;
  for (let m = 1; m <= 60; m++) {
    stepDays(g, 30);
    assert.ok(!s.ending, `06: ended at month ${m}: ${s.ending}`);
    checkLedger(s.privateWorks, `06-m${m}`);

    if (s.market.open && s.money > 240 && s.turn >= s.market.guardUntil) g.act('economy', 'guard');
    if (s.grain < 180 && s.money > 220 && s.turn >= s.market.buyUntil) g.act('economy', 'buy');
    if (s.families.some(f => f.hungry) && s.money > 150 && s.grain > 160 && s.turn >= s.market.reliefUntil) {
      g.act('economy', 'relief');
    }
    if (s.money > 300 && s.buildings.well < 2) buildOne(g, 'well', 26);
    if (s.money > 340 && !s.buildings.school && s.city.tier >= 1) buildOne(g, 'school', 26);
    if (s.money > 340 && !s.buildings.watch && s.city.tier >= 1) buildOne(g, 'watch', 26);
    if (s.money > 380 && !s.buildings.post && s.rank >= 1) buildOne(g, 'post', 28);
    if (s.money > 400 && !s.buildings.guild && s.rank >= 1 && s.city.tier >= 2) buildOne(g, 'guild', 28);
    if (s.money > 440 && !s.buildings.academy && s.rank >= 1 && s.city.tier >= 2) buildOne(g, 'academy', 28);
    if (s.money > 500 && !s.buildings.bazaar && s.rank >= 2 && s.city.tier >= 2) buildOne(g, 'bazaar', 28);
    if (s.money > 460 && !s.buildings.depot && s.rank >= 2 && s.city.tier >= 2) buildOne(g, 'depot', 28);
    if (s.money > 520 && !s.buildings.court && s.rank >= 2 && s.city.tier >= 3) buildOne(g, 'court', 28);
    if (s.money > 240 && s.buildings.shop < 3) buildOne(g, 'shop', 26);
    if (s.money > 220 && s.buildings.house < 3) buildOne(g, 'house', 26);
    if (s.money > 150) g.act('living', 'invite');

    const exp = ReignCity.expansion(s);
    if (exp && !exp.missing.length) g.act('city', exp.id);
    if (!wallUp2 && m >= 4 && s.money > 480) wallUp2 = tryUpgradeWalls(g, 2, 200);
    else if (wallUp2 && !wallUp3 && m >= 10 && s.money > 680) wallUp3 = tryUpgradeWalls(g, 3, 200);
  }
  if (s.plan.project) advanceProjectToFinish(g, '06-wall-upgrade');
  assert.ok(s.growth.stage >= 3 && s.growth.stage > initialStage, `06: expected urban growth stage >= 3, got ${s.growth.stage}(${s.growth.stageName})`);
  assert.ok(s.privateWorks.lots.length >= 6, `06: expected organic private lots >= 6, got ${s.privateWorks.lots.length}`);
  verifyAndSave('06-草原繁城五载.json', g, t0);
}

// ============================================================================
// 7. 丝路山麓-营造图.json (countyWorks version: 3 album)
// ============================================================================
{
  const t0 = performance.now();
  const storage = new Map();
  const ctx = vm.createContext({
    performance: { now: () => 0 },
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    CountyMap,
    CountyBuild
  });
  ctx.window = ctx;
  for (const rel of ['demo/three.min', 'county/land', 'county/town', 'county/world']) {
    const fp = require.resolve('../public/' + rel + '.js');
    vm.runInContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
  }
  const worldTerrain = ctx.countyTerrain();
  worldTerrain.captureLand();
  const cfg = { biome: 'foothill', size: 'standard', seed: 2468, walled: false };
  worldTerrain.setCountyMap(cfg);
  const works = ctx.countyWorks(worldTerrain);
  const m = works.model;

  function placeBP(tool, x, z, rotation = 0) {
    const p = m.plan(tool, x, z, rotation);
    if (!p.ok) return false;
    return works.commit([p]) === 1;
  }
  function findBP(tool, minR, maxR, rotation = 0) {
    const def = CountyBuild.tools[tool];
    const hw = ((rotation % 2 ? def.d : def.w) - 1) / 2;
    const hd = ((rotation % 2 ? def.w : def.d) - 1) / 2;
    const b = worldTerrain.bounds;
    for (let r = Math.floor(minR); r <= Math.ceil(maxR); r++) {
      for (let z = -r; z <= r; z++) {
        for (let x = -r; x <= r; x++) {
          if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
          if (Math.abs(x) + hw > b.halfX || Math.abs(z) + hd > b.halfZ) continue;
          const d = Math.hypot(x, z);
          if (d < minR || d > maxR) continue;
          if (worldTerrain.kind(x, z) !== null || m.at(x, z) !== null) continue;
          const p = m.plan(tool, x, z, rotation);
          if (p.ok) return { x, z, d };
        }
      }
    }
    return null;
  }

  // 先筑一圈依势山麓城垣与四面城门（借用 Reign.start 状态测算 autoWall 基准轮廓，再逐格合法提交到 countyWorks）
  const refGame = Reign.start('town', 'scholar', terrain.kind, { mapVersion: 3, ...cfg });
  const qAuto = ReignPlan.quoteAutoWall(refGame.s, refGame.model, refGame.ground, 1);
  assert.ok(qAuto && qAuto.walls.length > 0 && qAuto.gates.length >= 1, 'blueprint: quoteAutoWall failed');
  const wallPlans = [];
  for (const w of qAuto.walls) {
    const p = m.plan('wall', w.x, w.z, 0);
    if (p.ok) wallPlans.push(p);
  }
  works.commit(wallPlans);
  for (const gt of qAuto.gates) {
    const p = m.plan('gate', gt.x, gt.z, gt.rotation % 2 === 1 ? 1 : 0);
    if (p.ok) works.commit([p]);
  }

  // 开一条城内引水渠并跨渠架木桥（展示 under 覆盖层级）
  const canalStart = findBP('canal', 6, 12);
  if (canalStart) {
    const canalStroke = [];
    for (let i = 0; i < 6; i++) {
      const p = m.plan('canal', canalStart.x, canalStart.z + i, 0);
      if (p.ok) canalStroke.push(p);
    }
    if (canalStroke.length >= 3) {
      works.commit(canalStroke);
      const mid = canalStroke[Math.floor(canalStroke.length / 2)];
      placeBP('bridge', mid.x, mid.z, 1);
    }
  }

  // 铺设城内石板巷道与各类营造建筑
  for (const [tool, minR, maxR, count, rot] of [
    ['well', 3, 12, 2, 0],
    ['house', 5, 15, 5, 0],
    ['shop', 5, 15, 4, 0],
    ['clinic', 5, 14, 1, 0],
    ['workshop', 6, 15, 2, 0],
    ['school', 5, 15, 1, 0],
    ['watch', 4, 13, 1, 0],
    ['granary', 7, 16, 1, 0],
    ['post', 16, 28, 1, 0],
    ['guild', 6, 18, 1, 0],
    ['farm', 18, 34, 4, 0],
    ['tree', 12, 22, 8, 0]
  ]) {
    for (let i = 0; i < count; i++) {
      const spot = findBP(tool, minR, maxR, rot);
      if (spot) placeBP(tool, spot.x, spot.z, rot);
    }
  }

  // 补齐六大功能坊区（键格式 "x,z": zoneId，与 world.js / app.js / city-plan.js 一致）
  const zones = {};
  const paintBP = (zid, x1, z1, x2, z2) => {
    for (let z = z1; z <= z2; z++) for (let x = x1; x <= x2; x++) zones[x + ',' + z] = zid;
  };
  paintBP('residential', 5, 5, 13, 11);
  paintBP('commercial', 5, -11, 13, -5);
  paintBP('civic', -13, -11, -5, -5);
  paintBP('industrial', -13, 5, -6, 11);
  paintBP('military', -14, -4, -10, 4);
  paintBP('agricultural', 20, 16, 32, 26);
  works.setZones(zones);

  const bpRaw = works.file();
  const bpParsed = JSON.parse(bpRaw);
  assert.equal(bpParsed.version, 3, 'blueprint version must be 3');
  assert.deepEqual(bpParsed.map, cfg, 'blueprint map mismatch');
  assert.ok(Object.keys(bpParsed.zones).length > 100, 'blueprint zones should be populated');
  assert.ok(bpParsed.buildings.length >= 40, 'blueprint buildings should be rich');

  // 使用全新 countyWorks 实例读回核验零告警且逐字节一致
  const verifyTerrain = ctx.countyTerrain();
  verifyTerrain.captureLand();
  const verifyWorks = ctx.countyWorks(verifyTerrain);
  assert.equal(verifyWorks.load(bpRaw), true, 'verifyWorks.load(blueprint) failed');
  assert.equal(verifyWorks.warning(), '', 'verifyWorks reported warning');
  assert.equal(verifyWorks.file(), bpRaw, 'blueprint roundtrip mismatch');
  assert.equal(JSON.stringify(verifyWorks.zones()), JSON.stringify(zones), 'blueprint zones roundtrip mismatch');

  fs.mkdirSync(path.dirname(OUT_BLUEPRINT), { recursive: true });
  fs.writeFileSync(OUT_BLUEPRINT, bpRaw);
  console.log(
    `[blueprint] 丝路山麓-营造图.json | foothill/standard/unwalled/seed=2468 | ` +
    `buildings=${bpParsed.buildings.length} tools=${new Set(bpParsed.buildings.map(b => b.tool)).size} ` +
    `zoneCells=${Object.keys(bpParsed.zones).length} | ${bpRaw.length}B (${Math.round(performance.now() - t0)}ms)`
  );
}

console.log(`ALL GENERATED in ${((performance.now() - tAll) / 1000).toFixed(2)}s`);
