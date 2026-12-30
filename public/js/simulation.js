// 《河西守令》五大边城治理模拟、丝路驼队物理排队与市井昼夜生态主系统
import * as THREE from 'three';
import {
  GRID_SIZE,
  TILE_SIZE,
  SEASON_TOTAL_DAYS,
  DAY_DURATION_SECONDS,
  DAY_PHASES,
  WEATHER_TYPES,
  TERRAIN_TYPES,
  BUILDING_CATALOG,
  POLICY_DEFS,
  gridToWorld,
  worldToGrid,
  inBounds
} from './contracts.js';
import {
  pickNextGovernanceCase,
  evaluateImperialExam
} from './events-data.js';

const CHINESE_NUMERALS = [
  '零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'
];

const CARAVAN_QUEUE_SPACING = 3.45; // 关门外候检驼队物理间距（世界坐标单位）
const CARAVAN_BASE_SPEED = 3.15;    // 驼队常态行进速度
const CITIZEN_BASE_SPEED = 2.45;    // 市井百姓步速
const WATCHMAN_BASE_SPEED = 2.15;   // 巡夜更夫步速

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function formatChineseDay(dayNum) {
  if (dayNum >= 1 && dayNum < CHINESE_NUMERALS.length) {
    return `第 ${CHINESE_NUMERALS[dayNum]} 日`;
  }
  return `第 ${dayNum} 日`;
}

function lerpAngle(current, target, alpha) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * clamp(alpha, 0, 1);
}

/**
 * 兼容 Map / Array / Object 提取沙盘建筑实体
 */
function getWorldEntities(world) {
  if (!world || !world.entities) return [];
  if (world.entities instanceof Map) return Array.from(world.entities.values());
  if (Array.isArray(world.entities)) return world.entities.filter(Boolean);
  if (typeof world.entities === 'object') return Object.values(world.entities).filter(Boolean);
  return [];
}

/**
 * 提取某建筑占地格子数组
 */
function getEntityCells(entity, world) {
  if (!entity) return [];
  if (Array.isArray(entity.cells) && entity.cells.length > 0) return entity.cells;
  if (Array.isArray(entity.footprint) && entity.footprint.length > 0) return entity.footprint;
  if (typeof world?.getFootprint === 'function') {
    const fp = world.getFootprint(entity.type, entity.gx, entity.gz, entity.rotation || 0);
    if (Array.isArray(fp) && fp.length > 0) return fp;
  }
  const def = BUILDING_CATALOG[entity.type];
  const baseSize = def?.size || [1, 1];
  const rot = entity.rotation || 0;
  const effW = rot === 1 ? baseSize[1] : baseSize[0];
  const effD = rot === 1 ? baseSize[0] : baseSize[1];
  const cells = [];
  for (let dx = 0; dx < effW; dx++) {
    for (let dz = 0; dz < effD; dz++) {
      cells.push({ gx: (entity.gx || 0) + dx, gz: (entity.gz || 0) + dz });
    }
  }
  return cells;
}

/**
 * 计算实体中心格与世界坐标
 */
function getEntityAnchor(entity, world) {
  if (!entity) return { gx: 15, gz: 15, x: 0, z: 0 };
  const cells = getEntityCells(entity, world);
  if (cells.length > 0) {
    let sumGx = 0;
    let sumGz = 0;
    for (const c of cells) {
      sumGx += c.gx;
      sumGz += c.gz;
    }
    const avgGx = sumGx / cells.length;
    const avgGz = sumGz / cells.length;
    const wx = entity.mesh?.position?.x ?? ((avgGx - GRID_SIZE / 2 + 0.5) * TILE_SIZE);
    const wz = entity.mesh?.position?.z ?? ((avgGz - GRID_SIZE / 2 + 0.5) * TILE_SIZE);
    return {
      gx: clamp(Math.round(avgGx), 0, GRID_SIZE - 1),
      gz: clamp(Math.round(avgGz), 0, GRID_SIZE - 1),
      x: wx,
      z: wz
    };
  }
  const pos = gridToWorld(entity.gx || 15, entity.gz || 15);
  return {
    gx: entity.gx || 15,
    gz: entity.gz || 15,
    x: entity.mesh?.position?.x ?? pos.x,
    z: entity.mesh?.position?.z ?? pos.z
  };
}

/**
 * 自动推算微缩角色局部前向偏航修正角，兼容 +Z / +X / -X 建模朝向
 */
function detectActorYawOffset(actor, isCaravan = false) {
  if (!actor) return 0;
  const hint = actor.userData?.forwardAxis;
  if (hint === '+z' || hint === 'z') return 0;
  if (hint === '-z') return Math.PI;
  if (hint === '+x' || hint === 'x') return -Math.PI / 2;
  if (hint === '-x') return Math.PI / 2;

  if (!isCaravan) {
    return 0; // 标准人形角色默认面向 +Z（Math.atan2(dx, dz)）
  }

  try {
    const prevRot = actor.rotation.y;
    actor.rotation.y = 0;
    actor.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(actor);
    actor.rotation.y = prevRot;

    const spanX = box.max.x - box.min.x;
    const spanZ = box.max.z - box.min.z;
    if (spanX > spanZ * 1.3) {
      // 驼队沿局部 X 轴排布：判断头前是 +X 还是 -X
      if (box.max.x > Math.abs(box.min.x) * 1.65) {
        return Math.PI / 2; // 尾驼向 +X 延伸，领队朝 -X
      }
      return -Math.PI / 2; // 领队朝 +X（当朝东 dx=1,dz=0 时 atan2(1,0)=PI/2，加 -PI/2 得 rotation.y=0）
    }
    if (box.max.z > Math.abs(box.min.z) * 1.65) {
      return Math.PI; // 尾驼向 +Z 延伸，领队朝 -Z
    }
  } catch {
    // 忽略包围盒异常，回退默认 +Z
  }
  return 0;
}

/**
 * 释放角色组中的独立网格资源
 */
function clearGroupChildren(group) {
  if (!group) return;
  while (group.children.length > 0) {
    const child = group.children[group.children.length - 1];
    group.remove(child);
  }
}

export function createSimulationSystem({ gameState, world, modelFactory, callbacks = {} }) {
  const actorsGroup = new THREE.Group();
  actorsGroup.name = 'hexi-simulation-actors';

  function ensureActorsGroupMounted() {
    if (world?.worldGroup && actorsGroup.parent !== world.worldGroup) {
      world.worldGroup.add(actorsGroup);
    }
  }
  ensureActorsGroupMounted();

  // 运行时容器
  const caravans = [];
  const citizens = [];
  const watchmen = [];
  const burningMap = new Map(); // entityId -> { elapsed, extinguishAt, damageTick, entity }
  const resolvedCaseIds = new Set();

  let simClock = 0;
  let caravanSeq = 1;
  let citizenSeq = 1;
  let caravanSpawnTimer = 4.2;
  let citizenSyncTimer = 1.0;
  let nightMarketTaxTimer = 5.5;
  let nightFireCheckTimer = 6.0;
  let refugeeTrickleTimer = 8.0;
  let passiveDriftTimer = 3.0;
  let lastCamelBellAt = -20;

  // 政令与事件节流状态
  let reliefCooldown = 0;
  let antiGraftCooldown = 0;
  let bonusWaterSupply = 0;
  let lastCaseTriggeredDay = 0;
  let caseCheckTimer = 2.0;

  // 一次性引导提示标记
  let hintedNoGate = false;
  let hintedNoMarket = false;
  let hintedBlockedWall = false;
  let hintedQueueLong = false;

  // -------------------- 回调与邸报辅助 --------------------
  function playSound(soundId) {
    callbacks?.onSound?.(soundId);
  }

  function floatToast(wx, wy, wz, text, tone = 'gold') {
    callbacks?.onToast?.(wx, wy, wz, text, tone);
  }

  function showBanner(text, tone = 'edict') {
    if (typeof callbacks?.onBanner === 'function') {
      callbacks.onBanner(text, tone);
    } else if (typeof callbacks?.onBannerTip === 'function') {
      callbacks.onBannerTip(text, tone);
    }
  }

  function recordLog(text, tone = 'info') {
    const entry = {
      day: gameState.day,
      phase: gameState.phase,
      text,
      tone
    };
    if (Array.isArray(gameState.logs)) {
      const last = gameState.logs[gameState.logs.length - 1];
      if (!last || last.text !== text || last.day !== entry.day) {
        gameState.logs.push(entry);
        if (gameState.logs.length > 48) {
          gameState.logs.splice(0, gameState.logs.length - 48);
        }
      }
    }
    callbacks?.onLog?.(entry);
  }

  // -------------------- 建筑查询与寻路包装 --------------------
  function getBuildingsOfType(type) {
    if (type === 'gate' && typeof world?.getGates === 'function') {
      const g = world.getGates();
      if (Array.isArray(g)) return g;
    }
    if (typeof world?.getBuildingsByType === 'function') {
      const list = world.getBuildingsByType(type);
      if (Array.isArray(list)) return list;
    }
    return getWorldEntities(world).filter((e) => e.type === type);
  }

  function isCellWalkableFallback(gx, gz) {
    if (!inBounds(gx, gz)) return false;
    const cell = world?.grid?.[gx]?.[gz];
    if (!cell) return true;
    if (cell.wall) return false;
    if (cell.canal && !cell.road && !cell.isBridge) return false;
    return true;
  }

  function buildNormalizedPath(startGx, startGz, goalGx, goalGz, options = {}) {
    const sGx = clamp(Math.round(startGx), 0, GRID_SIZE - 1);
    const sGz = clamp(Math.round(startGz), 0, GRID_SIZE - 1);
    const gGx = clamp(Math.round(goalGx), 0, GRID_SIZE - 1);
    const gGz = clamp(Math.round(goalGz), 0, GRID_SIZE - 1);

    let raw = null;
    if (typeof world?.findPath === 'function') {
      try {
        raw = world.findPath(sGx, sGz, gGx, gGz, options);
      } catch {
        raw = null;
      }
    }

    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((pt) => {
        if (typeof pt.x === 'number' && typeof pt.z === 'number') {
          const g = (typeof pt.gx === 'number' && typeof pt.gz === 'number')
            ? { gx: pt.gx, gz: pt.gz }
            : worldToGrid(pt.x, pt.z);
          return { x: pt.x, z: pt.z, gx: g.gx, gz: g.gz };
        }
        const w = gridToWorld(pt.gx ?? gGx, pt.gz ?? gGz);
        return { x: w.x, z: w.z, gx: pt.gx ?? gGx, gz: pt.gz ?? gGz };
      });
    }

    // 若沙盘尚未就绪或目标被围堵，检查起止直线是否畅通作为安全兜底
    const steps = Math.max(Math.abs(gGx - sGx), Math.abs(gGz - sGz));
    if (steps === 0) {
      const w = gridToWorld(gGx, gGz);
      return [{ x: w.x, z: w.z, gx: gGx, gz: gGz }];
    }
    const fallbackPts = [];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(sGx + (gGx - sGx) * t);
      const cz = Math.round(sGz + (gGz - sGz) * t);
      if (!isCellWalkableFallback(cx, cz)) {
        // 停在受阻墙前最后一格
        return fallbackPts;
      }
      const w = gridToWorld(cx, cz);
      fallbackPts.push({ x: w.x, z: w.z, gx: cx, gz: cz });
    }
    return fallbackPts;
  }

  function findWestEntryCell() {
    const candidates = [15, 14, 16, 13, 17, 12, 18];
    for (const gz of candidates) {
      if (isCellWalkableFallback(0, gz)) return { gx: 0, gz };
    }
    return { gx: 0, gz: 15 };
  }

  function findEastExitCell() {
    const candidates = [15, 14, 16, 13, 17, 12, 18];
    for (const gz of candidates) {
      if (isCellWalkableFallback(GRID_SIZE - 1, gz)) return { gx: GRID_SIZE - 1, gz };
    }
    return { gx: GRID_SIZE - 1, gz: 15 };
  }

  // -------------------- 天象、水脉与粮政计算 --------------------
  function getWeatherWaterPenalty() {
    if (gameState.weather === WEATHER_TYPES.SANDSTORM) return 6;
    if (gameState.weather === WEATHER_TYPES.DRY_WIND) return 4;
    return 0;
  }

  function getEffectiveWaterSupply() {
    return Math.max(4, (gameState.waterSupply || 18) + bonusWaterSupply - getWeatherWaterPenalty());
  }

  function getStaffingEfficiency() {
    const total = Math.max(6, gameState.workersTotal || 12);
    const used = Math.max(0, gameState.workersUsed || 0);
    if (used <= total) return 1.0;
    return clamp(total / used, 0.55, 1.0);
  }

  function computeScheduledWeather(day) {
    if (day === 4 || day === 5) return WEATHER_TYPES.DRY_WIND;
    if (day === 6 || day === 7) return WEATHER_TYPES.SANDSTORM;
    if (day === 11) return WEATHER_TYPES.DRY_WIND;
    if (day > 12) {
      const cycle = day % 7;
      if (cycle === 3) return WEATHER_TYPES.DRY_WIND;
      if (cycle === 5) return WEATHER_TYPES.SANDSTORM;
    }
    return WEATHER_TYPES.CLEAR;
  }

  function getInspectionSeconds() {
    const mode = gameState.policies?.gateInspection || 'balanced';
    if (mode === 'strict') return 6.8;
    if (mode === 'open') return 0.25;
    return 2.6;
  }

  // -------------------- 火患管理与谯楼自动扑救 --------------------
  function isEntityCurrentlyOnFire(entity) {
    if (!entity) return false;
    return Boolean(entity.onFire || burningMap.has(entity.id));
  }

  function hasNearbyWatchProtection(entity) {
    if (!entity) return false;
    if (entity.watchCovered) return true;
    const anchor = getEntityAnchor(entity, world);
    const protectors = [
      ...getBuildingsOfType('watchtower'),
      ...getBuildingsOfType('yamen')
    ];
    for (const p of protectors) {
      const pa = getEntityAnchor(p, world);
      if (Math.hypot(pa.gx - anchor.gx, pa.gz - anchor.gz) <= 8.2) {
        return true;
      }
    }
    return false;
  }

  function igniteEntityFire(entity) {
    if (!entity || entity.id == null || burningMap.has(entity.id)) return false;
    world?.setEntityFire?.(entity.id, true);
    entity.onFire = true;

    const covered = hasNearbyWatchProtection(entity);
    burningMap.set(entity.id, {
      entityId: entity.id,
      entity,
      elapsed: 0,
      damageTick: 0,
      autoExtinguishAt: covered ? (6.5 + Math.random() * 2.5) : 34.0,
      coveredByWatch: covered
    });

    const anchor = getEntityAnchor(entity, world);
    const bName = BUILDING_CATALOG[entity.type]?.name || '坊舍';
    playSound('alert');
    floatToast(anchor.x, 2.8, anchor.z, `${bName}走水失火！`, 'danger');
    showBanner(`【火警】${bName}夜间走水起火！速遣水龙扑救或增设巡夜谯楼！`, 'danger');
    recordLog(
      covered
        ? `【夜市火警】一处${bName}不慎油灯走水！邻近巡夜谯楼已鸣锣出动太平水龙赶赴扑救。`
        : `【夜市火警】未被谯楼覆盖之${bName}夜间走水起火！正损毁银粮，请速令「水龙救火」！`,
      'danger'
    );
    return true;
  }

  function extinguishSingleFire(entityId, source = 'watchtower') {
    const record = burningMap.get(entityId);
    const entities = getWorldEntities(world);
    const entity = record?.entity || entities.find((e) => e.id === entityId);

    world?.setEntityFire?.(entityId, false);
    if (entity) entity.onFire = false;
    burningMap.delete(entityId);

    if (source !== 'silent_expire') {
      gameState.stats.firesExtinguished = (gameState.stats.firesExtinguished || 0) + 1;
    }

    if (entity) {
      const anchor = getEntityAnchor(entity, world);
      const bName = BUILDING_CATALOG[entity.type]?.name || '坊舍';
      if (source === 'watchtower') {
        playSound('relief');
        floatToast(anchor.x, 2.6, anchor.z, '谯楼水龙扑灭！', 'good');
        recordLog(`巡夜谯楼更夫急推太平水龙至${bName}，及时扑灭烈焰，保住坊市安宁。`, 'good');
      } else if (source === 'manual_single') {
        playSound('relief');
        floatToast(anchor.x, 2.6, anchor.z, '水龙救火已熄', 'good');
      }
    }
  }

  function syncExternalFireChanges() {
    // 同步玩家通过检视面板直接扑灭或拆除失火建筑的情况
    const entities = getWorldEntities(world);
    const aliveIds = new Set(entities.map((e) => e.id));

    for (const [id, rec] of Array.from(burningMap.entries())) {
      if (!aliveIds.has(id)) {
        burningMap.delete(id);
        continue;
      }
      const liveEntity = entities.find((e) => e.id === id);
      if (liveEntity && liveEntity.onFire === false) {
        burningMap.delete(id);
      } else if (liveEntity && !rec.coveredByWatch && hasNearbyWatchProtection(liveEntity)) {
        // 玩家在火场旁新建了巡夜谯楼，立即触发谯楼水龙快速救援！
        rec.coveredByWatch = true;
        rec.autoExtinguishAt = Math.min(rec.autoExtinguishAt, rec.elapsed + 5.0);
      }
    }

    for (const e of entities) {
      if (e.onFire && !burningMap.has(e.id)) {
        const covered = hasNearbyWatchProtection(e);
        burningMap.set(e.id, {
          entityId: e.id,
          entity: e,
          elapsed: 0,
          damageTick: 0,
          autoExtinguishAt: covered ? 7.0 : 34.0,
          coveredByWatch: covered
        });
      }
    }
  }

  function updateActiveFires(simDt) {
    syncExternalFireChanges();
    if (burningMap.size === 0) return;

    for (const [entityId, rec] of Array.from(burningMap.entries())) {
      rec.elapsed += simDt;
      rec.damageTick += simDt;

      if (rec.damageTick >= 4.0) {
        rec.damageTick -= 4.0;
        gameState.silver = Math.max(0, Math.round(gameState.silver - 3));
        gameState.grain = Math.max(0, Math.round(gameState.grain - 4));
        gameState.security = clamp(gameState.security - 1.1, 0, 100);
        gameState.morale = clamp(gameState.morale - 0.7, 0, 100);
      }

      if (rec.elapsed >= rec.autoExtinguishAt) {
        if (rec.coveredByWatch) {
          extinguishSingleFire(entityId, 'watchtower');
        } else {
          // 久烧自熄但元气受损
          extinguishSingleFire(entityId, 'silent_expire');
          recordLog('坊邻竭力挑水扑熄残火，然屋宇货殖已颇受焚毁，宜早置巡夜谯楼防患未然。', 'warn');
        }
      }
    }
  }

  // -------------------- 丝路驼队生成、物理排队与商肆交易 --------------------
  function pickPrimaryGate() {
    const gates = getBuildingsOfType('gate');
    if (gates.length === 0) return null;
    // 优先选择最靠近丝路古道 (gz=15) 的西侧主城门
    let best = gates[0];
    let bestDist = Infinity;
    for (const g of gates) {
      const a = getEntityAnchor(g, world);
      const score = Math.abs(a.gz - 15) * 2.2 + a.gx * 0.35;
      if (score < bestDist) {
        bestDist = score;
        best = g;
      }
    }
    return best;
  }

  function computeGateInspectGrid(gate) {
    const anchor = getEntityAnchor(gate, world);
    const rot = gate.rotation || 0;
    // rotation=1 为南北城墙横跨东西大道：城门西侧一格候检；rotation=0 为东西城墙：北/南外侧候检
    if (rot === 1) {
      const gx = clamp(anchor.gx - 1, 1, GRID_SIZE - 2);
      return isCellWalkableFallback(gx, anchor.gz)
        ? { gx, gz: anchor.gz }
        : { gx: anchor.gx, gz: anchor.gz };
    }
    const gz = anchor.gz <= 15 ? clamp(anchor.gz - 1, 1, GRID_SIZE - 2) : clamp(anchor.gz + 1, 1, GRID_SIZE - 2);
    return isCellWalkableFallback(anchor.gx, gz)
      ? { gx: anchor.gx, gz }
      : { gx: anchor.gx, gz: anchor.gz };
  }

  function pickTradeBuilding(preferIndex = 0) {
    const tradeSpots = [
      ...getBuildingsOfType('market'),
      ...getBuildingsOfType('inn')
    ].filter((e) => !isEntityCurrentlyOnFire(e));
    if (tradeSpots.length === 0) return null;
    return tradeSpots[preferIndex % tradeSpots.length];
  }

  function spawnCaravan(customStartGx = null) {
    if (!modelFactory?.createCaravanActor) return null;
    if (caravans.length >= 9) return null;

    ensureActorsGroupMounted();
    const entry = findWestEntryCell();
    const startGx = customStartGx !== null ? customStartGx : entry.gx;
    const startGz = entry.gz;
    const startWorld = gridToWorld(startGx, startGz);

    const seed = caravanSeq * 137 + gameState.day * 31;
    const mesh = modelFactory.createCaravanActor(seed);
    const yawOffset = detectActorYawOffset(mesh, true);

    const spawnX = customStartGx !== null ? startWorld.x : startWorld.x - 1.2;
    const spawnZ = startWorld.z;
    mesh.position.set(spawnX, 0, spawnZ);
    mesh.rotation.y = Math.PI / 2 + yawOffset; // 初始朝东 (+X)
    actorsGroup.add(mesh);

    const gate = pickPrimaryGate();
    const exitCell = findEastExitCell();
    let state = 'transit_no_gate';
    let path = [];
    let targetGateId = null;
    let gateInspectCell = null;

    if (gate) {
      targetGateId = gate.id;
      gateInspectCell = computeGateInspectGrid(gate);
      path = buildNormalizedPath(startGx, startGz, gateInspectCell.gx, gateInspectCell.gz);
      if (path.length > 0) {
        state = 'to_gate';
      } else {
        state = 'blocked_wall';
        path = buildNormalizedPath(startGx, startGz, Math.max(startGx + 3, 8), startGz);
      }
    } else {
      const market = pickTradeBuilding(caravanSeq);
      if (market) {
        const ma = getEntityAnchor(market, world);
        path = buildNormalizedPath(startGx, startGz, ma.gx, ma.gz);
        state = path.length > 0 ? 'to_market_ungated' : 'transit_no_gate';
      }
      if (path.length === 0) {
        path = buildNormalizedPath(startGx, startGz, exitCell.gx, exitCell.gz);
        state = path.length > 0 && path[path.length - 1].gx >= GRID_SIZE - 3
          ? 'transit_no_gate'
          : 'blocked_wall';
      }
    }

    const caravan = {
      id: caravanSeq++,
      seed,
      mesh,
      yawOffset,
      x: spawnX,
      z: spawnZ,
      yaw: Math.PI / 2 + yawOffset,
      state,
      targetGateId,
      gateInspectCell,
      tradeEntityId: null,
      path,
      pathIndex: 0,
      waitTimer: 0,
      repathTimer: 1.6,
      paidTransit: false,
      isQueuedAtGate: false,
      distToGate: 999
    };

    caravans.push(caravan);

    if (simClock - lastCamelBellAt > 13.5) {
      lastCamelBellAt = simClock;
      playSound('camel_bell');
    }

    return caravan;
  }

  function computeRemainingPathDist(actorObj) {
    if (!actorObj.path || actorObj.pathIndex >= actorObj.path.length) return 0;
    let dist = Math.hypot(
      actorObj.path[actorObj.pathIndex].x - actorObj.x,
      actorObj.path[actorObj.pathIndex].z - actorObj.z
    );
    for (let i = actorObj.pathIndex; i < actorObj.path.length - 1; i++) {
      dist += Math.hypot(
        actorObj.path[i + 1].x - actorObj.path[i].x,
        actorObj.path[i + 1].z - actorObj.path[i].z
      );
    }
    return dist;
  }

  function settleCaravanTradeSilver(caravan, isFullMarketTrade) {
    const marketsCount = getBuildingsOfType('market').length;
    const innsCount = getBuildingsOfType('inn').length;
    const yamenCount = getBuildingsOfType('yamen').length;
    const staffing = getStaffingEfficiency();

    let baseSilver = isFullMarketTrade
      ? 15 + Math.min(10, Math.max(0, marketsCount - 1) * 3 + innsCount * 3)
      : 7;

    const taxPolicy = gameState.policies?.taxRate || 'normal';
    let taxMult = 1.0;
    if (taxPolicy === 'low') {
      taxMult = 0.68;
      gameState.prosperity = clamp(gameState.prosperity + (isFullMarketTrade ? 1.15 : 0.45), 0, 100);
      gameState.morale = clamp(gameState.morale + 0.4, 0, 100);
    } else if (taxPolicy === 'high') {
      taxMult = 1.48;
      gameState.prosperity = clamp(gameState.prosperity - 0.65, 0, 100);
      gameState.morale = clamp(gameState.morale - 0.3, 0, 100);
      gameState.integrity = clamp(gameState.integrity - (yamenCount > 0 ? 0.25 : 0.55), 0, 100);
    } else {
      gameState.prosperity = clamp(gameState.prosperity + (isFullMarketTrade ? 0.55 : 0.2), 0, 100);
    }

    const prosperityMult = 0.82 + (clamp(gameState.prosperity, 0, 100) / 100) * 0.52;
    const isNightMarket =
      gameState.phase === DAY_PHASES.NIGHT &&
      gameState.policies?.nightPolicy === 'night_market';
    const nightMult = isNightMarket ? 1.75 : 1.0;

    // 吏治过低时税银遭中饱私囊折损
    const integrityFactor = gameState.integrity < 55
      ? 0.82 + (gameState.integrity / 55) * 0.18
      : 1.0;

    let waterFee = 0;
    if (gameState.policies?.waterPriority === 'trade') {
      waterFee = 5;
    }

    const totalSilver = Math.max(
      4,
      Math.round(baseSilver * taxMult * prosperityMult * nightMult * staffing * integrityFactor + waterFee)
    );

    if (innsCount > 0 && isFullMarketTrade) {
      gameState.morale = clamp(gameState.morale + 0.25, 0, 100);
    }

    gameState.silver = Math.round(gameState.silver + totalSilver);
    gameState.stats.taxCollected = Math.round((gameState.stats.taxCollected || 0) + totalSilver);
    gameState.stats.caravansServed = (gameState.stats.caravansServed || 0) + 1;

    const label = isFullMarketTrade
      ? `+${totalSilver} 两${isNightMarket ? '夜市' : ''}商税`
      : `+${totalSilver} 两关门路课`;
    floatToast(caravan.x, 2.4, caravan.z, label, 'gold');
    playSound('coin');
  }

  function advanceAlongPath(actorObj, stepSpeed, simDt) {
    if (!actorObj.path || actorObj.pathIndex >= actorObj.path.length) {
      return { arrived: true, movedSpeed: 0 };
    }

    let remaining = stepSpeed * simDt;
    let moved = 0;

    while (remaining > 0.0001 && actorObj.pathIndex < actorObj.path.length) {
      const target = actorObj.path[actorObj.pathIndex];
      const dx = target.x - actorObj.x;
      const dz = target.z - actorObj.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= 0.12) {
        actorObj.x = target.x;
        actorObj.z = target.z;
        actorObj.pathIndex += 1;
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz) + (actorObj.yawOffset || 0);
      actorObj.yaw = lerpAngle(actorObj.yaw, desiredYaw, clamp(simDt * 9.0, 0.1, 1));

      if (dist <= remaining) {
        actorObj.x = target.x;
        actorObj.z = target.z;
        moved += dist;
        remaining -= dist;
        actorObj.pathIndex += 1;
      } else {
        actorObj.x += (dx / dist) * remaining;
        actorObj.z += (dz / dist) * remaining;
        moved += remaining;
        remaining = 0;
      }
    }

    actorObj.mesh.position.set(actorObj.x, 0, actorObj.z);
    actorObj.mesh.rotation.y = actorObj.yaw;

    return {
      arrived: actorObj.pathIndex >= actorObj.path.length,
      movedSpeed: simDt > 0 ? moved / simDt : 0
    };
  }

  function updateCaravans(simDt) {
    // 定期自西口 (0, 15) 生成丝路驼队
    const isCurfewNight =
      gameState.phase === DAY_PHASES.NIGHT &&
      gameState.policies?.nightPolicy === 'curfew';

    caravanSpawnTimer -= simDt;
    if (caravanSpawnTimer <= 0) {
      spawnCaravan();
      let nextInterval = 6.6 - (clamp(gameState.prosperity, 0, 100) / 100) * 1.8;
      if (gameState.policies?.taxRate === 'low') nextInterval *= 0.85;
      if (gameState.policies?.taxRate === 'high') nextInterval *= 1.28;
      if (gameState.weather === WEATHER_TYPES.SANDSTORM) nextInterval *= 1.42;
      if (isCurfewNight) {
        nextInterval *= 1.45; // 宵禁夜色商队仍自大漠陆续抵关候晓
      } else if (
        gameState.phase === DAY_PHASES.NIGHT &&
        gameState.policies?.nightPolicy === 'night_market'
      ) {
        nextInterval *= 0.92;
      }
      caravanSpawnTimer = clamp(nextInterval, 4.4, 13.5);
    }

    // 预计算距关门距离，用于严格按先后次序维持驼队蜿蜒长龙间距
    for (const c of caravans) {
      if (c.state === 'inspecting') {
        c.distToGate = 0;
      } else if (c.state === 'to_gate') {
        c.distToGate = computeRemainingPathDist(c) + 0.1;
      } else {
        c.distToGate = 9999;
      }
      c.isQueuedAtGate = c.state === 'inspecting';
    }

    // 按离关门由近及远排序检查前车间距
    const gateApproachers = caravans
      .filter((c) => c.state === 'inspecting' || c.state === 'to_gate')
      .sort((a, b) => a.distToGate - b.distToGate || a.id - b.id);

    const blockedSet = new Set();
    for (let i = 1; i < gateApproachers.length; i++) {
      const follower = gateApproachers[i];
      for (let j = 0; j < i; j++) {
        const leader = gateApproachers[j];
        const d = Math.hypot(leader.x - follower.x, leader.z - follower.z);
        if (d < CARAVAN_QUEUE_SPACING) {
          blockedSet.add(follower.id);
          if (leader.isQueuedAtGate || leader.state === 'inspecting') {
            follower.isQueuedAtGate = true;
          }
          break;
        }
      }
    }

    const weatherSpeedFactor = gameState.weather === WEATHER_TYPES.SANDSTORM ? 0.68 : 1.0;
    const exitCell = findEastExitCell();

    for (let idx = caravans.length - 1; idx >= 0; idx--) {
      const c = caravans[idx];

      // 若中途玩家新建了关门，尚在西段古道的过境驼队自动改道前往新关门受检
      c.repathTimer -= simDt;
      if (c.repathTimer <= 0 && c.state === 'transit_no_gate') {
        c.repathTimer = 2.0;
        const gGrid = worldToGrid(c.x, c.z);
        const newGate = pickPrimaryGate();
        if (newGate && gGrid.gx < 11) {
          const inspectCell = computeGateInspectGrid(newGate);
          const newPath = buildNormalizedPath(gGrid.gx, gGrid.gz, inspectCell.gx, inspectCell.gz);
          if (newPath.length > 0) {
            c.targetGateId = newGate.id;
            c.gateInspectCell = inspectCell;
            c.path = newPath;
            c.pathIndex = 0;
            c.state = 'to_gate';
          }
        }
      }

      if (c.state === 'to_gate') {
        if (blockedSet.has(c.id)) {
          c.mesh.userData?.animate?.(simClock, 0, true);
          continue;
        }
        const { arrived, movedSpeed } = advanceAlongPath(
          c,
          CARAVAN_BASE_SPEED * weatherSpeedFactor,
          simDt
        );
        c.mesh.userData?.animate?.(simClock, movedSpeed, movedSpeed < 0.05);

        if (arrived) {
          c.state = 'inspecting';
          c.waitTimer = getInspectionSeconds();
          c.isQueuedAtGate = true;
        }
        continue;
      }

      if (c.state === 'inspecting') {
        c.isQueuedAtGate = true;
        c.mesh.userData?.animate?.(simClock, 0, true);

        // 宵禁入夜关门落锁，候至晨光初现开城验放；灯火夜市则彻夜通关
        if (isCurfewNight) {
          continue;
        }

        c.waitTimer -= simDt;
        if (c.waitTimer <= 0) {
          c.isQueuedAtGate = false;
          const mode = gameState.policies?.gateInspection || 'balanced';
          if (mode === 'strict') {
            gameState.security = clamp(gameState.security + 0.35, 0, 100);
            gameState.integrity = clamp(gameState.integrity + 0.15, 0, 100);
          } else if (mode === 'open') {
            gameState.prosperity = clamp(gameState.prosperity + 0.4, 0, 100);
            if (Math.random() < 0.25) {
              gameState.security = clamp(gameState.security - 1.3, 0, 100);
              gameState.integrity = clamp(gameState.integrity - 0.6, 0, 100);
              if (Math.random() < 0.38) {
                recordLog('关口驰禁宽放，有私贩于驼囊夹带私盐违铁混入坊市，治安微受侵扰。', 'warn');
              }
            }
          }

          // 过关后寻访城内胡汉商肆或丝路客栈
          const curG = worldToGrid(c.x, c.z);
          const tradeTarget = pickTradeBuilding(c.id);
          if (tradeTarget) {
            const ta = getEntityAnchor(tradeTarget, world);
            const pathToMarket = buildNormalizedPath(curG.gx, curG.gz, ta.gx, ta.gz);
            if (pathToMarket.length > 0) {
              c.state = 'to_market';
              c.tradeEntityId = tradeTarget.id;
              c.path = pathToMarket;
              c.pathIndex = 0;
              continue;
            }
          }

          // 已有雄关但城内尚无商肆/客栈：仅收基础过关路课并东出
          settleCaravanTradeSilver(c, false);
          if (!hintedNoMarket) {
            hintedNoMarket = true;
            recordLog('西域驼队已纳关课穿城东去；若于城内添筑「胡汉商肆」与「丝路客栈」，商旅驻留互市可令税银倍增！', 'edict');
            showBanner('提示：城内营建「胡汉商肆」可吸引过关驼队驻留交易，税银倍增', 'edict');
          }
          c.state = 'to_exit';
          c.path = buildNormalizedPath(curG.gx, curG.gz, exitCell.gx, exitCell.gz);
          c.pathIndex = 0;
        }
        continue;
      }

      if (c.state === 'to_market' || c.state === 'to_market_ungated') {
        const { arrived, movedSpeed } = advanceAlongPath(
          c,
          CARAVAN_BASE_SPEED * weatherSpeedFactor,
          simDt
        );
        c.mesh.userData?.animate?.(simClock, movedSpeed, false);
        if (arrived) {
          c.state = c.state === 'to_market_ungated' ? 'trading_ungated' : 'trading';
          c.waitTimer = 3.2;
        }
        continue;
      }

      if (c.state === 'trading' || c.state === 'trading_ungated') {
        c.mesh.userData?.animate?.(simClock, 0, true);
        c.waitTimer -= simDt;
        if (c.waitTimer <= 0) {
          if (c.state === 'trading') {
            settleCaravanTradeSilver(c, true);
          } else {
            // 有商肆但尚未立关门：收半额市集散税并提示立关
            const halfTax = 7;
            gameState.silver = Math.round(gameState.silver + halfTax);
            gameState.stats.taxCollected = Math.round((gameState.stats.taxCollected || 0) + halfTax);
            gameState.stats.caravansServed = (gameState.stats.caravansServed || 0) + 1;
            floatToast(c.x, 2.4, c.z, `+${halfTax} 两散市茶税`, 'gold');
            playSound('coin');
            if (!hintedNoGate) {
              hintedNoGate = true;
              recordLog('胡商虽入肆歇脚，然尚未立「飞檐关门楼」勘验路引，仅收微薄散税。宜早筑雄关正定商课！', 'edict');
              showBanner('提示：于丝路古道立「飞檐关门楼」可正式查验路引、征收全额丝路商税', 'edict');
            }
          }
          const curG = worldToGrid(c.x, c.z);
          c.state = 'to_exit';
          c.path = buildNormalizedPath(curG.gx, curG.gz, exitCell.gx, exitCell.gz);
          c.pathIndex = 0;
        }
        continue;
      }

      if (c.state === 'transit_no_gate') {
        const { arrived, movedSpeed } = advanceAlongPath(
          c,
          CARAVAN_BASE_SPEED * weatherSpeedFactor,
          simDt
        );
        c.mesh.userData?.animate?.(simClock, movedSpeed, false);

        const curG = worldToGrid(c.x, c.z);
        if (!c.paidTransit && curG.gx >= 15) {
          c.paidTransit = true;
          const transitTip = 4;
          gameState.silver = Math.round(gameState.silver + transitTip);
          gameState.stats.taxCollected = Math.round((gameState.stats.taxCollected || 0) + transitTip);
          gameState.stats.caravansServed = (gameState.stats.caravansServed || 0) + 1;
          floatToast(c.x, 2.3, c.z, `+${transitTip} 两过境茶水钱`, 'gold');
          playSound('coin');

          if (!hintedNoGate) {
            hintedNoGate = true;
            recordLog('粟特驼队沿古道穿沙而过，因尚未建「飞檐关门楼」与「胡汉商肆」，仅留四两茶水路钱。', 'edict');
            showBanner('提示：横跨丝路古道筑「飞檐关门楼」并设「胡汉商肆」，方可留驻驼队大兴商税', 'edict');
          }
        }

        if (arrived) {
          c.state = 'departing_east';
        }
        continue;
      }

      if (c.state === 'blocked_wall') {
        const { arrived, movedSpeed } = advanceAlongPath(
          c,
          CARAVAN_BASE_SPEED * weatherSpeedFactor,
          simDt
        );
        c.mesh.userData?.animate?.(simClock, movedSpeed, arrived);
        if (arrived) {
          c.waitTimer += simDt;
          if (!hintedBlockedWall) {
            hintedBlockedWall = true;
            recordLog('丝路驼队行至夯土墙下无门可入！请守令于古道城垣处辟建「飞檐关门楼」贯通商路。', 'warn');
            showBanner('商道受阻：请于城墙贯通古道处建造「飞檐关门楼」（按 R 转向南北城墙）', 'warn');
          }
          if (c.waitTimer >= 2.8) {
            const curG = worldToGrid(c.x, c.z);
            const westCell = findWestEntryCell();
            c.state = 'to_west_retreat';
            c.path = buildNormalizedPath(curG.gx, curG.gz, westCell.gx, westCell.gz);
            c.pathIndex = 0;
          }
        }
        continue;
      }

      if (c.state === 'to_west_retreat') {
        const { arrived, movedSpeed } = advanceAlongPath(c, CARAVAN_BASE_SPEED, simDt);
        c.mesh.userData?.animate?.(simClock, movedSpeed, false);
        if (arrived) {
          actorsGroup.remove(c.mesh);
          caravans.splice(idx, 1);
        }
        continue;
      }

      if (c.state === 'to_exit') {
        const { arrived, movedSpeed } = advanceAlongPath(
          c,
          CARAVAN_BASE_SPEED * weatherSpeedFactor,
          simDt
        );
        c.mesh.userData?.animate?.(simClock, movedSpeed, false);
        if (arrived) {
          c.state = 'departing_east';
        }
        continue;
      }

      if (c.state === 'departing_east') {
        const step = CARAVAN_BASE_SPEED * weatherSpeedFactor * simDt;
        c.x += step;
        c.yaw = lerpAngle(c.yaw, Math.PI / 2 + c.yawOffset, clamp(simDt * 8, 0.1, 1));
        c.mesh.position.set(c.x, 0, c.z);
        c.mesh.rotation.y = c.yaw;
        c.mesh.userData?.animate?.(simClock, CARAVAN_BASE_SPEED * weatherSpeedFactor, false);

        const maxBound = (GRID_SIZE * TILE_SIZE) / 2 + 1.5;
        if (c.x > maxBound) {
          actorsGroup.remove(c.mesh);
          caravans.splice(idx, 1);
        }
      }
    }

    // 若严查路引导致关外排起 4 支以上蜿蜒长龙，温和提示一次守令权衡利弊
    const qCount = getGateQueueCount();
    if (qCount >= 4 && !hintedQueueLong) {
      hintedQueueLong = true;
      recordLog('关门外候检驼队已排成长龙！严查路引虽固关防，亦需权衡通关速率与商旅怨言。', 'info');
    }
  }

  function getGateQueueCount() {
    let count = 0;
    for (const c of caravans) {
      if (c.state === 'inspecting' || c.isQueuedAtGate) {
        count += 1;
      }
    }
    return count;
  }

  // -------------------- 市井百姓与巡夜更夫行为模拟 --------------------
  function collectActivityHubs(mode = 'day') {
    const entities = getWorldEntities(world);
    if (mode === 'night_market') {
      const nightSpots = entities.filter((e) => e.type === 'market' || e.type === 'inn' || e.type === 'gate');
      if (nightSpots.length > 0) {
        return nightSpots.map((e) => getEntityAnchor(e, world));
      }
    }

    const validTypes = new Set(['house', 'farm', 'well', 'market', 'inn', 'yamen', 'granary', 'gate']);
    const hubs = entities
      .filter((e) => validTypes.has(e.type) && !isEntityCurrentlyOnFire(e))
      .map((e) => ({ ...getEntityAnchor(e, world), type: e.type }));

    if (hubs.length >= 2) return hubs;

    // 白纸开疆初期尚无建筑时，百姓在绿洲古道与筑城石碑周边往来踏勘
    const fallbackHubs = [
      { ...gridToWorld(12, 15), gx: 12, gz: 15, type: 'track' },
      { ...gridToWorld(16, 15), gx: 16, gz: 15, type: 'track' },
      { ...gridToWorld(14, 13), gx: 14, gz: 13, type: 'stele' },
      { ...gridToWorld(18, 17), gx: 18, gz: 17, type: 'oasis' }
    ];
    return [...hubs, ...fallbackHubs];
  }

  function collectWatchPatrolPoints() {
    const entities = getWorldEntities(world);
    const anchors = entities
      .filter((e) =>
        e.type === 'watchtower' ||
        e.type === 'yamen' ||
        e.type === 'gate' ||
        e.type === 'market' ||
        e.type === 'house' ||
        e.type === 'granary'
      )
      .map((e) => getEntityAnchor(e, world));

    if (anchors.length >= 2) return anchors;
    return [
      { ...gridToWorld(11, 15), gx: 11, gz: 15 },
      { ...gridToWorld(16, 15), gx: 16, gz: 15 },
      { ...gridToWorld(14, 13), gx: 14, gz: 13 }
    ];
  }

  function chooseCitizenRole(idx) {
    const hasFarm = getBuildingsOfType('farm').length > 0;
    const hasCommerce = getBuildingsOfType('market').length + getBuildingsOfType('inn').length > 0;
    if (hasFarm && idx % 3 === 1) return 'farmer';
    if (hasCommerce && idx % 3 === 2) return 'merchant';
    return 'villager';
  }

  function syncCitizensAndWatchmen() {
    if (!modelFactory?.createCitizenActor) return;
    ensureActorsGroupMounted();

    // 1. 根据人口维持 8 ~ 22 名市井小人
    const targetCitizens = clamp(Math.round((gameState.population || 18) / 3.1), 8, 22);
    const hubs = collectActivityHubs('day');

    while (citizens.length < targetCitizens) {
      const idx = citizens.length;
      const role = chooseCitizenRole(idx);
      const seed = citizenSeq * 97 + idx * 19;
      const mesh = modelFactory.createCitizenActor(role, seed);
      const hub = hubs[idx % hubs.length];
      const jitterX = ((seed % 7) - 3) * 0.18;
      const jitterZ = (((seed >> 2) % 7) - 3) * 0.18;
      const wx = hub.x + jitterX;
      const wz = hub.z + jitterZ;

      mesh.position.set(wx, 0, wz);
      actorsGroup.add(mesh);

      citizens.push({
        id: citizenSeq++,
        role,
        seed,
        mesh,
        x: wx,
        z: wz,
        yaw: (seed % 8) * (Math.PI / 4),
        yawOffset: 0,
        path: [],
        pathIndex: 0,
        pauseTimer: (idx % 5) * 0.45,
        indoorsHidden: false
      });
    }

    while (citizens.length > targetCitizens) {
      const removed = citizens.pop();
      if (removed?.mesh) actorsGroup.remove(removed.mesh);
    }

    // 2. 根据巡夜谯楼与县衙数量维护提灯更夫编制
    const towers = getBuildingsOfType('watchtower');
    const yamens = getBuildingsOfType('yamen');
    const gates = getBuildingsOfType('gate');
    const desiredWatchmen = clamp(
      towers.length + yamens.length + (towers.length + yamens.length === 0 && gates.length > 0 ? 1 : 0),
      0,
      7
    );
    const stations = [...towers, ...yamens, ...gates];

    while (watchmen.length < desiredWatchmen) {
      const idx = watchmen.length;
      const seed = 700 + idx * 53;
      const mesh = modelFactory.createCitizenActor('watchman', seed);
      const station = stations[idx % Math.max(1, stations.length)];
      const anchor = station ? getEntityAnchor(station, world) : { ...gridToWorld(14, 15), gx: 14, gz: 15 };

      mesh.position.set(anchor.x, 0, anchor.z);
      mesh.visible = gameState.phase === DAY_PHASES.NIGHT;
      actorsGroup.add(mesh);

      watchmen.push({
        id: 9000 + idx,
        seed,
        mesh,
        x: anchor.x,
        z: anchor.z,
        homeGx: anchor.gx,
        homeGz: anchor.gz,
        yaw: 0,
        yawOffset: 0,
        path: [],
        pathIndex: 0,
        pauseTimer: idx * 0.6
      });
    }

    while (watchmen.length > desiredWatchmen) {
      const removed = watchmen.pop();
      if (removed?.mesh) actorsGroup.remove(removed.mesh);
    }
  }

  function assignCitizenNextTrip(citizen, isNight, isNightMarket) {
    if (isNight && !isNightMarket) {
      // 击鼓宵禁：百姓归入最近民坊屋中歇息
      const houses = getBuildingsOfType('house');
      if (houses.length > 0) {
        const h = houses[citizen.id % houses.length];
        const ha = getEntityAnchor(h, world);
        const cur = worldToGrid(citizen.x, citizen.z);
        citizen.path = buildNormalizedPath(cur.gx, cur.gz, ha.gx, ha.gz);
        citizen.pathIndex = 0;
        return;
      }
      citizen.indoorsHidden = true;
      citizen.mesh.visible = false;
      return;
    }

    const hubs = collectActivityHubs(isNightMarket && isNight ? 'night_market' : 'day');
    if (hubs.length === 0) return;

    let chosen = hubs[Math.floor(Math.random() * hubs.length)];
    if (citizen.role === 'farmer' && !isNight) {
      const farmOrWell = hubs.filter((h) => h.type === 'farm' || h.type === 'well' || h.type === 'house');
      if (farmOrWell.length > 0) {
        chosen = farmOrWell[Math.floor(Math.random() * farmOrWell.length)];
      }
    } else if (citizen.role === 'merchant' || (isNight && isNightMarket)) {
      const commerce = hubs.filter((h) => h.type === 'market' || h.type === 'inn' || h.type === 'yamen' || h.type === 'gate');
      if (commerce.length > 0) {
        chosen = commerce[Math.floor(Math.random() * commerce.length)];
      }
    }

    const cur = worldToGrid(citizen.x, citizen.z);
    const targetGx = clamp(chosen.gx + ((Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.4 ? 1 : 0)), 1, GRID_SIZE - 2);
    const targetGz = clamp(chosen.gz + ((Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.4 ? 1 : 0)), 1, GRID_SIZE - 2);

    const goalGx = isCellWalkableFallback(targetGx, targetGz) ? targetGx : chosen.gx;
    const goalGz = isCellWalkableFallback(targetGx, targetGz) ? targetGz : chosen.gz;

    citizen.path = buildNormalizedPath(cur.gx, cur.gz, goalGx, goalGz);
    citizen.pathIndex = 0;
  }

  function updateCitizensAndWatchmen(simDt) {
    citizenSyncTimer -= simDt;
    if (citizenSyncTimer <= 0) {
      citizenSyncTimer = 2.5;
      syncCitizensAndWatchmen();
    }

    const isNight = gameState.phase === DAY_PHASES.NIGHT;
    const isNightMarket = gameState.policies?.nightPolicy === 'night_market';
    const speedWeatherMult = gameState.weather === WEATHER_TYPES.SANDSTORM ? 0.72 : 1.0;

    // 更新普通市井小人
    for (const c of citizens) {
      if (isNight && !isNightMarket) {
        // 宵禁时段：走到家门口后入屋隐藏
        if (c.indoorsHidden) {
          c.mesh.visible = false;
          continue;
        }
        if (!c.path || c.pathIndex >= c.path.length) {
          c.indoorsHidden = true;
          c.mesh.visible = false;
          continue;
        }
        const { arrived, movedSpeed } = advanceAlongPath(
          c,
          CITIZEN_BASE_SPEED * 1.2,
          simDt
        );
        c.mesh.userData?.animate?.(simClock, movedSpeed, true);
        if (arrived) {
          c.indoorsHidden = true;
          c.mesh.visible = false;
        }
        continue;
      }

      // 白昼或灯火夜市：出门活动
      if (c.indoorsHidden || !c.mesh.visible) {
        c.indoorsHidden = false;
        c.mesh.visible = true;
        c.pauseTimer = Math.random() * 0.8;
      }

      if (c.pauseTimer > 0) {
        c.pauseTimer -= simDt;
        c.mesh.userData?.animate?.(simClock, 0, isNight);
        if (c.pauseTimer <= 0) {
          assignCitizenNextTrip(c, isNight, isNightMarket);
        }
        continue;
      }

      const { arrived, movedSpeed } = advanceAlongPath(
        c,
        CITIZEN_BASE_SPEED * speedWeatherMult,
        simDt
      );
      c.mesh.userData?.animate?.(simClock, movedSpeed, isNight);
      if (arrived) {
        c.pauseTimer = isNight && isNightMarket
          ? 1.4 + Math.random() * 2.2
          : 1.0 + Math.random() * 2.0;
      }
    }

    // 更新巡夜更夫（入夜提灯沿街巡逻，白昼退值隐去）
    const patrolPoints = isNight ? collectWatchPatrolPoints() : [];
    for (const w of watchmen) {
      if (!isNight) {
        w.mesh.visible = false;
        w.path = [];
        w.pathIndex = 0;
        continue;
      }

      w.mesh.visible = true;
      if (w.pauseTimer > 0) {
        w.pauseTimer -= simDt;
        w.mesh.userData?.animate?.(simClock, 0, true);
        if (w.pauseTimer <= 0 && patrolPoints.length > 0) {
          const dest = patrolPoints[Math.floor(Math.random() * patrolPoints.length)];
          const cur = worldToGrid(w.x, w.z);
          w.path = buildNormalizedPath(cur.gx, cur.gz, dest.gx, dest.gz);
          w.pathIndex = 0;
        }
        continue;
      }

      const { arrived, movedSpeed } = advanceAlongPath(w, WATCHMAN_BASE_SPEED, simDt);
      w.mesh.userData?.animate?.(simClock, movedSpeed, true);
      if (arrived) {
        w.pauseTimer = 0.9 + Math.random() * 1.4;
      }
    }
  }

  // -------------------- 夜间灯火夜市产出、宵禁治安与火险判定 --------------------
  function updateNightGovernanceEffects(simDt) {
    if (gameState.phase !== DAY_PHASES.NIGHT) return;

    const nightMode = gameState.policies?.nightPolicy || 'curfew';
    if (nightMode === 'curfew') {
      // 击鼓宵禁：更夫巡街，治安稳步回升，零火险
      const towerBonus = Math.min(0.35, getBuildingsOfType('watchtower').length * 0.1);
      gameState.security = clamp(gameState.security + (0.24 + towerBonus) * simDt, 0, 100);
      return;
    }

    // 灯火夜市：商肆与客栈夜间持续产出茶酒夜市税并拉升繁荣
    const activeCommerce = [
      ...getBuildingsOfType('market'),
      ...getBuildingsOfType('inn')
    ].filter((e) => !isEntityCurrentlyOnFire(e));

    if (activeCommerce.length > 0) {
      nightMarketTaxTimer -= simDt;
      if (nightMarketTaxTimer <= 0) {
        nightMarketTaxTimer = 6.8;
        const taxRate = gameState.policies?.taxRate || 'normal';
        const mult = taxRate === 'high' ? 1.35 : taxRate === 'low' ? 0.78 : 1.0;
        const nightSilver = Math.max(
          5,
          Math.round((5 + activeCommerce.length * 4.5) * mult * getStaffingEfficiency())
        );

        gameState.silver = Math.round(gameState.silver + nightSilver);
        gameState.stats.taxCollected = Math.round((gameState.stats.taxCollected || 0) + nightSilver);
        gameState.prosperity = clamp(gameState.prosperity + 0.75, 0, 100);

        const spot = activeCommerce[Math.floor(Math.random() * activeCommerce.length)];
        const anchor = getEntityAnchor(spot, world);
        floatToast(anchor.x, 2.4, anchor.z, `+${nightSilver} 两夜市灯课`, 'gold');
        playSound('coin');
      }
    }

    // 灯火夜市走水火险判定：未被谯楼覆盖 (!watchCovered) 的商肆、客栈、民坊存在起火风险
    nightFireCheckTimer -= simDt;
    if (nightFireCheckTimer <= 0) {
      nightFireCheckTimer = 6.2;
      world?.recomputeCoverage?.();

      if (burningMap.size < 2) {
        const vulnerable = getWorldEntities(world).filter(
          (e) =>
            (e.type === 'market' || e.type === 'inn' || e.type === 'house') &&
            !e.watchCovered &&
            !isEntityCurrentlyOnFire(e)
        );

        if (vulnerable.length > 0) {
          const dryMult = gameState.weather === WEATHER_TYPES.DRY_WIND ? 1.45 : 1.0;
          const chance = clamp((0.14 + vulnerable.length * 0.035) * dryMult, 0.14, 0.42);
          if (Math.random() < chance) {
            // 商肆与客栈灯火最盛，优先受险
            const commerceVuln = vulnerable.filter((e) => e.type === 'market' || e.type === 'inn');
            const pool = commerceVuln.length > 0 ? commerceVuln : vulnerable;
            const victim = pool[Math.floor(Math.random() * pool.length)];
            igniteEntityFire(victim);
          }
        }
      }
    }
  }

  // -------------------- 流民迁入与水粮日结、朝廷岁贡 --------------------
  function settleRefugeesIntoHouses(maxToSettle = 999, silent = false) {
    if ((gameState.refugeesOutside || 0) <= 0) return 0;
    const freeCap = Math.max(0, (gameState.housingCap || 20) - (gameState.population || 0));
    if (freeCap <= 0) return 0;

    const count = Math.min(gameState.refugeesOutside, freeCap, maxToSettle);
    if (count <= 0) return 0;

    gameState.refugeesOutside -= count;
    gameState.population += count;
    gameState.workersTotal = Math.max(8, Math.round(gameState.population * 0.72));
    gameState.stats.refugeesSettled = (gameState.stats.refugeesSettled || 0) + count;
    world?.syncRefugeeCamp?.(gameState.refugeesOutside);
    syncCitizensAndWatchmen();

    if (!silent) {
      const houses = getBuildingsOfType('house');
      const anchor = houses.length > 0
        ? getEntityAnchor(houses[houses.length - 1], world)
        : gridToWorld(15, 15);
      floatToast(anchor.x, 2.3, anchor.z, `+${count} 流民安居入籍`, 'good');
    }
    return count;
  }

  function runDailySettlement() {
    world?.recomputeCoverage?.();

    const day = gameState.day;
    const prevWeather = gameState.weather;
    const nextWeather = computeScheduledWeather(day);
    gameState.weather = nextWeather;

    // 1. 节气天象播报
    if (nextWeather !== prevWeather) {
      if (nextWeather === WEATHER_TYPES.DRY_WIND) {
        playSound('alert');
        showBanner('【天象异动】瀚海焚风燥起，绿洲水脉蒸发承压，谨防田旱与夜火！', 'warn');
        recordLog(`第${CHINESE_NUMERALS[day] || day}日：塞外焚风大作，潜流蒸发折损，屯田需水孔急。`, 'warn');
      } else if (nextWeather === WEATHER_TYPES.SANDSTORM) {
        playSound('alert');
        showBanner('【大沙暴袭关】黑风漫卷黄沙蔽日，商旅缓行、农田承压、粮价蠢动！', 'danger');
        recordLog(`第${CHINESE_NUMERALS[day] || day}日：狂沙漫卷袭城，水渠蒸发加剧、商道受阻，宜留心常平仓粮价。`, 'danger');
      } else if (nextWeather === WEATHER_TYPES.CLEAR) {
        playSound('relief');
        showBanner('【沙霁天清】风沙俱息、碧空晴朗，祁连雪水复润绿洲，丝路畅行！', 'good');
        recordLog(`第${CHINESE_NUMERALS[day] || day}日：黄沙散尽碧空万里，雪山清泉复涨，百业重焕生机。`, 'good');
        gameState.morale = clamp(gameState.morale + 2, 0, 100);
      }
    }

    // 2. 屯田产粮与口粮消耗结算
    const farms = getBuildingsOfType('farm');
    const waterPolicy = gameState.policies?.waterPriority || 'balanced';
    const effWater = getEffectiveWaterSupply();
    const waterDemand = gameState.waterDemand || 0;
    const staffing = getStaffingEfficiency();

    let waterShortageFactor = 1.0;
    if (effWater < waterDemand && waterPolicy !== 'farms') {
      waterShortageFactor = clamp(effWater / Math.max(1, waterDemand), 0.52, 0.95);
    }

    let grainHarvest = 10; // 绿洲零星菜圃基础补给
    for (const f of farms) {
      if (isEntityCurrentlyOnFire(f)) continue;
      const cells = getEntityCells(f, world);
      let isIrrigated = Boolean(f.irrigated);
      let onOasisSoil = false;
      for (const c of cells) {
        const cell = world?.grid?.[c.gx]?.[c.gz];
        if (cell?.irrigated) isIrrigated = true;
        if (cell?.terrain === TERRAIN_TYPES.OASIS_SOIL) onOasisSoil = true;
      }

      let plotYield = isIrrigated ? (BUILDING_CATALOG.farm.grainPerDay || 28) : 12;
      if (onOasisSoil) plotYield += 5;

      if (waterPolicy === 'farms') {
        plotYield *= 1.24;
      } else if (waterPolicy === 'trade') {
        plotYield *= 0.72;
      }

      if (gameState.weather === WEATHER_TYPES.SANDSTORM && waterPolicy !== 'farms') {
        plotYield *= 0.76;
      } else if (gameState.weather === WEATHER_TYPES.DRY_WIND && waterPolicy !== 'farms') {
        plotYield *= 0.86;
      }

      grainHarvest += plotYield * waterShortageFactor * staffing;
    }
    grainHarvest = Math.round(grainHarvest);

    const grainConsumed = Math.max(
      8,
      Math.round(gameState.population * 0.82 + (gameState.refugeesOutside || 0) * 0.2)
    );
    const netGrain = grainHarvest - grainConsumed;
    gameState.grain = clamp(
      Math.round(gameState.grain + netGrain),
      0,
      Math.max(500, gameState.grainCap || 500)
    );

    // 3. 官署城防俸禄维护银、丁税与售水收入
    const entities = getWorldEntities(world);
    let rawUpkeep = 0;
    for (const e of entities) {
      rawUpkeep += BUILDING_CATALOG[e.type]?.upkeepSilver || 0;
    }

    const corvee = gameState.policies?.corveeLevel || 'normal';
    let upkeepMult = 1.0;
    if (corvee === 'light') {
      upkeepMult = 1.22;
      gameState.morale = clamp(gameState.morale + 2.4, 0, 100);
    } else if (corvee === 'heavy') {
      upkeepMult = 0.8;
      gameState.morale = clamp(gameState.morale - 3.4, 0, 100);
      gameState.security = clamp(gameState.security + 1.0, 0, 100);
    }

    const upkeepCost = Math.round(rawUpkeep * upkeepMult);
    const pollSilver = Math.round(gameState.population * 0.42);
    const waterTradeSilver = waterPolicy === 'trade'
      ? Math.round(14 + getBuildingsOfType('market').length * 3)
      : 0;

    if (waterPolicy === 'trade' && effWater < waterDemand) {
      gameState.morale = clamp(gameState.morale - 2.0, 0, 100);
    }

    const netDailySilver = pollSilver + waterTradeSilver - upkeepCost;
    gameState.silver = Math.max(0, Math.round(gameState.silver + netDailySilver));

    // 县衙与城墙日常治理增益
    if (getBuildingsOfType('yamen').length > 0) {
      gameState.integrity = clamp(gameState.integrity + 1.4, 0, 100);
      gameState.security = clamp(gameState.security + 1.0, 0, 100);
    }

    // 4. 朝廷驿传边军例行岁贡（第 5 日、第 10 日及无尽模式每 5 日）
    if (day === 5 || day === 10 || (day > 12 && day % 5 === 0)) {
      const tribGrain = Math.min(gameState.grain, 28);
      const tribSilver = Math.min(gameState.silver, 22);
      gameState.grain -= tribGrain;
      gameState.silver -= tribSilver;
      gameState.stats.tributePaid = (gameState.stats.tributePaid || 0) + tribGrain + tribSilver;
      recordLog(`【岁贡解运】按期向河西军镇输纳例贡粟 ${tribGrain} 石、驿银 ${tribSilver} 两。`, 'edict');
    }

    // 5. 粮市时价波动与民心反馈
    let targetPrice = 10;
    if (gameState.weather === WEATHER_TYPES.DRY_WIND) targetPrice += 3;
    if (gameState.weather === WEATHER_TYPES.SANDSTORM) targetPrice += 6;
    if (gameState.grain < 160) targetPrice += Math.round((160 - gameState.grain) / 22);
    if (netGrain < -10) targetPrice += 2;
    if (gameState.grain > 340 && gameState.weather === WEATHER_TYPES.CLEAR) targetPrice -= 1;

    const priceStep = clamp(targetPrice - gameState.grainPrice, -3, 5);
    gameState.grainPrice = clamp(Math.round(gameState.grainPrice + priceStep), 8, 32);

    if (gameState.grain <= 0) {
      gameState.morale = clamp(gameState.morale - 8, 0, 100);
      gameState.security = clamp(gameState.security - 4, 0, 100);
      playSound('alert');
      recordLog('【断粮危局】常平官仓颗粒无存！坊间饥民惶恐，民心与治安大跌，急需屯田产粮！', 'danger');
    } else if (gameState.grainPrice >= 18) {
      const hurt = gameState.grainPrice >= 24 ? 4.2 : 2.5;
      gameState.morale = clamp(gameState.morale - hurt, 0, 100);
      recordLog(`【粮价腾贵】坊市粟价升至每石 ${gameState.grainPrice} 文，小户买米艰难，可施「平价开仓」抚民。`, 'warn');
    } else if (gameState.grainPrice <= 11 && gameState.grain >= 200) {
      gameState.morale = clamp(gameState.morale + 1.2, 0, 100);
    }

    // 6. 边塞流民潮按节令抵关
    let newRefugees = 0;
    if (day === 3) newRefugees = 6;
    else if (day === 5) newRefugees = 9;
    else if (day === 7) newRefugees = 8;
    else if (day === 9) newRefugees = 6;
    else if (day > 12 && day % 3 === 1) newRefugees = 7;

    if (newRefugees > 0) {
      gameState.refugeesOutside = (gameState.refugeesOutside || 0) + newRefugees;
      world?.syncRefugeeCamp?.(gameState.refugeesOutside);
      recordLog(`关外新抵避灾流民 ${newRefugees} 口，于沙外扎帐乞抚（现候编共 ${gameState.refugeesOutside} 口）。`, 'info');
    }

    // 7. 每日简明账房日报
    const signG = netGrain >= 0 ? `+${netGrain}` : `${netGrain}`;
    const signS = netDailySilver >= 0 ? `+${netDailySilver}` : `${netDailySilver}`;
    recordLog(
      `【卯时日结】屯田收支 ${signG} 石，丁赋维护净计 ${signS} 两，今晨粮价 ${gameState.grainPrice} 文/石。`,
      'info'
    );
  }

  // -------------------- 公堂断案与钦差考成触发 --------------------
  function maybeTriggerGovernanceCase(simDt) {
    if (gameState.activeCase || gameState.seasonEnded) return;
    if (gameState.day < 2) return;
    if (lastCaseTriggeredDay === gameState.day) return;

    // 每日白昼升堂时辰（dayProgress >= 0.27）方呈递新卷宗，留给玩家充足沙盘营造时间
    if (gameState.dayProgress < 0.27 || gameState.dayProgress > 0.78) return;

    caseCheckTimer -= simDt;
    if (caseCheckTimer > 0) return;
    caseCheckTimer = 2.2;

    const metrics = getDerivedMetrics();
    const nextCase = pickNextGovernanceCase(gameState, metrics, resolvedCaseIds);
    if (!nextCase) return;

    lastCaseTriggeredDay = gameState.day;
    gameState.activeCase = nextCase;
    playSound('gavel');
    recordLog(`【升堂听断】${nextCase.petitioner}呈递《${nextCase.title}》，候守令朱批！`, 'edict');

    if (typeof callbacks?.onCaseTriggered === 'function') {
      callbacks.onCaseTriggered(nextCase);
    } else if (typeof callbacks?.onCase === 'function') {
      callbacks.onCase(nextCase);
    }
  }

  function triggerSeasonExam(isEarlyCollapse = false) {
    if (gameState.seasonEnded || gameState.endlessMode) return;
    gameState.seasonEnded = true;

    const report = evaluateImperialExam(gameState, world);
    gameState.examReport = report;

    if (isEarlyCollapse) {
      playSound('alert');
      recordLog('【朝廷急诏问责】关城民心或治安崩解，钦差星夜按临收印考评！', 'danger');
    } else {
      playSound('gong');
      recordLog(`【瓜期考成】十有二日任满，吏部钦差按临宣读考语：「${report.gradeTitle}」！`, 'edict');
    }

    if (typeof callbacks?.onSeasonEnd === 'function') {
      callbacks.onSeasonEnd(report);
    } else if (typeof callbacks?.onExam === 'function') {
      callbacks.onExam(report);
    }
  }

  // -------------------- 对外公开 API --------------------
  function resetForNewGame(mode = gameState.mode) {
    ensureActorsGroupMounted();
    clearGroupChildren(actorsGroup);

    caravans.length = 0;
    citizens.length = 0;
    watchmen.length = 0;
    burningMap.clear();
    resolvedCaseIds.clear();

    simClock = 0;
    caravanSeq = 1;
    citizenSeq = 1;
    caravanSpawnTimer = mode === 'preset' ? 2.6 : 3.8;
    citizenSyncTimer = 0.2;
    nightMarketTaxTimer = 5.0;
    nightFireCheckTimer = 6.0;
    refugeeTrickleTimer = 7.0;
    passiveDriftTimer = 3.0;
    lastCamelBellAt = -20;

    reliefCooldown = 0;
    antiGraftCooldown = 0;
    bonusWaterSupply = 0;
    lastCaseTriggeredDay = 0;
    caseCheckTimer = 2.0;

    hintedNoGate = false;
    hintedNoMarket = false;
    hintedBlockedWall = false;
    hintedQueueLong = false;

    gameState.workersTotal = Math.max(8, Math.round((gameState.population || 18) * 0.72));
    world?.recomputeCoverage?.();
    world?.syncRefugeeCamp?.(gameState.refugeesOutside || 0);

    // 立即生成初始市井百姓，样板关城额外在西路预置一支迎面行来的丝路驼队
    syncCitizensAndWatchmen();
    if (mode === 'preset') {
      spawnCaravan(3);
    }
  }

  function setPolicy(policyKey, value) {
    const def = POLICY_DEFS[policyKey];
    if (!def) return { ok: false, reason: '未知政令类目' };
    const opt = def.options.find((o) => o.value === value);
    if (!opt) return { ok: false, reason: '未知政令选项' };

    if (gameState.policies[policyKey] === value) {
      return { ok: true, changed: false, policyKey, value };
    }

    gameState.policies[policyKey] = value;
    playSound('seal');
    recordLog(`【政令颁行】「${def.label}」改行「${opt.label}」——${opt.hint}。`, 'edict');
    showBanner(`政令已颁：${def.label} · ${opt.label}`, 'edict');

    // 实时物理响应
    if (policyKey === 'gateInspection') {
      const targetWait = getInspectionSeconds();
      for (const c of caravans) {
        if (c.state === 'inspecting') {
          c.waitTimer = Math.min(c.waitTimer, targetWait);
        }
      }
    } else if (policyKey === 'nightPolicy' && gameState.phase === DAY_PHASES.NIGHT) {
      for (const c of citizens) {
        c.pauseTimer = 0.1;
        c.path = [];
        c.pathIndex = 0;
      }
    } else if (policyKey === 'waterPriority') {
      world?.recomputeCoverage?.();
    }

    return { ok: true, changed: true, policyKey, value };
  }

  function executeEmergencyAction(actionId) {
    const normalized = String(actionId || '').trim();

    // 1. 平价开仓放粮
    if (normalized === 'granary_relief' || normalized === 'relief') {
      if (reliefCooldown > 0) {
        showBanner('常平官仓方才开粜不久，坊民正在领粟，请稍候再发。', 'info');
        return { ok: false, reason: 'cooldown' };
      }
      if (gameState.grain < 80) {
        playSound('alert');
        showBanner('常平仓存粮不足八十石，难以开仓平粜！请先广辟绿洲屯田。', 'warn');
        return { ok: false, reason: 'insufficient_grain' };
      }

      const hasGranary = getBuildingsOfType('granary').length > 0;
      gameState.grain = Math.round(gameState.grain - 80);
      gameState.grainPrice = Math.max(9, Math.round(gameState.grainPrice - 7));
      const moraleGain = hasGranary ? 14 : 11;
      gameState.morale = clamp(gameState.morale + moraleGain, 0, 100);
      gameState.security = clamp(gameState.security + 4, 0, 100);
      reliefCooldown = 14;

      const granaries = getBuildingsOfType('granary');
      const spot = granaries.length > 0
        ? getEntityAnchor(granaries[0], world)
        : gridToWorld(15, 15);

      playSound('relief');
      floatToast(spot.x, 2.5, spot.z, `平粜八十石 · 民心 +${moraleGain}`, 'good');
      showBanner(`常平开仓放粮八十石！粮价回落至 ${gameState.grainPrice} 文/石，民心大振！`, 'good');
      recordLog(`【应急钧令】开常平官仓发粟八十石平价赈粜，市价应声下跌，合城欢声雷动。`, 'good');
      return { ok: true, action: 'granary_relief' };
    }

    // 2. 招抚城外流民
    if (normalized === 'admit_refugees' || normalized === 'refugees') {
      if ((gameState.refugeesOutside || 0) <= 0) {
        showBanner('目下关外尚无候抚流民营帐。', 'info');
        return { ok: false, reason: 'no_refugees' };
      }
      const freeHousing = Math.max(0, (gameState.housingCap || 20) - (gameState.population || 0));
      if (freeHousing <= 0) {
        playSound('alert');
        showBanner('城内民坊丁口已满！请先建造「土坯民坊」扩充屋舍再纳流民。', 'warn');
        return { ok: false, reason: 'no_housing' };
      }

      const settled = settleRefugeesIntoHouses(freeHousing, false);
      const porridgeCost = Math.min(Math.max(0, gameState.grain - 15), Math.ceil(settled * 1.5));
      gameState.grain = Math.round(gameState.grain - porridgeCost);
      gameState.morale = clamp(gameState.morale + Math.min(9, 3 + Math.ceil(settled * 0.5)), 0, 100);

      playSound('relief');
      showBanner(`成功开城招抚流民 ${settled} 口入坊编籍，劳力增至 ${gameState.workersTotal} 丁！`, 'good');
      recordLog(`【应急钧令】设粥棚招抚关外流民 ${settled} 口迁入土坯民坊，皆化为编户良民与筑城劳力。`, 'good');
      return { ok: true, action: 'admit_refugees', settled };
    }

    // 3. 急调水龙救火
    if (normalized === 'fight_fire' || normalized === 'fire') {
      syncExternalFireChanges();
      if (burningMap.size === 0) {
        showBanner('目下全城并无走水火情，太平水龙整备无虞。', 'info');
        return { ok: false, reason: 'no_fire' };
      }
      if (gameState.silver < 25) {
        playSound('alert');
        showBanner('库银不足二十五两，无法急募水龙民夫！', 'warn');
        return { ok: false, reason: 'insufficient_silver' };
      }

      const fireCount = burningMap.size;
      gameState.silver = Math.round(gameState.silver - 25);
      for (const id of Array.from(burningMap.keys())) {
        extinguishSingleFire(id, 'manual_single');
      }
      gameState.security = clamp(gameState.security + 4, 0, 100);
      gameState.morale = clamp(gameState.morale + 3, 0, 100);

      showBanner(`急调全城太平水龙扑灭 ${fireCount} 处火患！`, 'good');
      recordLog(`【应急钧令】拨银二十五两急调水龙队齐出，顷刻扑灭城内 ${fireCount} 处烈火！`, 'good');
      return { ok: true, action: 'fight_fire', extinguished: fireCount };
    }

    // 4. 整肃城门吏治
    if (normalized === 'anti_graft' || normalized === 'graft') {
      if (antiGraftCooldown > 0) {
        showBanner('衙署督邮正在关门查账，请稍候再行巡察。', 'info');
        return { ok: false, reason: 'cooldown' };
      }
      if (gameState.silver < 20) {
        playSound('alert');
        showBanner('库银不足二十两，难以支应清查公费与廉吏养廉银。', 'warn');
        return { ok: false, reason: 'insufficient_silver' };
      }

      const hasYamen = getBuildingsOfType('yamen').length > 0;
      const gain = hasYamen ? 13 : 9;
      gameState.silver = Math.round(gameState.silver - 20);
      gameState.integrity = clamp(gameState.integrity + gain, 0, 100);
      gameState.security = clamp(gameState.security + 3, 0, 100);
      antiGraftCooldown = 16;

      const targetBuilding = getBuildingsOfType('yamen')[0] || pickPrimaryGate();
      const spot = targetBuilding ? getEntityAnchor(targetBuilding, world) : gridToWorld(15, 15);

      playSound('gavel');
      floatToast(spot.x, 2.5, spot.z, `整肃官箴 · 吏治 +${gain}`, 'good');
      showBanner(`守令亲查关门税册，吏治清廉回升 +${gain}！`, 'good');
      recordLog('【应急钧令】守令突击抽检关门路引底账与税匣，斥革浮收蠹役，官署风气一清。', 'good');
      return { ok: true, action: 'anti_graft', gain };
    }

    return { ok: false, reason: 'unknown_action' };
  }

  function extinguishFire(entityId) {
    syncExternalFireChanges();
    if (!burningMap.has(entityId)) {
      world?.setEntityFire?.(entityId, false);
      return { ok: false, reason: 'not_burning' };
    }
    if (gameState.silver < 25) {
      playSound('alert');
      showBanner('库银不足二十五两，难以调拨水龙银两！', 'warn');
      return { ok: false, reason: 'insufficient_silver' };
    }
    gameState.silver = Math.round(gameState.silver - 25);
    extinguishSingleFire(entityId, 'manual_single');
    showBanner('已调派太平水龙扑灭该处火情！', 'good');
    return { ok: true };
  }

  function resolveActiveCase(optionIndex = 0) {
    const active = gameState.activeCase;
    if (!active) return null;

    const options = active.options || active.choices || [];
    const chosen = options[optionIndex] || options[0];
    if (!chosen) {
      gameState.activeCase = null;
      return null;
    }

    const fx = chosen.effects || {};

    if (typeof fx.silver === 'number') {
      gameState.silver = Math.max(0, Math.round(gameState.silver + fx.silver));
    }
    if (typeof fx.grain === 'number') {
      gameState.grain = clamp(
        Math.round(gameState.grain + fx.grain),
        0,
        Math.max(500, (gameState.grainCap || 500) + 60)
      );
    }
    if (typeof fx.grainPriceDelta === 'number') {
      gameState.grainPrice = clamp(Math.round(gameState.grainPrice + fx.grainPriceDelta), 8, 32);
    }
    if (typeof fx.bonusWater === 'number') {
      bonusWaterSupply += fx.bonusWater;
    }
    if (typeof fx.tributeBonus === 'number') {
      gameState.stats.tributePaid = (gameState.stats.tributePaid || 0) + fx.tributeBonus;
    }

    if (typeof fx.morale === 'number') {
      gameState.morale = clamp(gameState.morale + fx.morale, 0, 100);
    }
    if (typeof fx.security === 'number') {
      gameState.security = clamp(gameState.security + fx.security, 0, 100);
    }
    if (typeof fx.integrity === 'number') {
      gameState.integrity = clamp(gameState.integrity + fx.integrity, 0, 100);
    }
    if (typeof fx.prosperity === 'number') {
      gameState.prosperity = clamp(gameState.prosperity + fx.prosperity, 0, 100);
    }

    if (typeof fx.addRefugees === 'number' && fx.addRefugees > 0) {
      gameState.refugeesOutside = (gameState.refugeesOutside || 0) + fx.addRefugees;
    }
    if (typeof fx.autoSettleRefugees === 'number' && fx.autoSettleRefugees > 0) {
      // 若民坊尚余空额则直接入籍，若已满亦特批搭盖官棚扩充部分编户
      const settled = settleRefugeesIntoHouses(fx.autoSettleRefugees, true);
      if (settled < Math.min(6, fx.autoSettleRefugees) && (gameState.refugeesOutside || 0) > 0) {
        const extra = Math.min(gameState.refugeesOutside, 4);
        gameState.refugeesOutside -= extra;
        gameState.population += extra;
        gameState.housingCap = Math.max(gameState.housingCap, gameState.population);
        gameState.workersTotal = Math.max(8, Math.round(gameState.population * 0.72));
        gameState.stats.refugeesSettled = (gameState.stats.refugeesSettled || 0) + extra;
      }
    }
    if (fx.clearRefugees) {
      gameState.refugeesOutside = 0;
    }
    world?.syncRefugeeCamp?.(gameState.refugeesOutside || 0);

    if (fx.setPolicy && fx.setPolicy.key && fx.setPolicy.value) {
      gameState.policies[fx.setPolicy.key] = fx.setPolicy.value;
    }

    resolvedCaseIds.add(active.id);
    gameState.stats.casesResolved = (gameState.stats.casesResolved || 0) + 1;
    gameState.activeCase = null;

    playSound('seal');
    if (chosen.outcomeLog) {
      recordLog(chosen.outcomeLog, 'edict');
    }
    showBanner(`朱批已决：${chosen.label}`, 'edict');
    syncCitizensAndWatchmen();

    // 裁决后检查是否提前触及问责红线
    if (!gameState.endlessMode && !gameState.seasonEnded) {
      if (gameState.morale <= 5 || gameState.security <= 5) {
        triggerSeasonExam(true);
      }
    }

    return chosen;
  }

  function getDerivedMetrics() {
    syncExternalFireChanges();
    const entities = getWorldEntities(world);
    const gateQueueCount = getGateQueueCount();
    const activeFiresCount = burningMap.size;

    // 谯楼覆盖率（统计民坊、商肆、客栈、粮仓等核心坊市建筑）
    const coverTargets = entities.filter(
      (e) =>
        e.type === 'market' ||
        e.type === 'inn' ||
        e.type === 'house' ||
        e.type === 'granary' ||
        e.type === 'farm'
    );
    const coveredCount = coverTargets.filter((e) => Boolean(e.watchCovered)).length;
    const watchCoverageRate = coverTargets.length === 0
      ? 100
      : Math.round((coveredCount / coverTargets.length) * 100);

    // 屯田润泽率
    const farms = entities.filter((e) => e.type === 'farm');
    let irrigatedFarms = 0;
    for (const f of farms) {
      let wet = Boolean(f.irrigated);
      if (!wet) {
        for (const c of getEntityCells(f, world)) {
          if (world?.grid?.[c.gx]?.[c.gz]?.irrigated) {
            wet = true;
            break;
          }
        }
      }
      if (wet) irrigatedFarms += 1;
    }
    const irrigationRate = farms.length === 0
      ? 100
      : Math.round((irrigatedFarms / farms.length) * 100);

    const effWater = getEffectiveWaterSupply();
    const waterBalance = effWater - (gameState.waterDemand || 0);

    let farmIrrigationText;
    if (farms.length === 0) {
      farmIrrigationText = waterBalance >= 0 ? '绿洲充沛（未垦田）' : '水脉偏紧（未垦田）';
    } else if (irrigationRate >= 85 && waterBalance >= 0) {
      farmIrrigationText = `绿洲充沛（${irrigationRate}%）`;
    } else if (irrigationRate >= 50) {
      farmIrrigationText = `润泽尚可（${irrigationRate}%）`;
    } else {
      farmIrrigationText = `旱象缺水（${irrigationRate}%）`;
    }

    // 夜市火险等级
    const uncoveredFlammable = entities.filter(
      (e) =>
        (e.type === 'market' || e.type === 'inn' || e.type === 'house') &&
        !e.watchCovered
    ).length;

    let fireRisk = 'none';
    let fireRiskLabel = '宵禁无虞';
    if (activeFiresCount > 0) {
      fireRisk = 'burning';
      fireRiskLabel = `走水告警（${activeFiresCount} 处）`;
    } else if (gameState.policies?.nightPolicy === 'night_market') {
      if (uncoveredFlammable === 0) {
        fireRisk = 'low';
        fireRiskLabel = '谯楼镇守（低）';
      } else if (uncoveredFlammable <= 2 && gameState.weather !== WEATHER_TYPES.DRY_WIND) {
        fireRisk = 'medium';
        fireRiskLabel = `疏防有险（${uncoveredFlammable} 处）`;
      } else {
        fireRisk = 'high';
        fireRiskLabel = `高危易燃（${uncoveredFlammable} 处）`;
      }
    }

    // 昼夜与天象古风文案
    let phaseLabel = '晴昼沙阳';
    if (gameState.phase === DAY_PHASES.DUSK) {
      phaseLabel = '鎏金夕照';
    } else if (gameState.phase === DAY_PHASES.NIGHT) {
      phaseLabel = gameState.policies?.nightPolicy === 'night_market' ? '灯火夜市' : '宵禁冷月';
    }

    let weatherLabel = '碧空晴沙';
    if (gameState.weather === WEATHER_TYPES.DRY_WIND) weatherLabel = '焚风旱象';
    else if (gameState.weather === WEATHER_TYPES.SANDSTORM) weatherLabel = '黄沙漫卷';

    const price = Math.round(gameState.grainPrice || 10);
    let grainPriceStatus = '平准';
    if (price >= 22) grainPriceStatus = '奇贵';
    else if (price >= 16) grainPriceStatus = '腾贵';
    else if (price >= 13) grainPriceStatus = '微昂';

    const housingFree = Math.max(0, (gameState.housingCap || 20) - (gameState.population || 0));
    const urgentAlertsCount =
      (activeFiresCount > 0 ? 1 : 0) +
      (price >= 17 ? 1 : 0) +
      ((gameState.refugeesOutside || 0) > 0 && housingFree > 0 ? 1 : 0) +
      (gateQueueCount >= 4 ? 1 : 0) +
      (gameState.integrity < 55 ? 1 : 0);

    return {
      day: gameState.day,
      dayLabel: formatChineseDay(gameState.day),
      phase: gameState.phase,
      phaseLabel,
      weather: gameState.weather,
      weatherLabel,
      gateQueueCount,
      waitingCaravans: gateQueueCount,
      caravanQueue: gateQueueCount,
      gateQueueText: gateQueueCount >= 3 ? `${gateQueueCount} 支排龙` : `${gateQueueCount} 支`,
      caravansOnMap: caravans.length,
      grainPrice: price,
      grainPriceText: `${price} 文/石（${grainPriceStatus}）`,
      grainPriceStatus,
      fireRisk,
      fireRiskLabel,
      fireRiskText: fireRiskLabel,
      activeFires: activeFiresCount,
      burningCount: activeFiresCount,
      firesCount: activeFiresCount,
      activeFiresCount,
      watchCoverage: watchCoverageRate,
      watchCoveragePct: watchCoverageRate,
      watchCoverageRate,
      watchCoverageText: `${watchCoverageRate}%`,
      irrigationRate,
      irrigationPct: irrigationRate,
      farmIrrigationRate: irrigationRate,
      irrigationText: farmIrrigationText,
      farmIrrigationText,
      effectiveWaterSupply: effWater,
      waterSupply: effWater,
      waterDemand: gameState.waterDemand || 0,
      waterBalance,
      workersTotal: gameState.workersTotal || 14,
      workersUsed: gameState.workersUsed || 0,
      workersFree: Math.max(0, (gameState.workersTotal || 14) - (gameState.workersUsed || 0)),
      housingFree,
      urgentAlertsCount,
      hasPendingBadge: urgentAlertsCount > 0
    };
  }

  function update(dt) {
    ensureActorsGroupMounted();
    if (!gameState.started) return;

    // 弹窗断案期间、终局考成弹窗期间或速度为 0 时自动冻结沙盘时间推进，防止看卷宗时城池失火！
    const speed = Number(gameState.speed) || 0;
    const isFrozen =
      gameState.paused ||
      speed <= 0 ||
      Boolean(gameState.activeCase) ||
      (gameState.seasonEnded && !gameState.endlessMode);

    if (isFrozen) {
      return;
    }

    const clampedDt = clamp(Number(dt) || 0.016, 0, 0.1);
    const simDt = clampedDt * speed;
    simClock += simDt;

    if (reliefCooldown > 0) reliefCooldown = Math.max(0, reliefCooldown - simDt);
    if (antiGraftCooldown > 0) antiGraftCooldown = Math.max(0, antiGraftCooldown - simDt);

    // 1. 昼夜时钟与纪日推进
    const prevPhase = gameState.phase;
    gameState.dayProgress += simDt / DAY_DURATION_SECONDS;

    // 第 12 日岁暮终局钦差考成（非无尽模式下于第 12 日夜终交卷，保留界面第十二日纪日）
    if (
      !gameState.endlessMode &&
      !gameState.seasonEnded &&
      gameState.day >= SEASON_TOTAL_DAYS &&
      gameState.dayProgress >= 0.985
    ) {
      gameState.dayProgress = 0.985;
      triggerSeasonExam(false);
      return;
    }

    if (gameState.dayProgress >= 1.0) {
      gameState.dayProgress -= 1.0;
      gameState.day += 1;
      gameState.phase = DAY_PHASES.DAY;
      runDailySettlement();
    } else if (gameState.dayProgress >= 0.70) {
      gameState.phase = DAY_PHASES.NIGHT;
    } else if (gameState.dayProgress >= 0.48) {
      gameState.phase = DAY_PHASES.DUSK;
    } else {
      gameState.phase = DAY_PHASES.DAY;
    }

    // 入夜更锣声与百姓/更夫夜态切换
    if (prevPhase !== DAY_PHASES.NIGHT && gameState.phase === DAY_PHASES.NIGHT) {
      playSound('gong');
      syncCitizensAndWatchmen();
      const isNightMarket = gameState.policies?.nightPolicy === 'night_market';
      for (const c of citizens) {
        assignCitizenNextTrip(c, true, isNightMarket);
      }
    } else if (prevPhase === DAY_PHASES.NIGHT && gameState.phase === DAY_PHASES.DAY) {
      syncCitizensAndWatchmen();
      for (const c of citizens) {
        c.indoorsHidden = false;
        c.mesh.visible = true;
        c.pauseTimer = Math.random() * 0.6;
      }
    }

    // 2. 驱动丝路驼队、市井百姓与更夫、夜间经济与火情
    updateCaravans(simDt);
    updateCitizensAndWatchmen(simDt);
    updateNightGovernanceEffects(simDt);
    updateActiveFires(simDt);

    // 3. 空余民坊自动渐进安插城外流民（留有窗口亦支持玩家点击「招抚流民」立竿见影整批接纳）
    if ((gameState.refugeesOutside || 0) > 0) {
      const freeCap = (gameState.housingCap || 20) - (gameState.population || 0);
      if (freeCap > 0) {
        refugeeTrickleTimer -= simDt;
        if (refugeeTrickleTimer <= 0) {
          refugeeTrickleTimer = 11.5;
          const autoAdmitted = settleRefugeesIntoHouses(2, false);
          if (autoAdmitted > 0) {
            recordLog(`城内民坊尚有余舍，守门吏核验放行 ${autoAdmitted} 名关外流民入坊安家。`, 'good');
          }
        }
      }
    }

    // 4. 民心/治安常态微调与提前崩盘问责检测
    passiveDriftTimer -= simDt;
    if (passiveDriftTimer <= 0) {
      passiveDriftTimer = 4.0;
      gameState.workersTotal = Math.max(8, Math.round((gameState.population || 18) * 0.72));

      if (!gameState.endlessMode && !gameState.seasonEnded) {
        if (gameState.morale <= 5 || gameState.security <= 5) {
          triggerSeasonExam(true);
          return;
        }
      }
    }

    // 5. 检查是否触发公堂断案或急递奏报
    maybeTriggerGovernanceCase(simDt);
  }

  return {
    actorsGroup,
    resetForNewGame,
    setPolicy,
    executeEmergencyAction,
    extinguishFire,
    extinguishEntityFire: extinguishFire,
    resolveActiveCase,
    getDerivedMetrics,
    evaluateExam: () => evaluateImperialExam(gameState, world),
    update
  };
}
