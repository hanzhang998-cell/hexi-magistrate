// 《河西守令》M4 县域实景分块绘景、六域地貌、变体构件、脚手架、商队及 2D 淡墨辅助。
// 遵循 E2 淡墨街巷审美与 course 材质契约：瓦面 course.y>0，夯土墙 course.y<0，其余为 0。
(function (root) {
  'use strict';

  const CHUNK_SIZE = 16;
  const PI = Math.PI;
  const TAU = PI * 2;
  const SIDES = [-1, 1];
  const COS_TAB = [1, 0, -1, 0];
  const SIN_TAB = [0, 1, 0, -1];
  const EPS = 1e-4;

  // E2 淡墨街巷共用色板（暖宣纸底、 muted 靛青水、灰青瓦、暖赭夯土、秋金胡杨、青灰垂柳、一点朱红）。
  const PAL = {
    ink: 0x483933,
    dark: 0x56463d,
    wood: 0x76513c,
    bark: 0x644536,
    oak: 0xa67449,
    pine: 0xc29560,
    tile: 0x555963,
    slate: 0x62656d,
    ash: 0xc9b498,
    stone: 0xb6a187,
    grit: 0x998067,
    clay: 0xd09f6c,
    ochre: 0xc4905b,
    pale: 0xe3c292,
    cream: 0xe8d0a8,
    lime: 0xe6dac2,
    paper: 0xf2e4c8,
    red: 0xa04530,
    vermilion: 0xb24e35,
    gold: 0xcfa04c,
    amber: 0xdcb35e,
    rope: 0xd1af72,
    teal: 0x4e7e7a,
    blue: 0x5c7d82,
    waterDeep: 0x598382,
    waterMid: 0x6d9994,
    waterEdge: 0x89aba0,
    glint: 0xe4ecd8,
    thatch: [0xb0864b, 0xa87e47, 0xbe9356, 0xc79b5b, 0xb88f50],
    rocks: [0x9f8772, 0xba9f86, 0xb19578, 0x8f7b6c, 0xa78c75],
    bricks: [0x7e7870, 0x706c66, 0x75716c, 0x857e76, 0x898074, 0x6d6864],
    poplar: [0xb38f44, 0xcba150, 0xc19645, 0xd8b45c, 0xb49f58],
    willow: [0x7e9270, 0x8da17b, 0x72866a, 0x9fa981, 0x6d7d64],
    tamarisk: [0x9f614c, 0x8e5441, 0xb17155, 0x7f684e, 0xa86f58],
    reed: [0x868a58, 0x797f50, 0xb19752, 0x969964],
    grass: [0xb29055, 0xc29e67, 0xbba465, 0x9b9e63],
    yardang: [0xc69663, 0xb58555, 0xd1a774, 0xa97b4f]
  };

  const BIOMES = {
    oasis: {
      ground: [0xdccaa2, 0xd2be94, 0xc5b88a, 0xbcb382],
      bank: 0xb7a078,
      cliff: 0x9d866b,
      ridge: [0x8c877c, 0x9e9584, 0xb4a790],
      ridgeHeight: 11,
      treeWeights: [0.35, 0.55, 0.10],
      paper2D: '#efe2c7',
      ground2D: '#d9c69c',
      water2D: '#6c9c95',
      hill2D: '#948e7d',
      wash2D: 'rgba(130, 152, 118, 0.08)'
    },
    gobi: {
      ground: [0xcfaf82, 0xc3a277, 0xb7966d, 0xc8a97e],
      bank: 0xb09068,
      cliff: 0x9d7a57,
      ridge: [0x9a7d63, 0xad8d6e, 0xc1a280],
      ridgeHeight: 8,
      treeWeights: [0.32, 0.05, 0.63],
      paper2D: '#eedec1',
      ground2D: '#cda97b',
      water2D: '#6b918d',
      hill2D: '#a5896b',
      wash2D: 'rgba(191, 146, 92, 0.10)'
    },
    foothill: {
      ground: [0xc8b28c, 0xb9a27f, 0xaa9476, 0xbcb08a],
      bank: 0xa28c70,
      cliff: 0x8a7868,
      ridge: [0x6e7377, 0x828483, 0xa29a8c],
      ridgeHeight: 20,
      treeWeights: [0.55, 0.25, 0.20],
      paper2D: '#ede2cb',
      ground2D: '#c3ad87',
      water2D: '#5f8b8b',
      hill2D: '#797c7e',
      wash2D: 'rgba(112, 122, 124, 0.09)'
    },
    valley: {
      ground: [0xd5c095, 0xc6b488, 0xccb88d, 0xbfb482],
      bank: 0xbda176,
      cliff: 0x9b8266,
      ridge: [0x82837f, 0x969186, 0xafa390],
      ridgeHeight: 13,
      treeWeights: [0.46, 0.42, 0.12],
      paper2D: '#f0e2c6',
      ground2D: '#d2bd92',
      water2D: '#64928f',
      hill2D: '#8a8981',
      wash2D: 'rgba(150, 148, 118, 0.07)'
    },
    frontier: {
      ground: [0xcbae82, 0xbea176, 0xb1926c, 0xc2a57a],
      bank: 0xa78965,
      cliff: 0x93755a,
      ridge: [0x7e736b, 0x948374, 0xad9881],
      ridgeHeight: 16,
      treeWeights: [0x42 / 0x64 > 0 ? 0.36 : 0.36, 0.06, 0.58],
      paper2D: '#ecdbc0',
      ground2D: '#c6a77b',
      water2D: '#638885',
      hill2D: '#8b7b6e',
      wash2D: 'rgba(168, 122, 82, 0.11)'
    },
    steppe: {
      ground: [0xcbc08f, 0xbab480, 0xc4b986, 0xb2ad78],
      bank: 0xb3a174,
      cliff: 0x938669,
      ridge: [0x8c8d7e, 0xa09d88, 0xb7b098],
      ridgeHeight: 10,
      treeWeights: [0.48, 0.24, 0.28],
      paper2D: '#f0e5c8',
      ground2D: '#c8bc8a',
      water2D: '#6c9690',
      hill2D: '#939282',
      wash2D: 'rgba(158, 158, 108, 0.09)'
    }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hash2(x, z, salt = 0) {
    const ix = Math.imul(Math.round(x * 8) | 0, 374761393);
    const iz = Math.imul(Math.round(z * 8) | 0, 668265263);
    const s = Math.imul(salt | 0, 2147483647);
    let h = (ix ^ iz ^ s) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  function makeRng(seed) {
    let s = (seed | 0) || 1337;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function pick(list, rng) {
    return list[Math.floor(rng() * list.length) % list.length];
  }

  function between(a, b, rng) {
    return a + (b - a) * rng();
  }

  function variantFor(tool, x, z) {
    let ts = 0;
    const str = String(tool || '');
    for (let i = 0; i < str.length; i++) {
      ts = (Math.imul(ts, 31) + str.charCodeAt(i)) >>> 0;
    }
    return hash2(x, z, ts) % 3;
  }

  // 预提取单位立方体、六棱柱和二十面体顶点，避免在分块构建内反复分配几何对象。
  function buildUnitPrimitives(T) {
    const extract = (geo) => {
      const ni = geo.index ? geo.toNonIndexed() : geo;
      const arr = new Float32Array(ni.attributes.position.array);
      if (ni !== geo) ni.dispose();
      geo.dispose();
      return arr;
    };
    return {
      cube: extract(new T.BoxGeometry(1, 1, 1)),
      pole: extract(new T.CylinderGeometry(0.5, 0.5, 1, 6)),
      orb: extract(new T.IcosahedronGeometry(0.5, 0))
    };
  }

  let cachedPrimitives = null;
  function getPrimitives(T) {
    if (!cachedPrimitives) cachedPrimitives = buildUnitPrimitives(T);
    return cachedPrimitives;
  }

  // 构建器：写入 position / color / course，严格跳过退化三角形并保持同三角形 course.y 同号。
  function makeBuilder(T, prims) {
    const pos = [];
    const rgb = [];
    const course = [];
    const color = new T.Color();
    const pose = new T.Object3D();
    const vA = new T.Vector3();
    const vB = new T.Vector3();
    const vC = new T.Vector3();
    const ab = new T.Vector3();
    const ac = new T.Vector3();
    const up = new T.Vector3(0, 1, 0);
    const axisV = new T.Vector3();

    let ox = 0, oy = 0, oz = 0, C = 1, S = 0;
    let clampBox = null;

    function resetTransform(x = 0, y = 0, z = 0, turn = 0, bounds = null) {
      ox = x;
      oy = y;
      oz = z;
      const t = ((turn % 4) + 4) % 4;
      C = COS_TAB[t];
      S = SIN_TAB[t];
      clampBox = bounds;
    }

    function tx(lx, ly, lz) {
      let wx = ox + lx * C + lz * S;
      let wy = oy + ly;
      let wz = oz + lz * C - lx * S;
      if (clampBox) {
        wx = clamp(wx, clampBox.minX, clampBox.maxX);
        wy = clamp(wy, clampBox.minY, clampBox.maxY);
        wz = clamp(wz, clampBox.minZ, clampBox.maxZ);
      }
      return [wx, wy, wz];
    }

    function emitTri(c, a, b, d, light = 1, ca = [0, 0], cb = [0, 0], cd = [0, 0]) {
      const pa = tx(a[0], a[1], a[2]);
      const pb = tx(b[0], b[1], b[2]);
      const pd = tx(d[0], d[1], d[2]);
      ab.set(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]);
      ac.set(pd[0] - pa[0], pd[1] - pa[1], pd[2] - pa[2]);
      ab.cross(ac);
      if (ab.lengthSq() < 1e-9) return;
      // 统一单个三角形的 course.y 符号，防止误跨屋瓦/夯土/普通材质边界。
      const sa = Math.sign(ca[1]);
      if (sa !== Math.sign(cb[1]) || sa !== Math.sign(cd[1])) {
        ca = [0, 0]; cb = [0, 0]; cd = [0, 0];
      } else if (sa === 0) {
        ca = [0, 0]; cb = [0, 0]; cd = [0, 0];
      }
      color.set(c).multiplyScalar(light);
      pos.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2], pd[0], pd[1], pd[2]);
      rgb.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
      course.push(ca[0], ca[1], cb[0], cb[1], cd[0], cd[1]);
    }

    function face(c, a, b, d, e, light = 1) {
      const ca = [a[3] || 0, a[4] || 0];
      const cb = [b[3] || 0, b[4] || 0];
      const cd = [d[3] || 0, d[4] || 0];
      if (e) {
        const ce = [e[3] || 0, e[4] || 0];
        emitTri(c, a, b, d, light, ca, cb, cd);
        emitTri(c, d, e, a, light, cd, ce, ca);
      } else {
        emitTri(c, a, b, d, light, ca, cb, cd);
      }
    }

    function panel(c, x, y, z, w, h) {
      const a = x - w / 2, b = x + w / 2, l = y - h / 2, r = y + h / 2;
      face(c, [a, l, z], [b, l, z], [b, r, z], [a, r, z]);
    }

    function slab(c, x, y, z, w, d) {
      const a = x - w / 2, b = x + w / 2, l = z - d / 2, r = z + d / 2;
      face(c, [a, y, l], [a, y, r], [b, y, r], [b, y, l]);
    }

    function prim(arr, c, x, y, z, w, h, d, axis, light = 1) {
      if (w < 1e-4 || h < 1e-4 || d < 1e-4) return;
      pose.position.set(x, y, z);
      pose.scale.set(w, h, d);
      if (axis) pose.quaternion.setFromUnitVectors(up, axis);
      else pose.quaternion.identity();
      pose.updateMatrix();
      const m = pose.matrix;
      color.set(c).multiplyScalar(light);
      for (let i = 0; i < arr.length; i += 9) {
        vA.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(m);
        vB.set(arr[i + 3], arr[i + 4], arr[i + 5]).applyMatrix4(m);
        vC.set(arr[i + 6], arr[i + 7], arr[i + 8]).applyMatrix4(m);
        const pa = tx(vA.x, vA.y, vA.z);
        const pb = tx(vB.x, vB.y, vB.z);
        const pd = tx(vC.x, vC.y, vC.z);
        ab.set(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]);
        ac.set(pd[0] - pa[0], pd[1] - pa[1], pd[2] - pa[2]);
        ab.cross(ac);
        if (ab.lengthSq() < 1e-9) continue;
        pos.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2], pd[0], pd[1], pd[2]);
        rgb.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
        course.push(0, 0, 0, 0, 0, 0);
      }
    }

    const box = (c, x, y, z, w, h, d, axis) => prim(prims.cube, c, x, y, z, w, h, d, axis);
    const ball = (c, x, y, z, w, h, d = w) => prim(prims.orb, c, x, y, z, w, h, d);
    const cylinder = (c, x, y, z, w, h, d = w, axis) => prim(prims.pole, c, x, y, z, w, h, d, axis);

    function beam(c, a, b, t) {
      axisV.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = axisV.length();
      if (len < 1e-4) return;
      axisV.multiplyScalar(1 / len);
      prim(prims.pole, c, (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5, t, len, t, axisV);
    }

    function adobe(c, x, z, w, d, base, top, taper = 0.03) {
      const corner = (u, v, y, k) => [x + u * (w / 2 - k), y, z + v * (d / 2 - k)];
      for (const i of SIDES) {
        for (const end of [true, false]) {
          const p = (s, y, k) => [...corner(end ? i : s, end ? s : i, y, k), s * (end ? d : w) * 0.5, -1 - y];
          face(c, p(-1, base, 0), p(1, base, 0), p(1, top, taper), p(-1, top, taper));
        }
      }
      slab(c, x, top, z, Math.max(0.02, w - 2 * taper), Math.max(0.02, d - 2 * taper));
    }

    function urn(x, y, z, s = 0.4) {
      ball(0xa6633e, x, y + 0.44 * s, z, 0.82 * s, 0.86 * s);
      cylinder(PAL.wood, x, y + 0.84 * s, z, 0.5 * s, 0.16 * s, 0.5 * s);
      cylinder(PAL.ink, x, y + 0.94 * s, z, 0.34 * s, 0.04 * s, 0.34 * s);
    }

    function lantern(x, y, z, r = 0.11) {
      beam(PAL.ink, [x, y + r * 0.9, z], [x, y + r * 2.2, z], 0.02);
      ball(PAL.red, x, y, z, r * 1.9, r * 2.5, r * 1.9);
      for (const k of SIDES) box(PAL.gold, x, y + k * r * 1.2, z, r * 0.9, r * 0.35, r * 0.9);
      box(PAL.red, x, y - r * 1.75, z, r * 0.34, r * 0.9, r * 0.34);
    }

    function pennant(x, y, z, h, dir, c) {
      beam(PAL.bark, [x, y, z], [x, y + h, z], 0.05);
      ball(PAL.gold, x, y + h, z, 0.09, 0.13);
      const p = (u, v) => [x + dir * 0.65 * u, y + h - 0.1 + 0.035 * Math.sin(u * 6) - v * (0.34 - 0.18 * u * u), z + 0.06 * Math.sin(u * 5)];
      for (let i = 0; i < 4; i++) {
        const a = i / 4, b = (i + 1) / 4;
        face(c, p(a, 0), p(b, 0), p(b, 0.88), p(a, 0.88), 1 + 0.08 * Math.sin(i));
        face(PAL.gold, p(a, 0.88), p(b, 0.88), p(b, 1), p(a, 1));
      }
    }

    function toGeometry() {
      if (!pos.length) return null;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
      geo.setAttribute('course', new T.Float32BufferAttribute(course, 2));
      geo.computeVertexNormals();
      return geo;
    }

    function clear() {
      pos.length = 0;
      rgb.length = 0;
      course.length = 0;
    }

    return {
      pos, rgb, course, resetTransform, face, panel, slab, box, ball, cylinder, beam, adobe, urn, lantern, pennant, toGeometry, clear,
      triangle: (c, a, b, d, light = 1) => emitTri(c, a, b, d, light),
      quad: (c, a, b, d, e, light = 1) => face(c, a, b, d, e, light),
      vertexCount: () => pos.length / 3,
      triangleCount: () => pos.length / 9
    };
  }

  // 标准化地形边界，兼容不同格式的 layout.bounds。
  function resolveBounds(layout) {
    const b = layout?.bounds;
    if (b) {
      if (Number.isFinite(b.minX) && Number.isFinite(b.maxX) && Number.isFinite(b.minZ) && Number.isFinite(b.maxZ)) {
        return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ };
      }
      if (Number.isFinite(b.left) && Number.isFinite(b.right) && Number.isFinite(b.top) && Number.isFinite(b.bottom)) {
        return { minX: b.left, maxX: b.right, minZ: b.top, maxZ: b.bottom };
      }
      if (Number.isFinite(b.halfX) && Number.isFinite(b.halfZ)) {
        return { minX: -b.halfX, maxX: b.halfX, minZ: -b.halfZ, maxZ: b.halfZ };
      }
      if (Number.isFinite(b.halfW) && Number.isFinite(b.halfD)) {
        return { minX: -b.halfW, maxX: b.halfW, minZ: -b.halfD, maxZ: b.halfD };
      }
      if (Number.isFinite(b.w) && Number.isFinite(b.d)) {
        return { minX: -b.w / 2, maxX: b.w / 2, minZ: -b.d / 2, maxZ: b.d / 2 };
      }
    }
    let minX = -32, maxX = 32, minZ = -28, maxZ = 28;
    const marks = Array.isArray(layout?.marks) ? layout.marks : [];
    if (marks.length) {
      minX = Infinity; maxX = -Infinity; minZ = Infinity; maxZ = -Infinity;
      for (const m of marks) {
        const hw = (m.w || 1) * 0.5, hd = (m.d || 1) * 0.5;
        minX = Math.min(minX, m.x - hw);
        maxX = Math.max(maxX, m.x + hw);
        minZ = Math.min(minZ, m.z - hd);
        maxZ = Math.max(maxZ, m.z + hd);
      }
      minX = Math.floor(minX - 8);
      maxX = Math.ceil(maxX + 8);
      minZ = Math.floor(minZ - 8);
      maxZ = Math.ceil(maxZ + 8);
    }
    return { minX, maxX, minZ, maxZ };
  }

  function chunkBoundsOf(cx, cz) {
    return {
      minX: cx * CHUNK_SIZE,
      maxX: (cx + 1) * CHUNK_SIZE,
      minZ: cz * CHUNK_SIZE,
      maxZ: (cz + 1) * CHUNK_SIZE
    };
  }

  // 2. 共享变体构件、脚手架、驼队粮车与 2D 淡墨绘图助手。
  function ctxPalette(ctx) {
    return {
      ink: ctx.ink ?? PAL.ink,
      dark: ctx.dark ?? PAL.dark,
      wood: ctx.wood ?? PAL.wood,
      oak: ctx.oak ?? PAL.oak,
      clay: ctx.clay ?? PAL.clay,
      pale: ctx.pale ?? PAL.pale,
      paper: ctx.paper ?? PAL.paper,
      teal: ctx.teal ?? PAL.teal,
      blue: ctx.blue ?? PAL.blue,
      red: ctx.red ?? PAL.red,
      brick: ctx.brick ?? PAL.red,
      amber: ctx.amber ?? PAL.amber,
      gold: ctx.gold ?? PAL.gold,
      stone: ctx.stone ?? PAL.stone,
      ash: ctx.ash ?? PAL.ash,
      rope: ctx.rope ?? PAL.rope,
      slate: ctx.slate ?? PAL.slate
    };
  }

  function drawUrn(ctx, c, x, y, z, s) {
    if (typeof ctx.urn === 'function') {
      ctx.urn(x, y, z, s);
      return;
    }
    ctx.ball(0xa3623d, x, y + 0.44 * s, z, 0.8 * s, 0.86 * s, 0.8 * s);
    if (typeof ctx.cylinder === 'function') {
      ctx.cylinder(c.wood, x, y + 0.84 * s, z, 0.48 * s, 0.14 * s, 0.48 * s);
    } else {
      ctx.box(c.wood, x, y + 0.84 * s, z, 0.46 * s, 0.14 * s, 0.46 * s);
    }
  }

  // 3 种民居变体：0=染布陶瓮院，1=棚架柴垛院，2=青竹石桌院（严格约束在 3×3 内）。
  function houseProps(ctx, look = {}) {
    if (!ctx || look?.vacant) return;
    const c = ctxPalette(ctx);
    const v = Number.isInteger(look.variant) ? ((look.variant % 3) + 3) % 3 : 0;
    const baseY = look.baseY || 0;
    if (v === 0) {
      for (const x of [-1.05, -0.52]) ctx.box(c.oak, x, baseY + 0.34, 1.16, 0.045, 0.68, 0.045);
      ctx.box(c.wood, -0.785, baseY + 0.64, 1.16, 0.68, 0.04, 0.04);
      for (const k of SIDES) {
        const x = -0.785 + k * 0.12;
        ctx.box(k < 0 ? c.teal : c.amber, x, baseY + 0.45, 1.16, 0.2, 0.38, 0.06);
        if (ctx.panel) ctx.panel(c.paper, x, baseY + 0.3, 1.195, 0.2, 0.03);
      }
      drawUrn(ctx, c, 0.86, baseY, 1.12, 0.34);
      drawUrn(ctx, c, 1.12, baseY, 1.02, 0.24);
    } else if (v === 1) {
      // 棚架柴垛院
      for (const x of [0.58, 1.18]) ctx.box(c.wood, x, baseY + 0.33, 1.06, 0.05, 0.66, 0.05);
      ctx.box(c.oak, 0.88, baseY + 0.67, 1.06, 0.72, 0.045, 0.42);
      for (let i = 0; i < 6; i++) {
        const row = Math.floor(i / 3), col = i % 3;
        ctx.beam(i % 2 ? c.wood : c.oak, [0.64, baseY + 0.09 + row * 0.13, 0.96 + col * 0.1], [1.14, baseY + 0.09 + row * 0.13, 0.96 + col * 0.1], 0.11);
      }
      ctx.ball(0xc49c66, -0.82, baseY + 0.15, 1.14, 0.32, 0.24, 0.32);
      drawUrn(ctx, c, -1.16, baseY, 1.02, 0.26);
    } else {
      // 青竹石桌院
      for (let i = 0; i < 3; i++) {
        const bx = -1.12 + i * 0.14, bz = 1.02 + (i % 2) * 0.16;
        const bh = 0.82 + i * 0.14;
        ctx.beam(PAL.willow[i % PAL.willow.length], [bx, baseY + 0.02, bz], [bx + (i - 1) * 0.05, baseY + bh, bz], 0.042);
        ctx.ball(PAL.willow[(i + 1) % PAL.willow.length], bx + (i - 1) * 0.05, baseY + bh + 0.06, bz, 0.22, 0.16, 0.2);
      }
      const ty = baseY + 0.26;
      if (ctx.cylinder) {
        ctx.cylinder(c.stone, 0.86, baseY + 0.12, 1.08, 0.18, 0.24, 0.18);
        ctx.cylinder(c.ash, 0.86, ty, 1.08, 0.44, 0.06, 0.44);
      } else {
        ctx.box(c.stone, 0.86, baseY + 0.12, 1.08, 0.18, 0.24, 0.18);
        ctx.box(c.ash, 0.86, ty, 1.08, 0.42, 0.06, 0.42);
      }
      for (const k of SIDES) ctx.box(c.stone, 0.86 + k * 0.31, baseY + 0.09, 1.08, 0.16, 0.18, 0.16);
      ctx.ball(c.teal, 0.86, ty + 0.07, 1.08, 0.11, 0.09, 0.11);
    }
  }

  // 3 种商铺变体：0=靛青茶瓷铺，1=赭红绸缎幌，2=酒坛粮袋肆（严格约束在 5×3 内）。
  function shopProps(ctx, look = {}) {
    if (!ctx) return;
    const c = ctxPalette(ctx);
    const v = Number.isInteger(look.variant) ? ((look.variant % 3) + 3) % 3 : 0;
    const baseY = look.baseY || 0;
    if (v === 0) {
      ctx.box(c.wood, -2.06, baseY + 0.72, 1.18, 0.045, 1.44, 0.045);
      ctx.box(c.teal, -1.86, baseY + 1.16, 1.18, 0.34, 0.48, 0.04);
      if (ctx.panel) ctx.panel(c.paper, -1.86, baseY + 1.16, 1.205, 0.22, 0.28);
      for (let i = 0; i < 3; i++) {
        ctx.ball(0xd9dfe0, 1.56 + i * 0.22, baseY + 0.42, 1.06, 0.17, 0.21, 0.17);
        ctx.box(c.blue, 1.56 + i * 0.22, baseY + 0.42, 1.15, 0.12, 0.04, 0.02);
      }
      ctx.box(c.oak, 1.78, baseY + 0.18, 1.06, 0.72, 0.26, 0.38);
    } else if (v === 1) {
      ctx.box(c.wood, 2.08, baseY + 0.78, 1.18, 0.048, 1.56, 0.048);
      ctx.box(c.red, 1.88, baseY + 1.22, 1.18, 0.36, 0.54, 0.04);
      if (ctx.panel) ctx.panel(c.amber, 1.88, baseY + 1.22, 1.205, 0.24, 0.06);
      const bolts = [c.teal, c.red, c.amber, c.blue];
      for (let i = 0; i < 4; i++) {
        ctx.beam(bolts[i], [-1.96, baseY + 0.14 + (i % 2) * 0.13, 0.96 + Math.floor(i / 2) * 0.18], [-1.36, baseY + 0.14 + (i % 2) * 0.13, 0.96 + Math.floor(i / 2) * 0.18], 0.13);
      }
      ctx.box(c.oak, -1.66, baseY + 0.05, 1.06, 0.74, 0.09, 0.46);
    } else {
      for (let i = 0; i < 3; i++) {
        const ax = -1.96 + i * 0.28;
        drawUrn(ctx, c, ax, baseY, 1.08, 0.34 - (i % 2) * 0.04);
        ctx.box(c.red, ax, baseY + 0.31 - (i % 2) * 0.04, 1.08, 0.16, 0.05, 0.16);
      }
      for (let i = 0; i < 3; i++) {
        const sx = 1.48 + (i % 2) * 0.34, sy = baseY + 0.15 + (i === 2 ? 0.2 : 0);
        ctx.ball(0xcfb588, sx, sy, 1.1, 0.34, 0.24, 0.28);
        ctx.box(c.rope, sx, sy, 1.1, 0.35, 0.03, 0.05);
      }
      ctx.box(c.wood, 2.1, baseY + 0.68, 1.18, 0.045, 1.36, 0.045);
      ctx.ball(0xd4963f, 1.94, baseY + 1.18, 1.18, 0.18, 0.24, 0.18);
    }
  }

  // 3 种农田变体：0=金麦田垄草人，1=青粟石闸田，2=豆畦草棚田（严格约束在 5×3 内）。
  function farmProps(ctx, look = {}) {
    if (!ctx) return;
    const c = ctxPalette(ctx);
    const v = Number.isInteger(look.variant) ? ((look.variant % 3) + 3) % 3 : 0;
    const baseY = look.baseY || 0;
    if (v === 0) {
      // 金麦麦垛与草人
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        ctx.box(i % 2 ? 0xc8a34b : 0xd5b259, i * 0.56, baseY + 0.18, 0, 0.36, 0.18, 2.15);
      }
      ctx.beam(c.wood, [0, baseY + 0.08, 0], [0, baseY + 0.96, 0], 0.065);
      ctx.beam(c.wood, [-0.38, baseY + 0.72, 0], [0.38, baseY + 0.72, 0], 0.05);
      ctx.box(0x889992, 0, baseY + 0.62, 0, 0.26, 0.28, 0.16);
      ctx.ball(0xd9be8a, 0, baseY + 0.9, 0, 0.18, 0.18, 0.18);
      ctx.box(0xd1ab60, 0, baseY + 1.0, 0, 0.44, 0.07, 0.44);
      ctx.ball(0xc9a056, 1.9, baseY + 0.2, 0.92, 0.36, 0.22, 0.36);
    } else if (v === 1) {
      // 青粟石闸田
      for (let i = -3; i <= 3; i++) {
        ctx.box(i % 2 ? 0x8ea062 : 0x9fb06f, i * 0.56, baseY + 0.16, -0.1, 0.34, 0.16, 2.0);
      }
      ctx.box(PAL.waterMid, 0, baseY + 0.09, 1.12, 4.3, 0.06, 0.28);
      for (const k of SIDES) ctx.box(c.stone, k * 0.3, baseY + 0.24, 1.12, 0.18, 0.34, 0.34);
      ctx.box(c.wood, 0, baseY + 0.28, 1.12, 0.44, 0.34, 0.06);
      ctx.box(c.oak, 0, baseY + 0.46, 1.12, 0.62, 0.06, 0.12);
    } else {
      // 豆畦草棚田
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.72;
        if (i === 2) continue;
        for (const z of [-0.7, 0, 0.7]) {
          ctx.beam(c.oak, [x - 0.18, baseY + 0.08, z], [x, baseY + 0.78, z], 0.032);
          ctx.beam(c.oak, [x + 0.18, baseY + 0.08, z], [x, baseY + 0.78, z], 0.032);
          ctx.ball(0x7d925b, x, baseY + 0.46, z, 0.3, 0.36, 0.28);
        }
      }
      for (const x of [1.22, 2.02]) for (const z of [-0.52, 0.52]) {
        ctx.box(c.wood, x, baseY + 0.44, z, 0.06, 0.84, 0.06);
      }
      ctx.box(0xbe9554, 1.62, baseY + 0.88, 0, 1.02, 0.1, 1.24);
      ctx.ball(0xc49c62, 1.62, baseY + 0.18, 0.1, 0.32, 0.22, 0.32);
    }
  }

  // 3 种树木变体：0=胡杨，1=垂柳，2=红柳丛（严格约束在 1×1 内）。
  function treeProps(ctx, variant = 0) {
    if (!ctx) return;
    const v = ((variant | 0) % 3 + 3) % 3;
    const baseY = 0;
    if (v === 0) {
      ctx.beam(PAL.bark, [0, baseY, 0], [0.04, baseY + 1.12, 0.02], 0.12);
      for (let i = 0; i < 6; i++) {
        const a = i * 2.15, r = 0.16;
        const x = Math.sin(a) * r, z = Math.cos(a) * r, y = baseY + 1.05 + i * 0.14;
        ctx.beam(PAL.wood, [0.02, y - 0.32, 0.01], [x, y, z], 0.04);
        ctx.ball(PAL.poplar[i % PAL.poplar.length], x, y + 0.08, z, 0.36, 0.34, 0.36);
      }
      ctx.ball(PAL.poplar[3], 0, baseY + 1.92, 0, 0.38, 0.32, 0.36);
    } else if (v === 1) {
      // 垂柳
      ctx.beam(PAL.bark, [0, baseY, 0], [0.08, baseY + 1.05, 0.04], 0.12);
      ctx.ball(PAL.willow[0], 0.04, baseY + 1.38, 0.02, 0.56, 0.42, 0.56);
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6;
        const x = Math.sin(a) * 0.28, z = Math.cos(a) * 0.28;
        ctx.beam(PAL.willow[i % PAL.willow.length], [x * 0.55, baseY + 1.36, z * 0.55], [x, baseY + 0.54, z], 0.065);
        ctx.ball(PAL.willow[(i + 1) % PAL.willow.length], x, baseY + 0.92, z, 0.19, 0.36, 0.19);
      }
    } else {
      // 红柳丛
      for (let i = 0; i < 5; i++) {
        const a = i * TAU / 5 + 0.3;
        const r = i === 0 ? 0.04 : 0.17;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        const h = 0.52 + (i % 3) * 0.14;
        ctx.beam(PAL.bark, [x * 0.3, baseY, z * 0.3], [x, baseY + h * 0.72, z], 0.045);
        ctx.ball(PAL.tamarisk[i % PAL.tamarisk.length], x, baseY + h * 0.78, z, 0.28, 0.26, 0.28);
      }
    }
  }

  // 在建工程脚手架：严格约束在每一项 {x, z, w, d} 范围内。
  function makeScaffoldGroup(T, items = []) {
    const group = new T.Group();
    group.name = '营造脚手架';
    const prims = getPrimitives(T);
    const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    let mesh = null;
    const flags = [];
    const flagGeo = new T.PlaneGeometry(0.32, 0.16);
    const flagMat = new T.MeshLambertMaterial({ color: PAL.red, side: T.DoubleSide });
    let activeItems = [];

    function build(list) {
      activeItems = Array.isArray(list) ? list : [];
      if (mesh) {
        group.remove(mesh);
        mesh.geometry.dispose();
        mesh = null;
      }
      for (const f of flags) group.remove(f.mesh);
      flags.length = 0;
      if (!activeItems.length) return;

      const b = makeBuilder(T, prims);
      for (let idx = 0; idx < activeItems.length; idx++) {
        const it = activeItems[idx];
        const w = Math.max(0.4, Number(it.w) || 1);
        const d = Math.max(0.4, Number(it.d) || 1);
        const x = Number(it.x) || 0;
        const z = Number(it.z) || 0;
        const baseY = Number(it.y) || 0;
        const p = clamp(Number(it.progress) || 0.2, 0.05, 1.0);
        const maxH = Math.max(0.9, Math.min(4.2, 0.65 + p * (Math.min(w, d) > 2 ? 2.6 : 1.4)));
        const pad = Math.min(0.08, Math.min(w, d) * 0.06);
        const bounds = {
          minX: x - w * 0.5 + EPS,
          maxX: x + w * 0.5 - EPS,
          minY: baseY,
          maxY: baseY + maxH + 0.5,
          minZ: z - d * 0.5 + EPS,
          maxZ: z + d * 0.5 - EPS
        };
        b.resetTransform(x, baseY, z, 0, bounds);

        const iw = w - pad * 2, id = d - pad * 2;
        const wallH = Math.max(0.14, p * Math.min(2.1, Math.min(w, d) > 2 ? 1.8 : 1.0));
        const innerW = Math.max(0.24, iw * 0.62);
        const innerD = Math.max(0.24, id * 0.62);

        // 夯土模板墙与正在攀升的土芯
        b.adobe(PAL.clay, 0, 0, innerW, innerD, 0, wallH, Math.min(0.05, innerW * 0.05));
        for (const k of SIDES) {
          b.box(PAL.oak, 0, wallH * 0.52, k * (innerD * 0.5 + 0.025), innerW + 0.06, Math.max(0.08, wallH * 0.45), 0.04);
          if (innerW > 0.6) b.box(PAL.wood, 0, wallH * 0.52, k * (innerD * 0.5 + 0.05), innerW + 0.08, 0.05, 0.03);
        }

        // 外围竹木脚手架
        const sx = iw * 0.46, sz = id * 0.46;
        const poleH = Math.max(0.55, wallH + 0.52);
        const levels = Math.max(1, Math.floor(poleH / 0.72));
        for (const kx of SIDES) {
          for (const kz of SIDES) {
            b.cylinder(PAL.pine, kx * sx, poleH * 0.5, kz * sz, 0.055, poleH, 0.055);
          }
        }
        for (let l = 1; l <= levels; l++) {
          const ly = (poleH - 0.14) * l / levels;
          for (const k of SIDES) {
            b.beam(PAL.oak, [-sx, ly, k * sz], [sx, ly, k * sz], 0.04);
            b.beam(PAL.oak, [k * sx, ly, -sz], [k * sx, ly, sz], 0.04);
          }
          if (l === levels && innerW > 0.5) {
            b.box(PAL.pine, 0, ly + 0.02, sz * 0.85, iw * 0.86, 0.035, Math.min(0.24, id * 0.2));
          }
        }
        if (levels >= 1 && sx > 0.25) {
          b.beam(PAL.pine, [-sx, 0.08, sz], [sx, poleH * 0.82, sz], 0.032);
        }

        // 物料堆（木料与石块）
        if (w >= 2 || d >= 2) {
          const mx = -sx * 0.55, mz = sz * 0.65;
          for (let j = 0; j < 3; j++) {
            b.beam(j % 2 ? PAL.wood : PAL.oak, [mx - 0.22, 0.06 + (j > 1 ? 0.09 : 0), mz - 0.06 + (j % 2) * 0.1], [mx + 0.22, 0.06 + (j > 1 ? 0.09 : 0), mz - 0.06 + (j % 2) * 0.1], 0.085);
          }
          b.box(PAL.stone, sx * 0.48, 0.08, mz, 0.26, 0.16, 0.22);
        }

        // 匠人小像（草帽 + 靛蓝/赭褐短褐）
        const workers = Math.max(1, Math.min(3, Math.floor((w + d) * 0.35)));
        for (let wi = 0; wi < workers; wi++) {
          const wx = clamp((wi - (workers - 1) * 0.5) * 0.55, -sx + 0.12, sx - 0.12);
          const wz = clamp(sz * 0.72, -sz + 0.12, sz - 0.12);
          const wy = wi === 0 && p > 0.55 ? wallH : 0;
          b.box(wi % 2 ? PAL.oak : PAL.blue, wx, wy + 0.16, wz, 0.14, 0.22, 0.11);
          b.ball(0xd4a57c, wx, wy + 0.32, wz, 0.11, 0.12, 0.11);
          b.box(PAL.rope, wx, wy + 0.39, wz, 0.22, 0.04, 0.22);
        }

        // 施工朱红小旗（随 update 轻拂）
        const fx = clamp(x + sx, bounds.minX + 0.17, bounds.maxX - 0.17);
        const fz = clamp(z - sz, bounds.minZ + 0.04, bounds.maxZ - 0.04);
        const fMesh = new T.Mesh(flagGeo, flagMat);
        fMesh.position.set(fx, baseY + poleH - 0.08, fz);
        group.add(fMesh);
        flags.push({ mesh: fMesh, baseX: fx, baseY: baseY + poleH - 0.08, phase: idx * 1.3 });
      }

      const geo = b.toGeometry();
      if (geo) {
        mesh = new T.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }

    build(items);

    return {
      group,
      sync: build,
      update(seconds = 0) {
        const t = Number(seconds) || 0;
        for (let i = 0; i < flags.length; i++) {
          const f = flags[i];
          f.mesh.rotation.y = Math.sin(t * 2.4 + f.phase) * 0.22;
        }
      },
      dispose() {
        if (mesh) {
          group.remove(mesh);
          mesh.geometry.dispose();
          mesh = null;
        }
        for (const f of flags) group.remove(f.mesh);
        flags.length = 0;
        flagGeo.dispose();
        flagMat.dispose();
        mat.dispose();
      }
    };
  }

  // 动态丝路驼队与粮车：绑定 routes/caravans 实时更新。
  function makeCaravanGroup(T) {
    const group = new T.Group();
    group.name = '丝路驼队与粮车';
    const prims = getPrimitives(T);
    const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });

    function makeCamelGeo() {
      const b = makeBuilder(T, prims);
      b.resetTransform(0, 0, 0, 0, null);
      const coat = 0xba8d5c, shade = 0x9b7146;
      // 躯干与双峰
      b.ball(coat, 0, 0.54, 0, 0.36, 0.34, 0.78);
      b.ball(shade, 0, 0.78, 0.14, 0.22, 0.24, 0.22);
      b.ball(shade, 0, 0.76, -0.16, 0.22, 0.22, 0.22);
      // 曲颈与驼首
      b.beam(coat, [0, 0.58, 0.34], [0, 0.86, 0.56], 0.15);
      b.ball(coat, 0, 0.9, 0.66, 0.15, 0.15, 0.26);
      b.ball(PAL.ink, 0, 0.87, 0.78, 0.08, 0.08, 0.08);
      // 四蹄
      for (const kx of SIDES) for (const kz of SIDES) {
        b.beam(coat, [kx * 0.12, 0.44, kz * 0.26], [kx * 0.12, 0.02, kz * 0.26], 0.075);
        b.box(PAL.ink, kx * 0.12, 0.03, kz * 0.26, 0.08, 0.06, 0.1);
      }
      // 靛青与赭红驮毯及两侧货囊
      b.box(PAL.teal, 0, 0.66, -0.01, 0.44, 0.09, 0.42);
      for (const k of SIDES) {
        b.box(0xd5b37c, k * 0.25, 0.58, -0.01, 0.16, 0.24, 0.38);
        b.box(PAL.red, k * 0.26, 0.58, -0.01, 0.17, 0.05, 0.14);
      }
      // 驼尾与小铜铃
      b.beam(shade, [0, 0.54, -0.38], [0, 0.34, -0.46], 0.045);
      b.ball(PAL.gold, 0, 0.72, 0.49, 0.06, 0.07, 0.06);
      return b.toGeometry();
    }

    function makeCartGeo() {
      const b = makeBuilder(T, prims);
      b.resetTransform(0, 0, 0, 0, null);
      // 车板与木栏
      b.box(PAL.wood, 0, 0.38, 0, 0.78, 0.09, 1.12);
      for (const k of SIDES) {
        b.box(PAL.oak, k * 0.36, 0.54, 0, 0.06, 0.24, 1.12);
        b.beam(PAL.wood, [k * 0.32, 0.38, 0.54], [k * 0.26, 0.34, 1.18], 0.055);
      }
      b.box(PAL.oak, 0, 0.54, -0.53, 0.78, 0.24, 0.06);
      // 两只大辐轮
      for (const k of SIDES) {
        const wx = k * 0.44;
        for (let i = 0; i < 8; i++) {
          const a0 = i * TAU / 8, a1 = (i + 1) * TAU / 8;
          b.beam(PAL.ink, [wx, 0.34 + 0.3 * Math.cos(a0), 0.3 * Math.sin(a0)], [wx, 0.34 + 0.3 * Math.cos(a1), 0.3 * Math.sin(a1)], 0.055);
          if (i % 2 === 0) b.beam(PAL.oak, [wx, 0.34, 0], [wx, 0.34 + 0.28 * Math.cos(a0), 0.28 * Math.sin(a0)], 0.036);
        }
        b.ball(PAL.ink, wx, 0.34, 0, 0.09, 0.09, 0.09);
      }
      // 堆满的粮袋与小旌旗
      b.ball(0xcfb57a, -0.1, 0.58, -0.16, 0.42, 0.28, 0.46);
      b.ball(0xd9c28a, 0.14, 0.56, 0.18, 0.38, 0.24, 0.44);
      b.ball(0xc6aa6f, 0.0, 0.74, -0.02, 0.36, 0.22, 0.42);
      b.beam(PAL.bark, [0.36, 0.54, -0.44], [0.36, 1.32, -0.44], 0.04);
      b.box(PAL.vermilion, 0.36, 1.18, -0.62, 0.03, 0.22, 0.34);
      return b.toGeometry();
    }

    const camelGeo = makeCamelGeo();
    const cartGeo = makeCartGeo();
    const bannerGeo = new T.BoxGeometry(0.03, 0.24, 0.32);
    const bannerMat = new T.MeshLambertMaterial({ color: PAL.red });

    const MAX_CAMELS = 48;
    const MAX_CARTS = 24;
    const MAX_BANNERS = 24;
    const camelMesh = new T.InstancedMesh(camelGeo, mat, MAX_CAMELS);
    const cartMesh = new T.InstancedMesh(cartGeo, mat, MAX_CARTS);
    const bannerMesh = new T.InstancedMesh(bannerGeo, bannerMat, MAX_BANNERS);
    camelMesh.castShadow = camelMesh.receiveShadow = true;
    cartMesh.castShadow = cartMesh.receiveShadow = true;
    camelMesh.count = 0;
    cartMesh.count = 0;
    bannerMesh.count = 0;
    camelMesh.visible = false;
    cartMesh.visible = false;
    bannerMesh.visible = false;
    group.add(camelMesh, cartMesh, bannerMesh);

    const pose = new T.Object3D();
    const tint = new T.Color();

    function update(seconds = 0, caravans = []) {
      const t = Number(seconds) || 0;
      let nc = 0, nt = 0, nb = 0;
      const list = Array.isArray(caravans) ? caravans : [];
      for (let i = 0; i < list.length; i++) {
        const cv = list[i];
        if (!cv) continue;
        const kind = String(cv.kind || 'camel').toLowerCase();
        const isCart = kind === 'cart' || kind === 'grain' || kind === 'wagon';
        const yaw = Number.isFinite(cv.angle) ? cv.angle : Number.isFinite(cv.yaw) ? cv.yaw :
          (Number.isFinite(cv.dx) || Number.isFinite(cv.dz)) ? Math.atan2(cv.dx || 0, cv.dz || 0) : 0;
        const sc = Number(cv.scale) || 1;
        const baseY = Number(cv.y) || 0;
        const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
        const count = Math.max(1, Math.min(isCart ? 2 : 4, Number(cv.count) || (isCart ? 1 : 2)));

        if (isCart) {
          for (let j = 0; j < count && nt < MAX_CARTS; j++) {
            const off = -j * 1.45 * sc;
            const bounce = Math.abs(Math.sin(t * 5.2 + i + j * 1.1)) * 0.025;
            pose.position.set((cv.x || 0) + dirX * off, baseY + bounce, (cv.z || 0) + dirZ * off);
            pose.rotation.set(0, yaw, Math.sin(t * 3.1 + j) * 0.02);
            pose.scale.setScalar(sc);
            pose.updateMatrix();
            cartMesh.setMatrixAt(nt, pose.matrix);
            cartMesh.setColorAt(nt, tint.setScalar(0.95 + 0.08 * ((i + j) % 2)));
            nt++;
          }
        } else {
          for (let j = 0; j < count && nc < MAX_CAMELS; j++) {
            const off = -j * 1.18 * sc;
            const bob = Math.abs(Math.sin(t * 3.4 + i * 0.9 + j * 1.3)) * 0.04;
            pose.position.set((cv.x || 0) + dirX * off, baseY + bob, (cv.z || 0) + dirZ * off);
            pose.rotation.set(0, yaw, Math.sin(t * 2.1 + j) * 0.03);
            pose.scale.setScalar(sc);
            pose.updateMatrix();
            camelMesh.setMatrixAt(nc, pose.matrix);
            camelMesh.setColorAt(nc, tint.setScalar(0.92 + 0.06 * ((j + i) % 3)));
            nc++;
            if (j === 0 && nb < MAX_BANNERS) {
              pose.position.set((cv.x || 0) + dirX * (off - 0.1), baseY + 1.32 * sc + bob, (cv.z || 0) + dirZ * (off - 0.1));
              pose.rotation.set(0, yaw + Math.sin(t * 2.8 + i) * 0.18, 0);
              pose.scale.setScalar(sc);
              pose.updateMatrix();
              bannerMesh.setMatrixAt(nb, pose.matrix);
              nb++;
            }
          }
        }
      }
      camelMesh.count = nc;
      camelMesh.visible = nc > 0;
      if (nc > 0) {
        camelMesh.instanceMatrix.needsUpdate = true;
        if (camelMesh.instanceColor) camelMesh.instanceColor.needsUpdate = true;
      }
      cartMesh.count = nt;
      cartMesh.visible = nt > 0;
      if (nt > 0) {
        cartMesh.instanceMatrix.needsUpdate = true;
        if (cartMesh.instanceColor) cartMesh.instanceColor.needsUpdate = true;
      }
      bannerMesh.count = nb;
      bannerMesh.visible = nb > 0;
      if (nb > 0) bannerMesh.instanceMatrix.needsUpdate = true;
      return { camels: nc, carts: nt, banners: nb };
    }

    return {
      group,
      update,
      dispose() {
        group.remove(camelMesh, cartMesh, bannerMesh);
        camelGeo.dispose();
        cartGeo.dispose();
        bannerGeo.dispose();
        mat.dispose();
        bannerMat.dispose();
      }
    };
  }

  // 2D 纸本舆图淡墨辅助（供 illustration.js 调用）。
  const draw2D = {
    biomeTint(biomeId = 'valley', season = 'autumn', tod = 'day') {
      const b = BIOMES[biomeId] || BIOMES.valley;
      const seasonWash = {
        spring: 'rgba(130, 158, 108, 0.09)',
        summer: 'rgba(84, 130, 100, 0.09)',
        autumn: 'rgba(208, 154, 72, 0.10)',
        winter: 'rgba(218, 224, 228, 0.22)'
      }[season] || b.wash2D;
      const todOverlay = tod === 'night' ? 'rgba(34, 42, 62, 0.42)' :
        tod === 'dusk' ? 'rgba(182, 114, 68, 0.20)' : 'rgba(0, 0, 0, 0)';
      return {
        paper: b.paper2D,
        ground: b.ground2D,
        water: b.water2D,
        hill: b.hill2D,
        wash: seasonWash,
        todOverlay,
        alpha: tod === 'night' ? 0.42 : tod === 'dusk' ? 0.20 : 0.09
      };
    },

    drawElevationBand(ctx, cam, layout, bounds) {
      if (!ctx || !cam || !layout) return;
      const b = bounds || resolveBounds(layout);
      const tierFn = typeof layout.tierAt === 'function' ? layout.tierAt : (x, z) =>
        typeof layout.heightAt === 'function' ? Math.round(layout.heightAt(x, z) * 2) : 0;
      const step = Math.max(2, Math.round((b.maxX - b.minX) / 48));
      ctx.save();
      for (let z = b.minZ; z < b.maxZ; z += step) {
        for (let x = b.minX; x < b.maxX; x += step) {
          const t = tierFn(x, z);
          if (t <= 0) continue;
          const p0 = cam.screen(x, z, 0);
          const p1 = cam.screen(x + step, z, 0);
          const p2 = cam.screen(x + step, z + step, 0);
          const p3 = cam.screen(x, z + step, 0);
          ctx.fillStyle = t >= 2 ? 'rgba(116, 94, 72, 0.14)' : 'rgba(148, 124, 92, 0.09)';
          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]);
          ctx.lineTo(p1[0], p1[1]);
          ctx.lineTo(p2[0], p2[1]);
          ctx.lineTo(p3[0], p3[1]);
          ctx.closePath();
          ctx.fill();
          if (tierFn(x, z + step) < t || tierFn(x + step, z) < t) {
            ctx.strokeStyle = 'rgba(78, 62, 48, 0.22)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p3[0], p3[1]);
            ctx.lineTo(p2[0], p2[1]);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    },

    drawBeacon(ctx, p, scale = 1, detail = true) {
      if (!ctx || !p) return;
      const [x, y] = p;
      const s = Math.max(0.4, scale);
      ctx.save();
      ctx.fillStyle = '#c89b6b';
      ctx.strokeStyle = '#4f3e34';
      ctx.lineWidth = Math.max(0.8, s * 0.08);
      ctx.beginPath();
      ctx.moveTo(x - s * 0.72, y);
      ctx.lineTo(x + s * 0.72, y);
      ctx.lineTo(x + s * 0.44, y - s * 2.1);
      ctx.lineTo(x - s * 0.44, y - s * 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6d513e';
      ctx.fillRect(x - s * 0.52, y - s * 2.28, s * 1.04, s * 0.2);
      ctx.fillStyle = '#b44a32';
      ctx.fillRect(x - s * 0.16, y - s * 2.52, s * 0.32, s * 0.22);
      if (detail) {
        ctx.strokeStyle = 'rgba(92, 86, 80, 0.45)';
        ctx.lineWidth = Math.max(1.2, s * 0.24);
        ctx.beginPath();
        ctx.moveTo(x, y - s * 2.55);
        ctx.quadraticCurveTo(x + s * 0.55, y - s * 3.15, x + s * 0.18, y - s * 3.9);
        ctx.stroke();
      }
      ctx.restore();
    },

    drawScaffold(ctx, p, w = 3, d = 3, progress = 0.5, scale = 1) {
      if (!ctx || !p) return;
      const [x, y] = p;
      const pr = clamp(progress, 0.05, 1);
      const pw = Math.max(10, w * scale * 0.42);
      const ph = Math.max(8, (d * 0.28 + pr * 1.9) * scale * 0.5);
      ctx.save();
      ctx.fillStyle = 'rgba(202, 152, 98, 0.72)';
      ctx.fillRect(x - pw * 0.42, y - ph * pr, pw * 0.84, ph * pr);
      ctx.strokeStyle = '#7c573a';
      ctx.lineWidth = Math.max(1, scale * 0.08);
      for (const sx of [-pw * 0.5, 0, pw * 0.5]) {
        ctx.beginPath();
        ctx.moveTo(x + sx, y);
        ctx.lineTo(x + sx, y - ph - 4);
        ctx.stroke();
      }
      for (const ly of [0.35, 0.7, 1]) {
        ctx.beginPath();
        ctx.moveTo(x - pw * 0.52, y - ph * ly);
        ctx.lineTo(x + pw * 0.52, y - ph * ly);
        ctx.stroke();
      }
      ctx.fillStyle = '#a84730';
      ctx.fillRect(x + pw * 0.5, y - ph - 4, 8, 5);
      ctx.restore();
    },

    drawWeather(ctx, width, height, weather = 'clear', season = 'autumn', seconds = 0, still = false) {
      if (!ctx || still || width <= 0 || height <= 0) return;
      const mode = weather === 'clear' && season === 'winter' ? 'frost' : weather;
      if (mode === 'clear') return;
      const t = Number(seconds) || 0;
      ctx.save();
      if (mode === 'sand') {
        ctx.fillStyle = 'rgba(196, 146, 86, 0.14)';
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = 'rgba(182, 132, 74, 0.42)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 42; i++) {
          const sx = ((i * 197 + t * (260 + (i % 5) * 40)) % (width + 120)) - 60;
          const sy = (i * 89) % height;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 48 + (i % 4) * 14, sy + 6);
          ctx.stroke();
        }
      } else if (mode === 'flood') {
        ctx.fillStyle = 'rgba(84, 108, 118, 0.12)';
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = 'rgba(116, 148, 158, 0.42)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 64; i++) {
          const rx = ((i * 143 + t * 90) % (width + 60)) - 30;
          const ry = ((i * 97 + t * (340 + (i % 5) * 35)) % (height + 40)) - 20;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 8, ry + 22);
          ctx.stroke();
        }
      } else if (mode === 'frost') {
        ctx.fillStyle = 'rgba(220, 228, 232, 0.12)';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = 'rgba(246, 248, 246, 0.72)';
        for (let i = 0; i < 48; i++) {
          const fx = ((i * 179 + Math.sin(t + i) * 26) % width + width) % width;
          const fy = ((i * 113 + t * (28 + (i % 4) * 9)) % height + height) % height;
          ctx.beginPath();
          ctx.arc(fx, fy, 1.5 + (i % 3) * 0.7, 0, TAU);
          ctx.fill();
        }
      } else if (mode === 'plague') {
        ctx.fillStyle = 'rgba(130, 122, 102, 0.15)';
        ctx.fillRect(0, 0, width, height);
      } else if (mode === 'dry') {
        ctx.fillStyle = 'rgba(206, 174, 118, 0.08)';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    },

    drawNightWash(ctx, width, height, tod = 'day', lanterns = []) {
      if (!ctx || tod === 'day' || width <= 0 || height <= 0) return;
      ctx.save();
      ctx.fillStyle = tod === 'night' ? 'rgba(28, 36, 54, 0.44)' : 'rgba(182, 114, 68, 0.19)';
      ctx.fillRect(0, 0, width, height);
      if (Array.isArray(lanterns) && lanterns.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < lanterns.length; i++) {
          const l = lanterns[i];
          const r = (l.r || 26) * (tod === 'night' ? 1.2 : 0.85);
          const g = ctx.createRadialGradient(l.x, l.y, 1, l.x, l.y, r);
          g.addColorStop(0, tod === 'night' ? 'rgba(248, 194, 96, 0.42)' : 'rgba(246, 184, 88, 0.22)');
          g.addColorStop(1, 'rgba(248, 194, 96, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(l.x, l.y, r, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    },

    drawCamelCart(ctx, x, y, scale = 1, kind = 'camel', label = '') {
      if (!ctx) return;
      const s = Math.max(0.5, scale);
      ctx.save();
      ctx.translate(x, y);
      if (kind === 'cart' || kind === 'grain') {
        ctx.fillStyle = '#7d553b';
        ctx.fillRect(-8 * s, -6 * s, 16 * s, 5 * s);
        ctx.fillStyle = '#d4b472';
        ctx.beginPath();
        ctx.arc(0, -7 * s, 5 * s, PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#483933';
        ctx.lineWidth = Math.max(1, 1.3 * s);
        ctx.beginPath();
        ctx.arc(0, -1 * s, 3.6 * s, 0, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#b48755';
        ctx.fillRect(-7 * s, -7 * s, 13 * s, 5 * s);
        ctx.beginPath();
        ctx.arc(-3 * s, -8 * s, 2.8 * s, PI, 0);
        ctx.arc(2.5 * s, -8 * s, 2.8 * s, PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#483933';
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.beginPath();
        ctx.moveTo(6 * s, -5 * s);
        ctx.lineTo(10 * s, -10 * s);
        ctx.moveTo(-5 * s, -2 * s);
        ctx.lineTo(-5 * s, 3 * s);
        ctx.moveTo(3 * s, -2 * s);
        ctx.lineTo(3 * s, 3 * s);
        ctx.stroke();
        ctx.fillStyle = '#557b79';
        ctx.fillRect(-3.5 * s, -6.5 * s, 6 * s, 3.2 * s);
      }
      if (label) {
        ctx.font = `${Math.max(9, Math.round(9 * s))}px serif`;
        ctx.fillStyle = '#483933';
        ctx.textAlign = 'center';
        ctx.fillText(label, 0, -13 * s);
      }
      ctx.restore();
    }
  };

  // 1. 县域 3D 分块世界渲染器：makeCountyArt(T, layout, opts)
  function makeCountyArt(T, layout, opts = {}) {
    const prims = getPrimitives(T);
    const bounds = resolveBounds(layout);
    const cfg = layout?.config || {};
    const biomeId = BIOMES[cfg.biome] ? cfg.biome : 'valley';
    const biome = BIOMES[biomeId];
    const heightAt = typeof layout?.heightAt === 'function' ? (x, z) => Number(layout.heightAt(x, z)) || 0 : () => 0;
    const tierAt = typeof layout?.tierAt === 'function' ? (x, z) => Number(layout.tierAt(x, z)) || 0 : (x, z) => Math.round(heightAt(x, z) * 2);
    const baseMarks = Array.isArray(layout?.marks) ? layout.marks : [];
    const extraFords = Array.isArray(layout?.fords) ? layout.fords.map(f => ({ kind: 'ford', w: f.w || 3, d: f.d || 3, ...f })) : [];
    const extraBars = Array.isArray(layout?.riverBars) ? layout.riverBars.map(r => ({ kind: 'sandbar', w: r.w || 2, d: r.d || 3, ...r })) : [];
    const allMarks = extraFords.length || extraBars.length ? baseMarks.concat(extraFords, extraBars) : baseMarks;
    const extraResources = Array.isArray(layout?.resources) ? layout.resources : [];
    const worldSpanX = bounds.maxX - bounds.minX;
    const worldSpanZ = bounds.maxZ - bounds.minZ;
    // 大尺度舆图自动采用 2 格步长地形网格，兼顾梯田边缘锐利与重建速度。
    const terrainStep = worldSpanX * worldSpanZ > 48000 ? 2 : 1;

    let currentCleared = new Set(opts.cleared ?? layout?.cleared ?? []);
    let currentLod = 0;
    let currentTod = opts.tod || 'day';
    let currentWeather = opts.weather || 'clear';
    let currentSeason = opts.season || 'autumn';
    let disposed = false;
    let totalRebuilds = 0;
    let lastVisibleChunks = 0;

    const group = new T.Group();
    group.name = '县域分块实景';
    const useTown = typeof root.makeInkTown==='function' && typeof root.inkTownHandles==='function';

    const sharedMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const detailMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const borderMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const glintMat = new T.MeshBasicMaterial({ color: PAL.glint, transparent: true, opacity: 0.56, side: T.DoubleSide, depthWrite: false });
    const smokeMat = new T.MeshBasicMaterial({ color: 0xb9b0a2, transparent: true, opacity: 0.42, depthWrite: false });
    const weatherMat = new T.MeshBasicMaterial({ color: 0xd0a268, transparent: true, opacity: 0.48, side: T.DoubleSide, depthWrite: false });

    // 灯光点采用自定义 ShaderMaterial + gl_PointCoord，无外部图片资源。
    const lanternMat = new T.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uSize: { value: 18 },
        uColor: { value: new T.Color(0xf6ba60) }
      },
      vertexShader: `
        uniform float uSize;
        varying float vScale;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vScale = 1.0;
          gl_PointSize = uSize;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float wick = 1.0 - smoothstep(.03, .18, d);
          float a = (.72 * (1.0 - d) * (1.0 - d) + wick * .5) * uOpacity;
          gl_FragColor = vec4(mix(uColor, vec3(1.,.82,.44),wick), min(1.,a));
        }`,
      transparent: true,
      depthWrite: false
    });

    // 城镇合批和地形共用生命周期。资源清理只重建对应地块。
    let animateTown = null;
    const townGroup = new T.Group();
    if (useTown) {
      townGroup.name='灰瓦街巷';
      animateTown=root.makeInkTown(T,townGroup,layout,[...currentCleared]);
      if (opts.shade) townGroup.traverse(opts.shade);
      group.add(townGroup);
    }

    // 预处理水系、道路交叉口与城墙转角，供植物选型、石闸与灯笼定位使用。
    const waterCells = new Set();
    const canalCells = new Set();
    const roadCount = new Map();
    const wallCells = new Map();
    const cellKey = (x, z) => `${Math.round(x)},${Math.round(z)}`;
    // 道路只登记格心。原来给宽 1 的路两边各多算一格，直街上每格都成了路口。
    const riverRows = new Map();
    for (const m of allMarks) {
      if (!m || !['river','canal','pond','ford','road','wall'].includes(m.kind)) continue;
      const hw = ((m.w || 1) - 1) / 2, hd = ((m.d || 1) - 1) / 2;
      if (m.kind === 'river' && m.label === '祁连河') {
        const row = riverRows.get(m.z) || [Infinity,-Infinity];
        row[0] = Math.min(row[0],m.x-hw-.5);
        row[1] = Math.max(row[1],m.x+hw+.5);
        riverRows.set(m.z,row);
      }
      for (let z = Math.ceil(m.z-hd); z <= m.z+hd; z++) {
        for (let x = Math.ceil(m.x-hw); x <= m.x+hw; x++) {
          const k = cellKey(x,z);
          if (m.kind === 'road') roadCount.set(k, (roadCount.get(k)||0)+1);
          else if (m.kind === 'wall') wallCells.set(k, (wallCells.get(k)||0)+1);
          else {
            waterCells.add(k);
            if (m.kind === 'canal') canalCells.add(k);
          }
        }
      }
    }

    // 把沿河相邻两行共享的端点接成折线。偶数宽河段的两块水面也共用端点。
    function bankAt(z, side) {
      const i = Math.floor(z), f = z-i;
      const a = riverRows.get(i) || riverRows.get(i+1);
      const b = riverRows.get(i+1) || a;
      return a[side] + (b[side]-a[side])*f;
    }
    // 色标存放于负的 course.y 区间。以世界坐标取样，旋转与平移时纸纹、沙洲和石缝随地面。
    const earth = {oasis:0xe5cd9e,gobi:0xdebc90,foothill:0xe2c59f,valley:0xdecba1,frontier:0xdbb890,steppe:0xd3c494}[biomeId];
    function riverPoint(m,x,y,z) {
      const row = riverRows.get(m.z);
      if (row && m.label === '祁连河') {
        // 分块的切口保持直线，内侧接缝用相同的河宽比例插值。
        const u = (x-row[0])/(row[1]-row[0]);
        const left = bankAt(z,0), right = bankAt(z,1);
        x = left+(right-left)*u;
      }
      return [x,y,z,x,z-1024];
    }

    function nearWater(x, z) {
      const rx = Math.round(x), rz = Math.round(z);
      for (let dz = -3; dz <= 3; dz += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          if (waterCells.has(cellKey(rx + dx, rz + dz))) return true;
        }
      }
      return false;
    }

    // 划分 16×16 空间分块，登记每个分块内的地物与可清理资源 ID。
    const cxMin = Math.floor(bounds.minX / CHUNK_SIZE);
    const cxMax = Math.floor((bounds.maxX - 1e-6) / CHUNK_SIZE);
    const czMin = Math.floor(bounds.minZ / CHUNK_SIZE);
    const czMax = Math.floor((bounds.maxZ - 1e-6) / CHUNK_SIZE);

    const chunks = [];
    const chunkMap = new Map();
    const resourceIdToChunks = new Map();
    const cKey = (cx, cz) => `${cx},${cz}`;

    for (let cz = czMin; cz <= czMax; cz++) {
      for (let cx = cxMin; cx <= cxMax; cx++) {
        const key = cKey(cx, cz);
        const cb = chunkBoundsOf(cx, cz);
        const cg = new T.Group();
        cg.name = `chunk_${key}`;
        group.add(cg);
        const rec = {
          key, cx, cz,
          group: cg,
          worldRect: {
            minX: Math.max(bounds.minX, cb.minX),
            maxX: Math.min(bounds.maxX, cb.maxX),
            minZ: Math.max(bounds.minZ, cb.minZ),
            maxZ: Math.min(bounds.maxZ, cb.maxZ)
          },
          bounds: new T.Box3(
            new T.Vector3(cb.minX, 0, cb.minZ),
            new T.Vector3(cb.maxX, 4, cb.maxZ)
          ),
          marks: [],
          resources: [],
          resourceIds: new Set(),
          meshes: [],
          wheels: [],
          wheelGroups: [],
          glintData: [],
          smokeData: [],
          lanternData: [],
          triangles: 0,
          vertices: 0,
          rebuildCount: 0
        };
        chunks.push(rec);
        chunkMap.set(key, rec);
      }
    }

    function registerResourceId(id, key) {
      if (id == null) return;
      if (!resourceIdToChunks.has(id)) resourceIdToChunks.set(id, new Set());
      resourceIdToChunks.get(id).add(key);
    }

    const CLIPPABLE = new Set(['road', 'river', 'canal', 'sandbar', 'pasture', 'wall']);
    for (const m of allMarks) {
      if (!m) continue;
      const hw = (m.w || 1) * 0.5, hd = (m.d || 1) * 0.5;
      const spanLarge = Math.max(m.w || 1, m.d || 1) > 10 || CLIPPABLE.has(m.kind);
      if (spanLarge && CLIPPABLE.has(m.kind)) {
        const x0 = Math.floor((m.x - hw) / CHUNK_SIZE);
        const x1 = Math.floor((m.x + hw - 1e-6) / CHUNK_SIZE);
        const z0 = Math.floor((m.z - hd) / CHUNK_SIZE);
        const z1 = Math.floor((m.z + hd - 1e-6) / CHUNK_SIZE);
        for (let cz = z0; cz <= z1; cz++) {
          for (let cx = x0; cx <= x1; cx++) {
            const rec = chunkMap.get(cKey(cx, cz));
            if (!rec) continue;
            rec.marks.push(m);
            if (m.id != null) {
              rec.resourceIds.add(m.id);
              registerResourceId(m.id, rec.key);
            }
          }
        }
      } else {
        const cx = clamp(Math.floor(m.x / CHUNK_SIZE), cxMin, cxMax);
        const cz = clamp(Math.floor(m.z / CHUNK_SIZE), czMin, czMax);
        const rec = chunkMap.get(cKey(cx, cz));
        if (!rec) continue;
        rec.marks.push(m);
        if (m.id != null) {
          rec.resourceIds.add(m.id);
          registerResourceId(m.id, rec.key);
        }
      }
    }
    for (const r of extraResources) {
      if (!r) continue;
      const cx = clamp(Math.floor(r.x / CHUNK_SIZE), cxMin, cxMax);
      const cz = clamp(Math.floor(r.z / CHUNK_SIZE), czMin, czMax);
      const rec = chunkMap.get(cKey(cx, cz));
      if (!rec) continue;
      rec.resources.push(r);
      if (r.id != null) {
        rec.resourceIds.add(r.id);
        registerResourceId(r.id, rec.key);
      }
    }

    // 分块内部地物绘制（严格遵守占地包络与 course 契约）。
    function drawGrassRoof(b, rng, x, y, z, w, d, h, damaged) {
      const n = Math.max(4, Math.ceil(w / 0.34));
      const hole = Math.floor(n * between(0.25, 0.7, rng));
      const at = (k, u, t, off = 0) => [x + u * w * 0.5, y + h * (1 - t - 0.08 * Math.sin(PI * t)) + off, z + k * d * 0.5 * t];
      for (const k of SIDES) {
        for (let i = 0; i < n; i++) {
          const u = i * 2 / n - 1, v = (i + 1) * 2 / n - 1;
          const tear = damaged && k === 1 && i === hole;
          const end = tear ? 0.68 : between(0.95, 1.0, rng);
          const col = pick(PAL.thatch, rng);
          b.face(col, at(k, u, 0), at(k, v, 0), at(k, v, end), at(k, u, end), 1 + 0.05 * Math.sin(i * 2.1));
          const under = q => [q[0], q[1] - 0.06, q[2]];
          b.face(col, at(k, u, end), at(k, v, end), under(at(k, v, end)), under(at(k, u, end)), 0.72);
        }
        b.beam(PAL.oak, at(k, -0.96, 0, 0.04), at(k, 0.96, 0, 0.04), 0.09);
      }
    }

    function drawTileRoof(b, y, z, w, d, h, tone = PAL.tile) {
      const n = Math.max(4, Math.ceil(w / 0.36));
      const ridge = Math.max(0.06, w * 0.5 - d * 0.38);
      for (const k of SIDES) {
        for (const end of [false, true]) {
          const count = end ? 4 : n;
          const width = end ? d : w;
          const p = (u, t) => {
            const x = ridge + (w * 0.5 - ridge) * t;
            const rise = y + h * ((1 - t) ** 1.45 + 0.22 * t * t * u * u);
            return [end ? k * x : u * x, rise, z + (end ? u * t * d * 0.5 : k * t * d * 0.5), (1 + u) * width / 0.36, 1 + t * 4];
          };
          for (let i = 0; i < count; i++) {
            const l = i * 2 / count - 1, r = (i + 1) * 2 / count - 1;
            for (let j = 0; j < 2; j++) {
              const t0 = j / 2, t1 = (j + 1) / 2;
              if (end && j === 0) b.face(tone, p((l + r) * 0.5, 0), p(l, t1), p(r, t1));
              else b.face(tone, p(l, t0), p(r, t0), p(r, t1), p(l, t1), 0.96 + 0.06 * Math.cos(i * 3.1));
            }
          }
        }
      }
      b.box(PAL.ink, 0, y + h, z, 2 * ridge + 0.08, 0.09, 0.1);
    }

    function drawLattice(b, x, y, z, w, h, side) {
      b.box(PAL.bark, x, y, z, w, h, 0.06);
      b.panel(PAL.ink, x, y, z + side * 0.036, Math.max(0.05, w - 0.06), Math.max(0.05, h - 0.06));
      const n = Math.max(3, Math.floor(w / 0.14));
      for (let i = 0; i < n; i++) {
        b.panel(0xc69f6b, x + (0.5 + i - n * 0.5) * w / n, y, z + side * 0.04, w * 0.52 / n, h * 0.72);
      }
    }

    function drawBuildingHutOrYamen(b, rng, m, rec, office) {
      const mw = m.w || (office ? 5 : 3), md = m.d || 3;
      const w = office ? Math.min(mw - 0.65, 3.85) : Math.min(mw - 0.75, 2.05);
      const d = Math.min(md - 0.9, 1.48);
      const z = -0.22;
      const h = office ? 1.68 : 1.24;
      const f = z + d * 0.5;
      b.box(PAL.grit, 0, 0.1, z, w + 0.12, 0.2, d + 0.12);
      b.adobe(office ? PAL.pale : PAL.clay, 0, z, w, d, 0.16, h, 0.03);
      for (const k of SIDES) {
        const g = k * (w * 0.5 - 0.03);
        b.face(0xbf9467, [g, h - 0.03, z - d * 0.48], [g, h - 0.03, z + d * 0.48], [g, h + (office ? 0.64 : 0.52), z]);
        for (const v of SIDES) b.box(PAL.wood, g, h * 0.48, z + v * d * 0.48, 0.11, h * 0.94, 0.11);
      }
      if (office && (m.stage || 0) >= 2) {
        drawTileRoof(b, h + 0.02, z, w + 0.42, d + 0.42, 0.72);
      } else {
        drawGrassRoof(b, rng, 0, h + 0.02, z, w + 0.44, d + 0.4, office ? 0.7 : 0.56, !office);
      }
      const dw = office ? 0.82 : 0.56;
      b.box(PAL.ink, 0, h * 0.42, f + 0.01, dw, h * 0.82, 0.07);
      b.box(PAL.stone, 0, 0.09, f + 0.18, dw + 0.18, 0.12, 0.3);
      drawLattice(b, -w * 0.28, h * 0.56, f, Math.min(0.55, w * 0.22), 0.36, 1);
      drawLattice(b, w * 0.28, h * 0.56, f, Math.min(0.55, w * 0.22), 0.36, 1);
      if (office) {
        for (const k of SIDES) b.lantern(k * (dw * 0.75 + 0.12), h * 0.78, f + 0.22, 0.1);
        b.pennant(-w * 0.5 - 0.12, 0.02, f + 0.36, 2.2, 1, PAL.red);
        b.urn(-w * 0.36, 0, f + 0.34, 0.42);
        rec.lanternData.push([m.x, heightAt(m.x, m.z) + h * 0.78, m.z]);
      } else {
        houseProps(b, { variant: variantFor('house', m.x, m.z) });
        if (rng() > 0.35) rec.lanternData.push([m.x, heightAt(m.x, m.z) + h * 0.65, m.z]);
      }
    }

    function drawStall(b, rng, m, rec) {
      const w = Math.min((m.w || 3) - 0.45, 2.3);
      const d = Math.min((m.d || 3) - 0.75, 1.65);
      const v = variantFor('shop', m.x, m.z);
      const awningColor = v === 1 ? [0xa4513b, 0xbc6a46] : [0x5d827e, 0x6f938d];
      for (const k of SIDES) for (const j of SIDES) {
        b.box(PAL.wood, k * w * 0.44, 0.76, j * d * 0.42, 0.085, 1.52, 0.085);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6 - 0.5) * w, r = ((i + 1) / 6 - 0.5) * w;
        b.face(awningColor[i % 2], [a, 1.56, -d * 0.46], [r, 1.56, -d * 0.46], [r, 1.32, d * 0.48], [a, 1.32, d * 0.48]);
      }
      b.box(PAL.oak, 0, 0.58, d * 0.2, w * 0.88, 0.1, d * 0.42);
      b.box(PAL.wood, 0, 0.28, d * 0.2, w * 0.82, 0.5, d * 0.34);
      for (let i = -1; i <= 1; i++) b.urn(i * w * 0.26, 0.63, d * 0.2, 0.24 + (i === 0 ? 0.04 : 0));
      b.lantern(w * 0.38, 1.12, d * 0.42, 0.09);
      rec.lanternData.push([m.x, heightAt(m.x, m.z) + 1.12, m.z]);
    }

    function drawTent(b, rng, m) {
      const r = Math.min((m.w || 3) - 0.4, (m.d || 3) - 0.4, 2.2) * 0.46;
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a0 = i * TAU / n, a1 = (i + 1) * TAU / n;
        const p0 = [Math.sin(a0) * r, 0.02, Math.cos(a0) * r];
        const p1 = [Math.sin(a1) * r, 0.02, Math.cos(a1) * r];
        const t0 = [Math.sin(a0) * r * 0.96, 0.88, Math.cos(a0) * r * 0.96];
        const t1 = [Math.sin(a1) * r * 0.96, 0.88, Math.cos(a1) * r * 0.96];
        const wallC = i % 2 ? 0xd9c298 : 0xcab083;
        b.face(wallC, p0, p1, t1, t0);
        b.face(i % 2 ? 0xe1caa0 : 0xceb286, t0, t1, [0, 1.48, 0]);
        if (i % 3 === 0) b.face(PAL.red, [p0[0], 0.68, p0[2]], [p1[0], 0.68, p1[2]], [p1[0], 0.8, p1[2]], [p0[0], 0.8, p0[2]]);
      }
      b.cylinder(PAL.wood, 0, 1.5, 0, 0.24, 0.1, 0.24);
      b.box(PAL.bark, 0, 0.4, r * 0.97, 0.42, 0.72, 0.06);
      b.urn(-r * 0.78, 0, r * 0.72, 0.28);
    }

    function drawWell(b) {
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a0 = i * TAU / n, a1 = (i + 1) * TAU / n;
        const p = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
        b.face(PAL.waterDeep, [0, 0.28, 0], p(a0, 0.54, 0.28), p(a1, 0.54, 0.28));
        b.face(PAL.rocks[i % PAL.rocks.length], p(a0, 0.82, 0), p(a1, 0.82, 0), p(a1, 0.76, 0.58), p(a0, 0.76, 0.58));
        b.face(PAL.stone, p(a0, 0.76, 0.58), p(a1, 0.76, 0.58), p(a1, 0.52, 0.58), p(a0, 0.52, 0.58));
      }
      for (const k of SIDES) {
        b.box(PAL.wood, k * 0.84, 0.76, 0, 0.12, 1.52, 0.12);
        b.beam(PAL.oak, [k * 1.08, 0.04, 0.25], [k * 0.84, 1.04, 0], 0.075);
      }
      b.beam(PAL.bark, [-1.05, 1.32, 0], [1.05, 1.32, 0], 0.14);
      b.beam(PAL.rope, [0, 1.32, 0.08], [0, 0.36, 0.08], 0.032);
      b.urn(-0.85, 0, 0.78, 0.36);
    }

    function drawRuin(b, rng, m) {
      const span = Math.min((m.w || 3) - 0.5, 2.3);
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * (span / 5);
        const h = between(0.45, 1.15, rng);
        b.adobe(PAL.clay, x, -span * 0.34, span / 5 - 0.02, 0.32, 0, h, 0.02);
      }
      for (let i = 0; i < 3; i++) {
        b.adobe(i % 2 ? PAL.pale : PAL.clay, -span * 0.42, -span * 0.2 + i * 0.36, 0.3, 0.32, 0, 0.95 - i * 0.18, 0.02);
      }
      b.beam(PAL.bark, [-span * 0.4, 0.92, -span * 0.3], [span * 0.34, 0.1, span * 0.32], 0.11);
      for (let i = 0; i < 5; i++) {
        b.box(pick([PAL.clay, PAL.grit, PAL.pale], rng), between(-0.6, 0.7, rng), 0.08, between(-0.2, 0.6, rng), 0.26, 0.16, 0.2);
      }
    }

    function drawBeacon(b, m, rec) {
      const w = Math.min(m.w || 3, 3.2), d = Math.min(m.d || 3, 3.2);
      const baseW = Math.min(w, d) * 0.78;
      // 烽燧夯土台身（course.y < 0）
      b.adobe(PAL.ochre, 0, 0, baseW, baseW, 0, 2.4, baseW * 0.19);
      b.adobe(PAL.pale, 0, 0, baseW * 0.64, baseW * 0.64, 2.4, 3.65, baseW * 0.07);
      // 顶垛与烽火盆
      const topW = baseW * 0.56;
      for (const k of SIDES) {
        b.box(PAL.grit, k * (topW * 0.46), 3.79, 0, 0.14, 0.26, topW);
        b.box(PAL.grit, 0, 3.79, k * (topW * 0.46), topW, 0.26, 0.14);
      }
      b.box(PAL.ink, 0, 3.78, 0, 0.56, 0.2, 0.56);
      b.ball(PAL.vermilion, 0, 3.94, 0, 0.38, 0.24, 0.38);
      b.ball(PAL.amber, 0, 4.02, 0, 0.22, 0.18, 0.22);
      b.beam(PAL.wood, [baseW * 0.48, 0.04, 0], [topW * 0.52, 3.6, 0], 0.07);
      b.pennant(topW * 0.42, 3.65, topW * 0.42, 1.3, 1, PAL.red);
      const by = heightAt(m.x, m.z);
      rec.smokeData.push([m.x, by + 4.15, m.z]);
      rec.lanternData.push([m.x, by + 4.05, m.z]);
    }

    function drawYardang(b, rng, m) {
      const w = Math.min(m.w || 3, 4.8), d = Math.min(m.d || 2, 3.2);
      const tiers = 3 + Math.floor(rng() * 2);
      let cy = 0;
      for (let i = 0; i < tiers; i++) {
        const s = 1 - i * 0.19;
        const h = between(0.32, 0.58, rng);
        const shiftX = (rng() - 0.5) * 0.18 * w;
        b.adobe(PAL.yardang[i % PAL.yardang.length], shiftX, 0, w * s * 0.85, d * s * 0.78, cy, cy + h, 0.04);
        cy += h;
      }
    }

    function drawBridge(b, m) {
      const w = m.w || 1, d = m.d || 3;
      const alongX = w > d;
      const span = alongX ? w : d;
      const deckW = alongX ? d : w;
      const halfDeck = Math.max(0.45, deckW * 0.48);
      const planks = Math.max(3, Math.ceil(span / 0.34));
      // 桥面通行净空完全留出，只在两侧加矮栏杆。
      for (let i = 0; i < planks; i++) {
        const t = -span * 0.5 + (i + 0.5) * span / planks;
        const c = i % 2 ? 0x9c724e : 0xb5885e;
        if (alongX) b.box(c, t, 0.16, 0, span / planks - 0.02, 0.09, deckW * 0.96);
        else b.box(c, 0, 0.16, t, deckW * 0.96, 0.09, span / planks - 0.02);
      }
      for (const k of SIDES) {
        if (alongX) {
          b.box(PAL.wood, 0, 0.62, k * halfDeck, span, 0.065, 0.07);
          for (const p of [-span * 0.46, 0, span * 0.46]) b.box(PAL.bark, p, 0.4, k * halfDeck, 0.09, 0.56, 0.09);
        } else {
          b.box(PAL.wood, k * halfDeck, 0.62, 0, 0.07, 0.065, span);
          for (const p of [-span * 0.46, 0, span * 0.46]) b.box(PAL.bark, k * halfDeck, 0.4, p, 0.09, 0.56, 0.09);
        }
      }
    }

    function drawMill(b, m, rec) {
      const w = Math.min((m.w || 4) - 0.5, 2.8);
      const d = Math.min((m.d || 3) - 0.5, 2.0);
      b.box(PAL.stone, 0, 0.12, 0, w + 0.16, 0.24, d + 0.16);
      b.adobe(PAL.clay, -0.22, 0, w * 0.78, d * 0.86, 0.22, 1.55, 0.03);
      drawTileRoof(b, 1.58, 0, w * 0.94, d * 1.02, 0.68);
      b.box(PAL.ink, -0.22, 0.62, d * 0.43, 0.52, 0.82, 0.08);
      rec.lanternData.push([m.x, heightAt(m.x, m.z) + 1.25, m.z]);

      // 独立转动水车几何
      const wheelGroup = new T.Group();
      const mw = m.w || 3, md = m.d || 3;
      const wheelR = Math.min(0.52, md * 0.42);
      const wx = m.x + Math.min(w * 0.42, mw * 0.5 - 0.22);
      const wy = heightAt(m.x, m.z) + Math.max(0.56, wheelR + 0.08);
      const wz = m.z;
      wheelGroup.position.set(wx, wy, wz);
      const wb = makeBuilder(T, prims);
      wb.resetTransform(0, 0, 0, 0, null);
      for (const s of SIDES) {
        for (let i = 0; i < 8; i++) {
          const a0 = i * TAU / 8, a1 = (i + 1) * TAU / 8;
          wb.beam(PAL.wood, [s * 0.1, wheelR * Math.cos(a0), wheelR * Math.sin(a0)], [s * 0.1, wheelR * Math.cos(a1), wheelR * Math.sin(a1)], 0.05);
          wb.beam(PAL.oak, [s * 0.1, 0, 0], [s * 0.1, (wheelR - 0.02) * Math.cos(a0), (wheelR - 0.02) * Math.sin(a0)], 0.036);
          if (s === 1) {
            wb.box(PAL.bark, 0, (wheelR + 0.02) * Math.cos(a0), (wheelR + 0.02) * Math.sin(a0), 0.22, 0.055, 0.11);
          }
        }
      }
      wb.beam(PAL.ink, [-0.18, 0, 0], [0.18, 0, 0], 0.09);
      const wg = wb.toGeometry();
      if (wg) {
        const wm = new T.Mesh(wg, sharedMat);
        wm.castShadow = wm.receiveShadow = true;
        wheelGroup.add(wm);
        rec.group.add(wheelGroup);
        rec.wheelGroups.push(wheelGroup);
        rec.meshes.push(wm);
        rec.wheels.push({ mesh: wheelGroup, speed: 1.15 + (hash2(m.x, m.z, 7) % 5) * 0.12 });
      }
    }

    function drawWallSegment(b, x0, z0, x1, z1, stage, isCorner) {
      const level = stage || 2;
      const dx = x1 - x0, dz = z1 - z0;
      const alongX = Math.abs(dx) >= Math.abs(dz);
      const len = alongX ? dx : dz;
      if (len < 0.05) return;
      const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
      const y = heightAt(cx, cz);
      b.resetTransform(cx, y, cz, alongX ? 0 : 1, {
        minX: x0 - EPS, maxX: x1 + EPS, minY: y, maxY: y + 5.5, minZ: z0 - EPS, maxZ: z1 + EPS
      });
      if (level === 1) {
        // 木栅
        const n = Math.max(1, Math.ceil(len / 0.28));
        const r = Math.min(0.11, len / n * 0.46);
        for (let i = 0; i < n; i++) {
          const u = -len * 0.5 + (i + 0.5) * len / n;
          const h = 1.05 + (hash2(cx + u, cz, 19) % 5) * 0.05;
          b.cylinder(i % 2 ? PAL.wood : PAL.oak, u, h * 0.5, 0, r * 2, h, r * 2);
        }
        b.box(PAL.bark, 0, 0.32, 0, len, 0.11, 0.22);
        b.box(PAL.bark, 0, 0.86, 0, len, 0.11, 0.22);
      } else {
        const brick = level >= 3;
        const h = brick ? 3.05 : 2.05;
        b.box(PAL.grit, 0, 0.15, 0, len, 0.3, 0.96);
        b.adobe(brick ? PAL.slate : PAL.clay, 0, 0, len, 0.92, 0.28, h, 0.05);
        b.box(brick ? 0xaba298 : PAL.pale, 0, h + 0.06, 0, len, 0.1, 0.92);
        const count = Math.max(1, Math.round(len / (brick ? 0.9 : 1.05)));
        const gap = len / count;
        for (let i = 0; i < count; i++) {
          const u = -len * 0.5 + (i + 0.5) * gap;
          if (brick) {
            b.box(PAL.bricks[i % PAL.bricks.length], u, h + 0.32, 0, gap * 0.62, 0.42, 0.62);
            b.box(PAL.tile, u, h + 0.55, 0, gap * 0.66, 0.08, 0.66);
          } else {
            b.adobe(PAL.pale, u, 0, gap * 0.6, 0.62, h + 0.1, h + 0.44, 0.03);
          }
        }
      }
      if (isCorner && level >= 2) {
        const brick = level >= 3;
        const th = brick ? 3.45 : 2.45;
        b.adobe(brick ? PAL.slate : PAL.clay, 0, 0, 0.94, 0.94, 0, th, 0.02);
        if (brick) drawTileRoof(b, th + 0.02, 0, 0.96, 0.96, 0.56);
      }
    }

    function drawGate(b, m, rec) {
      const stage = m.stage || 2;
      const brick = stage >= 3;
      const w = Math.max(m.w || 5, m.d || 5);
      const d = Math.min(m.w || 1, m.d || 1);
      const halfOpen = Math.min(1.58, w * 0.34);
      const pierW = Math.max(0.45, (w - halfOpen * 2) * 0.5);
      if (stage === 1) {
        for (const k of SIDES) {
          b.cylinder(PAL.bark, k * (halfOpen + 0.18), 1.2, 0, 0.22, 2.4, 0.22);
          b.box(PAL.wood, k * (halfOpen + pierW * 0.5), 0.72, 0, pierW, 1.44, Math.min(d, 0.52));
        }
        b.box(PAL.oak, 0, 2.38, 0, w - 0.1, 0.18, Math.min(d, 0.56));
        b.pennant(-halfOpen - 0.12, 2.35, 0, 1.25, 1, PAL.red);
        return;
      }
      const h = brick ? 3.25 : 2.35;
      for (const k of SIDES) {
        const px = k * (halfOpen + pierW * 0.5);
        b.adobe(brick ? PAL.slate : PAL.clay, px, 0, pierW, Math.min(d, 0.92), 0, h, 0.03);
        b.box(brick ? PAL.red : PAL.wood, k * (halfOpen + 0.08), 1.05, 0, 0.14, 2.1, Math.min(d, 0.7));
        if (brick) b.lantern(k * (halfOpen + 0.2), h + 0.25, 0.32, 0.09);
      }
      // 过梁与上层城楼（门洞保持净宽 ≥ 3.1m，净高 ≥ 2.18m）
      b.box(PAL.ink, 0, h + 0.02, 0, w - 0.04, 0.16, Math.min(d, 0.96));
      b.box(brick ? PAL.red : PAL.oak, 0, h + 0.14, 0, w - 0.14, 0.1, Math.min(d, 0.88));
      b.box(brick ? 0xd59f6a : PAL.clay, 0, h + 0.72, 0, Math.min(w - 0.4, 3.6), 1.05, Math.min(d, 0.48));
      if (brick) {
        drawTileRoof(b, h + 1.28, 0, w - 0.2, Math.min(d, 0.92), 0.72);
      } else {
        drawGrassRoof(b, makeRng(hash2(m.x, m.z, 3)), 0, h + 1.26, 0, w - 0.2, Math.min(d, 0.9), 0.48, false);
      }
      rec.lanternData.push([m.x, heightAt(m.x, m.z) + h - 0.15, m.z]);
    }

    function drawPasture(b, db, rng, x0, z0, x1, z1, m) {
      const y = heightAt((x0 + x1) * 0.5, (z0 + z1) * 0.5);
      // 围栏
      b.resetTransform(0, 0, 0, 0, null);
      const railH = 0.42;
      if (Math.abs(z0 - (m.z - (m.d || 6) * 0.5)) < 0.05) {
        b.box(PAL.wood, (x0 + x1) * 0.5, y + railH, z0, x1 - x0, 0.06, 0.07);
      }
      if (Math.abs(z1 - (m.z + (m.d || 6) * 0.5)) < 0.05) {
        b.box(PAL.wood, (x0 + x1) * 0.5, y + railH, z1, x1 - x0, 0.06, 0.07);
      }
      if (Math.abs(x0 - (m.x - (m.w || 6) * 0.5)) < 0.05) {
        b.box(PAL.wood, x0, y + railH, (z0 + z1) * 0.5, 0.07, 0.06, z1 - z0);
      }
      if (Math.abs(x1 - (m.x + (m.w || 6) * 0.5)) < 0.05) {
        b.box(PAL.wood, x1, y + railH, (z0 + z1) * 0.5, 0.07, 0.06, z1 - z0);
      }
      // 羊群与马匹细节放入 detail builder 供 LOD 切换
      const count = Math.min(8, Math.max(2, Math.floor((x1 - x0) * (z1 - z0) / 14)));
      db.resetTransform(0, 0, 0, 0, null);
      for (let i = 0; i < count; i++) {
        const ax = between(x0 + 0.6, x1 - 0.6, rng);
        const az = between(z0 + 0.6, z1 - 0.6, rng);
        const ay = heightAt(ax, az);
        if (i % 4 === 0) {
          // 牧马
          db.ball(0x885c42, ax, ay + 0.34, az, 0.24, 0.26, 0.56);
          db.beam(0x744d38, [ax, ay + 0.42, az + 0.22], [ax, ay + 0.62, az + 0.34], 0.1);
        } else {
          // 绵羊
          db.ball(0xeae2cf, ax, ay + 0.18, az, 0.22, 0.2, 0.32);
          db.ball(PAL.ink, ax, ay + 0.22, az + 0.16, 0.09, 0.09, 0.11);
        }
      }
    }

    // 胡杨主枝、侧枝及墨团。近处用交叉点叶破轮廓，远处仅留下六簇色块。
    function paintGrove(b,db,rng,willow) {
      const h = 1.65+rng()*.86;
      const palette = willow?[0x93a06b,0xb0b975,0xa7b977,0x899865]:[0xe0a751,0xeeb652,0xe9ba63,0xc48638];
      const lean = rng()*.17-.085;
      b.beam(0x77533b,[0,0,0],[lean,h*.73,0],.078);
      for(let i=0;i<6;i++){
        const a=i*2.4, r=i===5?.05:.18+rng()*.16;
        const x=Math.cos(a)*r,z=Math.sin(a)*r,y=(.58+i*.078)*h;
        const tone=pick(palette,rng);
        b.beam(0x79523a,[lean*.66,h*(.38+i*.06),0],[x,y,z],.034);
        b.ball(tone,x,y,z,.395,.46,.39);
        for(let j=0;j<16;j++){
          const dx=x+(rng()-.5)*.43,dz=z+(rng()-.5)*.43,dy=y+(rng()-.5)*.54;
          const u=.039+.047*rng(),v=willow?.19:u*1.55;
          db.face(pick(palette,rng),[dx-u,dy,dz],[dx,dy+v,dz+u],[dx+u,dy,dz+u],[dx,dy-v,dz-u]);
        }
      }
      return h+.42;
    }

    // 在真正的三岔、丁字或四岔路边挑一角设灯。宽街内部不能作为路口。
    const lamps = [];
    const gateways=allMarks.filter(m=>m.kind==='gate');
    const onRoad = (x,z) => roadCount.has(cellKey(x,z));
    for (const key of roadCount.keys()) {
      const [x,z]=key.split(',').map(Number);
      if (Math.abs(x)>26 || Math.abs(z)>26 || waterCells.has(key)) continue;
      const count=+onRoad(x-1,z)+onRoad(x+1,z)+onRoad(x,z-1)+onRoad(x,z+1);
      if(count<3 || gateways.some(g=>Math.hypot(g.x-x,g.z-z)<4) || lamps.some(l=>Math.hypot(l.x-x,l.z-z)<6))continue;
      const corner=[[1,1],[-1,-1],[-1,1],[1,-1]].find(([i,j])=>
        onRoad(x+i,z)&&onRoad(x,z+j)&&!onRoad(x+i,z+j)&&!waterCells.has(cellKey(x+i,z+j)));
      if(!corner)continue;
      lamps.push({x:x+corner[0]*.41,z:z+corner[1]*.41});
    }

    // 核心：重建单个 16×16 空间分块。
    function buildChunk(rec) {
      for (const wg of rec.wheelGroups) {
        rec.group.remove(wg);
      }
      rec.wheelGroups.length = 0;
      for (const oldMesh of rec.meshes) {
        if (oldMesh.parent) oldMesh.parent.remove(oldMesh);
        if (oldMesh.geometry) oldMesh.geometry.dispose();
      }
      rec.meshes.length = 0;
      rec.wheels.length = 0;
      rec.glintData.length = 0;
      rec.smokeData.length = 0;
      rec.lanternData.length = 0;

      const b = makeBuilder(T, prims);
      const db = makeBuilder(T, prims); // 微细节层（芦苇、卵石、车辙、牛羊、路灯柱等）
      const wr = rec.worldRect;
      const chunkRng = makeRng(hash2(rec.cx, rec.cz, (cfg.seed | 0) + 101));

      let minY = Infinity, maxY = -Infinity;

      // 1) 阶梯地形网格 + 阶面立壁（matching heightAt & tierAt）
      const step = terrainStep;
      b.resetTransform(0, 0, 0, 0, null);
      for (let z = wr.minZ; z < wr.maxZ; z += step) {
        const z1 = Math.min(wr.maxZ, z + step);
        for (let x = wr.minX; x < wr.maxX; x += step) {
          const x1 = Math.min(wr.maxX, x + step);
          const xm = (x + x1) * 0.5, zm = (z + z1) * 0.5;
          const h = heightAt(xm, zm);
          const tier = tierAt(xm, zm);
          minY = Math.min(minY, h);
          maxY = Math.max(maxY, h);
          // 使用同一高度场的共享顶点，山坡连续过渡；河床下方保留浅沙色。
          const soil = (i,j) => {
            const y = Math.max(0,heightAt(i,j));
            minY=Math.min(minY,y);maxY=Math.max(maxY,y);
            return [i,y,j,i,j-512];
          };
          const a=soil(x,z),c=soil(x1,z1);
          const rock = tier>=4 && h>.45;
          b.face(earth,a,soil(x,z1),c,soil(x1,z));
          // 陡坡上细小的灌木和石隙，与可砍伐林木区分开来。
          if(rock&&hash2(x,z,13)%17===1&&biomeId!=='gobi'){
            db.resetTransform(xm,h,zm,0,null);
            db.ball(0x938052,.07,.13,0,.42,.38,.4);
            db.ball(0x979257,-.13,.21,.03,.27,.35,.32);
          }
          if (rock && hash2(x,z,109)%7===0) {
            db.resetTransform(xm,h,zm,0,null);
            // 阴处用细长皴笔分出岩层，山脊下缘留白。
            for(let j=0;j<3;j++){
              const sx=between(-.39,.12,chunkRng), sz=between(-.35,.35,chunkRng);
              db.face(0x7a6554,[sx,.065,sz],[sx+.38,.015,sz+.14],[sx+.2,.07,sz+.038]);
            }
          }

          // 戈壁碎石与零星草丛微细节
          if (biomeId === 'gobi' && hash2(x, z, 23) % 19 === 0) {
            db.resetTransform(xm, h, zm, 0, null);
            db.ball(pick(PAL.rocks, chunkRng), 0, 0.05, 0, 0.22, 0.1, 0.18);
          }
        }
      }

      let bMinX = wr.minX, bMaxX = wr.maxX, bMinZ = wr.minZ, bMaxZ = wr.maxZ;

      for (const {x,z} of lamps) {
        if(x<wr.minX||x>=wr.maxX||z<wr.minZ||z>=wr.maxZ)continue;
        const y=heightAt(x,z)+.035;
        db.resetTransform(x,y,z,0,null);
        db.box(PAL.stone,0,.09,0,.18,.18,.18);
        db.cylinder(PAL.wood,0,.68,0,.052,1.36,.052);
        db.box(PAL.ink,0,1.34,0,.4,.05,.065);
        db.lantern(.15,1.16,0,.105);
        rec.lanternData.push([x+.15,y+1.16,z]);
      }
      // 2) 分块内地物与资源绘制
      for (const m of rec.marks) {
        if (!m || (m.id != null && currentCleared.has(m.id))) continue;
        const rng = makeRng(hash2(m.x, m.z, m.id || 41));
        const mw = m.w || 1, md = m.d || 1;
        const x0 = Math.max(wr.minX, m.x - mw * 0.5);
        const x1 = Math.min(wr.maxX, m.x + mw * 0.5);
        const z0 = Math.max(wr.minZ, m.z - md * 0.5);
        const z1 = Math.min(wr.maxZ, m.z + md * 0.5);
        const by = heightAt(m.x, m.z);

        if (m.kind === 'river' || m.kind === 'canal') {
          if (x1 <= x0 || z1 <= z0) continue;
          const wy = Math.max(0.02, by + 0.04);
          const col = m.kind === 'canal' ? PAL.waterMid : PAL.waterDeep;
          b.resetTransform(0, 0, 0, 0, null);
          if (m.kind === 'river') {
            const point = (x,z) => riverPoint(m,x,wy,z);
            b.face(col,point(x0,z0),point(x0,z1),point(x1,z1),point(x1,z0));
            const row = riverRows.get(m.z);
            if (row && m.label==='祁连河') for(let k=0;k<2;k++) {
              if (Math.abs((k?x1:x0)-row[k])>.001) continue;
              const a=bankAt(z0,k), c=bankAt(z1,k), dir=k?1:-1;
              const lip=(x,z,t,y)=>[x+dir*t,wy+y,z];
              b.face(0xa9b9a0,lip(a,z0,-.23,.003),lip(c,z1,-.23,.003),lip(c,z1,0,.009),lip(a,z0,0,.009));
              b.face(biome.bank,lip(a,z0,0,.009),lip(c,z1,0,.009),lip(c,z1,.22,-.035),lip(a,z0,.22,-.035));
              db.resetTransform((a+c)*.5,wy,(z0+z1)*.5,0,null);
              if (rng()<.48) for(let n=0;n<6;n++){
                const dx=dir*(rng()-.3)*.25,dz=(rng()-.5)*.36;
                db.face(pick(PAL.reed,rng),[dx,0,dz],[dx+.04,.01,dz],[dx-.09,.16+rng()*.32,dz+.08]);
              }
              if (rng()<.32) db.ball(pick(PAL.rocks,rng),dir*.08,.02,0,.22,.14,.19);
            }
          } else b.face(col, [x0, wy, z0], [x0, wy, z1], [x1, wy, z1], [x1, wy, z0]);
          if (m.kind === 'canal') {
            // 渠道石驳岸与分水石闸自动识别
            db.resetTransform(0, 0, 0, 0, null);
            if (mw >= md) {
              db.box(PAL.stone, (x0 + x1) * 0.5, wy + 0.06, z0 + 0.06, x1 - x0, 0.14, 0.12);
              db.box(PAL.stone, (x0 + x1) * 0.5, wy + 0.06, z1 - 0.06, x1 - x0, 0.14, 0.12);
            } else {
              db.box(PAL.stone, x0 + 0.06, wy + 0.06, (z0 + z1) * 0.5, 0.12, 0.14, z1 - z0);
              db.box(PAL.stone, x1 - 0.06, wy + 0.06, (z0 + z1) * 0.5, 0.12, 0.14, z1 - z0);
            }
            const cxr = Math.round(m.x), czr = Math.round(m.z);
            const touchesRiver = [
              cellKey(cxr + 1, czr), cellKey(cxr - 1, czr), cellKey(cxr, czr + 1), cellKey(cxr, czr - 1)
            ].some(nk => waterCells.has(nk) && !canalCells.has(nk));
            if (touchesRiver) {
              b.resetTransform((x0 + x1) * 0.5, wy, (z0 + z1) * 0.5, 0, null);
              for (const s of SIDES) b.box(PAL.stone, s * 0.36, 0.36, 0, 0.2, 0.72, 0.42);
              b.box(PAL.wood, 0, 0.3, 0, 0.56, 0.46, 0.1);
              b.box(PAL.oak, 0, 0.62, 0, 0.78, 0.12, 0.2);
            }
          }
          const glintN = Math.max(1, Math.min(6, Math.floor((x1 - x0) * (z1 - z0) / 14)));
          for (let i = 0; i < glintN; i++) {
            rec.glintData.push({
              x: between(x0 + 0.2, Math.max(x0 + 0.25, x1 - 0.2), rng),
              z: between(z0 + 0.2, Math.max(z0 + 0.25, z1 - 0.2), rng),
              y: wy + 0.02,
              alongX: mw >= md,
              phase: rng() * TAU
            });
          }
          // 岸边微细节芦苇与卵石
          db.resetTransform(0, 0, 0, 0, null);
          const reedCount = m.kind==='river'?0:Math.min(4, Math.floor((x1 - x0 + z1 - z0) / 5));
          for (let i = 0; i < reedCount; i++) {
            const rx = between(x0, x1, rng), rz = m.kind === 'river' ? (rng() < 0.5 ? z0 + 0.12 : z1 - 0.12) : z0 + 0.08;
            db.beam(pick(PAL.reed, rng), [rx, wy, rz], [rx + (rng() - 0.5) * 0.12, wy + between(0.28, 0.55, rng), rz], 0.04);
          }
          continue;
        }

        if (m.kind === 'sandbar') {
          if (x1 <= x0 || z1 <= z0) continue;
          const sy = Math.max(0.06, by + 0.07);
          b.resetTransform(0, 0, 0, 0, null);
          b.face(0xd7be8f, [x0, sy, z0], [x0, sy, z1], [x1, sy, z1], [x1, sy, z0]);
          continue;
        }

        if (m.kind === 'road') {
          if (x1 <= x0 || z1 <= z0) continue;
          const paved=cfg.walled && Math.abs(m.x)<21 && Math.abs(m.z)<21;
          b.resetTransform(0,0,0,0,null);
          const path=(x,z)=>[x,Math.max(0,heightAt(x,z))+.03,z,x,z-(paved?1536:2048)];
          // 单格驿道转弯时，按相邻路的切向铺一段弧。跨分块由格心一侧完整绘制。
          if(!paved && mw===1 && md===1){
            const arms=[[1,0],[0,1],[-1,0],[0,-1]].filter(([u,v])=>onRoad(m.x+u,m.z+v));
            if(arms.length===2 && arms[0][0]!==-arms[1][0] && arms[0][1]!==-arms[1][1]){
              if(m.x<wr.minX||m.x>=wr.maxX||m.z<wr.minZ||m.z>=wr.maxZ)continue;
              const dx=arms[0][0]+arms[1][0],dz=arms[0][1]+arms[1][1];
              const bend=(u,r)=>path(m.x+dx*(.5-Math.cos(u)*r),m.z+dz*(.5-Math.sin(u)*r));
              for(let i=0;i<4;i++){
                const a=PI*i/8,c=a+PI/8;
                b.face(0xc4a479,bend(a,0),bend(a,1),bend(c,1));
              }
              continue;
            }
          }
          // 即使跨越整个坊市也逐段贴地，避免长路漂在坡面上。
          for (let z=z0;z<z1;z+=1) for(let x=x0;x<x1;x+=1){
            const u=Math.min(x1,x+1),v=Math.min(z1,z+1);
            b.face(paved?0xccb39b:0xc4a479,path(x,z),path(x,v),path(u,v),path(u,z));
          }
          continue;
        }
        if (useTown && root.inkTownHandles(m,layout)) {
          if(m.kind==='gate'){
            b.resetTransform(0,0,0,0,null);
            const p=(x,z)=>[x,by+.036,z,x,z-1536];
            b.face(0xc5aa90,p(x0,z0),p(x0,z1),p(x1,z1),p(x1,z0));
          }
          // 瓦舍在独立合批中，灶烟和灯火仍绑定分块的昼夜系统。
          if (m.x>=wr.minX && m.x<wr.maxX && m.z>=wr.minZ && m.z<wr.maxZ) {
            const rot=m.rotation||0;
            if (['inn','shop','gate','yamen','temple'].includes(m.kind)) {
              const front=(rot%2?mw:md)*.5+.08;
              const y=by+(m.kind==='gate'?3.1:1.26);
              for (const k of SIDES) rec.lanternData.push([m.x+SIN_TAB[rot]*front+k*COS_TAB[rot]*.8,y,m.z+COS_TAB[rot]*front-k*SIN_TAB[rot]*.8]);
            }
            if (['inn','house','hut'].includes(m.kind) && hash2(m.x,m.z,15)%3===1) {
              rec.smokeData.push([m.x+.45,by+(m.kind==='inn'&&!(cfg.ink&&!cfg.walled&&(layout.growthStage||0)<2)?3.45:1.95),m.z-.38]);
            }
          }
          continue;
        }
        if (m.kind === 'wall') {
          if (x1 <= x0 || z1 <= z0) continue;
          const isCorner = !!(m.corner || m.junction || wallCells.get(cellKey(m.x, m.z)) > 1);
          drawWallSegment(b, x0, z0, x1, z1, m.stage || 2, isCorner);
          continue;
        }

        if (m.kind === 'pasture') {
          if (x1 <= x0 || z1 <= z0) continue;
          drawPasture(b, db, rng, x0, z0, x1, z1, m);
          continue;
        }

        // 离散建筑与资源严格约束在自身 [x-w/2, x+w/2] × [z-d/2, z+d/2] 内
        const mb = {
          minX: m.x - mw * 0.5 + EPS,
          maxX: m.x + mw * 0.5 - EPS,
          minY: by,
          maxY: by + 12,
          minZ: m.z - md * 0.5 + EPS,
          maxZ: m.z + md * 0.5 - EPS
        };
        bMinX = Math.min(bMinX, mb.minX);
        bMaxX = Math.max(bMaxX, mb.maxX);
        bMinZ = Math.min(bMinZ, mb.minZ);
        bMaxZ = Math.max(bMaxZ, mb.maxZ);

        const turn = m.rotation || (m.kind === 'gate' && md > mw ? 1 : 0);
        b.resetTransform(m.x, by, m.z, turn, mb);
        db.resetTransform(m.x, by, m.z, turn, mb);

        switch (m.kind) {
          case 'hut':
          case 'house':
          case 'inn':
          case 'temple':
          case 'store':
          case 'camp':
          case 'yamen':
            drawBuildingHutOrYamen(b, rng, m, rec, m.kind === 'yamen' || m.kind === 'temple' || m.kind === 'inn');
            maxY = Math.max(maxY, by + 3.2);
            break;
          case 'shop':
            drawStall(b, rng, m, rec);
            shopProps(b, { variant: variantFor('shop', m.x, m.z) });
            maxY = Math.max(maxY, by + 2.2);
            break;
          case 'stall':
            drawStall(b, rng, m, rec);
            maxY = Math.max(maxY, by + 2.0);
            break;
          case 'field': {
            b.box(0xb89c6a, 0, 0.03, 0, mw - 0.16, 0.06, md - 0.16);
            farmProps(b, { variant: variantFor('farm', m.x, m.z) });
            maxY = Math.max(maxY, by + 1.2);
            break;
          }
          case 'tent':
            drawTent(b, rng, m);
            maxY = Math.max(maxY, by + 1.8);
            break;
          case 'well':
            drawWell(b);
            maxY = Math.max(maxY, by + 1.8);
            break;
          case 'ruin':
            drawRuin(b, rng, m);
            maxY = Math.max(maxY, by + 1.5);
            break;
          case 'bridge':
            drawBridge(b, m);
            maxY = Math.max(maxY, by + 1.0);
            break;
          case 'mill':
            drawMill(b, m, rec);
            maxY = Math.max(maxY, by + 2.6);
            break;
          case 'sluice':
            for (const k of SIDES) b.box(PAL.stone, k * (mw * 0.36), 0.45, 0, 0.24, 0.9, md * 0.72);
            b.box(PAL.wood, 0, 0.38, 0, mw * 0.56, 0.56, 0.12);
            b.box(PAL.oak, 0, 0.74, 0, mw * 0.78, 0.12, 0.2);
            maxY = Math.max(maxY, by + 1.0);
            break;
          case 'ford':
            for (let i = 0; i < 4; i++) {
              const t = (i / 3 - 0.5) * Math.min(mw, md) * 0.72;
              b.box(PAL.stone, t, 0.08, (i % 2 ? 0.12 : -0.12), 0.38, 0.16, 0.34);
            }
            break;
          case 'pond': {
            const n = 16;
            for (let i = 0; i < n; i++) {
              const a0 = i * TAU / n, a1 = (i + 1) * TAU / n;
              const rx = mw * 0.44, rz = md * 0.44;
              const p0 = [Math.sin(a0) * rx, 0.06, Math.cos(a0) * rz];
              const p1 = [Math.sin(a1) * rx, 0.06, Math.cos(a1) * rz];
              b.face(PAL.waterMid, [0, 0.06, 0], p0, p1);
              b.face(PAL.waterEdge, p0, p1, [Math.sin(a1) * rx * 1.09, 0.08, Math.cos(a1) * rz * 1.09], [Math.sin(a0) * rx * 1.09, 0.08, Math.cos(a0) * rz * 1.09]);
              if (i % 3 === 0) db.beam(pick(PAL.reed, rng), p0, [p0[0] * 1.03, 0.42, p0[2] * 1.03], 0.04);
            }
            rec.glintData.push({ x: m.x, z: m.z, y: by + 0.08, alongX: true, phase: rng() * TAU });
            break;
          }
          case 'beacon':
            drawBeacon(b, m, rec);
            maxY = Math.max(maxY, by + 5.0);
            break;
          case 'yardang':
            drawYardang(b, rng, m);
            maxY = Math.max(maxY, by + 2.4);
            break;
          case 'gate':
            drawGate(b, m, rec);
            maxY = Math.max(maxY, by + 5.5);
            break;
          case 'corner':
          case 'junction':
            b.adobe((m.stage || 2) >= 3 ? PAL.slate : PAL.clay, 0, 0, Math.min(mw, 0.94), Math.min(md, 0.94), 0, (m.stage || 2) >= 3 ? 3.5 : 2.5, 0.02);
            if ((m.stage || 2) >= 3) drawTileRoof(b, 3.52, 0, Math.min(mw, 0.96), Math.min(md, 0.96), 0.56);
            maxY = Math.max(maxY, by + 4.2);
            break;
          case 'sheep':
            b.ball(0xe9e1ce, 0, 0.2, 0, 0.26, 0.22, 0.36);
            b.ball(PAL.ink, 0, 0.22, 0.2, 0.1, 0.1, 0.12);
            break;
          case 'horse':
            b.ball(0x885c42, 0, 0.36, 0, 0.26, 0.28, 0.58);
            b.beam(0x744d38, [0, 0.44, 0.22], [0, 0.66, 0.34], 0.1);
            break;
          case 'rock':
            b.ball(pick(PAL.rocks, rng), 0, 0.22, 0, Math.min(mw, 0.85), 0.46, Math.min(md, 0.78));
            break;
          case 'willow':
            treeProps(b, 1);
            maxY = Math.max(maxY, by + 1.8);
            break;
          case 'tamarisk':
            treeProps(b, 2);
            maxY = Math.max(maxY, by + 1.0);
            break;
          case 'poplar':
          case 'tree': {
            let tv = 0;
            if (nearWater(m.x, m.z) && biome.treeWeights[1] > 0.15) {
              tv = rng() < 0.65 ? 1 : 0;
            } else {
              const r = rng();
              tv = r < biome.treeWeights[0] ? 0 : r < biome.treeWeights[0] + biome.treeWeights[1] ? 1 : 2;
            }
            if (tv===2) treeProps(b,tv);
            const crown=tv===2?1.6:paintGrove(b,db,rng,tv===1);
            maxY = Math.max(maxY,by+crown);
            break;
          }
          default:
            break;
        }
      }

      // 3) 额外可清理资源（layout.resources）
      for (const r of rec.resources) {
        if (!r || (r.id != null && currentCleared.has(r.id))) continue;
        const rw = r.w || 1, rd = r.d || 1;
        const ry = heightAt(r.x, r.z);
        const rb = {
          minX: r.x - rw * 0.5 + EPS, maxX: r.x + rw * 0.5 - EPS,
          minY: ry, maxY: ry + 3,
          minZ: r.z - rd * 0.5 + EPS, maxZ: r.z + rd * 0.5 - EPS
        };
        b.resetTransform(r.x, ry, r.z, 0, rb);
        if (r.kind === 'rock' || r.kind === 'stone' || r.kind === 'boulder') {
          b.ball(PAL.rocks[hash2(r.x, r.z, 55) % PAL.rocks.length], 0, 0.2, 0, Math.min(rw, 0.8), 0.42, Math.min(rd, 0.72));
        } else if (r.kind === 'ruin') {
          drawRuin(b, makeRng(hash2(r.x, r.z, 59)), r);
        } else {
          treeProps(b, variantFor(r.kind || 'tree', r.x, r.z));
        }
        maxY = Math.max(maxY, ry + 2.0);
      }

      const mainGeo = b.toGeometry();
      const detGeo = db.toGeometry();
      let tris = 0, verts = 0;

      if (mainGeo) {
        const mesh = new T.Mesh(mainGeo, sharedMat);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.lodTier = 2; // 基础结构始终可见
        rec.group.add(mesh);
        rec.meshes.push(mesh);
        tris += mainGeo.attributes.position.count / 3;
        verts += mainGeo.attributes.position.count;
      }
      if (detGeo) {
        const dmesh = new T.Mesh(detGeo, detailMat);
        dmesh.castShadow = false;
        dmesh.receiveShadow = true;
        dmesh.userData.lodTier = 0; // 微细节仅在 LOD 0 可见
        dmesh.visible = currentLod === 0;
        rec.group.add(dmesh);
        rec.meshes.push(dmesh);
        tris += detGeo.attributes.position.count / 3;
        verts += detGeo.attributes.position.count;
      }

      if (!Number.isFinite(minY)) minY = 0;
      if (!Number.isFinite(maxY)) maxY = minY + 1;
      rec.bounds.set(new T.Vector3(bMinX, minY, bMinZ), new T.Vector3(bMaxX, maxY + 0.5, bMaxZ));
      rec.triangles = tris;
      rec.vertices = verts;
      rec.rebuildCount++;
      totalRebuilds++;
    }

    // 边界远山裙边与淡墨山脊（依据六大生物群系生成）。
    function buildBorderSkirt() {
      const b = makeBuilder(T, prims);
      b.resetTransform(0, 0, 0, 0, null);
      const {minX,maxX,minZ,maxZ}=bounds;
      const rng=makeRng((cfg.seed|0)+913),rh=biome.ridgeHeight;
      // 与地表共用同一纹样，跨图边延伸河道和驿道。地籍仍止于县界。
      const point=(x,z,y=-.06)=>[x,y,z,x,z-512];
      const pad=162;
      const apron=(x0,z0,x1,z1)=>b.face(earth,point(x0,z0),point(x0,z1),point(x1,z1),point(x1,z0));
      apron(minX-pad,minZ-pad,minX,maxZ+pad);
      apron(maxX,minZ-pad,maxX+pad,maxZ+pad);
      apron(minX,minZ-pad,maxX,minZ);
      apron(minX,maxZ,maxX,maxZ+pad);
      for(const sign of SIDES){
        const z=sign<0?minZ:maxZ;
        const row=riverRows.get(z);
        if (!row) continue;
        const section=(n,u)=>{
          const x=row[u]+Math.sin(n*.38)*3.4 + n*.48;
          return [x,.014,z+sign*n*2,x,z+sign*n*2-1024];
        };
        for(let i=0;i<42;i++){
          b.face(PAL.waterDeep,section(i,0),section(i+1,0),section(i+1,1),section(i,1));
        }
      }
      for(const [k,e] of Object.entries(layout.exits||{})){
        const horizontal=k==='west'||k==='east',sgn=k==='west'||k==='north'?-1:1;
        const pt=(i,u)=>{
          const delta=Math.sin(i*.3)*2.5+u*(.64-i*.014);
          const x=e.x+(horizontal?sgn*i*2:delta),z=e.z+(horizontal?delta:sgn*i*2);
          return [x,.018,z,x,z-2048];
        };
        for(let i=0;i<32;i++)b.face(0xc4a479,pt(i,-1),pt(i+1,-1),pt(i+1,1),pt(i,1));
      }

      // 山脚宽缓，沿不规则山脊逐圈收分。共享端点与多层明暗使四个朝向都有笔触。
      function ridge(x,z,w,d,h){
        const n=13;
        const radial=Array.from({length:n},()=>.71+rng()*.39);
        const shear=(rng()-.5)*.52;
        let prev;
        for(let j=0;j<=5;j++){
          const t=j/5;
          const ring=radial.map((r,i)=>{
            const a=TAU*i/n,span=r*(1-.95*t);
            const px=x+w*(Math.cos(a)*span+t*shear);
            const pz=z+d*(Math.sin(a)*span-t*.13);
            return point(px,pz,-.12+h*t*(.55+.45*t)*(.83+rng()*.25));
          });
          if(prev)for(let i=0;i<n;i++){
            const next=(i+1)%n;
            const color=j===1?earth:j===5&&h>12?0xefe1cb:biome.ridge[Math.min(2,Math.floor((j-2)*.82))];
            b.face(color,prev[i],ring[i],ring[next],prev[next],j===1?1.01:1.27+.14*rng());
            if(j===5)b.face(color,ring[i],point(x+w*shear,z-d*.13,h),ring[next]);
          }
          prev=ring;
        }
      }
      for(const sign of SIDES)for(let layer=0;layer<2;layer++){
        const dist=8+layer*17;
        for(let x=minX-24;x<maxX+30;x+=8+rng()*10){
          const z=sign<0?minZ:maxZ, bank=riverRows.get(z);
          if(bank&&x>bank[0]-10&&x<bank[1]+10)continue;
          ridge(x,z+sign*(dist+rng()*7),10+rng()*7,9+rng()*6,rh*(.34+layer*.48+rng()*.49));
        }
        for(let z=minZ-14;z<maxZ+16;z+=9+rng()*9){
          const x=sign<0?minX:maxX;
          ridge(x+sign*(dist+rng()*7),z,10+rng()*6,11+rng()*6,rh*(.33+layer*.47+rng()*.52));
        }
      }
      const geo = b.toGeometry();
      const bg = new T.Group();
      bg.name = 'distant_ink_ridges';
      if (geo) {
        // 远山收淡，陡面也留有纸白。
        const normals=geo.getAttribute('normal');
        const n=new T.Vector3();
        for(let i=0;i<normals.count;i++){
          n.fromBufferAttribute(normals,i);
          n.y+=n.y<0?-1.8:1.8;
          n.normalize();
          normals.setXYZ(i,n.x,n.y,n.z);
        }
        const mesh = new T.Mesh(geo, borderMat);
        mesh.receiveShadow = true;
        bg.add(mesh);
      }
      group.add(bg);
      return bg;
    }

    // 初始化所有分块
    for (const rec of chunks) buildChunk(rec);
    const borderGroup = buildBorderSkirt();

    // 汇总动态反光、烟缕与灯笼光点（分块重建后可无泄漏同步）
    const glintGeo = new T.PlaneGeometry(0.65, 0.08);
    glintGeo.rotateX(-PI / 2);
    const smokeGeo = new T.IcosahedronGeometry(0.24, 0);
    const weatherGeo = new T.BoxGeometry(0.06, 0.06, 0.65);

    const maxGlints = 256;
    const maxSmokes = 64;
    const maxWeather = 96;
    const glintMesh = new T.InstancedMesh(glintGeo, glintMat, maxGlints);
    const smokeMesh = new T.InstancedMesh(smokeGeo, smokeMat, maxSmokes);
    const weatherMesh = new T.InstancedMesh(weatherGeo, weatherMat, maxWeather);
    glintMesh.count = smokeMesh.count = weatherMesh.count = 0;
    glintMesh.visible = smokeMesh.visible = weatherMesh.visible = false;
    group.add(glintMesh, smokeMesh, weatherMesh);

    const lanternGeo = new T.BufferGeometry();
    const lanternPoints = new T.Points(lanternGeo, lanternMat);
    lanternPoints.frustumCulled = false;
    group.add(lanternPoints);

    let allGlints = [];
    let allSmokes = [];
    let allWheels = [];
    function refreshDynamicRefs() {
      allGlints = [];
      allSmokes = [];
      allWheels = [];
      const lp = [];
      for (const rec of chunks) {
        for (const g of rec.glintData) allGlints.push(g);
        for (const s of rec.smokeData) allSmokes.push(s);
        for (const w of rec.wheels) allWheels.push(w);
        for (const l of rec.lanternData) lp.push(l[0], l[1], l[2]);
      }
      lanternGeo.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
      lanternGeo.computeBoundingSphere();
      lanternPoints.visible = lanternMat.uniforms.uOpacity.value > 0.01 && lp.length > 0;
    }
    refreshDynamicRefs();

    // 复用的临时矩阵与视锥对象（每帧零分配）
    const pose = new T.Object3D();
    const frustum = new T.Frustum();
    const projScreen = new T.Matrix4();

    function applyLod() {
      for (const rec of chunks) {
        for (const m of rec.meshes) {
          const tier = m.userData.lodTier;
          if (tier === 0) m.visible = currentLod === 0;
          else m.visible = true;
        }
      }
      if (currentLod === 2) {
        glintMesh.visible = false;
        smokeMesh.visible = false;
        weatherMesh.visible = false;
      }
    }

    function setLighting(tod = 'day', weather = 'clear', season = 'autumn') {
      currentTod = tod || 'day';
      currentWeather = weather || 'clear';
      currentSeason = season || 'autumn';

      // 色温与昼夜乘数（绝不破坏顶点原始色彩，只调节材质乘色）
      let tintR = 1, tintG = 1, tintB = 1;
      if (currentSeason === 'winter') { tintR *= 0.96; tintG *= 0.99; tintB *= 1.05; }
      else if (currentSeason === 'spring') { tintR *= 0.98; tintG *= 1.03; tintB *= 0.96; }
      else if (currentSeason === 'summer') { tintR *= 0.97; tintG *= 1.01; tintB *= 0.95; }
      else { tintR *= 1.02; tintG *= 0.98; tintB *= 0.92; }

      if (currentTod === 'dusk') {
        tintR *= 1.04; tintG *= 0.84; tintB *= 0.72;
        lanternMat.uniforms.uOpacity.value = 0.56;
        lanternMat.uniforms.uSize.value = 18;
      } else if (currentTod === 'night') {
        tintR *= 0.52; tintG *= 0.58; tintB *= 0.76;
        lanternMat.uniforms.uOpacity.value = 0.92;
        lanternMat.uniforms.uSize.value = 34;
      } else {
        lanternMat.uniforms.uOpacity.value = 0.0;
      }

      if (currentWeather === 'sand') {
        tintR *= 1.02; tintG *= 0.92; tintB *= 0.76;
        weatherMat.color.setHex(0xc99658);
        weatherMat.opacity = 0.48;
      } else if (currentWeather === 'flood') {
        tintR *= 0.86; tintG *= 0.91; tintB *= 0.98;
        weatherMat.color.setHex(0x88a9b5);
        weatherMat.opacity = 0.45;
      } else if (currentWeather === 'frost' || (currentWeather === 'clear' && currentSeason === 'winter')) {
        tintR *= 0.94; tintG *= 0.97; tintB *= 1.02;
        weatherMat.color.setHex(0xf2f4f0);
        weatherMat.opacity = 0.68;
      } else if (currentWeather === 'plague') {
        tintR *= 0.88; tintG *= 0.87; tintB *= 0.78;
        weatherMat.color.setHex(0x9a937b);
        weatherMat.opacity = 0.28;
      } else if (currentWeather === 'dry') {
        tintR *= 1.03; tintG *= 0.96; tintB *= 0.86;
        weatherMat.color.setHex(0xd4b27c);
        weatherMat.opacity = 0.24;
      }

      sharedMat.color.setRGB(tintR, tintG, tintB);
      detailMat.color.setRGB(tintR, tintG, tintB);
      borderMat.color.setRGB(tintR * 0.98, tintG * 0.98, tintB * 0.98);
      lanternPoints.visible = lanternMat.uniforms.uOpacity.value > 0.01 && lanternGeo.attributes.position?.count > 0;

      if (opts.lights) {
        const { sun, hemi, fog } = opts.lights;
        if (sun) {
          sun.intensity = currentTod === 'night' ? 0.35 : currentTod === 'dusk' ? 0.78 : 1.05;
        }
        if (hemi) {
          hemi.intensity = currentTod === 'night' ? 0.32 : currentTod === 'dusk' ? 0.62 : 0.85;
        }
        if (fog && fog.color) {
          if (currentTod === 'night') fog.color.setHex(0x283244);
          else if (currentTod === 'dusk') fog.color.setHex(0xbfa081);
          else fog.color.setHex(0xe8dac2);
        }
      }
    }

    setLighting(currentTod, currentWeather, currentSeason);

    function update(seconds = 0, pxPerUnit = 16, callOpts = {}) {
      if (disposed) return;
      const t = Number(seconds) || 0;
      const still = !!callOpts.still;
      if (animateTown) animateTown(still?0:t,pxPerUnit);
      if (callOpts.weather || callOpts.tod || callOpts.season) {
        setLighting(callOpts.tod || currentTod, callOpts.weather || currentWeather, callOpts.season || currentSeason);
      }

      // 水车转动
      for (let i = 0; i < allWheels.length; i++) {
        const w = allWheels[i];
        w.mesh.rotation.x = still ? 0 : t * w.speed;
      }

      // 水面波光
      const showFx = !still && currentLod < 2;
      if (showFx && allGlints.length) {
        const n = Math.min(maxGlints, allGlints.length);
        for (let i = 0; i < n; i++) {
          const g = allGlints[i];
          const drift = ((t * 0.65 + g.phase) % 2) - 1;
          pose.position.set(g.x + (g.alongX ? drift : 0), g.y, g.z + (g.alongX ? 0 : drift));
          pose.rotation.set(0, g.alongX ? 0 : PI * 0.5, 0);
          pose.scale.set(0.6 + 0.35 * Math.sin(t * 2.2 + g.phase), 1, 1);
          pose.updateMatrix();
          glintMesh.setMatrixAt(i, pose.matrix);
        }
        glintMesh.count = n;
        glintMesh.visible = true;
        glintMesh.instanceMatrix.needsUpdate = true;
      } else {
        glintMesh.visible = false;
      }

      // 烽燧烟缕
      if (showFx && allSmokes.length) {
        let idx = 0;
        for (let i = 0; i < allSmokes.length && idx + 3 <= maxSmokes; i++) {
          const s = allSmokes[i];
          for (let k = 0; k < 3; k++) {
            const p = ((t * 0.45 + k / 3 + i * 0.17) % 1);
            pose.position.set(s[0] + p * 0.85, s[1] + p * 2.6, s[2] + Math.sin(t + k) * 0.2);
            pose.rotation.set(0, t * 0.5, 0);
            pose.scale.setScalar(0.55 + p * 1.15);
            pose.updateMatrix();
            smokeMesh.setMatrixAt(idx++, pose.matrix);
          }
        }
        smokeMesh.count = idx;
        smokeMesh.visible = idx > 0;
        smokeMesh.instanceMatrix.needsUpdate = true;
      } else {
        smokeMesh.visible = false;
      }

      // 天气粒子
      const effWeather = currentWeather === 'clear' && currentSeason === 'winter' ? 'frost' : currentWeather;
      if (showFx && effWeather !== 'clear') {
        const count = effWeather === 'dry' ? 28 : effWeather === 'plague' ? 32 : 72;
        const wSpan = Math.min(80, Math.max(24, worldSpanX));
        const dSpan = Math.min(64, Math.max(24, worldSpanZ));
        for (let i = 0; i < count; i++) {
          const seed = i * 31.7;
          let px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1;
          if (effWeather === 'sand') {
            px = ((seed * 17 + t * 14) % wSpan) - wSpan * 0.5;
            py = 1.0 + (i % 7) * 0.9;
            pz = ((seed * 11) % dSpan) - dSpan * 0.5;
            ry = PI * 0.5; sx = 0.8; sy = 0.6; sz = 2.6;
          } else if (effWeather === 'flood') {
            px = ((seed * 13 + t * 2.5) % wSpan) - wSpan * 0.5;
            py = 10 - ((seed * 7 + t * 16) % 10);
            pz = ((seed * 19) % dSpan) - dSpan * 0.5;
            rx = PI * 0.42; rz = 0.14; sx = 0.55; sy = 0.55; sz = 1.9;
          } else if (effWeather === 'frost') {
            px = ((seed * 15 + Math.sin(t + i) * 2.1) % wSpan) - wSpan * 0.5;
            py = 9 - ((seed * 5 + t * 2.2) % 9);
            pz = ((seed * 23) % dSpan) - dSpan * 0.5;
            sx = 1.4; sy = 1.4; sz = 0.22;
          } else {
            px = ((seed * 11 + t * 2.8) % wSpan) - wSpan * 0.5;
            py = 0.8 + (i % 5) * 1.1;
            pz = ((seed * 17) % dSpan) - dSpan * 0.5;
            sx = 1.1; sy = 0.8; sz = 1.1;
          }
          pose.position.set(px, py, pz);
          pose.rotation.set(rx, ry, rz);
          pose.scale.set(sx, sy, sz);
          pose.updateMatrix();
          weatherMesh.setMatrixAt(i, pose.matrix);
        }
        weatherMesh.count = count;
        weatherMesh.visible = true;
        weatherMesh.instanceMatrix.needsUpdate = true;
      } else {
        weatherMesh.visible = false;
      }
    }

    function updateChunk(cx, cz, clearedSet) {
      if (disposed) return false;
      const rec = chunkMap.get(cKey(cx, cz));
      if (!rec) return false;
      if (clearedSet instanceof Set) currentCleared = new Set(clearedSet);
      else if (Array.isArray(clearedSet)) currentCleared = new Set(clearedSet);
      buildChunk(rec);
      refreshDynamicRefs();
      return true;
    }

    function rebuildCleared(clearedArray) {
      if (disposed) return [];
      const next = new Set(Array.isArray(clearedArray) ? clearedArray : clearedArray instanceof Set ? clearedArray : []);
      const dirtyKeys = new Set();
      for (const id of next) {
        if (!currentCleared.has(id)) {
          const ks = resourceIdToChunks.get(id);
          if (ks) for (const k of ks) dirtyKeys.add(k);
        }
      }
      for (const id of currentCleared) {
        if (!next.has(id)) {
          const ks = resourceIdToChunks.get(id);
          if (ks) for (const k of ks) dirtyKeys.add(k);
        }
      }
      currentCleared = next;
      const rebuilt = [];
      for (const key of dirtyKeys) {
        const rec = chunkMap.get(key);
        if (!rec) continue;
        buildChunk(rec);
        rebuilt.push(key);
      }
      if (rebuilt.length) refreshDynamicRefs();
      return rebuilt;
    }

    function setFrustum(camera, shadow = false) {
      if (shadow || !camera) {
        for (const rec of chunks) rec.group.visible = true;
        lastVisibleChunks = chunks.length;
        return { visibleChunks: chunks.length, totalChunks: chunks.length };
      }
      camera.updateMatrixWorld?.();
      projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreen);
      let vis = 0;
      for (const rec of chunks) {
        const inside = frustum.intersectsBox(rec.bounds);
        rec.group.visible = inside;
        if (inside) vis++;
      }
      lastVisibleChunks = vis;
      return { visibleChunks: vis, totalChunks: chunks.length };
    }

    function setLod(lod = 0) {
      currentLod = clamp(Math.round(Number(lod) || 0), 0, 2);
      applyLod();
      return currentLod;
    }

    function stats() {
      let tris = 0, verts = 0;
      for (const rec of chunks) {
        tris += rec.triangles;
        verts += rec.vertices;
      }
      return {
        biome: biomeId,
        chunkSize: CHUNK_SIZE,
        chunkCount: chunks.length,
        visibleChunks: lastVisibleChunks || chunks.length,
        triangles: tris,
        vertices: verts,
        drawCalls: chunks.length * (currentLod === 0 ? 2 : 1) + 4,
        rebuilds: totalRebuilds,
        lod: currentLod,
        tod: currentTod,
        weather: currentWeather,
        season: currentSeason,
        disposed
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      for (const rec of chunks) {
        for (const wg of rec.wheelGroups) rec.group.remove(wg);
        rec.wheelGroups.length = 0;
        for (const m of rec.meshes) {
          if (m.parent) m.parent.remove(m);
          if (m.geometry) m.geometry.dispose();
        }
        rec.meshes.length = 0;
        group.remove(rec.group);
      }
      if (useTown) {
        const assets=new Set();
        townGroup.traverse(o=>{
          if(o.isInstancedMesh) assets.add(o);
          if(o.geometry) assets.add(o.geometry);
          if(o.material) {
            assets.add(o.material);
            if(o.material.map) assets.add(o.material.map);
          }
        });
        group.remove(townGroup);
        for(const asset of assets)asset.dispose();
      }
      borderGroup.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
      });
      group.remove(borderGroup);
      group.remove(glintMesh, smokeMesh, weatherMesh, lanternPoints);
      glintGeo.dispose();
      smokeGeo.dispose();
      weatherGeo.dispose();
      lanternGeo.dispose();
      sharedMat.dispose();
      detailMat.dispose();
      borderMat.dispose();
      glintMat.dispose();
      smokeMat.dispose();
      weatherMat.dispose();
      lanternMat.dispose();
      chunks.length = 0;
      chunkMap.clear();
      resourceIdToChunks.clear();
    }

    return {
      group,
      chunks,
      chunkSize: CHUNK_SIZE,
      update,
      updateChunk,
      rebuildCleared,
      setFrustum,
      setLod,
      setLighting,
      stats,
      dispose
    };
  }

  root.makeCountyArt = makeCountyArt;
  root.countyVariantArt = {
    variantFor,
    houseProps,
    shopProps,
    farmProps,
    treeProps,
    makeScaffoldGroup,
    makeCaravanGroup,
    draw2D
  };
})(globalThis);
