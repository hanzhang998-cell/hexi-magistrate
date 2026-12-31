// 城郭规划叠层。独立于政务模块运行，可在自由营造与任职局共用街区、墙体拓扑与舆图批注。
(function (root) {
  'use strict';

  const DEFAULT_ZONES = Object.freeze({
    residential: Object.freeze({ id: 'residential', name: '安居坊', short: '居', color: '#7ea06b', fill: '#7ea06b48', stroke: '#4d6f40', desc: '居住区 · 提升民间建宅与入住吸引力' }),
    commercial: Object.freeze({ id: 'commercial', name: '市肆坊', short: '商', color: '#c47b4a', fill: '#c47b4a48', stroke: '#8f4d28', desc: '商业区 · 提升客流、铺租与商税增益' }),
    industrial: Object.freeze({ id: 'industrial', name: '百工坊', short: '工', color: '#6e818a', fill: '#6e818a48', stroke: '#3f5661', desc: '工坊区 · 提升作坊与仓储运转效率' }),
    civic: Object.freeze({ id: 'civic', name: '礼教坊', short: '文', color: '#727da6', fill: '#727da648', stroke: '#47527a', desc: '文教区 · 提升学堂修业与教化治安' }),
    military: Object.freeze({ id: 'military', name: '军屯坊', short: '军', color: '#9e5144', fill: '#9e514448', stroke: '#723026', desc: '军政区 · 提升巡防治安与军堡守备' }),
    agricultural: Object.freeze({ id: 'agricultural', name: '劝农区', short: '农', color: '#b9a653', fill: '#b9a65348', stroke: '#7c6d2c', desc: '农桑区 · 护田免遭侵建，增益收成' })
  });

  const WALL_NAMES = Object.freeze(['无墙', '木栅', '夯土墙', '包砖城墙']);
  const DIRS4 = Object.freeze([[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]);

  const coordKey = (x, z) => x + ',' + z;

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

  function eachFootprint(item, visit) {
    const w = item.w || 1, d = item.d || 1;
    const x0 = Math.round(item.x - (w - 1) / 2);
    const z0 = Math.round(item.z - (d - 1) / 2);
    for (let z = z0; z < z0 + d; z++) {
      for (let x = x0; x < x0 + w; x++) visit(x, z);
    }
  }

  function readLevel(wallLevels, x, z, fallback) {
    const k = coordKey(x, z);
    if (wallLevels) {
      if (typeof wallLevels === 'function') {
        const v = wallLevels(x, z);
        if (Number.isFinite(v)) return v;
      } else if (wallLevels instanceof Map) {
        if (wallLevels.has(k)) return wallLevels.get(k);
      } else if (Object.hasOwn(wallLevels, k)) {
        const v = wallLevels[k];
        if (Number.isFinite(v)) return v;
      }
    }
    return fallback;
  }

  function isRoadOrPassKind(k) {
    return k === 'road' || k === 'bridge' || k === 'gate';
  }

  function isRoadSurfaceKind(k) {
    return k === 'road' || k === 'bridge';
  }

  function getZoneDefs(opts) {
    return opts?.zones || root.ReignPlan?.zones || DEFAULT_ZONES;
  }

  function parseZones(zones) {
    if (!zones) return null;
    if (zones instanceof Map) return zones;
    return zones;
  }

  function zoneValue(zones, x, z) {
    if (!zones) return null;
    const k = coordKey(x, z);
    if (zones instanceof Map) return zones.get(k) || null;
    return Object.hasOwn(zones, k) ? zones[k] || null : null;
  }

  // 街区识别：以道路、木桥、城门为界，排除县境最外沿后提取封闭地块。
  function detectBlocks(items, ground, bounds, zones) {
    const b = normBounds(bounds || ground?.bounds);
    const W = b.maxX - b.minX + 1;
    const H = b.maxZ - b.minZ + 1;
    if (W <= 0 || H <= 0) return [];
    const N = W * H;
    const barrier = new Uint8Array(N);
    const state = new Uint8Array(N); // 0=unvisited, 1=visited-interior, 2=outside
    const inB = (x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
    const idxOf = (x, z) => (z - b.minZ) * W + (x - b.minX);

    if (Array.isArray(items)) {
      for (const item of items) {
        if (!item || !isRoadOrPassKind(item.tool)) continue;
        eachFootprint(item, (x, z) => {
          if (inB(x, z)) barrier[idxOf(x, z)] = 1;
        });
      }
    }
    if (ground) {
      for (let z = b.minZ; z <= b.maxZ; z++) {
        for (let x = b.minX; x <= b.maxX; x++) {
          const i = idxOf(x, z);
          if (!barrier[i] && isRoadOrPassKind(groundKindAt(ground, x, z))) barrier[i] = 1;
        }
      }
    }

    const queue = new Int32Array(N);
    let head = 0, tail = 0;
    const pushOut = (x, z) => {
      const i = idxOf(x, z);
      if (!barrier[i] && !state[i]) {
        state[i] = 2;
        queue[tail++] = i;
      }
    };
    for (let x = b.minX; x <= b.maxX; x++) {
      pushOut(x, b.minZ);
      if (b.maxZ !== b.minZ) pushOut(x, b.maxZ);
    }
    for (let z = b.minZ + 1; z < b.maxZ; z++) {
      pushOut(b.minX, z);
      if (b.maxX !== b.minX) pushOut(b.maxX, z);
    }
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % W, cz = (cur - cx) / W;
      if (cz > 0) {
        const ni = cur - W;
        if (!barrier[ni] && !state[ni]) { state[ni] = 2; queue[tail++] = ni; }
      }
      if (cz < H - 1) {
        const ni = cur + W;
        if (!barrier[ni] && !state[ni]) { state[ni] = 2; queue[tail++] = ni; }
      }
      if (cx > 0) {
        const ni = cur - 1;
        if (!barrier[ni] && !state[ni]) { state[ni] = 2; queue[tail++] = ni; }
      }
      if (cx < W - 1) {
        const ni = cur + 1;
        if (!barrier[ni] && !state[ni]) { state[ni] = 2; queue[tail++] = ni; }
      }
    }

    const zoneMap = parseZones(zones);
    const blocks = [];
    for (let start = 0; start < N; start++) {
      if (barrier[start] || state[start]) continue;
      head = 0; tail = 0;
      state[start] = 1;
      queue[tail++] = start;
      const cells = [];
      let sumX = 0, sumZ = 0;
      let minX = b.maxX, maxX = b.minX, minZ = b.maxZ, maxZ = b.minZ;
      const zCount = zoneMap ? Object.create(null) : null;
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
          const zid = zoneValue(zoneMap, x, z);
          if (zid) zCount[zid] = (zCount[zid] || 0) + 1;
        }
        if (lz > 0) {
          const ni = cur - W;
          if (!barrier[ni] && !state[ni]) { state[ni] = 1; queue[tail++] = ni; }
        }
        if (lz < H - 1) {
          const ni = cur + W;
          if (!barrier[ni] && !state[ni]) { state[ni] = 1; queue[tail++] = ni; }
        }
        if (lx > 0) {
          const ni = cur - 1;
          if (!barrier[ni] && !state[ni]) { state[ni] = 1; queue[tail++] = ni; }
        }
        if (lx < W - 1) {
          const ni = cur + 1;
          if (!barrier[ni] && !state[ni]) { state[ni] = 1; queue[tail++] = ni; }
        }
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

  function popcount4(mask) {
    return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);
  }

  // 城墙拓扑：返回每格墙体的四向连接掩码、转角、交汇节点、角楼与临路状态。
  function wallTopology(items, ground, wallLevels, bounds) {
    const wallCells = new Map(); // 'x,z' -> { x, z, kind, stageHint }
    const roadCells = new Set();

    const addWall = (x, z, kind, stageHint) => {
      const k = coordKey(x, z);
      const prev = wallCells.get(k);
      if (!prev || kind === 'gate') wallCells.set(k, { x, z, kind, stageHint: stageHint ?? prev?.stageHint ?? 2 });
    };

    if (Array.isArray(items)) {
      for (const item of items) {
        if (!item) continue;
        if (item.tool === 'wall' || item.tool === 'gate') {
          eachFootprint(item, (x, z) => addWall(x, z, item.tool, Number.isFinite(item.stage) ? item.stage : 2));
        } else if (isRoadSurfaceKind(item.tool)) {
          eachFootprint(item, (x, z) => roadCells.add(coordKey(x, z)));
        }
        if (Array.isArray(item.under)) {
          for (const u of item.under) {
            if (u && isRoadSurfaceKind(u.tool)) eachFootprint(u, (x, z) => roadCells.add(coordKey(x, z)));
          }
        }
      }
    }

    const markLists = [];
    if (ground && Array.isArray(ground.parts) && ground.parts.length) markLists.push(ground.parts);
    if (ground && Array.isArray(ground.marks) && ground.marks.length) markLists.push(ground.marks);
    if (markLists.length && !bounds && !ground?.bounds) {
      for (const list of markLists) {
        for (const m of list) {
          if (!m) continue;
          if (m.kind === 'wall' || m.kind === 'gate') {
            eachFootprint(m, (x, z) => {
              const k = coordKey(x, z);
              if (!wallCells.has(k)) addWall(x, z, m.kind, Number.isFinite(m.stage) ? m.stage : 2);
            });
          } else if (isRoadSurfaceKind(m.kind)) {
            eachFootprint(m, (x, z) => roadCells.add(coordKey(x, z)));
          }
        }
      }
    } else if (ground && (bounds || ground.bounds || !markLists.length)) {
      const scanBounds = bounds || ground.bounds;
      if (scanBounds) {
        const b = normBounds(scanBounds);
        for (let z = b.minZ; z <= b.maxZ; z++) {
          for (let x = b.minX; x <= b.maxX; x++) {
            const gk = groundKindAt(ground, x, z);
            if (gk === 'wall' || gk === 'gate') {
              const k = coordKey(x, z);
              if (!wallCells.has(k)) {
                const entry = groundEntryAt(ground, x, z);
                addWall(x, z, gk, Number.isFinite(entry?.stage) ? entry.stage : 2);
              }
            } else if (isRoadSurfaceKind(gk)) {
              roadCells.add(coordKey(x, z));
            }
          }
        }
      }
    }

    const hasWallAt = (x, z) => {
      if (wallCells.has(coordKey(x, z))) return true;
      const gk = groundKindAt(ground, x, z);
      return gk === 'wall' || gk === 'gate';
    };
    const hasRoadAt = (x, z) => {
      if (roadCells.has(coordKey(x, z))) return true;
      const gk = groundKindAt(ground, x, z);
      return isRoadSurfaceKind(gk);
    };

    const result = new Map();
    for (const [k, cell] of wallCells.entries()) {
      let mask = 0;
      let roadAdjacent = false;
      for (const [dx, dz, bit] of DIRS4) {
        const nx = cell.x + dx, nz = cell.z + dz;
        if (hasWallAt(nx, nz)) mask |= bit;
        if (hasRoadAt(nx, nz)) roadAdjacent = true;
      }
      if (!roadAdjacent && cell.kind === 'gate' && hasRoadAt(cell.x, cell.z)) roadAdjacent = true;
      const deg = popcount4(mask);
      const straight = mask === 5 || mask === 10;
      const isGate = cell.kind === 'gate';
      const corner = !isGate && deg === 2 && !straight;
      const junction = !isGate && deg >= 3;
      const tower = corner || junction;
      const stage = readLevel(wallLevels, cell.x, cell.z, cell.stageHint);
      result.set(k, { mask, corner, junction, tower, stage, roadAdjacent });
    }
    return result;
  }

  // 道路等级：1=土巷/窄街，2=石板街，3=通衢主街（形成 2×2 以上并行路段或官修驿道）。
  function roadHierarchy(items, ground, bounds) {
    const b = normBounds(bounds || ground?.bounds);
    const W = b.maxX - b.minX + 1;
    const H = b.maxZ - b.minZ + 1;
    const result = new Map();
    if (W <= 0 || H <= 0) return result;
    const N = W * H;
    // 1=ground road, 2=built road/bridge, 3=gate passable
    const roadType = new Uint8Array(N);
    const labelTier = new Uint8Array(N);
    const inB = (x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
    const idxOf = (x, z) => (z - b.minZ) * W + (x - b.minX);

    if (Array.isArray(items)) {
      for (const item of items) {
        if (!item) continue;
        if (isRoadSurfaceKind(item.tool)) {
          eachFootprint(item, (x, z) => {
            if (inB(x, z)) roadType[idxOf(x, z)] = 2;
          });
        } else if (item.tool === 'gate') {
          eachFootprint(item, (x, z) => {
            if (inB(x, z) && roadType[idxOf(x, z)] === 0) roadType[idxOf(x, z)] = 3;
          });
          if (Array.isArray(item.under)) {
            for (const u of item.under) {
              if (u && isRoadSurfaceKind(u.tool)) {
                eachFootprint(u, (x, z) => {
                  if (inB(x, z)) roadType[idxOf(x, z)] = 2;
                });
              }
            }
          }
        }
      }
    }

    if (ground) {
      for (let z = b.minZ; z <= b.maxZ; z++) {
        for (let x = b.minX; x <= b.maxX; x++) {
          const i = idxOf(x, z);
          const gk = groundKindAt(ground, x, z);
          if (isRoadSurfaceKind(gk)) {
            if (roadType[i] === 0 || roadType[i] === 3) roadType[i] = 1;
            const entry = groundEntryAt(ground, x, z);
            const label = entry?.label || '';
            if (label) {
              if (label.includes('驿') || label.includes('大道') || label.includes('通衢') || label.includes('主街')) {
                labelTier[i] = 3;
              } else if (label.includes('石') || label.includes('街')) {
                labelTier[i] = Math.max(labelTier[i], 2);
              }
            }
          } else if (gk === 'gate' && roadType[i] === 0) {
            roadType[i] = 3;
          }
        }
      }
    }

    const isPass = (lx, lz) => lx >= 0 && lx < W && lz >= 0 && lz < H && roadType[lz * W + lx] > 0;
    const isWide = (lx, lz) => {
      if (lx > 0 && lz > 0 && isPass(lx - 1, lz) && isPass(lx, lz - 1) && isPass(lx - 1, lz - 1)) return true;
      if (lx < W - 1 && lz > 0 && isPass(lx + 1, lz) && isPass(lx, lz - 1) && isPass(lx + 1, lz - 1)) return true;
      if (lx > 0 && lz < H - 1 && isPass(lx - 1, lz) && isPass(lx, lz + 1) && isPass(lx - 1, lz + 1)) return true;
      if (lx < W - 1 && lz < H - 1 && isPass(lx + 1, lz) && isPass(lx, lz + 1) && isPass(lx + 1, lz + 1)) return true;
      return false;
    };

    for (let z = b.minZ; z <= b.maxZ; z++) {
      const lz = z - b.minZ;
      for (let x = b.minX; x <= b.maxX; x++) {
        const lx = x - b.minX;
        const i = lz * W + lx;
        const rt = roadType[i];
        if (rt !== 1 && rt !== 2) continue;
        let tier = rt === 2 ? 2 : 1;
        if (labelTier[i] > tier) tier = labelTier[i];
        if (tier < 3 && isWide(lx, lz)) tier = 3;
        result.set(coordKey(x, z), tier);
      }
    }
    return result;
  }

  function screenPt(cam, x, z, y) {
    if (!cam || typeof cam.screen !== 'function') return [x, z];
    return cam.screen.length >= 3 ? cam.screen(x, z, y || 0) : cam.screen(x, z);
  }

  function traceTile(ctx, cam, x, z, y) {
    const a = screenPt(cam, x - 0.5, z - 0.5, y);
    const b = screenPt(cam, x + 0.5, z - 0.5, y);
    const c = screenPt(cam, x + 0.5, z + 0.5, y);
    const d = screenPt(cam, x - 0.5, z + 0.5, y);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.lineTo(d[0], d[1]);
    ctx.closePath();
  }

  function traceEdge(ctx, cam, x1, z1, x2, z2, y) {
    const a = screenPt(cam, x1, z1, y);
    const b = screenPt(cam, x2, z2, y);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }

  function drawBadge(ctx, u, v, text, bg, fg, stroke) {
    ctx.font = 'bold 12px serif';
    const w = ctx.measureText(text).width / 2 + 8;
    ctx.fillStyle = bg || '#fff2d4e8';
    ctx.strokeStyle = stroke || '#795e40';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.rect(u - w, v - 10, w * 2, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg || '#352d22';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, u, v + 0.5);
  }

  function drawZonesLayer(ctx, cam, zonesObj, zoneDefs, scale) {
    const entries = zonesObj instanceof Map ? Array.from(zonesObj.entries()) : Object.entries(zonesObj);
    if (!entries.length) return;
    const byZone = new Map();
    const lookup = new Map();
    for (const [k, zid] of entries) {
      if (!zid || !zoneDefs[zid]) continue;
      const sep = k.indexOf(',');
      if (sep <= 0) continue;
      const x = Number(k.slice(0, sep));
      const z = Number(k.slice(sep + 1));
      if (!Number.isInteger(x) || !Number.isInteger(z)) continue;
      if (!byZone.has(zid)) byZone.set(zid, []);
      byZone.get(zid).push({ x, z, k });
      lookup.set(k, zid);
    }

    for (const [zid, cells] of byZone.entries()) {
      const def = zoneDefs[zid];
      // 填充合并成单次路径，减少绘图调用。
      ctx.beginPath();
      for (const cell of cells) traceTile(ctx, cam, cell.x, cell.z, 0.03);
      ctx.fillStyle = def.fill || (def.color + '48');
      ctx.fill();

      // 仅绘制区域外沿的虚线墨界。
      ctx.beginPath();
      for (const cell of cells) {
        const { x, z } = cell;
        if (lookup.get(coordKey(x, z - 1)) !== zid) traceEdge(ctx, cam, x - 0.5, z - 0.5, x + 0.5, z - 0.5, 0.04);
        if (lookup.get(coordKey(x + 1, z)) !== zid) traceEdge(ctx, cam, x + 0.5, z - 0.5, x + 0.5, z + 0.5, 0.04);
        if (lookup.get(coordKey(x, z + 1)) !== zid) traceEdge(ctx, cam, x - 0.5, z + 0.5, x + 0.5, z + 0.5, 0.04);
        if (lookup.get(coordKey(x - 1, z)) !== zid) traceEdge(ctx, cam, x - 0.5, z - 0.5, x - 0.5, z + 0.5, 0.04);
      }
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = Math.max(1.2, Math.min(2.6, scale * 0.14));
      ctx.strokeStyle = def.stroke || def.color;
      ctx.stroke();
      ctx.setLineDash([]);

      // 连通片中心绘制坊名徽章。
      if (scale >= 3.5) {
        const seen = new Set();
        for (const start of cells) {
          if (seen.has(start.k)) continue;
          const stack = [start];
          seen.add(start.k);
          let sx = 0, sz = 0, count = 0;
          while (stack.length) {
            const cur = stack.pop();
            sx += cur.x; sz += cur.z; count++;
            for (const [dx, dz] of DIRS4) {
              const nk = coordKey(cur.x + dx, cur.z + dz);
              if (!seen.has(nk) && lookup.get(nk) === zid) {
                seen.add(nk);
                stack.push({ x: cur.x + dx, z: cur.z + dz, k: nk });
              }
            }
          }
          if (count < 4 && scale < 10) continue;
          const [u, v] = screenPt(cam, sx / count, sz / count, 0.12);
          const label = scale >= 12 && count >= 9 ? def.name : def.short;
          drawBadge(ctx, u, v, label, '#fff4dde0', def.stroke || '#352d22', def.stroke || def.color);
        }
      }
    }
  }

  function drawRingContour(ctx, cam, ring, stroke, halo, label, scale) {
    if (!ring) return;
    const mask = ring.mask;
    const b = ring.bounds ? normBounds(ring.bounds) : null;
    ctx.beginPath();
    if (mask && b) {
      const W = b.maxX - b.minX + 1;
      const H = b.maxZ - b.minZ + 1;
      const has = (lx, lz) => lx >= 0 && lx < W && lz >= 0 && lz < H && mask[lz * W + lx] > 0;
      for (let lz = 0; lz < H; lz++) {
        for (let lx = 0; lx < W; lx++) {
          if (!mask[lz * W + lx]) continue;
          const x = b.minX + lx, z = b.minZ + lz;
          if (!has(lx, lz - 1)) traceEdge(ctx, cam, x - 0.5, z - 0.5, x + 0.5, z - 0.5, 0.08);
          if (!has(lx + 1, lz)) traceEdge(ctx, cam, x + 0.5, z - 0.5, x + 0.5, z + 0.5, 0.08);
          if (!has(lx, lz + 1)) traceEdge(ctx, cam, x - 0.5, z + 0.5, x + 0.5, z + 0.5, 0.08);
          if (!has(lx - 1, lz)) traceEdge(ctx, cam, x - 0.5, z - 0.5, x - 0.5, z + 0.5, 0.08);
        }
      }
    } else if (Array.isArray(ring.walls) && ring.walls.length) {
      for (const w of ring.walls) traceTile(ctx, cam, w.x, w.z, 0.08);
    } else {
      return;
    }

    ctx.lineWidth = Math.max(4, scale * 0.35);
    ctx.strokeStyle = halo || '#ffefc190';
    ctx.stroke();

    ctx.setLineDash([9, 5]);
    ctx.lineWidth = Math.max(1.8, Math.min(3.2, scale * 0.18));
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.setLineDash([]);

    if (label && b && scale >= 2.5) {
      const [u, v] = screenPt(cam, (b.minX + b.maxX) / 2, b.minZ - 0.8, 0.25);
      drawBadge(ctx, u, v, label, '#fff2d4e8', stroke, stroke);
    }
  }

  function drawProjectLayer(ctx, cam, project, turn, scale) {
    const cells = project?.cells;
    if (!Array.isArray(cells) || !cells.length) return;
    let sx = 0, sz = 0;
    ctx.beginPath();
    for (const c of cells) {
      traceTile(ctx, cam, c.x, c.z, 0.07);
      sx += c.x; sz += c.z;
    }
    ctx.fillStyle = '#e0603540';
    ctx.fill();
    ctx.lineWidth = Math.max(3, scale * 0.25);
    ctx.strokeStyle = '#ffefc195';
    ctx.stroke();
    ctx.setLineDash([8, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#aa3c24';
    ctx.stroke();
    ctx.setLineDash([]);

    const days = project.days || 1;
    const done = Number.isFinite(turn) && Number.isFinite(project.finish)
      ? Math.max(0, Math.min(days, days - (project.finish - turn + 1)))
      : Math.max(0, Math.min(days, Number.isFinite(turn) && Number.isFinite(project.start) ? turn - project.start : 0));
    const stageName = WALL_NAMES[project.stage] || '城防';
    const prefix = project.kind === 'wall' ? '筑城' : '扩筑';
    const text = Number.isFinite(turn) && Number.isFinite(project.finish)
      ? prefix + stageName + ' · 余 ' + Math.max(1, project.finish - turn + 1) + ' 日'
      : prefix + stageName + ' ' + done + '/' + days;
    const [u, v] = screenPt(cam, sx / cells.length, sz / cells.length, 0.35);
    drawBadge(ctx, u, v, text, '#fff2d4f0', '#8f2918', '#aa3c24');
  }

  function drawPreviewWalls(ctx, cam, preview, scale) {
    if (!preview) return;
    let walls = [], gates = [];
    if (Array.isArray(preview)) {
      for (const p of preview) {
        if (p?.kind === 'gate') gates.push(p);
        else if (p) walls.push(p);
      }
    } else {
      walls = Array.isArray(preview.walls) ? preview.walls : [];
      gates = Array.isArray(preview.gates) ? preview.gates : [];
    }
    if (walls.length) {
      ctx.beginPath();
      for (const w of walls) traceTile(ctx, cam, w.x, w.z, 0.06);
      ctx.fillStyle = '#b07d3c66';
      ctx.fill();
      ctx.setLineDash([5, 3]);
      ctx.lineWidth = Math.max(1.2, Math.min(2.4, scale * 0.14));
      ctx.strokeStyle = '#6e3b1e';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (gates.length) {
      ctx.beginPath();
      for (const g of gates) traceTile(ctx, cam, g.x, g.z, 0.09);
      ctx.fillStyle = '#b83e2688';
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, Math.min(3, scale * 0.18));
      ctx.strokeStyle = '#5c1a10';
      ctx.stroke();
    }
  }

  function drawZoneBrush(ctx, cam, brush, zoneDefs) {
    if (!brush) return;
    const { x1, z1, x2, z2, zoneId } = brush;
    if (!Number.isFinite(x1) || !Number.isFinite(z1) || !Number.isFinite(x2) || !Number.isFinite(z2)) return;
    const minX = Math.min(Math.round(x1), Math.round(x2));
    const maxX = Math.max(Math.round(x1), Math.round(x2));
    const minZ = Math.min(Math.round(z1), Math.round(z2));
    const maxZ = Math.max(Math.round(z1), Math.round(z2));
    const def = zoneId && zoneId !== 'clear' ? zoneDefs[zoneId] : null;
    ctx.beginPath();
    const corners = [
      screenPt(cam, minX - 0.5, minZ - 0.5, 0.05),
      screenPt(cam, maxX + 0.5, minZ - 0.5, 0.05),
      screenPt(cam, maxX + 0.5, maxZ + 0.5, 0.05),
      screenPt(cam, minX - 0.5, maxZ + 0.5, 0.05)
    ];
    ctx.moveTo(corners[0][0], corners[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i][0], corners[i][1]);
    ctx.closePath();
    ctx.fillStyle = def ? (def.fill || (def.color + '55')) : '#d9482e33';
    ctx.fill();
    ctx.setLineDash([7, 4]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = def ? (def.stroke || def.color) : '#9e2b1d';
    ctx.stroke();
    ctx.setLineDash([]);

    const w = maxX - minX + 1, d = maxZ - minZ + 1;
    const label = (def ? def.name : '清除划区') + ' ' + w + '×' + d + ' (' + (w * d) + ' 格)';
    const [u, v] = screenPt(cam, (minX + maxX) / 2, (minZ + maxZ) / 2, 0.2);
    drawBadge(ctx, u, v, label, '#fff4dde8', def ? (def.stroke || '#352d22') : '#8f2918', def ? (def.stroke || def.color) : '#9e2b1d');
  }

  function drawOverlay(ctx, cam, state, opts) {
    if (!ctx || !cam) return;
    const o = opts || {};
    const plan = state?.plan || state || {};
    const zoneDefs = getZoneDefs(o);
    const scale = typeof cam.scale === 'function' ? cam.scale() : 10;

    ctx.save();
    if ((o.showZones || o.zoneBrush) && plan.zones) {
      drawZonesLayer(ctx, cam, plan.zones, zoneDefs, scale);
    }
    if (o.showEnclosure && plan.enclosure) {
      const enc = plan.enclosure;
      if (enc.outer) {
        drawRingContour(ctx, cam, enc.outer, '#7a4c28', '#ffefc188', enc.inner ? '外郭' : '城垣', scale);
      }
      if (enc.inner) {
        drawRingContour(ctx, cam, enc.inner, '#1e5a50', '#dff4e895', '内城', scale);
      }
    }
    if (plan.project?.cells?.length) {
      drawProjectLayer(ctx, cam, plan.project, o.turn ?? state?.turn, scale);
    }
    if (o.previewWalls) {
      drawPreviewWalls(ctx, cam, o.previewWalls, scale);
    }
    if (o.zoneBrush) {
      drawZoneBrush(ctx, cam, o.zoneBrush, zoneDefs);
    }
    ctx.restore();
  }

  root.CountyCityOverlay = Object.freeze({
    detectBlocks,
    wallTopology,
    roadHierarchy,
    drawOverlay
  });
})(globalThis);
