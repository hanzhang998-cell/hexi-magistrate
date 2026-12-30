// 《河西守令》沙盘世界系统：双模式绿洲生成、白纸自由砌城、自动邻接木桥、覆盖率与 A* 寻路
import * as THREE from 'three';
import {
  GRID_SIZE,
  TILE_SIZE,
  PALETTE,
  DAY_PHASES,
  WEATHER_TYPES,
  TERRAIN_TYPES,
  BUILDING_CATALOG,
  gridToWorld,
  worldToGrid,
  inBounds
} from './contracts.js';

// 四向邻接掩码：N=1(gz-1), E=2(gx+1), S=4(gz+1), W=8(gx-1)
const DIR_MASK = [
  { dx: 0, dz: -1, bit: 1 }, // N
  { dx: 1, dz: 0, bit: 2 },  // E
  { dx: 0, dz: 1, bit: 4 },  // S
  { dx: -1, dz: 0, bit: 8 }  // W
];

// 天然绿洲河道四连通折线节点：自南缘 (6,31) 蜿蜒东北流经 (16,21)、穿古道浅滩 (21,15) 至东缘 (31,9)
const NATURAL_CANAL_PATH = [
  [6, 31], [6, 30], [7, 30], [8, 30], [8, 29], [9, 29], [10, 29],
  [10, 28], [11, 28], [12, 28], [12, 27], [13, 27], [13, 26], [14, 26],
  [14, 25], [15, 25], [15, 24], [16, 24], [16, 23], [16, 22], [16, 21],
  [17, 21], [18, 21], [18, 20], [19, 20], [19, 19], [20, 19], [20, 18],
  [20, 17], [21, 17], [21, 16], [21, 15], [21, 14], [21, 13], [22, 13],
  [22, 12], [23, 12], [24, 12], [24, 11], [25, 11], [26, 11], [26, 10],
  [27, 10], [28, 10], [29, 10], [29, 9], [30, 9], [31, 9]
];

// 外围砾石戈壁斑块（避开绿洲沃土与核心筑城带）
const GOBI_ROCK_PATCHES = [
  { cx: 5, cz: 5, r: 2.1 },
  { cx: 27, cz: 26, r: 2.3 },
  { cx: 4, cz: 23, r: 1.7 },
  { cx: 28, cz: 4, r: 1.8 }
];

// 荒漠与绿洲原生 16 棵金秋胡杨坐标
const WILD_POPLAR_SPOTS = [
  [8, 27], [11, 25], [14, 23], [15, 20], [18, 23], [20, 21],
  [19, 16], [22, 17], [22, 14], [20, 12], [24, 13], [25, 9],
  [28, 12], [9, 13], [7, 17], [14, 14]
];

// 原生戈壁顽石点缀坐标
const WILD_ROCK_SPOTS = [
  [4, 5], [6, 6], [26, 26], [28, 25], [4, 22], [28, 4], [3, 12], [29, 19]
];

// 城外流民营帐候选扎营格（关西古道南北两侧沙地）
const REFUGEE_CAMP_SPOTS = [
  [6, 13], [8, 12], [5, 12], [7, 17], [5, 18], [9, 18], [4, 13], [4, 17],
  [3, 14], [3, 16], [8, 19], [6, 11]
];

const TERRAIN_LABELS = {
  [TERRAIN_TYPES.SAND]: '河西黄沙地',
  [TERRAIN_TYPES.TRACK]: '丝路车辙古道',
  [TERRAIN_TYPES.CANAL]: '绿洲清泉水渠',
  [TERRAIN_TYPES.OASIS_SOIL]: '绿洲河畔沃土',
  [TERRAIN_TYPES.ROCK]: '戈壁砾石滩'
};

function coordHash(gx, gz) {
  return (((gx * 73856093) ^ (gz * 19349663) ^ 0x9e3779b9) >>> 0);
}

function normalizeRot(rotation) {
  return ((Number(rotation) || 0) % 2 + 2) % 2;
}

function footprintCenterWorld(anchorGx, anchorGz, effW, effD) {
  const centerGx = anchorGx + (effW - 1) / 2;
  const centerGz = anchorGz + (effD - 1) / 2;
  return {
    centerGx,
    centerGz,
    x: (centerGx - GRID_SIZE / 2 + 0.5) * TILE_SIZE,
    z: (centerGz - GRID_SIZE / 2 + 0.5) * TILE_SIZE
  };
}

function normalizeCellsInput(cellsList) {
  if (!cellsList) return [];
  const raw = Array.isArray(cellsList) ? cellsList : [cellsList];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item) continue;
    const gx = Array.isArray(item) ? Math.round(item[0]) : Math.round(item.gx);
    const gz = Array.isArray(item) ? Math.round(item[1]) : Math.round(item.gz);
    if (!Number.isFinite(gx) || !Number.isFinite(gz)) continue;
    const key = `${gx},${gz}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ gx, gz });
  }
  return out;
}

export function createWorldSystem(scene, modelFactory) {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'hexi-world-root';
  if (scene && typeof scene.add === 'function') {
    scene.add(worldGroup);
  }

  // 分层子组：确保 initMap 重建地图时绝不误删外部挂载在 worldGroup 上的 actorsGroup
  const plinthGroup = new THREE.Group();
  plinthGroup.name = 'diorama-plinth-group';
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'terrain-chunk-group';
  const structuresGroup = new THREE.Group();
  structuresGroup.name = 'structures-group';
  const sceneryGroup = new THREE.Group();
  sceneryGroup.name = 'scenery-group';
  const refugeeGroup = new THREE.Group();
  refugeeGroup.name = 'refugee-camp-group';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'world-fx-group';
  const previewGroup = new THREE.Group();
  previewGroup.name = 'build-preview-group';

  worldGroup.add(
    plinthGroup,
    terrainGroup,
    structuresGroup,
    sceneryGroup,
    refugeeGroup,
    fxGroup,
    previewGroup
  );

  // 固定引用的 32x32 网格与实体列表（同时兼容 Array 遍历与 .get(id) 查询）
  const grid = Array.from({ length: GRID_SIZE }, () => new Array(GRID_SIZE));
  const entities = [];
  const entityById = new Map();
  Object.defineProperties(entities, {
    get: {
      value: (id) => entityById.get(id) || null,
      enumerable: false
    },
    has: {
      value: (id) => entityById.has(id),
      enumerable: false
    }
  });

  let nextEntitySeq = 1;
  let plinthMounted = false;
  let activeGameState = null;

  // 动画与粒子队列
  const bounceAnims = [];
  const dustParticles = [];
  const activeRefugeeTents = [];
  const swayProps = [];

  // 覆盖率缓存
  const coverageStats = {
    irrigatedRatio: 0,
    farmIrrigatedRatio: 1,
    watchCoveredRatio: 1,
    irrigatedFarms: 0,
    totalFarms: 0,
    coveredBuildings: 0,
    totalVulnerableBuildings: 0
  };

  // 共享粒子与预览材质（属于 world.js 私有，不污染 modelFactory 材质）
  const sharedDustGeo = new THREE.SphereGeometry(0.22, 7, 6);
  const ghostValidMat = new THREE.MeshStandardMaterial({
    color: 0x35b888,
    emissive: 0x165e43,
    emissiveIntensity: 0.45,
    roughness: 0.5,
    metalness: 0.05,
    transparent: true,
    opacity: 0.52,
    depthWrite: false
  });
  const ghostInvalidMat = new THREE.MeshStandardMaterial({
    color: 0xd94638,
    emissive: 0x6e1b14,
    emissiveIntensity: 0.5,
    roughness: 0.5,
    metalness: 0.05,
    transparent: true,
    opacity: 0.54,
    depthWrite: false
  });
  const ghostDemolishMat = new THREE.MeshStandardMaterial({
    color: 0xe08a34,
    emissive: 0x73360c,
    emissiveIntensity: 0.5,
    roughness: 0.5,
    transparent: true,
    opacity: 0.55,
    depthWrite: false
  });
  const padValidMat = new THREE.MeshBasicMaterial({
    color: 0x3cd09c,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  const padInvalidMat = new THREE.MeshBasicMaterial({
    color: 0xe65043,
    transparent: true,
    opacity: 0.38,
    depthWrite: false
  });
  const padDemolishMat = new THREE.MeshBasicMaterial({
    color: 0xf09c3e,
    transparent: true,
    opacity: 0.4,
    depthWrite: false
  });

  const unitPadGeo = new THREE.BoxGeometry(TILE_SIZE * 0.94, 0.08, TILE_SIZE * 0.94);
  const unitWallGhostGeo = new THREE.BoxGeometry(TILE_SIZE * 0.86, 2.25, TILE_SIZE * 0.86);
  const unitRoadGhostGeo = new THREE.BoxGeometry(TILE_SIZE * 0.9, 0.18, TILE_SIZE * 0.9);
  const unitCanalGhostGeo = new THREE.BoxGeometry(TILE_SIZE * 0.88, 0.14, TILE_SIZE * 0.88);
  const ghostProtoCache = new Map();

  // ---------------- 基础辅助方法 ----------------

  function registerEntity(entity) {
    entities.push(entity);
    entityById.set(entity.id, entity);
  }

  function unregisterEntity(entityId) {
    const entity = entityById.get(entityId);
    if (!entity) return null;
    entityById.delete(entityId);
    const idx = entities.indexOf(entity);
    if (idx !== -1) entities.splice(idx, 1);
    return entity;
  }

  function clearGroupChildren(group) {
    while (group.children.length > 0) {
      group.remove(group.children[group.children.length - 1]);
    }
  }

  function ensurePlinth() {
    if (plinthMounted) return;
    if (modelFactory && typeof modelFactory.createDioramaPlinth === 'function') {
      const plinth = modelFactory.createDioramaPlinth(GRID_SIZE * TILE_SIZE);
      if (plinth) {
        plinthGroup.add(plinth);
        plinthMounted = true;
      }
    }
  }

  function rebuildTerrainMesh() {
    clearGroupChildren(terrainGroup);
    if (modelFactory && typeof modelFactory.createTerrainChunkMesh === 'function') {
      const terrainMesh = modelFactory.createTerrainChunkMesh(grid);
      if (terrainMesh) {
        terrainGroup.add(terrainMesh);
      }
    }
  }

  function getToolCost(toolId, gameState) {
    const def = BUILDING_CATALOG[toolId];
    if (!def || toolId === 'demolish') return 0;
    const base = def.costSilver || 0;
    const heavyCorvee = (gameState || activeGameState)?.policies?.corveeLevel === 'heavy';
    return heavyCorvee ? Math.round(base * 0.8) : base;
  }

  function getFootprint(type, gx, gz, rotation = 0) {
    const def = BUILDING_CATALOG[type];
    const [baseW, baseD] = def?.size || [1, 1];
    const rot = normalizeRot(rotation);
    const effW = rot === 1 ? baseD : baseW;
    const effD = rot === 1 ? baseW : baseD;
    const cells = [];
    for (let dx = 0; dx < effW; dx++) {
      for (let dz = 0; dz < effD; dz++) {
        cells.push({ gx: gx + dx, gz: gz + dz });
      }
    }
    return cells;
  }

  function getEffectiveSize(type, rotation = 0) {
    const def = BUILDING_CATALOG[type];
    const [baseW, baseD] = def?.size || [1, 1];
    const rot = normalizeRot(rotation);
    return {
      rot,
      effW: rot === 1 ? baseD : baseW,
      effD: rot === 1 ? baseW : baseD
    };
  }

  function isGateCell(gx, gz) {
    if (!inBounds(gx, gz)) return false;
    const eid = grid[gx][gz].entityId;
    if (!eid) return false;
    const ent = entityById.get(eid);
    return Boolean(ent && ent.type === 'gate');
  }

  function alignBuildingRotation(mesh, rot, effW, effD) {
    if (!mesh) return;
    if (effW !== effD) {
      const box = new THREE.Box3().setFromObject(mesh);
      if (!box.isEmpty()) {
        const sizeX = box.max.x - box.min.x;
        const sizeZ = box.max.z - box.min.z;
        if (effD > effW && sizeX > sizeZ * 1.15) {
          mesh.rotation.y = Math.PI / 2;
        } else if (effW > effD && sizeZ > sizeX * 1.15) {
          mesh.rotation.y = 0;
        }
        return;
      }
    }
    if (rot === 1 && Math.abs(mesh.rotation.y) < 0.001) {
      mesh.rotation.y = Math.PI / 2;
    }
  }

  // ---------------- 野景道具（胡杨、砾石、界碑） ----------------

  function clearSceneryPropAt(gx, gz) {
    if (!inBounds(gx, gz)) return;
    const cell = grid[gx][gz];
    if (!cell.prop) return;
    if (cell.prop.mesh) {
      sceneryGroup.remove(cell.prop.mesh);
      const idx = swayProps.indexOf(cell.prop);
      if (idx !== -1) swayProps.splice(idx, 1);
    }
    cell.prop = null;
  }

  function placeSceneryPropAt(kind, gx, gz, scaleOverride = null) {
    if (!inBounds(gx, gz)) return null;
    const cell = grid[gx][gz];
    if (cell.canal || cell.entityId || cell.road) return null;
    clearSceneryPropAt(gx, gz);

    if (!modelFactory || typeof modelFactory.createSceneryProp !== 'function') return null;
    const seed = coordHash(gx, gz);
    const mesh = modelFactory.createSceneryProp(kind, seed);
    if (!mesh) return null;

    const wp = gridToWorld(gx, gz);
    const jitter = kind === 'stele' ? 0 : (((seed % 100) / 100 - 0.5) * 0.36);
    mesh.position.set(wp.x + jitter, 0, wp.z - jitter * 0.8);
    if (kind !== 'stele') {
      mesh.rotation.y = ((seed % 360) * Math.PI) / 180;
    }
    const baseScale = scaleOverride || (kind === 'poplar' ? 0.88 + (seed % 30) / 100 : 1.0);
    mesh.scale.setScalar(baseScale);

    sceneryGroup.add(mesh);
    const propRecord = {
      kind,
      gx,
      gz,
      mesh,
      seed,
      baseRotZ: mesh.rotation.z || 0,
      baseRotX: mesh.rotation.x || 0,
      phase: (seed % 628) / 100
    };
    cell.prop = propRecord;
    if (kind === 'poplar') {
      swayProps.push(propRecord);
    }
    return propRecord;
  }

  // 大型建筑落成后，在邻近合法沙地边缘点缀 1 棵小胡杨，营造参考图街巷绿荫感
  function tryPlantAccentPoplar(cells) {
    const candidates = [];
    for (const c of cells) {
      for (const d of DIR_MASK) {
        const nx = c.gx + d.dx;
        const nz = c.gz + d.dz;
        if (!inBounds(nx, nz)) continue;
        if (nz === 15) continue; // 不遮挡丝路主干古道
        const nCell = grid[nx][nz];
        if (nCell.canal || nCell.entityId || nCell.road || nCell.prop) continue;
        if (nCell.terrain !== TERRAIN_TYPES.SAND && nCell.terrain !== TERRAIN_TYPES.OASIS_SOIL) continue;
        candidates.push({ gx: nx, gz: nz });
      }
    }
    if (candidates.length === 0) return;

    // 若邻近 2 格内已有胡杨则不再重复种植，避免过于拥挤
    for (const cand of candidates) {
      let nearbyTree = false;
      for (let dx = -2; dx <= 2 && !nearbyTree; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const tx = cand.gx + dx;
          const tz = cand.gz + dz;
          if (inBounds(tx, tz) && grid[tx][tz].prop?.kind === 'poplar') {
            nearbyTree = true;
            break;
          }
        }
      }
      if (!nearbyTree) {
        const s = 0.72 + (coordHash(cand.gx, cand.gz) % 16) / 100;
        placeSceneryPropAt('poplar', cand.gx, cand.gz, s);
        return;
      }
    }
  }

  // ---------------- 弹性落建动画与夯土尘烟粒子 ----------------

  function enqueueBounce(mesh) {
    if (!mesh) return;
    mesh.scale.set(0.92, 0.15, 0.92);
    bounceAnims.push({
      mesh,
      elapsed: 0,
      duration: 0.42
    });
  }

  function spawnDustBurst(wx, wz, footprintSpan = 1, count = 11) {
    const radiusBase = Math.max(0.55, footprintSpan * TILE_SIZE * 0.36);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.21;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? PALETTE.sandLight : PALETTE.plasterPatch,
        transparent: true,
        opacity: 0.74,
        depthWrite: false
      });
      const puff = new THREE.Mesh(sharedDustGeo, mat);
      const r0 = radiusBase * (0.45 + (i % 4) * 0.14);
      puff.position.set(
        wx + Math.cos(angle) * r0,
        0.16 + (i % 3) * 0.08,
        wz + Math.sin(angle) * r0
      );
      const s0 = 0.55 + (i % 4) * 0.18;
      puff.scale.setScalar(s0);
      fxGroup.add(puff);
      dustParticles.push({
        mesh: puff,
        mat,
        vx: Math.cos(angle) * (1.35 + (i % 3) * 0.45),
        vy: 0.95 + (i % 4) * 0.25,
        vz: Math.sin(angle) * (1.35 + (i % 3) * 0.45),
        elapsed: 0,
        duration: 0.5 + (i % 3) * 0.08,
        startScale: s0
      });
    }
  }

  // ---------------- 城墙与石板路/木桥四向邻接重算 ----------------

  function computeWallMaskAt(gx, gz) {
    let mask = 0;
    for (const d of DIR_MASK) {
      const nx = gx + d.dx;
      const nz = gz + d.dz;
      if (!inBounds(nx, nz)) continue;
      if (grid[nx][nz].wall || isGateCell(nx, nz)) {
        mask |= d.bit;
      }
    }
    return mask;
  }

  function computeRoadMaskAt(gx, gz) {
    let mask = 0;
    for (const d of DIR_MASK) {
      const nx = gx + d.dx;
      const nz = gz + d.dz;
      if (!inBounds(nx, nz)) continue;
      if (grid[nx][nz].road || isGateCell(nx, nz)) {
        mask |= d.bit;
      }
    }
    const cell = grid[gx][gz];
    // 若单格率先铺在水渠上尚未接通前后石路，依据水渠走向自动赋予垂直跨渠桥向掩码
    if (cell.canal && mask === 0) {
      const canalNS =
        (inBounds(gx, gz - 1) && grid[gx][gz - 1].canal) ||
        (inBounds(gx, gz + 1) && grid[gx][gz + 1].canal);
      const canalEW =
        (inBounds(gx - 1, gz) && grid[gx - 1][gz].canal) ||
        (inBounds(gx + 1, gz) && grid[gx + 1][gz].canal);
      if (canalNS && !canalEW) {
        mask = 2 | 8; // 东西向横跨南北水渠
      } else if (canalEW && !canalNS) {
        mask = 1 | 4; // 南北向横跨东西水渠
      } else {
        mask = 2 | 8;
      }
    }
    return mask;
  }

  function rebuildSingleWallMesh(gx, gz, animate = false) {
    if (!inBounds(gx, gz)) return;
    const cell = grid[gx][gz];
    if (!cell.wall || !cell.entityId) return;
    const entity = entityById.get(cell.entityId);
    if (!entity || entity.type !== 'wall') return;

    const mask = computeWallMaskAt(gx, gz);
    cell.wallMask = mask;
    entity.mask = mask;

    const touchesGate = DIR_MASK.some((d) => isGateCell(gx + d.dx, gz + d.dz));
    const isCornerOrEnd = mask !== 5 && mask !== 10;
    const h = coordHash(gx, gz);
    const hasFlag = touchesGate || (isCornerOrEnd && (h % 2 === 0)) || ((gx + gz) % 4 === 0);
    const hasTorch = touchesGate || ((gx * 3 + gz * 5) % 3 === 0);
    entity.hasFlag = hasFlag;
    entity.hasTorch = hasTorch;

    if (entity.mesh) {
      structuresGroup.remove(entity.mesh);
    }
    if (modelFactory && typeof modelFactory.createWallMesh === 'function') {
      const mesh = modelFactory.createWallMesh({ mask, hasFlag, hasTorch });
      if (mesh) {
        mesh.position.set(entity.x, 0, entity.z);
        mesh.userData = { ...mesh.userData, entityId: entity.id, type: 'wall', gx, gz };
        structuresGroup.add(mesh);
        entity.mesh = mesh;
        if (animate) enqueueBounce(mesh);
      }
    }
  }

  function rebuildSingleRoadMesh(gx, gz, animate = false) {
    if (!inBounds(gx, gz)) return;
    const cell = grid[gx][gz];
    if (!cell.road || !cell.roadEntityId) return;
    const entity = entityById.get(cell.roadEntityId);
    if (!entity || entity.type !== 'road') return;

    const mask = computeRoadMaskAt(gx, gz);
    const isBridge = Boolean(cell.canal && cell.road);
    cell.roadMask = mask;
    cell.isBridge = isBridge;
    entity.mask = mask;
    entity.isBridge = isBridge;
    entity.name = isBridge ? '跨渠古木桥' : BUILDING_CATALOG.road.name;

    if (entity.mesh) {
      structuresGroup.remove(entity.mesh);
    }
    if (modelFactory && typeof modelFactory.createRoadMesh === 'function') {
      const mesh = modelFactory.createRoadMesh({ isBridge, mask });
      if (mesh) {
        mesh.position.set(entity.x, 0, entity.z);
        mesh.userData = { ...mesh.userData, entityId: entity.id, type: 'road', isBridge, gx, gz };
        structuresGroup.add(mesh);
        entity.mesh = mesh;
        if (animate) enqueueBounce(mesh);
      }
    }
  }

  function refreshWallNeighborhood(cellsList, newlyPlacedSet = null) {
    const dirty = new Set();
    for (const c of cellsList) {
      dirty.add(`${c.gx},${c.gz}`);
      for (const d of DIR_MASK) {
        const nx = c.gx + d.dx;
        const nz = c.gz + d.dz;
        if (inBounds(nx, nz)) dirty.add(`${nx},${nz}`);
      }
    }
    for (const key of dirty) {
      const [gxStr, gzStr] = key.split(',');
      const gx = Number(gxStr);
      const gz = Number(gzStr);
      if (grid[gx][gz].wall) {
        rebuildSingleWallMesh(gx, gz, Boolean(newlyPlacedSet && newlyPlacedSet.has(key)));
      }
    }
  }

  function refreshRoadNeighborhood(cellsList, newlyPlacedSet = null) {
    const dirty = new Set();
    for (const c of cellsList) {
      dirty.add(`${c.gx},${c.gz}`);
      for (const d of DIR_MASK) {
        const nx = c.gx + d.dx;
        const nz = c.gz + d.dz;
        if (inBounds(nx, nz)) dirty.add(`${nx},${nz}`);
      }
    }
    for (const key of dirty) {
      const [gxStr, gzStr] = key.split(',');
      const gx = Number(gxStr);
      const gz = Number(gzStr);
      if (grid[gx][gz].road) {
        rebuildSingleRoadMesh(gx, gz, Boolean(newlyPlacedSet && newlyPlacedSet.has(key)));
      }
    }
  }

  // ---------------- 覆盖率与主账统计同步 ----------------

  function recomputeCoverage() {
    const canalCells = [];
    const wellCells = [];
    const watchCells = [];

    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        if (grid[gx][gz].canal) {
          canalCells.push({ gx, gz });
        }
      }
    }

    for (const ent of entities) {
      if (ent.type === 'well') {
        for (const c of ent.cells) wellCells.push(c);
      } else if (ent.type === 'watchtower' || ent.type === 'yamen') {
        for (const c of ent.cells) watchCells.push(c);
      }
    }

    let irrigatedGridCount = 0;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        let isWet = false;
        for (let i = 0; i < canalCells.length; i++) {
          const cc = canalCells[i];
          const dx = gx - cc.gx;
          const dz = gz - cc.gz;
          if (dx * dx + dz * dz <= 9.05) { // <= 3 格
            isWet = true;
            break;
          }
        }
        if (!isWet) {
          for (let i = 0; i < wellCells.length; i++) {
            const wc = wellCells[i];
            const dx = gx - wc.gx;
            const dz = gz - wc.gz;
            if (dx * dx + dz * dz <= 25.05) { // <= 5 格
              isWet = true;
              break;
            }
          }
        }

        let isWatched = false;
        for (let i = 0; i < watchCells.length; i++) {
          const tc = watchCells[i];
          const dx = gx - tc.gx;
          const dz = gz - tc.gz;
          if (dx * dx + dz * dz <= 36.05) { // <= 6 格
            isWatched = true;
            break;
          }
        }

        grid[gx][gz].irrigated = isWet;
        grid[gx][gz].watchCovered = isWatched;
        if (isWet) irrigatedGridCount++;
      }
    }

    let totalFarms = 0;
    let irrigatedFarms = 0;
    let totalVulnerable = 0;
    let coveredBuildings = 0;

    for (const ent of entities) {
      ent.irrigated = ent.cells.some((c) => grid[c.gx][c.gz].irrigated);
      ent.watchCovered = ent.cells.some((c) => grid[c.gx][c.gz].watchCovered);

      if (ent.type === 'farm') {
        totalFarms++;
        if (ent.irrigated) irrigatedFarms++;
        if (ent.mesh?.userData && typeof ent.mesh.userData.setIrrigated === 'function') {
          ent.mesh.userData.setIrrigated(ent.irrigated);
        }
      }

      if (
        ent.type === 'market' ||
        ent.type === 'inn' ||
        ent.type === 'house' ||
        ent.type === 'granary'
      ) {
        totalVulnerable++;
        if (ent.watchCovered) coveredBuildings++;
      }
    }

    coverageStats.irrigatedRatio = irrigatedGridCount / (GRID_SIZE * GRID_SIZE);
    coverageStats.totalFarms = totalFarms;
    coverageStats.irrigatedFarms = irrigatedFarms;
    coverageStats.farmIrrigatedRatio = totalFarms > 0 ? irrigatedFarms / totalFarms : 1;
    coverageStats.totalVulnerableBuildings = totalVulnerable;
    coverageStats.coveredBuildings = coveredBuildings;
    coverageStats.watchCoveredRatio = totalVulnerable > 0 ? coveredBuildings / totalVulnerable : 1;

    return { ...coverageStats };
  }

  function syncGameState(gameState = activeGameState) {
    if (!gameState) return;
    activeGameState = gameState;

    let housingBonus = 0;
    let grainBonus = 0;
    let waterSupply = 18; // 天然绿洲水脉基础供水 18
    let waterDemand = 0;
    let workersUsed = 0;
    let wallCount = 0;

    // 玩家开凿的引水暗渠供水加成
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const cell = grid[gx][gz];
        if (cell.canal && !cell.naturalCanal) {
          waterSupply += BUILDING_CATALOG.canal.waterDelta;
        }
      }
    }

    for (const ent of entities) {
      if (ent.type === 'road') continue;
      if (ent.type === 'wall') {
        wallCount++;
        continue;
      }
      const def = BUILDING_CATALOG[ent.type];
      if (!def) continue;

      if (def.housingCap) housingBonus += def.housingCap;
      if (def.grainCapBonus) grainBonus += def.grainCapBonus;
      if (def.workersNeeded) workersUsed += def.workersNeeded;
      if (typeof def.waterDelta === 'number') {
        if (def.waterDelta > 0) waterSupply += def.waterDelta;
        else if (def.waterDelta < 0) waterDemand += Math.abs(def.waterDelta);
      }
    }

    gameState.housingCap = 20 + housingBonus;
    gameState.grainCap = 500 + grainBonus;
    if (typeof gameState.grain === 'number' && gameState.grain > gameState.grainCap) {
      gameState.grain = gameState.grainCap;
    }
    gameState.waterSupply = waterSupply;
    gameState.waterDemand = waterDemand;
    gameState.workersUsed = workersUsed;
    if (typeof gameState.population === 'number') {
      gameState.workersTotal = Math.max(14, Math.floor(gameState.population * 0.72));
    }
    if (gameState.stats) {
      gameState.stats.wallsBuilt = Math.max(gameState.stats.wallsBuilt || 0, wallCount);
    }
  }

  // ---------------- 校验与落建核心逻辑 ----------------

  function canPlace(toolId, gx, gz, rotation = 0, gameState = activeGameState) {
    const def = BUILDING_CATALOG[toolId];
    if (!def) {
      return { ok: false, reason: '未知营造项目', cost: 0, cells: [] };
    }

    if (toolId === 'demolish') {
      const cells = [{ gx, gz }];
      if (!inBounds(gx, gz)) {
        return { ok: false, reason: '超出河西沙盘疆界', cost: 0, refund: 0, cells };
      }
      const cell = grid[gx][gz];
      if (cell.entityId) {
        const ent = entityById.get(cell.entityId);
        const entDef = BUILDING_CATALOG[ent?.type];
        const refund = Math.floor((entDef?.costSilver || 0) * 0.4);
        return { ok: true, reason: '', cost: 0, refund, cells: ent ? [...ent.cells] : cells };
      }
      if (cell.road) {
        const refund = Math.floor(BUILDING_CATALOG.road.costSilver * 0.4);
        return { ok: true, reason: '', cost: 0, refund, cells };
      }
      if (cell.canal && !cell.naturalCanal) {
        const refund = Math.floor(BUILDING_CATALOG.canal.costSilver * 0.4);
        return { ok: true, reason: '', cost: 0, refund, cells };
      }
      if (cell.naturalCanal) {
        return { ok: false, reason: '天然绿洲河道不可填塞，可在其上铺路架设木桥', cost: 0, refund: 0, cells };
      }
      return { ok: false, reason: '此处并无墙垣、道路或屋舍可拆', cost: 0, refund: 0, cells };
    }

    const cells = getFootprint(toolId, gx, gz, rotation);
    const cost = getToolCost(toolId, gameState);

    for (const c of cells) {
      if (!inBounds(c.gx, c.gz)) {
        return { ok: false, reason: '超出河西关境沙盘边界', cost, cells };
      }
    }

    for (const c of cells) {
      const cell = grid[c.gx][c.gz];
      if (toolId === 'road') {
        if (cell.road) {
          return { ok: false, reason: '此处已铺设青石驿道', cost, cells };
        }
        if (cell.entityId) {
          const ent = entityById.get(cell.entityId);
          if (ent?.type === 'gate') {
            return { ok: false, reason: '关门城洞已自带石道', cost, cells };
          }
          return { ok: false, reason: '此处已有建筑或城垣', cost, cells };
        }
      } else if (toolId === 'canal') {
        if (cell.canal) {
          return { ok: false, reason: '此处已有水渠清流', cost, cells };
        }
        if (cell.entityId) {
          return { ok: false, reason: '不可在既有建筑或城垣下开渠', cost, cells };
        }
      } else if (toolId === 'wall') {
        if (cell.canal) {
          return { ok: false, reason: '水渠河道之上不可筑墙', cost, cells };
        }
        if (cell.entityId) {
          return { ok: false, reason: '此处已有城垣或屋舍', cost, cells };
        }
        if (cell.road) {
          return { ok: false, reason: '石板驿道上不可筑墙，可立飞檐关门楼或先拆驿道', cost, cells };
        }
      } else if (toolId === 'gate') {
        // 飞檐关门楼允许直接跨既有石板路或夯土城墙落建（自动升级墙段为雄关城门），兼顾先铺路立关与先拉墙开城门两种习惯
        if (cell.canal) {
          return { ok: false, reason: '水渠河道之上不可立关门楼', cost, cells };
        }
        if (cell.entityId) {
          const existingEnt = entityById.get(cell.entityId);
          if (!existingEnt || existingEnt.type !== 'wall') {
            return { ok: false, reason: '用地与既有建筑重叠', cost, cells };
          }
        }
      } else {
        // 常规建筑（商肆、客栈、县衙、粮仓、民坊、水坊、谯楼、屯田）
        if (cell.canal) {
          return { ok: false, reason: '不可直接在水渠河道上营建屋舍', cost, cells };
        }
        if (cell.entityId) {
          return { ok: false, reason: '用地与既有城垣或建筑重叠', cost, cells };
        }
        if (cell.road) {
          return { ok: false, reason: '不可侵占石板驿道，请择街旁空地营建', cost, cells };
        }
        if (toolId === 'farm' && cell.terrain === TERRAIN_TYPES.ROCK) {
          return { ok: false, reason: '砾石戈壁贫瘠，不可垦殖屯田', cost, cells };
        }
      }
    }

    if (gameState && typeof gameState.silver === 'number' && gameState.silver < cost) {
      return { ok: false, reason: `库银不足（需 ${cost} 两）`, cost, cells };
    }

    return { ok: true, reason: '', cost, cells };
  }

  // 内部底层放置/拆除单元（支持批量延迟刷新邻接与地形）
  function removeRoadAtCell(gx, gz) {
    const cell = grid[gx][gz];
    if (!cell.road) return null;
    const roadEnt = cell.roadEntityId ? unregisterEntity(cell.roadEntityId) : null;
    if (roadEnt?.mesh) {
      structuresGroup.remove(roadEnt.mesh);
    }
    cell.road = false;
    cell.isBridge = false;
    cell.roadMask = 0;
    cell.roadEntityId = null;
    return roadEnt;
  }

  function placeInternal(toolId, gx, gz, rotation, options = {}) {
    const {
      animate = true,
      deferRefresh = false,
      plantGreenery = true
    } = options;

    const { rot, effW, effD } = getEffectiveSize(toolId, rotation);
    const cells = getFootprint(toolId, gx, gz, rot);
    const def = BUILDING_CATALOG[toolId];

    // 清理被占格上的原生野景道具（胡杨、砾石、奉旨界碑）
    for (const c of cells) {
      clearSceneryPropAt(c.gx, c.gz);
    }

    if (toolId === 'canal') {
      const cell = grid[gx][gz];
      cell.canal = true;
      cell.naturalCanal = false;
      cell.terrain = TERRAIN_TYPES.CANAL;
      if (cell.road) {
        cell.isBridge = true;
      }
      const wp = gridToWorld(gx, gz);
      if (animate) spawnDustBurst(wp.x, wp.z, 1, 8);
      if (!deferRefresh) {
        rebuildTerrainMesh();
        if (cell.road) refreshRoadNeighborhood([{ gx, gz }]);
      }
      return { cells, entity: null, terrainDirty: true, roadDirty: cell.road };
    }

    if (toolId === 'road') {
      const cell = grid[gx][gz];
      const wp = gridToWorld(gx, gz);
      const id = `road_${nextEntitySeq++}`;
      const isBridge = Boolean(cell.canal);
      const entity = {
        id,
        isEntity: true,
        isBuilding: false,
        demolishable: true,
        type: 'road',
        name: isBridge ? '跨渠古木桥' : def.name,
        desc: def.desc,
        category: def.category,
        gx,
        gz,
        anchorGx: gx,
        anchorGz: gz,
        centerGx: gx,
        centerGz: gz,
        x: wp.x,
        z: wp.z,
        width: 1,
        depth: 1,
        rotation: 0,
        cells: [{ gx, gz }],
        isBridge,
        mask: 0,
        mesh: null,
        onFire: false,
        fireMesh: null,
        irrigated: cell.irrigated,
        watchCovered: cell.watchCovered
      };
      cell.road = true;
      cell.isBridge = isBridge;
      cell.roadEntityId = id;
      registerEntity(entity);

      if (animate) spawnDustBurst(wp.x, wp.z, 1, 7);
      if (!deferRefresh) {
        refreshRoadNeighborhood([{ gx, gz }], animate ? new Set([`${gx},${gz}`]) : null);
      }
      return { cells, entity, roadDirty: true };
    }

    if (toolId === 'wall') {
      const cell = grid[gx][gz];
      const wp = gridToWorld(gx, gz);
      const id = `wall_${nextEntitySeq++}`;
      const entity = {
        id,
        isEntity: true,
        isBuilding: false,
        demolishable: true,
        type: 'wall',
        name: def.name,
        desc: def.desc,
        category: def.category,
        gx,
        gz,
        anchorGx: gx,
        anchorGz: gz,
        centerGx: gx,
        centerGz: gz,
        x: wp.x,
        z: wp.z,
        width: 1,
        depth: 1,
        rotation: 0,
        cells: [{ gx, gz }],
        mask: 0,
        hasFlag: false,
        hasTorch: false,
        mesh: null,
        onFire: false,
        fireMesh: null,
        irrigated: cell.irrigated,
        watchCovered: cell.watchCovered
      };
      cell.wall = true;
      cell.entityId = id;
      registerEntity(entity);

      if (animate) spawnDustBurst(wp.x, wp.z, 1, 9);
      if (!deferRefresh) {
        refreshWallNeighborhood([{ gx, gz }], animate ? new Set([`${gx},${gz}`]) : null);
      }
      return { cells, entity, wallDirty: true };
    }

    // 飞檐关门楼与其他多格/单格功能建筑
    let absorbedRoad = false;
    if (toolId === 'gate') {
      for (const c of cells) {
        if (grid[c.gx][c.gz].road) {
          removeRoadAtCell(c.gx, c.gz);
          absorbedRoad = true;
        }
        if (grid[c.gx][c.gz].entityId) {
          const oldWall = entityById.get(grid[c.gx][c.gz].entityId);
          if (oldWall && oldWall.type === 'wall') {
            unregisterEntity(oldWall.id);
            if (oldWall.mesh) structuresGroup.remove(oldWall.mesh);
            grid[c.gx][c.gz].entityId = null;
            grid[c.gx][c.gz].wall = false;
            grid[c.gx][c.gz].wallMask = 0;
          }
        }
      }
    }

    const center = footprintCenterWorld(gx, gz, effW, effD);
    const id = `${toolId}_${nextEntitySeq++}`;

    // 对 3x1 关门楼，中心格恰好为整数拱门通道格，将 entity.gx/gz 指向拱门正中心以便商队直穿城洞
    const primaryGx = toolId === 'gate' ? Math.round(center.centerGx) : gx;
    const primaryGz = toolId === 'gate' ? Math.round(center.centerGz) : gz;

    let mesh = null;
    if (modelFactory && typeof modelFactory.createBuildingMesh === 'function') {
      mesh = modelFactory.createBuildingMesh(toolId, rot, { gx, gz, id });
      if (mesh) {
        alignBuildingRotation(mesh, rot, effW, effD);
        mesh.position.set(center.x, 0, center.z);
        mesh.userData = { ...mesh.userData, entityId: id, type: toolId, gx: primaryGx, gz: primaryGz };
        structuresGroup.add(mesh);
        if (animate) enqueueBounce(mesh);
      }
    }

    const entity = {
      id,
      isEntity: true,
      isBuilding: true,
      demolishable: true,
      type: toolId,
      name: def.name,
      desc: def.desc,
      category: def.category,
      gx: primaryGx,
      gz: primaryGz,
      anchorGx: gx,
      anchorGz: gz,
      centerGx: center.centerGx,
      centerGz: center.centerGz,
      x: center.x,
      z: center.z,
      width: effW,
      depth: effD,
      rotation: rot,
      cells,
      mesh,
      onFire: false,
      fireMesh: null,
      irrigated: false,
      watchCovered: false
    };

    for (const c of cells) {
      grid[c.gx][c.gz].entityId = id;
    }
    registerEntity(entity);

    if (animate) {
      spawnDustBurst(center.x, center.z, Math.max(effW, effD), 12);
    }
    if (plantGreenery && (effW >= 2 || effD >= 2) && toolId !== 'farm') {
      tryPlantAccentPoplar(cells);
    }

    if (!deferRefresh && (toolId === 'gate' || absorbedRoad)) {
      refreshWallNeighborhood(cells);
      refreshRoadNeighborhood(cells);
    }

    return {
      cells,
      entity,
      wallDirty: toolId === 'gate',
      roadDirty: toolId === 'gate' || absorbedRoad
    };
  }

  function demolishInternal(gx, gz, options = {}) {
    const { animate = true, deferRefresh = false } = options;
    const cell = grid[gx][gz];

    // 1. 优先拆除建筑或夯土城墙
    if (cell.entityId) {
      const ent = unregisterEntity(cell.entityId);
      if (!ent) {
        cell.entityId = null;
        cell.wall = false;
        return { removed: false, refund: 0, cells: [] };
      }
      if (ent.fireMesh) {
        fxGroup.remove(ent.fireMesh);
        ent.fireMesh = null;
      }
      if (ent.mesh) {
        structuresGroup.remove(ent.mesh);
      }
      for (const c of ent.cells) {
        if (inBounds(c.gx, c.gz)) {
          grid[c.gx][c.gz].entityId = null;
          if (ent.type === 'wall') {
            grid[c.gx][c.gz].wall = false;
            grid[c.gx][c.gz].wallMask = 0;
          }
        }
      }
      const def = BUILDING_CATALOG[ent.type];
      const refund = Math.floor((def?.costSilver || 0) * 0.4);
      if (animate) {
        spawnDustBurst(ent.x, ent.z, Math.max(ent.width || 1, ent.depth || 1), 10);
      }
      const wallDirty = ent.type === 'wall' || ent.type === 'gate';
      const roadDirty = ent.type === 'gate';
      if (!deferRefresh) {
        if (wallDirty) refreshWallNeighborhood(ent.cells);
        if (roadDirty) refreshRoadNeighborhood(ent.cells);
      }
      return {
        removed: true,
        refund,
        cells: ent.cells,
        wallDirty,
        roadDirty,
        terrainDirty: false
      };
    }

    // 2. 拆除石板驿道或水渠上的古木桥（保留下方水渠）
    if (cell.road) {
      removeRoadAtCell(gx, gz);
      const refund = Math.floor(BUILDING_CATALOG.road.costSilver * 0.4);
      const wp = gridToWorld(gx, gz);
      if (animate) spawnDustBurst(wp.x, wp.z, 1, 7);
      const cells = [{ gx, gz }];
      if (!deferRefresh) {
        refreshRoadNeighborhood(cells);
      }
      return {
        removed: true,
        refund,
        cells,
        wallDirty: false,
        roadDirty: true,
        terrainDirty: false
      };
    }

    // 3. 拆除玩家人工开凿的引水暗渠
    if (cell.canal && !cell.naturalCanal) {
      cell.canal = false;
      cell.terrain = cell.baseTerrain || TERRAIN_TYPES.SAND;
      const refund = Math.floor(BUILDING_CATALOG.canal.costSilver * 0.4);
      const wp = gridToWorld(gx, gz);
      if (animate) spawnDustBurst(wp.x, wp.z, 1, 8);
      const cells = [{ gx, gz }];
      if (!deferRefresh) {
        rebuildTerrainMesh();
      }
      return {
        removed: true,
        refund,
        cells,
        wallDirty: false,
        roadDirty: false,
        terrainDirty: true
      };
    }

    return { removed: false, refund: 0, cells: [] };
  }

  function applyToolAt(toolId, gx, gz, rotation = 0, gameState = activeGameState) {
    if (gameState) activeGameState = gameState;
    const check = canPlace(toolId, gx, gz, rotation, gameState);
    if (!check.ok) {
      return {
        ok: false,
        reason: check.reason,
        cost: 0,
        refund: 0,
        appliedCount: 0,
        entity: null,
        cells: check.cells
      };
    }

    if (toolId === 'demolish') {
      const res = demolishInternal(gx, gz, { animate: true, deferRefresh: false });
      if (res.removed && gameState && typeof gameState.silver === 'number') {
        gameState.silver += res.refund;
      }
      recomputeCoverage();
      syncGameState(gameState);
      return {
        ok: res.removed,
        reason: res.removed ? '' : '此处无可拆之物',
        cost: 0,
        refund: res.refund,
        appliedCount: res.removed ? 1 : 0,
        entity: null,
        cells: res.cells
      };
    }

    const cost = check.cost;
    if (gameState && typeof gameState.silver === 'number') {
      gameState.silver -= cost;
    }

    const placed = placeInternal(toolId, gx, gz, rotation, {
      animate: true,
      deferRefresh: false,
      plantGreenery: true
    });

    if (toolId === 'wall' && gameState?.stats) {
      gameState.stats.wallsBuilt = (gameState.stats.wallsBuilt || 0) + 1;
    }

    recomputeCoverage();
    syncGameState(gameState);

    return {
      ok: true,
      reason: '',
      cost,
      refund: 0,
      appliedCount: 1,
      entity: placed.entity,
      cells: placed.cells
    };
  }

  function applyLineTool(toolId, cellsList, gameState = activeGameState) {
    if (gameState) activeGameState = gameState;
    const def = BUILDING_CATALOG[toolId];
    if (!def) {
      return { ok: false, reason: '未知营造工具', totalCost: 0, totalRefund: 0, appliedCount: 0, cells: [] };
    }

    const normalized = normalizeCellsInput(cellsList);
    if (normalized.length === 0) {
      return { ok: false, reason: '未选定营造位置', totalCost: 0, totalRefund: 0, appliedCount: 0, cells: [] };
    }

    // 单体建筑误调 applyLineTool 时自动委派至首格 applyToolAt
    if (def.dragMode === 'single') {
      const first = normalized[0];
      const rot = gameState?.toolRotation || 0;
      const singleRes = applyToolAt(toolId, first.gx, first.gz, rot, gameState);
      return {
        ok: singleRes.ok,
        reason: singleRes.reason,
        totalCost: singleRes.cost,
        totalRefund: singleRes.refund,
        appliedCount: singleRes.appliedCount,
        entities: singleRes.entity ? [singleRes.entity] : [],
        cells: singleRes.cells
      };
    }

    let totalCost = 0;
    let totalRefund = 0;
    let appliedCount = 0;
    let lastFailReason = '';
    const appliedCells = [];
    const newCellKeys = new Set();
    const createdEntities = [];
    let wallDirty = false;
    let roadDirty = false;
    let terrainDirty = false;

    for (const c of normalized) {
      const check = canPlace(toolId, c.gx, c.gz, 0, gameState);
      if (!check.ok) {
        lastFailReason = check.reason;
        // 若因库银耗尽则提前中止后续铺设，其余单格冲突直接跳过继续铺设后续合法格
        if (gameState && typeof gameState.silver === 'number' && gameState.silver < check.cost && toolId !== 'demolish') {
          break;
        }
        continue;
      }

      if (toolId === 'demolish') {
        const res = demolishInternal(c.gx, c.gz, { animate: true, deferRefresh: true });
        if (res.removed) {
          appliedCount++;
          totalRefund += res.refund;
          if (gameState && typeof gameState.silver === 'number') {
            gameState.silver += res.refund;
          }
          for (const rc of res.cells) appliedCells.push(rc);
          if (res.wallDirty) wallDirty = true;
          if (res.roadDirty) roadDirty = true;
          if (res.terrainDirty) terrainDirty = true;
        }
      } else {
        if (gameState && typeof gameState.silver === 'number') {
          gameState.silver -= check.cost;
        }
        totalCost += check.cost;
        const placed = placeInternal(toolId, c.gx, c.gz, 0, {
          animate: true,
          deferRefresh: true,
          plantGreenery: false
        });
        appliedCount++;
        appliedCells.push({ gx: c.gx, gz: c.gz });
        newCellKeys.add(`${c.gx},${c.gz}`);
        if (placed.entity) createdEntities.push(placed.entity);
        if (placed.wallDirty || toolId === 'wall') wallDirty = true;
        if (placed.roadDirty || toolId === 'road') roadDirty = true;
        if (placed.terrainDirty || toolId === 'canal') terrainDirty = true;
        if (toolId === 'wall' && gameState?.stats) {
          gameState.stats.wallsBuilt = (gameState.stats.wallsBuilt || 0) + 1;
        }
      }
    }

    if (appliedCount > 0) {
      if (terrainDirty) rebuildTerrainMesh();
      if (wallDirty) refreshWallNeighborhood(appliedCells, newCellKeys);
      if (roadDirty) refreshRoadNeighborhood(appliedCells, newCellKeys);
      recomputeCoverage();
      syncGameState(gameState);
    }

    return {
      ok: appliedCount > 0,
      reason: appliedCount > 0 ? '' : (lastFailReason || '所选地段无法施工'),
      totalCost,
      totalRefund,
      appliedCount,
      entities: createdEntities,
      cells: appliedCells
    };
  }

  // 供拖拉画墙/铺路使用的四连通正交折线采样工具
  function traceLineCells(startGx, startGz, endGx, endGz) {
    const cells = [];
    let cx = Math.round(startGx);
    let cz = Math.round(startGz);
    const tx = Math.round(endGx);
    const tz = Math.round(endGz);
    const dxTotal = Math.abs(tx - cx);
    const dzTotal = Math.abs(tz - cz);

    cells.push({ gx: cx, gz: cz });
    // 主轴优先延伸，形成规整城垣/街巷折角
    if (dxTotal >= dzTotal) {
      const stepX = tx >= cx ? 1 : -1;
      while (cx !== tx) {
        cx += stepX;
        cells.push({ gx: cx, gz: cz });
      }
      const stepZ = tz >= cz ? 1 : -1;
      while (cz !== tz) {
        cz += stepZ;
        cells.push({ gx: cx, gz: cz });
      }
    } else {
      const stepZ = tz >= cz ? 1 : -1;
      while (cz !== tz) {
        cz += stepZ;
        cells.push({ gx: cx, gz: cz });
      }
      const stepX = tx >= cx ? 1 : -1;
      while (cx !== tx) {
        cx += stepX;
        cells.push({ gx: cx, gz: cz });
      }
    }
    return cells;
  }

  // ---------------- 实时半透明预览 Ghost ----------------

  function getOrCreateBuildingGhostProto(toolId, rot, effW, effD) {
    const key = `${toolId}_${rot}`;
    if (ghostProtoCache.has(key)) {
      return ghostProtoCache.get(key);
    }

    let proto = null;
    if (modelFactory && typeof modelFactory.createBuildingMesh === 'function') {
      const raw = modelFactory.createBuildingMesh(toolId, rot, { isPreview: true });
      if (raw) {
        alignBuildingRotation(raw, rot, effW, effD);
        raw.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = false;
            node.receiveShadow = false;
            node.material = ghostValidMat;
          }
        });
        proto = raw;
      }
    }

    if (!proto) {
      const fallbackGeo = new THREE.BoxGeometry(effW * TILE_SIZE * 0.88, 2.2, effD * TILE_SIZE * 0.88);
      fallbackGeo.translate(0, 1.1, 0);
      proto = new THREE.Mesh(fallbackGeo, ghostValidMat);
    }

    ghostProtoCache.set(key, proto);
    return proto;
  }

  function setGhostTint(rootObj, mat) {
    rootObj.traverse((node) => {
      if (node.isMesh) {
        node.material = mat;
      }
    });
  }

  function clearPreviewGhost() {
    clearGroupChildren(previewGroup);
  }

  function updatePreviewGhost(toolId, cellsList, rotation = 0, canBuild = true) {
    clearPreviewGhost();
    if (!toolId || !BUILDING_CATALOG[toolId]) return;

    const def = BUILDING_CATALOG[toolId];
    const rawCells = normalizeCellsInput(cellsList);
    if (rawCells.length === 0) return;

    const globalOk =
      typeof canBuild === 'object' && canBuild !== null
        ? Boolean(canBuild.ok)
        : typeof canBuild === 'boolean'
          ? canBuild
          : true;

    // 单体建筑旋转预览：严格采用与落建完全一致的左上起始格 + footprintCenterWorld 算法
    if (def.dragMode === 'single') {
      const { rot, effW, effD } = getEffectiveSize(toolId, rotation);
      let anchorGx = rawCells[0].gx;
      let anchorGz = rawCells[0].gz;
      if (rawCells.length > 1) {
        anchorGx = Math.min(...rawCells.map((c) => c.gx));
        anchorGz = Math.min(...rawCells.map((c) => c.gz));
      }
      const footprint = getFootprint(toolId, anchorGx, anchorGz, rot);
      const isOk =
        canBuild === undefined
          ? canPlace(toolId, anchorGx, anchorGz, rot, activeGameState).ok
          : globalOk;

      const center = footprintCenterWorld(anchorGx, anchorGz, effW, effD);
      const proto = getOrCreateBuildingGhostProto(toolId, rot, effW, effD);
      setGhostTint(proto, isOk ? ghostValidMat : ghostInvalidMat);
      proto.position.set(center.x, 0.03, center.z);
      previewGroup.add(proto);

      const padMat = isOk ? padValidMat : padInvalidMat;
      for (const c of footprint) {
        const wp = gridToWorld(c.gx, c.gz);
        const pad = new THREE.Mesh(unitPadGeo, padMat);
        pad.position.set(wp.x, 0.05, wp.z);
        previewGroup.add(pad);
      }
      return;
    }

    // 连续拖拉线型工具（城墙、石板路/木桥、暗渠、拆除）逐格精确着色预览
    for (const c of rawCells) {
      if (!inBounds(c.gx, c.gz)) continue;
      const cellCheck = canPlace(toolId, c.gx, c.gz, 0, activeGameState);
      const cellOk = canBuild === false ? false : cellCheck.ok;
      const wp = gridToWorld(c.gx, c.gz);

      const padMat =
        toolId === 'demolish'
          ? (cellOk ? padDemolishMat : padInvalidMat)
          : (cellOk ? padValidMat : padInvalidMat);
      const bodyMat =
        toolId === 'demolish'
          ? (cellOk ? ghostDemolishMat : ghostInvalidMat)
          : (cellOk ? ghostValidMat : ghostInvalidMat);

      const pad = new THREE.Mesh(unitPadGeo, padMat);
      pad.position.set(wp.x, 0.05, wp.z);
      previewGroup.add(pad);

      if (toolId === 'wall') {
        const box = new THREE.Mesh(unitWallGhostGeo, bodyMat);
        box.position.set(wp.x, 1.15, wp.z);
        previewGroup.add(box);
      } else if (toolId === 'road') {
        const slab = new THREE.Mesh(unitRoadGhostGeo, bodyMat);
        slab.position.set(wp.x, grid[c.gx][c.gz].canal ? 0.24 : 0.1, wp.z);
        previewGroup.add(slab);
      } else if (toolId === 'canal') {
        const channel = new THREE.Mesh(unitCanalGhostGeo, bodyMat);
        channel.position.set(wp.x, 0.08, wp.z);
        previewGroup.add(channel);
      } else if (toolId === 'demolish' && cellOk) {
        const marker = new THREE.Mesh(unitRoadGhostGeo, bodyMat);
        marker.position.set(wp.x, 0.22, wp.z);
        previewGroup.add(marker);
      }
    }
  }

  // ---------------- 实体拾取、火情控制、关外流民营帐 ----------------

  function describeEntityStatus(ent) {
    if (ent.onFire) return '烈火延烧 · 急需调水龙扑救';
    if (ent.type === 'farm') {
      return ent.irrigated ? '清泉润泽 · 麦粟丰茂' : '水脉断绝 · 旱象减产';
    }
    if (ent.type === 'road') {
      return ent.isBridge ? '横跨清渠 · 商旅通途' : '青石驿道 · 车马顺畅';
    }
    if (ent.type === 'wall' || ent.type === 'gate' || ent.type === 'watchtower') {
      return '夯土坚固 · 关防严整';
    }
    const parts = [];
    parts.push(ent.irrigated ? '水脉充沛' : '供水偏远');
    parts.push(ent.watchCovered ? '谯楼护佑' : '夜巡盲区');
    return parts.join(' · ');
  }

  function getCellInfo(gx, gz) {
    if (!inBounds(gx, gz)) return null;
    const cell = grid[gx][gz];
    const wp = gridToWorld(gx, gz);
    return {
      isEntity: false,
      demolishable: Boolean(cell.canal && !cell.naturalCanal),
      gx,
      gz,
      x: wp.x,
      z: wp.z,
      terrain: cell.terrain,
      name: cell.prop?.kind === 'stele' ? '奉旨筑城界碑' : (TERRAIN_LABELS[cell.terrain] || '河西沙地'),
      irrigated: cell.irrigated,
      watchCovered: cell.watchCovered,
      canal: cell.canal,
      naturalCanal: cell.naturalCanal
    };
  }

  function pickEntityAt(gx, gz, options = {}) {
    if (!inBounds(gx, gz)) return null;
    const cell = grid[gx][gz];

    if (cell.entityId) {
      const ent = entityById.get(cell.entityId);
      if (ent) {
        const def = BUILDING_CATALOG[ent.type];
        ent.refundSilver = Math.floor((def?.costSilver || 0) * 0.4);
        ent.statusText = describeEntityStatus(ent);
        ent.terrain = cell.terrain;
        return ent;
      }
    }

    if (cell.road && cell.roadEntityId) {
      const roadEnt = entityById.get(cell.roadEntityId);
      if (roadEnt) {
        roadEnt.refundSilver = Math.floor(BUILDING_CATALOG.road.costSilver * 0.4);
        roadEnt.statusText = describeEntityStatus(roadEnt);
        roadEnt.terrain = cell.terrain;
        return roadEnt;
      }
    }

    if (cell.canal && !cell.naturalCanal) {
      const wp = gridToWorld(gx, gz);
      return {
        id: `canal_${gx}_${gz}`,
        isEntity: true,
        isBuilding: false,
        demolishable: true,
        type: 'canal',
        name: BUILDING_CATALOG.canal.name,
        desc: BUILDING_CATALOG.canal.desc,
        gx,
        gz,
        x: wp.x,
        z: wp.z,
        onFire: false,
        irrigated: true,
        watchCovered: cell.watchCovered,
        refundSilver: Math.floor(BUILDING_CATALOG.canal.costSilver * 0.4),
        statusText: '引雪山活水 · 润泽三格坊田'
      };
    }

    if (options?.includeTerrain) {
      return getCellInfo(gx, gz);
    }
    return null;
  }

  function getEntityById(entityId) {
    if (!entityId) return null;
    if (typeof entityId === 'object' && entityId.id) {
      return entityById.get(entityId.id) || null;
    }
    return entityById.get(entityId) || null;
  }

  function setEntityFire(entityId, onFire) {
    const ent = getEntityById(entityId);
    if (!ent) return false;
    const next = Boolean(onFire);
    if (ent.onFire === next) return true;

    ent.onFire = next;
    if (next) {
      if (!ent.fireMesh && modelFactory && typeof modelFactory.createSceneryProp === 'function') {
        const seed = coordHash(ent.gx, ent.gz);
        const fireFx = modelFactory.createSceneryProp('fire_fx', seed);
        if (fireFx) {
          fireFx.position.set(ent.x, 1.55, ent.z);
          fxGroup.add(fireFx);
          ent.fireMesh = fireFx;
        }
      }
    } else {
      if (ent.fireMesh) {
        fxGroup.remove(ent.fireMesh);
        ent.fireMesh = null;
      }
      spawnDustBurst(ent.x, ent.z, 1.2, 8);
    }
    ent.statusText = describeEntityStatus(ent);
    return true;
  }

  function syncRefugeeCamp(count = 0) {
    const safeCount = Math.max(0, Math.floor(Number(count) || 0));
    const targetTents = safeCount <= 0 ? 0 : Math.min(8, Math.max(1, Math.ceil(safeCount / 6)));

    // 清理被新筑城垣/道路占用的旧营帐点
    for (let i = activeRefugeeTents.length - 1; i >= 0; i--) {
      const t = activeRefugeeTents[i];
      const cell = grid[t.gx][t.gz];
      if (cell.entityId || cell.road || cell.canal) {
        refugeeGroup.remove(t.mesh);
        activeRefugeeTents.splice(i, 1);
      }
    }

    while (activeRefugeeTents.length > targetTents) {
      const removed = activeRefugeeTents.pop();
      if (removed?.mesh) refugeeGroup.remove(removed.mesh);
    }

    if (activeRefugeeTents.length < targetTents) {
      const used = new Set(activeRefugeeTents.map((t) => `${t.gx},${t.gz}`));
      for (const [rx, rz] of REFUGEE_CAMP_SPOTS) {
        if (activeRefugeeTents.length >= targetTents) break;
        if (!inBounds(rx, rz) || used.has(`${rx},${rz}`)) continue;
        const cell = grid[rx][rz];
        if (cell.entityId || cell.road || cell.canal) continue;
        clearSceneryPropAt(rx, rz);

        if (modelFactory && typeof modelFactory.createSceneryProp === 'function') {
          const seed = coordHash(rx, rz);
          const tentMesh = modelFactory.createSceneryProp('refugee_tent', seed);
          if (tentMesh) {
            const wp = gridToWorld(rx, rz);
            tentMesh.position.set(wp.x, 0, wp.z);
            tentMesh.rotation.y = ((seed % 360) * Math.PI) / 180;
            refugeeGroup.add(tentMesh);
            activeRefugeeTents.push({ gx: rx, gz: rz, mesh: tentMesh });
            used.add(`${rx},${rz}`);
            enqueueBounce(tentMesh);
          }
        } else {
          break;
        }
      }
    }
  }

  function getGates() {
    return entities.filter((e) => e.type === 'gate');
  }

  function getBuildingsByType(type) {
    return entities.filter((e) => e.type === type);
  }

  // ---------------- 高效 A* 寻路（优先石板路/木桥/关门中心拱洞） ----------------

  function getCellWalkCost(gx, gz) {
    if (!inBounds(gx, gz)) return Infinity;
    const cell = grid[gx][gz];

    // 城墙与其他建筑占地：仅 gate 视为可通行关门通道（中心拱洞格最低代价 0.95，两侧城墩边缘格高代价兜底）
    if (cell.entityId) {
      const ent = entityById.get(cell.entityId);
      if (!ent || ent.type !== 'gate') return Infinity;
      const isCenter = gx === Math.round(ent.centerGx) && gz === Math.round(ent.centerGz);
      return isCenter ? 0.95 : 6.5;
    }

    // 石板古道与跨渠木桥最优先通行
    if (cell.road) return 1.0;

    // 无桥水渠不可穿过（唯独荒漠开局丝路古道天然浅滩 (21,15) 可涉水慢行兜底，建桥后代价立降至 1.0）
    if (cell.canal) {
      return cell.isFord ? 8.5 : Infinity;
    }

    if (cell.terrain === TERRAIN_TYPES.TRACK) return 2.2;
    if (cell.terrain === TERRAIN_TYPES.OASIS_SOIL) return 3.8;
    return 4.5;
  }

  function resolveWalkableEndpoint(gx, gz, refGx, refGz) {
    const cx = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(gx)));
    const cz = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(gz)));
    const cell = grid[cx][cz];

    // 若终点指向关门楼任一格，自动对齐至正中央拱门通道格
    if (cell.entityId) {
      const ent = entityById.get(cell.entityId);
      if (ent && ent.type === 'gate') {
        return { gx: Math.round(ent.centerGx), gz: Math.round(ent.centerGz) };
      }
      // 若位于某非门建筑内部，搜寻紧邻该建筑占地四周的最佳可行走门口格（优先紧邻的石板路）
      if (ent) {
        let best = null;
        let bestScore = Infinity;
        for (const fc of ent.cells) {
          for (const d of DIR_MASK) {
            const nx = fc.gx + d.dx;
            const nz = fc.gz + d.dz;
            const wCost = getCellWalkCost(nx, nz);
            if (!Number.isFinite(wCost)) continue;
            const distRef = Math.hypot(nx - refGx, nz - refGz);
            const score = wCost * 3.0 + distRef * 0.35;
            if (score < bestScore) {
              bestScore = score;
              best = { gx: nx, gz: nz };
            }
          }
        }
        if (best) return best;
      }
    }

    if (Number.isFinite(getCellWalkCost(cx, cz))) {
      return { gx: cx, gz: cz };
    }

    // 螺旋向外寻找最近可行走边缘格
    for (let r = 1; r <= 5; r++) {
      let best = null;
      let bestScore = Infinity;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          const wCost = getCellWalkCost(nx, nz);
          if (!Number.isFinite(wCost)) continue;
          const score = wCost * 2.0 + Math.hypot(nx - refGx, nz - refGz) * 0.3;
          if (score < bestScore) {
            bestScore = score;
            best = { gx: nx, gz: nz };
          }
        }
      }
      if (best) return best;
    }

    return null;
  }

  // 8 邻域方向（斜向移动须两侧正交格皆可通行，严防穿墙角或斜跨水渠）
  const ASTAR_STEPS = [
    { dx: 0, dz: -1, mult: 1.0, diag: false },
    { dx: 1, dz: 0, mult: 1.0, diag: false },
    { dx: 0, dz: 1, mult: 1.0, diag: false },
    { dx: -1, dz: 0, mult: 1.0, diag: false },
    { dx: 1, dz: -1, mult: 1.44, diag: true },
    { dx: 1, dz: 1, mult: 1.44, diag: true },
    { dx: -1, dz: 1, mult: 1.44, diag: true },
    { dx: -1, dz: -1, mult: 1.44, diag: true }
  ];

  const totalCells = GRID_SIZE * GRID_SIZE;
  const gScoreBuf = new Float64Array(totalCells);
  const fScoreBuf = new Float64Array(totalCells);
  const cameFromBuf = new Int16Array(totalCells);
  const closedBuf = new Uint8Array(totalCells);
  const inOpenBuf = new Uint8Array(totalCells);

  function findPath(startGx, startGz, goalGx, goalGz, options = {}) {
    const allowDiagonal = options.allowDiagonal !== false;
    const rawGoalX = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(goalGx)));
    const rawGoalZ = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(goalGz)));
    const rawStartX = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(startGx)));
    const rawStartZ = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(startGz)));

    const start = resolveWalkableEndpoint(rawStartX, rawStartZ, rawGoalX, rawGoalZ);
    const goal = resolveWalkableEndpoint(rawGoalX, rawGoalZ, start ? start.gx : rawStartX, start ? start.gz : rawStartZ);
    if (!start || !goal) return [];

    if (start.gx === goal.gx && start.gz === goal.gz) {
      const wp = gridToWorld(goal.gx, goal.gz);
      return [{ x: wp.x, z: wp.z, gx: goal.gx, gz: goal.gz }];
    }

    gScoreBuf.fill(Infinity);
    fScoreBuf.fill(Infinity);
    cameFromBuf.fill(-1);
    closedBuf.fill(0);
    inOpenBuf.fill(0);

    const startIdx = start.gx * GRID_SIZE + start.gz;
    const goalIdx = goal.gx * GRID_SIZE + goal.gz;

    // 二叉最小堆加速 A*
    const openHeap = [startIdx];
    const heapPush = (nodeIdx) => {
      openHeap.push(nodeIdx);
      let i = openHeap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (fScoreBuf[openHeap[p]] <= fScoreBuf[openHeap[i]]) break;
        const tmp = openHeap[p];
        openHeap[p] = openHeap[i];
        openHeap[i] = tmp;
        i = p;
      }
    };
    const heapPop = () => {
      const top = openHeap[0];
      const last = openHeap.pop();
      if (openHeap.length > 0) {
        openHeap[0] = last;
        let i = 0;
        const n = openHeap.length;
        while (true) {
          let smallest = i;
          const l = i * 2 + 1;
          const r = l + 1;
          if (l < n && fScoreBuf[openHeap[l]] < fScoreBuf[openHeap[smallest]]) smallest = l;
          if (r < n && fScoreBuf[openHeap[r]] < fScoreBuf[openHeap[smallest]]) smallest = r;
          if (smallest === i) break;
          const tmp = openHeap[i];
          openHeap[i] = openHeap[smallest];
          openHeap[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    };

    const heuristic = (ax, az) => Math.hypot(ax - goal.gx, az - goal.gz) * 0.95;

    gScoreBuf[startIdx] = 0;
    fScoreBuf[startIdx] = heuristic(start.gx, start.gz);
    inOpenBuf[startIdx] = 1;

    const stepLimit = allowDiagonal ? 8 : 4;
    let found = false;

    while (openHeap.length > 0) {
      const curr = heapPop();
      if (closedBuf[curr]) continue;
      if (curr === goalIdx) {
        found = true;
        break;
      }
      closedBuf[curr] = 1;

      const cx = (curr / GRID_SIZE) | 0;
      const cz = curr % GRID_SIZE;

      for (let s = 0; s < stepLimit; s++) {
        const st = ASTAR_STEPS[s];
        const nx = cx + st.dx;
        const nz = cz + st.dz;
        if (!inBounds(nx, nz)) continue;

        const nIdx = nx * GRID_SIZE + nz;
        if (closedBuf[nIdx]) continue;

        const stepCost = getCellWalkCost(nx, nz);
        if (!Number.isFinite(stepCost)) continue;

        if (st.diag) {
          // 斜角通行保护：相邻两个正交格均须可通行，且不允许斜穿关门洞侧面
          if (
            !Number.isFinite(getCellWalkCost(cx + st.dx, cz)) ||
            !Number.isFinite(getCellWalkCost(cx, cz + st.dz)) ||
            isGateCell(cx, cz) ||
            isGateCell(nx, nz)
          ) {
            continue;
          }
        }

        const tentativeG = gScoreBuf[curr] + stepCost * st.mult;
        if (tentativeG < gScoreBuf[nIdx]) {
          cameFromBuf[nIdx] = curr;
          gScoreBuf[nIdx] = tentativeG;
          fScoreBuf[nIdx] = tentativeG + heuristic(nx, nz);
          heapPush(nIdx);
          inOpenBuf[nIdx] = 1;
        }
      }
    }

    if (!found) return [];

    const rev = [];
    let trace = goalIdx;
    while (trace !== -1) {
      const tx = (trace / GRID_SIZE) | 0;
      const tz = trace % GRID_SIZE;
      const wp = gridToWorld(tx, tz);
      rev.push({ x: wp.x, z: wp.z, gx: tx, gz: tz });
      if (trace === startIdx) break;
      trace = cameFromBuf[trace];
    }
    rev.reverse();
    return rev;
  }

  // ---------------- 双模式地图生成：'blank' 荒漠开疆 & 'preset' 阳关样板关城 ----------------

  function buildBaseOasisGrid() {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        grid[gx][gz] = {
          gx,
          gz,
          terrain: TERRAIN_TYPES.SAND,
          baseTerrain: TERRAIN_TYPES.SAND,
          canal: false,
          naturalCanal: false,
          isFord: false,
          road: false,
          isBridge: false,
          roadMask: 0,
          roadEntityId: null,
          wall: false,
          wallMask: 0,
          entityId: null,
          prop: null,
          irrigated: false,
          watchCovered: false
        };
      }
    }

    // 1. 外围砾石戈壁滩
    for (const patch of GOBI_ROCK_PATCHES) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        for (let gz = 0; gz < GRID_SIZE; gz++) {
          if (Math.hypot(gx - patch.cx, gz - patch.cz) <= patch.r) {
            grid[gx][gz].terrain = TERRAIN_TYPES.ROCK;
            grid[gx][gz].baseTerrain = TERRAIN_TYPES.ROCK;
          }
        }
      }
    }

    // 2. 蜿蜒绿洲河道及两岸 2 格肥沃绿洲土
    for (const [cx, cz] of NATURAL_CANAL_PATH) {
      if (!inBounds(cx, cz)) continue;
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (!inBounds(nx, nz)) continue;
          if (Math.hypot(dx, dz) <= 2.25 && !grid[nx][nz].canal) {
            grid[nx][nz].terrain = TERRAIN_TYPES.OASIS_SOIL;
            grid[nx][nz].baseTerrain = TERRAIN_TYPES.OASIS_SOIL;
          }
        }
      }
    }

    for (const [cx, cz] of NATURAL_CANAL_PATH) {
      if (!inBounds(cx, cz)) continue;
      const cell = grid[cx][cz];
      cell.canal = true;
      cell.naturalCanal = true;
      cell.terrain = TERRAIN_TYPES.CANAL;
    }

    // 3. 贯通东西的原始丝路车辙古道 (gz = 15, gx = 0..31)
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const cell = grid[gx][15];
      if (cell.canal) {
        // (21, 15) 丝路古道横穿绿洲浅滩处，未架桥前支持驼队涉水通行，铺路后自动升格为古风木桥
        cell.isFord = true;
      } else {
        cell.terrain = TERRAIN_TYPES.TRACK;
        cell.baseTerrain = TERRAIN_TYPES.TRACK;
      }
    }

    // 4. 错落布置 16 棵金秋胡杨、戈壁砾石与 (14, 13)「奉旨筑城界碑」
    for (const [px, pz] of WILD_POPLAR_SPOTS) {
      placeSceneryPropAt('poplar', px, pz);
    }
    for (const [rx, rz] of WILD_ROCK_SPOTS) {
      placeSceneryPropAt('rock', rx, rz);
    }
    placeSceneryPropAt('stele', 14, 13, 1.0);
  }

  function buildPresetFortressCity() {
    // 1. 飞檐关门楼：横跨 gz = 14..16 丝路主道 (gx = 12, rotation = 1 -> 占 (12,14)..(12,16))
    placeInternal('gate', 12, 14, 1, { animate: false, deferRefresh: true, plantGreenery: false });

    // 2. 南北向夯土高墙与南北翼墙角墩敌台
    const wallCoords = [];
    for (let gz = 5; gz <= 13; gz++) wallCoords.push([12, gz]);
    for (let gx = 13; gx <= 22; gx++) wallCoords.push([gx, 5]);
    for (let gz = 17; gz <= 23; gz++) wallCoords.push([12, gz]);
    for (let gx = 13; gx <= 15; gx++) wallCoords.push([gx, 23]);

    for (const [wx, wz] of wallCoords) {
      placeInternal('wall', wx, wz, 0, { animate: false, deferRefresh: true });
    }

    // 3. 贯通城门内外并横跨两处绿洲水渠自动架起古风木桥 ((21,15) 与 (17,21)) 的青石板大街与坊巷
    const roadCoords = [];
    // 关西迎宾石道与关东丝路主街
    for (let gx = 6; gx <= 11; gx++) roadCoords.push([gx, 15]);
    for (let gx = 13; gx <= 26; gx++) roadCoords.push([gx, 15]);
    // 关门内瓮城宽敞石板广场
    roadCoords.push([13, 14], [13, 16]);
    // 南北纵贯坊市十字街（在 (17, 21) 自动跨渠生成第二座古风木桥）
    for (let gz = 7; gz <= 14; gz++) roadCoords.push([17, gz]);
    for (let gz = 16; gz <= 23; gz++) roadCoords.push([17, gz]);
    // 县衙门前东向官街
    for (let gx = 18; gx <= 22; gx++) roadCoords.push([gx, 9]);

    for (const [rx, rz] of roadCoords) {
      placeInternal('road', rx, rz, 0, { animate: false, deferRefresh: true });
    }

    // 4. 高度还原参考图构图的城内百业与官署建筑群
    const presetBuildings = [
      // 紧邻关门内侧与跨渠桥头的两座巡夜谯楼（全城坊市火险全覆盖）
      { type: 'watchtower', gx: 13, gz: 13, rot: 0 },
      { type: 'watchtower', gx: 20, gz: 14, rot: 0 },
      // 城墙根与十字街口靛蓝斜撑布棚胡汉商肆（留出 (14,14) 街角金秋胡杨树影！）
      { type: 'market', gx: 14, gz: 12, rot: 0 },
      { type: 'market', gx: 18, gz: 13, rot: 0 },
      // 主街南侧二楼木栏丝路客栈
      { type: 'inn', gx: 14, gz: 16, rot: 0 },
      // 城墙内侧平顶晒陶罐常平粮仓
      { type: 'granary', gx: 14, gz: 9, rot: 0 },
      // 北坊威严县衙官署 (3x2)
      { type: 'yamen', gx: 18, gz: 7, rot: 0 },
      // 四座西北土坯青瓦民坊（总容纳 20 + 4*12 = 68 丁口）
      { type: 'house', gx: 14, gz: 6, rot: 0 },
      { type: 'house', gx: 21, gz: 7, rot: 1 },
      { type: 'house', gx: 14, gz: 18, rot: 0 },
      { type: 'house', gx: 18, gz: 16, rot: 1 }, // 紧邻绿洲水渠与古木桥畔的白墙青瓦民居
      // 两座坎儿井水坊
      { type: 'well', gx: 16, gz: 11, rot: 0 },
      { type: 'well', gx: 22, gz: 16, rot: 0 },
      // 绿洲水渠两岸丰茂屯田
      { type: 'farm', gx: 23, gz: 16, rot: 0 },
      { type: 'farm', gx: 18, gz: 22, rot: 0 }
    ];

    for (const b of presetBuildings) {
      placeInternal(b.type, b.gx, b.gz, b.rot, {
        animate: false,
        deferRefresh: true,
        plantGreenery: false
      });
    }

    // 点缀参考图同款街角庭院金秋胡杨
    const cityTreeAccents = [
      [14, 14], [16, 16], [16, 8], [21, 10], [13, 18]
    ];
    for (const [tx, tz] of cityTreeAccents) {
      placeSceneryPropAt('poplar', tx, tz, 0.82);
    }

    // 统一刷新所有夯土城墙垛口角墩战旗与青石板路/古风木桥邻接掩码
    const allWallCells = wallCoords.map(([gx, gz]) => ({ gx, gz }));
    const allRoadCells = roadCoords.map(([gx, gz]) => ({ gx, gz }));
    refreshWallNeighborhood(allWallCells, null);
    refreshRoadNeighborhood(allRoadCells, null);
  }

  function initMap(mode = 'blank', gameState = activeGameState) {
    if (gameState) activeGameState = gameState;
    ensurePlinth();

    // 清理上一局世界实体与特效（保留外部挂载在 worldGroup 上的组）
    clearPreviewGhost();
    clearGroupChildren(terrainGroup);
    clearGroupChildren(structuresGroup);
    clearGroupChildren(sceneryGroup);
    clearGroupChildren(refugeeGroup);
    clearGroupChildren(fxGroup);

    entities.length = 0;
    entityById.clear();
    bounceAnims.length = 0;
    dustParticles.length = 0;
    activeRefugeeTents.length = 0;
    swayProps.length = 0;
    nextEntitySeq = 1;

    buildBaseOasisGrid();

    if (mode === 'preset') {
      buildPresetFortressCity();
    }

    rebuildTerrainMesh();
    const coverage = recomputeCoverage();
    if (gameState) {
      syncGameState(gameState);
      if (gameState.refugeesOutside > 0) {
        syncRefugeeCamp(gameState.refugeesOutside);
      }
    }

    return {
      mode,
      entityCount: entities.length,
      coverage
    };
  }

  // ---------------- 每帧世界动态与夜灯火把更新 ----------------

  function deriveNightFactor(atmosphereState) {
    if (!atmosphereState) return 0;
    if (typeof atmosphereState.nightFactor === 'number') {
      return Math.max(0, Math.min(1, atmosphereState.nightFactor));
    }
    const p = atmosphereState.dayProgress;
    if (typeof p === 'number') {
      if (p < 0.48) return 0;
      if (p < 0.72) {
        const t = (p - 0.48) / 0.24;
        return t * t * (3 - 2 * t) * 0.82;
      }
      if (p > 0.94) {
        const t = (1.0 - p) / 0.06;
        return Math.max(0, Math.min(1, t));
      }
      return 1.0;
    }
    if (atmosphereState.phase === DAY_PHASES.NIGHT) return 1.0;
    if (atmosphereState.phase === DAY_PHASES.DUSK) return 0.55;
    return 0;
  }

  function update(dt = 0.016, time = 0, atmosphereState = null) {
    const safeDt = Math.min(Math.max(Number(dt) || 0.016, 0), 0.1);

    // 1. 建筑落定微缩弹性回弹动画 (scale.y: 0.15 -> 1.08 -> 1.0)
    for (let i = bounceAnims.length - 1; i >= 0; i--) {
      const anim = bounceAnims[i];
      anim.elapsed += safeDt;
      const t = Math.min(1, anim.elapsed / anim.duration);
      if (!anim.mesh) {
        bounceAnims.splice(i, 1);
        continue;
      }
      if (t >= 1) {
        anim.mesh.scale.set(1, 1, 1);
        bounceAnims.splice(i, 1);
      } else {
        // 阻尼弹簧过冲曲线
        const springY = 1 - Math.exp(-7.5 * t) * Math.cos(10.5 * t) * 0.85;
        const xz = 0.92 + 0.08 * Math.min(1, t * 1.6);
        anim.mesh.scale.set(xz, Math.max(0.15, springY), xz);
      }
    }

    // 2. 夯土烟尘粒子扩散消散
    for (let i = dustParticles.length - 1; i >= 0; i--) {
      const p = dustParticles[i];
      p.elapsed += safeDt;
      const t = p.elapsed / p.duration;
      if (t >= 1) {
        fxGroup.remove(p.mesh);
        p.mat.dispose();
        dustParticles.splice(i, 1);
      } else {
        p.mesh.position.x += p.vx * safeDt;
        p.mesh.position.y += p.vy * safeDt * (1 - t * 0.6);
        p.mesh.position.z += p.vz * safeDt;
        p.mesh.scale.setScalar(p.startScale * (1 + t * 1.45));
        p.mat.opacity = 0.74 * (1 - t) * (1 - t);
      }
    }

    // 3. 金秋胡杨随河西风力摇曳
    const weather = atmosphereState?.weather || WEATHER_TYPES.CLEAR;
    const windAmp =
      weather === WEATHER_TYPES.SANDSTORM
        ? 0.085
        : weather === WEATHER_TYPES.DRY_WIND
          ? 0.042
          : 0.018;
    const windFreq =
      weather === WEATHER_TYPES.SANDSTORM
        ? 5.2
        : weather === WEATHER_TYPES.DRY_WIND
          ? 2.8
          : 1.5;

    for (let i = 0; i < swayProps.length; i++) {
      const sp = swayProps[i];
      if (!sp.mesh) continue;
      sp.mesh.rotation.z = sp.baseRotZ + Math.sin(time * windFreq + sp.phase) * windAmp;
      sp.mesh.rotation.x = sp.baseRotX + Math.cos(time * windFreq * 0.8 + sp.phase) * windAmp * 0.5;
    }

    // 4. 失火建筑顶部火舌动态跃动兜底驱动
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (ent.onFire && ent.fireMesh) {
        if (typeof ent.fireMesh.userData?.animate === 'function') {
          ent.fireMesh.userData.animate(time, safeDt);
        } else {
          const flicker = 0.92 + Math.sin(time * 13.0 + i) * 0.12;
          ent.fireMesh.scale.set(flicker, 0.88 + Math.cos(time * 17.0 + i) * 0.16, flicker);
        }
      }
    }

    // 5. 统一同步入夜灯笼、壁灯、窗格烛光、战旗与水渠波光
    if (modelFactory && typeof modelFactory.updateNightLighting === 'function') {
      const nightFactor = deriveNightFactor(atmosphereState);
      modelFactory.updateNightLighting(worldGroup, {
        nightFactor,
        nightMarketActive: Boolean(atmosphereState?.nightMarketActive),
        time
      });
    }
  }

  return {
    worldGroup,
    grid,
    entities,
    coverageStats,
    initMap,
    syncGameState,
    getFootprint,
    canPlace,
    applyToolAt,
    applyLineTool,
    traceLineCells,
    updatePreviewGhost,
    clearPreviewGhost,
    pickEntityAt,
    getCellInfo,
    getEntityById,
    recomputeCoverage,
    setEntityFire,
    syncRefugeeCamp,
    getGates,
    getBuildingsByType,
    findPath,
    update,
    gridToWorld,
    worldToGrid
  };
}
