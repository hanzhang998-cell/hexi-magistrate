'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const srcPath = path.join(__dirname, '../public/county/county-map.js');
const srcText = fs.readFileSync(srcPath, 'utf8');

// 离线资源合规检查（与 tests/pc-assets.cjs 完全一致，包括注释）
assert(
  !/(?:@import\s|\burl\(\s*["']?(?!data:|#)[^)]*\)|\b(?:fetch|import)\s*\(|new\s+(?:XMLHttpRequest|WebSocket|Audio|Image)\b)/.test(srcText),
  'county-map.js 不得包含外部网络、动态导入或非内联资源引用'
);

require(srcPath);
const CM = globalThis.CountyMap;
assert(CM, '必须导出 globalThis.CountyMap');

const REQUIRED_EXPORTS = [
  'biomes', 'biomeById', 'sizes', 'normalizeConfig',
  'generate', 'checkConnectivity', 'drawPreview', 'indexMarks'
];
for (const key of REQUIRED_EXPORTS) assert(key in CM, '缺少导出: ' + key);

// 1. 六大地貌与三种尺寸元数据检查
const expectedBiomes = ['oasis', 'gobi', 'foothill', 'valley', 'frontier', 'steppe'];
assert.equal(CM.biomes.length, 6);
assert.deepEqual(CM.biomes.map(b => b.id), expectedBiomes);
for (const b of CM.biomes) {
  assert.equal(CM.biomeById[b.id], b);
  assert(b.name && b.desc && b.trait);
  for (const k of ['defense', 'wood', 'stone', 'water', 'pasture', 'sandRisk', 'floodRisk']) {
    assert(Number.isFinite(b.bonus[k]), b.id + ' 缺少加成 ' + k);
  }
  for (const k of ['base', 'low', 'high', 'cliff', 'water', 'bank', 'grass', 'tree']) {
    assert.match(b.palette[k], /^#[0-9a-f]{6}$/i, b.id + ' 调色无效 ' + k);
  }
}

assert.deepEqual(CM.sizes.compact,  { id: 'compact',  name: '紧凑县境', halfX: 56, halfZ: 45, w: 113, d: 91 });
assert.deepEqual(CM.sizes.standard, { id: 'standard', name: '标准县境', halfX: 68, halfZ: 55, w: 137, d: 111 });
assert.deepEqual(CM.sizes.vast,     { id: 'vast',     name: '广袤县境', halfX: 84, halfZ: 68, w: 169, d: 137 });

// 2. 配置规范化与非法配置拒绝
assert.deepEqual(CM.normalizeConfig(), { biome: 'oasis', size: 'standard', seed: 1731, walled: false });
assert.deepEqual(CM.normalizeConfig(null), { biome: 'oasis', size: 'standard', seed: 1731, walled: false });
assert.deepEqual(CM.normalizeConfig({}), { biome: 'oasis', size: 'standard', seed: 1731, walled: false });
assert.deepEqual(
  CM.normalizeConfig({ biome: 'frontier', size: 'vast', seed: 999999, walled: true }),
  { biome: 'frontier', size: 'vast', seed: 999999, walled: true }
);
for (const bad of [
  'oasis',
  [],
  { biome: 'jungle' },
  { biome: 1 },
  { size: 'huge' },
  { size: '' },
  { seed: 0 },
  { seed: 1000000 },
  { seed: 12.5 },
  { seed: NaN },
  { seed: '1731' },
  { walled: 'true' },
  { walled: 1 }
]) {
  assert.throws(() => CM.normalizeConfig(bad), '应拒绝非法配置: ' + JSON.stringify(bad));
}

// 3. 确定性、清障编号不变性、walled 与 unwalled 对比
const SIGHT_KEYS = [
  'gate', 'city', 'court', 'market', 'temple', 'inn', 'garrison', 'stores',
  'east', 'mill', 'village', 'west', 'south', 'plot', 'field', 'ford',
  'plain', 'steppe', 'grove', 'all'
];

function serializeLayout(layout) {
  return JSON.stringify({
    config: layout.config,
    marks: layout.marks,
    fords: layout.fords,
    villages: layout.villages,
    fields: layout.fields,
    estates: layout.estates,
    exits: layout.exits,
    floodCoast: layout.floodCoast,
    sights: layout.sights,
    views: layout.views,
    stats: layout.stats
  });
}

{
  const a = CM.generate({ biome: 'oasis', size: 'standard', seed: 1731, walled: false });
  const b = CM.generate({ biome: 'oasis', size: 'standard', seed: 1731, walled: false });
  assert.equal(serializeLayout(a), serializeLayout(b), '相同参数必须字节级一致');

  const diff = CM.generate({ biome: 'oasis', size: 'standard', seed: 1732, walled: false });
  assert.notEqual(serializeLayout(a), serializeLayout(diff), '不同图号须产生不同布局');

  // 验证 cleared ID 不影响其他地物抽样与编号
  const resources = a.marks.filter(m => m.kind === 'tree' || m.kind === 'rock' || m.kind === 'ruin');
  assert(resources.length > 20);
  const pickIds = [resources[0].id, resources[Math.floor(resources.length / 2)].id, resources.at(-1).id];
  const clearedLayout = CM.generate({ biome: 'oasis', size: 'standard', seed: 1731, walled: false }, pickIds);
  const expectedMarks = a.marks.filter(m => !m.id || !pickIds.includes(m.id));
  assert.deepEqual(clearedLayout.marks, expectedMarks, '清理指定 ID 不得改变其余地物或编号');
  assert(CM.checkConnectivity(clearedLayout), '清理后路网仍应连通');

  // 验证 walled=false 无墙无门，walled=true 有四门城垣且连通
  assert.equal(a.marks.filter(m => m.kind === 'wall' || m.kind === 'gate').length, 0);
  const w = CM.generate({ biome: 'oasis', size: 'standard', seed: 1731, walled: true });
  assert.equal(w.marks.filter(m => m.kind === 'gate').length, 4);
  assert(w.marks.filter(m => m.kind === 'wall').length >= 8);
  assert(w.marks.some(m => m.kind === 'yamen'));
  assert(w.marks.some(m => m.kind === 'shop'));
  assert(w.marks.some(m => m.kind === 'house'));
  assert(w.marks.some(m => m.kind === 'inn'));
  assert(w.marks.some(m => m.kind === 'temple'));
  assert(w.marks.some(m => m.kind === 'store'));
  assert(w.marks.some(m => m.kind === 'camp'));
  assert(CM.checkConnectivity(w), '筑城开局四门与路网必须连通');

  // 验证核心平地 heightAt === 0
  assert.equal(a.heightAt(0, 0), 0);
  assert.equal(w.heightAt(0, 0), 0);
}

// 4. 大规模遍历测试：6 地貌 × 3 尺寸 × 10 图号 = 180 张（外加 18 张筑城图，共 198 张）
const seeds = [1, 1731, 9999, 123456, 999999, 42, 777, 20250, 88888, 543210];
const totals = Object.fromEntries(expectedBiomes.map(id => [id, {
  count: 0, ponds: 0, rocks: 0, trees: 0, pastures: 0, pastureArea: 0,
  beacons: 0, ruins: 0, tier34: 0, tier1: 0, riverWidthSum: 0
}]));

const BUILDING_KINDS = new Set([
  'yamen', 'house', 'hut', 'tent', 'shop', 'stall', 'inn',
  'temple', 'store', 'camp', 'well', 'mill', 'field', 'pasture', 'pond'
]);

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
let totalMaps = 0;
let maxMs = 0;
const tStart = performance.now();

function checkCanalIrrigation(layout) {
  const { halfX, halfZ, w, d } = layout.bounds;
  const at = layout.at;
  const idx = (x, z) => (z + halfZ) * w + (x + halfX);
  const visited = new Uint8Array(w * d);
  const q = [];
  for (const m of layout.marks) {
    if (m.kind === 'canal') {
      const touchesRiver = DIRS.some(([dx, dz]) => at(m.x + dx, m.z + dz)?.kind === 'river');
      if (touchesRiver && !visited[idx(m.x, m.z)]) {
        visited[idx(m.x, m.z)] = 1;
        q.push(m.x, m.z);
      }
    }
  }
  const wateredFields = new Set();
  for (let head = 0; head < q.length; head += 2) {
    const cx = q[head];
    const cz = q[head + 1];
    for (const [dx, dz] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < -halfX || nx > halfX || nz < -halfZ || nz > halfZ) continue;
      const m = at(nx, nz);
      if (!m) continue;
      if ((m.kind === 'canal' || m.kind === 'bridge') && !visited[idx(nx, nz)]) {
        // 检查桥下是否保留引水渠
        const hasCanal = m.kind === 'canal' || layout.marks.some(c => c.kind === 'canal' && c.x === nx && c.z === nz);
        if (hasCanal) {
          visited[idx(nx, nz)] = 1;
          q.push(nx, nz);
        }
      } else if (m.kind === 'field') {
        wateredFields.add(m.fieldId);
      }
    }
  }
  return wateredFields;
}

for (const biomeId of expectedBiomes) {
  for (const sizeId of ['compact', 'standard', 'vast']) {
    for (const seed of seeds) {
      const t0 = performance.now();
      const layout = CM.generate({ biome: biomeId, size: sizeId, seed, walled: false });
      const dt = performance.now() - t0;
      if (dt > maxMs) maxMs = dt;
      totalMaps++;

      const tag = `${biomeId}/${sizeId}#${seed}`;
      const { halfX, halfZ } = layout.bounds;

      // 连通性检查
      assert(CM.checkConnectivity(layout), tag + ' 路网未全连通');

      // 主河道远离县城中心至少 18 格
      for (let z = -halfZ; z <= halfZ; z += 5) {
        assert(Math.abs(layout.riverX(z)) >= 18, tag + ' 河道过近城心');
      }

      // 渡口 >= 2 且在河面上
      assert(layout.fords.length >= 2, tag + ' 渡口不足 2 处');
      for (const fd of layout.fords) {
        assert.equal(layout.at(fd.x, fd.z)?.kind, 'river', tag + ' 渡口须位于河道上');
      }

      // 三村检查
      assert.equal(layout.villages.length, 3, tag + ' 须有三座村庄');
      assert.deepEqual(
        layout.villages.map(v => v.id).sort(),
        ['bridge', 'spring', 'willow'],
        tag + ' 村名ID须精确匹配'
      );

      // 17 块灌田精确映射检查
      const fields = layout.marks.filter(m => m.kind === 'field');
      assert.equal(fields.length, 17, tag + ' 灌田必须正好 17 块');
      const fIds = fields.map(f => f.fieldId).sort((a, b) => a - b);
      assert.deepEqual(fIds, Array.from({ length: 17 }, (_, i) => i + 1), tag + ' 田号须为 1..17');
      for (const f of fields) {
        const expectedArea = f.fieldId <= 4 ? 'willow' : f.fieldId <= 8 ? 'bridge' : 'other';
        assert.equal(f.area, expectedArea, tag + ' 田号分区错误 #' + f.fieldId);
      }

      // 验证引水支渠将全部 17 块田连至主河
      const watered = checkCanalIrrigation(layout);
      assert.equal(watered.size, 17, tag + ' 支渠灌溉未连满 17 块田，仅连通 ' + watered.size);

      // 汛区多边形有效且位于界内
      assert(layout.floodCoast.length >= 8, tag + ' floodCoast 点数不足');
      for (const [fx, fz] of layout.floodCoast) {
        assert(Math.abs(fx) <= halfX && Math.abs(fz) <= halfZ, tag + ' floodCoast 越界');
      }

      // 关键建筑、无城墙检查、唯一正整数资源 ID、整数坐标与奇数尺寸、零河/崖重叠
      assert.equal(layout.marks.filter(m => m.kind === 'wall' || m.kind === 'gate').length, 0, tag + ' 默认开局不应有城墙');
      assert(layout.marks.some(m => m.kind === 'mill'), tag + ' 缺少水磨');
      assert(layout.marks.some(m => m.kind === 'bridge'), tag + ' 缺少桥梁');

      const seenResIds = new Set();
      for (const m of layout.marks) {
        assert(Number.isInteger(m.x) && Number.isInteger(m.z), tag + ' 坐标须为整数: ' + m.kind);
        assert(Number.isInteger(m.w) && Number.isInteger(m.d) && m.w >= 1 && m.d >= 1 && m.w % 2 === 1 && m.d % 2 === 1,
          tag + ' 地物尺寸须为正奇数: ' + JSON.stringify(m));
        if (m.kind === 'tree' || m.kind === 'rock' || m.kind === 'ruin') {
          assert(Number.isSafeInteger(m.id) && m.id > 0 && !seenResIds.has(m.id), tag + ' 资源 ID 非法或重复');
          seenResIds.add(m.id);
        } else {
          assert.equal(m.id, undefined, tag + ' 非资源地物不应含 id: ' + m.kind);
        }
        if (BUILDING_KINDS.has(m.kind)) {
          const x0 = m.x - (m.w - 1) / 2;
          const z0 = m.z - (m.d - 1) / 2;
          for (let z = z0; z < z0 + m.d; z++) {
            for (let x = x0; x < x0 + m.w; x++) {
              assert(Math.abs(x) <= halfX && Math.abs(z) <= halfZ, tag + ' 建筑越界');
              const t = layout.tierAt(x, z);
              assert(t !== 0 && t !== 4, tag + ' 建筑落入河道或险崖: ' + m.kind + ' @ ' + x + ',' + z);
            }
          }
        }
      }

      // 24 块初始田契互不重叠且坡度合法
      assert.equal(layout.estates.length, 24, tag + ' 初始田契必须正好 24 块');
      const estateSet = new Set();
      for (const [ek, ex, ez, ew, ed] of layout.estates) {
        assert(['family', 'trade', 'estate', 'army', 'temple'].includes(ek), tag + ' 田契类型无效');
        assert(layout.slopeOk(ex, ez, ew, ed), tag + ' 田契坡度或边界非法');
        const x0 = ex - (ew - 1) / 2;
        const z0 = ez - (ed - 1) / 2;
        for (let z = z0; z < z0 + ed; z++) {
          for (let x = x0; x < x0 + ew; x++) {
            const k = z * 1000 + x;
            assert(!estateSet.has(k), tag + ' 初始田契发生重叠');
            estateSet.add(k);
          }
        }
      }

      // sights 与 views 完整检查
      assert.deepEqual(Object.keys(layout.sights).sort(), [...SIGHT_KEYS].sort(), tag + ' sights 键集不匹配');
      assert.equal(layout.views.length, 8, tag + ' 须有 8 个近赏视角');
      assert.equal(layout.at(layout.sights.ford[1], layout.sights.ford[2])?.kind, 'river', tag + ' ford 地标须指向河面');
      assert.equal(layout.at(layout.sights.east[1], layout.sights.east[2])?.kind, 'bridge', tag + ' east 地标须指向主桥');
      assert.equal(layout.at(layout.sights.mill[1], layout.sights.mill[2])?.kind, 'mill', tag + ' mill 地标须指向水磨');

      // slopeOk 与 heightAt 基本校验
      assert.equal(layout.slopeOk(halfX + 5, 0, 3, 3), false, tag + ' 越界坡度应判 false');
      assert.equal(layout.slopeOk(Math.round(layout.riverX(0)), 0, 1, 1), false, tag + ' 河道坡度应判 false');
      assert.equal(layout.heightAt(0, 0), 0, tag + ' 中心高程应贴合 y=0');
      assert(layout.elevation(Math.round(layout.riverX(0)), 0) < 0, tag + ' 河床高程应为负值');

      // 累计地貌特征统计
      const st = totals[biomeId];
      st.count++;
      st.ponds += layout.stats.ponds;
      st.rocks += layout.stats.rocks;
      st.trees += layout.stats.trees;
      st.pastures += layout.stats.pastures;
      st.pastureArea += layout.stats.pastureArea;
      st.beacons += layout.stats.beacons;
      st.ruins += layout.stats.ruins;
      st.tier34 += layout.stats.tiers[3] + layout.stats.tiers[4];
      st.tier1 += layout.stats.tiers[1];
      st.riverWidthSum += layout.riverWidthAt(0);
    }

    // 每种地貌 × 每种尺寸再验证 1 张筑城开局
    const walled = CM.generate({ biome: biomeId, size: sizeId, seed: 1731, walled: true });
    totalMaps++;
    assert(CM.checkConnectivity(walled), `${biomeId}/${sizeId}#1731(walled) 路网未全连通`);
    assert.equal(walled.marks.filter(m => m.kind === 'gate').length, 4);
    for (const wm of walled.marks.filter(m => m.kind === 'wall' || m.kind === 'gate')) {
      assert(Number.isInteger(wm.x) && Number.isInteger(wm.z) && wm.w % 2 === 1 && wm.d % 2 === 1);
    }
  }
}

const totalMs = performance.now() - tStart;
const avgMs = totalMs / totalMaps;

// 5. 六大地貌统计差异化断言
const avg = (b, k) => totals[b][k] / totals[b].count;
assert(avg('oasis', 'ponds') > avg('gobi', 'ponds') * 5, '绿洲池塘须显著多于戈壁');
assert(avg('oasis', 'trees') > avg('gobi', 'trees') * 3, '绿洲林木须显著多于戈壁');
assert(avg('gobi', 'rocks') > avg('oasis', 'rocks') * 3, '戈壁砾石须显著多于绿洲');
assert(avg('steppe', 'pastures') > avg('gobi', 'pastures') * 2, '草原牧场数量须显著多于戈壁');
assert(avg('steppe', 'pastureArea') > avg('gobi', 'pastureArea') * 3, '草原牧场面积须显著大于戈壁');
assert(avg('foothill', 'tier34') > avg('gobi', 'tier34') * 3, '山麓高台山脊须显著多于戈壁');
assert(avg('frontier', 'beacons') >= 4, '边塞须有古烽燧群');
assert(avg('frontier', 'ruins') > avg('oasis', 'ruins') * 2, '边塞废址须显著多于绿洲');
assert(avg('valley', 'riverWidthSum') > avg('gobi', 'riverWidthSum'), '河谷主河须更宽阔');
assert(avg('valley', 'tier1') > avg('gobi', 'tier1') * 2, '河谷低滩冲积平原须显著多于戈壁');

// 6. drawPreview 四模式烟雾测试（模拟 Canvas 2D Context）
const stubCtx = () => {
  const ops = { fillRect: 0, fillText: 0, stroke: 0, arc: 0 };
  const grad = { addColorStop() {} };
  return {
    ops,
    save() {}, restore() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, clip() {},
    setLineDash() {}, strokeRect() {},
    createLinearGradient: () => grad,
    fillRect() { ops.fillRect++; },
    fillText() { ops.fillText++; },
    strokeText() {},
    stroke() { ops.stroke++; },
    fill() {},
    arc() { ops.arc++; }
  };
};
const previewSample = CM.generate({ biome: 'frontier', size: 'standard', seed: 1731, walled: false });
for (const mode of ['elevation', 'water', 'resources', 'roads']) {
  const ctx = stubCtx();
  const ok = CM.drawPreview({ width: 640, height: 480, getContext: () => ctx }, previewSample, mode);
  assert.equal(ok, true, 'drawPreview 应成功渲染模式 ' + mode);
  assert(ctx.ops.fillRect > 5000 && ctx.ops.fillText >= 4, 'drawPreview 应绘制地形与中文标注: ' + mode);
}

// 7. indexMarks 独立优先级验证
const customAt = CM.indexMarks([
  { kind: 'road', x: 0, z: 0, w: 5, d: 1, label: '路' },
  { kind: 'river', x: 0, z: 0, w: 1, d: 5, label: '河' },
  { kind: 'bridge', x: 0, z: 0, w: 3, d: 1, label: '桥' },
  { kind: 'wall', x: 5, z: 0, w: 1, d: 5, label: '墙' },
  { kind: 'gate', x: 5, z: 0, w: 1, d: 3, label: '门' }
], { halfX: 10, halfZ: 10, w: 21, d: 21 });
assert.equal(customAt(0, 0).kind, 'bridge');
assert.equal(customAt(0, 2).kind, 'river');
assert.equal(customAt(2, 0).kind, 'road');
assert.equal(customAt(5, 0).kind, 'gate');
assert.equal(customAt(5, 2).kind, 'wall');
assert.equal(customAt(0.5, 0), undefined);
assert.equal(customAt(99, 0), undefined);

console.log(`通过全部 ${totalMaps} 张全县舆图生成与校验（平均 ${avgMs.toFixed(1)} ms/张，最慢 ${maxMs.toFixed(1)} ms）。`);
for (const b of expectedBiomes) {
  const s = totals[b];
  console.log(
    `  ${CM.biomeById[b].name}(${b}): 塘=${avg(b,'ponds').toFixed(1)} 林=${avg(b,'trees').toFixed(0)} ` +
    `石=${avg(b,'rocks').toFixed(0)} 废=${avg(b,'ruins').toFixed(1)} 燧=${avg(b,'beacons').toFixed(1)} ` +
    `牧=${avg(b,'pastures').toFixed(1)}(${avg(b,'pastureArea').toFixed(0)}格) 高台山脊=${avg(b,'tier34').toFixed(0)}`
  );
}
