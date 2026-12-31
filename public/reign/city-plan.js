// 自由城郭规划系统。支持无墙开局、不规则闭环城垣、内外双城识别、分期升筑、六坊划区与依势筑城。
(function (root) {
  'use strict';

  const wallLevels = Object.freeze(['无墙', '木栅', '夯土墙', '包砖城墙']);
  const wallCosts = Object.freeze([
    null,
    Object.freeze({ wage: 2, wood: 1, stone: 0, daysFactor: 0.2 }),
    Object.freeze({ wage: 4, wood: 0.5, stone: 1, daysFactor: 0.35 }),
    Object.freeze({ wage: 7, wood: 0.5, stone: 2, daysFactor: 0.5 })
  ]);
  const WOOD_PRICE = 3;
  const STONE_PRICE = 2;

  const zones = Object.freeze({
    residential: Object.freeze({ id: 'residential', name: '安居坊', short: '居', color: '#7ea06b', fill: '#7ea06b48', stroke: '#4d6f40', desc: '居住区 · 提升民间建宅与入住吸引力' }),
    commercial: Object.freeze({ id: 'commercial', name: '市肆坊', short: '商', color: '#c47b4a', fill: '#c47b4a48', stroke: '#8f4d28', desc: '商业区 · 提升客流、铺租与商税增益' }),
    industrial: Object.freeze({ id: 'industrial', name: '百工坊', short: '工', color: '#6e818a', fill: '#6e818a48', stroke: '#3f5661', desc: '工坊区 · 提升作坊与仓储运转效率' }),
    civic: Object.freeze({ id: 'civic', name: '礼教坊', short: '文', color: '#727da6', fill: '#727da648', stroke: '#47527a', desc: '文教区 · 提升学堂修业与教化治安' }),
    military: Object.freeze({ id: 'military', name: '军屯坊', short: '军', color: '#9e5144', fill: '#9e514448', stroke: '#723026', desc: '军政区 · 提升巡防治安与军堡守备' }),
    agricultural: Object.freeze({ id: 'agricultural', name: '劝农区', short: '农', color: '#b9a653', fill: '#b9a65348', stroke: '#7c6d2c', desc: '农桑区 · 护田免遭侵建，增益收成' })
  });

  const supply = Object.freeze({
    ruin: Object.freeze({ title: '清理残垣', wage: 5, wood: 3, stone: 4 }),
    rock: Object.freeze({ title: '开采砾石', wage: 2, wood: 0, stone: 4 }),
    tree: Object.freeze({ title: '采伐胡杨', wage: 3, wood: 4, stone: 0 })
  });

  const URBAN_EXEMPT = new Set(['road', 'canal', 'bridge', 'well', 'farm', 'tree', 'wall', 'gate', 'erase']);
  const AG_EXEMPT = new Set(['road', 'canal', 'bridge', 'well', 'farm', 'tree', 'wall', 'gate', 'erase']);
  const OBSTACLE_KINDS = new Set(['river', 'cliff', 'hill', 'pond']);
  const SETTLEMENT_KINDS = new Set(['yamen', 'hut', 'stall', 'tent', 'well', 'house', 'shop', 'school', 'clinic', 'market', 'temple', 'inn', 'stores', 'garrison', 'workshop', 'granary', 'post', 'guild', 'bazaar', 'academy', 'court', 'inspect']);
  const DIRS4 = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);
  const DIRS8 = Object.freeze([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]);

  const stateBounds = new WeakMap();
  const lastContext = new WeakMap();
  const syncCache = new WeakMap();

  const key = (x, z) => x + ',' + z;

  function emptyEnclosure() {
    return {
      inner: null,
      outer: null,
      innerArea: 0,
      outerArea: 0,
      closed: false,
      gates: 0,
      towers: 0,
      wallCount: 0,
      avgStage: 0,
      highWalls: 0,
      defense: 0,
      missingGates: false,
      rings: []
    };
  }

  function normBounds(bounds) {
    if (!bounds) return { minX: -68, maxX: 68, minZ: -55, maxZ: 55, x: 68, z: 55 };
    if (Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX) &&
        Number.isFinite(bounds.minZ) && Number.isFinite(bounds.maxZ)) {
      const minX = Math.floor(bounds.minX), maxX = Math.floor(bounds.maxX);
      const minZ = Math.floor(bounds.minZ), maxZ = Math.floor(bounds.maxZ);
      return { minX, maxX, minZ, maxZ, x: Math.max(Math.abs(minX), Math.abs(maxX)), z: Math.max(Math.abs(minZ), Math.abs(maxZ)) };
    }
    const rx = Number.isFinite(bounds.x) ? Math.floor(Math.abs(bounds.x)) : 68;
    const rz = Number.isFinite(bounds.z) ? Math.floor(Math.abs(bounds.z)) : 55;
    return { minX: -rx, maxX: rx, minZ: -rz, maxZ: rz, x: rx, z: rz };
  }

  function groundKindAt(ground, x, z) {
    if (!ground) return null;
    if (typeof ground === 'function') return ground(x, z) || null;
    if (typeof ground.kind === 'function') return ground.kind(x, z) || null;
    if (typeof ground.at === 'function') return ground.at(x, z)?.kind || null;
    return null;
  }

  function groundEntryAt(ground, x, z) {
    if (!ground || typeof ground === 'function') return null;
    if (typeof ground.at === 'function') return ground.at(x, z) || null;
    return null;
  }

  function groundTierAt(ground, x, z) {
    if (ground && typeof ground.tierAt === 'function') return ground.tierAt(x, z) || 0;
    return 0;
  }

  function eachFootprint(item, visit) {
    const w = item.w || 1, d = item.d || 1;
    const x0 = Math.round(item.x - (w - 1) / 2);
    const z0 = Math.round(item.z - (d - 1) / 2);
    for (let z = z0; z < z0 + d; z++) {
      for (let x = x0; x < x0 + w; x++) visit(x, z);
    }
  }

  function itemsOf(model) {
    if (Array.isArray(model)) return model;
    if (model && typeof model.items === 'function') return model.items();
    return [];
  }

  function resolveBounds(s, ground, bounds) {
    if (bounds) return normBounds(bounds);
    if (ground?.bounds) return normBounds(ground.bounds);
    if (s && stateBounds.has(s)) return stateBounds.get(s);
    if (s && lastContext.has(s)) return lastContext.get(s).bounds;
    return normBounds(null);
  }

  function init(s, bounds) {
    if (!s || typeof s !== 'object') return null;
    const b = normBounds(bounds);
    stateBounds.set(s, b);
    s.plan = {
      wallLevels: {},
      zones: {},
      zoneRev: 0,
      blocks: [],
      project: null,
      enclosure: emptyEnclosure(),
      wood: 0,
      stone: 0,
      cleared: []
    };
    syncCache.delete(s);
    return s.plan;
  }

  function wallLevel(s, x, z, model, ground) {
    const k = key(x, z);
    const levels = s?.plan?.wallLevels;
    if (levels && Object.hasOwn(levels, k)) return levels[k];
    const ctx = s ? lastContext.get(s) : null;
    const mdl = model || ctx?.model;
    const grd = ground || ctx?.ground;
    if (mdl && typeof mdl.at === 'function') {
      const item = mdl.at(x, z);
      if (item && (item.tool === 'wall' || item.tool === 'gate')) {
        return Number.isFinite(item.stage) ? item.stage : 2;
      }
    } else if (Array.isArray(mdl)) {
      for (const item of mdl) {
        if (!item || (item.tool !== 'wall' && item.tool !== 'gate')) continue;
        const w = item.w || 1, d = item.d || 1;
        const x0 = Math.round(item.x - (w - 1) / 2);
        const z0 = Math.round(item.z - (d - 1) / 2);
        if (x >= x0 && x < x0 + w && z >= z0 && z < z0 + d) {
          return Number.isFinite(item.stage) ? item.stage : 2;
        }
      }
    }
    const gk = groundKindAt(grd, x, z);
    if (gk === 'wall' || gk === 'gate') {
      const entry = groundEntryAt(grd, x, z);
      return Number.isFinite(entry?.stage) ? entry.stage : 2;
    }
    return 0;
  }

  function zoneAt(s, x, z) {
    const zmap = s?.plan?.zones;
    if (!zmap) return null;
    const k = key(x, z);
    return Object.hasOwn(zmap, k) ? zmap[k] || null : null;
  }

  function zoneCounts(s) {
    const out = { residential: 0, commercial: 0, industrial: 0, civic: 0, military: 0, agricultural: 0, total: 0 };
    const zmap = s?.plan?.zones;
    if (!zmap) return out;
    for (const k of Object.keys(zmap)) {
      const zid = zmap[k];
      if (zid && Object.hasOwn(zones, zid)) {
        out[zid]++;
        out.total++;
      }
    }
    return out;
  }

  function zoneBonus(s, zoneId) {
    if (!s?.plan?.zones || !Object.hasOwn(zones, zoneId)) return 0;
    let n = 0;
    const zmap = s.plan.zones;
    for (const k of Object.keys(zmap)) {
      if (zmap[k] === zoneId) n++;
    }
    if (n <= 0) return 0;
    return Math.min(0.35, Math.round(Math.sqrt(n) * 0.02 * 1000) / 1000);
  }

  function salvage(marks, ids) {
    if (!Array.isArray(marks) || !Array.isArray(ids) || !ids.length || ids.length > marks.length) return null;
    const selected = new Set(ids);
    if (selected.size !== ids.length) return null;
    const found = marks.filter(m => m && selected.has(m.id) && Object.hasOwn(supply, m.kind));
    if (found.length !== ids.length) return null;
    const title = found.length === 1 ? supply[found[0].kind].title : '清理 ' + found.length + ' 处';
    const q = { title, wage: 0, wood: 0, stone: 0, area: 0 };
    for (const m of found) {
      const entry = supply[m.kind];
      q.wage += entry.wage;
      q.wood += entry.wood;
      q.stone += entry.stone;
      q.area += (m.w || 1) * (m.d || 1);
    }
    return q;
  }

  // 从四条外边出发执行四向洪泛，标记所有连通界外的格子。
  function floodOutside(barrier, W, H, out, queue, blockTest) {
    out.fill(0);
    let head = 0, tail = 0;
    const tryPush = (i) => {
      if (!out[i] && !blockTest(barrier[i], i)) {
        out[i] = 1;
        queue[tail++] = i;
      }
    };
    for (let x = 0; x < W; x++) {
      tryPush(x);
      if (H > 1) tryPush((H - 1) * W + x);
    }
    for (let z = 1; z < H - 1; z++) {
      tryPush(z * W);
      if (W > 1) tryPush(z * W + (W - 1));
    }
    while (head < tail) {
      const cur = queue[head++];
      const x = cur % W, z = (cur - x) / W;
      if (z > 0) tryPush(cur - W);
      if (z < H - 1) tryPush(cur + W);
      if (x > 0) tryPush(cur - 1);
      if (x < W - 1) tryPush(cur + 1);
    }
    return tail;
  }

  function hasNeighborVal(arr, lx, lz, W, H, radius8, pred) {
    const dirs = radius8 ? DIRS8 : DIRS4;
    for (let i = 0; i < dirs.length; i++) {
      const nx = lx + dirs[i][0], nz = lz + dirs[i][1];
      if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
      if (pred(arr[nz * W + nx], nz * W + nx)) return true;
    }
    return false;
  }

  function countTowersOnGrid(barrier, activeFlag, W, H) {
    const junctions = [];
    const corners = [];
    for (let lz = 0; lz < H; lz++) {
      for (let lx = 0; lx < W; lx++) {
        const i = lz * W + lx;
        if (barrier[i] !== 1) continue;
        if (activeFlag && !activeFlag[i]) continue;
        let mask = 0, deg = 0;
        if (lz > 0 && barrier[i - W] > 0) { mask |= 1; deg++; }
        if (lx < W - 1 && barrier[i + 1] > 0) { mask |= 2; deg++; }
        if (lz < H - 1 && barrier[i + W] > 0) { mask |= 4; deg++; }
        if (lx > 0 && barrier[i - 1] > 0) { mask |= 8; deg++; }
        if (deg >= 3) junctions.push(i);
        else if (deg === 2 && mask !== 5 && mask !== 10) corners.push(i);
      }
    }
    // 优先取交汇节点，再取转角；切比雪夫距 <=1 的相邻节点去重，避免斜阶城墙虚增角楼。
    const used = new Uint8Array(W * H);
    let count = 0;
    const place = (i) => {
      const lx = i % W, lz = (i - lx) / W;
      for (let dz = -1; dz <= 1; dz++) {
        const nz = lz + dz;
        if (nz < 0 || nz >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = lx + dx;
          if (nx < 0 || nx >= W) continue;
          if (used[nz * W + nx]) return;
        }
      }
      used[i] = 1;
      count++;
    };
    for (let k = 0; k < junctions.length; k++) place(junctions[k]);
    for (let k = 0; k < corners.length; k++) place(corners[k]);
    return count;
  }

  function countGatesForRegion(items, ground, barrier, regionMask, wallFlag, W, H, b, ringOnly) {
    const counted = new Set();
    let count = 0;
    const inB = (x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
    const idxOf = (x, z) => (z - b.minZ) * W + (x - b.minX);
    const touches = (x, z) => {
      if (!inB(x, z)) return false;
      const i = idxOf(x, z);
      if (wallFlag[i]) return true;
      if (!ringOnly && regionMask[i]) return true;
      if (hasNeighborVal(wallFlag, x - b.minX, z - b.minZ, W, H, false, v => v > 0)) return true;
      return !ringOnly && hasNeighborVal(regionMask, x - b.minX, z - b.minZ, W, H, false, v => v > 0);
    };

    const gateCellMarks = new Uint8Array(W * H);
    const registerGateObj = (obj, src) => {
      let hit = false;
      eachFootprint(obj, (x, z) => {
        if (inB(x, z)) {
          gateCellMarks[idxOf(x, z)] = 1;
          if (!hit && touches(x, z)) hit = true;
        }
      });
      if (hit) {
        const gk = src + ':' + obj.x + ',' + obj.z + ',' + (obj.w || 1) + ',' + (obj.d || 1);
        if (!counted.has(gk)) {
          counted.add(gk);
          count++;
        }
      }
    };

    if (Array.isArray(items)) {
      for (const item of items) {
        if (item && item.tool === 'gate') registerGateObj(item, 'item');
      }
    }
    const markLists = [];
    if (ground && Array.isArray(ground.parts) && ground.parts.length) markLists.push(ground.parts);
    if (ground && Array.isArray(ground.marks) && ground.marks.length) markLists.push(ground.marks);
    for (const list of markLists) {
      for (const m of list) {
        if (m && m.kind === 'gate') registerGateObj(m, 'mark');
      }
    }

    // 兜底：若 ground 为纯函数返回的门洞格，按连通门簇计数。
    const seen = new Uint8Array(W * H);
    const stack = [];
    for (let i = 0; i < W * H; i++) {
      if (barrier[i] !== 2 || gateCellMarks[i] || seen[i]) continue;
      seen[i] = 1;
      stack.push(i);
      let hit = false;
      while (stack.length) {
        const cur = stack.pop();
        const lx = cur % W, lz = (cur - lx) / W;
        if (wallFlag[cur] || hasNeighborVal(wallFlag, lx, lz, W, H, false, v => v > 0) ||
            (!ringOnly && (regionMask[cur] || hasNeighborVal(regionMask, lx, lz, W, H, false, v => v > 0)))) hit = true;
        for (let d = 0; d < 4; d++) {
          const nx = lx + DIRS4[d][0], nz = lz + DIRS4[d][1];
          if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
          const ni = nz * W + nx;
          if (barrier[ni] === 2 && !gateCellMarks[ni] && !seen[ni]) {
            seen[ni] = 1;
            stack.push(ni);
          }
        }
      }
      if (hit) count++;
    }
    return count;
  }

  function buildRingDescriptor(kind, items, ground, barrier, stageGrid, regionMask, wallFlag, W, H, b, levelOverride) {
    const walls = [];
    let area = 0, stageSum = 0, highWalls = 0;
    let minX = b.maxX, maxX = b.minX, minZ = b.maxZ, maxZ = b.minZ;
    for (let lz = 0; lz < H; lz++) {
      for (let lx = 0; lx < W; lx++) {
        const i = lz * W + lx;
        const x = b.minX + lx, z = b.minZ + lz;
        if (regionMask[i]) {
          area++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
        if (wallFlag[i]) {
          walls.push({ x, z });
          const st = levelOverride ? levelOverride(x, z, stageGrid[i]) : stageGrid[i];
          stageSum += st;
          if (groundTierAt(ground, x, z) >= 3) highWalls++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
    }
    const wallCount = walls.length;
    const avgStage = wallCount ? Math.round((stageSum / wallCount) * 100) / 100 : 0;
    const towers = countTowersOnGrid(barrier, wallFlag, W, H);
    const gates = countGatesForRegion(items, ground, barrier, regionMask, wallFlag, W, H, b, true);
    const ringBounds = wallCount || area ? { minX, maxX, minZ, maxZ } : { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ };
    const rW = ringBounds.maxX - ringBounds.minX + 1;
    const rH = ringBounds.maxZ - ringBounds.minZ + 1;
    const croppedMask = new Uint8Array(rW * rH);
    for (let z = ringBounds.minZ; z <= ringBounds.maxZ; z++) {
      const srcRow = (z - b.minZ) * W;
      const dstRow = (z - ringBounds.minZ) * rW;
      for (let x = ringBounds.minX; x <= ringBounds.maxX; x++) {
        croppedMask[dstRow + (x - ringBounds.minX)] = regionMask[srcRow + (x - b.minX)];
      }
    }
    const ring = {
      kind,
      area,
      wallCount,
      gates,
      towers,
      avgStage,
      highWalls,
      walls,
      bounds: ringBounds
    };
    Object.defineProperty(ring, 'mask', { value: croppedMask, enumerable: false, configurable: true });
    return ring;
  }

  function computeDefense(closed, outer, inner, wallCount, avgStage, towers, highWalls) {
    if (!closed) return 0;
    const stageScore = Math.round(avgStage * 6.5);
    const refArea = outer ? outer.area : (inner ? inner.area : 0);
    const areaScore = Math.min(7, Math.round(Math.sqrt(refArea) * 0.25));
    const concentricBonus = inner && outer ? Math.round(4 + inner.avgStage * 2.5) : 0;
    const towerBonus = Math.min(6, Math.floor(towers * 0.75));
    const highRatio = wallCount ? highWalls / wallCount : 0;
    const highBonus = highWalls > 0 ? Math.min(5, Math.max(1, Math.round(highRatio * 5))) : 0;
    return Math.max(1, Math.min(48, stageScore + areaScore + concentricBonus + towerBonus + highBonus));
  }

  // 闭环城防分析：通过外沿洪泛识别外郭与剥离后的内城，统计门楼、角楼、高地与守备加成。
  function analyzeEnclosure(items, ground, bounds, s, levelOverrideMap) {
    const b = resolveBounds(s, ground, bounds);
    const W = b.maxX - b.minX + 1;
    const H = b.maxZ - b.minZ + 1;
    if (W <= 0 || H <= 0) return emptyEnclosure();
    const N = W * H;
    const barrier = new Uint8Array(N); // 0=open, 1=wall, 2=gate
    const stageGrid = new Uint8Array(N);
    const inB = (x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
    const idxOf = (x, z) => (z - b.minZ) * W + (x - b.minX);
    const levels = s?.plan?.wallLevels || null;

    const getStage = (x, z, fallback) => {
      const k = key(x, z);
      if (levelOverrideMap && Object.hasOwn(levelOverrideMap, k)) return levelOverrideMap[k];
      if (levels && Object.hasOwn(levels, k)) return levels[k];
      return fallback;
    };

    if (ground) {
      for (let z = b.minZ; z <= b.maxZ; z++) {
        for (let x = b.minX; x <= b.maxX; x++) {
          const gk = groundKindAt(ground, x, z);
          if (gk === 'wall' || gk === 'gate') {
            const i = idxOf(x, z);
            barrier[i] = gk === 'gate' ? 2 : 1;
            const entry = groundEntryAt(ground, x, z);
            stageGrid[i] = getStage(x, z, Number.isFinite(entry?.stage) ? entry.stage : 2);
          }
        }
      }
    }

    if (Array.isArray(items)) {
      for (const item of items) {
        if (!item || (item.tool !== 'wall' && item.tool !== 'gate')) continue;
        eachFootprint(item, (x, z) => {
          if (!inB(x, z)) return;
          const i = idxOf(x, z);
          barrier[i] = item.tool === 'gate' ? 2 : 1;
          stageGrid[i] = getStage(x, z, Number.isFinite(item.stage) ? item.stage : 2);
        });
      }
    }

    let totalWalls = 0, totalStageSum = 0, totalHigh = 0;
    for (let i = 0; i < N; i++) {
      if (barrier[i] > 0) {
        totalWalls++;
        totalStageSum += stageGrid[i];
        const lx = i % W, lz = (i - lx) / W;
        if (groundTierAt(ground, b.minX + lx, b.minZ + lz) >= 3) totalHigh++;
      }
    }

    if (totalWalls === 0) {
      const empty = emptyEnclosure();
      Object.defineProperty(empty, 'mask', { value: new Uint8Array(N), enumerable: false, configurable: true });
      return empty;
    }

    const queue = new Int32Array(N);
    const out1 = new Uint8Array(N);
    floodOutside(barrier, W, H, out1, queue, v => v > 0);

    const outerMask = new Uint8Array(N);
    let outerInteriorOpen = 0;
    for (let i = 0; i < N; i++) {
      if (!out1[i] && barrier[i] === 0) outerInteriorOpen++;
    }

    if (outerInteriorOpen === 0) {
      const res = {
        inner: null,
        outer: null,
        innerArea: 0,
        outerArea: 0,
        closed: false,
        gates: 0,
        towers: countTowersOnGrid(barrier, null, W, H),
        wallCount: totalWalls,
        avgStage: Math.round((totalStageSum / totalWalls) * 100) / 100,
        highWalls: totalHigh,
        defense: 0,
        missingGates: false,
        rings: []
      };
      Object.defineProperty(res, 'mask', { value: outerMask, enumerable: false, configurable: true });
      return res;
    }

    const outerWallFlag = new Uint8Array(N);
    const outerExcluded = new Uint8Array(N);
    for (let lz = 0; lz < H; lz++) {
      for (let lx = 0; lx < W; lx++) {
        const i = lz * W + lx;
        if (barrier[i] === 0) continue;
        const touchesOut = hasNeighborVal(out1, lx, lz, W, H, true, v => v === 1);
        if (!touchesOut) continue;
        outerExcluded[i] = 1;
        const touchesIn = hasNeighborVal(out1, lx, lz, W, H, true, (v, ni) => v === 0 && barrier[ni] === 0);
        if (touchesIn) outerWallFlag[i] = 1;
      }
    }

    // 城门外廓多为 5×3 厚度，与外墙相连但夹在内外之间的门体格不计入室内面积。
    for (let lz = 0; lz < H; lz++) {
      for (let lx = 0; lx < W; lx++) {
        const i = lz * W + lx;
        if (barrier[i] !== 2 || outerExcluded[i]) continue;
        if (hasNeighborVal(outerExcluded, lx, lz, W, H, false, v => v === 1) &&
            !hasNeighborVal(barrier, lx, lz, W, H, false, (v, ni) => v === 0 && !out1[ni])) {
          outerExcluded[i] = 1;
        }
      }
    }

    for (let i = 0; i < N; i++) {
      if (!out1[i] && !outerExcluded[i]) outerMask[i] = 1;
    }

    const outerRing = buildRingDescriptor('outer', items, ground, barrier, stageGrid, outerMask, outerWallFlag, W, H, b);

    // 二次识别内城：法一剥离外郭墙皮；若与外墙共边则退回法二按高阶城墙等级筛选。
    let innerRing = null;
    const peeled = new Uint8Array(N);
    let peeledCount = 0;
    for (let i = 0; i < N; i++) {
      if (barrier[i] > 0 && !outerExcluded[i]) {
        peeled[i] = barrier[i];
        peeledCount++;
      }
    }

    if (peeledCount > 0) {
      const out2 = new Uint8Array(N);
      floodOutside(peeled, W, H, out2, queue, v => v > 0);
      let enteredCorridor = 0;
      let innerOpen = 0;
      for (let i = 0; i < N; i++) {
        if (outerMask[i] && barrier[i] === 0) {
          if (out2[i]) enteredCorridor++;
          else innerOpen++;
        }
      }
      if (enteredCorridor > 0 && innerOpen > 0 && innerOpen < outerInteriorOpen) {
        const innerWallFlag = new Uint8Array(N);
        const innerExcluded = new Uint8Array(N);
        for (let lz = 0; lz < H; lz++) {
          for (let lx = 0; lx < W; lx++) {
            const i = lz * W + lx;
            if (peeled[i] === 0) continue;
            if (hasNeighborVal(out2, lx, lz, W, H, true, v => v === 1)) {
              innerExcluded[i] = 1;
              if (hasNeighborVal(out2, lx, lz, W, H, true, (v, ni) => v === 0 && peeled[ni] === 0)) {
                innerWallFlag[i] = 1;
              }
            }
          }
        }
        for (let lz = 0; lz < H; lz++) {
          for (let lx = 0; lx < W; lx++) {
            const i = lz * W + lx;
            if (peeled[i] !== 2 || innerExcluded[i]) continue;
            if (hasNeighborVal(innerExcluded, lx, lz, W, H, false, v => v === 1) &&
                !hasNeighborVal(peeled, lx, lz, W, H, false, (v, ni) => v === 0 && !out2[ni])) {
              innerExcluded[i] = 1;
            }
          }
        }
        const innerMask = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          if (!out2[i] && !innerExcluded[i]) innerMask[i] = 1;
        }
        innerRing = buildRingDescriptor('inner', items, ground, peeled, stageGrid, innerMask, innerWallFlag, W, H, b);
      }
    }

    // 法二：外墙为低级木栅、内城以更高等级墙体围合且可能共边。
    if (!innerRing) {
      for (const minStage of [2, 3]) {
        const outS = new Uint8Array(N);
        floodOutside(barrier, W, H, outS, queue, (v, i) => v > 0 && stageGrid[i] >= minStage);
        let stageOpen = 0;
        for (let i = 0; i < N; i++) {
          if (!outS[i] && barrier[i] === 0) stageOpen++;
        }
        if (stageOpen > 0 && stageOpen < outerInteriorOpen) {
          const innerWallFlag = new Uint8Array(N);
          const innerExcluded = new Uint8Array(N);
          for (let lz = 0; lz < H; lz++) {
            for (let lx = 0; lx < W; lx++) {
              const i = lz * W + lx;
              if (barrier[i] === 0 || stageGrid[i] < minStage) continue;
              if (hasNeighborVal(outS, lx, lz, W, H, true, v => v === 1)) {
                innerExcluded[i] = 1;
                if (hasNeighborVal(outS, lx, lz, W, H, true, (v, ni) => v === 0 && barrier[ni] === 0)) {
                  innerWallFlag[i] = 1;
                }
              }
            }
          }
          const innerMask = new Uint8Array(N);
          for (let i = 0; i < N; i++) {
            if (!outS[i] && !innerExcluded[i]) innerMask[i] = 1;
          }
          innerRing = buildRingDescriptor('inner', items, ground, barrier, stageGrid, innerMask, innerWallFlag, W, H, b);
          break;
        }
      }
    }

    const activeFlag = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (outerWallFlag[i]) activeFlag[i] = 1;
    }
    if (innerRing) {
      for (const w of innerRing.walls) activeFlag[idxOf(w.x, w.z)] = 1;
    }

    const towers = countTowersOnGrid(barrier, activeFlag, W, H);
    const totalActiveGates = countGatesForRegion(items, ground, barrier, outerMask, activeFlag, W, H, b, true);
    const avgStage = Math.round((totalStageSum / totalWalls) * 100) / 100;
    const rings = innerRing ? [innerRing, outerRing] : [outerRing];
    const defense = computeDefense(true, outerRing, innerRing, totalWalls, outerRing.avgStage || avgStage, towers, outerRing.highWalls + (innerRing ? innerRing.highWalls : 0));

    const result = {
      inner: innerRing,
      outer: outerRing,
      innerArea: innerRing ? innerRing.area : 0,
      outerArea: outerRing.area,
      closed: true,
      gates: totalActiveGates,
      towers,
      wallCount: totalWalls,
      avgStage,
      highWalls: totalHigh,
      defense,
      missingGates: totalActiveGates === 0,
      rings
    };
    Object.defineProperty(result, 'mask', { value: outerMask, enumerable: false, configurable: true });
    Object.defineProperty(result, 'bounds', { value: { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ }, enumerable: false, configurable: true });
    return result;
  }

  function roadTier(items, ground, x, z) {
    let baseKind = null;
    let isBuilt = false;
    let label = '';
    const itemAt = (tx, tz) => {
      if (!Array.isArray(items)) return null;
      for (const it of items) {
        if (!it) continue;
        const w = it.w || 1, d = it.d || 1;
        const x0 = Math.round(it.x - (w - 1) / 2), z0 = Math.round(it.z - (d - 1) / 2);
        if (tx >= x0 && tx < x0 + w && tz >= z0 && tz < z0 + d) return it;
      }
      return null;
    };
    const isPassableRoad = (tx, tz) => {
      const it = itemAt(tx, tz);
      if (it && (it.tool === 'road' || it.tool === 'bridge' || it.tool === 'gate')) return true;
      const gk = groundKindAt(ground, tx, tz);
      return gk === 'road' || gk === 'bridge' || gk === 'gate';
    };

    const selfItem = itemAt(x, z);
    if (selfItem) {
      if (selfItem.tool === 'road' || selfItem.tool === 'bridge') {
        baseKind = selfItem.tool;
        isBuilt = true;
      } else if (selfItem.tool === 'gate' && Array.isArray(selfItem.under) && selfItem.under.some(u => u && (u.tool === 'road' || u.tool === 'bridge'))) {
        baseKind = 'road';
        isBuilt = true;
      }
    }
    if (!baseKind) {
      const gk = groundKindAt(ground, x, z);
      if (gk === 'road' || gk === 'bridge') {
        baseKind = gk;
        label = groundEntryAt(ground, x, z)?.label || '';
      }
    }
    if (!baseKind) return 0;

    // 属于任一 2×2 道路块即为宽街主干（通衢主街）。
    const wide =
      (isPassableRoad(x - 1, z) && isPassableRoad(x, z - 1) && isPassableRoad(x - 1, z - 1)) ||
      (isPassableRoad(x + 1, z) && isPassableRoad(x, z - 1) && isPassableRoad(x + 1, z - 1)) ||
      (isPassableRoad(x - 1, z) && isPassableRoad(x, z + 1) && isPassableRoad(x - 1, z + 1)) ||
      (isPassableRoad(x + 1, z) && isPassableRoad(x, z + 1) && isPassableRoad(x + 1, z + 1));
    if (wide) return 3;
    if (label && (label.includes('驿') || label.includes('大道') || label.includes('通衢') || label.includes('主街'))) return 3;
    if (isBuilt) return 2;
    if (label && (label.includes('石') || label.includes('街'))) return 2;
    return 1;
  }

  function detectBlocks(items, ground, bounds, zonesMap) {
    if (root.CountyCityOverlay && typeof root.CountyCityOverlay.detectBlocks === 'function') {
      return root.CountyCityOverlay.detectBlocks(items, ground, bounds, zonesMap);
    }
    const b = normBounds(bounds || ground?.bounds);
    const W = b.maxX - b.minX + 1, H = b.maxZ - b.minZ + 1;
    if (W <= 0 || H <= 0) return [];
    const N = W * H;
    const barrier = new Uint8Array(N);
    const state = new Uint8Array(N);
    const inB = (x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
    const idxOf = (x, z) => (z - b.minZ) * W + (x - b.minX);
    const isPass = k => k === 'road' || k === 'bridge' || k === 'gate';
    if (Array.isArray(items)) {
      for (const it of items) {
        if (it && isPass(it.tool)) eachFootprint(it, (x, z) => { if (inB(x, z)) barrier[idxOf(x, z)] = 1; });
      }
    }
    if (ground) {
      for (let z = b.minZ; z <= b.maxZ; z++) {
        for (let x = b.minX; x <= b.maxX; x++) {
          const i = idxOf(x, z);
          if (!barrier[i] && isPass(groundKindAt(ground, x, z))) barrier[i] = 1;
        }
      }
    }
    const queue = new Int32Array(N);
    const out = new Uint8Array(N);
    floodOutside(barrier, W, H, out, queue, v => v > 0);
    for (let i = 0; i < N; i++) if (out[i]) state[i] = 2;

    const blocks = [];
    for (let start = 0; start < N; start++) {
      if (barrier[start] || state[start]) continue;
      let head = 0, tail = 0;
      state[start] = 1;
      queue[tail++] = start;
      const cells = [];
      let sumX = 0, sumZ = 0, minX = b.maxX, maxX = b.minX, minZ = b.maxZ, maxZ = b.minZ;
      const zCount = zonesMap ? Object.create(null) : null;
      while (head < tail) {
        const cur = queue[head++];
        const lx = cur % W, lz = (cur - lx) / W;
        const x = lx + b.minX, z = lz + b.minZ;
        cells.push({ x, z });
        sumX += x; sumZ += z;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        if (zCount) {
          const k = key(x, z);
          const zid = Object.hasOwn(zonesMap, k) ? zonesMap[k] : null;
          if (zid) zCount[zid] = (zCount[zid] || 0) + 1;
        }
        if (lz > 0 && !barrier[cur - W] && !state[cur - W]) { state[cur - W] = 1; queue[tail++] = cur - W; }
        if (lz < H - 1 && !barrier[cur + W] && !state[cur + W]) { state[cur + W] = 1; queue[tail++] = cur + W; }
        if (lx > 0 && !barrier[cur - 1] && !state[cur - 1]) { state[cur - 1] = 1; queue[tail++] = cur - 1; }
        if (lx < W - 1 && !barrier[cur + 1] && !state[cur + 1]) { state[cur + 1] = 1; queue[tail++] = cur + 1; }
      }
      let dominantZone = null, best = 0;
      if (zCount) {
        for (const zid of Object.keys(zCount)) {
          if (zCount[zid] > best) { best = zCount[zid]; dominantZone = zid; }
        }
      }
      const count = cells.length;
      blocks.push({
        id: blocks.length + 1,
        cells,
        count,
        cx: Math.round((sumX / count) * 100) / 100,
        cz: Math.round((sumZ / count) * 100) / 100,
        minX, maxX, minZ, maxZ,
        dominantZone
      });
    }
    return blocks;
  }

  function wallRotationOutward(x, z, outMask, W, H, b) {
    const lx = x - b.minX, lz = z - b.minZ;
    const isOut = (tx, tz) => tx >= 0 && tx < W && tz >= 0 && tz < H && outMask[tz * W + tx] === 1;
    if (isOut(lx, lz + 1) && !isOut(lx, lz - 1)) return 0; // South
    if (isOut(lx, lz - 1) && !isOut(lx, lz + 1)) return 2; // North
    if (isOut(lx + 1, lz) && !isOut(lx - 1, lz)) return 1; // East
    if (isOut(lx - 1, lz) && !isOut(lx + 1, lz)) return 3; // West
    if (isOut(lx, lz + 1)) return 0;
    if (isOut(lx + 1, lz)) return 1;
    if (isOut(lx, lz - 1)) return 2;
    return 3;
  }

  function drawLineInto(mask, W, H, x0, z0, x1, z1, radius, obstacle) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0), 1);
    const lim = Math.round(radius * 1.45);
    for (let s = 0; s <= steps; s++) {
      const cx = Math.round(x0 + ((x1 - x0) * s) / steps);
      const cz = Math.round(z0 + ((z1 - z0) * s) / steps);
      for (let dz = -radius; dz <= radius; dz++) {
        const nz = cz + dz;
        if (nz <= 0 || nz >= H - 1) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.abs(dx) + Math.abs(dz) > lim) continue;
          const nx = cx + dx;
          if (nx <= 0 || nx >= W - 1) continue;
          const ni = nz * W + nx;
          if (!obstacle[ni]) mask[ni] = 1;
        }
      }
    }
  }

  // 依势拟城：贴合现有建筑与街道生成八角/阶梯/L 型等非矩形闭环轮廓，并自动避开河道与山崖。
  // 墨绘聚落在建镇之初已按地势留出四条错位的门道。拟第一道城垣时照此穿街，
  // 不把关外茶铺、客舍也兜进来。自选墙线、已成内城仍沿用一般的依势拓城。
  function townPerimeter(layout, items) {
    if (!layout?.config?.ink || layout.config.walled || !layout.gates) return null;
    const {north,south,east,west}=layout.gates;
    const rx=east.x, rz=south.z;
    const gates=[south,east,north,west].map(({x,z},rotation)=>({x,z,rotation}));
    const walls=[];
    for(const {x,z,rotation} of gates){
      const horizontal=rotation%2===0;
      const radius=horizontal ? rx : rz-1;
      for(let n=-radius;n<=radius;n++){
        if(Math.abs(n-(horizontal?x:z))<=2)continue;
        walls.push({x:horizontal?n:x,z:horizontal?z:n,rotation});
      }
    }
    for(const m of items || []){
      if(m.tool==='gate' && !gates.some(g=>g.x===m.x && g.z===m.z && g.rotation%2===m.rotation%2))return null;
      if(m.tool==='wall' && !(Math.abs(m.x)===rx&&Math.abs(m.z)<=rz || Math.abs(m.z)===rz&&Math.abs(m.x)<=rx))return null;
    }
    return {walls,gates,reserved:true,bounds:{minX:-rx,maxX:rx,minZ:-rz,maxZ:rz}};
  }

  function suggestEnclosure(items, ground, bounds, padding = 3, layout = ground?.mapLayout) {
    const line=townPerimeter(layout,items);
    if(line)return line;
    const b = normBounds(bounds || ground?.bounds);
    const W = b.maxX - b.minX + 1, H = b.maxZ - b.minZ + 1;
    const N = W * H;
    const pad = Math.max(1, Math.min(8, Math.round(padding)));
    const obstacle = new Uint8Array(N);
    const roadMask = new Uint8Array(N);
    const seedCells = [];
    const inInnerB = (x, z) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ;
    const inB = (x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
    const idxOf = (x, z) => (z - b.minZ) * W + (x - b.minX);

    const inCore = (x, z) => Math.abs(x) <= Math.min(22, Math.floor(b.x * 0.42)) && Math.abs(z) <= Math.min(18, Math.floor(b.z * 0.42));
    if (ground) {
      for (let z = b.minZ; z <= b.maxZ; z++) {
        for (let x = b.minX; x <= b.maxX; x++) {
          const gk = groundKindAt(ground, x, z);
          const i = idxOf(x, z);
          if (OBSTACLE_KINDS.has(gk) || gk === 'field' || gk === 'pasture' || gk === 'canal' || groundTierAt(ground, x, z) >= 4) obstacle[i] = 1;
          else if (gk === 'road' || gk === 'bridge') roadMask[i] = 1;
        }
      }
    }

    const roadSeeds = [];
    if (Array.isArray(items)) {
      for (const it of items) {
        if (!it) continue;
        if (it.tool === 'road' || it.tool === 'bridge') {
          eachFootprint(it, (x, z) => {
            if (inB(x, z)) roadMask[idxOf(x, z)] = 1;
            if (inInnerB(x, z) && !obstacle[idxOf(x, z)]) roadSeeds.push([x - b.minX, z - b.minZ]);
          });
          continue;
        }
        if (it.tool === 'wall' || it.tool === 'gate' || it.tool === 'tree' || it.tool === 'canal') continue;
        eachFootprint(it, (x, z) => {
          if (inInnerB(x, z) && !obstacle[idxOf(x, z)]) seedCells.push([x - b.minX, z - b.minZ]);
        });
      }
    }

    const coreMarkSeeds = [], allMarkSeeds = [];
    const markLists = [];
    if (ground && Array.isArray(ground.parts) && ground.parts.length) markLists.push(ground.parts);
    if (ground && Array.isArray(ground.marks) && ground.marks.length) markLists.push(ground.marks);
    for (const list of markLists) {
      for (const m of list) {
        if (!m || !SETTLEMENT_KINDS.has(m.kind)) continue;
        eachFootprint(m, (x, z) => {
          if (inInnerB(x, z) && !obstacle[idxOf(x, z)]) {
            const pt = [x - b.minX, z - b.minZ];
            allMarkSeeds.push(pt);
            if (inCore(x, z)) coreMarkSeeds.push(pt);
          }
        });
      }
    }
    const chosenMarks = coreMarkSeeds.length ? coreMarkSeeds : allMarkSeeds;
    for (let i = 0; i < chosenMarks.length; i++) seedCells.push(chosenMarks[i]);

    if (seedCells.length) {
      let minSX = W, maxSX = 0, minSZ = H, maxSZ = 0;
      for (let i = 0; i < seedCells.length; i++) {
        const [sx, sz] = seedCells[i];
        if (sx < minSX) minSX = sx;
        if (sx > maxSX) maxSX = sx;
        if (sz < minSZ) minSZ = sz;
        if (sz > maxSZ) maxSZ = sz;
      }
      for (let lz = minSZ; lz <= maxSZ; lz++) {
        for (let lx = minSX; lx <= maxSX; lx++) {
          const i = lz * W + lx;
          if (roadMask[i] && !obstacle[i]) seedCells.push([lx, lz]);
        }
      }
    }

    if (!seedCells.length && roadSeeds.length) {
      for (let i = 0; i < roadSeeds.length; i++) seedCells.push(roadSeeds[i]);
    }

    // 无建筑时围绕中心拟一圈小型八角廓。
    if (!seedCells.length) {
      const cx = Math.round((b.minX + b.maxX) / 2) - b.minX;
      const cz = Math.round((b.minZ + b.maxZ) / 2) - b.minZ;
      const r = Math.max(4, Math.min(8, Math.floor(Math.min(W, H) / 4)));
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) + Math.abs(dz) <= Math.round(r * 1.45)) {
            const lx = cx + dx, lz = cz + dz;
            if (lx > 0 && lx < W - 1 && lz > 0 && lz < H - 1 && !obstacle[lz * W + lx]) {
              seedCells.push([lx, lz]);
            }
          }
        }
      }
    }

    const occ = new Uint8Array(N);
    const lim = Math.round(pad * 1.45);
    for (let s = 0; s < seedCells.length; s++) {
      const [sx, sz] = seedCells[s];
      for (let dz = -pad; dz <= pad; dz++) {
        const nz = sz + dz;
        if (nz <= 0 || nz >= H - 1) continue;
        for (let dx = -pad; dx <= pad; dx++) {
          if (Math.abs(dx) + Math.abs(dz) > lim) continue;
          const nx = sx + dx;
          if (nx <= 0 || nx >= W - 1) continue;
          const ni = nz * W + nx;
          if (!obstacle[ni]) occ[ni] = 1;
        }
      }
    }

    // 若多处聚落彼此分离，按最近点连成单一连通团块，保留 L 型或阶梯走势而非外接矩形。
    const comp = new Int32Array(N);
    const queue = new Int32Array(N);
    let compCount = 0;
    const compSeeds = [];
    for (let i = 0; i < N; i++) {
      if (!occ[i] || comp[i]) continue;
      compCount++;
      let head = 0, tail = 0;
      comp[i] = compCount;
      queue[tail++] = i;
      const sample = [];
      while (head < tail) {
        const cur = queue[head++];
        if (head % 5 === 1) sample.push(cur);
        const lx = cur % W, lz = (cur - lx) / W;
        for (let d = 0; d < 4; d++) {
          const nx = lx + DIRS4[d][0], nz = lz + DIRS4[d][1];
          if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
          const ni = nz * W + nx;
          if (occ[ni] && !comp[ni]) { comp[ni] = compCount; queue[tail++] = ni; }
        }
      }
      if (!sample.length) sample.push(i);
      compSeeds.push(sample);
    }
    if (compCount > 1) {
      for (let c = 1; c < compSeeds.length; c++) {
        let bestDist = Infinity, bestA = compSeeds[0][0], bestB = compSeeds[c][0];
        for (const a of compSeeds[0]) {
          const ax = a % W, az = (a - ax) / W;
          for (const bIdx of compSeeds[c]) {
            const bx = bIdx % W, bz = (bIdx - bx) / W;
            const d2 = (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
            if (d2 < bestDist) { bestDist = d2; bestA = a; bestB = bIdx; }
          }
        }
        drawLineInto(occ, W, H, bestA % W, Math.floor(bestA / W), bestB % W, Math.floor(bestB / W), Math.max(1, pad - 1), obstacle);
        compSeeds[0].push(...compSeeds[c]);
      }
    }

    // 形态学闭运算（膨胀 2 格再腐蚀 2 格），弥合聚落内部的十字街巷缝隙，同时保留不规则外沿。
    const dil = new Uint8Array(N);
    for (let lz = 1; lz < H - 1; lz++) {
      for (let lx = 1; lx < W - 1; lx++) {
        let hit = false;
        for (let dz = -2; dz <= 2 && !hit; dz++) {
          const nz = lz + dz;
          if (nz < 0 || nz >= H) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = lx + dx;
            if (nx >= 0 && nx < W && occ[nz * W + nx]) { hit = true; break; }
          }
        }
        if (hit && !obstacle[lz * W + lx]) dil[lz * W + lx] = 1;
      }
    }
    const extDil = new Uint8Array(N);
    floodOutside(dil, W, H, extDil, queue, v => v > 0);
    for (let i = 0; i < N; i++) {
      if (!extDil[i] && !obstacle[i]) dil[i] = 1;
    }
    const seedSet = new Uint8Array(N);
    for (const [sx, sz] of seedCells) seedSet[sz * W + sx] = 1;
    for (let lz = 1; lz < H - 1; lz++) {
      for (let lx = 1; lx < W - 1; lx++) {
        const i = lz * W + lx;
        if (!dil[i] || seedSet[i]) continue;
        let nearOut = false;
        for (let dz = -2; dz <= 2 && !nearOut; dz++) {
          const nz = lz + dz;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = lx + dx;
            if (nx < 0 || nx >= W || nz < 0 || nz >= H || !dil[nz * W + nx]) { nearOut = true; break; }
          }
        }
        if (!nearOut) occ[i] = 1;
      }
    }
    const ext0 = new Uint8Array(N);
    floodOutside(occ, W, H, ext0, queue, v => v > 0);
    for (let i = 0; i < N; i++) {
      if (!ext0[i] && !obstacle[i]) occ[i] = 1;
    }
    for (let lz = 0; lz < H; lz++) {
      for (let lx = 0; lx < W; lx++) {
        const i = lz * W + lx;
        if (!occ[i] || seedSet[i]) continue;
        if (hasNeighborVal(obstacle, lx, lz, W, H, true, v => v === 1)) {
          occ[i] = 0;
        }
      }
    }

    // 提取 8 邻接外沿作为 4 连通闭环城墙；遇零星树石废墟则向外微让一格保持闭环。
    const ext = new Uint8Array(N);
    const contourMask = new Uint8Array(N);
    const rawContour = [];
    for (let pass = 0; pass < 4; pass++) {
      floodOutside(occ, W, H, ext, queue, v => v > 0);
      contourMask.fill(0);
      rawContour.length = 0;
      let nudged = false;
      for (let lz = 0; lz < H; lz++) {
        for (let lx = 0; lx < W; lx++) {
          const i = lz * W + lx;
          if (!ext[i] || obstacle[i]) continue;
          if (hasNeighborVal(occ, lx, lz, W, H, true, v => v === 1)) {
            const wx = b.minX + lx, wz = b.minZ + lz;
            const gk = groundKindAt(ground, wx, wz);
            if (pass < 3 && gk !== null && gk !== 'road' && gk !== 'bridge' && gk !== 'wall' && gk !== 'gate') {
              occ[i] = 1;
              nudged = true;
              continue;
            }
            contourMask[i] = 1;
            rawContour.push(i);
          }
        }
      }
      if (!nudged) break;
    }

    // 按轮廓邻接顺序串联，便于绘制与城门间距选取。
    const ordered = [];
    if (rawContour.length) {
      const visited = new Uint8Array(N);
      let start = rawContour[0];
      for (const idx of rawContour) {
        if (idx < start) start = idx;
      }
      let cur = start;
      while (cur !== -1) {
        visited[cur] = 1;
        ordered.push(cur);
        const lx = cur % W, lz = (cur - lx) / W;
        let next = -1;
        for (let d = 0; d < DIRS4.length; d++) {
          const nx = lx + DIRS4[d][0], nz = lz + DIRS4[d][1];
          if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
          const ni = nz * W + nx;
          if (contourMask[ni] && !visited[ni]) { next = ni; break; }
        }
        if (next === -1) {
          for (let d = 0; d < DIRS8.length; d++) {
            const nx = lx + DIRS8[d][0], nz = lz + DIRS8[d][1];
            if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
            const ni = nz * W + nx;
            if (contourMask[ni] && !visited[ni]) { next = ni; break; }
          }
        }
        if (next === -1 && ordered.length < rawContour.length) {
          for (const cand of rawContour) {
            if (!visited[cand]) { next = cand; break; }
          }
        }
        cur = next;
      }
    }

    // 在穿越道路的连续城墙段中点设门，按道路走向确定朝向，并确保轮廓上无裸露未覆路格。
    const gateMap = new Map();
    const coveredByGate = new Set();
    const gateAxisRot = (wx, wz) => {
      let alongX = 0, alongZ = 0;
      for (let d = -3; d <= 3; d++) {
        if (inB(wx + d, wz) && roadMask[idxOf(wx + d, wz)]) alongX++;
        if (inB(wx, wz + d) && roadMask[idxOf(wx, wz + d)]) alongZ++;
      }
      if (alongX > alongZ) return wx >= 0 ? 1 : 3;
      return wz >= 0 ? 0 : 2;
    };
    const registerGate = (mid) => {
      const mx = b.minX + (mid % W), mz = b.minZ + Math.floor(mid / W);
      const rotation = gateAxisRot(mx, mz);
      gateMap.set(mid, rotation);
      const gw = rotation % 2 === 1 ? 3 : 5;
      const gd = rotation % 2 === 1 ? 5 : 3;
      const gx0 = Math.round(mx - (gw - 1) / 2), gz0 = Math.round(mz - (gd - 1) / 2);
      for (let z = gz0; z < gz0 + gd; z++) {
        for (let x = gx0; x < gx0 + gw; x++) coveredByGate.add(key(x, z));
      }
    };
    let run = [];
    const flushRun = () => {
      if (!run.length) return;
      const mid = run[Math.floor(run.length / 2)];
      const mx = b.minX + (mid % W), mz = b.minZ + Math.floor(mid / W);
      let tooClose = false;
      for (const gi of gateMap.keys()) {
        const gx = b.minX + (gi % W), gz = b.minZ + Math.floor(gi / W);
        if (Math.abs(mx - gx) + Math.abs(mz - gz) < 6) { tooClose = true; break; }
      }
      if (!tooClose) registerGate(mid);
      run = [];
    };
    for (const idx of ordered) {
      if (roadMask[idx]) run.push(idx);
      else flushRun();
    }
    flushRun();
    // 补全未被门楼占地覆盖的轮廓路格。
    let uncovered = [];
    const flushUncovered = () => {
      if (!uncovered.length) return;
      const mid = uncovered[Math.floor(uncovered.length / 2)];
      if (!gateMap.has(mid)) registerGate(mid);
      uncovered = [];
    };
    for (const idx of ordered) {
      const x = b.minX + (idx % W), z = b.minZ + Math.floor(idx / W);
      if (roadMask[idx] && !coveredByGate.has(key(x, z))) uncovered.push(idx);
      else flushUncovered();
    }
    flushUncovered();

    const walls = [], gates = [];
    let minX = b.maxX, maxX = b.minX, minZ = b.maxZ, maxZ = b.minZ;
    for (const idx of ordered) {
      const x = b.minX + (idx % W);
      const z = b.minZ + Math.floor(idx / W);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      if (gateMap.has(idx)) gates.push({ x, z, rotation: gateMap.get(idx) });
      else walls.push({ x, z, rotation: wallRotationOutward(x, z, ext, W, H, b) });
    }

    return {
      walls,
      gates,
      bounds: ordered.length ? { minX, maxX, minZ, maxZ } : { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ }
    };
  }

  function collectWallCellMap(items, ground, bounds) {
    const map = new Map();
    const put = (x, z, tool) => {
      const k = key(x, z);
      const prev = map.get(k);
      if (!prev || tool === 'gate') map.set(k, { x, z, tool });
    };
    if (Array.isArray(items)) {
      for (const it of items) {
        if (it && (it.tool === 'wall' || it.tool === 'gate')) {
          eachFootprint(it, (x, z) => put(x, z, it.tool));
        }
      }
    }
    const markLists = [];
    if (ground && Array.isArray(ground.parts) && ground.parts.length) markLists.push(ground.parts);
    if (ground && Array.isArray(ground.marks) && ground.marks.length) markLists.push(ground.marks);
    if (markLists.length) {
      for (const list of markLists) {
        for (const m of list) {
          if (m && (m.kind === 'wall' || m.kind === 'gate')) {
            eachFootprint(m, (x, z) => { if (!map.has(key(x, z))) put(x, z, m.kind); });
          }
        }
      }
    } else if (ground && bounds) {
      const b = normBounds(bounds);
      for (let z = b.minZ; z <= b.maxZ; z++) {
        for (let x = b.minX; x <= b.maxX; x++) {
          const gk = groundKindAt(ground, x, z);
          if (gk === 'wall' || gk === 'gate') {
            if (!map.has(key(x, z))) put(x, z, gk);
          }
        }
      }
    }
    return map;
  }

  function chainOf(items, startX, startZ, ground) {
    const startKey = key(startX, startZ);
    const hasAt = (x, z) => {
      if (Array.isArray(items)) {
        for (const it of items) {
          if (!it || (it.tool !== 'wall' && it.tool !== 'gate')) continue;
          const w = it.w || 1, d = it.d || 1;
          const x0 = Math.round(it.x - (w - 1) / 2), z0 = Math.round(it.z - (d - 1) / 2);
          if (x >= x0 && x < x0 + w && z >= z0 && z < z0 + d) return it.tool;
        }
      }
      const gk = groundKindAt(ground, x, z);
      return gk === 'wall' || gk === 'gate' ? gk : null;
    };
    const first = hasAt(startX, startZ);
    if (!first) return [];
    const seen = new Set([startKey]);
    const queue = [{ x: startX, z: startZ, tool: first }];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      for (let d = 0; d < 4; d++) {
        const nx = cur.x + DIRS4[d][0], nz = cur.z + DIRS4[d][1];
        const nk = key(nx, nz);
        if (seen.has(nk)) continue;
        const kind = hasAt(nx, nz);
        if (kind) {
          seen.add(nk);
          queue.push({ x: nx, z: nz, tool: kind });
        }
      }
    }
    return queue;
  }

  function parseCoordPair(text) {
    const m = /^(-?\d+),(-?\d+)$/.exec(text);
    if (!m) return null;
    return { x: Number(m[1]), z: Number(m[2]) };
  }

  function quoteUpgrade(s, model, scope, targetStage, ground) {
    if (!s?.plan || typeof scope !== 'string' || !Number.isInteger(targetStage) || targetStage < 1 || targetStage > 3) {
      return null;
    }
    const items = itemsOf(model);
    const b = resolveBounds(s, ground);
    let candidates = [];
    if (scope.startsWith('cell:')) {
      const pt = parseCoordPair(scope.slice(5));
      if (!pt) return null;
      const cur = wallLevel(s, pt.x, pt.z, model, ground);
      if (cur > 0 || (Array.isArray(items) && items.some(it => (it.tool === 'wall' || it.tool === 'gate') && pt.x >= Math.round(it.x - ((it.w || 1) - 1) / 2) && pt.x <= Math.round(it.x + ((it.w || 1) - 1) / 2) && pt.z >= Math.round(it.z - ((it.d || 1) - 1) / 2) && pt.z <= Math.round(it.z + ((it.d || 1) - 1) / 2)))) {
        candidates.push(pt);
      }
    } else if (scope.startsWith('chain:')) {
      const pt = parseCoordPair(scope.slice(6));
      if (!pt) return null;
      candidates = chainOf(items, pt.x, pt.z, ground);
    } else if (scope === 'all') {
      const allMap = collectWallCellMap(items, ground, b);
      candidates = Array.from(allMap.values());
    } else if (scope === 'ring:inner' || scope === 'ring:outer') {
      const enc = analyzeEnclosure(items, ground, b, s);
      const ring = scope === 'ring:inner' ? enc.inner : enc.outer;
      if (ring && Array.isArray(ring.walls)) candidates = ring.walls;
    } else {
      return null;
    }

    const cells = [];
    const seen = new Set();
    let wageRaw = 0, woodRaw = 0, stoneRaw = 0, daysWork = 0;
    const simLevels = {};

    for (const c of candidates) {
      const k = key(c.x, c.z);
      if (seen.has(k)) continue;
      seen.add(k);
      const from = wallLevel(s, c.x, c.z, model, ground);
      if (from >= targetStage) continue;
      cells.push({ x: c.x, z: c.z, from });
      simLevels[k] = targetStage;
      for (let st = from + 1; st <= targetStage; st++) {
        const rate = wallCosts[st];
        wageRaw += rate.wage;
        woodRaw += rate.wood;
        stoneRaw += rate.stone;
        daysWork += rate.daysFactor;
      }
    }

    const wage = Math.ceil(wageRaw);
    const wood = Math.ceil(woodRaw);
    const stone = Math.ceil(stoneRaw);
    const buyWood = Math.max(0, wood - (s.plan.wood || 0));
    const buyStone = Math.max(0, stone - (s.plan.stone || 0));
    const cost = wage + WOOD_PRICE * buyWood + STONE_PRICE * buyStone;
    const days = cells.length ? Math.max(1, Math.ceil(daysWork)) : 0;

    let powerGain = 0;
    if (cells.length) {
      const beforeEnc = analyzeEnclosure(items, ground, b, s);
      const afterEnc = analyzeEnclosure(items, ground, b, s, simLevels);
      powerGain = Math.max(0, afterEnc.defense - beforeEnc.defense);
    }

    const missing = [];
    if (s.plan.project) missing.push('已有城防工程在建');
    if (!cells.length) missing.push('所选范围无可升级城墙');
    if (cost > (s.money ?? 0)) missing.push('尚缺 ' + (cost - (s.money ?? 0)) + ' 两');

    return {
      ok: missing.length === 0,
      scope,
      targetStage,
      cells,
      wage,
      wood,
      stone,
      buyWood,
      buyStone,
      cost,
      days,
      powerGain,
      missing
    };
  }

  function quoteAutoWall(s, model, ground, stage = 1) {
    if (!s?.plan || !Number.isInteger(stage) || stage < 1 || stage > 3) return null;
    const items = itemsOf(model);
    const b = resolveBounds(s, ground);
    const layout=s.mapLayout || ground?.mapLayout;
    const suggested = suggestEnclosure(items, ground, b, 3, s.plan.enclosure?.closed ? null : layout);
    const cells = [];
    const gateFootprint = new Set();
    const canPlan = model && typeof model.plan === 'function';
    let blockedLine = false;

    const placedGates = [];
    for (const g of suggested.gates) {
      const ok = canPlan ? model.plan('gate', g.x, g.z, g.rotation || 0).ok : !OBSTACLE_KINDS.has(groundKindAt(ground, g.x, g.z));
      if (!ok) {
        if(suggested.reserved && model?.at?.(g.x,g.z)?.tool!=='gate')blockedLine=true;
        continue;
      }
      placedGates.push(g);
      const rot = g.rotation || 0;
      const w = rot % 2 === 1 ? 3 : 5;
      const d = rot % 2 === 1 ? 5 : 3;
      const x0 = Math.round(g.x - (w - 1) / 2), z0 = Math.round(g.z - (d - 1) / 2);
      for (let z = z0; z < z0 + d; z++) {
        for (let x = x0; x < x0 + w; x++) gateFootprint.add(key(x, z));
      }
      cells.push({ x: g.x, z: g.z, kind: 'gate', rotation: rot, from: 0 });
    }

    const placedWalls = [];
    for (const w of suggested.walls) {
      if (gateFootprint.has(key(w.x, w.z))) continue;
      const ok = canPlan ? model.plan('wall', w.x, w.z, w.rotation || 0).ok : (groundKindAt(ground, w.x, w.z) === null);
      if (!ok) {
        if(suggested.reserved && model?.at?.(w.x,w.z)?.tool!=='wall')blockedLine=true;
        continue;
      }
      placedWalls.push(w);
      cells.push({ x: w.x, z: w.z, kind: 'wall', rotation: w.rotation || 0, from: 0 });
    }

    let wageRaw = 0, woodRaw = 0, stoneRaw = 0, daysWork = 0;
    for (let i = 0; i < cells.length; i++) {
      for (let st = 1; st <= stage; st++) {
        const rate = wallCosts[st];
        wageRaw += rate.wage;
        woodRaw += rate.wood;
        stoneRaw += rate.stone;
        daysWork += rate.daysFactor;
      }
    }
    const wage = Math.ceil(wageRaw);
    const wood = Math.ceil(woodRaw);
    const stone = Math.ceil(stoneRaw);
    const buyWood = Math.max(0, wood - (s.plan.wood || 0));
    const buyStone = Math.max(0, stone - (s.plan.stone || 0));
    const cost = wage + WOOD_PRICE * buyWood + STONE_PRICE * buyStone;
    const days = cells.length ? Math.max(1, Math.ceil(daysWork)) : 0;

    let powerGain = 0, openGap = false;
    if (cells.length) {
      const beforeEnc = analyzeEnclosure(items, ground, b, s);
      const simItems = items.slice();
      const simLevels = {};
      for (const g of placedGates) {
        const rot = g.rotation || 0;
        const w = rot % 2 === 1 ? 3 : 5, d = rot % 2 === 1 ? 5 : 3;
        simItems.push({ tool: 'gate', x: g.x, z: g.z, w, d, rotation: rot });
        simLevels[key(g.x, g.z)] = stage;
      }
      for (const w of placedWalls) {
        simItems.push({ tool: 'wall', x: w.x, z: w.z, w: 1, d: 1, rotation: w.rotation || 0 });
        simLevels[key(w.x, w.z)] = stage;
      }
      const afterEnc = analyzeEnclosure(simItems, ground, b, s, simLevels);
      if(layout?.config?.ink && !beforeEnc.closed)openGap=!afterEnc.closed || !afterEnc.gates;
      powerGain = Math.max(0, afterEnc.defense - beforeEnc.defense);
    }

    const missing = [];
    if (s.plan.project) missing.push('已有城防工程在建');
    if (!cells.length) missing.push('无可筑墙空地');
    if (openGap || blockedLine) missing.push('城墙或门道受阻，请清出墙基或手动改线');
    if (cost > (s.money ?? 0)) missing.push('尚缺 ' + (cost - (s.money ?? 0)) + ' 两');

    return {
      ok: missing.length === 0,
      scope: 'autoWall',
      targetStage: stage,
      stage,
      walls: placedWalls,
      gates: placedGates,
      cells,
      wage,
      wood,
      stone,
      buyWood,
      buyStone,
      cost,
      days,
      powerGain,
      missing
    };
  }

  function sync(s, model, ground) {
    if (!s?.plan) return null;
    const items = itemsOf(model);
    const b = resolveBounds(s, ground);
    lastContext.set(s, { model, ground, bounds: b });

    let wallSig = '';
    let roadSig = '';
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it) continue;
      if (it.tool === 'wall' || it.tool === 'gate') wallSig += it.tool[0] + it.x + ',' + it.z + ',' + (it.w || 1) + 'x' + (it.d || 1) + ';';
      if (it.tool === 'road' || it.tool === 'bridge' || it.tool === 'gate') roadSig += it.tool[0] + it.x + ',' + it.z + ',' + (it.w || 1) + 'x' + (it.d || 1) + ';';
    }
    const levelKeys = Object.keys(s.plan.wallLevels).sort();
    let levelSig = '';
    for (let i = 0; i < levelKeys.length; i++) levelSig += levelKeys[i] + '=' + s.plan.wallLevels[levelKeys[i]] + ';';
    const bSig = b.minX + ',' + b.maxX + ',' + b.minZ + ',' + b.maxZ + ':' + (ground?.revision ?? '');
    const encKey = bSig + '|' + wallSig + '|' + levelSig;
    const blkKey = bSig + '|' + roadSig + '|' + (s.plan.zoneRev || 0);

    const prev = syncCache.get(s) || {};
    if (prev.encKey !== encKey) {
      s.plan.enclosure = analyzeEnclosure(items, ground, b, s);
      prev.encKey = encKey;
    }
    if (prev.blkKey !== blkKey) {
      s.plan.blocks = detectBlocks(items, ground, b, s.plan.zones);
      prev.blkKey = blkKey;
    }
    syncCache.set(s, prev);
    return s.plan;
  }

  function act(s, id, model, ground, log) {
    if (!s?.plan || typeof id !== 'string' || s.review || s.ending) return false;
    const emit = typeof log === 'function' ? log : () => {};
    const b = resolveBounds(s, ground);

    if (id.startsWith('zone:')) {
      const m = /^zone:([a-z]+):(-?\d+):(-?\d+):(-?\d+):(-?\d+)$/.exec(id);
      if (!m) return false;
      const zoneId = m[1];
      if (zoneId !== 'clear' && !Object.hasOwn(zones, zoneId)) return false;
      const rawX1 = Number(m[2]), rawZ1 = Number(m[3]), rawX2 = Number(m[4]), rawZ2 = Number(m[5]);
      let minX = Math.min(rawX1, rawX2), maxX = Math.max(rawX1, rawX2);
      let minZ = Math.min(rawZ1, rawZ2), maxZ = Math.max(rawZ1, rawZ2);
      if (maxX < b.minX || minX > b.maxX || maxZ < b.minZ || minZ > b.maxZ) return false;
      minX = Math.max(b.minX, minX); maxX = Math.min(b.maxX, maxX);
      minZ = Math.max(b.minZ, minZ); maxZ = Math.min(b.maxZ, maxZ);

      let changed = 0;
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          const k = key(x, z);
          if (zoneId === 'clear') {
            if (Object.hasOwn(s.plan.zones, k)) {
              delete s.plan.zones[k];
              changed++;
            }
          } else if (s.plan.zones[k] !== zoneId) {
            s.plan.zones[k] = zoneId;
            changed++;
          }
        }
      }
      if (changed > 0) s.plan.zoneRev = (s.plan.zoneRev || 0) + 1;
      const title = zoneId === 'clear' ? '清除划区' : '划定' + zones[zoneId].name;
      emit(title + ' · ' + changed + ' 格。');
      return title;
    }

    if (id.startsWith('clear:')) {
      if (id.length > 600 || !/^clear:[1-9]\d*(,[1-9]\d*)*$/.test(id)) return false;
      const ids = id.slice(6).split(',').map(Number);
      const clearedSet = new Set(s.plan.cleared || []);
      const marks = (ground?.parts && ground.parts.length ? ground.parts : (ground?.marks || []))
        .filter(m => m && !clearedSet.has(m.id));
      const q = salvage(marks, ids);
      if (!q || (s.money ?? 0) < q.wage) return false;
      s.money -= q.wage;
      s.plan.wood += q.wood;
      s.plan.stone += q.stone;
      s.plan.cleared.push(...ids);
      emit(q.title + ' · 支银 ' + q.wage + ' 两，得木材 ' + q.wood + '、石料 ' + q.stone + '，原地可建。');
      return q.title;
    }

    if (id.startsWith('upgrade:')) {
      const rest = id.slice(8);
      const sep = rest.lastIndexOf(':');
      if (sep <= 0) return false;
      const scope = rest.slice(0, sep);
      const stageStr = rest.slice(sep + 1);
      if (!/^[123]$/.test(stageStr)) return false;
      const stage = Number(stageStr);
      const q = quoteUpgrade(s, model, scope, stage, ground);
      if (!q || !q.ok) return false;
      s.plan.wood -= (q.wood - q.buyWood);
      s.plan.stone -= (q.stone - q.buyStone);
      s.money -= q.cost;
      const start = s.turn || 0;
      s.plan.project = {
        kind: 'upgrade',
        scope,
        stage,
        cells: q.cells.map(c => ({ x: c.x, z: c.z })),
        days: q.days,
        start,
        finish: start + q.days - 1
      };
      const title = '扩筑' + wallLevels[stage];
      emit(title + '开工 · ' + q.cells.length + ' 格，支银 ' + q.cost + ' 两，工期 ' + q.days + ' 日。');
      return title;
    }

    if (id.startsWith('autoWall:')) {
      const stageStr = id.slice(9);
      if (!/^[123]$/.test(stageStr)) return false;
      const stage = Number(stageStr);
      const q = quoteAutoWall(s, model, ground, stage);
      if (!q || !q.ok) return false;
      s.plan.wood -= (q.wood - q.buyWood);
      s.plan.stone -= (q.stone - q.buyStone);
      s.money -= q.cost;

      // 先落位城门与墙基（施工期以木栅形态呈现），待竣工日升至目标等级。
      const appliedCells = [];
      const canBuild = model && typeof model.plan === 'function' && typeof model.apply === 'function';
      for (const g of q.gates) {
        const rot = g.rotation || 0;
        let placed = true;
        if (canBuild) {
          const prop = model.plan('gate', g.x, g.z, rot);
          placed = prop.ok && model.apply(prop);
        }
        if (placed) {
          const w = rot % 2 === 1 ? 3 : 5, d = rot % 2 === 1 ? 5 : 3;
          const x0 = Math.round(g.x - (w - 1) / 2), z0 = Math.round(g.z - (d - 1) / 2);
          for (let z = z0; z < z0 + d; z++) {
            for (let x = x0; x < x0 + w; x++) {
              s.plan.wallLevels[key(x, z)] = 1;
              appliedCells.push({ x, z });
            }
          }
        }
      }
      for (const w of q.walls) {
        const rot = w.rotation || 0;
        let placed = true;
        if (canBuild) {
          const prop = model.plan('wall', w.x, w.z, rot);
          placed = prop.ok && model.apply(prop);
        }
        if (placed) {
          s.plan.wallLevels[key(w.x, w.z)] = 1;
          appliedCells.push({ x: w.x, z: w.z });
        }
      }

      const start = s.turn || 0;
      s.plan.project = {
        kind: 'wall',
        stage,
        cells: appliedCells,
        days: q.days,
        start,
        finish: start + q.days - 1
      };
      syncCache.delete(s);
      sync(s, model, ground);
      const title = '依势筑城 · ' + wallLevels[stage];
      emit(title + '开工 · ' + appliedCells.length + ' 格，支银 ' + q.cost + ' 两，工期 ' + q.days + ' 日。');
      return title;
    }

    return false;
  }

  function daily(s, model, ground, log) {
    const p = s?.plan?.project;
    if (!p || (s.turn || 0) < p.finish) return false;
    const emit = typeof log === 'function' ? log : () => {};
    for (const c of p.cells) {
      s.plan.wallLevels[key(c.x, c.z)] = p.stage;
    }
    s.plan.project = null;
    syncCache.delete(s);
    sync(s, model, ground);
    const label = p.kind === 'wall' ? '依势筑城' : '城防修缮';
    emit(label + ' · ' + wallLevels[p.stage] + '落成，守备加成 ' + defenseBonus(s) + '。');
    return true;
  }

  function maskHas(enc, x, z) {
    if (!enc) return false;
    const b = enc.bounds;
    if (enc.mask && b) {
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return false;
      const W = b.maxX - b.minX + 1;
      return enc.mask[(z - b.minZ) * W + (x - b.minX)] > 0;
    }
    if (enc.outer?.mask && enc.outer?.bounds) {
      const ob = enc.outer.bounds;
      if (x >= ob.minX && x <= ob.maxX && z >= ob.minZ && z <= ob.maxZ) {
        const W = ob.maxX - ob.minX + 1;
        if (enc.outer.mask[(z - ob.minZ) * W + (x - ob.minX)] > 0) return true;
      }
    }
    return false;
  }

  // 动态城建许可：不锁死中心矩形，按城阶豁免圈、外郭闭环内、非农功能坊动态判断，并保护劝农区。
  function urbanReason(s, p, bounds, cityTier, model, ground) {
    if (!p || typeof p !== 'object') return '营造选址无效';
    const b = resolveBounds(s, ground, bounds);
    const w = p.w || 1, d = p.d || 1;
    const x0 = Math.round(p.x - (w - 1) / 2);
    const z0 = Math.round(p.z - (d - 1) / 2);
    if (x0 < b.minX || x0 + w - 1 > b.maxX || z0 < b.minZ || z0 + d - 1 > b.maxZ) {
      return '超出本县营造范围';
    }
    if (URBAN_EXEMPT.has(p.tool)) return '';

    const zmap = s?.plan?.zones || null;
    if (!AG_EXEMPT.has(p.tool) && zmap) {
      for (let z = z0; z < z0 + d; z++) {
        for (let x = x0; x < x0 + w; x++) {
          if (zmap[key(x, z)] === 'agricultural') return '劝农区护田，禁建非农城建';
        }
      }
    }

    const tier = Math.max(0, Math.min(4, Number.isFinite(cityTier) ? cityTier : (s?.city?.tier || 0)));
    const rx = [30, 38, 48, 58, 70][tier];
    const rz = [25, 32, 40, 48, 58][tier];

    let enc = s?.plan?.enclosure || null;
    if (enc && enc.closed && !enc.mask && (model || ground)) {
      enc = analyzeEnclosure(itemsOf(model), ground, b, s);
    } else if (!enc && (model || ground)) {
      enc = analyzeEnclosure(itemsOf(model), ground, b, s);
    }

    for (let z = z0; z < z0 + d; z++) {
      for (let x = x0; x < x0 + w; x++) {
        const inRadius = (x * x) / (rx * rx) + (z * z) / (rz * rz) <= 1;
        if (inRadius) continue;
        if (enc?.closed && maskHas(enc, x, z)) continue;
        const zid = zmap ? zmap[key(x, z)] : null;
        if (zid && zid !== 'agricultural' && Object.hasOwn(zones, zid)) continue;
        return '须建在城郭内、已划功能坊或城阶范围内';
      }
    }
    return '';
  }

  function canBuildUrban(s, p, bounds, cityTier, model, ground) {
    return urbanReason(s, p, bounds, cityTier, model, ground) === '';
  }

  function defenseBonus(s) {
    return Math.round(s?.plan?.enclosure?.defense || 0);
  }

  root.ReignPlan = Object.freeze({
    wallLevels,
    wallCosts,
    zones,
    supply,
    prices: Object.freeze({ wood: WOOD_PRICE, stone: STONE_PRICE }),
    init,
    key,
    wallLevel,
    zoneAt,
    zoneBonus,
    zoneCounts,
    salvage,
    analyzeEnclosure,
    roadTier,
    detectBlocks,
    suggestEnclosure,
    chainOf,
    quoteUpgrade,
    quoteAutoWall,
    act,
    daily,
    canBuildUrban,
    urbanReason,
    defenseBonus,
    sync
  });
})(globalThis);
