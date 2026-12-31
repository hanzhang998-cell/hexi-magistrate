// 河西守令 · 舆图十层专题与实景卷签。只读账簿与地籍，不改写存档数据。
(function (root) {
  'use strict';

  const LAYERS = Object.freeze([
    Object.freeze({ id: 'population', name: '人口', desc: '宅院入住率、老坊与三村密度、待安置' }),
    Object.freeze({ id: 'landvalue',  name: '地价', desc: '逐格地价热力、七类地权、高溢价街口' }),
    Object.freeze({ id: 'employment', name: '就业', desc: '工场在岗与空额、津贴、通勤步程' }),
    Object.freeze({ id: 'education',  name: '教育', desc: '学堂位置、学额占用、通学圈与学成' }),
    Object.freeze({ id: 'water',      name: '水利', desc: '河渠通断、闸门开关、井灌与田得水比' }),
    Object.freeze({ id: 'security',   name: '治安', desc: '衙署鼓楼军堡巡防圈、待审案发地' }),
    Object.freeze({ id: 'commerce',   name: '商业', desc: '商铺大市客流、官民产、在途商队' }),
    Object.freeze({ id: 'hazard',     name: '灾害', desc: '汛淹风险、盐碱地力、旱情疫病与医馆' }),
    Object.freeze({ id: 'military',   name: '军事', desc: '城墙等级、内外城闭环、高台与军田' }),
    Object.freeze({ id: 'transport',  name: '交通', desc: '驿道石街土巷、桥梁、跨村通行圈' })
  ]);

  const TODS = Object.freeze([
    Object.freeze({ id: 'day',   label: '晴昼' }),
    Object.freeze({ id: 'dusk',  label: '夕照' }),
    Object.freeze({ id: 'night', label: '夜灯' }),
    Object.freeze({ id: 'auto',  label: '流转' })
  ]);

  const LAYER_MAP = new Map(LAYERS.map(l => [l.id, l]));

  const FIELD_COORDS = [
    [9,43],[50,47],[56,47],[63,47],[54,9],[62,9],[54,18],[62,18],
    [9,-40],[16,-40],[24,-40],[9,-33],[16,-33],[24,-33],[47,27],[55,27],[62,27]
  ];
  const AREA_LABELS = { willow: '柳湾', bridge: '桥头', other: '东渠沿岸' };
  const VILLAGES = {
    willow: { name: '柳湾村', x: 17, z: 47, area: 'willow' },
    bridge: { name: '桥头村', x: 49, z: -12, area: 'bridge' },
    spring: { name: '榆泉村', x: -43, z: -28, area: '' },
    city:   { name: '县城老坊', x: 0, z: 0, area: '' }
  };
  const CROPS = { wheat: '麦', millet: '粟', bean: '豆' };
  const WEATHER_NAMES = { clear: '天晴', dry: '春旱', sand: '风沙', flood: '东岸汛灾', plague: '夏疫', frost: '早霜' };
  const TENURE_LIST = ['wild', 'public', 'family', 'trade', 'estate', 'army', 'temple'];
  const TENURE_NAMES = { wild: '荒地', public: '官田', family: '民田', trade: '商地', estate: '庄田', army: '军田', temple: '寺田' };
  const TENURE_PRICE = { wild: 1, public: 2, family: 3, trade: 5, estate: 4, army: 5, temple: 4 };
  const TENURE_INDEX = Object.fromEntries(TENURE_LIST.map((k, i) => [k, i]));
  const TOOL_NAMES = {
    road: '石板路', canal: '引水渠', bridge: '木桥', wall: '夯土墙', gate: '城门楼',
    house: '民居', shop: '商铺', farm: '农田', tree: '胡杨', well: '水井',
    clinic: '医馆', school: '乡学', workshop: '工坊', watch: '鼓楼', granary: '义仓',
    post: '驿站', guild: '行会馆', bazaar: '西域大市', academy: '州学', depot: '转运仓',
    court: '府衙', inspect: '巡察院', customs: '互市关', fort: '都护军堡',
    yamen: '衙署', temple: '寺院', inn: '客栈', stall: '布摊', mill: '水磨',
    store: '仓场', camp: '军营', hut: '村舍', tent: '军帐', ruin: '废墟', rock: '荒石',
    pond: '水塘', river: '祁连河', field: '农田', pasture: '牧场'
  };
  const WORKPLACE_CAP = {
    shop: 5, stall: 3, inn: 10, mill: 8, store: 8, temple: 5, yamen: 8, camp: 10,
    farm: 3, well: 2, workshop: 12, clinic: 5, school: 5, watch: 3, granary: 6,
    post: 7, guild: 9, bazaar: 15, academy: 8, depot: 10, court: 10, inspect: 6,
    customs: 9, fort: 12
  };
  const WORKPLACE_BONUS = {
    shop: 30, stall: 23, inn: 30, mill: 34, store: 25, temple: 23, yamen: 33, camp: 32,
    farm: 22, well: 22, workshop: 40, clinic: 39, school: 38, watch: 28, granary: 26,
    post: 31, guild: 35, bazaar: 39, academy: 43, depot: 36, court: 39, inspect: 36,
    customs: 37, fort: 38
  };
  const WALL_TIERS = ['无墙', '木栅', '夯土', '包砖'];
  const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const EMPTY_ARR = Object.freeze([]);
  const CACHE_LIMIT = 24;
  const cache = new Map();

  // E2 淡墨色阶（低值宣纸淡米 -> 高值各主题墨彩）
  const RAMPS = {
    population: ['#f0e4ca', '#b8c49e', '#cfa155', '#bd613c', '#8f2e20'],
    landvalue:  ['#efe5cf', '#c9d4b0', '#d9bf74', '#c98842', '#a8442a'],
    employment: ['#ebe2cc', '#a9c4b8', '#689a8f', '#3d746a', '#214d43'],
    education:  ['#f0e6d0', '#b7ccd0', '#79a0ab', '#487687', '#264d5c'],
    water:      ['#c9a074', '#d8cfa6', '#8db8a8', '#4d8a86', '#255d63'],
    security:   ['#cf8e69', '#e5dbc2', '#a8be9f', '#608c73', '#274f40'],
    commerce:   ['#efe5cf', '#e3c782', '#d29c4c', '#b96934', '#943524'],
    hazard:     ['#b6ccb5', '#e6d39c', '#d59a4f', '#b24b31', '#7d2219'],
    military:   ['#ece0c8', '#b0bda2', '#9b8356', '#4a645e', '#8f3123'],
    transport:  ['#cab098', '#e6d6b5', '#b3c49d', '#58897e', '#9c3827']
  };

  const clamp01 = n => (n > 1 ? 1 : n < 0 ? 0 : Number.isFinite(n) ? n : 0);
  const esc = str => String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const coordLabel = (x, z) => {
    const rx = Math.round(x), rz = Math.round(z);
    return (rx < 0 ? '西' : '东') + Math.abs(rx) + ' ' + (rz < 0 ? '北' : '南') + Math.abs(rz);
  };
  const fieldArea = id => (id <= 4 ? 'willow' : id <= 8 ? 'bridge' : 'other');
  const toolName = k => root.CountyBuild?.tools?.[k]?.name || TOOL_NAMES[k] || k || '地块';

  function pickRamp(ramp, v) {
    const n = ramp.length;
    if (v <= 0) return ramp[0];
    if (v >= 1) return ramp[n - 1];
    return ramp[Math.min(n - 1, Math.floor(v * n))];
  }

  function normBounds(bounds) {
    if (bounds && Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX) &&
        Number.isFinite(bounds.minZ) && Number.isFinite(bounds.maxZ)) {
      const minX = Math.floor(bounds.minX), maxX = Math.floor(bounds.maxX);
      const minZ = Math.floor(bounds.minZ), maxZ = Math.floor(bounds.maxZ);
      return { minX, maxX, minZ, maxZ, w: maxX - minX + 1, h: maxZ - minZ + 1 };
    }
    if (bounds && Number.isFinite(bounds.xMin) && Number.isFinite(bounds.xMax) &&
        Number.isFinite(bounds.zMin) && Number.isFinite(bounds.zMax)) {
      const minX = Math.floor(bounds.xMin), maxX = Math.floor(bounds.xMax);
      const minZ = Math.floor(bounds.zMin), maxZ = Math.floor(bounds.zMax);
      return { minX, maxX, minZ, maxZ, w: maxX - minX + 1, h: maxZ - minZ + 1 };
    }
    if (bounds && Number.isFinite(bounds.halfX) && Number.isFinite(bounds.halfZ)) {
      const hx = Math.floor(bounds.halfX), hz = Math.floor(bounds.halfZ);
      return { minX: -hx, maxX: hx, minZ: -hz, maxZ: hz, w: hx * 2 + 1, h: hz * 2 + 1 };
    }
    const hVal = bounds && Number.isFinite(bounds.h) ? bounds.h : bounds?.d;
    if (bounds && Number.isFinite(bounds.w) && Number.isFinite(hVal)) {
      const halfW = Math.floor(bounds.w / 2), halfH = Math.floor(hVal / 2);
      const minX = -halfW, maxX = minX + Math.floor(bounds.w) - 1;
      const minZ = -halfH, maxZ = minZ + Math.floor(hVal) - 1;
      return { minX, maxX, minZ, maxZ, w: maxX - minX + 1, h: maxZ - minZ + 1 };
    }
    return { minX: -68, maxX: 68, minZ: -55, maxZ: 55, w: 137, h: 111 };
  }

  function getItems(model) {
    if (!model) return EMPTY_ARR;
    if (typeof model.items === 'function') {
      try { return model.items() || EMPTY_ARR; } catch { return EMPTY_ARR; }
    }
    return Array.isArray(model) ? model : EMPTY_ARR;
  }

  function getGround(ground, x, z) {
    if (!ground) return null;
    try {
      if (typeof ground === 'function') return ground(x, z) || null;
      if (typeof ground.kind === 'function') return ground.kind(x, z) || null;
      if (typeof ground.at === 'function') return ground.at(x, z)?.kind || null;
    } catch { /* ignore out-of-bounds ground lookups */ }
    return null;
  }

  function groundFn(ground) {
    if (typeof ground === 'function') return ground;
    return (x, z) => getGround(ground, x, z);
  }

  function hashItems(items) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it) continue;
      const s = it.tool || '';
      for (let j = 0; j < s.length; j++) {
        h ^= s.charCodeAt(j);
        h = Math.imul(h, 16777619) >>> 0;
      }
      h ^= ((it.x | 0) * 73856093) ^ ((it.z | 0) * 19349663) ^ ((it.w | 0) << 8) ^ ((it.d | 0) << 4) ^ (it.rotation | 0) ^ ((it.level | 0) << 12) ^ ((it.under?.length | 0) << 16);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36);
  }

  function cacheKey(layerId, b, s, items, ground) {
    const boundsKey = b.minX + ',' + b.maxX + ',' + b.minZ + ',' + b.maxZ;
    const map = s?.map || ground?.countyMap?.config || ground?.mapLayout?.config;
    const mapId = map
      ? [map.biome, map.seed, map.size, map.walled ? 1 : 0, map.ink === true ? 1 : 0].join(':')
      : s?.frontier
        ? [s.frontier.site, s.frontier.seed].join(':')
        : 'v1';
    const itemsLen = items.length;
    const itemsSig = hashItems(items);
    const turn = s?.turn ?? 0;
    const day = s?.day ?? 0;
    const zoneCount = Array.isArray(s?.plan?.zones) ? s.plan.zones.length
      : (s?.plan?.zones && typeof s.plan.zones === 'object' ? Object.keys(s.plan.zones).length : 0);
    const wallLevelsLen = s?.plan?.wallLevels && typeof s.plan.wallLevels === 'object' ? Object.keys(s.plan.wallLevels).length : 0;
    const zoneRev = (s?.plan?.zoneRev ?? s?.plan?.rev ?? s?.plan?.revision ?? 0) + ':' +
      zoneCount + ':' +
      (s?.plan?.cleared || ground?.countyMap?.cleared || ground?.mapLayout?.cleared || []).join(',') + ':' +
      wallLevelsLen + ':' +
      (s?.growth?.rev ?? s?.growth?.revision ?? 0) + ':' +
      (s?.borough?.revision ?? 0) + ':' +
      (s?.tenure?.history?.length ?? 0) + ':' +
      (ground?.revision ?? 0);
    const weather = s?.watershed?.weather ?? (s?.drought ? 'dry' : 'clear');
    const wallRev = (s?.city?.tier ?? 0) + ':' + (s?.frontier?.stage ?? 0) + ':' +
      (s?.frontier?.ring ?? 0) + ':' + (s?.walls?.rev ?? s?.wallRev ?? 0) + ':' +
      (s?.defense ?? 0) + ':' + (s?.border?.roster?.length ?? 0) + ':' +
      (s?.education?.policy ?? '') + ':' + (s?.education?.aid ? 1 : 0) + ':' +
      (s?.watershed?.bank ? 1 : 0) + ':' + (s?.watershed?.priority ?? 0) + ':' +
      (s?.watershed?.pump ? s.watershed.pump.field + '@' + s.watershed.pump.end : 0) + ':' +
      (s?.watershed?.regions ? (s.watershed.regions.willow?.open ? 1 : 0) + '' + (s.watershed.regions.bridge?.open ? 1 : 0) + '' + (s.watershed.regions.other?.open ? 1 : 0) : '') + ':' +
      (s?.living?.houses?.length ?? 0) + ':' + (s?.living?.waiting?.length ?? 0) + ':' +
      (s?.justice?.cases?.length ?? 0) + ':' + (s?.market?.caravans?.length ?? 0);
    // 同日转雇或转学不一定改变总数。按场所核对名额，不必每帧遍历所有住户。
    const seats = layerId === 'employment' ? s?.employment?.sites
      : layerId === 'education' ? s?.education?.schools : null;
    const occupancy = seats?.map(v => [v.key, v.x, v.z, v.ids?.length, v.capacity,
      v.open !== false && v.active !== false ? 1 : 0, v.bonus].join(',')).join(';');
    return [layerId, mapId, boundsKey, itemsLen, itemsSig, turn, day, zoneRev, weather, wallRev, occupancy].join('|');
  }

  function clearCache() {
    cache.clear();
  }

  function cellIndex(b, x, z) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return -1;
    return (z - b.minZ) * b.w + (x - b.minX);
  }

  function buildContextMaps(b, s, items, ground) {
    const N = b.w * b.h;
    const baseKind = new Array(N);
    const toolGrid = new Array(N);
    const itemRef = new Array(N);
    const gfn = groundFn(ground);
    for (let z = b.minZ; z <= b.maxZ; z++) {
      const row = (z - b.minZ) * b.w;
      for (let x = b.minX; x <= b.maxX; x++) {
        baseKind[row + (x - b.minX)] = gfn(x, z);
      }
    }
    const itemsByTool = Object.create(null);
    for (const it of items) {
      if (!it || !it.tool) continue;
      (itemsByTool[it.tool] ||= []).push(it);
      const hw = ((it.w || 1) - 1) / 2, hd = ((it.d || 1) - 1) / 2;
      for (let z = Math.floor(it.z - hd); z <= Math.ceil(it.z + hd); z++) {
        if (z < b.minZ || z > b.maxZ) continue;
        const row = (z - b.minZ) * b.w;
        for (let x = Math.floor(it.x - hw); x <= Math.ceil(it.x + hw); x++) {
          if (x < b.minX || x > b.maxX) continue;
          const idx = row + (x - b.minX);
          toolGrid[idx] = it.tool;
          itemRef[idx] = it;
        }
      }
    }
    return { N, baseKind, toolGrid, itemRef, itemsByTool, gfn };
  }

  function safeRegister(s) {
    if (!s || !root.ReignEconomy?.register) return null;
    try { return root.ReignEconomy.register(s) || null; } catch { return null; }
  }

  function safeTenureCell(s, x, z) {
    if (!s?.tenure || !root.ReignTenure?.cell) return null;
    try { return root.ReignTenure.cell(s, x, z) || null; } catch { return null; }
  }

  function safeNetwork(s, items, gfn) {
    if (s?.watershed?.network?.cells) return s.watershed.network;
    if (root.ReignWatershed?.network) {
      try { return root.ReignWatershed.network(items, gfn); } catch { /* fallback */ }
    }
    // 独立离线渠网连通分析（自由营造或旧存档无 watershed 时可用）
    const lines = new Map(), queue = [], found = new Set(), fed = new Set();
    const k = (x, z) => z * 400 + x;
    for (const p of items) {
      if (p.tool === 'canal') lines.set(k(p.x, p.z), p);
      else if (p.tool === 'bridge') {
        for (const u of p.under || []) if (u.tool === 'canal') lines.set(k(u.x, u.z), u);
      }
    }
    const visit = p => {
      const id = k(p.x, p.z);
      if (!found.has(id)) { found.add(id); queue.push(p); }
    };
    for (const p of lines.values()) {
      if (DIRS4.some(([dx, dz]) => { const g = gfn(p.x + dx, p.z + dz); return g === 'canal' || g === 'river'; })) {
        visit(p);
      }
    }
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      for (const [dx, dz] of DIRS4) {
        const nx = p.x + dx, nz = p.z + dz;
        const next = lines.get(k(nx, nz));
        if (next) visit(next);
        if (gfn(nx, nz) === 'field') {
          let best = 1, bd = Infinity;
          for (let f = 0; f < FIELD_COORDS.length; f++) {
            const [fx, fz] = FIELD_COORDS[f], d = (nx - fx) ** 2 + (nz - fz) ** 2;
            if (d < bd) { bd = d; best = f + 1; }
          }
          fed.add(best);
        }
      }
    }
    return {
      length: lines.size,
      connected: queue.length,
      fields: [...fed].sort((a, b) => a - b),
      cells: Array.from(lines.values(), p => [p.x, p.z, found.has(k(p.x, p.z))])
    };
  }

  function nearestFieldId(x, z) {
    let best = 0, bd = 36;
    for (let i = 0; i < FIELD_COORDS.length; i++) {
      const [fx, fz] = FIELD_COORDS[i];
      const d = (x - fx) ** 2 + (z - fz) ** 2;
      if (d < bd) { bd = d; best = i + 1; }
    }
    return best;
  }

  function stampRadius(cells, values, b, cx, cz, r, peak, mode = 'max') {
    const r2 = r * r;
    const x0 = Math.max(b.minX, Math.floor(cx - r)), x1 = Math.min(b.maxX, Math.ceil(cx + r));
    const z0 = Math.max(b.minZ, Math.floor(cz - r)), z1 = Math.min(b.maxZ, Math.ceil(cz + r));
    for (let z = z0; z <= z1; z++) {
      const dz = z - cz, row = (z - b.minZ) * b.w;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx, d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        const fall = 1 - Math.sqrt(d2) / r;
        const v = peak * (0.28 + 0.72 * fall);
        const idx = row + (x - b.minX);
        if (mode === 'add') {
          cells[idx] = Math.min(1, cells[idx] + v);
          values[idx] += v;
        } else {
          if (v > cells[idx]) cells[idx] = Math.min(1, v);
          if (v > values[idx]) values[idx] = v;
        }
      }
    }
  }

  function findGroundClusters(b, baseKind, targetKinds, mergeDist = 3) {
    const found = [], seen = new Set();
    const want = new Set(targetKinds);
    for (let z = b.minZ; z <= b.maxZ; z++) {
      const row = (z - b.minZ) * b.w;
      for (let x = b.minX; x <= b.maxX; x++) {
        const k = baseKind[row + (x - b.minX)];
        if (!want.has(k)) continue;
        const id = row + (x - b.minX);
        if (seen.has(id)) continue;
        let sx = 0, sz = 0, count = 0;
        const q = [[x, z]];
        seen.add(id);
        for (let i = 0; i < q.length; i++) {
          const [cx, cz] = q[i];
          sx += cx; sz += cz; count++;
          for (const [dx, dz] of DIRS4) {
            const nx = cx + dx, nz = cz + dz;
            const ni = cellIndex(b, nx, nz);
            if (ni >= 0 && !seen.has(ni) && baseKind[ni] === k) {
              seen.add(ni); q.push([nx, nz]);
            }
          }
        }
        const mx = Math.round(sx / count), mz = Math.round(sz / count);
        if (mergeDist <= 0 || !found.some(f => f.kind === k && Math.hypot(f.x - mx, f.z - mz) <= mergeDist)) {
          found.push({ kind: k, x: mx, z: mz, count });
        }
      }
    }
    return found;
  }

  function computeLayerData(layerId, s, items, ground, b) {
    const ctx = buildContextMaps(b, s, items, ground);
    const { N, baseKind, toolGrid, itemRef, itemsByTool, gfn } = ctx;
    const cells = new Float32Array(N);
    const values = new Float32Array(N);
    const codes = new Uint8Array(N);
    const aux = new Uint16Array(N);
    const markers = [];
    const rings = [];
    const lines = [];
    let legend = [];
    let summary = '';
    let metaExtra = null;

    if (layerId === 'population') {
      const houses = s?.living?.houses || [];
      const builtHouses = itemsByTool.house || [];
      const waiting = s?.living?.waiting?.length || 0;
      const people = s?.living?.people || [];
      const vRows = s?.villages?.rows || [];
      const vHomes = s?.villages?.homes || VILLAGES;
      const houseMap = new Map();
      for (const h of houses) houseMap.set(h.x + ',' + h.z, h);

      for (let i = 0; i < N; i++) {
        const g = baseKind[i], t = toolGrid[i];
        if (t === 'house') {
          const it = itemRef[i];
          const rec = houseMap.get(it.x + ',' + it.z);
          if (rec) {
            const cap = rec.capacity || 8;
            const occ = rec.ids?.length || 0;
            cells[i] = clamp01(0.25 + (occ / cap) * 0.75);
            values[i] = occ;
            aux[i] = cap;
            codes[i] = 2;
          } else {
            cells[i] = 0.52; values[i] = 8; aux[i] = 8; codes[i] = 2;
          }
        } else if (g === 'house' || g === 'hut' || g === 'tent') {
          cells[i] = g === 'house' ? 0.55 : g === 'hut' ? 0.38 : 0.3;
          values[i] = g === 'house' ? 6 : 3;
          codes[i] = 1;
        }
      }
      // 老坊与三村密度晕染
      const vCounts = Object.create(null);
      for (const r of vRows) vCounts[r.home] = (vCounts[r.home] || 0) + 1;
      for (const [id, vh] of Object.entries(vHomes)) {
        const count = vCounts[id] || (id === 'city' ? (s?.living?.old || 40) : id === 'willow' ? 24 : id === 'bridge' ? 42 : id === 'spring' ? 54 : 8);
        const rad = id === 'city' ? 17 : 12;
        stampRadius(cells, values, b, vh.x, vh.z, rad, Math.min(0.82, 0.25 + count / 90), 'max');
        rings.push({ x: vh.x, z: vh.z, r: rad, color: id === 'city' ? '#9c3827' : '#94643c', label: vh.name });
        markers.push({
          x: vh.x, z: vh.z, label: vh.name,
          sub: count + '户',
          color: count > 50 ? '#8f2e20' : '#283b36'
        });
      }
      if (waiting > 0) {
        markers.push({ x: 0, z: 14, label: '待安置', sub: waiting + '户', color: '#9c3827' });
      }
      for (const h of builtHouses) {
        const rec = houseMap.get(h.x + ',' + h.z);
        if (rec && (rec.ids?.length || 0) >= (rec.capacity || 8)) {
          stampRadius(cells, values, b, h.x, h.z, 5, 0.92, 'max');
        }
      }
      const totalCap = builtHouses.reduce((a, h) => a + (houseMap.get(h.x + ',' + h.z)?.capacity || 8), 0);
      const totalHomes = s?.homes ?? (people.length + (s?.families?.length || 0));
      summary = s ? ('总户 ' + totalHomes + ' · 新宅 ' + builtHouses.length + ' 座 · 待安置 ' + waiting + ' 户')
        : ('自建民居 ' + builtHouses.length + ' 座 · 估容 ' + totalCap + ' 户');
      legend = [
        { color: RAMPS.population[0], label: '空旷' },
        { color: RAMPS.population[1], label: '村落疏居' },
        { color: RAMPS.population[2], label: '老坊常住' },
        { color: RAMPS.population[3], label: '宅院高密' },
        { color: RAMPS.population[4], label: '满额/待安置' }
      ];
    } else if (layerId === 'landvalue') {
      const evalBounds = { x: Math.max(Math.abs(b.minX), Math.abs(b.maxX)), z: Math.max(Math.abs(b.minZ), Math.abs(b.maxZ)) };
      const growthField = (typeof root.ReignGrowth?.evaluateGrid === 'function' && s)
        ? (() => { try { return root.ReignGrowth.evaluateGrid(s, { items: () => items }, gfn, evalBounds); } catch { return null; } })()
        : null;
      const planZone = typeof root.ReignPlan?.zoneAt === 'function' && s
        ? (x, z) => { try { return root.ReignPlan.zoneAt(s, x, z); } catch { return ''; } }
        : null;

      // 预收集高溢价设施位置，避免逐格遍历全部建筑
      const boosters = [];
      for (const it of items) {
        const wt = it.tool === 'bazaar' ? 3.5 : it.tool === 'shop' || it.tool === 'guild' ? 2.4
          : it.tool === 'academy' || it.tool === 'court' || it.tool === 'post' ? 2.1
          : it.tool === 'school' || it.tool === 'clinic' || it.tool === 'well' || it.tool === 'gate' ? 1.4
          : it.tool === 'road' || it.tool === 'bridge' ? 0.6 : 0;
        if (wt > 0) boosters.push([it.x, it.z, wt, it.tool === 'road' ? 4 : 10]);
      }
      const roadHot = new Float32Array(N);
      for (const [bx, bz, wt, rad] of boosters) {
        if (wt < 1) {
          const idx = cellIndex(b, bx, bz);
          if (idx >= 0) roadHot[idx] += 1.2;
          continue;
        }
        const r2 = rad * rad;
        for (let z = Math.max(b.minZ, Math.floor(bz - rad)); z <= Math.min(b.maxZ, Math.ceil(bz + rad)); z++) {
          const row = (z - b.minZ) * b.w, dz = z - bz;
          for (let x = Math.max(b.minX, Math.floor(bx - rad)); x <= Math.min(b.maxX, Math.ceil(bx + rad)); x++) {
            const dx = x - bx, d2 = dx * dx + dz * dz;
            if (d2 <= r2) roadHot[row + (x - b.minX)] += wt * (1 - Math.sqrt(d2) / rad);
          }
        }
      }

      let maxVal = 0, sumVal = 0, peakX = 4, peakZ = 8;
      for (let z = b.minZ; z <= b.maxZ; z++) {
        const row = (z - b.minZ) * b.w;
        for (let x = b.minX; x <= b.maxX; x++) {
          const i = row + (x - b.minX);
          const g = baseKind[i], t = toolGrid[i];
          const tc = safeTenureCell(s, x, z);
          const tKind = tc?.kind || (g === 'shop' || g === 'stall' || t === 'shop' || t === 'bazaar' ? 'trade'
            : g === 'temple' ? 'temple' : g === 'camp' || t === 'fort' ? 'army'
            : g === 'field' || g === 'house' || t === 'house' || t === 'farm' ? 'family'
            : g === 'road' || g === 'yamen' || g === 'wall' || g === 'gate' || g === 'store' ? 'public' : 'wild');
          codes[i] = TENURE_INDEX[tKind] ?? 0;
          let price = TENURE_PRICE[tKind] || 1;
          // 临近县城中心十字街口溢价
          const distCenter = Math.hypot(x, z);
          if (distCenter < 22) price += (1 - distCenter / 22) * 2.2;
          if (g === 'road' || g === 'bridge' || g === 'gate' || t === 'road' || t === 'bridge') price += 0.9;
          if (g === 'river' || g === 'canal' || t === 'canal') price += 0.6;
          if (planZone && planZone(x, z)) price += 0.8;
          price += Math.min(4.5, roadHot[i]);
          if (growthField) {
            if (typeof growthField.landValue === 'function') {
              const lv = growthField.landValue(x, z);
              if (Number.isFinite(lv) && lv > 0) price = Math.max(price, lv);
            } else if (Number.isFinite(growthField[i])) {
              price = Math.max(price, 1 + growthField[i] * 9);
            }
          }
          price = Math.round(price * 10) / 10;
          values[i] = price;
          cells[i] = clamp01((price - 1) / 9);
          sumVal += price;
          if (price > maxVal && g !== 'river') { maxVal = price; peakX = x; peakZ = z; }
        }
      }
      markers.push({ x: peakX, z: peakZ, label: '高溢价街口', sub: maxVal.toFixed(1) + '两', color: '#9c3827' });
      for (const bz of (itemsByTool.bazaar || []).slice(0, 2)) {
        markers.push({ x: bz.x, z: bz.z, label: '西域大市', sub: '商地溢价', color: '#a8442a' });
      }
      const avg = (sumVal / N).toFixed(1);
      summary = '全境均价 ' + avg + ' 两 · 峰值 ' + maxVal.toFixed(1) + ' 两' + (s?.tenure ? ' · 七类地权在册' : ' · 估价参考');
      legend = [
        { color: RAMPS.landvalue[0], label: '荒地 1两' },
        { color: RAMPS.landvalue[1], label: '官/民田 2-3两' },
        { color: RAMPS.landvalue[2], label: '庄/寺田 4两' },
        { color: RAMPS.landvalue[3], label: '商/军地 5-7两' },
        { color: RAMPS.landvalue[4], label: '高溢价 8两+' }
      ];
    } else if (layerId === 'employment') {
      const emp = s?.employment;
      const sites = [];
      if (Array.isArray(emp?.sites) && emp.sites.length) {
        for (const st of emp.sites) {
          sites.push({
            x: st.x, z: st.z, tool: st.tool, name: st.name || toolName(st.tool),
            cap: st.capacity || WORKPLACE_CAP[st.tool] || 4,
            bonus: st.bonus ?? WORKPLACE_BONUS[st.tool] ?? 25,
            fill: st.ids?.length || 0,
            open: st.open !== false,
            built: !!st.built
          });
        }
      } else {
        for (const it of items) {
          if (Object.hasOwn(WORKPLACE_CAP, it.tool)) {
            sites.push({
              x: it.x, z: it.z, tool: it.tool, name: toolName(it.tool),
              cap: WORKPLACE_CAP[it.tool], bonus: WORKPLACE_BONUS[it.tool] || 25,
              fill: 0, open: true, built: true
            });
          }
        }
        const baseClusters = findGroundClusters(b, baseKind, ['shop', 'stall', 'inn', 'mill', 'store', 'yamen', 'camp', 'temple'], 4);
        for (const c of baseClusters) {
          sites.push({
            x: c.x, z: c.z, tool: c.kind, name: toolName(c.kind),
            cap: WORKPLACE_CAP[c.kind] || 4, bonus: WORKPLACE_BONUS[c.kind] || 25,
            fill: 0, open: true, built: false
          });
        }
      }

      let totalCap = 0, totalFill = 0;
      for (const st of sites) {
        if (st.open) totalCap += st.cap;
        const fill = st.fill || 0;
        totalFill += fill;
        const heat = st.open ? clamp01(0.28 + (st.bonus - 20) / 30) : 0.16;
        stampRadius(cells, values, b, st.x, st.z, 12, heat, 'max');
        const idx = cellIndex(b, st.x, st.z);
        if (idx >= 0) { aux[idx] = st.cap; codes[idx] = Math.min(255, st.bonus); }
        if (st.built || ['yamen', 'camp', 'mill', 'inn'].includes(st.tool)) {
          const vac = Math.max(0, st.cap - fill);
          markers.push({
            x: st.x, z: st.z, label: st.name,
            sub: !st.open ? '停运' : emp ? (fill + '/' + st.cap + (vac ? ' 空' + vac : ' 满')) : ('额' + st.cap + ' · ' + st.bonus + '分'),
            color: !st.open ? '#9c3827' : vac > 0 ? '#94643c' : '#214d43'
          });
          if (st.cap >= 7 && st.open) rings.push({ x: st.x, z: st.z, r: 12, color: '#3d746a', label: '通勤圈' });
        }
      }
      // 住宅至主要工场通勤示意线（最多 6 条）
      const hubs = sites.filter(st => st.cap >= 7 && st.open).slice(0, 3);
      for (const h of (s?.living?.houses || itemsByTool.house || []).slice(0, 6)) {
        if (!hubs.length) break;
        let best = hubs[0], bd = Infinity;
        for (const hb of hubs) {
          const d = Math.hypot(h.x - hb.x, h.z - hb.z);
          if (d < bd) { bd = d; best = hb; }
        }
        if (bd > 2 && bd < 48) lines.push({ pts: [[h.x, h.z], [best.x, best.z]], color: '#3d746a', dash: [4, 4], width: 1.4 });
      }
      const slotTotal = emp?.slots ?? totalCap;
      summary = emp ? ('在岗 ' + (emp.employed ?? totalFill) + ' / ' + slotTotal + ' 席 · 工场 ' + sites.length + ' 处')
        : ('可设工位 ' + totalCap + ' 席 · 工场与旧肆 ' + sites.length + ' 处');
      legend = [
        { color: RAMPS.employment[0], label: '无工场' },
        { color: RAMPS.employment[1], label: '通勤外围' },
        { color: RAMPS.employment[2], label: '常业街坊' },
        { color: RAMPS.employment[3], label: '津贴优厚' },
        { color: RAMPS.employment[4], label: '高薪工坊/大市' }
      ];
    } else if (layerId === 'education') {
      const edu = s?.education;
      const schools = edu?.schools || [];
      const nightSchools = s?.villages?.schools || [];
      let totalSeats = 0, usedSeats = 0;

      const list = schools.length ? schools.map(sc => ({
        x: sc.x ?? 0, z: sc.z ?? 0, name: sc.name, kind: sc.kind,
        cap: sc.capacity || 8, used: sc.ids?.length || 0, active: sc.active !== false
      })) : [{ x: 0, z: -2, name: '老坊蒙塾', kind: 'basic', cap: 6, used: 0, active: true }];

      if (!schools.length) {
        for (const t of ['school', 'academy', 'workshop', 'guild']) {
          for (const it of itemsByTool[t] || []) {
            list.push({
              x: it.x, z: it.z, name: toolName(t), kind: t,
              cap: t === 'academy' ? 16 : t === 'school' ? 12 : t === 'guild' ? 6 : 4, used: 0, active: true
            });
          }
        }
      }
      for (const ns of nightSchools) {
        if (!list.some(l => l.x === ns.x && l.z === ns.z)) {
          list.push({ x: ns.x, z: ns.z, name: ns.name, kind: ns.tool, cap: 6, used: 0, active: true });
        }
      }

      for (const sc of list) {
        const rad = sc.kind === 'academy' ? 24 : sc.kind === 'school' ? 16 : 11;
        const intensity = sc.active ? clamp01(0.45 + (sc.cap ? sc.used / sc.cap : 0) * 0.5) : 0.25;
        stampRadius(cells, values, b, sc.x, sc.z, rad, intensity, 'max');
        totalSeats += sc.cap; usedSeats += sc.used;
        rings.push({ x: sc.x, z: sc.z, r: rad, color: sc.active ? '#264d5c' : '#94643c', label: sc.name });
        markers.push({
          x: sc.x, z: sc.z, label: sc.name,
          sub: (sc.active ? (sc.used + '/' + sc.cap) : '待拨款'),
          color: sc.active ? '#264d5c' : '#9c3827'
        });
        const idx = cellIndex(b, sc.x, sc.z);
        if (idx >= 0) { codes[idx] = sc.active ? 2 : 1; aux[idx] = sc.cap; }
      }
      const grads = edu?.graduates ?? 0;
      summary = s ? ('学堂 ' + list.length + ' 所 · 在读 ' + usedSeats + '/' + totalSeats + ' · 学成 ' + grads + ' 人')
        : ('蒙塾与新校 ' + list.length + ' 所 · 可纳学额 ' + totalSeats + ' 席');
      legend = [
        { color: RAMPS.education[0], label: '通学圈外' },
        { color: RAMPS.education[1], label: '蒙塾/工坊带徒' },
        { color: RAMPS.education[2], label: '乡学通学圈' },
        { color: RAMPS.education[3], label: '州学覆盖' },
        { color: RAMPS.education[4], label: '满额/学风鼎盛' }
      ];
    } else if (layerId === 'water') {
      const reg = safeRegister(s);
      const net = safeNetwork(s, items, gfn);
      const ws = s?.watershed;
      const wells = itemsByTool.well || [];
      const pump = ws?.pump && s?.turn < ws.pump.end ? ws.pump : null;
      const connectedCells = new Set();
      let discCount = 0;
      for (const [cx, cz, ok] of net.cells || []) {
        const idx = cellIndex(b, cx, cz);
        if (idx >= 0) {
          cells[idx] = ok ? 0.92 : 0.08;
          values[idx] = ok ? 100 : -1;
          codes[idx] = ok ? 3 : 4;
        }
        if (ok) connectedCells.add(cx + ',' + cz);
        else discCount++;
      }
      for (let i = 0; i < N; i++) {
        const g = baseKind[i];
        if (g === 'river' || g === 'pond') { cells[i] = 0.98; values[i] = 100; codes[i] = 1; }
        else if (g === 'canal') { cells[i] = 0.85; values[i] = 90; codes[i] = 2; }
        else if (g === 'field' && !codes[i]) {
          const z = b.minZ + Math.floor(i / b.w), x = b.minX + (i % b.w);
          const fid = nearestFieldId(x, z);
          aux[i] = fid;
          if (fid && reg?.[fid - 1]) {
            const r = reg[fid - 1];
            const ratio = r.homes ? r.water / r.homes : 0;
            cells[i] = clamp01(0.1 + ratio * 0.72);
            values[i] = Math.round(ratio * 100);
            codes[i] = 5;
          } else {
            cells[i] = 0.35; values[i] = 35; codes[i] = 5;
          }
        }
      }
      for (const wl of wells) {
        stampRadius(cells, values, b, wl.x, wl.z, 9, 0.62, 'max');
        rings.push({ x: wl.x, z: wl.z, r: 9, color: '#4d8a86', label: '井灌' });
      }
      if (pump && FIELD_COORDS[pump.field - 1]) {
        const [px, pz] = FIELD_COORDS[pump.field - 1];
        rings.push({ x: px, z: pz, r: 7, color: '#255d63', label: '启井' });
        markers.push({ x: px, z: pz, label: '启井第' + pump.field + '田', sub: '井灌中', color: '#255d63' });
      }
      // 渠段折线（按连通/断渠分段）
      const okPts = [], badPts = [];
      for (const [cx, cz, ok] of net.cells || []) (ok ? okPts : badPts).push([cx, cz]);
      for (const [cx, cz] of okPts) {
        if (connectedCells.has((cx + 1) + ',' + cz)) lines.push({ pts: [[cx, cz], [cx + 1, cz]], color: '#1b636b', width: 2.5 });
        if (connectedCells.has(cx + ',' + (cz + 1))) lines.push({ pts: [[cx, cz], [cx, cz + 1]], color: '#1b636b', width: 2.5 });
      }
      for (const [cx, cz] of badPts) {
        lines.push({ pts: [[cx - 0.4, cz], [cx + 0.4, cz]], color: '#a83c28', dash: [3, 3], width: 2.2 });
      }
      // 闸门标识
      const gatePos = { willow: [12, 40], bridge: [50, 12], other: [28, -29] };
      for (const [aid, [gx, gz]] of Object.entries(gatePos)) {
        const open = ws?.regions?.[aid]?.open !== false;
        markers.push({
          x: gx, z: gz, label: AREA_LABELS[aid] + '闸',
          sub: open ? '开闸' : '关闸',
          color: open ? '#255d63' : '#9c3827'
        });
      }
      metaExtra = { register: reg, net, ws };
      const wetHomes = s?.irrigated ?? (reg ? reg.reduce((a, r) => a + r.water, 0) : 0);
      summary = '支渠连通 ' + net.connected + '/' + net.length + ' 格 · 井 ' + wells.length + ' 座' +
        (s ? (' · 获水 ' + wetHomes + ' 户' + (discCount ? ' · 断渠 ' + discCount : '')) : '');
      legend = [
        { color: RAMPS.water[0], label: '断渠/旱田' },
        { color: RAMPS.water[1], label: '半灌田' },
        { color: RAMPS.water[2], label: '井灌覆盖' },
        { color: RAMPS.water[3], label: '通渠良田' },
        { color: RAMPS.water[4], label: '河道/活水' }
      ];
    } else if (layerId === 'security') {
      const order = s?.order ?? 68;
      const baseLevel = clamp01(order / 100);
      cells.fill(baseLevel * 0.45);
      values.fill(order);
      const posts = [
        { x: -8, z: -9, r: 22, label: '县衙', bonus: 0.45 },
        { x: -18, z: -11, r: 18, label: '西营', bonus: 0.5 },
        { x: 0, z: 16, r: 11, label: '南门', bonus: 0.35 }
      ];
      for (const it of items) {
        if (it.tool === 'fort') posts.push({ x: it.x, z: it.z, r: 26, label: '军堡', bonus: 0.55 });
        else if (it.tool === 'court') posts.push({ x: it.x, z: it.z, r: 22, label: '府衙', bonus: 0.5 });
        else if (it.tool === 'inspect') posts.push({ x: it.x, z: it.z, r: 20, label: '巡察院', bonus: 0.48 });
        else if (it.tool === 'watch') posts.push({ x: it.x, z: it.z, r: 15, label: '鼓楼', bonus: 0.38 });
        else if (it.tool === 'customs') posts.push({ x: it.x, z: it.z, r: 14, label: '互市关', bonus: 0.36 });
        else if (it.tool === 'gate') posts.push({ x: it.x, z: it.z, r: 10, label: '门楼', bonus: 0.25 });
      }
      for (const p of posts) {
        stampRadius(cells, values, b, p.x, p.z, p.r, clamp01(baseLevel * 0.45 + p.bonus), 'max');
        rings.push({ x: p.x, z: p.z, r: p.r, color: '#274f40', label: p.label });
        markers.push({ x: p.x, z: p.z, label: p.label, sub: '巡防', color: '#274f40' });
      }
      const openCases = (s?.justice?.cases || []).filter(c => c.status !== 'closed' && c.status !== 'resolved');
      const caseSpots = [[-6, 10], [4, 8], [16, 11], [-30, 8], [46, -10], [17, 44]];
      openCases.slice(0, 6).forEach((c, idx) => {
        const [cx, cz] = caseSpots[idx % caseSpots.length];
        stampRadius(cells, values, b, cx, cz, 5, 0.08, 'max');
        markers.push({ x: cx, z: cz, label: '待审案', sub: c.title || c.kind || '公案', color: '#9c3827' });
      });
      summary = '巡防点 ' + posts.length + ' 处' + (s ? (' · 治安 ' + order + ' · 待审案 ' + openCases.length + ' 宗') : ' · 自由营造巡防估算');
      legend = [
        { color: RAMPS.security[0], label: '巡防盲区/案发' },
        { color: RAMPS.security[1], label: '寻常街巷' },
        { color: RAMPS.security[2], label: '鼓楼/门楼防区' },
        { color: RAMPS.security[3], label: '衙署巡查圈' },
        { color: RAMPS.security[4], label: '军堡重防' }
      ];
    } else if (layerId === 'commerce') {
      const caravans = s?.market?.caravans || [];
      const privSet = new Set((s?.privateWorks?.lots || []).map(l => l.x + ',' + l.z));
      const hubs = [{ x: 4, z: 8, r: 14, label: '东市', w: 0.72 }, { x: -5, z: 11, r: 10, label: '通远客栈', w: 0.56 }];
      for (const it of items) {
        if (it.tool === 'bazaar') hubs.push({ x: it.x, z: it.z, r: 18, label: '西域大市', w: 0.96, priv: privSet.has(it.x + ',' + it.z) });
        else if (it.tool === 'guild') hubs.push({ x: it.x, z: it.z, r: 14, label: '行会馆', w: 0.82, priv: privSet.has(it.x + ',' + it.z) });
        else if (it.tool === 'shop') hubs.push({ x: it.x, z: it.z, r: 8, label: '商铺', w: 0.65, priv: privSet.has(it.x + ',' + it.z) });
        else if (it.tool === 'depot') hubs.push({ x: it.x, z: it.z, r: 13, label: '转运仓', w: 0.76 });
        else if (it.tool === 'post') hubs.push({ x: it.x, z: it.z, r: 12, label: '驿站', w: 0.68 });
        else if (it.tool === 'customs') hubs.push({ x: it.x, z: it.z, r: 15, label: '互市关', w: 0.84 });
      }
      for (let i = 0; i < N; i++) {
        const g = baseKind[i], t = toolGrid[i];
        if (g === 'road' || g === 'bridge' || t === 'road' || t === 'bridge') {
          cells[i] = 0.28; values[i] = 28;
        }
        if (t === 'shop' || t === 'bazaar' || t === 'guild') {
          const it = itemRef[i];
          codes[i] = privSet.has(it.x + ',' + it.z) ? 2 : 1; // 2=民产 1=官产
        }
      }
      for (const hb of hubs) {
        stampRadius(cells, values, b, hb.x, hb.z, hb.r, hb.w, 'max');
        if (hb.r >= 12) markers.push({ x: hb.x, z: hb.z, label: hb.label, sub: hb.priv ? '民产' : '市面', color: '#943524' });
      }
      // 在途商队路线与定位
      caravans.slice(0, 6).forEach((c, idx) => {
        if (c.rerouted) return;
        const startX = c.public ? -62 : -62, startZ = c.public ? -4 + idx * 4 : 18 + idx * 3;
        const pts = [[startX, startZ], [-24, startZ * 0.4], [4, 8]];
        lines.push({ pts, color: c.public ? '#2e5862' : '#9c6628', dash: [6, 4], width: 2.1 });
        const rem = Math.max(0, (c.due || 0) - (s?.turn || 0));
        const t = clamp01(1 - rem / 12);
        const mx = Math.round(startX + (4 - startX) * t);
        const mz = Math.round(startZ + (8 - startZ) * t);
        markers.push({
          x: mx, z: mz,
          label: (c.public ? '官运' : '商队') + c.id,
          sub: (c.grain || 0) + '石·' + rem + '日',
          color: c.public ? '#2e5862' : '#9c3827'
        });
      });
      summary = '商贸节点 ' + hubs.length + ' 处' +
        (s ? (' · 粮价 ' + (s.price ?? 1.6).toFixed(2) + '两 · 在途商队 ' + caravans.filter(c => !c.rerouted).length + ' 队') : ' · 客流模拟');
      legend = [
        { color: RAMPS.commerce[0], label: '僻静地块' },
        { color: RAMPS.commerce[1], label: '通衢官道' },
        { color: RAMPS.commerce[2], label: '客栈/铺面' },
        { color: RAMPS.commerce[3], label: '驿站/行会' },
        { color: RAMPS.commerce[4], label: '西域大市/东市' }
      ];
    } else if (layerId === 'hazard') {
      const ws = s?.watershed;
      const weather = ws?.weather || (s?.drought ? 'dry' : 'clear');
      const bank = !!ws?.bank;
      const floodActive = weather === 'flood';
      const droughtActive = weather === 'dry' || !!s?.drought;
      const clinics = itemsByTool.clinic || [];
      const trees = itemsByTool.tree || [];

      for (let z = b.minZ; z <= b.maxZ; z++) {
        const row = (z - b.minZ) * b.w;
        for (let x = b.minX; x <= b.maxX; x++) {
          const i = row + (x - b.minX), g = baseKind[i];
          let risk = droughtActive ? 0.34 : weather === 'sand' ? 0.25 : 0.12;
          // 东岸汛淹风险带（祁连河约 x = 36）
          const dRiver = Math.abs(x - 36);
          if (dRiver < 16 && x >= 34) {
            risk = Math.max(risk, (1 - dRiver / 16) * (floodActive ? 0.96 : 0.58) * (bank ? 0.35 : 1));
            codes[i] = 1; // 汛淹风险
          }
          if (g === 'field' || toolGrid[i] === 'farm') {
            const fid = nearestFieldId(x, z);
            const fRec = fid ? ws?.fields?.[fid - 1] : null;
            if (fRec) {
              const saltRisk = clamp01(fRec.salt / 40 + (100 - fRec.soil) / 100);
              if (saltRisk > risk) { risk = saltRisk; codes[i] = 2; } // 盐碱
              aux[i] = fRec.salt | 0;
            } else if (droughtActive) {
              risk = Math.max(risk, 0.52); codes[i] = 3;
            }
          }
          cells[i] = clamp01(risk);
          values[i] = Math.round(risk * 100);
        }
      }
      // 医馆消疫与胡杨防沙减灾
      for (const cl of clinics) {
        rings.push({ x: cl.x, z: cl.z, r: 16, color: '#2b6b54', label: '医馆' });
        markers.push({ x: cl.x, z: cl.z, label: '医馆', sub: '救护圈', color: '#2b6b54' });
        const r2 = 256;
        for (let z = Math.max(b.minZ, cl.z - 16); z <= Math.min(b.maxZ, cl.z + 16); z++) {
          const row = (z - b.minZ) * b.w;
          for (let x = Math.max(b.minX, cl.x - 16); x <= Math.min(b.maxX, cl.x + 16); x++) {
            if ((x - cl.x) ** 2 + (z - cl.z) ** 2 <= r2) {
              const i = row + (x - b.minX);
              cells[i] = clamp01(cells[i] * 0.55);
              values[i] = Math.round(cells[i] * 100);
            }
          }
        }
      }
      for (const tr of trees.slice(0, 80)) {
        const i = cellIndex(b, tr.x, tr.z);
        if (i >= 0) cells[i] = clamp01(cells[i] * 0.72);
      }
      if (ws?.sick > 0 || weather === 'plague') {
        markers.push({ x: 49, z: -12, label: '疫病预警', sub: (ws?.sick || 0) + '户告病', color: '#7d2219' });
        stampRadius(cells, values, b, 49, -12, 12, 0.85, 'max');
      }
      if (floodActive && !bank) {
        markers.push({ x: 38, z: 4, label: '汛淹险段', sub: '待加堤', color: '#7d2219' });
      }
      if (bank) {
        lines.push({ pts: [[38, -28], [38, 28]], color: '#2b6b54', width: 3 });
        markers.push({ x: 38, z: -6, label: '东岸护堤', sub: '已筑', color: '#2b6b54' });
      }
      summary = '天时 ' + (WEATHER_NAMES[weather] || '天晴') + ' · 医馆 ' + clinics.length + ' 座 · ' +
        (bank ? '已加堤' : '东岸未加堤') + (ws?.sick ? (' · 告病 ' + ws.sick + ' 户') : '');
      legend = [
        { color: RAMPS.hazard[0], label: '平靖安全' },
        { color: RAMPS.hazard[1], label: '轻旱/微碱' },
        { color: RAMPS.hazard[2], label: '风险偏高' },
        { color: RAMPS.hazard[3], label: '汛淹/重碱' },
        { color: RAMPS.hazard[4], label: '危急/疫灾' }
      ];
    } else if (layerId === 'military') {
      const tier = Math.max(s?.frontier?.stage ?? 0, s?.city?.tier ? Math.min(3, s.city.tier) : 0, (itemsByTool.wall?.length || 0) > 20 ? 2 : (itemsByTool.wall?.length || 0) > 0 ? 1 : 2);
      const wallLabel = WALL_TIERS[Math.min(3, tier)];
      // 检测内外城墙闭环比率
      let innerHits = 0, innerTotal = 0, outerHits = 0, outerTotal = 0;
      for (let x = -23; x <= 23; x++) {
        for (const z of [-19, 19]) {
          if (Math.abs(x) <= 23) {
            outerTotal++;
            const i = cellIndex(b, x, z);
            if (i >= 0 && (baseKind[i] === 'wall' || baseKind[i] === 'gate' || toolGrid[i] === 'wall' || toolGrid[i] === 'gate')) outerHits++;
          }
        }
      }
      for (let z = -18; z <= 18; z++) {
        for (const x of [-23, 23]) {
          outerTotal++;
          const i = cellIndex(b, x, z);
          if (i >= 0 && (baseKind[i] === 'wall' || baseKind[i] === 'gate' || toolGrid[i] === 'wall' || toolGrid[i] === 'gate')) outerHits++;
        }
      }
      for (let x = -13; x <= 13; x++) {
        for (const z of [-11, 11]) {
          innerTotal++;
          const i = cellIndex(b, x, z);
          if (i >= 0 && (baseKind[i] === 'wall' || baseKind[i] === 'gate' || toolGrid[i] === 'wall' || toolGrid[i] === 'gate')) innerHits++;
        }
      }
      const outerPct = Math.round((outerHits / Math.max(1, outerTotal)) * 100);
      const innerPct = Math.round((innerHits / Math.max(1, innerTotal)) * 100);

      for (let z = b.minZ; z <= b.maxZ; z++) {
        const row = (z - b.minZ) * b.w;
        for (let x = b.minX; x <= b.maxX; x++) {
          const i = row + (x - b.minX), g = baseKind[i], t = toolGrid[i];
          const tc = safeTenureCell(s, x, z);
          if (g === 'wall' || g === 'gate' || t === 'wall' || t === 'gate') {
            cells[i] = 0.94; values[i] = tier; codes[i] = 1; // 城垣/门楼
          } else if (g === 'camp' || t === 'fort') {
            cells[i] = 0.88; values[i] = 100; codes[i] = 2; // 军营/军堡
          } else if (tc?.kind === 'army') {
            cells[i] = 0.56; values[i] = 56; codes[i] = 3; // 军田
          }
        }
      }
      const forts = [...(itemsByTool.fort || []), { x: -18, z: -11, tool: 'camp' }];
      for (const ft of forts) {
        stampRadius(cells, values, b, ft.x, ft.z, ft.tool === 'fort' ? 24 : 18, 0.72, 'max');
        rings.push({ x: ft.x, z: ft.z, r: ft.tool === 'fort' ? 24 : 18, color: '#334d49', label: ft.tool === 'fort' ? '军堡防区' : '西营' });
        markers.push({ x: ft.x, z: ft.z, label: ft.tool === 'fort' ? '都护军堡' : '西营', sub: wallLabel, color: '#8f3123' });
      }
      for (const w of itemsByTool.watch || []) {
        rings.push({ x: w.x, z: w.z, r: 14, color: '#947448', label: '高台' });
      }
      if (outerPct > 20) {
        lines.push({ pts: [[-23, -19], [23, -19], [23, 19], [-23, 19], [-23, -19]], color: '#4a645e', dash: outerPct >= 80 ? null : [6, 4], width: 2.2 });
      }
      const def = s?.defense ?? 60;
      const troops = s?.border?.roster?.length ?? 0;
      summary = '城垣' + wallLabel + ' · 外城闭环 ' + outerPct + '% · 内城 ' + innerPct + '%' +
        (s ? (' · 边防 ' + def + (troops ? ' · 军户 ' + troops : '')) : '');
      legend = [
        { color: RAMPS.military[0], label: '无设防' },
        { color: RAMPS.military[1], label: '军田/外防' },
        { color: RAMPS.military[2], label: '高台瞭望' },
        { color: RAMPS.military[3], label: '城防营圈' },
        { color: RAMPS.military[4], label: '城垣/门楼/军堡' }
      ];
    } else if (layerId === 'transport') {
      // 多源路权 BFS：驿道/石街/桥/门楼代价 1，空地/田/树代价 2，墙/水/建筑阻隔
      const dist = new Int16Array(N).fill(999);
      const q0 = [], q1 = [];
      const roadCost = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const k = toolGrid[i] || baseKind[i];
        if (k === 'road' || k === 'bridge' || k === 'gate') {
          roadCost[i] = 1;
          codes[i] = k === 'bridge' ? 3 : k === 'gate' ? 2 : 1;
        } else if (!k || k === 'field' || k === 'tree' || k === 'pasture') {
          roadCost[i] = 2;
        } else {
          roadCost[i] = 0;
        }
      }
      const seeds = [{ x: 0, z: 0 }, { x: 0, z: 16 }, ...(itemsByTool.post || []), ...(itemsByTool.depot || [])];
      for (const sd of seeds) {
        const idx = cellIndex(b, sd.x, sd.z);
        if (idx >= 0) { dist[idx] = 0; q0.push(idx); }
      }
      // 简易 0/1/2 步桶队列扩展（截断 64 步，高速适配 169×137 大图）
      const buckets = Array.from({ length: 66 }, () => []);
      for (const idx of q0) buckets[0].push(idx);
      for (let d = 0; d < 64; d++) {
        const list = buckets[d];
        for (let p = 0; p < list.length; p++) {
          const i = list[p];
          if (dist[i] !== d) continue;
          const x = b.minX + (i % b.w), z = b.minZ + Math.floor(i / b.w);
          for (const [dx, dz] of DIRS4) {
            const ni = cellIndex(b, x + dx, z + dz);
            if (ni < 0) continue;
            const c = roadCost[ni];
            if (!c) continue;
            const nd = d + c;
            if (nd < dist[ni] && nd <= 64) {
              dist[ni] = nd;
              buckets[nd].push(ni);
            }
          }
        }
      }
      for (let i = 0; i < N; i++) {
        if (codes[i] === 3) { cells[i] = 0.96; values[i] = dist[i] < 900 ? dist[i] : 0; }
        else if (codes[i] === 1 || codes[i] === 2) { cells[i] = 0.84; values[i] = dist[i] < 900 ? dist[i] : 0; }
        else if (dist[i] < 999) { cells[i] = clamp01(0.72 * (1 - dist[i] / 64)); values[i] = dist[i]; }
        else { cells[i] = 0.05; values[i] = 99; }
      }
      // 跨村连线
      lines.push({ pts: [[0, 0], [36, 0], [49, -12]], color: '#9c3827', dash: [5, 4], width: 1.9 });
      lines.push({ pts: [[0, 16], [10, 32], [17, 47]], color: '#58897e', dash: [5, 4], width: 1.9 });
      lines.push({ pts: [[0, 0], [-24, -10], [-43, -28]], color: '#58897e', dash: [5, 4], width: 1.9 });
      for (const ps of itemsByTool.post || []) {
        rings.push({ x: ps.x, z: ps.z, r: 18, color: '#58897e', label: '驿站' });
        markers.push({ x: ps.x, z: ps.z, label: '驿站', sub: '通行核', color: '#9c3827' });
      }
      markers.push({ x: 36, z: 0, label: '东津桥', sub: '跨河咽喉', color: '#9c3827' });
      const roadCount = (itemsByTool.road?.length || 0);
      const bridgeCount = (itemsByTool.bridge?.length || 0);
      summary = '自建石街 ' + roadCount + ' 格 · 木桥 ' + bridgeCount + ' 座 · 驿站 ' + (itemsByTool.post?.length || 0) + ' 座';
      legend = [
        { color: RAMPS.transport[0], label: '阻隔/远郊' },
        { color: RAMPS.transport[1], label: '土巷田埂' },
        { color: RAMPS.transport[2], label: '通行圈内' },
        { color: RAMPS.transport[3], label: '石街驿道' },
        { color: RAMPS.transport[4], label: '桥梁/咽喉' }
      ];
    }

    // 填充每格有效 CSS 颜色
    const ramp = RAMPS[layerId] || RAMPS.landvalue;
    const colors = new Array(N);
    for (let i = 0; i < N; i++) {
      colors[i] = pickRamp(ramp, cells[i]);
    }

    return {
      layerId,
      name: LAYER_MAP.get(layerId)?.name || layerId,
      desc: LAYER_MAP.get(layerId)?.desc || '',
      bounds: b,
      cells,
      values,
      colors,
      markers,
      rings,
      lines,
      legend,
      summary,
      _meta: { codes, aux, baseKind, toolGrid, extra: metaExtra }
    };
  }

  function compute(layerId, s = null, model = null, ground = null, bounds = null) {
    if (!layerId || !LAYER_MAP.has(layerId)) return null;
    const b = normBounds(bounds);
    const items = getItems(model);
    const key = cacheKey(layerId, b, s, items, ground);
    const hit = cache.get(key);
    if (hit) return hit;
    const data = computeLayerData(layerId, s, items, ground, b);
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
    cache.set(key, data);
    return data;
  }

  function describeCell(data, x, z) {
    if (!data || !data.layerId) return '';
    const b = data.bounds;
    const rx = Math.round(x), rz = Math.round(z);
    const idx = cellIndex(b, rx, rz);
    if (idx < 0) return coordLabel(rx, rz) + ' · 县境之外';
    const meta = data._meta;
    const val = data.values[idx];
    const code = meta?.codes[idx] || 0;
    const aux = meta?.aux[idx] || 0;
    const g = meta?.baseKind[idx];
    const t = meta?.toolGrid[idx];
    const prefix = coordLabel(rx, rz) + ' · ';

    switch (data.layerId) {
      case 'population':
        if (code === 2) return prefix + '入住 ' + Math.round(val) + '/' + (aux || 8) + ' 户（' + toolName(t || 'house') + '）';
        if (code === 1) return prefix + '旧舍密度 ' + Math.round(data.cells[idx] * 100) + '%（' + toolName(g) + '）';
        return prefix + '周边人口密度 ' + Math.round(data.cells[idx] * 100) + '%';
      case 'landvalue': {
        const tk = TENURE_NAMES[TENURE_LIST[code]] || '荒地';
        return prefix + '地价 ' + (Number.isInteger(val) ? val : val.toFixed(1)) + ' 两（' + tk + '）';
      }
      case 'employment':
        if (aux > 0) return prefix + toolName(t || g) + ' 席位 ' + aux + ' · 津贴 ' + code + ' 分';
        return prefix + '就业可达度 ' + Math.round(data.cells[idx] * 100) + '%';
      case 'education':
        if (code === 2) return prefix + toolName(t || 'school') + ' 开办（学额 ' + aux + '）';
        if (code === 1) return prefix + toolName(t || 'school') + ' 待拨款';
        return prefix + '通学覆盖 ' + Math.round(data.cells[idx] * 100) + '%';
      case 'water':
        if (code === 1) return prefix + '祁连河/水面（水源）';
        if (code === 2) return prefix + '原有主渠（通水）';
        if (code === 3) return prefix + '自建支渠（已通）';
        if (code === 4) return prefix + '自建支渠（断流）';
        if (code === 5) return prefix + (aux ? ('第' + aux + '田 · ') : '农田 · ') + '得水 ' + Math.round(val) + '%';
        return prefix + '距水润泽 ' + Math.round(data.cells[idx] * 100) + '%';
      case 'security':
        return prefix + '巡防指数 ' + Math.round(data.cells[idx] * 100) + '%';
      case 'commerce':
        return prefix + '商贸客流 ' + Math.round(data.cells[idx] * 100) + '%' + (code === 2 ? '（民产）' : code === 1 ? '（官产）' : '');
      case 'hazard': {
        const tag = code === 1 ? '汛淹风险' : code === 2 ? ('盐碱 ' + aux + ' 份') : code === 3 ? '春旱影响' : '综合风险';
        return prefix + tag + ' ' + Math.round(val) + '%';
      }
      case 'military':
        if (code === 1) return prefix + '城垣/门楼（' + (WALL_TIERS[Math.min(3, Math.round(val))] || '夯土') + '）';
        if (code === 2) return prefix + '军营/军堡防核';
        if (code === 3) return prefix + '军田驻防带';
        return prefix + '城防覆盖 ' + Math.round(data.cells[idx] * 100) + '%';
      case 'transport':
        if (code === 3) return prefix + '桥梁咽喉 · 距城心 ' + Math.round(val) + ' 步';
        if (code === 1 || code === 2) return prefix + toolName(t || g) + ' · 距城心 ' + Math.round(val) + ' 步';
        return prefix + (val >= 99 ? '阻隔不可通' : ('步行距城心 ' + Math.round(val) + ' 步'));
      default:
        return prefix + Math.round(data.cells[idx] * 100) + '%';
    }
  }

  function drawOverlay(ctx, cam, data, opts = {}) {
    if (!ctx || !cam || !data || !data.layerId) return;
    const b = data.bounds;
    const W = opts.width ?? root.innerWidth ?? 1280;
    const H = opts.height ?? root.innerHeight ?? 720;
    const alpha = opts.alpha ?? 0.42;
    const scale = typeof cam.scale === 'function' ? cam.scale() : 16;

    // 根据缩放与大图格数自适应步长，确保 169×137 也能保持高帧率
    let step = 1;
    const total = b.w * b.h;
    if (scale < 5) step = 3;
    else if (total > 16000 && scale < 9) step = 2;

    let minX = b.minX, maxX = b.maxX, minZ = b.minZ, maxZ = b.maxZ;
    if (typeof cam.point === 'function') {
      const corners = [cam.point(0, 0), cam.point(W, 0), cam.point(W, H), cam.point(0, H)];
      if (corners.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.z))) {
        minX = Math.max(b.minX, Math.floor(Math.min(...corners.map(p => p.x)) - step));
        maxX = Math.min(b.maxX, Math.ceil(Math.max(...corners.map(p => p.x)) + step));
        minZ = Math.max(b.minZ, Math.floor(Math.min(...corners.map(p => p.z)) - step));
        maxZ = Math.min(b.maxZ, Math.ceil(Math.max(...corners.map(p => p.z)) + step));
      }
    }

    const screen = (x, z, y = 0.05) => {
      const p = cam.screen(x, z, y);
      return Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null;
    };

    ctx.save();
    // 1. 按色桶批量填充透明格块
    const buckets = new Map();
    const half = step * 0.5;
    for (let z = minZ; z <= maxZ; z += step) {
      const row = (z - b.minZ) * b.w;
      for (let x = minX; x <= maxX; x += step) {
        const i = row + (x - b.minX);
        if (data.cells[i] < 0.06 && !data._meta?.codes[i]) continue;
        const col = data.colors[i];
        let arr = buckets.get(col);
        if (!arr) { arr = []; buckets.set(col, arr); }
        arr.push(x, z);
      }
    }
    ctx.globalAlpha = alpha;
    for (const [col, coords] of buckets) {
      ctx.beginPath();
      for (let k = 0; k < coords.length; k += 2) {
        const cx = coords[k], cz = coords[k + 1];
        const p0 = screen(cx - half, cz - half, 0.04);
        const p1 = screen(cx + half, cz - half, 0.04);
        const p2 = screen(cx + half, cz + half, 0.04);
        const p3 = screen(cx - half, cz + half, 0.04);
        if (!p0 || !p1 || !p2 || !p3) continue;
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
      }
      ctx.fillStyle = col;
      ctx.fill();
    }

    // 2. 半径虚线圈（投影到地面随视角自然透视）
    ctx.globalAlpha = 0.88;
    for (const rg of data.rings || EMPTY_ARR) {
      if (!Number.isFinite(rg.x) || !Number.isFinite(rg.z) || !(rg.r > 0)) continue;
      ctx.beginPath();
      const segs = 28;
      let started = false;
      for (let sIdx = 0; sIdx <= segs; sIdx++) {
        const ang = (sIdx / segs) * Math.PI * 2;
        const p = screen(rg.x + Math.cos(ang) * rg.r, rg.z + Math.sin(ang) * rg.r, 0.12);
        if (!p) continue;
        if (!started) { ctx.moveTo(p[0], p[1]); started = true; }
        else ctx.lineTo(p[0], p[1]);
      }
      if (!started) continue;
      ctx.strokeStyle = rg.color || '#283b36';
      ctx.lineWidth = 1.6;
      ctx.setLineDash?.([6, 4]);
      ctx.stroke();
    }
    ctx.setLineDash?.([]);

    // 3. 河渠/商队/城垣/跨村折线
    for (const ln of data.lines || EMPTY_ARR) {
      const pts = ln.pts;
      if (!Array.isArray(pts) || pts.length < 2) continue;
      ctx.beginPath();
      let okCount = 0;
      for (const [lx, lz] of pts) {
        const p = screen(lx, lz, 0.16);
        if (!p) continue;
        if (okCount === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
        okCount++;
      }
      if (okCount < 2) continue;
      ctx.strokeStyle = ln.color || '#9c3827';
      ctx.lineWidth = ln.width || 2;
      ctx.setLineDash?.(ln.dash || []);
      ctx.stroke();
    }
    ctx.setLineDash?.([]);

    // 4. 防重叠纸签标牌
    const placed = [];
    ctx.globalAlpha = 1;
    ctx.font = 'bold 12px KaiTi,STKaiti,serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const m of data.markers || EMPTY_ARR) {
      const p = screen(m.x, m.z, 1.35);
      if (!p) continue;
      const [u, v] = p;
      if (u < 36 || u > W - 36 || v < 64 || v > H - 96) continue;
      if (!opts.noCull && placed.some(([pu, pv]) => Math.abs(pu - u) < 76 && Math.abs(pv - v) < 28)) continue;
      placed.push([u, v]);
      const text = m.sub ? (m.label + ' · ' + m.sub) : m.label;
      const tw = (ctx.measureText?.(text)?.width || text.length * 12) + 14;
      const bw = Math.max(46, Math.ceil(tw));
      ctx.fillStyle = '#fbefd4f2';
      ctx.strokeStyle = m.color || '#283b36';
      ctx.lineWidth = 1.4;
      ctx.fillRect(u - bw / 2, v - 11, bw, 22);
      ctx.strokeRect(u - bw / 2, v - 11, bw, 22);
      ctx.fillStyle = m.color || '#283b36';
      ctx.fillText(text, u, v + 0.5);
      ctx.fillRect(u - 2, v + 11, 4, 4);
    }
    ctx.restore();
  }

  function drawMini(ctx, bounds, W, H, data) {
    if (!ctx || !data || !data.layerId || !(W > 0) || !(H > 0)) return;
    const b = bounds ? normBounds(bounds) : data.bounds;
    const sx = W / b.w, sz = H / b.h;
    const mx = x => (x - b.minX) * sx;
    const mz = z => (z - b.minZ) * sz;

    ctx.save();
    ctx.globalAlpha = 0.62;
    const buckets = new Map();
    const step = b.w * b.h > 16000 ? 2 : 1;
    for (let z = data.bounds.minZ; z <= data.bounds.maxZ; z += step) {
      if (z < b.minZ || z > b.maxZ) continue;
      const row = (z - data.bounds.minZ) * data.bounds.w;
      for (let x = data.bounds.minX; x <= data.bounds.maxX; x += step) {
        if (x < b.minX || x > b.maxX) continue;
        const i = row + (x - data.bounds.minX);
        if (data.cells[i] < 0.06 && !data._meta?.codes[i]) continue;
        const col = data.colors[i];
        let arr = buckets.get(col);
        if (!arr) { arr = []; buckets.set(col, arr); }
        arr.push(x, z);
      }
    }
    const cw = Math.max(1, sx * step + 0.4), ch = Math.max(1, sz * step + 0.4);
    for (const [col, coords] of buckets) {
      ctx.fillStyle = col;
      for (let k = 0; k < coords.length; k += 2) {
        ctx.fillRect(mx(coords[k]), mz(coords[k + 1]), cw, ch);
      }
    }
    ctx.globalAlpha = 0.92;
    for (const ln of data.lines || EMPTY_ARR) {
      if (!ln.pts || ln.pts.length < 2) continue;
      ctx.beginPath();
      ln.pts.forEach(([x, z], idx) => {
        if (idx === 0) ctx.moveTo(mx(x), mz(z));
        else ctx.lineTo(mx(x), mz(z));
      });
      ctx.strokeStyle = ln.color || '#9c3827';
      ctx.lineWidth = Math.max(1, (ln.width || 2) * 0.6);
      ctx.stroke();
    }
    for (const rg of data.rings || EMPTY_ARR) {
      ctx.beginPath();
      ctx.ellipse?.(mx(rg.x), mz(rg.z), Math.max(2, rg.r * sx), Math.max(2, rg.r * sz), 0, 0, Math.PI * 2);
      ctx.strokeStyle = rg.color || '#283b36';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    for (const m of data.markers || EMPTY_ARR) {
      ctx.fillStyle = m.color || '#9c3827';
      ctx.beginPath();
      ctx.arc(mx(m.x), mz(m.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 上下文点选卡片构建器（人物 / 商队 / 建筑 / 农田 / 村落）
  function buildContext(target, s = null, model = null, ground = null) {
    if (!target || typeof target !== 'object') {
      return { kind: 'empty', title: '未选中目标', subtitle: '河西舆图', rows: [], badges: [], actions: [] };
    }
    const items = getItems(model);
    const gfn = groundFn(ground);
    const governing = !!s;
    const freeNote = '自由营造模式，赴任后启用';
    const act = (id, label, extra = {}) => ({
      id, label,
      primary: !!extra.primary,
      disabled: !!extra.disabled,
      reason: extra.reason || '',
      module: extra.module || '',
      cmd: extra.cmd || '',
      nav: extra.nav || ''
    });

    if (target.kind === 'person') {
      const pRaw = target.person || {};
      const paired = /^(\d+)\.(\d+)$/.exec(pRaw.id);
      const pid = pRaw.personId ?? (paired ? +paired[1] : pRaw.id);
      const mid = pRaw.mid ?? (paired ? +paired[2] : null);
      const townRec = s?.living?.people?.find(x => x.id === pid);
      const farmRec = s?.villages?.rows?.find(x => x.id === pid);
      const famRec = pid && s?.families ? s.families[pid - 1] : null;
      const p = townRec || pRaw;
      const farmer = !townRec && (farmRec || famRec || pRaw.isFarmer);
      const home = farmRec?.home || p.address;
      const name = famRec?.name || p.name || ('户民#' + (pid ?? '—'));
      const job = p.job || (farmRec ? '农事' : '待业');
      const addr = farmer ? (s?.villages?.homes?.[home]?.name || VILLAGES[home]?.name || '未登记') :
        p.address === 'old' ? '老坊旧宅' : p.address === 'waiting' ? '待安置' : p.address || '未登记';
      const money = famRec?.money ?? p.money ?? 0;
      // 田户账簿按年累计，城镇户按月结薪。卷签优先读取账簿，以免沿用行人出发时的旧数。
      const wage = farmer ? (famRec?.income ?? p.income ?? 0) : p.income != null ? p.income
        : townRec ? (root.ReignEmployment?.wage ? (() => { try { return root.ReignEmployment.wage(s, townRec) / 100; } catch { return (townRec.wage || 0) / 100; } })() : (townRec.wage || 0) / 100)
        : (p.wage != null ? (p.wage >= 20 ? p.wage / 100 : p.wage) : (farmRec?.wage ?? 0));
      const family = townRec && s.society?.town?.family && root.ReignEmployment?.members && root.ReignEducation?.members;
      const adults = family ? root.ReignEmployment.members(s, townRec) : [];
      const learners = family ? root.ReignEducation.members(s, townRec) : [];
      const hired = adults.filter(a => s.employment.workers[a.id]?.site);
      const enrolled = learners.filter(c => c.school);
      const graduates = learners.filter(c => c.qualification);
      const workerId = (adults.find(a => a.mid === mid) || hired[0] || adults[0])?.id ?? pid;
      const pupilId = (learners.find(c => c.mid === mid) || enrolled[0] || graduates[0] || learners[0])?.id ?? pid;
      const empWorker = pid != null ? s?.employment?.workers?.[pid] : null;
      const empSite = empWorker?.site ? s?.employment?.sites?.find(st => st.key === empWorker.site) : null;
      const jobSite = farmer ? (farmRec?.displaced ? '避灾暂迁' : farmRec?.work ? '农事兼县市短工' : '田间农事') :
        p.jobSite || p.workplace || (empSite ? (empSite.name + '（步程 ' + (empWorker.distance ?? 0) + '）') : (job === '待业' ? '无' : '附近工场'));
      const child = s?.education?.children?.[pid];
      const schoolName = child?.school ? (s?.education?.schools?.find(sc => sc.key === child.school)?.name || child.school) : '';
      const eduText = child ? (child.qualification ? '已学成' : child.school ? ('在读 ' + schoolName) : '未入学')
        : (farmRec ? (farmRec.learned ? '已学成' : farmRec.school ? '在读' : '未入学') : '未登记');
      const badges = [];
      if (p.address === 'waiting') badges.push('待安置');
      if (farmRec?.sick) badges.push('告病');
      if (farmRec?.displaced) badges.push('避水暂迁');
      if (graduates.length || child?.qualification || farmRec?.learned) badges.push('已学成');

      const actions = [
        act('relocate', '迁居安置', { module: 'housing', nav: 'housing', cmd: pid ? ('move:' + pid) : '', disabled: !governing, reason: governing ? '' : freeNote, primary: p.address === 'waiting' }),
        act('job', '调派就业', { module: 'employment', nav: 'employment', cmd: workerId ? ('assign:' + workerId) : '', disabled: !governing, reason: governing ? '' : freeNote }),
        act('school', '子弟就学', { module: 'education', nav: 'education', cmd: pupilId ? ('enroll:' + pupilId) : '', disabled: !governing, reason: governing ? '' : freeNote })
      ];
      if (farmRec || famRec) {
        // 田户用乡里册，不能把田号作为城镇户号打开无关的工契或学籍。
        if (!townRec) {
          actions.length = 0;
          actions.push(act('villages', '查田户家计', { module: 'domains', nav: 'domains:villages', primary: true }));
        }
        // 发粮按田地所属灌区，居住村名仅用于家计册。
        const area=famRec?.area;
        const canSend=!!(farmRec?.sick||AREA_LABELS[area]);
        actions.push(act('relief', farmRec?.sick ? '派医巡诊' : (AREA_LABELS[area]||'田区')+'赈济', {
          module: farmRec?.sick ? 'watershed' : 'villages',
          cmd: farmRec?.sick ? 'clinic' : ('aid:' + (area||'')),
          nav: farmRec?.sick ? 'domains:watershed' : 'domains:villages',
          disabled: !governing||!canSend, reason: !governing ? freeNote : !canSend ? '该户尚未登记灌区' : '',
          primary: !!farmRec?.sick
        }));
      }
      const rows = [
        [family ? '户主工种' : '工种', job],
        ['住址', addr],
        [farmer ? '家银 / 年入' : townRec ? '家银 / 月入' : '钱银 / 月俸', Number(money).toFixed(2) + ' 两 / ' + Number(wage).toFixed(2) + ' 两']
      ];
      if (family) {
        // 月入是全户账面所得。工钱列示当前各人应得，尚未扣除学费、误工。
        const amount = p => (root.ReignEmployment.wage(s, p) / 100).toFixed(2) + ' 两';
        rows.push(['全户工钱', amount(townRec) + ' · ' + hired.length + ' 人签工']);
        for (const a of adults) {
          const site = root.ReignEmployment.job(s, a);
          rows.push([a.name, (a.studying ? '求学' : site?.name || '散工') + ' · ' + amount(a)]);
        }
        rows.push(['子弟学业', enrolled.length + ' 人在读 · ' + graduates.length + ' 人学成']);
        for (const c of enrolled) {
          const school = s.education.schools.find(v => v.key === c.school);
          rows.push([c.name, (school?.name || c.school) + (c.pause ? ' · 暂停' : '')]);
        }
      } else {
        rows.push(['做工处', jobSite], ['子弟学业', eduText]);
      }
      return {
        kind: 'person',
        title: name,
        subtitle: '户籍 · ' + (pid != null ? ('第 ' + pid + ' 户') : '街市行人'),
        rows,
        badges,
        actions
      };
    }

    if (target.kind === 'caravan') {
      const c = target.caravan || {};
      const due = c.due != null ? Math.max(0, c.due - (s?.turn || 0)) : (c.days ?? '—');
      const risk = c.rerouted ? '已改道' : ((s?.order ?? 68) < 45 || (s?.defense ?? 60) < 35) ? '商路不靖' : '尚称平靖';
      const badges = [c.public ? '官运' : '商帮'];
      if (c.rerouted) badges.push('改道');
      else if (risk === '商路不靖') badges.push('预警');
      return {
        kind: 'caravan',
        title: (c.public ? '官运粮车' : '商帮驼队') + (c.id != null ? (' · 第 ' + c.id + ' 队') : ''),
        subtitle: c.firm || (c.public ? '凉州官仓' : '西行驼社'),
        rows: [
          ['路线', c.route || '西出商道'],
          ['货物', c.good || '口粮'],
          ['运量', (c.grain ?? c.qty ?? 0) + ' 石'],
          ['抵期', due + (typeof due === 'number' ? ' 日' : '')],
          ['途险', risk]
        ],
        badges,
        actions: [
          act('guard', '加派护送', { module: 'economy', cmd: 'economy:guard', nav: 'economy', primary: risk === '商路不靖', disabled: !governing || !!c.rerouted, reason: !governing ? freeNote : c.rerouted ? '已改道邻州' : '' }),
          act('buy', '调购官粮', { module: 'economy', cmd: 'buy', nav: 'economy', disabled: !governing, reason: governing ? '' : freeNote }),
          act('industry', '产业丝路卷', { module: 'domains', nav: 'domains:industry', cmd: 'industry', disabled: !governing, reason: governing ? '' : freeNote })
        ]
      };
    }

    if (target.kind === 'field') {
      const fid = target.fieldId || (target.mark ? nearestFieldId(target.mark.x, target.mark.z) : 0);
      const reg = safeRegister(s);
      const row = fid && reg ? reg[fid - 1] : null;
      const ws = s?.watershed;
      const fRec = fid ? ws?.fields?.[fid - 1] : null;
      const net = safeNetwork(s, items, gfn);
      const areaId = fid ? fieldArea(fid) : '';
      const areaName = areaId ? AREA_LABELS[areaId] : '自垦田';
      const gateOpen = areaId ? (ws?.regions?.[areaId]?.open !== false) : true;
      const connected = fid ? net.fields.includes(fid) : false;

      if (fid && (row || fRec || target.mark)) {
        const cropCode = fRec?.crop || 'wheat';
        const waterText = row ? (row.water + '/' + row.homes + ' 户') : (connected ? '已通支渠' : '待查水额');
        const badges = [areaName, CROPS[cropCode] || '麦'];
        if (!gateOpen) badges.push('已关闸');
        if (connected) badges.push('通支渠');
        const actions = [
          act('crop_wheat', '换种麦', { module: 'watershed', cmd: 'crop:' + fid + ':wheat', disabled: !governing || cropCode === 'wheat', reason: !governing ? freeNote : cropCode === 'wheat' ? '现种为麦' : '' }),
          act('crop_millet', '换种粟', { module: 'watershed', cmd: 'crop:' + fid + ':millet', disabled: !governing || cropCode === 'millet', reason: !governing ? freeNote : cropCode === 'millet' ? '现种为粟' : '' }),
          act('crop_bean', '换种豆', { module: 'watershed', cmd: 'crop:' + fid + ':bean', disabled: !governing || cropCode === 'bean', reason: !governing ? freeNote : cropCode === 'bean' ? '现种为豆' : '' }),
          act('draw', '启井八日', { module: 'watershed', cmd: 'draw:' + fid, disabled: !governing || !gateOpen, reason: !governing ? freeNote : !gateOpen ? '本区已关闸' : '' }),
          act('dredge', '开沟排盐', { module: 'watershed', cmd: 'dredge:' + fid, disabled: !governing, reason: governing ? '' : freeNote }),
          act('priority', ws?.priority === fid ? '取消先灌' : '先灌此田', { module: 'watershed', cmd: 'priority:' + fid, disabled: !governing, reason: governing ? '' : freeNote }),
          act('gate', gateOpen ? ('关' + areaName + '闸') : ('开' + areaName + '闸'), {
            module: 'watershed', cmd: 'gate:' + areaId + ':' + (gateOpen ? 'off' : 'on'),
            disabled: !governing, reason: governing ? '' : freeNote
          }),
          act('fields', '田籍总览', { module: 'fields', nav: 'fields', disabled: !governing, reason: governing ? '' : freeNote, primary: true })
        ];
        return {
          kind: 'field',
          title: areaName + ' · 第 ' + fid + ' 田',
          subtitle: '原有灌田 · ' + coordLabel((FIELD_COORDS[fid - 1] || [0, 0])[0], (FIELD_COORDS[fid - 1] || [0, 0])[1]),
          rows: [
            ['得水比例', waterText],
            ['当前作物', CROPS[cropCode] || '麦'],
            ['地力 / 盐分', (fRec?.soil ?? 88) + ' / ' + (fRec?.salt ?? 9)],
            ['支渠接驳', connected ? '已连活水' : '未接支渠'],
            ['所属户数', (row?.homes ?? '—') + ' 户']
          ],
          badges,
          actions
        };
      }
      // 玩家自垦农田
      const it = target.item || { x: 0, z: 0 };
      const hw = ((it.w || 5) - 1) / 2, hd = ((it.d || 3) - 1) / 2;
      const canalSet = new Set(items.filter(p => p.tool === 'canal' || (p.tool === 'bridge' && p.under?.some(u => u.tool === 'canal'))).map(p => p.x + ',' + p.z));
      let adjCanal = false;
      for (let z = Math.floor(it.z - hd - 1); z <= Math.ceil(it.z + hd + 1) && !adjCanal; z++) {
        for (let x = Math.floor(it.x - hw - 1); x <= Math.ceil(it.x + hw + 1); x++) {
          if (x >= it.x - hw && x <= it.x + hw && z >= it.z - hd && z <= it.z + hd) continue;
          const g = gfn(x, z);
          if (g === 'canal' || g === 'river' || canalSet.has(x + ',' + z)) { adjCanal = true; break; }
        }
      }
      return {
        kind: 'field',
        title: '自垦农田',
        subtitle: coordLabel(it.x, it.z) + ' · 玩家营造',
        rows: [
          ['渠水相邻', adjCanal ? '临近河渠' : '需引支渠'],
          ['面积', (it.w || 5) + ' × ' + (it.d || 3) + ' 格'],
          ['作物估产', s?.drought ? '旱年减收' : '常年可耕']
        ],
        badges: ['自垦', adjCanal ? '通水' : '待渠'],
        actions: [
          act('canal', '引建水渠', { module: 'build', cmd: 'build:canal', nav: 'build:canal', primary: !adjCanal }),
          act('well', '增设水井', { module: 'build', cmd: 'build:well', nav: 'build:well' }),
          act('watershed', '水土灾荒卷', { module: 'domains', nav: 'domains:watershed', disabled: !governing, reason: governing ? '' : freeNote }),
          act('erase', '拆除农田', { module: 'build', cmd: 'build:erase' })
        ]
      };
    }

    if (target.kind === 'village') {
      const vid = target.villageId || 'willow';
      const meta = s?.villages?.homes?.[vid] || VILLAGES[vid] || { name: target.name || '聚落', x: target.x ?? 0, z: target.z ?? 0 };
      const rows = (s?.villages?.rows || []).filter(r => r.home === vid);
      const pop = rows.length || (vid === 'willow' ? 24 : vid === 'bridge' ? 42 : vid === 'spring' ? 54 : 0);
      const working = rows.filter(r => r.work).length;
      const studying = rows.filter(r => r.school).length;
      const displaced = rows.filter(r => r.displaced).length;
      const sick = rows.filter(r => r.sick).length;
      const debt = rows.filter(r => r.debt > 0).length;
      const health = sick >= 4 || displaced > 0 ? '急需赈济' : sick > 0 || debt > 3 ? '有所承压' : '安稳';
      const badges = [health];
      if (sick > 0) badges.push('告病 ' + sick);
      if (displaced > 0) badges.push('受灾 ' + displaced);
      const actions = [
        act('aid', '发赈粮', { module: 'watershed', cmd: 'aid:' + vid, disabled: !governing || !(vid in AREA_LABELS), reason: !governing ? freeNote : !(vid in AREA_LABELS) ? '仅限东渠三灌区' : '', primary: sick > 0 || displaced > 0 }),
        act('loan', '发赈贷', { module: 'watershed', cmd: 'loan:' + vid, disabled: !governing || !(vid in AREA_LABELS), reason: !governing ? freeNote : !(vid in AREA_LABELS) ? '仅限东渠三灌区' : '' }),
        act('return', '返村复耕', { module: 'watershed', cmd: 'return', disabled: !governing || !displaced, reason: !governing ? freeNote : !displaced ? '无待返户' : '' }),
        act('plant', '立新屯', { module: 'villages', cmd: 'plant', disabled: !governing, reason: governing ? '' : freeNote }),
        act('villages', '城乡家计卷', { module: 'domains', nav: 'domains:villages', disabled: !governing, reason: governing ? '' : freeNote })
      ];
      return {
        kind: 'village',
        title: target.name || meta.name,
        subtitle: '村落 · ' + coordLabel(target.x ?? meta.x, target.z ?? meta.z),
        rows: [
          ['在籍户数', pop + ' 户'],
          ['务工 / 在读', working + ' 户 / ' + studying + ' 人'],
          ['受灾 / 告病', displaced + ' 户 / ' + sick + ' 户'],
          ['负债户数', debt + ' 户'],
          ['村情评估', health]
        ],
        badges,
        actions
      };
    }

    // kind === 'building'
    const it = target.item || null;
    const pl = target.place || null;
    const bKind = it?.tool || pl?.kind || 'house';
    const x = it?.x ?? pl?.x ?? 0;
    const z = it?.z ?? pl?.z ?? 0;
    const name = it ? toolName(bKind) : (pl?.label || toolName(bKind));
    const tc = safeTenureCell(s, x, z);
    const tenureLabel = tc ? (TENURE_NAMES[tc.kind] + '（' + tc.owner + '）') : (it ? '官地/自建' : '原有地物');
    const rows = [
      ['类别', it ? '新建营造' : '原有地物'],
      ['位置', coordLabel(x, z)],
      ['地权', tenureLabel]
    ];
    if (it) rows.push(['占地', (it.w || 1) + ' × ' + (it.d || 1) + ' 格']);
    const badges = [toolName(bKind)];
    const actions = [];

    if (bKind === 'school' || bKind === 'academy') {
      const sc = s?.education?.schools?.find(v => v.x === x && v.z === z);
      rows.push(['学额占用', sc ? (sc.ids.length + '/' + sc.capacity + ' 人') : ('预估 ' + (bKind === 'academy' ? 16 : 12) + ' 席')]);
      badges.push(sc && !sc.active ? '待拨款' : '办学');
      actions.push(
        act('roster', '查学籍', { module: 'education', nav: 'education', primary: true, disabled: !governing, reason: governing ? '' : freeNote }),
        act('free', '免学费', { module: 'education', cmd: 'policy:free', disabled: !governing, reason: governing ? '' : freeNote }),
        act('aid', '助学补贴', { module: 'education', cmd: 'policy:aid', disabled: !governing, reason: governing ? '' : freeNote }),
        act('auto', '委招入塾', { module: 'education', cmd: 'auto', disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else if (bKind === 'clinic') {
      rows.push(['救护状态', s?.watershed?.sick ? ('待诊 ' + s.watershed.sick + ' 户') : '无急症']);
      actions.push(
        act('clinic', '派医巡诊', { module: 'watershed', cmd: 'clinic', primary: !!s?.watershed?.sick, disabled: !governing, reason: governing ? '' : freeNote }),
        act('watershed', '水土灾荒卷', { module: 'domains', nav: 'domains:watershed', disabled: !governing, reason: governing ? '' : freeNote }),
        act('econ', '查运维拨款', { module: 'economy', nav: 'economy', disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else if (bKind === 'granary' || bKind === 'depot') {
      rows.push(['官粮存量', s ? ((s.grain ?? 0) + ' 石') : '自由模式未记账']);
      actions.push(
        act('release', '开仓赈济', { module: 'economy', cmd: 'relief', primary: true, disabled: !governing, reason: governing ? '' : freeNote }),
        act('buy', '市易调粮', { module: 'economy', cmd: 'buy', disabled: !governing, reason: governing ? '' : freeNote }),
        act('econ', '粮仓总账', { module: 'economy', nav: 'economy', disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else if (bKind === 'wall' || bKind === 'gate') {
      const tier = Math.max(s?.frontier?.stage ?? 0, s?.city?.tier ? Math.min(3, s.city.tier) : 0);
      rows.push(['城墙等级', WALL_TIERS[Math.min(3, tier)]]);
      badges.push(WALL_TIERS[Math.min(3, tier)]);
      actions.push(
        act('up_wood', '升级木栅', { module: 'frontier', cmd: 'wall:wood', disabled: !governing || tier >= 1, reason: !governing ? freeNote : tier >= 1 ? '已达或高于木栅' : '' }),
        act('up_earth', '升级夯土', { module: 'frontier', cmd: 'wall:earth', disabled: !governing || tier >= 2, reason: !governing ? freeNote : tier >= 2 ? '已达或高于夯土' : '' }),
        act('up_brick', '升级包砖', { module: 'frontier', cmd: 'wall:brick', primary: tier < 3 && governing, disabled: !governing || tier >= 3, reason: !governing ? freeNote : tier >= 3 ? '已至包砖' : '' }),
        act('border', '城防卷', { module: 'domains', nav: 'domains:border', disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else if (bKind === 'house') {
      const h = s?.living?.houses?.find(v => v.x === x && v.z === z);
      rows.push(['宅院级别', h ? (h.level + ' 级 · 入住 ' + h.ids.length + '/' + h.capacity) : '民居（估容 8 户）']);
      actions.push(
        act('housing', '查户籍租户', { module: 'housing', nav: 'housing', primary: true, disabled: !governing, reason: governing ? '' : freeNote }),
        act('upgrade', '改建扩容', { module: 'borough', cmd: 'upgrade:' + x + ',' + z, disabled: !governing || (h?.level >= 3), reason: !governing ? freeNote : h?.level >= 3 ? '已至顶阶' : '' }),
        act('tenure', '查地契', { module: 'tenure', nav: 'tenure:' + x + ',' + z, disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else if (bKind === 'shop' || bKind === 'bazaar' || bKind === 'guild') {
      rows.push(['商市归属', s?.privateWorks?.lots?.some(l => l.x === x && l.z === z) ? '民产' : '官产/市肆']);
      actions.push(
        act('hire', '雇工名额', { module: 'employment', nav: 'employment', disabled: !governing, reason: governing ? '' : freeNote }),
        act('buy', '收购平价', { module: 'economy', cmd: 'buy', nav: 'economy', disabled: !governing, reason: governing ? '' : freeNote }),
        act('tax', '查商税行市', { module: 'domains', nav: 'domains:industry', primary: true, disabled: !governing, reason: governing ? '' : freeNote }),
        act('tenure', '查地契', { module: 'tenure', nav: 'tenure:' + x + ',' + z, disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else if (bKind === 'ruin' || bKind === 'rock' || bKind === 'tree') {
      rows.push(['清障用途', bKind === 'tree' ? '伐木收料，腾出建址' : '清理废石，平整地基']);
      badges.push('可清障');
      actions.push(
        act('clear', '清障收料', { module: it ? 'build' : 'frontier', cmd: it ? 'build:erase' : ('clear:' + x + ',' + z), primary: true }),
        act('salvage', '估测出料', { module: 'frontier', nav: 'frontier', disabled: !governing && !it, reason: governing || it ? '' : '赴任后计入工料' })
      );
    } else if (bKind === 'workshop') {
      rows.push(['工坊产能', '可雇 12 席 · 兼修手艺课']);
      actions.push(
        act('emp', '查工匠岗位', { module: 'employment', nav: 'employment', primary: true, disabled: !governing, reason: governing ? '' : freeNote }),
        act('ind', '产业丝路卷', { module: 'domains', nav: 'domains:industry', disabled: !governing, reason: governing ? '' : freeNote }),
        act('edu', '学徒带教', { module: 'education', nav: 'education', disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else if (bKind === 'well') {
      rows.push(['井灌范围', '半径 9 格 · 供邻田与民户汲水']);
      actions.push(
        act('water', '水土灾荒卷', { module: 'domains', nav: 'domains:watershed', primary: true, disabled: !governing, reason: governing ? '' : freeNote }),
        act('layer', '查看水利图层', { module: 'map-layers', cmd: 'layer:water' })
      );
    } else if (bKind === 'post') {
      rows.push(['驿站效用', '在途商队行程缩短 1 日']);
      actions.push(
        act('guard', '护送商队', { module: 'economy', cmd: 'economy:guard', primary: true, disabled: !governing, reason: governing ? '' : freeNote }),
        act('ind', '产业丝路卷', { module: 'domains', nav: 'domains:industry', disabled: !governing, reason: governing ? '' : freeNote }),
        act('layer', '查看交通图层', { module: 'map-layers', cmd: 'layer:transport' })
      );
    } else if (['watch', 'court', 'yamen', 'inspect', 'customs', 'fort'].includes(bKind)) {
      rows.push(['治所职能', bKind === 'fort' ? '边防驻军、稳固商道' : bKind === 'customs' ? '关市验货、征关税' : bKind === 'inspect' ? '监察平抑商帮加价' : '治安巡防、受理公案']);
      actions.push(
        act('justice', '官署司法卷', { module: 'domains', nav: 'domains:justice', primary: ['court', 'yamen', 'inspect'].includes(bKind), disabled: !governing, reason: governing ? '' : freeNote }),
        act('border', '边防军政卷', { module: 'domains', nav: 'domains:border', primary: bKind === 'fort', disabled: !governing, reason: governing ? '' : freeNote }),
        act('regions', '州郡朝局卷', { module: 'domains', nav: 'domains:regions', disabled: !governing, reason: governing ? '' : freeNote })
      );
    } else {
      actions.push(
        act('tenure', '查地契', { module: 'tenure', nav: 'tenure:' + x + ',' + z, disabled: !governing, reason: governing ? '' : freeNote }),
        act('inspect', '移近察看', { module: 'camera', cmd: 'focus:' + x + ',' + z })
      );
    }

    if (it && bKind !== 'ruin' && bKind !== 'rock' && bKind !== 'tree') {
      actions.push(act('erase', '拆除此处', { module: 'build', cmd: 'build:erase' }));
    }

    return {
      kind: 'building',
      title: name,
      subtitle: (it ? '新建营造' : '原有建筑') + ' · ' + coordLabel(x, z),
      rows,
      badges,
      actions
    };
  }

  function renderContextHtml(ctx) {
    if (!ctx) return '<div class="ml-ctx"><p class="ml-ctx-empty">未选中任何地物。</p></div>';
    const badges = (ctx.badges || []).map(b => {
      const cls = /待|警|灾|病|闭|关|险|盲/.test(b) ? ' warn' : /学成|通|办|安|已至/.test(b) ? ' good' : '';
      return '<span class="ml-ctx-badge' + cls + '">' + esc(b) + '</span>';
    }).join('');
    const rows = (ctx.rows || []).map(([k, v]) =>
      '<tr><th>' + esc(k) + '</th><td>' + esc(v) + '</td></tr>'
    ).join('');
    const actions = (ctx.actions || []).map(a =>
      '<button type="button" class="' + (a.primary ? 'primary' : '') + '"' +
      ' data-ctx-id="' + esc(a.id) + '"' +
      (a.module ? ' data-ctx-module="' + esc(a.module) + '"' : '') +
      (a.cmd ? ' data-ctx-cmd="' + esc(a.cmd) + '"' : '') +
      (a.nav ? ' data-ctx-nav="' + esc(a.nav) + '"' : '') +
      (a.disabled ? ' disabled title="' + esc(a.reason || '暂不可用') + '"' : '') +
      '>' + esc(a.label) +
      (a.disabled && a.reason ? '<span class="ml-ctx-note">' + esc(a.reason) + '</span>' : '') +
      '</button>'
    ).join('');
    return '<div class="ml-ctx" data-ctx-kind="' + esc(ctx.kind || '') + '">' +
      '<div class="ml-ctx-head">' +
        (ctx.subtitle ? '<span class="ml-ctx-sub">' + esc(ctx.subtitle) + '</span>' : '') +
        '<h3 class="ml-ctx-title">' + esc(ctx.title || '') + '</h3>' +
      '</div>' +
      (badges ? '<div class="ml-ctx-badges">' + badges + '</div>' : '') +
      (rows ? '<table class="ml-ctx-rows"><tbody>' + rows + '</tbody></table>' : '') +
      (actions ? '<div class="ml-ctx-actions">' + actions + '</div>' : '') +
    '</div>';
  }

  function mount(opts = {}) {
    const doc = opts.hud?.ownerDocument || root.document;
    const hud = opts.hud || doc?.querySelector?.('#hud');
    let layer = '';
    let tod = 'day';
    let open = false;
    let disposed = false;

    const el = doc.createElement('div');
    el.className = 'ml-root';
    el.innerHTML =
      '<div class="ml-drawer" role="region" aria-label="舆图图层" hidden>' +
        '<div class="ml-head"><div><strong>舆图图层</strong><small>十类专题</small></div>' +
        '<button type="button" class="ml-close" title="收起（V）" aria-label="收起">×</button></div>' +
        '<div class="ml-grid">' +
          '<button type="button" data-layer="" aria-pressed="true">关</button>' +
          LAYERS.map(l => '<button type="button" data-layer="' + esc(l.id) + '" title="' + esc(l.desc) + '" aria-pressed="false">' + esc(l.name) + '</button>').join('') +
        '</div>' +
        '<div class="ml-section">' +
          '<div class="ml-label"><span>时辰光影</span></div>' +
          '<div class="ml-tod">' +
            TODS.map(t => '<button type="button" data-tod="' + esc(t.id) + '" aria-pressed="' + (t.id === 'day' ? 'true' : 'false') + '">' + esc(t.label) + '</button>').join('') +
          '</div>' +
        '</div>' +
        '<div class="ml-section ml-meta" hidden>' +
          '<div class="ml-label"><span>图例</span><span class="ml-active-name"></span></div>' +
          '<div class="ml-legend"></div>' +
          '<div class="ml-desc"></div>' +
          '<div class="ml-summary"></div>' +
        '</div>' +
        '<div class="ml-hover">移至图格察看详情</div>' +
      '</div>' +
      '<button type="button" class="ml-toggle" aria-expanded="false" data-active="false" title="展开舆图图层（V）">' +
        '<span class="ml-dot" aria-hidden="true"></span><span>舆图图层</span><span class="ml-key">V</span>' +
      '</button>';

    if (hud?.appendChild) hud.appendChild(el);
    const drawer = el.querySelector('.ml-drawer');
    const toggleBtn = el.querySelector('.ml-toggle');
    const closeBtn = el.querySelector('.ml-close');
    const metaEl = el.querySelector('.ml-meta');
    const activeNameEl = el.querySelector('.ml-active-name');
    const legendEl = el.querySelector('.ml-legend');
    const descEl = el.querySelector('.ml-desc');
    const summaryEl = el.querySelector('.ml-summary');
    const hoverEl = el.querySelector('.ml-hover');

    function syncButtons() {
      for (const b of el.querySelectorAll('[data-layer]')) {
        b.setAttribute('aria-pressed', String(b.dataset.layer === layer));
      }
      for (const b of el.querySelectorAll('[data-tod]')) {
        b.setAttribute('aria-pressed', String(b.dataset.tod === tod));
      }
      toggleBtn.setAttribute('data-active', String(!!layer));
      toggleBtn.setAttribute('aria-expanded', String(open));
    }

    function sync(data) {
      if (disposed) return;
      if (!data || !data.layerId || data.layerId !== layer) {
        metaEl.hidden = true;
        return;
      }
      metaEl.hidden = false;
      activeNameEl.textContent = data.name || '';
      descEl.textContent = data.desc || '';
      summaryEl.textContent = data.summary || '';
      legendEl.innerHTML = (data.legend || []).map(it =>
        '<span class="ml-legend-item"><span class="ml-swatch" style="background:' + esc(it.color) + '"></span>' + esc(it.label) + '</span>'
      ).join('');
    }

    function setLayer(id) {
      const next = id && LAYER_MAP.has(id) ? id : '';
      if (next === layer) return;
      layer = next;
      if (!layer) metaEl.hidden = true;
      syncButtons();
      opts.onLayer?.(layer);
    }

    function setTod(next) {
      if (!TODS.some(t => t.id === next)) return;
      if (next === tod) return;
      tod = next;
      syncButtons();
      opts.onTod?.(tod);
    }

    function toggle(force) {
      const next = typeof force === 'boolean' ? force : !open;
      if (next === open) return open;
      open = next;
      drawer.hidden = !open;
      syncButtons();
      if (!open) opts.onClose?.();
      return open;
    }

    function setHover(cellText) {
      hoverEl.textContent = cellText || '移至图格察看详情';
    }

    toggleBtn.addEventListener('click', () => toggle());
    closeBtn.addEventListener('click', () => toggle(false));
    el.addEventListener('click', e => {
      const lb = e.target?.closest?.('[data-layer]');
      if (lb) { setLayer(lb.dataset.layer); return; }
      const tb = e.target?.closest?.('[data-tod]');
      if (tb) setTod(tb.dataset.tod);
    });

    function onKey(e) {
      if (disposed || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      if (doc.querySelector?.('dialog[open]')) return;
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        toggle(false);
      }
    }
    root.addEventListener?.('keydown', onKey);

    return {
      setLayer,
      getLayer: () => layer,
      setTod,
      getTod: () => tod,
      toggle,
      setHover,
      isOpen: () => open,
      sync,
      dispose() {
        disposed = true;
        root.removeEventListener?.('keydown', onKey);
        el.remove?.();
      }
    };
  }

  root.countyMapLayers = Object.freeze({
    layers: LAYERS,
    tods: TODS,
    compute,
    clearCache,
    mount,
    drawOverlay,
    drawMini,
    describeCell,
    buildContext,
    renderContextHtml
  });
})(globalThis);
