'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const artPath = path.resolve(__dirname, '../public/county/county-art.js');
const artSrc = fs.readFileSync(artPath, 'utf8');

// 离线合规检查：与 tests/pc-assets.cjs 一致，扫描含注释在内的每一行。
assert(
  !/(?:@import\s|\burl\(\s*["']?(?!data:|#)[^)]*\)|\b(?:fetch|import)\s*\(|new\s+(?:XMLHttpRequest|WebSocket|Audio|Image)\b)/.test(artSrc),
  'county-art.js contains forbidden offline network/asset reference'
);

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../public/demo/three.min.js'), 'utf8'), context);
const T = context.THREE;

require('../public/county/county-map.js');
require('../public/county/county-art.js');

const { CountyMap, makeCountyArt, countyVariantArt } = globalThis;
assert(CountyMap && typeof CountyMap.generate === 'function', 'CountyMap missing');
assert(typeof makeCountyArt === 'function', 'makeCountyArt missing');
assert(countyVariantArt && typeof countyVariantArt.variantFor === 'function', 'countyVariantArt missing');

function verifyCourseGroup(root, label) {
  let meshCount = 0;
  let triCount = 0;
  let sawTile = false;
  let sawAdobe = false;
  root.traverse(obj => {
    if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.course) return;
    meshCount++;
    const { position, color, normal, course } = obj.geometry.attributes;
    assert(position && color && normal && course, `${label}: missing attribute`);
    assert.equal(course.itemSize, 2, `${label}: course itemSize must be 2`);
    for (const attr of [position, color, normal, course]) {
      assert.equal(attr.count, position.count, `${label}: mismatched attribute count`);
      assert(attr.array.every(Number.isFinite), `${label}: non-finite attribute value`);
    }
    assert.equal(position.count % 3, 0, `${label}: vertex count not divisible by 3`);
    for (let i = 0; i < position.count; i += 3) {
      const nLen = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      assert(nLen > 0.99, `${label}: degenerate triangle normal length=${nLen}`);
      const s = Math.sign(course.getY(i));
      if (s > 0) sawTile = true;
      else if (s < 0) sawAdobe = true;
      for (let j = i; j < i + 3; j++) {
        assert.equal(Math.sign(course.getY(j)), s, `${label}: triangle mixes course.y signs`);
        if (s === 0) assert.equal(course.getX(j), 0, `${label}: non-zero course.x on neutral face`);
      }
      triCount++;
    }
  });
  assert(meshCount > 0 && triCount > 0, `${label}: no course meshes generated`);
  return { meshCount, triCount, sawTile, sawAdobe };
}

// 1. 验证六大生物群系生成、course 契约、三角形退化检查与 dispose()
const summary = [];
for (const b of CountyMap.biomes) {
  const layout = CountyMap.generate({ biome: b.id, size: 'standard', seed: 1731, walled: b.id === 'frontier' });
  const art = makeCountyArt(T, layout, {});
  assert.equal(art.chunkSize, 16, `${b.id}: chunkSize must be 16`);
  assert(art.chunks.length > 0, `${b.id}: chunks empty`);
  const info = verifyCourseGroup(art.group, b.id);
  assert(info.sawAdobe, `${b.id}: expected rammed-earth/adobe course.y < 0`);
  if (b.id === 'frontier') assert(info.sawTile, 'frontier walled city expected tile roof course.y > 0');

  const st = art.stats();
  assert.equal(st.biome, b.id);
  assert.equal(st.chunkCount, art.chunks.length);
  assert(st.triangles > 0 && st.vertices > 0);
  summary.push({ biome: b.id, chunks: st.chunkCount, tris: st.triangles, verts: st.vertices, tile: info.sawTile, adobe: info.sawAdobe });

  // 验证 dispose 幂等与彻底清理
  art.dispose();
  assert.equal(art.stats().disposed, true);
  assert.equal(art.group.children.length, 0);
  art.dispose();
}

// 2. 验证三级城墙与门洞净空（stages 1/2/3）
for (const stage of [1, 2, 3]) {
  const gateLayout = {
    config: { biome: 'frontier', seed: 901 },
    bounds: { halfX: 24, halfZ: 24, w: 49, d: 49 },
    heightAt: () => 0,
    tierAt: () => 0,
    marks: [
      { kind: 'gate', x: 0, z: 0, w: 5, d: 1, stage, rotation: 0 },
      { kind: 'wall', x: -8, z: 0, w: 11, d: 1, stage, rotation: 0 },
      { kind: 'wall', x: 8, z: 0, w: 11, d: 1, stage, rotation: 0 },
      { kind: 'corner', x: -14, z: 0, w: 1, d: 1, stage, rotation: 0 }
    ]
  };
  const gateArt = makeCountyArt(T, gateLayout, {});
  gateArt.group.updateMatrixWorld(true);
  const gInfo = verifyCourseGroup(gateArt.group, `gate-stage-${stage}`);
  if (stage === 3) assert(gInfo.sawTile, 'stage 3 gate/turret expected tile roof');
  if (stage >= 2) assert(gInfo.sawAdobe, `stage ${stage} gate/wall expected adobe course`);

  // 射线检查门洞通行净空（x in [-1.5, 1.5], y in [0.15, 2.05]）
  const chunk0 = gateArt.chunks.find(c => c.cx === 0 && c.cz === 0);
  for (const x of [-1.45, -0.75, 0, 0.75, 1.45]) {
    for (const y of [0.15, 1.25, 2.02]) {
      const ray = new T.Raycaster(new T.Vector3(x, y, -1.2), new T.Vector3(0, 0, 1), 0, 2.4);
      const hits = ray.intersectObjects(chunk0.meshes, false);
      assert.equal(hits.length, 0, `stage ${stage} gate opening blocked at (${x}, ${y})`);
    }
  }
  gateArt.dispose();
}

// 3. 验证增量 rebuildCleared 只重建受影响分块，其他分块保持原状
{
  const layout = CountyMap.generate({ biome: 'oasis', size: 'standard', seed: 1731 });
  const art = makeCountyArt(T, layout, {});
  const resMark = layout.marks.find(m => m.id != null);
  assert(resMark, 'Expected clearable resource with id in oasis map');
  const beforeCounts = new Map(art.chunks.map(c => [c.key, c.rebuildCount]));
  const beforeGeos = new Map(art.chunks.map(c => [c.key, c.meshes[0]?.geometry]));
  const rebuilt = art.rebuildCleared([resMark.id]);
  assert(rebuilt.length >= 1 && rebuilt.length <= 2, `Expected 1-2 dirty chunks, got ${rebuilt.length}`);
  for (const c of art.chunks) {
    if (rebuilt.includes(c.key)) {
      assert.equal(c.rebuildCount, beforeCounts.get(c.key) + 1);
    } else {
      assert.equal(c.rebuildCount, beforeCounts.get(c.key), `Untouched chunk ${c.key} was rebuilt`);
      assert.equal(c.meshes[0]?.geometry, beforeGeos.get(c.key), `Untouched chunk ${c.key} geometry changed`);
    }
  }
  // 重复提交相同 cleared 集合不应触发额外重建
  assert.deepEqual(art.rebuildCleared([resMark.id]), []);
  art.dispose();
}

// 4. 验证 vast 舆图视锥剔除 setFrustum + setLod(0/1/2) + setLighting + update(still)
{
  const vast = CountyMap.generate({ biome: 'valley', size: 'vast', seed: 2026 });
  const lights = {
    sun: { intensity: 1 },
    hemi: { intensity: 1 },
    fog: { color: new T.Color(0xe8dac2) }
  };
  const art = makeCountyArt(T, vast, { lights });
  const cam = new T.OrthographicCamera(-18, 18, 12, -12, 0.1, 400);
  cam.position.set(0, 60, 60);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const vis = art.setFrustum(cam, false);
  assert(vis.totalChunks > 20, `Expected many chunks on vast map, got ${vis.totalChunks}`);
  assert(vis.visibleChunks > 0 && vis.visibleChunks < vis.totalChunks, `Expected frustum culling (${vis.visibleChunks}/${vis.totalChunks})`);
  const shVis = art.setFrustum(cam, true);
  assert.equal(shVis.visibleChunks, shVis.totalChunks);

  // LOD 切换
  for (const lod of [0, 1, 2]) {
    assert.equal(art.setLod(lod), lod);
    assert.equal(art.stats().lod, lod);
  }
  art.setLod(0);

  // 昼夜、天气、季节组合切换与 still 冻结
  for (const tod of ['day', 'dusk', 'night']) {
    for (const weather of ['clear', 'dry', 'sand', 'flood', 'plague', 'frost']) {
      for (const season of ['autumn', 'winter']) {
        art.setLighting(tod, weather, season);
        art.update(1.25, 16, { still: false });
      }
    }
  }
  art.setLighting('night', 'sand', 'winter');
  art.update(2.5, 16, { still: true });
  const weatherMesh = art.group.children.find(ch => ch.isInstancedMesh && ch.geometry?.type === 'BoxGeometry');
  assert(weatherMesh && weatherMesh.visible === false, 'Weather mesh must be hidden when still=true');
  assert(lights.sun.intensity < 0.5, 'Night lighting should dim sun intensity');
  art.dispose();
}

// 5. 验证 makeScaffoldGroup 在 progress = 0.2, 0.6, 0.95 严格遵守占地包络
for (const progress of [0.2, 0.6, 0.95]) {
  const items = [
    { x: -12, z: -6, w: 1, d: 1, progress },
    { x: 0, z: 0, w: 3, d: 3, progress },
    { x: 8, z: 4, w: 5, d: 3, progress },
    { x: -4, z: 10, w: 7, d: 5, progress }
  ];
  const sc = countyVariantArt.makeScaffoldGroup(T, items);
  verifyCourseGroup(sc.group, `scaffold-${progress}`);
  // 逐项单独验证严格边界
  for (const it of items) {
    const singleSc = countyVariantArt.makeScaffoldGroup(T, [it]);
    singleSc.group.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(singleSc.group);
    const e = 1e-4;
    assert(box.min.x >= it.x - it.w / 2 - e && box.max.x <= it.x + it.w / 2 + e, `scaffold x overflow at p=${progress}`);
    assert(box.min.z >= it.z - it.d / 2 - e && box.max.z <= it.z + it.d / 2 + e, `scaffold z overflow at p=${progress}`);
    assert(box.min.y >= -e && box.max.y > 0.4, `scaffold y invalid at p=${progress}`);
    singleSc.update(0.75);
    singleSc.dispose();
  }
  sc.update(1.5);
  sc.dispose();
}

// 6. 验证 makeCaravanGroup 驼队与粮车更新与清理
{
  const cv = countyVariantArt.makeCaravanGroup(T);
  const res = cv.update(1.2, [
    { x: 0, z: 0, angle: Math.PI / 2, kind: 'camel', count: 3 },
    { x: 6, z: 4, angle: 0, kind: 'grain', count: 2 },
    { x: -8, z: -2, dx: 1, dz: 1, kind: 'cart', count: 1 }
  ]);
  assert.equal(res.camels, 3);
  assert.equal(res.carts, 3);
  assert.equal(res.banners, 1);
  verifyCourseGroup(cv.group, 'caravan');
  const empty = cv.update(2.0, []);
  assert.equal(empty.camels, 0);
  assert.equal(empty.carts, 0);
  cv.dispose();
}

// 7. 验证 variantFor 确定性及 houseProps / shopProps / farmProps / treeProps 边界包络
{
  const seen = new Set();
  for (let x = -20; x <= 20; x += 3) {
    for (let z = -20; z <= 20; z += 3) {
      const v1 = countyVariantArt.variantFor('house', x, z);
      const v2 = countyVariantArt.variantFor('house', x, z);
      assert.equal(v1, v2, 'variantFor must be deterministic');
      assert(v1 === 0 || v1 === 1 || v1 === 2);
      seen.add(v1);
    }
  }
  assert.equal(seen.size, 3, 'variantFor must emit all 3 variants');

  function checkHelperBounds(fn, look, w, d, label) {
    const pts = [];
    const recBox = (x, y, z, bw, bh, bd) => {
      pts.push([x - bw / 2, y - bh / 2, z - bd / 2], [x + bw / 2, y + bh / 2, z + bd / 2]);
    };
    const mockCtx = {
      box: (_c, x, y, z, bw, bh, bd) => recBox(x, y, z, bw, bh, bd),
      ball: (_c, x, y, z, bw, bh, bd = bw) => recBox(x, y, z, bw, bh, bd),
      cylinder: (_c, x, y, z, bw, bh, bd = bw) => recBox(x, y, z, bw, bh, bd),
      beam: (_c, a, b, r = 0.05) => {
        const horiz = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const vy = horiz > Math.abs(b[1] - a[1]) ? r : 0;
        recBox(a[0], a[1], a[2], r, vy, r);
        recBox(b[0], b[1], b[2], r, vy, r);
      },
      panel: (_c, x, y, z, pw, ph) => recBox(x, y, z, pw, ph, 0.02),
      urn: (x, y, z, s) => recBox(x, y + s * 0.5, z, s * 0.85, s, s * 0.85)
    };
    fn(mockCtx, look);
    assert(pts.length > 0, `${label}: emitted no geometry`);
    const e = 1e-4;
    for (const [px, py, pz] of pts) {
      assert(px >= -w / 2 - e && px <= w / 2 + e, `${label}: x=${px} outside [${-w / 2},${w / 2}]`);
      assert(pz >= -d / 2 - e && pz <= d / 2 + e, `${label}: z=${pz} outside [${-d / 2},${d / 2}]`);
      assert(py >= -e, `${label}: y=${py} < 0`);
    }
  }

  for (const v of [0, 1, 2]) {
    checkHelperBounds(countyVariantArt.houseProps, { variant: v }, 3, 3, `houseProps-${v}`);
    checkHelperBounds(countyVariantArt.shopProps, { variant: v }, 5, 3, `shopProps-${v}`);
    checkHelperBounds(countyVariantArt.farmProps, { variant: v }, 5, 3, `farmProps-${v}`);
    checkHelperBounds(countyVariantArt.treeProps, v, 1, 1, `treeProps-${v}`);
  }
}

// 8. 验证 draw2D Canvas2D 辅助函数
{
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, arc: noop, fill: noop, stroke: noop, fillRect: noop, translate: noop,
    fillText: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop })
  };
  const cam = { screen: (x, z) => [x + 100, z + 100] };
  const layout = CountyMap.generate({ biome: 'frontier', size: 'compact', seed: 7 });
  const tint = countyVariantArt.draw2D.biomeTint('frontier', 'autumn', 'dusk');
  assert(tint.paper && tint.water && tint.todOverlay);
  countyVariantArt.draw2D.drawElevationBand(ctx, cam, layout, layout.bounds);
  countyVariantArt.draw2D.drawBeacon(ctx, [100, 100], 10, true);
  countyVariantArt.draw2D.drawScaffold(ctx, [120, 120], 3, 3, 0.5, 10);
  countyVariantArt.draw2D.drawWeather(ctx, 800, 600, 'sand', 'autumn', 1.2, false);
  countyVariantArt.draw2D.drawNightWash(ctx, 800, 600, 'night', [{ x: 100, y: 100, r: 24 }]);
  countyVariantArt.draw2D.drawCamelCart(ctx, 200, 200, 1.2, 'camel', '驼队');
  countyVariantArt.draw2D.drawCamelCart(ctx, 260, 200, 1.2, 'grain', '粮车');
}

console.log('county-art.cjs: ALL CHECKS PASSED');
console.log('Biome stats:', JSON.stringify(summary));
