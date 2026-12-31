'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const countyDir = path.resolve(__dirname, '../public/county');
const artPath = path.join(countyDir, 'county-art.js');
const buildPath = path.join(countyDir, 'build.js');
const lifePath = path.join(countyDir, 'life.js');
const illustrationPath = path.join(countyDir, 'illustration.js');

const artSrc = fs.readFileSync(artPath, 'utf8');
const buildSrc = fs.readFileSync(buildPath, 'utf8');
const illustrationSrc = fs.readFileSync(illustrationPath, 'utf8');

const pending = [];
const summary = {};

// 6. 离线合规检查：与 tests/pc-assets.cjs 一致，扫描含注释在内的每一行。
const FORBIDDEN_OFFLINE_RE = /(?:@import\s|\burl\(\s*["']?(?!data:|#)[^)]*\)|\b(?:fetch|import)\s*\(|new\s+(?:XMLHttpRequest|WebSocket|Audio|Image)\b)/;
assert(
  !FORBIDDEN_OFFLINE_RE.test(artSrc),
  'county-art.js contains forbidden offline network/asset reference'
);
summary.offlineAssetCheck = 'ok';

// 按仓库惯例在 VM 中加载 Three.js r160 与县域视图/绘景脚本。
function makeMockCtx(trace) {
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '12px serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineJoin: 'round',
    lineCap: 'round',
    createPattern: () => null,
    createLinearGradient: grad,
    createRadialGradient: grad,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
  };
  const methods = [
    'save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo',
    'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse',
    'rect', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect',
    'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform',
    'drawImage', 'fillText', 'strokeText', 'setLineDash'
  ];
  for (const name of methods) {
    ctx[name] = (...args) => {
      for (const arg of args) {
        if (typeof arg === 'number') {
          assert(Number.isFinite(arg), `Canvas2D.${name}: non-finite number ${arg}`);
        }
      }
      if (trace) trace.push(name);
    };
  }
  return ctx;
}

function makeMockCanvas(trace) {
  const ctx = makeMockCtx(trace);
  return {
    width: 1440,
    height: 900,
    getContext: () => ctx,
    _ctx: ctx
  };
}

const context = vm.createContext({
  innerWidth: 1440,
  innerHeight: 900,
  devicePixelRatio: 1,
  performance: { now: () => 0 },
  document: {
    createElement: tag => (tag === 'canvas' ? makeMockCanvas(null) : {})
  }
});
context.window = context;

vm.runInContext(fs.readFileSync(require.resolve('../public/demo/three.min.js'), 'utf8'), context);
const T = context.THREE;

require('../public/county/county-map.js');
require('../public/county/county-art.js');
require('../public/county/build.js');

const { CountyMap, makeCountyArt, countyVariantArt, CountyBuild } = globalThis;
assert(CountyMap && typeof CountyMap.generate === 'function', 'CountyMap missing');
assert(typeof makeCountyArt === 'function', 'makeCountyArt missing');
assert(countyVariantArt && typeof countyVariantArt.variantFor === 'function', 'countyVariantArt missing');
assert(CountyBuild && typeof CountyBuild.renderer === 'function', 'CountyBuild missing');

// 桥接到 VM 上下文，供 world.js / life.js / illustration.js 直接引用。
context.CountyMap = CountyMap;
context.makeCountyArt = makeCountyArt;
context.countyVariantArt = countyVariantArt;
context.CountyBuild = CountyBuild;

for (const file of ['world.js', 'life.js', 'illustration.js']) {
  vm.runInContext(fs.readFileSync(path.join(countyDir, file), 'utf8'), context);
}

// 几何与 course 契约校验：检查零退化三角形（area > 1e-9）与逐三角形 course.y 同号。
const tmpA = new T.Vector3();
const tmpB = new T.Vector3();
const tmpC = new T.Vector3();
const tmpAB = new T.Vector3();
const tmpAC = new T.Vector3();

function verifyGeometryGroup(root, label, opts = {}) {
  const requireCourse = !!opts.requireCourse;
  const checkVisibleOnly = !!opts.visibleOnly;
  let meshCount = 0;
  let courseMeshCount = 0;
  let triCount = 0;
  let sawTile = false;
  let sawAdobe = false;

  root.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    if (checkVisibleOnly && !obj.visible) return;
    meshCount++;

    const geo = obj.geometry;
    const { position, color, normal, course } = geo.attributes;
    assert(position && position.count > 0, `${label}: mesh missing position attribute`);
    assert(position.array.every(Number.isFinite), `${label}: non-finite position`);
    if (color) {
      assert.equal(color.count, position.count, `${label}: color count mismatch`);
      assert(color.array.every(Number.isFinite), `${label}: non-finite color`);
    }
    if (normal) {
      assert.equal(normal.count, position.count, `${label}: normal count mismatch`);
      assert(normal.array.every(Number.isFinite), `${label}: non-finite normal`);
    }

    if (obj.isInstancedMesh) {
      assert(obj.instanceMatrix.array.every(Number.isFinite), `${label}: non-finite instanceMatrix`);
      if (obj.instanceColor) {
        assert(obj.instanceColor.array.every(Number.isFinite), `${label}: non-finite instanceColor`);
      }
    }

    const index = geo.index;
    const vCount = index ? index.count : position.count;
    assert.equal(vCount % 3, 0, `${label}: index/vertex count ${vCount} not divisible by 3`);
    const idxAt = i => (index ? index.getX(i) : i);

    if (course) {
      courseMeshCount++;
      assert.equal(course.itemSize, 2, `${label}: course itemSize must be 2`);
      assert.equal(course.count, position.count, `${label}: course count mismatch`);
      assert(course.array.every(Number.isFinite), `${label}: non-finite course`);
    }

    for (let i = 0; i < vCount; i += 3) {
      const i0 = idxAt(i), i1 = idxAt(i + 1), i2 = idxAt(i + 2);
      tmpA.fromBufferAttribute(position, i0);
      tmpB.fromBufferAttribute(position, i1);
      tmpC.fromBufferAttribute(position, i2);
      tmpAB.subVectors(tmpB, tmpA);
      tmpAC.subVectors(tmpC, tmpA);
      const area = tmpAB.cross(tmpAC).length() * 0.5;
      assert(area > 1e-9, `${label}: degenerate triangle area=${area} at tri=${i / 3}`);

      if (course) {
        const s0 = Math.sign(course.getY(i0));
        const s1 = Math.sign(course.getY(i1));
        const s2 = Math.sign(course.getY(i2));
        assert.equal(s1, s0, `${label}: triangle mixes course.y signs (${s0}, ${s1}, ${s2})`);
        assert.equal(s2, s0, `${label}: triangle mixes course.y signs (${s0}, ${s1}, ${s2})`);
        if (s0 > 0) sawTile = true;
        else if (s0 < 0) sawAdobe = true;
        else {
          assert.equal(course.getX(i0), 0, `${label}: non-zero course.x on neutral face`);
          assert.equal(course.getX(i1), 0, `${label}: non-zero course.x on neutral face`);
          assert.equal(course.getX(i2), 0, `${label}: non-zero course.x on neutral face`);
        }
      }
      triCount++;
    }
  });

  assert(meshCount > 0 && triCount > 0, `${label}: empty geometry group`);
  if (requireCourse) {
    assert(courseMeshCount > 0, `${label}: expected at least one mesh with course attribute`);
  }
  return { meshCount, courseMeshCount, triCount, sawTile, sawAdobe };
}

function meshFingerprint(meshes) {
  const hash = crypto.createHash('sha256');
  const sorted = meshes.slice().sort((a, b) => {
    const ka = a.geometry.attributes.position.count;
    const kb = b.geometry.attributes.position.count;
    return ka - kb;
  });
  for (const m of sorted) {
    const { position, color, course } = m.geometry.attributes;
    hash.update(`p:${position.count};`);
    for (let i = 0; i < position.array.length; i++) {
      hash.update(`${Math.round(position.array[i] * 1e4)},`);
    }
    if (color) {
      hash.update(`c:${color.count};`);
      for (let i = 0; i < color.array.length; i++) {
        hash.update(`${Math.round(color.array[i] * 1e4)},`);
      }
    }
    if (course) {
      hash.update(`u:${course.count};`);
      for (let i = 0; i < course.array.length; i++) {
        hash.update(`${Math.round(course.array[i] * 1e4)},`);
      }
    }
  }
  return hash.digest('hex').slice(0, 16);
}

function findVariantCoords(tool, spacing = 8) {
  const found = new Map();
  for (let x = -48; x <= 48 && found.size < 3; x += spacing) {
    for (let z = -32; z <= 32 && found.size < 3; z += spacing) {
      const v = countyVariantArt.variantFor(tool, x, z);
      if (!found.has(v)) found.set(v, { x, z, variant: v });
    }
  }
  assert.equal(found.size, 3, `could not find coords for all 3 variants of ${tool}`);
  return [found.get(0), found.get(1), found.get(2)];
}

// 1. build.js 变体构件与三级城墙/城门契约
{
  const terrainAt = Object.assign(() => null, {
    bounds: { halfX: 68, halfZ: 55, w: 137, d: 111 }
  });
  const group = new T.Group();
  const engine = CountyBuild.renderer(T, group, terrainAt);
  const visibleMeshes = () => group.children.filter(m => m.visible);

  const houseVars = findVariantCoords('house', 5);
  const shopVars = findVariantCoords('shop', 7);
  const farmVars = findVariantCoords('farm', 7);
  const treeVars = findVariantCoords('tree', 3);

  const sceneItems = [
    { tool: 'wall', x: -30, z: 20, w: 1, d: 1, rotation: 0, wallStage: 1 },
    { tool: 'wall', x: -24, z: 20, w: 1, d: 1, rotation: 0, wallStage: 2 },
    { tool: 'wall', x: -18, z: 20, w: 1, d: 1, rotation: 0, wallStage: 3 },
    { tool: 'wall', x: -12, z: 20, w: 1, d: 1, rotation: 0, wallStage: 2, corner: true },
    { tool: 'wall', x: -6, z: 20, w: 1, d: 1, rotation: 0, wallStage: 3, corner: true },
    { tool: 'gate', x: 4, z: 20, w: 5, d: 3, rotation: 0, wallStage: 1 },
    { tool: 'gate', x: 14, z: 20, w: 5, d: 3, rotation: 0, wallStage: 2 },
    { tool: 'gate', x: 24, z: 20, w: 5, d: 3, rotation: 0, wallStage: 3 },
    ...houseVars.map((c, i) => ({ tool: 'house', x: -30 + i * 6, z: -40, w: 3, d: 3, rotation: 0 })),
    // 使用确定性变体坐标
    { tool: 'house', x: houseVars[0].x, z: houseVars[0].z, w: 3, d: 3, rotation: 0 },
    { tool: 'house', x: houseVars[1].x, z: houseVars[1].z, w: 3, d: 3, rotation: 0 },
    { tool: 'house', x: houseVars[2].x, z: houseVars[2].z, w: 3, d: 3, rotation: 0 },
    { tool: 'shop', x: shopVars[0].x, z: shopVars[0].z, w: 5, d: 3, rotation: 0 },
    { tool: 'farm', x: farmVars[0].x, z: farmVars[0].z, w: 5, d: 3, rotation: 0 },
    { tool: 'tree', x: treeVars[0].x, z: treeVars[0].z, w: 1, d: 1, rotation: 0 },
    { tool: 'tree', x: treeVars[1].x, z: treeVars[1].z, w: 1, d: 1, rotation: 0 },
    { tool: 'tree', x: treeVars[2].x, z: treeVars[2].z, w: 1, d: 1, rotation: 0 }
  ];

  // 去重避免重叠
  const uniqueItems = [];
  const seenPos = new Set();
  for (const it of sceneItems) {
    const k = `${it.tool}@${it.x},${it.z}`;
    if (seenPos.has(k)) continue;
    seenPos.add(k);
    uniqueItems.push(it);
  }

  engine.sync(uniqueItems);
  const sceneStats = verifyGeometryGroup(group, 'build-scene', {
    requireCourse: true,
    visibleOnly: true
  });
  summary.buildScene = sceneStats;

  // 逐级检查 wallStage: 1/2/3 指纹差异（若 4A 尚未合入 build.js 则记录 pending）
  const hasWallStage = /\bwallStage\b/.test(buildSrc);
  const hasBuildVariants = /\b(?:countyVariantArt|houseProps|shopProps|farmProps|treeProps|variantFor)\b/.test(buildSrc);

  const wallFps = {};
  const gateFps = {};
  for (const stage of [1, 2, 3]) {
    const wg = new T.Group();
    const we = CountyBuild.renderer(T, wg, terrainAt);
    we.sync([{ tool: 'wall', x: 0, z: 0, w: 1, d: 1, rotation: 0, wallStage: stage }]);
    const wVis = wg.children.filter(m => m.visible);
    verifyGeometryGroup(wg, `build-wall-stage-${stage}`, { requireCourse: true, visibleOnly: true });
    wallFps[stage] = meshFingerprint(wVis);

    const gg = new T.Group();
    const ge = CountyBuild.renderer(T, gg, terrainAt);
    ge.sync([{ tool: 'gate', x: 0, z: 0, w: 5, d: 3, rotation: 0, wallStage: stage }]);
    const gVis = gg.children.filter(m => m.visible);
    verifyGeometryGroup(gg, `build-gate-stage-${stage}`, { requireCourse: true, visibleOnly: true });
    gateFps[stage] = meshFingerprint(gVis);
  }

  if (hasWallStage) {
    assert.notEqual(wallFps[1], wallFps[2], 'wallStage 1 (wood) and 2 (rammed earth) must differ');
    assert.notEqual(wallFps[2], wallFps[3], 'wallStage 2 (rammed earth) and 3 (brick) must differ');
    assert.notEqual(wallFps[1], wallFps[3], 'wallStage 1 (wood) and 3 (brick) must differ');
    assert.notEqual(gateFps[1], gateFps[2], 'gate wallStage 1 and 2 must differ');
    assert.notEqual(gateFps[2], gateFps[3], 'gate wallStage 2 and 3 must differ');
    assert.notEqual(gateFps[1], gateFps[3], 'gate wallStage 1 and 3 must differ');
    summary.buildWallStages = 'verified-distinct';
  } else {
    pending.push('build.js: wallStage 1/2/3 geometry differentiation not yet implemented (Worker 4A)');
    summary.buildWallStages = 'pending-4A';
  }

  // 验证 corner: true 的墙体几何合法且确定性
  const cg = new T.Group();
  const ce = CountyBuild.renderer(T, cg, terrainAt);
  ce.sync([{ tool: 'wall', x: 2, z: 2, w: 1, d: 1, rotation: 0, wallStage: 2, corner: true }]);
  verifyGeometryGroup(cg, 'build-wall-corner', { requireCourse: true, visibleOnly: true });

  // 验证多坐标民居的确定性外观变体
  const houseFps = [];
  for (const c of houseVars) {
    const hg = new T.Group();
    const he = CountyBuild.renderer(T, hg, terrainAt);
    he.sync([{ tool: 'house', x: c.x, z: c.z, w: 3, d: 3, rotation: 0 }]);
    const hVis = hg.children.filter(m => m.visible);
    verifyGeometryGroup(hg, `build-house-v${c.variant}`, { requireCourse: true, visibleOnly: true });
    const fp1 = meshFingerprint(hVis);
    he.sync([{ tool: 'house', x: c.x, z: c.z, w: 3, d: 3, rotation: 0 }]);
    const fp2 = meshFingerprint(hg.children.filter(m => m.visible));
    assert.equal(fp1, fp2, 'house geometry must be deterministic at same coordinates');
    houseFps.push(fp1);
  }
  if (hasBuildVariants) {
    assert.equal(new Set(houseFps).size, 3, 'houses at variant 0/1/2 coords should produce 3 distinct fingerprints');
    summary.buildVariants = 'verified-3-variants';
  } else {
    pending.push('build.js: countyVariantArt house/shop/farm/tree variants not yet wired (Worker 4A)');
    summary.buildVariants = 'pending-4A';
  }

  // 确认空同步隐藏全部网格
  engine.sync([]);
  assert.equal(visibleMeshes().length, 0, 'empty sync should hide all build meshes');
}

// 2. makeCountyArt 分块、增量清理、视锥剔除、LOD、昼夜天气与 dispose()
{
  const cases = [
    { size: 'compact', biome: 'oasis', seed: 1731 },
    { size: 'standard', biome: 'valley', seed: 1732 },
    { size: 'vast', biome: 'foothill', seed: 2026 }
  ];
  const chunkSummary = [];

  for (const c of cases) {
    const layout = CountyMap.generate({ biome: c.biome, size: c.size, seed: c.seed, walled: true });
    const lights = {
      sun: { intensity: 1 },
      hemi: { intensity: 1 },
      fog: { color: new T.Color(0xe8dac2) }
    };
    const art = makeCountyArt(T, layout, { lights });
    assert.equal(art.chunkSize, 16, `${c.size}: chunkSize must be 16`);
    const st0 = art.stats();
    assert(st0.chunkCount > 1, `${c.size}: expected chunkCount > 1, got ${st0.chunkCount}`);
    assert.equal(st0.chunkCount, art.chunks.length, `${c.size}: chunkCount mismatch`);
    assert(st0.triangles > 0 && st0.vertices > 0, `${c.size}: expected non-empty mesh stats`);

    // 校验分块网格几何与 course 契约（跳过边框裙边与特效粒子）
    for (const rec of art.chunks) {
      verifyGeometryGroup(rec.group, `county-art-${c.size}-${rec.key}`, { requireCourse: false });
      for (const m of rec.meshes) {
        if (m.geometry?.attributes?.course) {
          verifyGeometryGroup(m, `county-art-course-${c.size}-${rec.key}`, { requireCourse: true });
        }
      }
    }

    // 增量清理 rebuildCleared([id]) 仅重建受影响分块
    const clearable = layout.marks.find(m => m && m.id != null) || (layout.resources || []).find(r => r && r.id != null);
    assert(clearable, `${c.size}: expected at least one clearable resource with id`);
    const beforeCounts = new Map(art.chunks.map(ch => [ch.key, ch.rebuildCount]));
    const beforeGeos = new Map(art.chunks.map(ch => [ch.key, ch.meshes[0]?.geometry]));
    const rebuilt = art.rebuildCleared([clearable.id]);
    assert(rebuilt.length >= 1 && rebuilt.length < art.chunks.length,
      `${c.size}: expected partial chunk rebuild, got ${rebuilt.length}/${art.chunks.length}`);
    for (const ch of art.chunks) {
      if (rebuilt.includes(ch.key)) {
        assert.equal(ch.rebuildCount, beforeCounts.get(ch.key) + 1, `${c.size}: touched chunk not incremented`);
      } else {
        assert.equal(ch.rebuildCount, beforeCounts.get(ch.key), `${c.size}: untouched chunk ${ch.key} was rebuilt`);
        assert.equal(ch.meshes[0]?.geometry, beforeGeos.get(ch.key), `${c.size}: untouched chunk geometry replaced`);
      }
    }
    assert.deepEqual(art.rebuildCleared([clearable.id]), [], `${c.size}: repeating rebuildCleared should be no-op`);

    // vast 地图验证正交近景视锥剔除（compact/standard 也核验基本行为）
    if (c.size === 'vast') {
      const cam = new T.OrthographicCamera(-16, 16, 12, -12, 0.1, 400);
      cam.position.set(0, 60, 60);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      const vis = art.setFrustum(cam, false);
      assert(vis.visibleChunks > 0 && vis.visibleChunks < vis.totalChunks,
        `vast: expected frustum culling (${vis.visibleChunks}/${vis.totalChunks})`);
      assert.equal(art.stats().visibleChunks, vis.visibleChunks);
      const shadowVis = art.setFrustum(cam, true);
      assert.equal(shadowVis.visibleChunks, shadowVis.totalChunks);
    }

    // LOD 0/1/2 切换
    for (const lod of [0, 1, 2]) {
      assert.equal(art.setLod(lod), lod);
      assert.equal(art.stats().lod, lod);
      for (const ch of art.chunks) {
        for (const m of ch.meshes) {
          if (m.userData?.lodTier === 0) {
            assert.equal(m.visible, lod === 0, `${c.size}: detail mesh visibility mismatch at lod=${lod}`);
          }
        }
      }
    }
    art.setLod(0);

    // 昼夜照明与 update(t, pxPerUnit, { season, weather, tod, still })
    art.setLighting('day');
    const daySun = lights.sun.intensity;
    assert.equal(art.stats().tod, 'day');
    art.setLighting('dusk');
    assert.equal(art.stats().tod, 'dusk');
    assert(lights.sun.intensity < daySun, `${c.size}: dusk should dim sun vs day`);
    art.setLighting('night');
    assert.equal(art.stats().tod, 'night');
    assert(lights.sun.intensity < 0.5, `${c.size}: night should dim sun below 0.5`);

    art.update(1.5, 16, { season: 'autumn', weather: 'sand', tod: 'dusk', still: false });
    assert.equal(art.stats().weather, 'sand');
    assert.equal(art.stats().tod, 'dusk');
    art.update(2.5, 16, { season: 'winter', weather: 'frost', tod: 'night', still: true });
    const weatherMesh = art.group.children.find(ch => ch.isInstancedMesh && ch.geometry?.type === 'BoxGeometry');
    assert(weatherMesh && weatherMesh.visible === false, `${c.size}: weather mesh must be hidden when still=true`);

    // 跟踪几何与材质释放
    let geoDisposed = 0;
    const seenGeos = new Set();
    art.group.traverse(obj => {
      if (obj.geometry && !seenGeos.has(obj.geometry) && typeof obj.geometry.dispose === 'function') {
        seenGeos.add(obj.geometry);
        const orig = obj.geometry.dispose.bind(obj.geometry);
        obj.geometry.dispose = () => { geoDisposed++; orig(); };
      }
    });
    art.dispose();
    assert.equal(art.stats().disposed, true, `${c.size}: disposed flag must be true`);
    assert.equal(art.group.children.length, 0, `${c.size}: group children must be cleared on dispose`);
    assert(geoDisposed > 0, `${c.size}: expected geometries to be disposed`);
    art.dispose(); // 幂等

    chunkSummary.push({
      size: c.size,
      biome: c.biome,
      chunks: st0.chunkCount,
      rebuilt: rebuilt.length,
      tris: st0.triangles,
      geoDisposed
    });
  }
  summary.countyArt = chunkSummary;
}

// 3. 营造脚手架与丝路驼队/粮车
{
  // 注意：county-art.js 中 makeScaffoldGroup(T, itemsArray) 接收对象数组
  const sc = countyVariantArt.makeScaffoldGroup(T, [{ x: 0, z: 0, w: 3, d: 3, progress: 0.5 }]);
  assert(sc && sc.group && sc.group.isGroup, 'makeScaffoldGroup must return { group }');
  assert(sc.group.children.length > 0, 'scaffold group must be non-empty');
  const scStats = verifyGeometryGroup(sc.group, 'scaffold-3x3-p0.5', { requireCourse: true });
  sc.group.updateMatrixWorld(true);
  const scBox = new T.Box3().setFromObject(sc.group);
  const eps = 1e-4;
  assert(scBox.min.x >= -1.5 - eps && scBox.max.x <= 1.5 + eps, 'scaffold x overflow');
  assert(scBox.min.z >= -1.5 - eps && scBox.max.z <= 1.5 + eps, 'scaffold z overflow');
  assert(scBox.min.y >= -eps && scBox.max.y > 0.4, 'scaffold height invalid');
  sc.update(0.75);
  sc.dispose();

  // 注意：county-art.js 中 makeCaravanGroup(T) 无参，数量通过 update(seconds, caravans) 传入（单队 camel 上限 4）
  const cv = countyVariantArt.makeCaravanGroup(T);
  assert(cv && cv.group && cv.group.isGroup, 'makeCaravanGroup must return { group }');
  assert(cv.group.children.length > 0, 'caravan group must be non-empty');
  const caravans = [
    { x: -10, z: 0, angle: Math.PI / 2, kind: 'camel', count: 4 },
    { x: -2, z: 4, angle: Math.PI / 2, kind: 'camel', count: 4 },
    { x: 6, z: -2, angle: 0, kind: 'camel', count: 4 },
    { x: 12, z: 6, angle: -Math.PI / 2, kind: 'camel', count: 4 },
    { x: 0, z: -8, angle: Math.PI, kind: 'camel', count: 4 },
    { x: 4, z: 10, angle: Math.PI / 2, kind: 'grain', count: 2 }
  ];
  const cvRes = cv.update(1.2, caravans);
  assert.equal(cvRes.camels, 20, 'expected 20 camels rendered');
  assert.equal(cvRes.carts, 2, 'expected 2 grain carts rendered');
  assert.equal(cvRes.banners, 5, 'expected 5 camel caravan banners');
  const cvStats = verifyGeometryGroup(cv.group, 'caravan-qty-20', { requireCourse: true });
  const emptyRes = cv.update(2.0, []);
  assert.equal(emptyRes.camels, 0);
  assert.equal(emptyRes.carts, 0);
  cv.dispose();

  summary.scaffoldsAndCaravans = {
    scaffoldTris: scStats.triCount,
    caravanTris: cvStats.triCount,
    camels: cvRes.camels,
    carts: cvRes.carts
  };
}

// 4. life.js 街市经典动画与实时实体绑定/拾取
{
  const scene = new T.Scene();
  const update = context.countyStreet(T, scene, false);
  assert.equal(typeof update, 'function', 'countyStreet must return update function');
  assert(scene.children.length > 0, 'countyStreet must add street group to scene');

  update(0);
  const instMeshes = [];
  scene.traverse(obj => {
    if (obj.isInstancedMesh) {
      assert(obj.instanceMatrix.array.every(Number.isFinite), 'life.js: non-finite matrix at t=0');
      instMeshes.push(obj);
    }
  });
  assert(instMeshes.length > 0, 'life.js: expected InstancedMesh batches');
  const dynamicMesh = instMeshes.find(m => !m.frustumCulled || m.instanceMatrix.usage === T.DynamicDrawUsage);
  assert(dynamicMesh, 'life.js: expected dynamic walker InstancedMesh');
  const snapshot0 = Float32Array.from(dynamicMesh.instanceMatrix.array);

  update(1.5);
  assert(dynamicMesh.instanceMatrix.array.every(Number.isFinite), 'life.js: non-finite matrix at t=1.5');
  let moved = false;
  for (let i = 0; i < snapshot0.length; i++) {
    if (Math.abs(snapshot0[i] - dynamicMesh.instanceMatrix.array[i]) > 1e-4) {
      moved = true;
      break;
    }
  }
  assert(moved, 'life.js: classic walkers did not move between t=0 and t=1.5');

  const hasLiveEntities =
    typeof update.setEntities === 'function' &&
    typeof update.listEntities === 'function' &&
    typeof update.pickEntity === 'function';

  if (hasLiveEntities) {
    const heightAt = () => 0.25;
    update.setEntities({
      walkers: [
        { id: 'w1', homeX: 4, homeZ: 4, workX: 10, workZ: 4, color: 0x60838c, isFarmer: true, label: '县民' },
        { id: 'w2', homeX: -8, homeZ: -2, workX: -4, workZ: 2, color: 0xaf704c, label: '行商' }
      ],
      caravans: [
        { id: 'c1', x: 0, z: 12, dx: 1, dz: 0, good: '丝', isPublic: false, label: '西域驼队' },
        { id: 'c2', x: -12, z: 10, dx: 0, dz: 1, good: '粮', isPublic: true, label: '漕粮车队' }
      ]
    }, heightAt);
    update(1.5);
    const entities = update.listEntities(1.5);
    assert(Array.isArray(entities) && entities.length === 4, `listEntities(1.5) expected 4 entities, got ${entities?.length}`);
    for (const ent of entities) {
      assert(Number.isFinite(ent.x) && Number.isFinite(ent.z), 'entity coords must be finite');
      assert(Math.abs(ent.x) <= 200 && Math.abs(ent.z) <= 200, 'entity coords out of bounds');
    }
    const walkerTarget = entities.find(e => e.entity?.kind === 'walker') || entities[0];
    const caravanTarget = entities.find(e => e.entity?.kind === 'caravan') || entities[entities.length - 1];
    const pickAt = target => update.pickEntity(new T.Raycaster(
      new T.Vector3(target.x, (target.y || 0.25) + 8, target.z),
      new T.Vector3(0, -1, 0),
      0,
      20
    ));
    const walkerHit = pickAt(walkerTarget);
    const caravanHit = pickAt(caravanTarget);
    assert(walkerHit != null, `pickEntity should hit walker at (${walkerTarget.x}, ${walkerTarget.z})`);
    assert(caravanHit != null, `pickEntity should hit caravan at (${caravanTarget.x}, ${caravanTarget.z})`);
    if (walkerHit.entity?.kind) assert.equal(walkerHit.entity.kind, 'walker');
    if (caravanHit.entity?.kind) assert.equal(caravanHit.entity.kind, 'caravan');
    summary.lifeLiveEntities = {
      count: entities.length,
      walkerPicked: walkerHit.entity?.id || true,
      caravanPicked: caravanHit.entity?.id || true
    };
  } else {
    pending.push('life.js: setEntities/listEntities/pickEntity not yet implemented (Worker 4B)');
    summary.lifeLiveEntities = 'pending-4B';
  }
}

// 5. illustration.js 2D 静止帧节能与 draw2D 钩子验证
{
  const trace = [];
  const canvas = makeMockCanvas(trace);
  const terrain = context.countyTerrain();
  const oasisMap = CountyMap.generate({ biome: 'oasis', size: 'standard', seed: 1731, walled: true });
  assert.equal(terrain.setCountyMap(oasisMap), true);
  const cam = context.countyView(() => terrain.bounds);
  Object.assign(cam.view, { x: 0, z: 0, size: 42, a: 0.25, p: 0.72 });

  const paper = context.countyIllustration(canvas, terrain, cam);
  const items = [
    { tool: 'wall', x: -6, z: 8, w: 1, d: 1, rotation: 0, wallStage: 1 },
    { tool: 'wall', x: -2, z: 8, w: 1, d: 1, rotation: 0, wallStage: 2 },
    { tool: 'wall', x: 2, z: 8, w: 1, d: 1, rotation: 0, wallStage: 3 },
    { tool: 'gate', x: 8, z: 8, w: 5, d: 3, rotation: 0, wallStage: 3 },
    { tool: 'house', x: -10, z: -4, w: 3, d: 3, rotation: 0 },
    { tool: 'shop', x: 10, z: -4, w: 5, d: 3, rotation: 0 }
  ];
  paper.sync(items);

  // seconds === 0（静止模式）下 animated 必须为 false
  paper.draw(0, false, null, 'autumn');
  assert.equal(paper.animated, false, 'illustration animated must be false when seconds === 0');
  assert(trace.length > 0, 'illustration produced no draw calls');

  // 携带 wallStage 1..3、scaffolds、entities.caravans、tod:'night'、weather:'sand' 不应抛错
  const extraOpts = {
    tod: 'night',
    weather: 'sand',
    scaffolds: [{ x: 4, z: -6, w: 3, d: 3, progress: 0.5 }],
    entities: {
      caravans: [
        { x: 0, z: 12, kind: 'camel', label: '丝路驼队' },
        { x: 5, z: 12, kind: 'grain', label: '粮车' }
      ]
    }
  };
  paper.sync(items, extraOpts);
  paper.draw(1.5, false, extraOpts, 'autumn', extraOpts);
  paper.release();

  // 直接校验 countyVariantArt.draw2D 全部辅助绘图钩子
  const d2Trace = [];
  const d2Ctx = makeMockCtx(d2Trace);
  const tint = countyVariantArt.draw2D.biomeTint('oasis', 'autumn', 'night');
  assert(tint && tint.paper && tint.water && tint.todOverlay, 'draw2D.biomeTint incomplete');
  countyVariantArt.draw2D.drawElevationBand(d2Ctx, cam, oasisMap, oasisMap.bounds);
  countyVariantArt.draw2D.drawBeacon(d2Ctx, cam.screen(0, -10), cam.scale(), true);
  countyVariantArt.draw2D.drawScaffold(d2Ctx, cam.screen(4, -6), 3, 3, 0.5, cam.scale());
  countyVariantArt.draw2D.drawCamelCart(d2Ctx, 320, 240, 1.2, 'camel', '丝路驼队');
  countyVariantArt.draw2D.drawCamelCart(d2Ctx, 380, 240, 1.2, 'grain', '粮车');
  countyVariantArt.draw2D.drawNightWash(d2Ctx, 1440, 900, 'night', [{ x: 320, y: 240, r: 28 }]);
  countyVariantArt.draw2D.drawWeather(d2Ctx, 1440, 900, 'sand', 'autumn', 1.5, false);
  assert(d2Trace.length > 0, 'draw2D helpers emitted no canvas operations');

  const illusIntegrated = /\b(?:countyVariantArt|draw2D|drawNightWash|drawWeather)\b/.test(illustrationSrc);
  if (!illusIntegrated) {
    pending.push('illustration.js: draw2D night/sand/scaffold/caravan hooks not yet wired (Worker 4B)');
  }
  summary.illustration = {
    idleAnimatedFalse: true,
    drawCalls: trace.length,
    draw2DCalls: d2Trace.length,
    hooksIntegrated: illusIntegrated
  };
}

console.log('m4-integration.cjs: ALL AVAILABLE CHECKS PASSED');
console.log('Summary:', JSON.stringify(summary));
if (pending.length) {
  console.log('Pending concurrent Wave 4 edits:', JSON.stringify(pending));
}
