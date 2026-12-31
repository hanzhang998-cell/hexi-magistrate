'use strict';

// M3 有机演进集成测试：覆盖 V3 初始化与 V1/V2 隔离、60 个月合法治理驱动的自然扩张
// （多地块民建、自发延巷、灰瓦→合院→楼院升层、关厢成市、三村活力、城貌跃迁）、
// 动态地价（tenure.price）、实体绑定（bindEntities）及 hexi-reign-3 确定性存档重放。
const assert = require('node:assert/strict');

if (!globalThis.CountyMap) require('../public/county/county-map.js');
if (!globalThis.ReignPlan) require('../public/reign/city-plan.js');
if (!globalThis.ReignGrowth) require('../public/reign/urban-growth.js');
const { terrain } = require('../scripts/domain-engine.cjs');
const { valid: validSave } = require('../desktop/files.cjs');

const {
  Reign,
  ReignPlan,
  ReignGrowth,
  ReignCity,
  ReignTenure,
  ReignCareer,
  CountyBuild
} = globalThis;

const BASE_PRICES = { public: 2, family: 3, trade: 5, estate: 4, army: 5, temple: 4, wild: 1 };
const VALID_HEALTH = new Set(['兴旺', '平稳', '吃紧', '凋敝']);

function classicPrice(s, kind, x, z) {
  const city = ReignCity.level(s);
  const local = Math.abs(x) <= city.x && Math.abs(z) <= city.z;
  const street = Math.abs(x) <= 4 || Math.abs(z) <= 4;
  return BASE_PRICES[kind] + (local ? 1 : 0) + (street ? 1 : 0) + (local && s.homes >= 480 ? 1 : 0);
}

function checkLedger(a, label) {
  assert.equal(
    a.cash,
    a.opening + a.income + a.rent + a.sales - a.spent,
    `${label}: 民资账簿须收支平衡`
  );
  assert.ok(Number.isSafeInteger(a.cash) && a.cash >= 0, `${label}: 民资现银须为非负整数`);
}

function findBuildSite(game, tool, opts = {}) {
  const { s, model } = game;
  const { halfX, halfZ } = s.map.bounds;
  const def = CountyBuild.tools[tool];
  const hw = (def.w - 1) / 2;
  const hd = (def.d - 1) / 2;
  const maxR = opts.maxR ?? 28;
  const cands = [];
  for (let z = -halfZ + hd; z <= halfZ - hd; z++) {
    for (let x = -halfX + hw; x <= halfX - hw; x++) {
      const dist = Math.hypot(x, z);
      if (dist > maxR) continue;
      const p = model.plan(tool, x, z, 0);
      if (!p.ok || ReignCity.reason(s, model, p)) continue;
      cands.push({ x, z, dist });
    }
  }
  cands.sort((a, b) => a.dist - b.dist || a.x - b.x || a.z - b.z);
  return cands;
}

function buildOne(game, tool, maxR = 28) {
  for (const c of findBuildSite(game, tool, { maxR })) {
    if (game.act('build', [{ tool, x: c.x, z: c.z, rotation: 0 }])) return c;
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

function assertEntitiesValid(game, label, requireCaravans = false) {
  const { s, model, ground } = game;
  const { halfX, halfZ } = s.map.bounds;
  const bound = ReignGrowth.bindEntities(s, model, ground);
  assert.ok(bound && Array.isArray(bound.walkers) && Array.isArray(bound.caravans), `${label}: bindEntities 返回结构无效`);
  assert.ok(bound.walkers.length > 0 && bound.walkers.length <= 48, `${label}: walkers 数量异常 (${bound.walkers.length})`);

  const townWalkers = bound.walkers.filter(w => !w.isFarmer);
  const farmWalkers = bound.walkers.filter(w => w.isFarmer);
  assert.ok(townWalkers.length > 0 && farmWalkers.length > 0, `${label}: walkers 须兼含城镇住户与田户`);

  const peopleById = new Map(s.living.people.map(p => [p.id, p]));
  const famById = new Map(s.families.map(f => [f.id, f]));

  for (const w of bound.walkers) {
    assert.ok(typeof w.id === 'string' && w.id.length > 0, `${label}: walker.id 缺失`);
    assert.ok(typeof w.name === 'string' && w.name.length > 0, `${label}: walker.name 缺失`);
    assert.ok(typeof w.job === 'string' && w.job.length > 0, `${label}: walker.job 缺失`);
    assert.ok(typeof w.role === 'string' && w.role.length > 0, `${label}: walker.role 缺失`);
    for (const [axis, val, limit] of [
      ['homeX', w.homeX, halfX],
      ['homeZ', w.homeZ, halfZ],
      ['workX', w.workX, halfX],
      ['workZ', w.workZ, halfZ]
    ]) {
      assert.ok(Number.isFinite(val) && Math.abs(val) <= limit, `${label}: ${w.id}.${axis}=${val} 越界 (±${limit})`);
    }
    if (w.isFarmer) {
      const f = famById.get(w.personId);
      assert.ok(f, `${label}: 田户 walker 未对应真实田户 ID ${w.personId}`);
      assert.equal(w.name, f.name, `${label}: 田户姓名不一致`);
      assert.equal(w.job, '田户', `${label}: 田户职业应为田户`);
    } else {
      const p = peopleById.get(w.personId);
      assert.ok(p, `${label}: 城镇 walker 未对应真实户籍 ID ${w.personId}`);
      assert.equal(w.name, p.name, `${label}: 城镇住户姓名不一致`);
      assert.equal(w.job, p.job, `${label}: 城镇住户职业不一致`);
    }
  }

  if (requireCaravans) {
    assert.ok(bound.caravans.length >= 1, `${label}: 在途时段应绑定至少 1 支商队`);
  }
  for (const c of bound.caravans) {
    assert.ok(typeof c.id === 'string' && c.id.length > 0, `${label}: caravan.id 缺失`);
    assert.ok(typeof c.firm === 'string' && c.firm.length > 0, `${label}: caravan.firm 缺失`);
    assert.ok(typeof c.good === 'string' && c.good.length > 0, `${label}: caravan.good 缺失`);
    assert.ok(typeof c.routeName === 'string' && c.routeName.length > 0, `${label}: caravan.routeName 缺失`);
    assert.ok(Number.isFinite(c.progress) && c.progress >= 0 && c.progress <= 1, `${label}: caravan.progress 异常`);
    assert.ok(Number.isFinite(c.x) && Math.abs(c.x) <= halfX, `${label}: caravan.x=${c.x} 越界`);
    assert.ok(Number.isFinite(c.z) && Math.abs(c.z) <= halfZ, `${label}: caravan.z=${c.z} 越界`);
    assert.ok(Number.isFinite(c.qty) && c.qty >= 0, `${label}: caravan.qty 异常`);
  }
  return bound;
}

// ============================================================================
// 1. 初始化与旧模式隔离（V3 无墙开局初始化 s.growth；V1/V2 不初始化）
// ============================================================================
const oasisSel = { mapVersion: 3, biome: 'oasis', size: 'standard', seed: 1731, walled: false };
const game = Reign.campaign('trade', 'scholar', terrain.kind, oasisSel, 'gentle');
const { s, model, ground } = game;

assert.ok(s.growth, '1: V3 无墙战役开局必须初始化 s.growth');
assert.ok(
  Number.isInteger(s.growth.stage) && s.growth.stage >= 0 && s.growth.stage <= 1,
  `1: 初始城貌阶段应为早期阶段，实得 ${s.growth.stage}`
);
assert.equal(
  s.growth.stageName,
  ReignGrowth.stages[s.growth.stage].name,
  '1: s.growth.stageName 须与 ReignGrowth.stages[s.growth.stage].name 一致'
);
assert.ok(Number.isFinite(s.growth.score), '1: s.growth.score 须为有限数值');
const initialStage = s.growth.stage;
const initialScore = s.growth.score;

const v1Game = Reign.campaign('town', 'scholar', terrain.kind, null, 'normal');
assert.equal(v1Game.s.growth, undefined, '1: V1 经典模式不得初始化 s.growth');
const v2Game = Reign.campaign('ruins', 'scholar', terrain.kind, { site: 0, seed: 1357 }, 'normal');
assert.equal(v2Game.s.growth, undefined, '1: V2 边塞模式不得初始化 s.growth');
v1Game.advance(30, false);
v2Game.advance(30, false);
assert.equal(v1Game.s.growth, undefined, '1: V1 经月末推进后仍不得初始化 s.growth');
assert.equal(v2Game.s.growth, undefined, '1: V2 经月末推进后仍不得初始化 s.growth');

// 在开局第 1 日即有首发商队在途，先核验一次实体与商队绑定
const initBound = assertEntitiesValid(game, '1-init', true);
console.log(
  `1/5 通过：V3 开局初始化城貌「${s.growth.stageName}」（${initialScore} 分），首发绑定 ${initBound.walkers.length} 人 / ${initBound.caravans.length} 队；V1/V2 完全隔离。`
);

// ============================================================================
// 2. 60 个月合法治理驱动的多阶段有机扩张（无任何直接篡改状态）
// ============================================================================
// 划设安居坊、市肆坊与礼教坊（在城内留出非临主路腹地以触发民间自筹延巷）
assert.equal(game.act('economy', 'light'), true, '2: 切换轻赋失败');
assert.equal(game.act('plan', 'zone:residential:6:6:18:16'), true, '2: 划设安居坊失败');
assert.equal(game.act('plan', 'zone:commercial:6:-14:16:-6'), true, '2: 划设市肆坊失败');
assert.equal(game.act('plan', 'zone:civic:-16:-14:-8:-6'), true, '2: 划设礼教坊失败');

// 兴建基础市政与配套设施（水井、医馆、工坊、义仓、民居、商铺、乡学、望楼）
for (const tool of ['well', 'clinic', 'workshop', 'granary', 'house', 'shop', 'school', 'watch']) {
  assert.ok(buildOne(game, tool, 26), `2: 官建起始设施 ${tool} 失败`);
}

// 依势拟城围建木栅闭环（不足木石时合法清理残垣林木）
let qAuto = ReignPlan.quoteAutoWall(s, model, ground, 1);
assert.ok(qAuto && qAuto.walls.length > 0, '2: quoteAutoWall(1) 须返回可行城垣方案');
if (!qAuto.ok && s.money < qAuto.cost) {
  salvageMarks(game, qAuto.wood, qAuto.stone);
  qAuto = ReignPlan.quoteAutoWall(s, model, ground, 1);
}
if (qAuto.ok) {
  assert.equal(game.act('plan', 'autoWall:1'), true, '2: autoWall:1 筑城失败');
}

const initialRoads = model.items().filter(it => it.tool === 'road').length;
const observedStages = new Set([initialStage, s.growth.stage]);
let wallUpgraded2 = false;
let wallUpgraded3 = false;
let caravanSample = null;
let monthsRan = 0;

for (let m = 1; m <= 60; m++) {
  for (let step = 0; step < 30; step++) {
    if (s.ending) break;
    if (s.review) handleReview(game);
    if (s.petitions.length) handlePetitions(game);
    if (s.ending) break;
    game.advance(1, false);
    if (!caravanSample && s.market.caravans.length > 0) {
      caravanSample = assertEntitiesValid(game, `4-transit-m${m}`, true);
    }
    if (s.review) handleReview(game);
  }
  if (s.ending) break;
  monthsRan = m;
  handlePetitions(game);

  observedStages.add(s.growth.stage);
  assert.equal(
    s.growth.stageName,
    ReignGrowth.stages[s.growth.stage].name,
    `2: 第 ${m} 月 s.growth.stageName 须与 ReignGrowth.stages 匹配`
  );
  checkLedger(s.privateWorks, `m${m}`);

  // 常规政务与城建推进：护商、补粮、扩建配套与分期升筑城垣
  if (s.market.open && s.money > 240 && s.turn >= s.market.guardUntil) {
    game.act('economy', 'guard');
  }
  if (s.grain < 180 && s.money > 220 && s.turn >= s.market.buyUntil) {
    game.act('economy', 'buy');
  }
  if (s.families.some(f => f.hungry) && s.money > 150 && s.grain > 160 && s.turn >= s.market.reliefUntil) {
    game.act('economy', 'relief');
  }
  if (s.money > 300 && s.buildings.well < 2) buildOne(game, 'well', 26);
  if (s.money > 340 && !s.buildings.school && s.city.tier >= 1) buildOne(game, 'school', 26);
  if (s.money > 340 && !s.buildings.watch && s.city.tier >= 1) buildOne(game, 'watch', 26);
  if (s.money > 380 && !s.buildings.post && s.rank >= 1) buildOne(game, 'post', 28);
  if (s.money > 400 && !s.buildings.guild && s.rank >= 1 && s.city.tier >= 2) buildOne(game, 'guild', 28);
  if (s.money > 440 && !s.buildings.academy && s.rank >= 1 && s.city.tier >= 2) buildOne(game, 'academy', 28);
  if (s.money > 500 && !s.buildings.bazaar && s.rank >= 2 && s.city.tier >= 2) buildOne(game, 'bazaar', 28);
  if (s.money > 460 && !s.buildings.depot && s.rank >= 2 && s.city.tier >= 2) buildOne(game, 'depot', 28);
  if (s.money > 520 && !s.buildings.court && s.rank >= 2 && s.city.tier >= 3) buildOne(game, 'court', 28);
  if (s.money > 240 && s.buildings.shop < 3) buildOne(game, 'shop', 26);
  if (s.money > 220 && s.buildings.house < 3) buildOne(game, 'house', 26);
  if (s.money > 150) game.act('living', 'invite');

  const exp = ReignCity.expansion(s);
  if (exp && !exp.missing.length) {
    game.act('city', exp.id);
  }

  if (!s.plan.project && s.plan.enclosure.closed && !wallUpgraded2 && s.money > 480) {
    let q2 = ReignPlan.quoteUpgrade(s, model, 'all', 2, ground);
    if (q2 && q2.cells.length > 0) {
      if (!q2.ok && s.money < q2.cost) {
        salvageMarks(game, q2.wood, q2.stone);
        q2 = ReignPlan.quoteUpgrade(s, model, 'all', 2, ground);
      }
      if (q2.ok && q2.cost < s.money - 200 && game.act('plan', 'upgrade:all:2')) {
        wallUpgraded2 = true;
      }
    }
  } else if (!s.plan.project && wallUpgraded2 && !wallUpgraded3 && s.money > 680) {
    let q3 = ReignPlan.quoteUpgrade(s, model, 'all', 3, ground);
    if (q3 && q3.cells.length > 0) {
      if (!q3.ok && s.money < q3.cost) {
        salvageMarks(game, q3.wood, q3.stone);
        q3 = ReignPlan.quoteUpgrade(s, model, 'all', 3, ground);
      }
      if (q3.ok && q3.cost < s.money - 200 && game.act('plan', 'upgrade:all:3')) {
        wallUpgraded3 = true;
      }
    }
  }
}

assert.equal(monthsRan, 60, `2: 应平稳完成 60 个月演进，实跑 ${monthsRan} 月（ending=${s.ending}）`);
assert.ok(s.growth.stage >= 3, `2: 60 个月后应至少跃迁至规制县城（3 阶），实得 ${s.growth.stage}（${s.growth.stageName}，${s.growth.score} 分）`);
assert.ok(s.growth.stage > initialStage && observedStages.size >= 3, `2: 应跨越多个城貌阶段，轨迹=${[...observedStages].join('→')}`);
assert.ok(s.growth.score > initialScore, '2: 城貌综合评分须明显增长');
assert.ok(s.growth.rev > 0, '2: 演进发生实质变动后 s.growth.rev 须递增');

// 核验多地块民建、自发延巷、院落升层、关厢成市与三村活力
assert.ok(s.privateWorks.lots.length >= 6, `2: 民间营建地块须显著增长，实得 ${s.privateWorks.lots.length}`);
assert.ok(s.growth.totalLots >= 6, `2: 累计自然民建须 >= 6，实得 ${s.growth.totalLots}`);
const lotsByTurn = new Map();
for (const lot of s.privateWorks.lots) {
  lotsByTurn.set(lot.turn, (lotsByTurn.get(lot.turn) || 0) + 1);
}
const peakLotsInMonth = Math.max(0, ...lotsByTurn.values());
assert.ok(peakLotsInMonth >= 2, `2: 须观测到单月多地块扩张（peak=${peakLotsInMonth}）`);

const finalRoads = model.items().filter(it => it.tool === 'road').length;
assert.ok(s.growth.totalLanes > 0, `2: 须触发自发延巷，实得 ${s.growth.totalLanes}`);
assert.ok(finalRoads > initialRoads, `2: 实际道路数量须随延巷增长（${initialRoads} → ${finalRoads}）`);

assert.ok(s.growth.totalUpgrades > 0, `2: 须触发私宅院落升层，实得 ${s.growth.totalUpgrades}`);
const maxHouseLevel = Math.max(0, ...s.living.houses.map(h => h.level));
assert.ok(maxHouseLevel >= 3, `2: 居住院落须实际完成 1→2→3 升层至楼院，实得最高等级 ${maxHouseLevel}`);

assert.ok(s.growth.totalSuburbs > 0, `2: 须触发关厢成市，实得 ${s.growth.totalSuburbs}`);
assert.ok(s.privateWorks.lots.some(l => l.suburb), '2: s.privateWorks.lots 须记录关厢商铺');

for (const vid of ['willow', 'bridge', 'spring']) {
  const vh = s.growth.villageHealth[vid];
  assert.ok(vh, `2: s.growth.villageHealth 须包含 ${vid}`);
  assert.ok(typeof vh.name === 'string' && vh.name.length > 0, `2: ${vid} 村名缺失`);
  assert.ok(VALID_HEALTH.has(vh.status), `2: ${vid} 活力状态无效: ${vh.status}`);
  assert.ok(Number.isFinite(vh.score) && vh.score >= 0 && vh.score <= 100, `2: ${vid} 活力分越界: ${vh.score}`);
}

const morphFinal = ReignGrowth.evaluateMorphology(s, model, ground);
assert.equal(morphFinal.stage, s.growth.stage, '2: evaluateMorphology 与 s.growth.stage 不一致');
assert.equal(morphFinal.name, s.growth.stageName, '2: evaluateMorphology 与 s.growth.stageName 不一致');

console.log(
  `2/5 通过：60 个月合法演进达成「${s.growth.stageName}」（${s.growth.stage} 阶，${s.growth.score} 分，轨迹 ${[...observedStages].join('→')}）；` +
  `民建 ${s.privateWorks.lots.length} 座（累计 ${s.growth.totalLots}，单月峰值 ${peakLotsInMonth}）、延巷 ${s.growth.totalLanes} 格、` +
  `升层 ${s.growth.totalUpgrades} 次（最高 ${maxHouseLevel} 级）、关厢 ${s.growth.totalSuburbs} 座、三村全部入账。`
);

// ============================================================================
// 3. 动态地价验证（V3 核心商市/道路/城廓 > 远郊荒地；V1 经典公式不变）
// ============================================================================
{
  const { halfX, halfZ } = s.map.bounds;
  const field = ReignGrowth.evaluateGrid(s, model, ground);

  let corePublic = null;
  let coreLv = -1;
  let unimprovedPublic = null;
  let unimprovedLv = Infinity;
  let distantWild = null;
  let distantWildLv = Infinity;

  for (let z = -halfZ; z <= halfZ; z += 1) {
    for (let x = -halfX; x <= halfX; x += 1) {
      const lv = field.landValue(x, z);
      if (lv <= 0) continue;
      if (Math.abs(x) <= 24 && Math.abs(z) <= 20) {
        const c = ReignTenure.cell(s, x, z);
        if (c && c.kind === 'public') {
          if (lv > coreLv) { coreLv = lv; corePublic = c; }
          if (lv < unimprovedLv && field.roadDist(x, z) >= 4) {
            unimprovedLv = lv;
            unimprovedPublic = c;
          }
        }
      }
      if (Math.abs(x) >= halfX - 10 && Math.abs(z) >= halfZ - 10) {
        const c = ReignTenure.cell(s, x, z);
        if (c && c.kind === 'wild' && !c.tool && !c.ground && field.roadDist(x, z) >= 12) {
          if (lv < distantWildLv) { distantWildLv = lv; distantWild = c; }
        }
      }
    }
  }

  assert.ok(corePublic, '3: 须找到核心区官地样本地块');
  assert.ok(distantWild, '3: 须找到远郊未开发荒地样本地块');
  assert.ok(
    corePublic.price > distantWild.price,
    `3: 核心商市/道路地价 (${corePublic.price}, lv=${coreLv}) 须严格高于远郊荒地 (${distantWild.price}, lv=${distantWildLv})`
  );
  assert.equal(
    corePublic.price,
    Math.max(1, BASE_PRICES.public + Math.min(6, Math.floor(coreLv / 3))),
    '3: V3 动态地价须符合 base + floor(landValue / 3) 契约'
  );
  assert.equal(
    distantWild.price,
    Math.max(1, BASE_PRICES.wild + Math.min(6, Math.floor(distantWildLv / 3))),
    '3: V3 荒地动态地价须符合 base + floor(landValue / 3) 契约'
  );
  if (unimprovedPublic && coreLv >= unimprovedLv + 3) {
    assert.ok(
      corePublic.price > unimprovedPublic.price,
      `3: 同为官地时高地价核心区 (${corePublic.price}, lv=${coreLv}) 须高于低地价空地 (${unimprovedPublic.price}, lv=${unimprovedLv})`
    );
  }

  // V1 经典公式回归核验（涵盖城内/城外、主街/非主街及 480 户加价分支）
  const samples = [
    [0, 0],     // local + street
    [10, 10],   // local + non-street
    [35, 0],    // outside + street
    [50, 40]    // outside + non-street
  ];
  for (const [x, z] of samples) {
    const c = ReignTenure.cell(v1Game.s, x, z);
    assert.ok(c, `3: V1 样本地块 (${x},${z}) 须存在`);
    assert.equal(
      c.price,
      classicPrice(v1Game.s, c.kind, x, z),
      `3: V1 地价公式须保持原样 (${x},${z}, kind=${c.kind})`
    );
  }

  // 独立临时局仅用于核验 V1 >= 480 户档位公式分支
  const v1High = Reign.campaign('town', 'scholar', terrain.kind, null, 'normal');
  v1High.s.homes = 485;
  for (const [x, z] of samples) {
    const c = ReignTenure.cell(v1High.s, x, z);
    assert.equal(
      c.price,
      classicPrice(v1High.s, c.kind, x, z),
      `3: V1 480+ 户地价公式须保持原样 (${x},${z}, kind=${c.kind})`
    );
  }
  console.log(
    `3/5 通过：V3 动态地价核心(${corePublic.x},${corePublic.z})=${corePublic.price}两(lv=${coreLv}) > ` +
    `远郊荒地(${distantWild.x},${distantWild.z})=${distantWild.price}两(lv=${distantWildLv})；V1 经典公式核验无回归。`
  );
}

// ============================================================================
// 4. 实时实体绑定验证（bindEntities：住户 + 田户 + 商队坐标与字段）
// ============================================================================
{
  const finalBound = assertEntitiesValid(game, '4-final', false);
  assert.ok(caravanSample && caravanSample.caravans.length >= 1, '4: 演进途中须存在并验证在途商队绑定');
  console.log(
    `4/5 通过：实体绑定有效（终局 ${finalBound.walkers.length} 人，含城镇 ${finalBound.walkers.filter(w => !w.isFarmer).length} / 田户 ${finalBound.walkers.filter(w => w.isFarmer).length}；途中验证商队 ${caravanSample.caravans.length} 队）。`
  );
}

// ============================================================================
// 5. hexi-reign-3 存档导出、校验与确定性重放核对
// ============================================================================
{
  const saved = game.file();
  const parsed = JSON.parse(saved);
  assert.equal(parsed.version, 'hexi-reign-3', '5: 存档版本须为 hexi-reign-3');
  assert.equal(parsed.mapVersion, 3, '5: 存档 mapVersion 须为 3');
  assert.equal(validSave(saved), true, '5: desktop/files.cjs valid() 拒绝了 hexi-reign-3 存档');

  const reloaded = Reign.load(saved, terrain.kind);
  assert.equal(reloaded.s.growth.stage, s.growth.stage, '5: s.growth.stage 重放不一致');
  assert.equal(reloaded.s.growth.stageName, s.growth.stageName, '5: s.growth.stageName 重放不一致');
  assert.equal(reloaded.s.growth.score, s.growth.score, '5: s.growth.score 重放不一致');
  assert.equal(reloaded.s.growth.totalLots, s.growth.totalLots, '5: s.growth.totalLots 重放不一致');
  assert.equal(reloaded.s.growth.totalLanes, s.growth.totalLanes, '5: s.growth.totalLanes 重放不一致');
  assert.equal(reloaded.s.growth.totalUpgrades, s.growth.totalUpgrades, '5: s.growth.totalUpgrades 重放不一致');
  assert.equal(reloaded.s.growth.totalSuburbs, s.growth.totalSuburbs, '5: s.growth.totalSuburbs 重放不一致');
  assert.deepEqual(reloaded.s.growth.villageHealth, s.growth.villageHealth, '5: s.growth.villageHealth 重放不一致');
  assert.equal(reloaded.s.privateWorks.lots.length, s.privateWorks.lots.length, '5: s.privateWorks.lots.length 重放不一致');
  assert.equal(reloaded.s.money, s.money, '5: s.money 重放不一致');
  assert.equal(reloaded.s.homes, s.homes, '5: s.homes 重放不一致');
  assert.equal(reloaded.model.items().length, model.items().length, '5: model.items().length 重放不一致');
  assert.equal(reloaded.file(), saved, '5: 重放后导出存档须与原存档逐字一致');
  console.log(`5/5 通过：hexi-reign-3 存档（${saved.length} 字节）校验与确定性重放完全一致。`);
}
