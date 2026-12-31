'use strict';

// M2 自由城郭规划系统集成测试：覆盖无墙自由筑城、L 型不规则闭环与内外双城、
// 分期升筑、依势拟城 autoWall、清理收料、六坊划区与劝农区护田、hexi-reign-3 存档重放。
const assert = require('node:assert/strict');

if (!globalThis.CountyMap) require('../public/county/county-map.js');
if (!globalThis.CountyCityOverlay) require('../public/county/city-overlay.js');
if (!globalThis.ReignPlan) require('../public/reign/city-plan.js');
const { terrain } = require('../scripts/domain-engine.cjs');
const { valid: validSave } = require('../desktop/files.cjs');

const {
  Reign,
  ReignPlan,
  ReignCity,
  ReignFrontier,
  CountyCityOverlay
} = globalThis;

const ZONES = ['residential', 'commercial', 'industrial', 'civic', 'military', 'agricultural'];

function key(x, z) {
  return x + ',' + z;
}

function insideTier0(x, z) {
  return (x * x) / (30 * 30) + (z * z) / (25 * 25) <= 0.85;
}

function findClearRect(game, minDx, maxDx, minDz, maxDz, opts = {}) {
  const { ground, s } = game;
  const { halfX, halfZ } = s.map.bounds;
  const requireTier0 = opts.requireTier0 !== false;
  const exclude = opts.exclude || [];
  const overlapsExcluded = (x1, z1, x2, z2) =>
    exclude.some(r => !(x2 < r.x1 || x1 > r.x2 || z2 < r.z1 || z1 > r.z2));

  for (let cz = -halfZ; cz <= halfZ; cz++) {
    for (let cx = -halfX; cx <= halfX; cx++) {
      if (requireTier0 && !insideTier0(cx, cz)) continue;
      const x1 = cx + minDx, x2 = cx + maxDx;
      const z1 = cz + minDz, z2 = cz + maxDz;
      if (x1 < -halfX || x2 > halfX || z1 < -halfZ || z2 > halfZ) continue;
      if (overlapsExcluded(x1, z1, x2, z2)) continue;
      let ok = true;
      for (let z = z1; z <= z2 && ok; z++) {
        for (let x = x1; x <= x2 && ok; x++) {
          if (requireTier0 && !insideTier0(x, z)) { ok = false; break; }
          if (ground(x, z) !== null) { ok = false; break; }
          if (ground.tierAt && ground.tierAt(x, z) >= 4) { ok = false; break; }
        }
      }
      if (ok && opts.requireSlopeOk && ground.slopeOk) {
        const w = maxDx - minDx + 1, d = maxDz - minDz + 1;
        const rx = cx + (minDx + maxDx) / 2;
        const rz = cz + (minDz + maxDz) / 2;
        if (!ground.slopeOk(Math.round(rx), Math.round(rz), w, d)) ok = false;
      }
      if (ok) return { cx, cz, x1, z1, x2, z2 };
    }
  }
  return null;
}

function findClearableMark(game, kind, opts = {}) {
  const marks = game.ground.parts || [];
  const cleared = new Set(game.s.plan?.cleared || []);
  const skip = opts.skip || new Set();
  const requireTier0 = opts.requireTier0 !== false;
  const candidates = marks.filter(m => {
    if (!m || m.kind !== kind || !m.id || cleared.has(m.id) || skip.has(m.id)) return false;
    if (game.ground.tierAt && game.ground.tierAt(m.x, m.z) >= 4) return false;
    if (opts.requireSlopeOk && game.ground.slopeOk && !game.ground.slopeOk(m.x, m.z, m.w || 1, m.d || 1)) return false;
    if (requireTier0 && !insideTier0(m.x, m.z)) return false;
    return true;
  });
  return candidates[0] || null;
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
      const entry = ReignPlan.supply[m.kind];
      if (kind === 'rock' && stone >= targetStone) continue;
      if (kind === 'tree' && wood >= targetWood) continue;
      if (kind === 'ruin' && wood >= targetWood && stone >= targetStone) continue;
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
    const ok = game.act('plan', 'clear:' + batch.join(','));
    assert.equal(ok, true, `clear batch failed: clear:${batch.join(',')}`);
  }
}

function advanceProjectToFinish(game, label) {
  const proj = game.s.plan.project;
  assert.ok(proj, `${label}: expected active s.plan.project`);
  const days = Math.max(1, proj.finish - game.s.turn + 1);
  const res = game.advance(days, false);
  assert.equal(res.ran, days, `${label}: expected advance(${days}) to finish project`);
  assert.equal(game.s.plan.project, null, `${label}: project should be cleared on finish`);
}

// ============================================================================
// 1. 无墙开局 + 阶段 0 自由筑墙与设门（无固定矩形墙 / 无 stage-2 锁定）
// ============================================================================
const oasisSel = { mapVersion: 3, biome: 'oasis', size: 'standard', seed: 1357, walled: false };
const game = Reign.campaign('new', 'scholar', terrain.kind, oasisSel, 'normal');
const { s, model, ground } = game;

assert.ok(s.plan, '1: s.plan must be initialized for V3 campaign');
assert.equal(s.plan.enclosure.closed, false, '1: unwalled V3 start must have enclosure.closed === false');
assert.equal(s.frontier, undefined, '1: V3 campaign must not attach V2 fixed-ring frontier lock');
assert.deepEqual(ReignCity.limits(s, 'wall'), [], '1: stage-0 wall must not be locked on V3');
assert.deepEqual(ReignCity.limits(s, 'gate'), [], '1: stage-0 gate must not be locked on V3');
assert.equal(ReignPlan.wallLevels[1], '木栅', '1: wall level 1 must be 木栅');

const site = findClearRect(game, -4, 4, -4, 5);
assert.ok(site, '1: expected a clear 9x10 flat patch inside tier-0 ellipse');
const { cx, cz } = site;
const defenseInitial = s.defense;
const bonusInitial = ReignPlan.defenseBonus(s);
assert.equal(bonusInitial, 0, '1: initial defenseBonus must be 0');

// 预留 3 处可清理地物（残垣/砾石/胡杨）供第 5 步实测
const ruinMark = findClearableMark(game, 'ruin', { requireSlopeOk: true, requireTier0: true });
const rockMark = findClearableMark(game, 'rock', { requireSlopeOk: true, requireTier0: true });
const treeMark = findClearableMark(game, 'tree', { requireSlopeOk: true, requireTier0: true });
assert.ok(ruinMark && rockMark && treeMark, '5-prep: expected clearable ruin, rock, and tree inside tier-0');
const reservedMarks = new Set([ruinMark.id, rockMark.id, treeMark.id]);

// 内城 L 型轮廓（局部 [-2..2, -2..0] 缺东北角 [1..2, -2..-1] + 南侧 5×3 城门于 (0, 2)）
const innerWalls = [
  [-2, -2], [-1, -2], [0, -2],
  [-2, -1], [0, -1],
  [-2, 0], [0, 0], [1, 0], [2, 0]
];
const innerGate = { x: cx, z: cz + 2, rotation: 0 };

// 先单独落一格墙与一座门，验证无墙阶段 0 即可自由建造且初始等级为 1（木栅）
const [firstDx, firstDz] = innerWalls[0];
assert.equal(
  game.act('build', [{ tool: 'wall', x: cx + firstDx, z: cz + firstDz, rotation: 0 }]),
  true,
  '1: freeform wall build at stage 0 must succeed'
);
assert.equal(
  ReignPlan.wallLevel(s, cx + firstDx, cz + firstDz, model, ground),
  1,
  '1: newly built wall must start at wallLevel === 1 (木栅)'
);
assert.equal(
  game.act('build', [{ tool: 'gate', x: innerGate.x, z: innerGate.z, rotation: innerGate.rotation }]),
  true,
  '1: freeform gate build at stage 0 must succeed'
);
assert.equal(
  ReignPlan.wallLevel(s, innerGate.x, innerGate.z, model, ground),
  1,
  '1: newly built gate must start at wallLevel === 1 (木栅)'
);
console.log('1/7 通过：无墙 V3 开局初始化 s.plan，阶段 0 自由建造墙体与门楼成功且初始为木栅（1 级）。');

// ============================================================================
// 2. 不规则 L 型闭环城垣与内外双城识别 + 守备加成联动
// ============================================================================
const remainingInner = innerWalls.slice(1).map(([dx, dz]) => ({
  tool: 'wall', x: cx + dx, z: cz + dz, rotation: 0
}));
assert.equal(game.act('build', remainingInner), true, '2: completing L-shaped inner ring failed');
assert.equal(s.plan.enclosure.closed, true, '2: L-shaped loop must be detected as closed');
assert.ok(s.plan.enclosure.gates >= 1, '2: L-shaped loop must count at least 1 gate');

const innerBonus = ReignPlan.defenseBonus(s);
assert.ok(innerBonus > 0, '2: closed L-shaped enclosure must grant positive defenseBonus');
assert.equal(ReignFrontier.bonus(s), innerBonus, '2: ReignFrontier.bonus(s) must match ReignPlan.defenseBonus(s)');
assert.ok(s.defense > defenseInitial, `2: s.defense should rise (${defenseInitial} -> ${s.defense})`);
assert.ok(
  s.defense >= Math.min(100, defenseInitial + innerBonus),
  `2: s.defense (${s.defense}) should reflect defenseBonus (${innerBonus})`
);
const defenseAfterInner = s.defense;

// 外郭矩形 [-4..4, -4..5]，与内城 L 型间留一格回廊，触发内外双城识别
const outerWalls = [];
for (let dx = -4; dx <= 4; dx++) {
  outerWalls.push({ tool: 'wall', x: cx + dx, z: cz - 4, rotation: 0 });
  outerWalls.push({ tool: 'wall', x: cx + dx, z: cz + 5, rotation: 0 });
}
for (let dz = -3; dz <= 4; dz++) {
  outerWalls.push({ tool: 'wall', x: cx - 4, z: cz + dz, rotation: 0 });
  outerWalls.push({ tool: 'wall', x: cx + 4, z: cz + dz, rotation: 0 });
}
assert.equal(game.act('build', outerWalls), true, '2: building concentric outer ring failed');
assert.equal(s.plan.enclosure.closed, true, '2: dual-ring enclosure must remain closed');
assert.ok(s.plan.enclosure.inner && s.plan.enclosure.outer, '2: both enclosure.inner and enclosure.outer must be detected');
assert.ok(
  s.plan.enclosure.outerArea > s.plan.enclosure.innerArea,
  `2: outerArea (${s.plan.enclosure.outerArea}) must exceed innerArea (${s.plan.enclosure.innerArea})`
);

const dualBonus = ReignPlan.defenseBonus(s);
assert.ok(dualBonus > innerBonus, `2: dual-ring bonus (${dualBonus}) must exceed single-ring bonus (${innerBonus})`);
assert.equal(ReignFrontier.bonus(s), dualBonus, '2: ReignFrontier.bonus(s) must match dual-ring defenseBonus');
assert.ok(s.defense > defenseAfterInner, `2: s.defense should rise further on dual rings (${defenseAfterInner} -> ${s.defense})`);
console.log(`2/7 通过：L 型闭环与内外双城识别正常（内面积 ${s.plan.enclosure.innerArea}，外面积 ${s.plan.enclosure.outerArea}，守备加成 ${dualBonus}）。`);

// ============================================================================
// 5（提前于升筑以真实收料供后续工程）. 清理残垣 / 砾石 / 胡杨并验证原地可建
// ============================================================================
{
  const beforeRuinHouse = model.plan('house', ruinMark.x, ruinMark.z, 0);
  assert.equal(beforeRuinHouse.ok, false, '5: building on uncleared ruin must fail');
  const w0 = s.plan.wood, st0 = s.plan.stone;
  assert.equal(game.act('plan', 'clear:' + ruinMark.id), true, '5: clear ruin failed');
  assert.equal(s.plan.wood, w0 + ReignPlan.supply.ruin.wood, '5: ruin clear should increase wood');
  assert.equal(s.plan.stone, st0 + ReignPlan.supply.ruin.stone, '5: ruin clear should increase stone');
  assert.equal(ground(ruinMark.x, ruinMark.z), null, '5: cleared ruin tile must report ground === null');
  const afterRuinHouse = model.plan('house', ruinMark.x, ruinMark.z, 0);
  assert.equal(afterRuinHouse.ok, true, '5: house plan must be allowed on cleared ruin footprint');
  assert.equal(ReignCity.reason(s, model, afterRuinHouse), '', '5: ReignCity.reason must allow house on cleared ruin');
  assert.equal(game.act('plan', 'clear:' + ruinMark.id), false, '5: re-clearing same ruin must fail');

  const st1 = s.plan.stone;
  assert.equal(model.plan('wall', rockMark.x, rockMark.z, 0).ok, false, '5: building on uncleared rock must fail');
  assert.equal(game.act('plan', 'clear:' + rockMark.id), true, '5: clear rock failed');
  assert.equal(s.plan.stone, st1 + ReignPlan.supply.rock.stone, '5: rock clear should increase stone');
  assert.equal(ground(rockMark.x, rockMark.z), null, '5: cleared rock tile must report ground === null');
  const afterRockWall = model.plan('wall', rockMark.x, rockMark.z, 0);
  assert.equal(afterRockWall.ok, true, '5: wall plan must be allowed on cleared rock');
  assert.equal(ReignCity.reason(s, model, afterRockWall), '', '5: ReignCity.reason must allow wall on cleared rock');

  const w2 = s.plan.wood;
  assert.equal(model.plan('road', treeMark.x, treeMark.z, 0).ok, false, '5: building on uncleared tree must fail');
  assert.equal(game.act('plan', 'clear:' + treeMark.id), true, '5: clear tree failed');
  assert.equal(s.plan.wood, w2 + ReignPlan.supply.tree.wood, '5: tree clear should increase wood');
  assert.equal(ground(treeMark.x, treeMark.z), null, '5: cleared tree tile must report ground === null');
  const afterTreeRoad = model.plan('road', treeMark.x, treeMark.z, 0);
  assert.equal(afterTreeRoad.ok, true, '5: road plan must be allowed on cleared tree');
  assert.equal(ReignCity.reason(s, model, afterTreeRoad), '', '5: ReignCity.reason must allow road on cleared tree');
  console.log('5/7 通过：清理残垣/砾石/胡杨后木石入库、地表清空且原地可建。');
}

// ============================================================================
// 3. 分期升筑：木栅 (1) → 夯土墙 (2) → 包砖城墙 (3)
// ============================================================================
{
  // 先通过合法采料备足木石，确保全过程仅依赖政令且可完整存档重放
  const q2Pre = ReignPlan.quoteUpgrade(s, model, 'all', 2, ground);
  assert.ok(q2Pre && q2Pre.cells.length > 0, '3: quoteUpgrade(all, 2) must return upgrade cells');
  salvageMarks(game, q2Pre.wood, q2Pre.stone, reservedMarks);

  const q2 = ReignPlan.quoteUpgrade(s, model, 'all', 2, ground);
  assert.ok(q2.ok, `3: quoteUpgrade(all, 2) should be affordable: ${q2.missing.join(',')}`);
  const defBefore2 = s.defense;
  const bonusBefore2 = ReignPlan.defenseBonus(s);

  assert.equal(game.act('plan', 'upgrade:all:2'), true, '3: upgrade:all:2 failed');
  advanceProjectToFinish(game, '3-stage2');

  for (const c of q2.cells) {
    assert.equal(
      ReignPlan.wallLevel(s, c.x, c.z, model, ground),
      2,
      `3: cell (${c.x},${c.z}) should be upgraded to wallLevel 2`
    );
  }
  const bonusAfter2 = ReignPlan.defenseBonus(s);
  assert.ok(bonusAfter2 > bonusBefore2, `3: stage-2 defenseBonus (${bonusAfter2}) must exceed stage-1 (${bonusBefore2})`);
  assert.equal(ReignFrontier.bonus(s), bonusAfter2, '3: ReignFrontier.bonus must match stage-2 defenseBonus');
  assert.ok(s.defense > defBefore2, `3: s.defense should rise after stage-2 upgrade (${defBefore2} -> ${s.defense})`);

  const q3Pre = ReignPlan.quoteUpgrade(s, model, 'all', 3, ground);
  assert.ok(q3Pre && q3Pre.cells.length > 0, '3: quoteUpgrade(all, 3) must return upgrade cells');
  salvageMarks(game, q3Pre.wood, q3Pre.stone, reservedMarks);

  const q3 = ReignPlan.quoteUpgrade(s, model, 'all', 3, ground);
  assert.ok(q3.ok, `3: quoteUpgrade(all, 3) should be affordable: ${q3.missing.join(',')}`);
  const defBefore3 = s.defense;
  const bonusBefore3 = ReignPlan.defenseBonus(s);

  assert.equal(game.act('plan', 'upgrade:all:3'), true, '3: upgrade:all:3 failed');
  advanceProjectToFinish(game, '3-stage3');

  for (const c of q3.cells) {
    assert.equal(
      ReignPlan.wallLevel(s, c.x, c.z, model, ground),
      3,
      `3: cell (${c.x},${c.z}) should be upgraded to wallLevel 3`
    );
  }
  const bonusAfter3 = ReignPlan.defenseBonus(s);
  assert.ok(bonusAfter3 > bonusBefore3, `3: stage-3 defenseBonus (${bonusAfter3}) must exceed stage-2 (${bonusBefore3})`);
  assert.equal(ReignFrontier.bonus(s), bonusAfter3, '3: ReignFrontier.bonus must match stage-3 defenseBonus');
  assert.ok(s.defense > defBefore3, `3: s.defense should rise after stage-3 upgrade (${defBefore3} -> ${s.defense})`);
  console.log(`3/7 通过：木栅→夯土墙→包砖城墙分期升筑完成（守备加成 ${bonusBefore2} → ${bonusAfter2} → ${bonusAfter3}）。`);
}

// ============================================================================
// 6. 六大功能坊划区、劝农区护田与 CountyCityOverlay 工具校验
// ============================================================================
{
  const usedRects = [{ x1: cx - 5, z1: cz - 5, x2: cx + 5, z2: cz + 6 }];
  const zoneRects = {};

  for (const zid of ZONES) {
    // 劝农区选 5×3 平缓空地，便于对照禁建 house/shop 与允许 farm
    const rect = zid === 'agricultural'
      ? findClearRect(game, -2, 2, -1, 1, { requireTier0: true, requireSlopeOk: true, exclude: usedRects })
      : findClearRect(game, -1, 1, -1, 1, { requireTier0: true, exclude: usedRects });
    assert.ok(rect, `6: failed to find clear patch for zone ${zid}`);
    usedRects.push(rect);
    zoneRects[zid] = rect;
    assert.equal(
      game.act('plan', `zone:${zid}:${rect.x1}:${rect.z1}:${rect.x2}:${rect.z2}`),
      true,
      `6: painting zone ${zid} failed`
    );
  }

  const counts = ReignPlan.zoneCounts(s);
  let totalExpected = 0;
  for (const zid of ZONES) {
    const r = zoneRects[zid];
    const area = (r.x2 - r.x1 + 1) * (r.z2 - r.z1 + 1);
    totalExpected += area;
    assert.equal(counts[zid], area, `6: zoneCounts.${zid} mismatch`);
    assert.ok(ReignPlan.zoneBonus(s, zid) > 0, `6: zoneBonus(${zid}) must be > 0`);
  }
  assert.equal(counts.total, totalExpected, '6: zoneCounts.total mismatch');

  // 劝农区禁建非农建筑（house / shop），允许 farm；清除划区后恢复可建
  const ag = zoneRects.agricultural;
  const housePlan = model.plan('house', ag.cx, ag.cz, 0);
  const shopPlan = model.plan('shop', ag.cx, ag.cz, 0);
  const farmPlan = model.plan('farm', ag.cx, ag.cz, 0);
  assert.equal(housePlan.ok, true, '6: agricultural patch terrain should fit house');
  assert.equal(shopPlan.ok, true, '6: agricultural patch terrain should fit shop');
  assert.equal(farmPlan.ok, true, '6: agricultural patch terrain should fit farm');
  assert.match(ReignCity.reason(s, model, housePlan), /劝农/, '6: house on agricultural zone must be blocked');
  assert.match(ReignCity.reason(s, model, shopPlan), /劝农/, '6: shop on agricultural zone must be blocked');
  assert.equal(ReignCity.reason(s, model, farmPlan), '', '6: farm on agricultural zone must remain allowed');

  assert.equal(
    game.act('plan', `zone:clear:${ag.x1}:${ag.z1}:${ag.x2}:${ag.z2}`),
    true,
    '6: clearing agricultural zone failed'
  );
  assert.equal(ReignPlan.zoneCounts(s).agricultural, 0, '6: agricultural count should be 0 after clear');
  assert.equal(ReignCity.reason(s, model, model.plan('house', ag.cx, ag.cz, 0)), '', '6: clearing zone must restore house buildability');
  assert.equal(ReignCity.reason(s, model, model.plan('shop', ag.cx, ag.cz, 0)), '', '6: clearing zone must restore shop buildability');

  // 复划劝农区以便第 7 步存档重放覆盖全部 6 种功能坊
  assert.equal(
    game.act('plan', `zone:agricultural:${ag.x1}:${ag.z1}:${ag.x2}:${ag.z2}`),
    true,
    '6: restoring agricultural zone for save/load parity failed'
  );

  // CountyCityOverlay 街区、路网分级与城墙拓扑校验
  const blocks = CountyCityOverlay.detectBlocks(model.items(), ground, s.map.bounds, s.plan.zones);
  const rh = CountyCityOverlay.roadHierarchy(model.items(), ground, s.map.bounds);
  const topo = CountyCityOverlay.wallTopology(model.items(), ground, s.plan.wallLevels, s.map.bounds);
  assert.ok(Array.isArray(blocks), '6: detectBlocks must return array');
  assert.ok(rh instanceof Map && rh.size > 0, '6: roadHierarchy must return non-empty Map');
  assert.ok(topo instanceof Map && topo.size > 0, '6: wallTopology must return non-empty Map');
  assert.ok(topo.has(key(cx - 4, cz - 4)), '6: wallTopology must include outer NW corner');
  assert.equal(topo.get(key(cx - 4, cz - 4)).tower, true, '6: outer NW corner must be marked tower');
  assert.equal(topo.get(key(cx - 4, cz - 4)).stage, 3, '6: outer NW corner must reflect stage 3');
  console.log(`6/7 通过：六坊划区、劝农区禁建与清除复原、CountyCityOverlay 校验完毕（blocks=${blocks.length}, roads=${rh.size}, wallNodes=${topo.size}）。`);
}

// ============================================================================
// 7. hexi-reign-3 存档导出、校验与确定性重放核对
// ============================================================================
{
  const saved = game.file();
  const parsed = JSON.parse(saved);
  assert.equal(parsed.version, 'hexi-reign-3', '7: save version must be hexi-reign-3');
  assert.equal(parsed.mapVersion, 3, '7: save mapVersion must be 3');
  assert.equal(validSave(saved), true, '7: desktop/files.cjs valid() rejected hexi-reign-3 save');

  const reloaded = Reign.load(saved, terrain.kind);
  assert.equal(reloaded.s.defense, s.defense, '7: defense mismatch after reload');
  assert.equal(reloaded.s.plan.wood, s.plan.wood, '7: s.plan.wood mismatch after reload');
  assert.equal(reloaded.s.plan.stone, s.plan.stone, '7: s.plan.stone mismatch after reload');
  assert.deepEqual(reloaded.s.plan.wallLevels, s.plan.wallLevels, '7: s.plan.wallLevels mismatch after reload');
  assert.deepEqual(reloaded.s.plan.zones, s.plan.zones, '7: s.plan.zones mismatch after reload');
  assert.equal(reloaded.s.plan.enclosure.closed, s.plan.enclosure.closed, '7: enclosure.closed mismatch after reload');
  assert.equal(reloaded.s.plan.enclosure.defense, s.plan.enclosure.defense, '7: enclosure.defense mismatch after reload');
  assert.equal(reloaded.model.items().length, model.items().length, '7: model.items().length mismatch after reload');
  assert.equal(reloaded.file(), saved, '7: reloaded file() must match original export');
  console.log('7/7 通过：hexi-reign-3 存档校验与重放完全一致。');
}

// ============================================================================
// 4. 依势拟城 quoteAutoWall & autoWall:1（foothill / compact / walled: false / seed 2468）
// ============================================================================
{
  const autoSel = { mapVersion: 3, biome: 'foothill', size: 'compact', seed: 2468, walled: false };
  const autoGame = Reign.campaign('new', 'scholar', terrain.kind, autoSel, 'normal');
  const defBefore = autoGame.s.defense;

  let qAuto = ReignPlan.quoteAutoWall(autoGame.s, autoGame.model, autoGame.ground, 1);
  assert.ok(qAuto, '4: quoteAutoWall(1) must return a quote');
  assert.ok(qAuto.walls.length > 0, '4: quoteAutoWall(1) must suggest wall cells');
  assert.ok(qAuto.gates.length >= 1, '4: quoteAutoWall(1) must suggest at least 1 gate');

  // 若开局库银不足以直接购齐木材，先通过合法清理林木/石料筹料后再核价
  if (!qAuto.ok && autoGame.s.money < qAuto.cost) {
    salvageMarks(autoGame, qAuto.wood, qAuto.stone);
    qAuto = ReignPlan.quoteAutoWall(autoGame.s, autoGame.model, autoGame.ground, 1);
  }
  assert.ok(qAuto.ok, `4: quoteAutoWall(1) should be executable: ${qAuto.missing.join(',')}`);
  assert.equal(autoGame.act('plan', 'autoWall:1'), true, '4: autoWall:1 action failed');
  advanceProjectToFinish(autoGame, '4-autoWall');

  assert.equal(autoGame.s.plan.enclosure.closed, true, '4: autoWall:1 must produce a closed enclosure');
  assert.ok(autoGame.s.plan.enclosure.gates >= 1, '4: autoWall:1 enclosure must include at least 1 gate');
  assert.ok(ReignPlan.defenseBonus(autoGame.s) > 0, '4: autoWall:1 must grant positive defenseBonus');
  assert.ok(
    autoGame.s.defense > defBefore,
    `4: autoWall:1 must increase s.defense (${defBefore} -> ${autoGame.s.defense})`
  );
  console.log(`4/7 通过：foothill/compact/2468 依势筑城完成（gates=${autoGame.s.plan.enclosure.gates}, defense=${defBefore}→${autoGame.s.defense}）。`);
}
