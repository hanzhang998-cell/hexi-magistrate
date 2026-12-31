// 全县舆图程序化生成。以确定性图号统筹高程、水系、三村十七田、路网与资源分布。
(function (root) {
  'use strict';

  const biomes = Object.freeze([
    {
      id: 'oasis',
      name: '绿洲',
      desc: '泉眼密布，胡杨翠柳环岸，地下水浅，沃野连片，最宜耕植兴村。',
      trait: '泉茂田丰',
      bonus: { defense: 0, wood: 20, stone: -10, water: 30, pasture: 10, sandRisk: -20, floodRisk: 10 },
      palette: {
        base: '#d9d6b0', low: '#b8cca6', high: '#c3bc95', cliff: '#8f8470',
        water: '#6ea2a1', bank: '#c3ae86', grass: '#84a363', tree: '#5e7e4f'
      }
    },
    {
      id: 'gobi',
      name: '戈壁',
      desc: '砾石平展，雅丹孤岩错落，采石甚便，水泉稀薄，须防春沙侵扰。',
      trait: '石丰地阔',
      bonus: { defense: 10, wood: -25, stone: 35, water: -30, pasture: -15, sandRisk: 30, floodRisk: -20 },
      palette: {
        base: '#dfc59c', low: '#cbb48d', high: '#cfb089', cliff: '#9b7f64',
        water: '#789fa0', bank: '#c9a97f', grass: '#aba46f', tree: '#b59448'
      }
    },
    {
      id: 'foothill',
      name: '山麓',
      desc: '祁连余脉层台叠起，雪融溪流穿阶而下，林石并济，险要易守。',
      trait: '台叠林石',
      bonus: { defense: 20, wood: 15, stone: 20, water: 5, pasture: 0, sandRisk: -15, floodRisk: -15 },
      palette: {
        base: '#d6c8a7', low: '#bdd0b2', high: '#beaf8d', cliff: '#7d7569',
        water: '#689ea7', bank: '#b8a586', grass: '#889e6a', tree: '#5b7650'
      }
    },
    {
      id: 'valley',
      name: '河谷',
      desc: '宽阔河湾沙洲交错，冲积平川肥沃，引水至便，河岸缓阔而水患稍减。',
      trait: '川阔水便',
      bonus: { defense: 5, wood: 10, stone: -5, water: 25, pasture: 15, sandRisk: -15, floodRisk: -25 },
      palette: {
        base: '#d9d1ab', low: '#b9cbb2', high: '#c4ba99', cliff: '#8d816f',
        water: '#669fa6', bank: '#c8b48c', grass: '#7e9f63', tree: '#698658'
      }
    },
    {
      id: 'frontier',
      name: '边塞',
      desc: '两山夹峙成关隘，古烽燧与废址星布，可拆集木石，扼道守备最坚。',
      trait: '隘险多废',
      bonus: { defense: 35, wood: 10, stone: 25, water: -15, pasture: -10, sandRisk: 15, floodRisk: -20 },
      palette: {
        base: '#d7be98', low: '#c2b08d', high: '#be9f7e', cliff: '#786859',
        water: '#73979a', bank: '#bc9f79', grass: '#9c9665', tree: '#a87d43'
      }
    },
    {
      id: 'steppe',
      name: '草原',
      desc: '缓坡起伏，天然草场辽阔连绵，水草相依，最宜畜牧养马与通商驿运。',
      trait: '草阔宜牧',
      bonus: { defense: -5, wood: 0, stone: -10, water: 10, pasture: 40, sandRisk: 5, floodRisk: -10 },
      palette: {
        base: '#d8d59f', low: '#c2cf9e', high: '#c8c48a', cliff: '#93876e',
        water: '#72a3a2', bank: '#c4b183', grass: '#8eaa5b', tree: '#7f9354'
      }
    }
  ]);

  const biomeById = Object.freeze(Object.fromEntries(biomes.map(b => [b.id, b])));
  const biomeIndexMap = Object.fromEntries(biomes.map((b, i) => [b.id, i]));

  const sizes = Object.freeze({
    compact: Object.freeze({ id: 'compact', name: '紧凑县境', halfX: 56, halfZ: 45, w: 113, d: 91 }),
    standard: Object.freeze({ id: 'standard', name: '标准县境', halfX: 68, halfZ: 55, w: 137, d: 111 }),
    vast: Object.freeze({ id: 'vast', name: '广袤县境', halfX: 84, halfZ: 68, w: 169, d: 137 })
  });
  const sizeIndexMap = { compact: 0, standard: 1, vast: 2 };

  const PRECEDENCE = {
    road: 1,
    pasture: 2,
    field: 2,
    tree: 3,
    rock: 3,
    ruin: 3,
    pond: 4,
    house: 4,
    hut: 4,
    tent: 4,
    yamen: 4,
    well: 4,
    stall: 4,
    shop: 4,
    inn: 4,
    temple: 4,
    store: 4,
    camp: 4,
    mill: 4,
    beacon: 4,
    river: 5,
    canal: 5,
    wall: 6,
    gate: 7,
    bridge: 8
  };

  const clamp = (n, lo, hi) => (n < lo ? lo : n > hi ? hi : n);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = t => t * t * (3 - 2 * t);

  function hashSeed(...parts) {
    let h = 0x811c9dc5;
    for (let i = 0; i < parts.length; i++) {
      h ^= (parts[i] | 0);
      h = Math.imul(h, 0x01000193);
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seed) {
    const f = mulberry32(seed);
    return {
      next: f,
      range: (lo, hi) => lo + (hi - lo) * f(),
      int: (lo, hi) => lo + Math.floor(f() * (hi - lo + 1)),
      pick: arr => arr[Math.floor(f() * arr.length)],
      shuffle(arr) {
        const out = arr.slice();
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(f() * (i + 1));
          const tmp = out[i];
          out[i] = out[j];
          out[j] = tmp;
        }
        return out;
      }
    };
  }

  // 连续二维值噪声，用于生成平缓起伏的台地、山脊与沙丘。
  function makeNoise2D(seed) {
    const perm = (ix, iz) => {
      let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ seed;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const sample = (x, z) => {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      const fx = smoothstep(x - ix);
      const fz = smoothstep(z - iz);
      const a = perm(ix, iz);
      const b = perm(ix + 1, iz);
      const c = perm(ix, iz + 1);
      const d = perm(ix + 1, iz + 1);
      return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
    };
    return function fbm(x, z, octaves = 3) {
      let sum = 0;
      let amp = 0.5;
      let freq = 1;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        sum += sample(x * freq, z * freq) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
      }
      return sum / norm;
    };
  }

  function normalizeConfig(cfg) {
    if (cfg === undefined || cfg === null) {
      return { biome: 'oasis', size: 'standard', seed: 1731, walled: false };
    }
    if (typeof cfg !== 'object' || Array.isArray(cfg)) {
      throw new TypeError('舆图配置须为对象');
    }
    const biome = cfg.biome === undefined ? 'oasis' : cfg.biome;
    if (typeof biome !== 'string' || !Object.hasOwn(biomeById, biome)) {
      throw new Error('未知地貌类型：' + String(biome));
    }
    const size = cfg.size === undefined ? 'standard' : cfg.size;
    if (typeof size !== 'string' || !Object.hasOwn(sizes, size)) {
      throw new Error('未知县境规制：' + String(size));
    }
    const seed = cfg.seed === undefined ? 1731 : cfg.seed;
    if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 1 || seed > 999999) {
      throw new RangeError('舆图图号须为 1 至 999999 之整数');
    }
    const walled = cfg.walled === undefined ? false : cfg.walled;
    if (typeof walled !== 'boolean') {
      throw new TypeError('城郭开关须为布尔值');
    }
    return cfg.ink === true ? { biome, size, seed, walled, ink: true } : { biome, size, seed, walled };
  }

  // 新开局可补默认值，读档必须保留完整的原始地籍。旧版没有 ink，新版只写 true。
  function savedConfig(cfg) {
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) ||
        ['biome','size','seed','walled'].some(key => !Object.hasOwn(cfg,key) || cfg[key] === undefined) ||
        (Object.hasOwn(cfg,'ink') && cfg.ink !== true) ||
        (Object.hasOwn(cfg,'mapVersion') && cfg.mapVersion !== 3)) {
      throw Error('存档舆图配置无效');
    }
    return normalizeConfig(cfg);
  }

  function footprintBounds(p) {
    const x0 = Math.floor(p.x - (p.w - 1) / 2);
    const z0 = Math.floor(p.z - (p.d - 1) / 2);
    return [x0, z0, x0 + p.w - 1, z0 + p.d - 1];
  }

  function indexMarks(marks, bounds) {
    let b = bounds;
    if (!b) {
      let mx = 68;
      let mz = 55;
      for (let i = 0; i < marks.length; i++) {
        const p = marks[i];
        mx = Math.max(mx, Math.ceil(Math.abs(p.x) + p.w / 2));
        mz = Math.max(mz, Math.ceil(Math.abs(p.z) + p.d / 2));
      }
      b = { halfX: mx, halfZ: mz, w: mx * 2 + 1, d: mz * 2 + 1 };
    }
    const { halfX, halfZ, w, d } = b;
    const grid = new Array(w * d);
    for (let i = 0; i < marks.length; i++) {
      const p = marks[i];
      const prio = PRECEDENCE[p.kind] || 4;
      const [x0, z0, x1, z1] = footprintBounds(p);
      const lx = Math.max(-halfX, x0);
      const rx = Math.min(halfX, x1);
      const tz = Math.max(-halfZ, z0);
      const bz = Math.min(halfZ, z1);
      for (let z = tz; z <= bz; z++) {
        const row = (z + halfZ) * w;
        for (let x = lx; x <= rx; x++) {
          const idx = row + x + halfX;
          const prev = grid[idx];
          if (!prev || prio >= (PRECEDENCE[prev.kind] || 4)) {
            grid[idx] = p;
          }
        }
      }
    }
    return function at(x, z) {
      if (!Number.isInteger(x) || !Number.isInteger(z)) return undefined;
      if (x < -halfX || x > halfX || z < -halfZ || z > halfZ) return undefined;
      return grid[(z + halfZ) * w + x + halfX];
    };
  }

  // 最小二叉堆，用于全县加权寻路。
  function createMinHeap() {
    const nodes = [];
    const costs = [];
    return {
      get size() { return nodes.length; },
      push(node, cost) {
        let i = nodes.length;
        nodes.push(node);
        costs.push(cost);
        while (i > 0) {
          const parent = (i - 1) >> 1;
          if (costs[parent] <= cost) break;
          nodes[i] = nodes[parent];
          costs[i] = costs[parent];
          i = parent;
        }
        nodes[i] = node;
        costs[i] = cost;
      },
      pop() {
        const top = nodes[0];
        const lastN = nodes.pop();
        const lastC = costs.pop();
        if (nodes.length > 0) {
          let i = 0;
          const len = nodes.length;
          while (true) {
            const left = (i << 1) + 1;
            const right = left + 1;
            let smallest = i;
            let minC = lastC;
            if (left < len && costs[left] < minC) { smallest = left; minC = costs[left]; }
            if (right < len && costs[right] < minC) { smallest = right; minC = costs[right]; }
            if (smallest === i) break;
            nodes[i] = nodes[smallest];
            costs[i] = costs[smallest];
            i = smallest;
          }
          nodes[i] = lastN;
          costs[i] = lastC;
        }
        return top;
      }
    };
  }

  // 生成初始城垣（奇数半宽与半深，全部拆分为整数中心、奇数尺寸，转角只计横墙）。
  function makeStarterWalls(rx, rz) {
    const result = [];
    const name = '夯土城墙';
    const add = (kind, x, z, w, d, label, rotation) => {
      result.push({ kind, x, z, w, d, label, rotation, stage: 2, front: true });
    };
    const vLen = rz - 3; // 偶数：拆分两段奇数墙身，确保中心格坐标严格为整数
    const seg1 = vLen % 4 === 0 ? vLen / 2 + 1 : Math.floor(vLen / 2);
    const seg2 = vLen - seg1;
    const mid1 = 3 + (seg1 - 1) / 2;
    const mid2 = 3 + seg1 + (seg2 - 1) / 2;

    for (const side of [-1, 1]) {
      add('gate', 0, side * rz, 5, 1, side < 0 ? '北门' : '南门', side < 0 ? 2 : 0);
      add('gate', side * rx, 0, 1, 5, side < 0 ? '西门' : '东门', side < 0 ? 3 : 1);
      for (const half of [-1, 1]) {
        add('wall', half * (rx + 3) / 2, side * rz, rx - 2, 1, name, 0);
        add('wall', side * rx, half * mid1, 1, seg1, name, 1);
        add('wall', side * rx, half * mid2, 1, seg2, name, 1);
      }
    }
    return result;
  }

  // 勘图换街形和正式落图复用同一组随机抽样，不需为挑图号反复计算全县地势。
  function inkFrame(config, seed = config.seed) {
    const size=sizeIndexMap[config.size];
    const wallRX=13+size*2,wallRZ=11+size*2;
    const lanes=makeRng(hashSeed(seed,biomeIndexMap[config.biome],size,901,config.walled?1:0));
    const L=-lanes.int(5,wallRX-6), R=lanes.int(5,wallRX-6);
    const U=-lanes.int(4,wallRZ-6), D=lanes.int(4,wallRZ-6);
    return {lanes,L,R,U,D,shape:lanes.int(0,1),wallRX,wallRZ};
  }

  function nextInkSeed(cfg) {
    const config=normalizeConfig(cfg);
    const shape=inkFrame(config).shape;
    for(let seed=config.seed%999999+1;seed!==config.seed;seed=seed%999999+1){
      if(inkFrame(config,seed).shape!==shape)return seed;
    }
    throw Error('未找到另一种街形');
  }

  function makeLayoutCore(config, clearedList) {
    const biome = biomeById[config.biome];
    const bounds = sizes[config.size];
    const { halfX, halfZ, w: gridW, d: gridD } = bounds;
    const bIdx = biomeIndexMap[config.biome];
    const sIdx = sizeIndexMap[config.size];
    const totalCells = gridW * gridD;
    const cellIdx = (x, z) => (z + halfZ) * gridW + (x + halfX);
    const inBounds = (x, z) => x >= -halfX && x <= halfX && z >= -halfZ && z <= halfZ;

    // 独立随机流，避免增删某一环节改变其余地形与河道分布。
    const rngRiver = makeRng(hashSeed(config.seed, bIdx, sIdx, 101));
    const rngTerrain = makeRng(hashSeed(config.seed, bIdx, sIdx, 202));
    const rngVillage = makeRng(hashSeed(config.seed, bIdx, sIdx, 303));
    const rngCore = makeRng(hashSeed(config.seed, bIdx, sIdx, 404, config.walled ? 1 : 0));
    const rngRes = makeRng(hashSeed(config.seed, bIdx, sIdx, 505));
    const rngEstate = makeRng(hashSeed(config.seed, bIdx, sIdx, 606));
    const ink = config.ink === true;
    const frame = inkFrame(config);
    const {lanes,wallRX,wallRZ}=frame;
    const roads = makeRng(hashSeed(config.seed, bIdx, sIdx, 902));
    const banks = makeRng(hashSeed(config.seed, bIdx, sIdx, 903));
    const gates = {};
    let formName, inkPlot, inkPlain;
    const noiseElev = makeNoise2D(hashSeed(config.seed, bIdx, sIdx, 707));
    const noiseDetail = makeNoise2D(hashSeed(config.seed, bIdx, sIdx, 808));

    // 河道方位与弯度，确保远离县城核心至少 20 格，且两岸保留足够村田纵深。
    const rs = rngRiver.next() < 0.65 ? 1 : -1; // 1: 东侧河，-1: 西侧河
    const flipZ = rngRiver.next() < 0.5 ? 1 : -1;
    const baseRatio = config.size === 'compact' ? 0.55 : config.size === 'standard' ? 0.535 : 0.54;
    const riverBase = Math.round(halfX * baseRatio) + rngRiver.int(-1, 1);
    const amp1 = ink ? rngRiver.range(3.8, [6.8,4.5,5.7,9.4,4.9,7.5][bIdx]) :
      rngRiver.range(2.2, config.biome === 'valley' ? 5.2 : 3.6);
    const amp2 = rngRiver.range(0.9, 1.9);
    const f1 = rngRiver.range(0.068, 0.095);
    const f2 = rngRiver.range(0.14, 0.195);
    const p1 = rngRiver.range(0, Math.PI * 2);
    const p2 = rngRiver.range(0, Math.PI * 2);
    const baseHalfW = config.biome === 'valley' ? rngRiver.range(2.7, 3.15) : rngRiver.range(2.05, 2.35);
    const minRiverAbs = config.size === 'compact' ? 26 : config.size === 'standard' ? 30 : 36;
    const maxRiverAbs = halfX - (config.size === 'compact' ? 21 : config.size === 'standard' ? 25 : 30);

    function riverX(z) {
      const wave = amp1 * Math.sin(z * f1 + p1) + amp2 * Math.sin(z * f2 + p2);
      return rs * clamp(riverBase + wave, minRiverAbs, maxRiverAbs);
    }

    function riverWidthAt(z) {
      const pulse = config.biome === 'valley'
        ? 0.48 * Math.max(0, Math.sin(z * 0.08 + p2))
        : 0.22 * Math.sin(z * 0.11 + p1);
      return baseHalfW + pulse;
    }

    // 主河水体掩码与谷地沙洲坐标
    const riverMask = new Uint8Array(totalCells);
    const tribMask = new Uint8Array(totalCells);
    const riverBoundsByZ = new Array(gridD);
    for (let z = -halfZ; z <= halfZ; z++) {
      const rx = riverX(z);
      const hw = riverWidthAt(z);
      let lo = Infinity;
      let hi = -Infinity;
      const startX = Math.max(-halfX, Math.floor(rx - hw - 1));
      const endX = Math.min(halfX, Math.ceil(rx + hw + 1));
      for (let x = startX; x <= endX; x++) {
        if (Math.abs(x - rx) <= hw) {
          riverMask[cellIdx(x, z)] = 1;
          if (x < lo) lo = x;
          if (x > hi) hi = x;
        }
      }
      riverBoundsByZ[z + halfZ] = [lo, hi, rx, hw];
    }

    // 绿洲、山麓、河谷加注一条雪融支流/泉溪，远离中心城郭。
    const tribInfo = [];
    if (config.biome === 'oasis' || config.biome === 'foothill' || config.biome === 'valley') {
      const tribSignZ = -flipZ;
      const edgeX = -rs * halfX;
      const startZ = tribSignZ * rngRiver.int(Math.round(halfZ * 0.62), Math.round(halfZ * 0.8));
      const endZ = tribSignZ * rngRiver.int(Math.round(halfZ * 0.72), Math.round(halfZ * 0.86));
      const stepDir = rs;
      const steps = Math.abs(Math.round(riverX(endZ)) - edgeX);
      for (let s = 0; s <= steps; s++) {
        const t = s / Math.max(1, steps);
        const cx = edgeX + stepDir * s;
        const cz = Math.round(lerp(startZ, endZ, t) + Math.sin(t * Math.PI * 2.4 + p1) * 3.0);
        if (!inBounds(cx, cz)) continue;
        if (riverMask[cellIdx(cx, cz)]) break;
        if (Math.abs(cx) <= 22 && Math.abs(cz) <= 18) continue;
        tribMask[cellIdx(cx, cz)] = 1;
        tribInfo.push([cx, cz]);
        if (config.biome === 'valley' && inBounds(cx, cz + 1) && !riverMask[cellIdx(cx, cz + 1)]) {
          tribMask[cellIdx(cx, cz + 1)] = 1;
        }
      }
    }

    // 主城城垣半宽（奇数），无墙初址亦以同一平地核心区留白。
    const coreHalfX = wallRX + 2;
    const coreHalfZ = wallRZ + 2;

    // 预计算各村田锚点与河渡坐标
    const bridgeZ = ink ? -flipZ * roads.int(3, 7) : 0;
    const northFordZ = -Math.round(halfZ * 0.62) + rngRiver.int(-2, 2);
    const southFordZ = Math.round(halfZ * 0.62) + rngRiver.int(-2, 2);
    const fordZs = [northFordZ, southFordZ];
    if (config.size === 'vast') fordZs.push(rngRiver.int(-22, -16) * flipZ);

    const fords = fordZs.map((fz, i) => {
      const z = clamp(fz, -halfZ + 6, halfZ - 6);
      const rx = riverX(z);
      const hw = riverWidthAt(z);
      const w = Math.round(hw * 2) + 3;
      const names = ['北河滩', '南河滩', '浅滩渡口'];
      return {
        x: Math.round(rx),
        z,
        w: w % 2 === 0 ? w + 1 : w,
        d: 3,
        label: names[i] || '河滩渡口'
      };
    });

    // 确保高程场区分六种地貌
    const tiers = new Uint8Array(totalCells);
    const elevs = new Float32Array(totalCells);
    const heights = new Float32Array(totalCells);

    // 边塞峡谷中心曲线（东西走向丝路豁口）
    const passAmp = rngTerrain.range(4, 7);
    const passPhase = rngTerrain.range(0, Math.PI * 2);
    const passHalfH = config.size === 'compact' ? 13 : config.size === 'standard' ? 16 : 19;

    for (let z = -halfZ; z <= halfZ; z++) {
      const [rLo, rHi, rx, hw] = riverBoundsByZ[z + halfZ];
      const nz = z / halfZ;
      const passZ = Math.sin(z * 0 + (z / halfZ) * 0.5) + passAmp * Math.sin(0.05 * z + passPhase);
      for (let x = -halfX; x <= halfX; x++) {
        const idx = cellIdx(x, z);
        if (riverMask[idx] || tribMask[idx]) {
          const distCenter = riverMask[idx] ? Math.abs(x - rx) / Math.max(0.5, hw) : 0.4;
          tiers[idx] = 0;
          elevs[idx] = -0.3 + 0.1 * clamp(distCenter, 0, 1);
          heights[idx] = -0.18;
          continue;
        }
        const nx = x / halfX;
        const n1 = noiseElev(x * 0.042, z * 0.042, 4);
        const n2 = noiseDetail(x * 0.095, z * 0.095, 3);
        const riverDist = Math.min(Math.abs(x - (rLo === Infinity ? rx : rLo)), Math.abs(x - (rHi === -Infinity ? rx : rHi)));
        const edgeDist = Math.min(halfX - Math.abs(x), halfZ - Math.abs(z));
        const edgeFactor = clamp(1 - edgeDist / 16, 0, 1);

        let raw = n1 * 0.72 + n2 * 0.28;
        let tier = 2;
        let extra = 0;

        if (config.biome === 'oasis') {
          raw += edgeFactor * 0.22 - (riverDist < 12 ? 0.16 : 0);
          if (riverDist <= 6 || (n1 < 0.38 && edgeFactor < 0.35)) tier = 1;
          else if (edgeFactor > 0.62 && raw > 0.80) { tier = 4; extra = raw - 0.80; }
          else if (edgeFactor > 0.36 && raw > 0.68) tier = 3;
        } else if (config.biome === 'gobi') {
          raw += edgeFactor * 0.16;
          // 风成沙垄呈斜列，低缓的鞍部仍能过车。
          const dune=ink && riverDist>8 && Math.abs(Math.sin(.094*x+.147*z+passPhase+n1*4))>.92;
          if (riverDist <= 2) tier = 1;
          else if (n1 > 0.81 && n2 > 0.56 && edgeFactor > 0.2) { tier = 4; extra = (n1 - 0.78) * 1.4; }
          else if (n1 > 0.76 && edgeFactor > 0.15 || dune && n1>.49) tier = 3;
        } else if (config.biome === 'foothill') {
          // 祁连余脉自南而北及远翼层叠抬升，保留中央驿道走廊。
          const spur=ink ? .20*Math.sin(x*.117+passPhase)+.12*Math.cos(x*.206+z*.04+p2) : 0;
          const southSlope = clamp((nz + 0.22 + spur) * 0.72, 0, 1);
          const flankSlope = Math.max(0, Math.abs(nx) - 0.42) * 0.85;
          const score = raw * 0.55 + southSlope * 0.58 + flankSlope * 0.38 + edgeFactor * 0.28;
          if (riverDist <= 3 && southSlope < 0.5) tier = 1;
          else if (score > 0.86) { tier = 4; extra = score - 0.86; }
          else if (score > 0.62) tier = 3;
          else tier = 2;
        } else if (config.biome === 'valley') {
          const valleyWall = clamp((riverDist - 22) / Math.max(12, halfX * 0.38), 0, 1);
          const farEdge = Math.max(0, Math.abs(nx) - 0.68) * 0.9;
          const score = raw * 0.55 + valleyWall * 0.42 + farEdge * 0.45 + edgeFactor * 0.18;
          if (riverDist <= 9) tier = 1;
          else if (score > 0.88 && riverDist > 26) { tier = 4; extra = score - 0.88; }
          else if (score > 0.69) tier = 3;
          else tier = 2;
        } else if (config.biome === 'frontier') {
          // 两翼夹山成隘：南北山脊收束东西丝路关道，保留河谷南北通廊。
          const valleyAxis=ink ? flipZ*(.14*x+passAmp*Math.sin(x*.091+passPhase)) : passZ*.25;
          const canyonOffset = Math.abs(z - valleyAxis);
          const ridgeBand = clamp((canyonOffset - passHalfH * 0.82) / Math.max(8, halfZ * 0.28), 0, 1);
          const cornerBonus = clamp((Math.abs(nx) - 0.34) * 1.15, 0, 1);
          const score = raw * 0.46 + ridgeBand * 0.68 * (0.45 + cornerBonus * 0.85) + edgeFactor * 0.16;
          if (riverDist <= 2) tier = 1;
          else if (score > 0.81 && riverDist > 7) { tier = 4; extra = score - 0.81; }
          else if (score > 0.57) tier = 3;
          else tier = 2;
        } else {
          // 草原缓丘连绵，鲜有险崖。
          const roll = raw + edgeFactor * 0.14;
          if (riverDist <= 4) tier = 1;
          else if (roll > 0.89 && edgeFactor > 0.58) { tier = 4; extra = roll - 0.89; }
          else if (roll > 0.59) tier = 3;
          else tier = 2;
        }

        // 平坦保护带：城郭核心、河岸滩地、四大边关通道、渡口。
        if (Math.abs(x) <= coreHalfX + 3 && Math.abs(z) <= coreHalfZ + 3) {
          tier = 2;
          extra = 0;
        } else if (riverDist <= 4 && tier === 4) {
          tier = 1;
          extra = 0;
        } else if (!ink && Math.abs(z - bridgeZ) <= 3 && tier === 4) {
          tier = 2;
          extra = 0;
        } else if (!ink && Math.abs(x) <= 3 && Math.abs(z) >= halfZ - 14 && tier === 4) {
          tier = 2;
          extra = 0;
        } else if (!ink && edgeDist <= 4 && (Math.abs(x) <= 4 || Math.abs(z) <= 4)) {
          tier = tier === 4 ? 2 : tier;
          extra = 0;
        }

        tiers[idx] = tier;
        if (tier === 1) {
          elevs[idx] = 0.0 + (n2 - 0.5) * 0.06;
          heights[idx] = 0;
        } else if (tier === 2) {
          elevs[idx] = 0.18 + (n2 - 0.5) * 0.08;
          heights[idx] = 0;
        } else if (tier === 3) {
          elevs[idx] = 0.42 + (raw - 0.5) * 0.18;
          heights[idx] = 0.32;
        } else {
          const ridge = clamp(1.2 + extra * 13.5 + n2 * 2.2, 1.2, 9.5);
          elevs[idx] = ridge;
          heights[idx] = clamp(1.2 + extra * 10.0 + n2 * 1.6, 1.2, 7.5);
        }
      }
    }

    // 渡口两岸整平，保证随时可修筑新桥。
    for (const f of fords) {
      for (let dz = -3; dz <= 3; dz++) {
        const z = f.z + dz;
        if (z < -halfZ || z > halfZ) continue;
        const [rLo, rHi] = riverBoundsByZ[z + halfZ];
        for (let dx = -5; dx <= 5; dx++) {
          for (const sideBase of [rLo, rHi]) {
            if (!Number.isFinite(sideBase)) continue;
            const x = sideBase + dx;
            if (!inBounds(x, z)) continue;
            const idx = cellIdx(x, z);
            if (!riverMask[idx] && !tribMask[idx]) {
              tiers[idx] = 1;
              elevs[idx] = 0.0;
              heights[idx] = 0;
            }
          }
        }
      }
    }

    // 地物占用表（严格避免重叠）
    const used = new Uint8Array(totalCells);
    const marks = [];
    const reserved = new Uint8Array(totalCells); // 渡口与河岸留白，禁放杂石树木
    let nextResourceId = 1;

    function flattenRect(x, z, w, d, tierVal) {
      const x0 = Math.floor(x - (w - 1) / 2);
      const z0 = Math.floor(z - (d - 1) / 2);
      for (let j = z0; j < z0 + d; j++) {
        for (let i = x0; i < x0 + w; i++) {
          if (!inBounds(i, j)) continue;
          const idx = cellIdx(i, j);
          if (riverMask[idx] || tribMask[idx]) continue;
          tiers[idx] = tierVal;
          elevs[idx] = tierVal === 1 ? 0.0 : tierVal === 3 ? 0.42 : 0.18;
          heights[idx] = tierVal === 3 ? 0.32 : 0;
        }
      }
    }

    function markReserved(x, z, w, d) {
      const x0 = Math.floor(x - (w - 1) / 2);
      const z0 = Math.floor(z - (d - 1) / 2);
      for (let j = z0; j < z0 + d; j++) {
        for (let i = x0; i < x0 + w; i++) {
          if (inBounds(i, j)) reserved[cellIdx(i, j)] = 1;
        }
      }
    }

    for (const f of fords) markReserved(f.x, f.z, f.w + 4, 5);

    function canPlace(x, z, w, d, opts = {}) {
      const x0 = Math.floor(x - (w - 1) / 2);
      const z0 = Math.floor(z - (d - 1) / 2);
      const x1 = x0 + w - 1;
      const z1 = z0 + d - 1;
      if (x0 < -halfX || x1 > halfX || z0 < -halfZ || z1 > halfZ) return false;
      const pad = opts.pad || 0;
      for (let j = z0 - pad; j <= z1 + pad; j++) {
        for (let i = x0 - pad; i <= x1 + pad; i++) {
          if (!inBounds(i, j)) continue;
          const idx = cellIdx(i, j);
          const insideSelf = i >= x0 && i <= x1 && j >= z0 && j <= z1;
          if (insideSelf) {
            if (!opts.allowUsed && used[idx]) return false;
            if (!opts.allowWater && (riverMask[idx] || tribMask[idx])) return false;
            if (!opts.allowCliff && tiers[idx] === 4) return false;
            if (!opts.allowReserved && reserved[idx]) return false;
          } else if (opts.padAvoidUsed && used[idx]) {
            return false;
          }
        }
      }
      return true;
    }

    function addMark(kind, x, z, w, d, label, extra = null, force = false) {
      if (!force && !canPlace(x, z, w, d, { allowWater: kind === 'river' || kind === 'bridge' || kind === 'gate', allowUsed: kind === 'bridge' || kind === 'gate', allowCliff: kind === 'beacon', allowReserved: kind === 'river' || kind === 'bridge' || kind === 'road' || kind === 'gate' })) {
        return null;
      }
      const p = { kind, x, z, w, d, label, front: true };
      if (extra) Object.assign(p, extra);
      if (kind === 'tree' || kind === 'rock' || kind === 'ruin') {
        p.id = nextResourceId++;
      }
      marks.push(p);
      const x0 = Math.floor(x - (w - 1) / 2);
      const z0 = Math.floor(z - (d - 1) / 2);
      for (let j = z0; j < z0 + d; j++) {
        for (let i = x0; i < x0 + w; i++) {
          if (inBounds(i, j)) used[cellIdx(i, j)] = 1;
        }
      }
      return p;
    }

    // 1. 登记河道与支流（连续整数格条带，保证查询精度）
    for (let z = -halfZ; z <= halfZ; z++) {
      const [lo, hi] = riverBoundsByZ[z + halfZ];
      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        const w = hi - lo + 1;
        const cx = Math.floor((lo + hi) / 2);
        // 若为偶数宽，拆成不越界的整数心与宽，使每一格 riverMask 精确一致
        if (w % 2 === 1) {
          addMark('river', cx, z, w, 1, '祁连河', null, true);
        } else {
          addMark('river', lo, z, 1, 1, '祁连河', null, true);
          addMark('river', lo + w / 2, z, w - 1, 1, '祁连河', null, true);
        }
      }
    }
    // 支流标记
    for (let z = -halfZ; z <= halfZ; z++) {
      for (let x = -halfX; x <= halfX; x++) {
        const idx = cellIdx(x, z);
        if (tribMask[idx] && !riverMask[idx]) {
          addMark('river', x, z, 1, 1, '雪融溪', null, true);
        }
      }
    }

    // 谷地河中沙洲标记（位于主河宽段，避开渡口与主桥）
    const riverBars = [];
    if (config.biome === 'valley') {
      for (const bz of [-Math.round(halfZ * 0.34), Math.round(halfZ * 0.34)]) {
        if (Math.abs(bz - bridgeZ) < 10 || fordZs.some(fz => Math.abs(fz - bz) < 8)) continue;
        const rx = Math.round(riverX(bz));
        riverBars.push({ x: rx, z: bz, w: 1, d: 3, label: '河中沙洲' });
      }
    }

    // 2. 主桥（东津桥）跨越桥头东西两岸
    const [bLo, bHi] = riverBoundsByZ[bridgeZ + halfZ];
    let mainBridgeStart = bLo - 1;
    let mainBridgeEnd = bHi + 1;
    if ((mainBridgeEnd - mainBridgeStart + 1) % 2 === 0) mainBridgeEnd += 1;
    const mainBridgeW = mainBridgeEnd - mainBridgeStart + 1;
    const mainBridgeX = (mainBridgeStart + mainBridgeEnd) / 2;
    const mainBridge = addMark('bridge', mainBridgeX, bridgeZ, mainBridgeW, 3, '东津桥', { rotation: 1 }, true);
    // 确保桥头两岸平地
    flattenRect(mainBridgeStart - 1, bridgeZ, 3, 5, 1);
    flattenRect(mainBridgeEnd + 1, bridgeZ, 3, 5, 1);

    // 3. 县城核心区（默认无城墙开局；walled=true 时建初始夯土四门城垣）
    const townCoreMarks = [];
    const registerCore = (kind, x, z, w, d, label, extra) => {
      const m = addMark(kind, x, z, w, d, label, extra, kind === 'wall' || kind === 'gate' || kind === 'road');
      if (m) townCoreMarks.push(m);
      return m;
    };

    // 街坊以门前实际可走的格子选址。朝向依次为南、东、北、西，地籍记录旋转后的宽深。
    const streetFaces = [[0,1],[1,0],[0,-1],[-1,0]];
    function streetHouse(street, kind, label, tx, tz, options = {}) {
      const span = options.span || 3;
      const radius = options.radius || 60;
      let best, score = Infinity;
      for (const [x,z] of street) {
        if (Math.abs(x-tx)>radius+3 || Math.abs(z-tz)>radius+3) continue;
        for (let rotation=0;rotation<4;rotation++) {
          if (span>3 && rotation%2) continue;
          const [dx,dz] = streetFaces[rotation], cx=x-2*dx, cz=z-2*dz;
          const w=rotation%2?3:span, d=rotation%2?span:3;
          if (options.inner && (Math.abs(cx)+(w-1)/2>=wallRX || Math.abs(cz)+(d-1)/2>=wallRZ)) continue;
          if (!options.inner && Math.abs(cx)<=wallRX+3 && Math.abs(cz)<=wallRZ+3) continue;
          if (options.east && cx<2) continue;
          const dist = Math.hypot(cx-tx,cz-tz);
          if (dist>radius || !canPlace(cx,cz,w,d)) continue;
          const cost=dist+lanes.range(0,.75)+(options.south && rotation!==0 ? 15 : 0);
          if (cost<score) { best={cx,cz,w,d,rotation};score=cost; }
        }
      }
      if (!best) return null;
      const {cx,cz,w,d,rotation}=best;
      const extra={rotation,frontage:true};
      if (options.landmark) extra.landmark=true;
      if (!options.inner) flattenRect(cx,cz,w,d,2);
      return registerCore(kind,cx,cz,w,d,label,extra);
    }
    function inkTown() {
      // u 轴朝向主河，v 轴朝向水磨。关门错开，坊街在县城内各自接到街口。
      const {L,R,U,D,shape}=frame;
      const A=[L,U], B=[R,U], C=[R,D], F=[L,D];
      const n=shape?L:R, south=shape?R:L;
      const west=lanes.next()<.5?U:D, east=west===U?D:U;
      const streets=new Map();
      function lane(label,...points) {
        for(let i=1;i<points.length;i++) {
          let [x,z]=points[i-1];
          const [tx,tz]=points[i];
          if(x!==tx&&z!==tz)throw Error('街巷折点未对齐');
          for(;;) {
            const wx=x*rs||0,wz=z*flipZ||0;
            streets.set(cellIdx(wx,wz),[wx,wz,label]);
            if(x===tx&&z===tz)break;
            x+=Math.sign(tx-x);z+=Math.sign(tz-z);
          }
        }
      }
      const street=(...points)=>lane('坊巷',...points);
      const neck=config.walled?2:0;
      const entries=[
        [n,-wallRZ,n,U],[south,wallRZ,south,D],
        [-wallRX,west,L,west],[wallRX,east,R,east]
      ];
      for (const [u,v,a,b] of entries) {
        const x=u*rs,z=v*flipZ,side=Math.abs(u)===wallRX;
        const [dir,name,rot] = side ? (x>0?['east','东门',1]:['west','西门',3])
          : (z>0?['south','南门',0]:['north','北门',2]);
        gates[dir]={x,z};
        if(config.walled)registerCore('gate',x,z,side?3:5,side?5:3,name,{rotation:rot,stage:2});
        lane(side?'关市街':'迎宾巷',[u-(side?Math.sign(u)*neck:0),v-(side?0:Math.sign(v)*neck)],[a,b]);
      }
      if(config.walled){
        // 奇数墙段与单格角楼严丝合缝，城门前后各留一格门楼进深。
        function edge(horizontal,side,lo,hi){
          if(lo>hi)return;
          const length=hi-lo+1,span=length%2?length:length-1,mid=lo+(span-1)/2;
          registerCore('wall',horizontal?mid:side,horizontal?side:mid,horizontal?span:1,horizontal?1:span,'夯土城墙',{stage:2,rotation:horizontal?0:1});
          if(span<length)edge(horizontal,side,hi,hi);
        }
        for(const {x,z} of Object.values(gates)){
          const hor=Math.abs(z)===wallRZ,side=hor?z:x,mid=hor?x:z,r=hor?wallRX:wallRZ;
          edge(hor,side,1-r,mid-3);edge(hor,side,mid+3,r-1);
        }
        for(const x of [-wallRX,wallRX])for(const z of [-wallRZ,wallRZ])
          registerCore('wall',x,z,1,1,'戍城角楼',{stage:2,corner:true,rotation:0});
      }
      formName=[
        ['双泉环坊','柳井回街'],['驼市双街','沙埠长巷'],['叠台折巷','山驿曲街'],
        ['河埠双坊','津门夹巷'],['关厢瓮市','烽台折街'],['马市围街','牧场环巷']
      ][bIdx][shape];
      switch(biome.id){
        case 'oasis':
          lane('环泉街',A,B,C,F,A);
          street([0,U],[0,D]);
          if(shape)street([0,0],[R,0]);
          break;
        case 'gobi':
          lane('北骆市',A,B);lane('南骆市',F,C);
          street([0,U],[0,0],[shape?3:-3,0],[shape?3:-3,D]);
          street(A,[L,0]);street(C,[R,0]);
          break;
        case 'foothill':
          lane('叠台巷',F,[L,0],[0,0],[0,U],B);
          street(A,[L,0]);street(C,[R,0],[0,0]);
          street([shape?L:R,D],[0,D]);
          break;
        case 'valley': {
          lane('河埠街',B,C);lane('堤西街',A,F);
          const q=shape?2:-2;
          street([L,0],[0,0],[0,q],[R,q]);
          street(shape?A:F,[0,shape?U:D],[0,0]);
          break;
        }
        case 'frontier':
          lane('城防巡街',A,F,C,B);
          street([L,0],[0,0],[0,U],B);
          if(shape)street([R,0],[3,0]);
          break;
        case 'steppe':
          lane('马市围街',A,[L+2,U],[L+2,U-2],[R-2,U-2],[R-2,U],B,C,
            [R-2,D],[R-2,D+2],[L+2,D+2],[L+2,D],F,A);
          street(shape?[L,0]:[R,0],[0,0],[0,D+2]);
          break;
      }
      // 集场较宽，巷道较窄。无墙聚落只修门前土巷，保留城垣预定线。
      for(const [u,v] of [C,shape?A:F]){
        for(const dz of [-1,0,1])lane('集市',[u-1,v+dz],[u+1,v+dz]);
      }
      const streetCells=[...streets.values()];
      for(const [x,z,label] of streetCells)registerCore('road',x,z,1,1,label);
      if(!config.walled){
        for(const i of [-1,1]){
          markReserved(0,i*wallRZ,wallRX*2+1,1);
          markReserved(i*wallRX,0,1,wallRZ*2+1);
        }
        // 无墙时仍给玩家日后整座 5×3 门楼及四边城墙留足空地。
        for(const {x,z} of Object.values(gates)){
          const side=Math.abs(x)===wallRX;
          markReserved(x,z,side?3:5,side?5:3);
        }
      }
      const main=(kind,label,x,z,span=3,options={})=>{
        const opts={inner:true,landmark:true,...options};
        return streetHouse(streetCells,kind,label,x,z,{...opts,span})||
          streetHouse(streetCells,kind,label,x,z,{...opts,east:false});
      };
      main('yamen',config.walled?'河西县衙':'里正草堂',-3,-4,5,{south:true});
      main('shop','东市',6,3,5,{east:true});
      main('inn','通远客栈',gates.south.x,wallRZ-3);
      main('well','市井',0,2);
      main(config.walled?'temple':'stall',config.walled?'慈恩寺':'茶棚',4,-4);
      main(config.walled?'camp':'tent',config.walled?'西营':'驿卒毡帐',-wallRX+3,west*flipZ);
      main(config.walled?'store':'ruin',config.walled?'常平仓':'土垣旧址',4,-wallRZ+3);
      if(biome.id==='oasis'||biome.id==='valley'){
        for(const [u,v] of [[2,2],[-2,-2],[-2,2],[2,-2]]){
          if(canPlace(rs*u,flipZ*v,3,3)){registerCore('pond',rs*u,flipZ*v,3,3,'月牙泉');break}
        }
      }
      const targets=[
        ['shop','绸布铺',7,2],['stall','茶汤摊',5,3],['house','东市后宅',7,5],
        ['shop','干果行',6,-1],['stall','城南小市',gates.south.x,wallRZ-3],
        ['house','槐荫院',-5,-4],['inn','驼队歇店',-8,3]
      ];
      const limit=(config.walled?10:5)+sIdx*4;
      for(let i=0;i<limit;i++){
        const [kind,label,x,z]=targets[i]||[config.walled?'house':lanes.pick(['house','hut','tent']),'街坊民居',
          lanes.int(-wallRX+2,wallRX-2),lanes.int(-wallRZ+2,wallRZ-2)];
        streetHouse(streetCells,kind,label,x,z,{inner:true});
      }
      // 从关市横街引出两条背巷，巷尾落宅，另两角留作可扩建的新坊。
      if(config.walled)for(const [side,v] of [[-1,west],[1,east]]){
        const x=rs*side*(wallRX-3), dz=flipZ*Math.sign(v), branch=[];
        for(let n=Math.abs(v)+1;n<=wallRZ-2;n++){
          if(!canPlace(x,dz*n,1,1))break;
          registerCore('road',x,dz*n,1,1,'关市背巷');
          branch.push([x,dz*n]);
        }
        if(branch.length>1){
          streetHouse(branch,'house',side>0?'行商宅':'城角小院',x,dz*(wallRZ-3),{inner:true});
          registerCore('tree',x,dz*(wallRZ-1),1,1,'槐树');
        }
      }
      // 街角树与店铺同用占地图，留出门洞和行车空间。
      for(let i=0;i<28;i++){
        const [x,z]=lanes.pick(streetCells),[dx,dz]=lanes.pick(streetFaces);
        if(Math.abs(x+dx)<wallRX-1&&Math.abs(z+dz)<wallRZ-1)
          registerCore('tree',x+dx,z+dz,1,1,biome.id==='oasis'?'垂柳':'老槐');
      }
      // 先铺城门外的短街，再布田、村、渠。街头两家铺面隔路相向，路心给车马通行。
      for(const [dir,{x,z}] of Object.entries(gates)){
        const dx=Math.abs(x)===wallRX?Math.sign(x):0,dz=dx?0:Math.sign(z);
        const south=dir==='south';
        for(let i=config.walled?2:1;i<=(south?6:3);i++){
          registerCore('road',x+dx*i,z+dz*i,south?3:1,1,south?'南关街':'关门外街');
        }
      }
      const sx=gates.south.x,sz=gates.south.z;
      for(const dir of [-1,1]){
        const [kind,label]=dir===rs?['shop','南关茶铺']:['inn','行旅客舍'];
        const cx=sx+3*dir;
        registerCore(kind,cx,sz+4,3,3,label,{rotation:dir>0?3:1,frontage:true});
        registerCore('tree',cx,sz+2,1,1,biome.id==='oasis'?'垂柳':'胡杨');
        if(config.walled){
          // 铺后折出两条短巷。商街止于树荫下，远处仍留连续的拓建空地。
          const outer=sx+7*dir;
          for(let i=2;i<=8;i++)registerCore('road',sx+i*dir,sz+6,1,1,'关厢巷');
          registerCore(dir===rs?'house':'shop',outer,sz+4,3,3,dir===rs?'茶商别院':'南关杂货铺',{rotation:0,frontage:true});
          for(const [i,j] of [[5,4],[9,5],[6,7],[10,3]])registerCore('tree',sx+dir*i,sz+j,1,1,'胡杨');
        }else registerCore('tree',cx+dir,sz+6,1,1,'胡杨');
      }
    }
    if (ink) {
      inkTown();
    } else if (config.walled) {
      // 城内平直十字主街（奇数尺寸且与城门、东西街严丝合缝）
      const nsLen = wallRZ - 2;
      const nsMid = (wallRZ + 1) / 2;
      registerCore('road', 0, 0, wallRX * 2 - 1, 3, '东西大街');
      registerCore('road', 0, -nsMid, 3, nsLen, '北街');
      registerCore('road', 0, nsMid, 3, nsLen, '南街');
      // 城墙与四门
      for (const wm of makeStarterWalls(wallRX, wallRZ)) {
        registerCore(wm.kind, wm.x, wm.z, wm.w, wm.d, wm.label, { rotation: wm.rotation, stage: wm.stage });
      }
      // 城内标志性建筑，按四坊整齐布置并保证门前临街
      registerCore('yamen', -5, -5, 5, 3, '河西县衙', { rotation: 0 });
      registerCore('camp', -5, -9, 3, 3, '西营', { rotation: 0 });
      registerCore('temple', 5, -5, 3, 3, '慈恩寺', { rotation: 0 });
      registerCore('store', 9, -5, 3, 3, '常平仓', { rotation: 0 });
      registerCore('shop', 5, 5, 5, 3, '东市', { rotation: 2 });
      registerCore('inn', -5, 5, 3, 3, '通远客栈', { rotation: 2 });
      registerCore('house', -9, 5, 3, 3, '老坊民宅', { rotation: 2 });
      registerCore('house', 5, 9, 3, 3, '老坊民宅', { rotation: 2 });
      registerCore('house', -9, -5, 3, 3, '老坊民宅', { rotation: 0 });
      registerCore('well', 9, 5, 3, 3, '城中老井', { rotation: 0 });
    } else {
      // 无城墙初建聚落（参考 FrontierMap：里正草堂、小摊、毡帐、残垣，留出一坊空白供玩家扩建）
      const nsLen = coreHalfZ - 2;
      const nsMid = (coreHalfZ + 1) / 2;
      registerCore('road', 0, 0, coreHalfX * 2 - 1, 3, '东西驿道');
      registerCore('road', 0, -nsMid, 3, nsLen, '南北驿道');
      registerCore('road', 0, nsMid, 3, nsLen, '南北驿道');
      const quarters = rngCore.shuffle([[-1, -1], [1, -1], [-1, 1], [1, 1]]);
      const labels = {
        hut: '土坯草房', yamen: '里正草堂', well: '汲水井',
        stall: '布篷小摊', tent: '旧毡帐', ruin: '断壁残垣'
      };
      const placeInQ = ([sx, sz], kind, u, v) =>
        registerCore(kind, sx * u, sz * v, kind === 'yamen' ? 5 : 3, 3, labels[kind], { rotation: sz > 0 ? 2 : 0 });
      const laneInQ = ([sx, sz], v, lw) =>
        registerCore('road', sx * Math.round((lw + 3) / 2), sz * v, lw, 1, '聚落土巷');

      const [office, market, camp] = quarters;
      const officeLeft = rngCore.int(0, 1);
      placeInQ(office, 'yamen', officeLeft ? 4 : 9, 3);
      placeInQ(office, 'well', officeLeft ? 10 : 4, 3);
      const alleyO = rngCore.int(5, 6);
      laneInQ(office, alleyO, 9);
      placeInQ(office, 'hut', rngCore.int(3, 4), alleyO + 2);
      placeInQ(office, 'ruin', rngCore.int(8, 10), alleyO + 2);

      const mPos = rngCore.shuffle([3, 7, 10]);
      placeInQ(market, 'stall', mPos[0], 3);
      placeInQ(market, 'hut', mPos[1], 3);
      if (rngCore.next() < 0.7) placeInQ(market, 'hut', mPos[2], 3);
      laneInQ(market, 6, 7);
      placeInQ(market, 'tent', rngCore.int(3, 4), 8);

      placeInQ(camp, 'tent', rngCore.int(3, 4), 3);
      placeInQ(camp, 'hut', rngCore.int(8, 10), 3);
      if (rngCore.next() < 0.65) {
        laneInQ(camp, 6, 5);
        placeInQ(camp, 'tent', 4, 8);
      }
      // 保留第四坊空地供玩家直接落笔营建
    }

    // 4. 水磨（依主河外岸而立，扫描三行河岸避免弯道侵占水磨地基）
    const millZ = flipZ * rngVillage.int(9, 12);
    let millLo = Infinity;
    let millHi = -Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      const rb = riverBoundsByZ[clamp(millZ + dz, -halfZ, halfZ) + halfZ];
      if (rb[0] < millLo) millLo = rb[0];
      if (rb[1] > millHi) millHi = rb[1];
    }
    const millX = rs > 0 ? millHi + 2 : millLo - 2;
    flattenRect(millX, millZ, 5, 5, 1);
    const millMark = addMark('mill', millX, millZ, 3, 3, '祁连水磨', { rotation: rs > 0 ? 3 : 1 }, true);
    markReserved(millX, millZ, 5, 5);

    // 5. 三村十七田精确布局（柳湾 1..4、桥头 5..8、其余东渠沿岸 9..17）
    const fieldMarks = [];
    const fieldsMeta = [];
    const canalCells = new Set();

    function layCanal(xStart, xEnd, z, label = '引水支渠') {
      const step = xEnd >= xStart ? 1 : -1;
      for (let x = xStart; step > 0 ? x <= xEnd : x >= xEnd; x += step) {
        if (!inBounds(x, z)) continue;
        const idx = cellIdx(x, z);
        if (riverMask[idx] || tribMask[idx]) continue;
        if (!canalCells.has(idx)) {
          canalCells.add(idx);
          addMark('canal', x, z, 1, 1, label, null, true);
        }
      }
    }

    // 从田块行间一直挖渠接通主河道边沿（严格邻接河格，保证水网连通）
    function connectCanalToRiver(targetX, z, label) {
      const [rLo, rHi] = riverBoundsByZ[z + halfZ];
      if (!Number.isFinite(rLo)) return;
      if (targetX > rHi) {
        layCanal(rHi + 1, targetX, z, label);
      } else if (targetX < rLo) {
        layCanal(rLo - 1, targetX, z, label);
      }
    }

    function placeFieldCluster(fieldSpecs, anchorX, anchorZ, sideSign, label, tierVal, gapX = 1, stagger = ink) {
      // 尽量就近微调使整片灌田及支渠落在界内且避开河道（全行检查弯道）、核心区与既有地物
      const fSize = 5;
      const cols = Math.max(...fieldSpecs.map(s => s.col)) + 1;
      // 同一支渠两岸田界交错，田号、单块面积与临渠长度保持不变。
      const shift=stagger ? banks.int(1,config.size==='compact'?2:4) : 0;
      const offsetRow=stagger ? banks.int(0,1) : 0;
      const offset=sp=>sp.col*(fSize+gapX)+2+(sp.row===offsetRow?shift:0);
      const totalW = cols * fSize + (cols - 1) * gapX + shift;
      const totalD = 2 * fSize + 1; // 中间一行作为引水支渠
      let chosenX = anchorX;
      let chosenZ = anchorZ;
      let found = false;

      function searchCluster(allowCliff, maxRad, ignoreCorePad) {
        for (let rad = 0; rad <= maxRad; rad++) {
          for (let dz = -rad; dz <= rad; dz++) {
            for (let dx = -rad; dx <= rad; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
              const cx = anchorX + dx;
              const cz = anchorZ + dz;
              const leftEdge = cx - Math.floor((totalW - 1) / 2);
              const rightEdge = leftEdge + totalW - 1;
              if (leftEdge < -halfX + 2 || rightEdge > halfX - 2) continue;
              if (cz - 5 < -halfZ + 2 || cz + 5 > halfZ - 2) continue;
              if (!ink && Math.abs(cz - bridgeZ) <= 6) continue;
              // 避免挡住南北主干道 x in [-2..2]
              if (!ink && leftEdge <= 3 && rightEdge >= -3) continue;
              if (!ignoreCorePad && Math.abs(cz) <= coreHalfZ + 4 && leftEdge <= coreHalfX + 2 && rightEdge >= -coreHalfX - 2) continue;
              // 检查全高度区间内的河道弯度，确保田块与河岸互不侵入
              let riverClash = false;
              for (let rz = cz - 5; rz <= cz + 5; rz++) {
                const [rLo, rHi] = riverBoundsByZ[rz + halfZ];
                if (!Number.isFinite(rLo)) continue;
                if (sideSign > 0 && leftEdge <= rHi + 1) { riverClash = true; break; }
                if (sideSign < 0 && rightEdge >= rLo - 1) { riverClash = true; break; }
              }
              if (riverClash) continue;
              // 确认全部田格不占河道/支流/已有物
              let ok = true;
              for (const sp of fieldSpecs) {
                const fx = leftEdge + offset(sp);
                const fz = cz + (sp.row === 0 ? -3 : 3);
                if (!canPlace(fx, fz, fSize, fSize, { pad: 0, allowCliff })) { ok = false; break; }
              }
              if (!ok) continue;
              // 检查支渠段不撞已有建筑
              const [rLo, rHi] = riverBoundsByZ[cz + halfZ];
              if (!Number.isFinite(rLo)) continue;
              const bankX = sideSign > 0 ? rHi + 1 : rLo - 1;
              const farX = sideSign > 0 ? rightEdge : leftEdge;
              const stepDir = farX >= bankX ? 1 : -1;
              for (let x = bankX; stepDir > 0 ? x <= farX : x >= farX; x += stepDir) {
                const ci = cellIdx(x, cz);
                if ((used[ci] || (ink && reserved[ci])) && !riverMask[ci] && !canalCells.has(ci)) { ok = false; break; }
                if (tribMask[ci]) { ok = false; break; }
              }
              if (!ok) continue;
              chosenX = cx;
              chosenZ = cz;
              found = true;
              return true;
            }
          }
        }
        return false;
      }

      if (!searchCluster(false, 12, false)) {
        if (!searchCluster(true, 16, false)) {
          searchCluster(true, 22, true);
        }
      }
      if(!found && stagger)return placeFieldCluster(fieldSpecs,anchorX,anchorZ,sideSign,label,tierVal,gapX,false);

      const leftEdge = chosenX - Math.floor((totalW - 1) / 2);
      const rightEdge = leftEdge + totalW - 1;
      flattenRect(chosenX, chosenZ, totalW + 2, totalD + 2, tierVal);
      connectCanalToRiver(sideSign > 0 ? rightEdge : leftEdge, chosenZ, label);

      for (const sp of fieldSpecs) {
        const fx = leftEdge + offset(sp);
        const fz = chosenZ + (sp.row === 0 ? -3 : 3);
        const fm = addMark('field', fx, fz, fSize, fSize, sp.label, {
          fieldId: sp.fieldId,
          area: sp.area
        }, true);
        fieldMarks.push(fm);
        fieldsMeta.push({
          fieldId: sp.fieldId,
          area: sp.area,
          x: fx,
          z: fz,
          w: fSize,
          d: fSize
        });
      }
      return { cx: chosenX, cz: chosenZ, left: leftEdge, right: rightEdge, top: chosenZ - 5, bottom: chosenZ + 5 };
    }

    // 田块布局参数按地图尺寸自适应（均保证 17 块 5×5 田直连引水渠）
    const riverMidFar = rs > 0
      ? Math.floor((riverBoundsByZ[halfZ][1] + halfX - 3) / 2)
      : Math.floor((riverBoundsByZ[halfZ][0] - halfX + 3) / 2);
    const farSpanX = rs > 0 ? halfX - riverBoundsByZ[halfZ][1] : riverBoundsByZ[halfZ][0] + halfX;
    const farClusterX = rs > 0
      ? Math.min(halfX - 9, Math.max(riverBoundsByZ[halfZ][1] + 8, riverMidFar))
      : Math.max(-halfX + 9, Math.min(riverBoundsByZ[halfZ][0] - 8, riverMidFar));
    const townSideAnchorX = rs * Math.max(12, Math.min(Math.floor(riverBase * 0.52), Math.floor(coreHalfX + 4)));

    // 1..4 柳湾田（城镇同侧南/北象限，紧邻主河支渠）
    const willowFields = placeFieldCluster([
      { fieldId: 1, area: 'willow', row: 0, col: 0, label: '柳湾田' },
      { fieldId: 2, area: 'willow', row: 0, col: 1, label: '柳湾田' },
      { fieldId: 3, area: 'willow', row: 1, col: 0, label: '柳湾田' },
      { fieldId: 4, area: 'willow', row: 1, col: 1, label: '柳湾田' }
    ], townSideAnchorX, flipZ * Math.round(halfZ * 0.49), -rs, '柳湾支渠', 1);

    // 5..8 桥头田（河对岸低滩，汛期floodCoast覆盖此片低地）
    const bridgeFieldZ = -flipZ * Math.round(halfZ * (config.size === 'compact' ? 0.64 : 0.60));
    const bridgeBankX = rs > 0
      ? Math.min(halfX - 9, riverBoundsByZ[clamp(bridgeFieldZ, -halfZ, halfZ) + halfZ][1] + 7)
      : Math.max(-halfX + 9, riverBoundsByZ[clamp(bridgeFieldZ, -halfZ, halfZ) + halfZ][0] - 7);
    const bridgeFields = placeFieldCluster([
      { fieldId: 5, area: 'bridge', row: 0, col: 0, label: '桥头田' },
      { fieldId: 6, area: 'bridge', row: 0, col: 1, label: '桥头田' },
      { fieldId: 7, area: 'bridge', row: 1, col: 0, label: '桥头田' },
      { fieldId: 8, area: 'bridge', row: 1, col: 1, label: '桥头田' }
    ], bridgeBankX, bridgeFieldZ, rs, '桥头支渠', 1);

    // 9..14 东渠沿岸北片（城镇同侧另一象限，3×2 连片）
    const otherAClusterX = rs * Math.max(12, Math.floor((riverBase - 4) / 2));
    const otherAFields = placeFieldCluster([
      { fieldId: 9, area: 'other', row: 0, col: 0, label: '灌田' },
      { fieldId: 10, area: 'other', row: 0, col: 1, label: '灌田' },
      { fieldId: 11, area: 'other', row: 0, col: 2, label: '灌田' },
      { fieldId: 12, area: 'other', row: 1, col: 0, label: '灌田' },
      { fieldId: 13, area: 'other', row: 1, col: 1, label: '灌田' },
      { fieldId: 14, area: 'other', row: 1, col: 2, label: '灌田' }
    ], otherAClusterX, -flipZ * Math.round(halfZ * 0.57), -rs, '东渠北支', 2);

    // 15..17 东渠沿岸南片（河对岸，与水磨错开）
    const otherBZ = flipZ * Math.round(halfZ * (config.size === 'compact' ? 0.60 : 0.56));
    const otherBFields = placeFieldCluster([
      { fieldId: 15, area: 'other', row: 0, col: 0, label: '灌田' },
      { fieldId: 16, area: 'other', row: 0, col: 1, label: '灌田' },
      { fieldId: 17, area: 'other', row: 1, col: 0, label: '灌田' }
    ], farClusterX, otherBZ, rs, '东渠南支', 2);
    void otherAFields;
    void otherBFields;

    // 汛期淹没范围多边形（环绕桥头田与临近主河低滩）
    const bRiverEdge = riverBoundsByZ[clamp(bridgeFields.cz, -halfZ, halfZ) + halfZ];
    const fcInner = rs > 0 ? bRiverEdge[1] : bRiverEdge[0];
    const fcOuter = rs > 0 ? Math.min(halfX - 2, bridgeFields.right + 2) : Math.max(-halfX + 2, bridgeFields.left - 2);
    const fcMinX = Math.min(fcInner, fcOuter);
    const fcMaxX = Math.max(fcInner, fcOuter);
    const fcTop = Math.max(-halfZ + 2, bridgeFields.top - 2);
    const fcBot = Math.min(halfZ - 2, bridgeFields.bottom + 2);
    const fcMidX = (fcMinX + fcMaxX) / 2;
    const fcMidZ = (fcTop + fcBot) / 2;
    const floodCoast = [
      [fcMinX, fcTop + 1],
      [Math.round(lerp(fcMinX, fcMidX, 0.7)), fcTop - 1],
      [fcMidX, fcTop],
      [fcMaxX - 1, fcTop + 1],
      [fcMaxX + (rs > 0 ? 1 : 0), Math.round(lerp(fcTop, fcMidZ, 0.7))],
      [fcMaxX, fcMidZ],
      [fcMaxX - 1, Math.round(lerp(fcMidZ, fcBot, 0.75))],
      [fcMaxX - 2, fcBot],
      [fcMidX + 1, fcBot + 1],
      [Math.round(lerp(fcMinX, fcMidX, 0.6)), fcBot],
      [fcMinX, fcBot - 1],
      [fcMinX + (rs < 0 ? -1 : 0), fcMidZ]
    ].map(([x, z]) => [clamp(Math.round(x), -halfX + 1, halfX - 1), clamp(Math.round(z), -halfZ + 1, halfZ - 1)]);

    // 6. 放置三座外村：柳湾村、桥头村、榆泉村
    function placeVillage(id, name, prefX, prefZ, opts = {}) {
      const streetW = config.size === 'compact' ? 11 : 13;
      const halfSW = Math.floor(streetW / 2);
      let vx = prefX;
      let vz = prefZ;
      let found = false;

      // 寻找合适平地，避开核心城郭、河道、支渠、灌田与边缘
      outer:
      for (let rad = 0; rad <= 18; rad++) {
        for (let dz = -rad; dz <= rad; dz += 1) {
          for (let dx = -rad; dx <= rad; dx += 1) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
            const cx = prefX + dx;
            const cz = prefZ + dz;
            if (cx - halfSW < -halfX + 3 || cx + halfSW > halfX - 3) continue;
            if (cz - 4 < -halfZ + 3 || cz + 4 > halfZ - 3) continue;
            if (Math.abs(cx) < coreHalfX + halfSW + 4 && Math.abs(cz) < coreHalfZ + 7) continue;
            if (Math.abs(cx) <= halfSW + 2) continue; // 不堵死南北主干道
            if (Math.abs(cz - bridgeZ) <= 6) continue;
            if (!canPlace(cx, cz, streetW + 2, 9, { pad: 0 })) continue;
            vx = cx;
            vz = cz;
            found = true;
            break outer;
          }
        }
      }

      if (!found) {
        // 次级回退：缩小村落街宽并放宽边距
        for (let rad = 0; rad <= 26 && !found; rad++) {
          for (let dz = -rad; dz <= rad && !found; dz += 2) {
            for (let dx = -rad; dx <= rad && !found; dx += 2) {
              if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
              const cx = prefX + dx;
              const cz = prefZ + dz;
              if (cx - 6 < -halfX + 2 || cx + 6 > halfX - 2 || cz - 4 < -halfZ + 2 || cz + 4 > halfZ - 2) continue;
              if (!canPlace(cx, cz, 11, 9, { allowCliff: true })) continue;
              vx = cx;
              vz = cz;
              found = true;
            }
          }
        }
      }

      flattenRect(vx, vz, streetW + 2, 11, opts.tier || 2);
      addMark('road', vx, vz, streetW, 1, name + '村街', null, true);

      // 村舍、水井、货栈（每村 4–7 座民宅/货栈 + 1 口水井）
      const houseOffsets = [-4, 0, 4];
      let builtHouses = 0;
      for (const dir of [-1, 1]) {
        for (let i = 0; i < houseOffsets.length; i++) {
          const hx = vx + houseOffsets[i];
          const hz = vz + dir * 2;
          if (opts.hasShop && dir < 0 && i === 2) {
            if (addMark('shop', hx, hz, 3, 3, name + '货栈', { rotation: 0 }, true)) builtHouses++;
          } else if (opts.hasWell && dir > 0 && i === 2) {
            addMark('well', hx, hz, 3, 3, id === 'spring' ? '榆泉老井' : name + '水井', { rotation: 2 }, true);
          } else if (dir > 0 && i === 0 && rngVillage.next() < 0.45 && !opts.hasWell) {
            addMark('well', hx, hz, 3, 3, name + '水井', { rotation: 2 }, true);
          } else {
            const label = (i === 1 && dir < 0) ? name + '里正宅' : name + '民宅';
            const kind = rngVillage.next() < 0.28 ? 'hut' : 'house';
            if (addMark(kind, hx, hz, 3, 3, label, { rotation: dir < 0 ? 0 : 2 }, true)) builtHouses++;
          }
        }
      }
      // 村外零星老树（错开村口主轴，避免堵塞村道衔接）
      for (const sx of [-halfSW - 1, halfSW + 1]) {
        const ty = clamp(vz - 3, -halfZ + 2, halfZ - 2);
        if (canPlace(vx + sx, ty, 1, 1)) {
          addMark('tree', vx + sx, ty, 1, 1, config.biome === 'oasis' ? '翠柳' : '胡杨');
        }
      }
      return { id, name, x: vx, z: vz, streetW, streetD: 1, houses: builtHouses };
    }

    const willowPrefX = rs * Math.max(12, Math.min(riverBase - 13, 18));
    const willowPrefZ = flipZ * Math.min(halfZ - 7, Math.max(willowFields.bottom + 6, Math.round(halfZ * 0.78)));
    const bridgePrefZ = -flipZ * Math.round(halfZ * (config.size === 'compact' ? 0.30 : 0.28));
    const bridgePrefX = rs > 0
      ? Math.min(halfX - 8, riverBoundsByZ[clamp(bridgePrefZ, -halfZ, halfZ) + halfZ][1] + Math.max(8, Math.floor(farSpanX * 0.45)))
      : Math.max(-halfX + 8, riverBoundsByZ[clamp(bridgePrefZ, -halfZ, halfZ) + halfZ][0] - Math.max(8, Math.floor(farSpanX * 0.45)));
    const springPrefX = -rs * Math.round(halfX * 0.56);
    const springPrefZ = -flipZ * Math.round(halfZ * 0.42);

    const bridgeVillage = placeVillage('bridge', '桥头村', bridgePrefX, bridgePrefZ, { hasShop: true, tier: 1 });
    const willowVillage = placeVillage('willow', '柳湾村', willowPrefX, willowPrefZ, { hasWell: true, tier: 1 });
    const springVillage = placeVillage('spring', '榆泉村', springPrefX, springPrefZ, { hasWell: true, tier: 2 });
    const villages = [willowVillage, bridgeVillage, springVillage];

    // 7. 边关出口与 A* 加权路网（连接中心、四方边关、三村与水磨）
    function snapExit(fixedX, fixedZ, isVertical) {
      let bestX = fixedX;
      let bestZ = fixedZ;
      let bestDist = Infinity;
      const spread=ink?Math.max(halfX,halfZ):10;
      for (let off = -spread; off <= spread; off++) {
        const x = isVertical ? fixedX + off : fixedX;
        const z = isVertical ? fixedZ : fixedZ + off;
        if (!inBounds(x, z)) continue;
        if (ink && Math.abs(isVertical ? x : z) < 8) continue;
        const idx = cellIdx(x, z);
        if (riverMask[idx] || tribMask[idx] || (ink ? used[idx] : tiers[idx]===4)) continue;
        const score=Math.abs(off)+(ink&&tiers[idx]===4?14:0);
        if (score < bestDist) { bestDist = score; bestX = x; bestZ = z; }
      }
      flattenRect(bestX, bestZ, 3, 3, 2);
      return { x: bestX, z: bestZ };
    }

    const exits = ink ? {
      north:snapExit(-rs*roads.int(14,Math.round(halfX*.68)),-halfZ,true),
      south:snapExit(rs*roads.int(11,Math.round(halfX*.41)),halfZ,true),
      west:snapExit(-halfX,flipZ*roads.int(9,Math.round(halfZ*.64)),false),
      east:snapExit(halfX,-flipZ*roads.int(9,Math.round(halfZ*.64)),false)
    } : {
      north: snapExit(0, -halfZ, true),
      south: snapExit(0, halfZ, true),
      west: snapExit(-halfX, 0, false),
      east: snapExit(halfX, 0, false)
    };

    const roadCells = new Uint8Array(totalCells);
    const bridgeCells = new Uint8Array(totalCells);

    // 预登记已有道路、城门、东津桥
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.kind === 'road' || m.kind === 'gate' || m.kind === 'bridge') {
        const [x0, z0, x1, z1] = footprintBounds(m);
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            if (!inBounds(x, z)) continue;
            roadCells[cellIdx(x, z)] = 1;
            if (m.kind === 'bridge') bridgeCells[cellIdx(x, z)] = 1;
          }
        }
      }
    }

    const blockedForRoad = new Uint8Array(totalCells);
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.kind === 'road' || m.kind === 'gate' || m.kind === 'bridge' || m.kind === 'river' || m.kind === 'canal') continue;
      const [x0, z0, x1, z1] = footprintBounds(m);
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (inBounds(x, z)) blockedForRoad[cellIdx(x, z)] = 1;
        }
      }
    }

    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    // 郊道接在门外街口，不能从门墩侧面穿过，亦不横切无墙聚落未来的城垣。
    const outsideTown = (x,z) => Math.abs(x)>wallRX+1 || Math.abs(z)>wallRZ+1;
    function routeAStar(sx, sz, tx, tz, allowForce = false, guide = null) {
      const start = cellIdx(sx, sz);
      const goal = cellIdx(tx, tz);
      if (start === goal) return [[sx, sz]];
      const gScore = new Float32Array(totalCells);
      gScore.fill(Infinity);
      const cameFrom = new Int32Array(totalCells);
      cameFrom.fill(-1);
      const closed = new Uint8Array(totalCells);
      const heap = createMinHeap();
      gScore[start] = 0;
      heap.push(start, Math.abs(sx - tx) + Math.abs(sz - tz));

      while (heap.size > 0) {
        const cur = heap.pop();
        if (cur === goal) {
          const path = [];
          let p = cur;
          while (p !== -1) {
            const px = (p % gridW) - halfX;
            const pz = Math.floor(p / gridW) - halfZ;
            path.push([px, pz]);
            p = cameFrom[p];
          }
          path.reverse();
          return path;
        }
        if (closed[cur]) continue;
        closed[cur] = 1;
        const cx = (cur % gridW) - halfX;
        const cz = Math.floor(cur / gridW) - halfZ;
        const cTier = tiers[cur];
        const cg = gScore[cur];

        for (let d = 0; d < 4; d++) {
          const nx = cx + DIRS[d][0];
          const nz = cz + DIRS[d][1];
          if (!inBounds(nx, nz)) continue;
          if (ink && !outsideTown(nx,nz)) continue;
          const next = cellIdx(nx, nz);
          if (closed[next]) continue;

          let stepCost;
          if (roadCells[next]) {
            stepCost = 0.55;
          } else if (next === goal) {
            stepCost = 1.0;
          } else if (blockedForRoad[next]) {
            if (!allowForce || ink) continue;
            stepCost = 60.0;
          } else if (riverMask[next] || tribMask[next]) {
            stepCost = allowForce ? 12.0 : 9.5;
          } else if (canalCells.has(next)) {
            stepCost = 2.6;
          } else if (tiers[next] === 4) {
            if (!allowForce) continue;
            stepCost = 35.0;
          } else {
            const nTier = tiers[next];
            const dt = Math.abs(nTier - cTier);
            if (!allowForce && cTier !== 0 && nTier !== 0 && dt > 1) continue;
            stepCost = nTier === 1 ? 1.15 : nTier === 3 ? 1.45 : 1.0;
            stepCost += dt * 0.7;
          }

          if(guide)stepCost+=guide(nx,nz);
          if(ink&&riverMask[next]&&reserved[next]&&!bridgeCells[next])stepCost+=100;
          const tentative = cg + stepCost;
          if (tentative < gScore[next]) {
            gScore[next] = tentative;
            cameFrom[next] = cur;
            const h = Math.abs(nx - tx) + Math.abs(nz - tz);
            heap.push(next, tentative + h * 0.95);
          }
        }
      }
      return null;
    }

    function paintPath(path, label, widenTrunk = false) {
      if (!path) return;
      for (let i = 0; i < path.length; i++) {
        const [x, z] = path[i];
        const idx = cellIdx(x, z);
        if (tiers[idx] === 4) {
          tiers[idx] = 2;
          elevs[idx] = 0.18;
          heights[idx] = 0;
        }
        if (bridgeCells[idx]) continue;
        if (riverMask[idx] || tribMask[idx] || canalCells.has(idx)) {
          bridgeCells[idx] = 1;
          roadCells[idx] = 1;
          const prev = i > 0 ? path[i - 1] : path[i];
          const rot = Math.abs(x - prev[0]) >= Math.abs(z - prev[1]) ? 1 : 0;
          addMark('bridge', x, z, 1, 1, '石板小桥', { rotation: rot }, true);
        } else if (!roadCells[idx]) {
          roadCells[idx] = 1;
          blockedForRoad[idx] = 0;
          addMark('road', x, z, 1, 1, label, null, true);
        }
        if (widenTrunk && !riverMask[idx] && !tribMask[idx] && !canalCells.has(idx)) {
          const prev = path[Math.max(0, i - 1)];
          const horiz = Math.abs(x - prev[0]) >= Math.abs(z - prev[1]);
          for (const side of [-1, 1]) {
            const wx = horiz ? x : x + side;
            const wz = horiz ? z + side : z;
            if (!inBounds(wx, wz)||(ink&&Math.abs(wx)<=wallRX&&Math.abs(wz)<=wallRZ)) continue;
            const wi = cellIdx(wx, wz);
            if (!roadCells[wi] && !blockedForRoad[wi] && !riverMask[wi] && !tribMask[wi] && !canalCells.has(wi) && tiers[wi] !== 4) {
              roadCells[wi] = 1;
              addMark('road', wx, wz, 1, 1, label, null, true);
            }
          }
        }
      }
    }

    function connect(sx, sz, tx, tz, label, widenTrunk = false, guide = null) {
      let path = routeAStar(sx, sz, tx, tz, false,guide);
      if (!path) path = routeAStar(sx, sz, tx, tz, true,guide);
      paintPath(path, label, widenTrunk);
      return path;
    }

    // 主干官道：从核心四端直通四方边关，东行必经东津桥
    const coreE = config.walled ? wallRX : coreHalfX - 1;
    const coreW = config.walled ? -wallRX : -(coreHalfX - 1);
    const coreN = config.walled ? -wallRZ : -(coreHalfZ - 1);
    const coreS = config.walled ? wallRZ : coreHalfZ - 1;

    if(ink){
      // 曲线仅决定道路勘选的偏好，实际走向仍逐格核对高程、田界、水道与已有桥梁。
      function trunk(start,end,label,wide){
        const dx=end.x-start.x,dz=end.z-start.z,len=Math.hypot(dx,dz)||1;
        const bend=(roads.next()<.5?-1:1)*Math.min(len*.24,roads.range(4,11));
        const sway=roads.range(-.58,.58)*bend;
        const guide=(x,z)=>{
          const u=x-start.x,v=z-start.z,t=clamp((u*dx+v*dz)/(len*len),0,1);
          const curve=bend*Math.sin(Math.PI*t)+sway*Math.sin(2*Math.PI*t);
          let cost=Math.abs((u*dz-v*dx)/len-curve)*.23;
          if(biome.id==='valley'||biome.id==='oasis')cost+=Math.min(1.4,Math.abs(Math.abs(x-riverX(z))-6)*.06);
          if(biome.id==='foothill'||biome.id==='frontier')cost+=Math.min(4,Math.abs(elevs[cellIdx(x,z)]-.18)*3);
          return cost;
        };
        connect(start.x,start.z,end.x,end.z,label,wide,guide);
      }
      const from={};
      for(const [side,{x,z}] of Object.entries(gates)){
        const dx=Math.abs(x)===wallRX?Math.sign(x):0,dz=dx?0:Math.sign(z);
        const len=side==='south'?6:3;
        from[side]={x:x+dx*len,z:z+dz*len};
      }
      const near=rs>0?'east':'west',far=rs>0?'west':'east';
      const sideRoute=biome.id==='frontier'||biome.id==='gobi';
      trunk(from.north,exits.north,'北关驿道',false);
      trunk(from.south,exits.south,'南关商道',!sideRoute);
      trunk(from[far],exits[far],far==='west'?'西出丝路':'东行丝路',sideRoute);
      trunk(from[near],{x:rs>0?mainBridgeStart:mainBridgeEnd,z:bridgeZ},'渡头大街',true);
      trunk({x:rs>0?mainBridgeEnd:mainBridgeStart,z:bridgeZ},exits[near],near==='east'?'东行丝路':'西出丝路',false);
    }else{
      connect(0, coreN, exits.north.x, exits.north.z, '北关驿道', true);
      connect(0, coreS, exits.south.x, exits.south.z, '南关商道', true);
    if (rs > 0) {
      connect(coreE, 0, mainBridgeStart, bridgeZ, '东津驿道', true);
      connect(mainBridgeEnd, bridgeZ, exits.east.x, exits.east.z, '东行丝路', true);
      connect(coreW, 0, exits.west.x, exits.west.z, '西出丝路', true);
    } else {
      connect(coreW, 0, mainBridgeEnd, bridgeZ, '西津驿道', true);
      connect(mainBridgeStart, bridgeZ, exits.west.x, exits.west.z, '西出丝路', true);
      connect(coreE, 0, exits.east.x, exits.east.z, '东行丝路', true);
    }
    }

    // 计算与城心 (0,0) 真正连通的主路网点集，村道与水磨便道直接接驳最近主路
    function findNearestConnected(tx, tz) {
      const seen = new Uint8Array(totalCells);
      const q = [0, 0];
      seen[cellIdx(0, 0)] = 1;
      let best = [0, 0];
      let bestDist = Infinity;
      for (let h = 0; h < q.length; h += 2) {
        const cx = q[h];
        const cz = q[h + 1];
        const dist = Math.abs(cx - tx) + Math.abs(cz - tz);
        if (dist < bestDist && (!ink || outsideTown(cx,cz))) {
          bestDist = dist;
          best = [cx, cz];
        }
        for (let d = 0; d < 4; d++) {
          const nx = cx + DIRS[d][0];
          const nz = cz + DIRS[d][1];
          if (!inBounds(nx, nz)) continue;
          const ni = cellIdx(nx, nz);
          if (seen[ni] || !roadCells[ni]) continue;
          seen[ni] = 1;
          q.push(nx, nz);
        }
      }
      return best;
    }

    // 村道与水磨便道
    for (const v of villages) {
      const target = findNearestConnected(v.x, v.z);
      const dx=target[0]-v.x,dz=target[1]-v.z,len=Math.hypot(dx,dz);
      const guide=ink && len>10 ? (x,z)=>Math.abs((x-v.x)*dz-(z-v.z)*dx)*.23/len : null;
      connect(v.x, v.z, target[0], target[1], v.name + '村道', false,guide);
    }
    const millDoorX = rs > 0 ? millX + 2 : millX - 2;
    const millTarget = findNearestConnected(millDoorX, millZ);
    connect(millDoorX, millZ, millTarget[0], millTarget[1], '水磨小径', false);
    if(ink){
      // 南关铺面与渡口小街沿真实驿道选址，不覆盖已有村田。优先靠门开铺，向外渐疏。
      const curbs=[];
      for(const m of marks)if(m.kind==='road')curbs.push([m.x,m.z]);
      const groups=[
        [gates.south.x,wallRZ+7,[['stall','瓜果摊'],['house','铺后人家']]],
        [mainBridgeX-rs*7,bridgeZ,[['inn','渡头脚店'],['stall','河埠鱼摊'],['house','渡工宅']]],
        [gates.west.x-6,gates.west.z,[['store','商队货栈'],['house','驿路人家']]]
      ];
      for(const [x,z,batch] of groups)for(const [k,label] of batch)streetHouse(curbs,k,label,x,z,{radius:8});
      // 县郊新坊、第二处拓地优先临街。先占位再布林石与田契，确保镜头指向整片可用的平地。
      function vacant(tx,tz,w,d){
        let best, score=Infinity;
        for(const [x,z] of curbs)for(const [dx,dz] of streetFaces){
          const cx=x+dx*(w+1)/2, cz=z+dz*(d+1)/2;
          if(Math.abs(cx)<=wallRX+(w+1)/2 && Math.abs(cz)<=wallRZ+(d+1)/2)continue;
          const cost=Math.hypot(cx-tx,cz-tz);
          if(cost<score && canPlace(cx,cz,w,d)){best=[cx,cz];score=cost}
        }
        if(best){
          flattenRect(...best,w,d,2);
          markReserved(...best,w,d);
        }
        return best;
      }
      inkPlot=vacant(gates.south.x,wallRZ+7,7,5);
      inkPlain=vacant(-rs*Math.round(halfX*.45),flipZ*12,7,7);
      // 在渠岸和田埂点植成丛的护田林，不侵占田、路、水及预留的宅地。
      for(const f of fieldMarks){
        const side=banks.pick([-1,1]), count=biome.id==='gobi'?1:banks.int(1,3);
        const start=banks.int(-2,3-count),vert=banks.next()<.55;
        for(let i=0;i<count;i++){
          const x=f.x+(vert?side*3:start+i),z=f.z+(vert?start+i:side*3);
          addMark('tree',x,z,1,1,biome.id==='oasis'?'渠柳':'田埂胡杨');
        }
      }
    }

    // 8. 全县自然资源与特色地物散布（按地貌差异化）
    const areaScale = totalCells / (137 * 111); // 相对 standard 的面积比例
    const statsCfg = {
      oasis:    { ponds: [9, 13], pastures: [2, 3], ruins: [3, 5], beacons: [0, 0], rocks: [14, 22], trees: [175, 225] },
      gobi:     { ponds: [0, 1],  pastures: [2, 2], ruins: [5, 7], beacons: [0, 1], rocks: [95, 130], trees: [22, 36] },
      foothill: { ponds: [3, 5],  pastures: [2, 3], ruins: [3, 5], beacons: [0, 1], rocks: [56, 80], trees: [115, 155] },
      valley:   { ponds: [4, 7],  pastures: [3, 4], ruins: [3, 5], beacons: [0, 0], rocks: [24, 38], trees: [120, 165] },
      frontier: { ponds: [1, 2],  pastures: [2, 2], ruins: [11, 15], beacons: [4, 6], rocks: [58, 84], trees: [44, 68] },
      steppe:   { ponds: [2, 4],  pastures: [6, 9], ruins: [3, 4], beacons: [0, 0], rocks: [18, 28], trees: [52, 78] }
    }[config.biome];

    const scaledCount = ([lo, hi], minFloor = 0) =>
      Math.max(minFloor, Math.round(rngRes.int(lo, hi) * Math.sqrt(areaScale)));

    // 野塘 / 泉池
    const targetPonds = config.biome === 'gobi'
      ? rngRes.int(0, 1)
      : scaledCount(statsCfg.ponds, config.biome === 'oasis' ? 6 : 1);
    let pondsPlaced = 0;
    const pondCenters = [];
    for (let tries = 0; pondsPlaced < targetPonds && tries < 600; tries++) {
      const pw = rngRes.pick([3, 5, 5, 7]);
      const pd = rngRes.pick([3, 5]);
      const px = rngRes.int(-halfX + 5, halfX - 5);
      const pz = rngRes.int(-halfZ + 5, halfZ - 5);
      if (Math.abs(px) < 10 && Math.abs(pz) < 8) continue;
      if (config.walled && Math.abs(px) <= wallRX + 2 && Math.abs(pz) <= wallRZ + 2) continue;
      if (!canPlace(px, pz, pw, pd, { pad: 1, padAvoidUsed: false })) continue;
      // 检查周围不要紧贴道路
      let nearRoad = false;
      for (let dz = -Math.ceil(pd / 2); dz <= Math.ceil(pd / 2) && !nearRoad; dz++) {
        for (let dx = -Math.ceil(pw / 2); dx <= Math.ceil(pw / 2); dx++) {
          if (inBounds(px + dx, pz + dz) && roadCells[cellIdx(px + dx, pz + dz)]) { nearRoad = true; break; }
        }
      }
      if (nearRoad) continue;
      flattenRect(px, pz, pw, pd, 1);
      addMark('pond', px, pz, pw, pd, config.biome === 'oasis' ? '泉池' : '野塘');
      pondCenters.push([px, pz]);
      pondsPlaced++;
    }

    // 天然草场 / 郊野牧场（草原地貌体量最大、数量最多）
    const targetPastures = config.biome === 'steppe'
      ? Math.max(5, Math.round(rngRes.int(statsCfg.pastures[0], statsCfg.pastures[1]) * (0.85 + 0.15 * areaScale)))
      : rngRes.int(statsCfg.pastures[0], statsCfg.pastures[1]);
    let pasturesPlaced = 0;
    const pastureMarks = [];
    for (let tries = 0; pasturesPlaced < targetPastures && tries < 700; tries++) {
      const pw = config.biome === 'steppe' ? rngRes.pick([11, 13, 15]) : rngRes.pick([7, 9, 11]);
      const pd = config.biome === 'steppe' ? rngRes.pick([7, 9, 11]) : rngRes.pick([5, 7]);
      const px = rngRes.int(-halfX + Math.ceil(pw / 2) + 2, halfX - Math.ceil(pw / 2) - 2);
      const pz = rngRes.int(-halfZ + Math.ceil(pd / 2) + 2, halfZ - Math.ceil(pd / 2) - 2);
      if (Math.abs(px) <= coreHalfX + Math.ceil(pw / 2) && Math.abs(pz) <= coreHalfZ + Math.ceil(pd / 2)) continue;
      if (!canPlace(px, pz, pw, pd, { pad: 1 })) continue;
      const pm = addMark('pasture', px, pz, pw, pd, config.biome === 'steppe' ? '天然草场' : '郊野牧场');
      if (pm) {
        pastureMarks.push(pm);
        pasturesPlaced++;
      }
    }
    // 兜底保证至少 2 处牧场
    for (let tries = 0; pasturesPlaced < 2 && tries < 400; tries++) {
      const px = rngRes.int(-halfX + 6, halfX - 6);
      const pz = rngRes.int(-halfZ + 5, halfZ - 5);
      if (Math.abs(px) <= coreHalfX + 4 && Math.abs(pz) <= coreHalfZ + 4) continue;
      if (!canPlace(px, pz, 7, 5)) continue;
      const pm = addMark('pasture', px, pz, 7, 5, '郊野牧场');
      if (pm) { pastureMarks.push(pm); pasturesPlaced++; }
    }

    // 古烽燧（边塞地貌沿关隘高肩耸立，可跨低坡或台地）
    const targetBeacons = statsCfg.beacons[1] > 0
      ? (config.biome === 'frontier' ? Math.max(4, scaledCount(statsCfg.beacons, 4)) : rngRes.int(statsCfg.beacons[0], statsCfg.beacons[1]))
      : 0;
    let beaconsPlaced = 0;
    for (let tries = 0; beaconsPlaced < targetBeacons && tries < 800; tries++) {
      const px = rngRes.int(-halfX + 6, halfX - 6);
      const pz = rngRes.int(-halfZ + 6, halfZ - 6);
      if (Math.abs(px) <= coreHalfX + 4 && Math.abs(pz) <= coreHalfZ + 4) continue;
      const t = tiers[cellIdx(px, pz)];
      if (config.biome === 'frontier' && tries < 450 && t < 3) continue;
      if (!canPlace(px, pz, 3, 3, { allowCliff: config.biome === 'frontier' && tries > 220 })) continue;
      // 烽燧勿贴道路中央
      if (roadCells[cellIdx(px, pz)]) continue;
      if (addMark('beacon', px, pz, 3, 3, '古烽燧', { rotation: rngRes.int(0, 3) })) {
        beaconsPlaced++;
      }
    }

    // 断壁残垣（唯一正整数 id，供玩家清理回收木石）
    const targetRuins = config.biome === 'frontier'
      ? Math.max(10, scaledCount(statsCfg.ruins, 10))
      : scaledCount(statsCfg.ruins, 3);
    let ruinsPlaced = 0;
    for (let tries = 0; ruinsPlaced < targetRuins && tries < 700; tries++) {
      const px = rngRes.int(-halfX + 4, halfX - 4);
      const pz = rngRes.int(-halfZ + 4, halfZ - 4);
      if (Math.abs(px) <= 8 && Math.abs(pz) <= 8) continue;
      if (config.walled && Math.abs(px) <= wallRX + 1 && Math.abs(pz) <= wallRZ + 1) continue;
      if (!canPlace(px, pz, 3, 3)) continue;
      if (addMark('ruin', px, pz, 3, 3, config.biome === 'frontier' ? '古驿废址' : '断壁残垣', { rotation: rngRes.int(0, 1) * 2 })) {
        ruinsPlaced++;
      }
    }

    // 沿河杨柳（避开桥头、渡口、水磨与支渠）
    const bankTreeRate = config.biome === 'oasis' ? 0.65 : config.biome === 'valley' ? 0.55 : config.biome === 'gobi' ? 0.14 : 0.34;
    for (let z = -halfZ + 3; z <= halfZ - 3; z += 3) {
      const [rLo, rHi] = riverBoundsByZ[z + halfZ];
      if (!Number.isFinite(rLo)) continue;
      for (const tx of [rLo - 2, rHi + 2]) {
        if (rngRes.next() > bankTreeRate) continue;
        if (inBounds(tx, z) && canPlace(tx, z, 1, 1)) {
          addMark('tree', tx, z, 1, 1, config.biome === 'oasis' ? '翠柳' : '胡杨');
        }
      }
    }

    // 泉池周边树丛
    for (const [cx, cz] of pondCenters) {
      const cluster = config.biome === 'oasis' ? rngRes.int(4, 7) : rngRes.int(2, 4);
      let placed = 0;
      for (let t = 0; placed < cluster && t < 30; t++) {
        const tx = cx + rngRes.int(-5, 5);
        const tz = cz + rngRes.int(-4, 4);
        if (inBounds(tx, tz) && canPlace(tx, tz, 1, 1)) {
          addMark('tree', tx, tz, 1, 1, config.biome === 'oasis' ? '翠柳' : '胡杨');
          placed++;
        }
      }
    }

    // 全县胡杨与林丛散布（唯一正整数 id）
    const targetTrees = scaledCount(statsCfg.trees, config.biome === 'oasis' ? 120 : 12);
    let treesPlaced = marks.reduce((s, m) => s + (m.kind === 'tree' ? 1 : 0), 0);
    const groveCount = config.biome === 'oasis' ? 8 : config.biome === 'foothill' || config.biome === 'valley' ? 6 : 3;
    for (let g = 0; g < groveCount && treesPlaced < targetTrees; g++) {
      const gx = rngRes.int(-halfX + 6, halfX - 6);
      const gz = rngRes.int(-halfZ + 6, halfZ - 6);
      if (Math.abs(gx) <= coreHalfX && Math.abs(gz) <= coreHalfZ) continue;
      const goal = Math.min(targetTrees - treesPlaced, rngRes.int(8, 16));
      let added = 0;
      for (let t = 0; added < goal && t < 80; t++) {
        const tx = gx + rngRes.int(-5, 5);
        const tz = gz + rngRes.int(-4, 4);
        if (inBounds(tx, tz) && canPlace(tx, tz, 1, 1)) {
          addMark('tree', tx, tz, 1, 1, config.biome === 'foothill' ? '祁连松柏' : config.biome === 'oasis' ? '翠柳' : '胡杨');
          treesPlaced++;
          added++;
        }
      }
    }
    for (let tries = 0; treesPlaced < targetTrees && tries < targetTrees * 8; tries++) {
      const tx = rngRes.int(-halfX + 2, halfX - 2);
      const tz = rngRes.int(-halfZ + 2, halfZ - 2);
      if (Math.abs(tx) <= 6 && Math.abs(tz) <= 6) continue;
      if (inBounds(tx, tz) && canPlace(tx, tz, 1, 1)) {
        addMark('tree', tx, tz, 1, 1, config.biome === 'oasis' ? '翠柳' : '胡杨');
        treesPlaced++;
      }
    }

    // 全县砾石与孤岩散布（戈壁最密，绿洲稀少）
    const targetRocks = scaledCount(statsCfg.rocks, config.biome === 'gobi' ? 65 : 8);
    let rocksPlaced = 0;
    const boulderClusters = config.biome === 'gobi' ? 8 : config.biome === 'foothill' || config.biome === 'frontier' ? 5 : 2;
    for (let c = 0; c < boulderClusters && rocksPlaced < targetRocks; c++) {
      const bx = rngRes.int(-halfX + 6, halfX - 6);
      const bz = rngRes.int(-halfZ + 6, halfZ - 6);
      if (Math.abs(bx) <= coreHalfX && Math.abs(bz) <= coreHalfZ) continue;
      if (inBounds(bx, bz) && canPlace(bx, bz, 3, 3)) {
        addMark('rock', bx, bz, 3, 3, config.biome === 'gobi' ? '戈壁砾岩' : '山麓巨石');
        rocksPlaced += 1;
      }
    }
    for (let tries = 0; rocksPlaced < targetRocks && tries < targetRocks * 8; tries++) {
      const rx = rngRes.int(-halfX + 2, halfX - 2);
      const rz = rngRes.int(-halfZ + 2, halfZ - 2);
      if (Math.abs(rx) <= 8 && Math.abs(rz) <= 8) continue;
      if (inBounds(rx, rz) && canPlace(rx, rz, 1, 1)) {
        addMark('rock', rx, rz, 1, 1, config.biome === 'gobi' ? '戈壁砾岩' : '大砾石');
        rocksPlaced++;
      }
    }

    // 9. 生成 24 块互不重叠且避开河道与险崖的初始田契区块（供 tenure.js 确权）
    const slopeOkFn = (x, z, w = 1, d = 1) => {
      if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(w) || !Number.isFinite(d) || w < 1 || d < 1) {
        return false;
      }
      const x0 = Math.floor(x - (w - 1) / 2);
      const z0 = Math.floor(z - (d - 1) / 2);
      const x1 = x0 + Math.round(w) - 1;
      const z1 = z0 + Math.round(d) - 1;
      if (x0 < -halfX || x1 > halfX || z0 < -halfZ || z1 > halfZ) return false;
      let minT = 9;
      let maxT = -1;
      for (let j = z0; j <= z1; j++) {
        for (let i = x0; i <= x1; i++) {
          const t = tiers[cellIdx(i, j)];
          if (t === 0 || t === 4) return false;
          if (t < minT) minT = t;
          if (t > maxT) maxT = t;
        }
      }
      return (maxT - minT) <= 1;
    };

    const estateKinds = [
      'family', 'trade', 'army', 'temple', 'estate', 'family',
      'family', 'trade', 'estate', 'army', 'temple', 'family',
      'trade', 'family', 'estate', 'temple', 'family', 'army',
      'estate', 'trade', 'family', 'trade', 'temple', 'family'
    ];
    const estateUsed = new Uint8Array(totalCells);
    const estates = [];

    function tryPlaceEstates(allowSmall, allowCore, allowRoads) {
      for (let idxE = estates.length; idxE < 24; idxE++) {
        const kind = estateKinds[idxE];
        const sizeChoices = allowSmall ? [[5, 3], [3, 3]] : [[7, 5], [5, 5], [5, 3], [9, 7]];
        let placed = false;
        for (let t = 0; t < 400 && !placed; t++) {
          const [ew, ed] = rngEstate.pick(sizeChoices);
          const ex = rngEstate.int(-halfX + Math.ceil(ew / 2) + 2, halfX - Math.ceil(ew / 2) - 2);
          const ez = rngEstate.int(-halfZ + Math.ceil(ed / 2) + 2, halfZ - Math.ceil(ed / 2) - 2);
          if (!allowCore && Math.abs(ex) <= coreHalfX + 3 && Math.abs(ez) <= coreHalfZ + 3) continue;
          if (!slopeOkFn(ex, ez, ew, ed)) continue;
          const x0 = ex - (ew - 1) / 2;
          const z0 = ez - (ed - 1) / 2;
          let clash = false;
          for (let j = z0; j < z0 + ed && !clash; j++) {
            for (let i = x0; i < x0 + ew; i++) {
              const ci = cellIdx(i, j);
              if (estateUsed[ci] || riverMask[ci] || tribMask[ci] || tiers[ci] === 4 || (ink && reserved[ci])) { clash = true; break; }
              if (!allowRoads && roadCells[ci]) { clash = true; break; }
            }
          }
          if (clash) continue;
          for (let j = z0; j < z0 + ed; j++) {
            for (let i = x0; i < x0 + ew; i++) estateUsed[cellIdx(i, j)] = 1;
          }
          estates.push([kind, ex, ez, ew, ed]);
          placed = true;
        }
        if (!placed) break;
      }
    }
    tryPlaceEstates(false, false, false);
    if (estates.length < 24) tryPlaceEstates(true, false, false);
    if (estates.length < 24) tryPlaceEstates(true, true, true);

    // 10. 清理过滤：仅隐藏被清理的 tree/rock/ruin 编号，不改变其余任何抽样与 ID
    const clearedSet = new Set();
    const clearedClean = [];
    if (Array.isArray(clearedList) || clearedList instanceof Set) {
      for (const id of clearedList) {
        if (Number.isInteger(id) && id > 0 && !clearedSet.has(id)) {
          clearedSet.add(id);
          clearedClean.push(id);
        }
      }
      clearedClean.sort((a, b) => a - b);
    }
    const finalMarks = clearedSet.size > 0
      ? marks.filter(p => !p.id || !clearedSet.has(p.id))
      : marks;

    const atLookup = indexMarks(finalMarks, bounds);

    // 11. 高程查询函数（平滑双线性采样，平地 tier<=2 高度严格为 0，便于建筑严密落地）
    function sampleGrid(arr, x, z) {
      const fx = clamp(x + halfX, 0, gridW - 1);
      const fz = clamp(z + halfZ, 0, gridD - 1);
      const x0 = Math.floor(fx);
      const z0 = Math.floor(fz);
      const x1 = Math.min(gridW - 1, x0 + 1);
      const z1 = Math.min(gridD - 1, z0 + 1);
      const tx = fx - x0;
      const tz = fz - z0;
      const a = arr[z0 * gridW + x0];
      const b = arr[z0 * gridW + x1];
      const c = arr[z1 * gridW + x0];
      const d = arr[z1 * gridW + x1];
      return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
    }

    const tierAt = (x, z) => {
      const ix = clamp(Math.round(x), -halfX, halfX);
      const iz = clamp(Math.round(z), -halfZ, halfZ);
      return tiers[cellIdx(ix, iz)];
    };
    const elevation = (x, z) => sampleGrid(elevs, x, z);
    const heightAt = (x, z) => {
      if (Number.isInteger(x) && Number.isInteger(z) && inBounds(x, z)) {
        return heights[cellIdx(x, z)];
      }
      return sampleGrid(heights, x, z);
    };

    // 12. 镜头地标（保留既有全部 20 个 sights 键与 8 个近赏镜头）
    const findKind = (k, fallbackX, fallbackZ, fallbackLabel) => {
      const m = finalMarks.find(p => p.kind === k);
      return m ? [m.label, m.x, m.z] : [fallbackLabel, fallbackX, fallbackZ];
    };
    const findOpenPlot = (prefX, prefZ) => {
      for (let rad = 0; rad <= 20; rad++) {
        for (let dz = -rad; dz <= rad; dz++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const x = prefX + dx;
            const z = prefZ + dz;
            if (!inBounds(x, z)) continue;
            if (!atLookup(x, z) && slopeOkFn(x, z, 3, 3)) return [x, z];
          }
        }
      }
      return [prefX, prefZ];
    };

    const courtP = findKind('yamen', -5, -5, '里正草堂');
    const marketP = ink || config.walled
      ? findKind('shop', 5, 5, '东市')
      : findKind('stall', 7, 3, '布篷小摊');
    const templeP = config.walled
      ? findKind('temple', 5, -5, '慈恩寺')
      : findKind('well', 4, -3, '汲水井');
    const innP = ink || config.walled
      ? findKind('inn', -5, 5, '通远客栈')
      : findKind('hut', -4, 5, '土坯草房');
    const garrisonP = config.walled
      ? findKind('camp', -5, -9, '西营')
      : findKind('tent', 4, -4, '旧毡帐');
    const storesP = config.walled
      ? findKind('store', 9, -5, '常平仓')
      : findKind('ruin', 8, 7, '断壁残垣');
    const plotXY = inkPlot || findOpenPlot(-rs * (coreHalfX + 6), 8);
    const plainXY = inkPlain || findOpenPlot(-rs * Math.round(halfX * 0.45), flipZ * 12);
    const fieldRef = fieldsMeta[0] || { x: willowFields.cx, z: willowFields.cz };
    const mainPasture = pastureMarks.slice().sort((a, b) => (b.w * b.d) - (a.w * a.d))[0] || { x: -rs * 35, z: 25, label: '郊野牧场' };
    const groveRef = finalMarks.find(p => p.kind === 'tree' && Math.hypot(p.x, p.z) > coreHalfX + 4) || { x: -rs * 20, z: 26, label: '胡杨林' };

    const sights = {
      gate: ink ? [config.walled ? '南关长街' : '南市街口', gates.south.x, gates.south.z+.7, 16, .54, .61]
        : [config.walled ? '南门长街' : '南侧村口', 0, config.walled ? wallRZ : 6, 17, 0.54, 0.61],
      city: [config.walled ? '河西县城' : '河西聚落', 0, 0, Math.round(Math.max(wallRX, wallRZ) * (ink?3.3:3.6)), 0.18, 0.87],
      court: [courtP[0], courtP[1], courtP[2], 16, 0.35, 0.74],
      market: [marketP[0], marketP[1], marketP[2], 15, -0.57, 0.63],
      temple: [templeP[0], templeP[1], templeP[2], 19, 0.55, 0.67],
      inn: [innP[0], innP[1], innP[2], 13, -0.53, 0.58],
      garrison: [garrisonP[0], garrisonP[1], garrisonP[2], 18, 0.2, 0.77],
      stores: [storesP[0], storesP[1], storesP[2], 15, -0.44, 0.69],
      east: [mainBridge.label, mainBridge.x, mainBridge.z, 22, -0.62, 0.65],
      mill: [millMark.label, millMark.x, millMark.z, 18, -0.65, 0.6],
      village: [bridgeVillage.name, bridgeVillage.x, bridgeVillage.z, 25, -0.52, 0.75],
      west: [springVillage.name, springVillage.x, springVillage.z, 28, 0.46, 0.7],
      south: [willowVillage.name, willowVillage.x, willowVillage.z, 26, -0.39, 0.7],
      plot: ['城郊新坊', plotXY[0], plotXY[1], 18, 0.22, 0.87],
      field: ['引水灌田', fieldRef.x, fieldRef.z, 21, -0.2, 0.87],
      ford: [fords[0].label, fords[0].x, fords[0].z, 17, 0, 0.98],
      plain: ['郊野空地', plainXY[0], plainXY[1], 22, -0.4, 0.81],
      steppe: [mainPasture.label, mainPasture.x, mainPasture.z, 20, -0.45, 0.63],
      grove: [biome.id === 'oasis' ? '翠柳林' : '胡杨林', groveRef.x, groveRef.z, 22, 0.51, 0.71],
      all: ['河西全境', 0, 0, Math.round(bounds.w * 0.78), 0, 1.08]
    };

    const views = [
      [sights.gate[0], sights.gate[1], sights.gate[2], 10.3, 0.48, 0.585, 3.2],
      [courtP[0], courtP[1], courtP[2], 7.8, 0.21, 0.48, 1.6],
      [marketP[0], marketP[1], marketP[2], 7.4, -1.14, 0.54, 1.7],
      [innP[0], innP[1], innP[2], 7.6, 1.17, 0.51, 1.8],
      [templeP[0], templeP[1], templeP[2], 11.2, 0.36, 0.62, 3.6],
      [mainBridge.label, mainBridge.x, mainBridge.z, 9.2, -0.82, 0.53, 1.2],
      [springVillage.name, springVillage.x, springVillage.z, 9.8, 0.37, 0.46, 1.3],
      [millMark.label, millMark.x, millMark.z, 8.2, -1.08, 0.55, 1.2]
    ];

    if(ink){
      // 近赏随店面实际朝向转动，避免只看到背墙。
      for(const shot of [sights.court,sights.market,sights.temple,sights.inn,sights.garrison,sights.stores,...views]){
        const m=atLookup(shot[1],shot[2]);
        if(m && m.frontage)shot[4]+=m.rotation*Math.PI/2;
      }
    }

    // 13. 统计指标
    const tierCounts = [0, 0, 0, 0, 0];
    for (let i = 0; i < totalCells; i++) tierCounts[tiers[i]]++;
    const counts = { trees: 0, rocks: 0, ruins: 0, ponds: 0, pastures: 0, beacons: 0, houses: 0, bridges: 0, canals: 0 };
    for (let i = 0; i < finalMarks.length; i++) {
      const k = finalMarks[i].kind;
      if (k === 'tree') counts.trees++;
      else if (k === 'rock') counts.rocks++;
      else if (k === 'ruin') counts.ruins++;
      else if (k === 'pond') counts.ponds++;
      else if (k === 'pasture') counts.pastures++;
      else if (k === 'beacon') counts.beacons++;
      else if (k === 'house' || k === 'hut') counts.houses++;
      else if (k === 'bridge') counts.bridges++;
      else if (k === 'canal') counts.canals++;
    }
    const pastureArea = finalMarks.reduce((s, m) => s + (m.kind === 'pasture' ? m.w * m.d : 0), 0);

    return {
      config,
      ...(ink ? {formName,gates} : {}),
      biome,
      bounds,
      marks: finalMarks,
      cleared: clearedClean,
      fords,
      riverBars,
      villages,
      fields: fieldsMeta,
      estates,
      exits,
      riverX,
      riverWidthAt,
      floodCoast,
      elevation,
      heightAt,
      tierAt,
      slopeOk: slopeOkFn,
      sights,
      views,
      index: customMarks => indexMarks(customMarks || finalMarks, bounds),
      at: atLookup,
      stats: {
        ...counts,
        pastureArea,
        tiers: tierCounts,
        buildableCells: tierCounts[1] + tierCounts[2] + tierCounts[3]
      }
    };
  }

  function generate(cfg, cleared = []) {
    return makeLayoutCore(normalizeConfig(cfg), cleared);
  }

  // 验证全县路网（道路 + 桥梁 + 城门）是否连通中心、四方边关、三村与水磨。
  function checkConnectivity(layout) {
    if (!layout || !Array.isArray(layout.marks) || !layout.bounds || !layout.exits) return false;
    const { halfX, halfZ, w, d } = layout.bounds;
    const at = indexMarks(layout.marks, layout.bounds);
    const cellIdx = (x, z) => (z + halfZ) * w + (x + halfX);
    const isPassable = m => !!m && (m.kind === 'road' || m.kind === 'bridge' || m.kind === 'gate');

    let start = null;
    if (isPassable(at(0, 0))) {
      start = [0, 0];
    } else {
      for (let rad = 1; rad <= 5 && !start; rad++) {
        for (let dz = -rad; dz <= rad && !start; dz++) {
          for (let dx = -rad; dx <= rad && !start; dx++) {
            if (isPassable(at(dx, dz))) start = [dx, dz];
          }
        }
      }
    }
    if (!start) return false;

    const visited = new Uint8Array(w * d);
    const queue = [start[0], start[1]];
    visited[cellIdx(start[0], start[1])] = 1;
    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length) {
      const cx = queue[head++];
      const cz = queue[head++];
      for (let i = 0; i < 4; i++) {
        const nx = cx + dirs[i][0];
        const nz = cz + dirs[i][1];
        if (nx < -halfX || nx > halfX || nz < -halfZ || nz > halfZ) continue;
        const ni = cellIdx(nx, nz);
        if (visited[ni]) continue;
        if (isPassable(at(nx, nz))) {
          visited[ni] = 1;
          queue.push(nx, nz);
        }
      }
    }

    const reachedNear = (tx, tz, maxDist = 0) => {
      for (let dz = -maxDist; dz <= maxDist; dz++) {
        for (let dx = -maxDist; dx <= maxDist; dx++) {
          if (Math.abs(dx) + Math.abs(dz) > maxDist) continue;
          const x = tx + dx;
          const z = tz + dz;
          if (x < -halfX || x > halfX || z < -halfZ || z > halfZ) continue;
          if (visited[cellIdx(x, z)]) return true;
        }
      }
      return false;
    };

    for (const dir of ['north', 'south', 'east', 'west']) {
      const ex = layout.exits[dir];
      if (!ex || !reachedNear(ex.x, ex.z, 0)) return false;
    }
    if (!Array.isArray(layout.villages) || layout.villages.length < 3) return false;
    for (const v of layout.villages) {
      if (!reachedNear(v.x, v.z, 1)) return false;
    }
    const mill = layout.marks.find(m => m.kind === 'mill');
    if (!mill || !reachedNear(mill.x, mill.z, 3)) return false;
    return true;
  }

  // E2 淡墨街巷风格宣纸舆图预览（四模式：elevation / water / resources / roads）
  function drawPreview(canvas, layout, mode = 'elevation') {
    if (!canvas || !canvas.getContext || !layout) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const cw = canvas.width || 640;
    const ch = canvas.height || 480;
    const { bounds, biome, marks } = layout;
    const { halfX, halfZ, w, d } = bounds;
    const pal = biome.palette;
    const viewMode = ['elevation', 'water', 'resources', 'roads'].includes(mode) ? mode : 'elevation';

    ctx.save();
    // 宣纸底色
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, '#f7edd5');
    bg.addColorStop(1, '#e7d4ad');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const padX = Math.max(20, cw * 0.055);
    const padY = Math.max(24, ch * 0.085);
    const scale = Math.min((cw - padX * 2) / w, (ch - padY * 2) / d);
    const ox = cw / 2;
    const oy = ch / 2 + 4;
    const px = x => ox + x * scale;
    const py = z => oy + z * scale;
    const cellW = Math.max(1, scale + 0.35);

    const mapLeft = px(-halfX - 0.5);
    const mapTop = py(-halfZ - 0.5);
    const mapW = w * scale;
    const mapH = d * scale;

    // 淡墨纸影框
    ctx.fillStyle = 'rgba(72, 54, 34, 0.09)';
    ctx.fillRect(mapLeft + 4, mapTop + 4, mapW, mapH);
    ctx.fillStyle = pal.base;
    ctx.fillRect(mapLeft, mapTop, mapW, mapH);

    // 1. 地形分层设色与等高淡墨线
    const tierColors = viewMode === 'elevation'
      ? [pal.water, pal.low, pal.base, pal.high, pal.cliff]
      : viewMode === 'water'
        ? ['#7ab1b0', '#e3e4c9', '#f2e8ce', '#e6dac0', '#c8bba1']
        : ['#94b7b5', '#e4dfc2', '#eee3c7', '#dfd2b3', '#bdb093'];

    for (let z = -halfZ; z <= halfZ; z++) {
      for (let x = -halfX; x <= halfX; x++) {
        const t = layout.tierAt(x, z);
        ctx.fillStyle = tierColors[t] || pal.base;
        ctx.fillRect(px(x - 0.5), py(z - 0.5), cellW, cellW);

        // 山崖斜皴与等高墨线
        const tn = layout.tierAt(x, z - 1);
        const tw = layout.tierAt(x - 1, z);
        if (t === 4 && (tn < 4 || tw < 4)) {
          ctx.fillStyle = viewMode === 'elevation' ? 'rgba(54,42,30,0.34)' : 'rgba(68,58,45,0.22)';
          ctx.fillRect(px(x - 0.5), py(z - 0.5), cellW, cellW);
        } else if (t === 3 && (tn < 3 || tw < 3)) {
          ctx.fillStyle = 'rgba(84,68,48,0.18)';
          ctx.fillRect(px(x - 0.5), py(z - 0.5), Math.max(1, scale * 0.45), Math.max(1, scale * 0.45));
        } else if (viewMode === 'elevation' && t === 4 && ((x + z) & 1) === 0) {
          ctx.fillStyle = 'rgba(255,244,220,0.14)';
          ctx.fillRect(px(x - 0.5), py(z - 0.5), cellW * 0.7, cellW * 0.7);
        }
      }
    }

    // 2. 按模式绘出河道、支渠、塘池、牧场、田亩、林石与路网
    const drawRectMark = (m, fill, stroke) => {
      const [x0, z0] = footprintBounds(m);
      ctx.fillStyle = fill;
      const bleed=layout.config.ink && m.kind==='road' ? .36 : 0;
      ctx.fillRect(px(x0 - 0.5), py(z0 - 0.5), m.w * scale+bleed, m.d * scale+bleed);
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(0.75, scale * 0.14);
        ctx.strokeRect(px(x0 - 0.5), py(z0 - 0.5), m.w * scale, m.d * scale);
      }
    };

    const drawLabel = (text, x, z, color = '#2f2419', fontSize = 11, bold = true) => {
      ctx.font = (bold ? 'bold ' : '') + fontSize + 'px KaiTi,STKaiti,"Noto Serif CJK SC",serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(249,240,218,0.92)';
      ctx.strokeText(text, px(x), py(z));
      ctx.fillStyle = color;
      ctx.fillText(text, px(x), py(z));
    };

    // 水系底层
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.kind === 'river') {
        drawRectMark(m, viewMode === 'water' ? '#58979d' : pal.water, null);
      } else if (m.kind === 'pond') {
        drawRectMark(m, viewMode === 'water' ? '#498c94' : pal.water, viewMode === 'water' ? '#2e5d63' : '#96a58e');
      } else if (m.kind === 'canal') {
        drawRectMark(m, viewMode === 'water' ? '#5fa39e' : '#7ea9a1', null);
      }
    }

    // 牧场与灌田
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.kind === 'pasture') {
        const fill = viewMode === 'resources' ? 'rgba(130, 166, 86, 0.72)' : 'rgba(154, 174, 102, 0.42)';
        const stroke = viewMode === 'resources' ? '#51693a' : 'rgba(92,107,61,0.5)';
        drawRectMark(m, fill, stroke);
      } else if (m.kind === 'field') {
        let fill = 'rgba(148,166,94,0.58)';
        let stroke = 'rgba(94,104,58,0.6)';
        if (viewMode === 'water') {
          fill = m.area === 'willow' ? '#85a967' : m.area === 'bridge' ? '#70a08d' : '#a9b36b';
          stroke = '#3c5442';
        }
        drawRectMark(m, fill, stroke);
      }
    }

    // 汛期淹没区（水系视图）
    if (viewMode === 'water' && layout.floodCoast && layout.floodCoast.length > 2) {
      ctx.save();
      ctx.beginPath();
      layout.floodCoast.forEach(([fx, fz], i) => {
        if (i === 0) ctx.moveTo(px(fx), py(fz));
        else ctx.lineTo(px(fx), py(fz));
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(72, 134, 146, 0.36)';
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#2d5c66';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // 林木、乱石、残垣、烽燧
    if (viewMode === 'resources' || viewMode === 'elevation') {
      const alpha = viewMode === 'resources' ? 1 : 0.6;
      ctx.globalAlpha = alpha;
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i];
        if (m.kind === 'tree') {
          ctx.fillStyle = pal.tree;
          ctx.beginPath();
          ctx.arc(px(m.x), py(m.z), Math.max(1.2, scale * 0.56), 0, Math.PI * 2);
          ctx.fill();
        } else if (m.kind === 'rock') {
          drawRectMark(m, '#7b6c5c', viewMode === 'resources' ? '#493c31' : null);
        } else if (m.kind === 'ruin') {
          drawRectMark(m, '#b06444', '#5c2f1f');
        } else if (m.kind === 'beacon') {
          ctx.fillStyle = '#a33524';
          ctx.strokeStyle = '#fff0cf';
          ctx.lineWidth = 1.2;
          const bx = px(m.x);
          const bz = py(m.z);
          const r = Math.max(3, scale * 1.15);
          ctx.beginPath();
          ctx.moveTo(bx, bz - r);
          ctx.lineTo(bx + r, bz);
          ctx.lineTo(bx, bz + r);
          ctx.lineTo(bx - r, bz);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    // 路网、城垣与桥梁
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.kind === 'road') {
        const fill = viewMode === 'roads' ? (layout.config.ink && m.label!=='坊巷' ? '#a66e35' : '#c88d4b') : '#d2b48a';
        const stroke = viewMode === 'roads' && !layout.config.ink ? 'rgba(65,45,25,0.45)' : null;
        drawRectMark(m, fill, stroke);
      }
    }
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.kind === 'wall') {
        drawRectMark(m, '#6e523a', '#3b2b1e');
      } else if (m.kind === 'gate') {
        drawRectMark(m, '#9c3827', '#fff0cf');
      } else if (m.kind === 'bridge') {
        drawRectMark(m, '#854e32', viewMode === 'roads' ? '#fff0cf' : '#3a2417');
      } else if (['yamen', 'house', 'hut', 'tent', 'shop', 'stall', 'inn', 'temple', 'store', 'camp', 'well', 'mill'].includes(m.kind)) {
        drawRectMark(m, m.kind === 'yamen' ? '#9c3827' : m.kind === 'mill' ? '#4f6d6d' : m.frontage && m.kind==='shop' ? '#a64e35' : '#735a44', 'rgba(42,30,19,0.55)');
      }
    }

    // 田号（水系图）
    if (viewMode === 'water') {
      for (const f of layout.fields) {
        drawLabel(String(f.fieldId), f.x, f.z, '#233528', Math.max(8, Math.min(11, scale * 1.9)), true);
      }
      for (const fd of layout.fords) {
        drawLabel('渡', fd.x, fd.z, '#244b52', 9, true);
      }
      const fc = layout.floodCoast[Math.floor(layout.floodCoast.length / 2)];
      if (fc) drawLabel('汛区', fc[0], fc[1], '#1f4c57', 10, true);
    }

    // 地名标注
    if (viewMode === 'roads' || viewMode === 'elevation') {
      drawLabel(layout.formName || (layout.config.walled ? '河西县城' : '始建聚落'), 0, 0, '#7c291b', 11, true);
      for (const v of layout.villages) {
        drawLabel(v.name, v.x, v.z - 4, '#2d2318', 10, true);
      }
      const mill = marks.find(m => m.kind === 'mill');
      if (mill) drawLabel('水磨', mill.x, mill.z + 3.5, '#2b4b4c', 9, true);
      if (viewMode === 'roads') {
        drawLabel('北关', layout.exits.north.x, layout.exits.north.z + 4, '#6b281c', 9, true);
        drawLabel('南关', layout.exits.south.x, layout.exits.south.z - 4, '#6b281c', 9, true);
        drawLabel('西出', layout.exits.west.x + 6, layout.exits.west.z, '#6b281c', 9, true);
        drawLabel('东行', layout.exits.east.x - 6, layout.exits.east.z, '#6b281c', 9, true);
      }
    }

    // 外框墨线
    ctx.strokeStyle = '#6e573b';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(mapLeft, mapTop, mapW, mapH);
    ctx.strokeStyle = '#bfa375';
    ctx.lineWidth = 1;
    ctx.strokeRect(mapLeft - 4, mapTop - 4, mapW + 8, mapH + 8);

    // 左上角朱印标题
    const titles = {
      elevation: '高程图',
      water: '水系图',
      resources: '物产图',
      roads: '驿道图'
    };
    const titleText = biome.name + ' · ' + titles[viewMode] + ' · #' + layout.config.seed;
    ctx.fillStyle = '#9c3827';
    ctx.fillRect(mapLeft, 6, 16, 16);
    ctx.strokeStyle = '#fff0cf';
    ctx.lineWidth = 1;
    ctx.strokeRect(mapLeft + 2, 8, 12, 12);
    ctx.font = 'bold 11px KaiTi,STKaiti,serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff0cf';
    ctx.fillText('图', mapLeft + 8, 14.5);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#362b21';
    ctx.font = 'bold 13px KaiTi,STKaiti,"Noto Serif CJK SC",serif';
    ctx.fillText(titleText, mapLeft + 22, 14.5);

    // 右上角指北针
    const nx = cw - padX - 8;
    const ny = 14;
    ctx.fillStyle = '#2f2419';
    ctx.textAlign = 'right';
    ctx.font = 'bold 12px KaiTi,STKaiti,serif';
    ctx.fillText('北 ↑', nx, ny);

    // 左下角比例尺
    const barCells = 20;
    const barPx = barCells * scale;
    const bx = mapLeft;
    const by = ch - 11;
    ctx.strokeStyle = '#3a2d1f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + barPx, by);
    ctx.lineTo(bx + barPx, by - 4);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = '11px KaiTi,STKaiti,serif';
    ctx.fillStyle = '#3a2d1f';
    ctx.fillText(barCells + ' 格（' + bounds.w + '×' + bounds.d + '）', bx + barPx + 8, by - 1);

    ctx.restore();
    return true;
  }

  root.CountyMap = {
    biomes,
    biomeById,
    sizes,
    normalizeConfig,
    savedConfig,
    nextInkSeed,
    generate,
    checkConnectivity,
    drawPreview,
    indexMarks
  };
})(globalThis);
