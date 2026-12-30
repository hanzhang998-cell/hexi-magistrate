// 《河西守令》程序化微缩沙盘材质与做旧纹理图集
// 浏览器端使用离屏 <canvas> 生成高精度手工模型做旧贴图与凹凸/粗糙度贴图；
// 无 document 的 Node 测试环境下自动降级为 THREE.DataTexture。

import * as THREE from 'three';
import { PALETTE } from './contracts.js';

let cachedAtlas = null;

// 确定性哈希与周期性二维噪声（保证四方连续无缝平铺 wrapS/wrapT）
function hash2D(ix, iy, seed = 1) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min = 0, max = 255) {
  return v < min ? min : v > max ? max : v;
}

function periodicNoise(x, y, periodX, periodY, seed = 1) {
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const x0 = ((Math.floor(x) % periodX) + periodX) % periodX;
  const y0 = ((Math.floor(y) % periodY) + periodY) % periodY;
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;

  const u = smoothstep(fx);
  const v = smoothstep(fy);

  const n00 = hash2D(x0, y0, seed);
  const n10 = hash2D(x1, y0, seed);
  const n01 = hash2D(x0, y1, seed);
  const n11 = hash2D(x1, y1, seed);

  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
}

function periodicFbm(u, v, baseFreqX, baseFreqY, octaves = 4, seed = 1) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise(u * fx, v * fy, fx, fy, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function hexToRgb(hex) {
  return {
    r: (hex >> 16) & 255,
    g: (hex >> 8) & 255,
    b: hex & 255
  };
}

function configureTexture(tex, { isColor = true, repeatX = 1, repeatY = 1, clampEdge = false } = {}) {
  tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makePixelTexture(width, height, pixelShader, opts = {}) {
  const hasDOM = typeof document !== 'undefined' && typeof document.createElement === 'function';
  const w = hasDOM ? width : Math.min(width, 64);
  const h = hasDOM ? height : Math.min(height, 64);

  if (hasDOM) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;
    const out = { r: 128, g: 128, b: 128, a: 255 };

    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        pixelShader(u, v, x, y, w, h, out);
        const idx = (y * w + x) * 4;
        data[idx] = clamp(out.r | 0);
        data[idx + 1] = clamp(out.g | 0);
        data[idx + 2] = clamp(out.b | 0);
        data[idx + 3] = clamp(out.a === undefined ? 255 : out.a | 0);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    if (typeof opts.postDraw === 'function') {
      opts.postDraw(ctx, w, h);
    }
    const tex = new THREE.CanvasTexture(canvas);
    return configureTexture(tex, opts);
  }

  // Node 无头降级：返回真实有效的 THREE.DataTexture
  const data = new Uint8Array(w * h * 4);
  const out = { r: 128, g: 128, b: 128, a: 255 };
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      pixelShader(u, v, x, y, w, h, out);
      const idx = (y * w + x) * 4;
      data[idx] = clamp(out.r | 0);
      data[idx + 1] = clamp(out.g | 0);
      data[idx + 2] = clamp(out.b | 0);
      data[idx + 3] = clamp(out.a === undefined ? 255 : out.a | 0);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  return configureTexture(tex, opts);
}

// 1. 斑驳版筑夯土纹理（横向夯筑层理 + 砂砾颗粒 + 风雨侵蚀痕）
function buildRammedEarthTextures() {
  const baseCol = hexToRgb(PALETTE.rammedEarth);
  const darkCol = hexToRgb(PALETTE.rammedEarthDark);
  const lightCol = hexToRgb(PALETTE.plasterPatch);

  const map = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    const warp = (periodicFbm(u, v, 4, 4, 3, 11) - 0.5) * 0.045;
    const layerPos = (v + warp) * 14.0;
    const layerFrac = layerPos - Math.floor(layerPos);
    const seam = Math.exp(-Math.pow((layerFrac - 0.08) * 11, 2));
    const bandTone = periodicNoise(0.5, Math.floor(layerPos), 2, 14, 23);
    const grit = periodicFbm(u, v, 32, 32, 3, 37);
    const streak = periodicFbm(u, v, 12, 3, 3, 53);

    let t = 0.42 + (bandTone - 0.5) * 0.34 + (grit - 0.5) * 0.28 + (streak - 0.5) * 0.18 - seam * 0.32;
    t = Math.max(0, Math.min(1, t));

    let r = lerp(darkCol.r, baseCol.r, Math.min(1, t * 1.45));
    let g = lerp(darkCol.g, baseCol.g, Math.min(1, t * 1.45));
    let b = lerp(darkCol.b, baseCol.b, Math.min(1, t * 1.45));

    if (t > 0.68) {
      const ht = (t - 0.68) / 0.32;
      r = lerp(r, lightCol.r, ht * 0.42);
      g = lerp(g, lightCol.g, ht * 0.42);
      b = lerp(b, lightCol.b, ht * 0.42);
    }

    // 细碎白垩砂砾点
    const pebble = periodicNoise(u * 96, v * 96, 96, 96, 71);
    if (pebble > 0.89) {
      r += 24;
      g += 20;
      b += 16;
    } else if (pebble < 0.09) {
      r -= 22;
      g -= 18;
      b -= 14;
    }

    out.r = r;
    out.g = g;
    out.b = b;
    out.a = 255;
  });

  const bumpMap = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const warp = (periodicFbm(u, v, 4, 4, 3, 11) - 0.5) * 0.045;
      const layerPos = (v + warp) * 14.0;
      const layerFrac = layerPos - Math.floor(layerPos);
      const seam = Math.exp(-Math.pow((layerFrac - 0.08) * 12, 2));
      const grit = periodicFbm(u, v, 40, 40, 3, 37);
      const pit = periodicNoise(u * 64, v * 64, 64, 64, 89);
      let hVal = 138 + (grit - 0.5) * 76 - seam * 65 - (pit < 0.14 ? 42 : 0);
      out.r = out.g = out.b = hVal;
      out.a = 255;
    },
    { isColor: false }
  );

  const roughnessMap = makePixelTexture(
    256,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const grit = periodicFbm(u, v, 24, 24, 3, 97);
      const val = 195 + (grit - 0.5) * 48;
      out.r = out.g = out.b = val;
      out.a = 255;
    },
    { isColor: false }
  );

  return { map, bumpMap, roughnessMap };
}

// 2. 参考图标志性「浅色剥落抹灰斑驳墙芯」纹理（底层夯土 + 表层剥落浅色灰泥）
function buildPlasterWallTextures() {
  const earth = hexToRgb(PALETTE.rammedEarth);
  const earthDark = hexToRgb(PALETTE.rammedEarthDark);
  const plaster = hexToRgb(PALETTE.plasterPatch);
  const plasterBright = hexToRgb(PALETTE.whiteWall);

  const evalMask = (u, v) => {
    const n1 = periodicFbm(u, v, 3, 3, 4, 131);
    const n2 = periodicFbm(u, v, 9, 9, 3, 149);
    // 墙根与局部更容易剥落露出深色夯土（与参考图城墙一致）
    const heightBias = (1.0 - v) * 0.24 - (v > 0.72 ? (v - 0.72) * 0.65 : 0);
    return n1 * 0.72 + n2 * 0.28 + heightBias;
  };

  const map = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    const m = evalMask(u, v);
    const grit = periodicFbm(u, v, 28, 28, 3, 163);
    const layer = Math.sin((v + (grit - 0.5) * 0.04) * Math.PI * 24) * 0.5 + 0.5;

    if (m > 0.48) {
      // 表层残存浅杏黄抹灰层
      const rim = m < 0.53 ? (0.53 - m) / 0.05 : 0;
      const tone = 0.35 + grit * 0.45;
      let r = lerp(plaster.r, plasterBright.r, tone * 0.55);
      let g = lerp(plaster.g, plasterBright.g, tone * 0.55);
      let b = lerp(plaster.b, plasterBright.b, tone * 0.55);
      // 剥落边缘风化深色水渍圈
      r -= rim * 34;
      g -= rim * 30;
      b -= rim * 25;
      out.r = r;
      out.g = g;
      out.b = b;
    } else {
      // 剥落露出的版筑夯土底芯
      const t = clamp((grit * 0.65 + layer * 0.35) * 255) / 255;
      out.r = lerp(earthDark.r, earth.r, t);
      out.g = lerp(earthDark.g, earth.g, t);
      out.b = lerp(earthDark.b, earth.b, t);
    }
    out.a = 255;
  });

  const bumpMap = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const m = evalMask(u, v);
      const grit = periodicFbm(u, v, 32, 32, 3, 163);
      const coatStep = m > 0.5 ? 168 : m > 0.47 ? lerp(102, 168, (m - 0.47) / 0.03) : 102;
      out.r = out.g = out.b = coatStep + (grit - 0.5) * 44;
      out.a = 255;
    },
    { isColor: false }
  );

  return { map, bumpMap };
}

// 3. 白墙抹灰与西北土坯砖纹理
function buildWhiteAndAdobeTextures() {
  const whiteBase = hexToRgb(PALETTE.whiteWall);
  const dustCol = hexToRgb(PALETTE.sandMid);

  const whiteWall = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    const trowel = periodicFbm(u, v, 6, 12, 4, 211);
    const fine = periodicFbm(u, v, 32, 32, 2, 223);
    const bottomDust = v > 0.72 ? Math.pow((v - 0.72) / 0.28, 1.4) * 0.42 : 0;
    let r = whiteBase.r + (trowel - 0.5) * 22 + (fine - 0.5) * 12;
    let g = whiteBase.g + (trowel - 0.5) * 20 + (fine - 0.5) * 11;
    let b = whiteBase.b + (trowel - 0.5) * 18 + (fine - 0.5) * 10;
    r = lerp(r, dustCol.r, bottomDust);
    g = lerp(g, dustCol.g, bottomDust);
    b = lerp(b, dustCol.b, bottomDust);
    out.r = r;
    out.g = g;
    out.b = b;
    out.a = 255;
  });

  const whiteWallBump = makePixelTexture(
    256,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const trowel = periodicFbm(u, v, 8, 16, 3, 211);
      out.r = out.g = out.b = 132 + (trowel - 0.5) * 52;
      out.a = 255;
    },
    { isColor: false }
  );

  // 西北土坯墙（平顶民居/常平仓：隐约透出泥砖砌缝与麦秸颗粒）
  const adobeBase = { r: 207, g: 165, b: 120 };
  const adobeDark = { r: 168, g: 124, b: 84 };
  const adobeBrick = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    const rows = 16;
    const cols = 8;
    const ry = v * rows;
    const rowIdx = Math.floor(ry);
    const fy = ry - rowIdx;
    const stagger = (rowIdx % 2) * 0.5;
    const rx = u * cols + stagger;
    const colIdx = Math.floor(rx);
    const fx = rx - colIdx;

    const slurry = periodicFbm(u, v, 5, 5, 4, 241);
    const mortar = (fy < 0.11 || fx < 0.07) ? 1 : 0;
    const brickTone = hash2D(colIdx % cols, rowIdx % rows, 251);
    const straw = periodicNoise(u * 80, v * 40, 80, 40, 263);

    // 外层抹有一层薄黄泥浆，仅隐约露出土坯砖缝
    const brickVis = clamp((0.35 + (slurry - 0.45) * 0.9) * 255) / 255;
    let r = lerp(adobeDark.r, adobeBase.r, 0.4 + brickTone * 0.45);
    let g = lerp(adobeDark.g, adobeBase.g, 0.4 + brickTone * 0.45);
    let b = lerp(adobeDark.b, adobeBase.b, 0.4 + brickTone * 0.45);

    if (mortar) {
      r -= 16 * brickVis;
      g -= 14 * brickVis;
      b -= 11 * brickVis;
    }
    if (straw > 0.9) {
      r += 20;
      g += 17;
      b += 8;
    }
    out.r = r + (slurry - 0.5) * 20;
    out.g = g + (slurry - 0.5) * 16;
    out.b = b + (slurry - 0.5) * 13;
    out.a = 255;
  });

  const adobeBrickBump = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const rows = 16;
      const cols = 8;
      const ry = v * rows;
      const rowIdx = Math.floor(ry);
      const fy = ry - rowIdx;
      const fx = (u * cols + (rowIdx % 2) * 0.5) % 1;
      const mortar = fy < 0.11 || fx < 0.07 ? 1 : 0;
      const grit = periodicFbm(u, v, 24, 24, 3, 241);
      out.r = out.g = out.b = 136 - mortar * 26 + (grit - 0.5) * 48;
      out.a = 255;
    },
    { isColor: false }
  );

  return { whiteWall, whiteWallBump, adobeBrick, adobeBrickBump };
}

// 4. 深青灰筒瓦凹凸瓦垄纹理（带灰白勾缝、板瓦沟槽落尘与屋檐做旧）
function buildSlateTileTextures() {
  const darkSlate = hexToRgb(PALETTE.slateTileDark);
  const midSlate = hexToRgb(PALETTE.slateTileMid);
  const ridgeSlate = hexToRgb(PALETTE.slateTileRidge);
  const dust = hexToRgb(PALETTE.sandMid);

  const cols = 16;
  const rows = 12;

  const map = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    const cu = u * cols;
    const colIdx = Math.floor(cu);
    const fx = cu - colIdx; // 0..1 单列瓦垄周期

    const rv = v * rows;
    const rowIdx = Math.floor(rv);
    const fy = rv - rowIdx; // 0..1 单节瓦片叠瓦周期

    // 中央凸起筒瓦 (fx in 0.28..0.72)，两侧下凹板瓦水沟
    const distCenter = Math.abs(fx - 0.5);
    const isRidge = distCenter < 0.21;
    const ridgeProfile = isRidge
      ? Math.sqrt(Math.max(0, 1 - Math.pow(distCenter / 0.21, 2)))
      : 0;
    const valleyProfile = !isRidge
      ? Math.cos(((distCenter - 0.21) / 0.29) * (Math.PI * 0.5))
      : 0;

    const tileVar = hash2D(colIdx % cols, rowIdx % rows, 307);
    const weather = periodicFbm(u, v, 6, 6, 3, 313);
    const overlapLip = fy < 0.13 ? (0.13 - fy) / 0.13 : 0;
    const mortarEdge = Math.abs(distCenter - 0.21) < 0.032 ? 1 : 0;

    let r;
    let g;
    let b;
    if (isRidge) {
      // 筒瓦高光脊背泛出清冷青灰光泽
      const t = 0.25 + ridgeProfile * 0.65 + (tileVar - 0.5) * 0.16;
      r = lerp(midSlate.r, ridgeSlate.r, clamp(t * 255) / 255);
      g = lerp(midSlate.g, ridgeSlate.g, clamp(t * 255) / 255);
      b = lerp(midSlate.b, ridgeSlate.b, clamp(t * 255) / 255);
    } else {
      // 板瓦瓦沟深青灰并略积戈壁浮尘
      const t = 0.15 + valleyProfile * 0.45 + (tileVar - 0.5) * 0.14;
      r = lerp(darkSlate.r, midSlate.r, clamp(t * 255) / 255);
      g = lerp(darkSlate.g, midSlate.g, clamp(t * 255) / 255);
      b = lerp(darkSlate.b, midSlate.b, clamp(t * 255) / 255);

      const dustAmt = (1 - valleyProfile) * 0.22 * weather;
      r = lerp(r, dust.r, dustAmt);
      g = lerp(g, dust.g, dustAmt);
      b = lerp(b, dust.b, dustAmt);
    }

    // 灰白瓦缝勾灰
    if (mortarEdge) {
      r = lerp(r, 178, 0.36);
      g = lerp(g, 184, 0.36);
      b = lerp(b, 186, 0.36);
    }

    // 横向叠瓦阶梯暗影与瓦唇亮边
    if (fy < 0.07) {
      r *= 0.68;
      g *= 0.68;
      b *= 0.7;
    } else if (fy < 0.13) {
      r += overlapLip * 20;
      g += overlapLip * 22;
      b += overlapLip * 24;
    }

    // 屋檐下缘轻微风化泛暖灰
    const eaveAge = v > 0.82 ? ((v - 0.82) / 0.18) * 0.24 : 0;
    r = lerp(r, dust.r, eaveAge * weather);
    g = lerp(g, dust.g, eaveAge * weather);
    b = lerp(b, dust.b, eaveAge * weather);

    out.r = r;
    out.g = g;
    out.b = b;
    out.a = 255;
  });

  const bumpMap = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const fx = (u * cols) % 1;
      const fy = (v * rows) % 1;
      const distCenter = Math.abs(fx - 0.5);
      const isRidge = distCenter < 0.21;
      const ridgeH = isRidge
        ? 150 + Math.sqrt(Math.max(0, 1 - Math.pow(distCenter / 0.21, 2))) * 92
        : 74 + (1 - (distCenter - 0.21) / 0.29) * 36;
      const stepDrop = fy < 0.08 ? -38 : fy * 16;
      out.r = out.g = out.b = ridgeH + stepDrop;
      out.a = 255;
    },
    { isColor: false }
  );

  const roughnessMap = makePixelTexture(
    256,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const fx = (u * cols) % 1;
      const distCenter = Math.abs(fx - 0.5);
      const isRidge = distCenter < 0.21;
      const noise = periodicFbm(u, v, 16, 16, 2, 331);
      // 筒瓦脊背较温润泛天光高光，瓦沟积尘更粗糙哑光
      out.r = out.g = out.b = (isRidge ? 112 : 196) + (noise - 0.5) * 34;
      out.a = 255;
    },
    { isColor: false }
  );

  return { map, bumpMap, roughnessMap };
}

// 5. 砖缝积沙的不规则青石板古道纹理
function buildStoneRoadTextures() {
  const sandCol = hexToRgb(PALETTE.sandMid);
  const sandLightCol = hexToRgb(PALETTE.sandLight);

  // 错缝不规则青石块网格计算
  const evalSlab = (u, v) => {
    const rows = 7;
    const warpU = u + (periodicFbm(u, v, 4, 4, 2, 401) - 0.5) * 0.035;
    const warpV = v + (periodicFbm(u, v, 4, 4, 2, 409) - 0.5) * 0.035;

    const ry = warpV * rows;
    const rIdx = ((Math.floor(ry) % rows) + rows) % rows;
    const fy = ry - Math.floor(ry);

    const colsInRow = rIdx % 2 === 0 ? 5 : 4;
    const rowShift = hash2D(rIdx, 7, 419) * 0.65;
    const rx = warpU * colsInRow + rowShift;
    const cIdx = ((Math.floor(rx) % colsInRow) + colsInRow) % colsInRow;
    const fx = rx - Math.floor(rx);

    const edgeDist = Math.min(fx, 1 - fx, fy * 0.85, (1 - fy) * 0.85);
    const chipNoise = periodicFbm(u, v, 24, 24, 3, 431) * 0.045;
    const seamWidth = 0.068 + chipNoise;
    const isJoint = edgeDist < seamWidth;
    const bevel = isJoint ? 0 : Math.min(1, (edgeDist - seamWidth) / 0.09);
    const stoneSeed = hash2D(cIdx, rIdx, 443);
    return { isJoint, bevel, stoneSeed };
  };

  const map = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    const { isJoint, bevel, stoneSeed } = evalSlab(u, v);
    const grain = periodicFbm(u, v, 28, 28, 3, 457);
    const dustPatch = periodicFbm(u, v, 5, 5, 3, 463);

    if (isJoint) {
      // 砖缝积满沙漠细黄沙
      out.r = lerp(sandCol.r - 14, sandLightCol.r, grain);
      out.g = lerp(sandCol.g - 14, sandLightCol.g, grain);
      out.b = lerp(sandCol.b - 12, sandLightCol.b, grain);
    } else {
      // 暖灰褐与青石交错的古道石板
      const warmShift = (stoneSeed - 0.5) * 28;
      let r = 150 + warmShift + (grain - 0.5) * 26;
      let g = 138 + warmShift * 0.82 + (grain - 0.5) * 24;
      let b = 121 + warmShift * 0.58 + (grain - 0.5) * 22;

      // 石板边缘磨损发亮或泛沙色
      r = lerp(sandCol.r, r + (1 - bevel) * 14, 0.35 + bevel * 0.65);
      g = lerp(sandCol.g, g + (1 - bevel) * 12, 0.35 + bevel * 0.65);
      b = lerp(sandCol.b, b + (1 - bevel) * 10, 0.35 + bevel * 0.65);

      // 局部风沙漫上石面
      if (dustPatch > 0.64) {
        const dt = ((dustPatch - 0.64) / 0.36) * 0.52;
        r = lerp(r, sandLightCol.r, dt);
        g = lerp(g, sandLightCol.g, dt);
        b = lerp(b, sandLightCol.b, dt);
      }

      out.r = r;
      out.g = g;
      out.b = b;
    }
    out.a = 255;
  });

  const bumpMap = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const { isJoint, bevel, stoneSeed } = evalSlab(u, v);
      const grain = periodicFbm(u, v, 32, 32, 3, 457);
      if (isJoint) {
        out.r = out.g = out.b = 64 + grain * 26;
      } else {
        out.r = out.g = out.b = 112 + bevel * (68 + stoneSeed * 28) + (grain - 0.5) * 26;
      }
      out.a = 255;
    },
    { isColor: false }
  );

  const roughnessMap = makePixelTexture(
    256,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const { isJoint, bevel } = evalSlab(u, v);
      // 车马磨光的青石中心略温润，积沙石缝完全哑光
      out.r = out.g = out.b = isJoint ? 238 : 158 + (1 - bevel) * 52;
      out.a = 255;
    },
    { isColor: false }
  );

  return { map, bumpMap, roughnessMap };
}

// 6. 沙漠风纹黄沙纹理、绿洲沃土与水波纹贴图
function buildTerrainAndWaterTextures() {
  const sLight = hexToRgb(PALETTE.sandLight);
  const sMid = hexToRgb(PALETTE.sandMid);
  const sDark = hexToRgb(PALETTE.sandDark);

  const desertSand = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const turb = periodicFbm(u, v, 4, 4, 3, 503);
      // 风吹沙垄细密斜向沙波纹
      const phase = (u * 14 + v * 22 + (turb - 0.5) * 2.4) * Math.PI * 2;
      const ripple = Math.pow(Math.sin(phase) * 0.5 + 0.5, 1.35);
      const fine = periodicNoise(u * 128, v * 128, 128, 128, 521);

      const t = clamp((0.35 + ripple * 0.4 + (turb - 0.5) * 0.32 + (fine - 0.5) * 0.14) * 255) / 255;
      if (t < 0.5) {
        const k = t * 2;
        out.r = lerp(sDark.r, sMid.r, k);
        out.g = lerp(sDark.g, sMid.g, k);
        out.b = lerp(sDark.b, sMid.b, k);
      } else {
        const k = (t - 0.5) * 2;
        out.r = lerp(sMid.r, sLight.r, k);
        out.g = lerp(sMid.g, sLight.g, k);
        out.b = lerp(sMid.b, sLight.b, k);
      }
      out.a = 255;
    },
    { repeatX: 10, repeatY: 10 }
  );

  const desertSandBump = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const turb = periodicFbm(u, v, 4, 4, 3, 503);
      const phase = (u * 14 + v * 22 + (turb - 0.5) * 2.4) * Math.PI * 2;
      const ripple = Math.pow(Math.sin(phase) * 0.5 + 0.5, 1.35);
      const fine = periodicNoise(u * 96, v * 96, 96, 96, 521);
      out.r = out.g = out.b = 96 + ripple * 76 + (fine - 0.5) * 30;
      out.a = 255;
    },
    { isColor: false, repeatX: 10, repeatY: 10 }
  );

  const oasisCol = hexToRgb(PALETTE.oasisBank);
  const oliveCol = hexToRgb(PALETTE.foliageOlive);
  const oasisSoil = makePixelTexture(256, 256, (u, v, _x, _y, _w, _h, out) => {
    const clod = periodicFbm(u, v, 10, 10, 4, 547);
    const moss = periodicFbm(u, v, 5, 5, 3, 557);
    out.r = lerp(oasisCol.r - 18, oliveCol.r + 12, moss * 0.55) + (clod - 0.5) * 24;
    out.g = lerp(oasisCol.g - 14, oliveCol.g + 16, moss * 0.55) + (clod - 0.5) * 22;
    out.b = lerp(oasisCol.b - 14, oliveCol.b + 8, moss * 0.55) + (clod - 0.5) * 18;
    out.a = 255;
  });

  const waterCol = hexToRgb(PALETTE.oasisWater);
  const waterRipple = makePixelTexture(
    256,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const w1 = Math.sin((u * 6 + v * 4) * Math.PI * 2);
      const w2 = Math.cos((u * 5 - v * 7) * Math.PI * 2);
      const n = periodicFbm(u, v, 8, 8, 3, 577);
      const caustic = Math.pow(Math.max(0, (w1 + w2) * 0.25 + n * 0.6), 1.6);
      out.r = waterCol.r + caustic * 54;
      out.g = waterCol.g + caustic * 64;
      out.b = waterCol.b + caustic * 58;
      out.a = 255;
    },
    { repeatX: 4, repeatY: 4 }
  );

  const waterRippleBump = makePixelTexture(
    256,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const w1 = Math.sin((u * 6 + v * 4) * Math.PI * 2);
      const w2 = Math.cos((u * 5 - v * 7) * Math.PI * 2);
      const n = periodicFbm(u, v, 10, 10, 3, 577);
      out.r = out.g = out.b = 128 + (w1 + w2) * 26 + (n - 0.5) * 58;
      out.a = 255;
    },
    { isColor: false, repeatX: 4, repeatY: 4 }
  );

  return { desertSand, desertSandBump, oasisSoil, waterRipple, waterRippleBump };
}

// 7. 原木纹理、胡桃木展台木纹与地质岩层剖面纹理
function buildTimberAndPlinthTextures() {
  const tDark = hexToRgb(PALETTE.timberDark);
  const tWarm = hexToRgb(PALETTE.timberWarm);

  const timber = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    const planks = 6;
    const py = v * planks;
    const pIdx = Math.floor(py);
    const fy = py - pIdx;
    const plankVar = hash2D(pIdx, 3, 601);

    const grainWave = periodicFbm(u, v, 3, 24, 3, 613);
    const ring = Math.sin((v * 42 + grainWave * 5.5 + plankVar * 6) * Math.PI * 2) * 0.5 + 0.5;
    const fiber = periodicNoise(u * 16, v * 120, 16, 120, 619);
    const seam = fy < 0.045 || fy > 0.965 ? 1 : 0;

    const t = clamp((0.28 + ring * 0.42 + (fiber - 0.5) * 0.22 + (plankVar - 0.5) * 0.2) * 255) / 255;
    let r = lerp(tDark.r, tWarm.r + 18, t);
    let g = lerp(tDark.g, tWarm.g + 14, t);
    let b = lerp(tDark.b, tWarm.b + 10, t);
    if (seam) {
      r *= 0.52;
      g *= 0.52;
      b *= 0.52;
    }
    out.r = r;
    out.g = g;
    out.b = b;
    out.a = 255;
  });

  const timberBump = makePixelTexture(
    512,
    512,
    (u, v, _x, _y, _w, _h, out) => {
      const fy = (v * 6) % 1;
      const seam = fy < 0.045 || fy > 0.965 ? 1 : 0;
      const fiber = periodicFbm(u, v, 8, 64, 3, 613);
      out.r = out.g = out.b = (seam ? 54 : 138) + (fiber - 0.5) * 56;
      out.a = 255;
    },
    { isColor: false }
  );

  // 博物馆深胡桃木底座纹理
  const wBase = hexToRgb(PALETTE.plinthWood);
  const walnutWood = makePixelTexture(
    512,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const wave = periodicFbm(u, v, 2, 14, 4, 641);
      const ring = Math.sin((v * 26 + wave * 4.2) * Math.PI * 2) * 0.5 + 0.5;
      const fine = periodicNoise(u * 24, v * 96, 24, 96, 647);
      const k = 0.68 + ring * 0.48 + (fine - 0.5) * 0.16;
      out.r = wBase.r * k + 10 * ring;
      out.g = wBase.g * k + 6 * ring;
      out.b = wBase.b * k + 4 * ring;
      out.a = 255;
    },
    { repeatX: 6, repeatY: 1 }
  );

  // 夯土砂岩地质剖面纹理（沙层 -> 黄土沉积层 -> 赭红砂岩 -> 砾石基岩）
  const strataCol = hexToRgb(PALETTE.plinthStrata);
  const sandCol = hexToRgb(PALETTE.sandMid);
  const earthCol = hexToRgb(PALETTE.rammedEarthDark);
  const earthStrata = makePixelTexture(
    512,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const fold = (periodicFbm(u, v, 4, 2, 3, 661) - 0.5) * 0.08;
      const sv = clamp((v + fold) * 255) / 255;
      const grit = periodicFbm(u, v, 32, 16, 3, 673);
      const band = Math.sin(sv * Math.PI * 18) * 0.5 + 0.5;

      let r;
      let g;
      let b;
      if (sv < 0.22) {
        const k = sv / 0.22;
        r = lerp(sandCol.r, earthCol.r + 24, k);
        g = lerp(sandCol.g, earthCol.g + 22, k);
        b = lerp(sandCol.b, earthCol.b + 16, k);
      } else if (sv < 0.62) {
        const k = (sv - 0.22) / 0.4;
        r = lerp(earthCol.r + 18, strataCol.r + 16, k) + (band - 0.5) * 22;
        g = lerp(earthCol.g + 12, strataCol.g + 10, k) + (band - 0.5) * 16;
        b = lerp(earthCol.b + 8, strataCol.b + 8, k) + (band - 0.5) * 12;
      } else {
        const k = (sv - 0.62) / 0.38;
        r = lerp(strataCol.r, 64, k);
        g = lerp(strataCol.g, 48, k);
        b = lerp(strataCol.b, 38, k);
      }

      const pebble = periodicNoise(u * 72, v * 36, 72, 36, 683);
      if (sv > 0.38 && sv < 0.72 && pebble > 0.87) {
        r += 28;
        g += 24;
        b += 20;
      }

      out.r = r + (grit - 0.5) * 22;
      out.g = g + (grit - 0.5) * 18;
      out.b = b + (grit - 0.5) * 15;
      out.a = 255;
    },
    { repeatX: 8, repeatY: 1 }
  );

  const earthStrataBump = makePixelTexture(
    256,
    128,
    (u, v, _x, _y, _w, _h, out) => {
      const fold = (periodicFbm(u, v, 4, 2, 3, 661) - 0.5) * 0.08;
      const band = Math.sin((v + fold) * Math.PI * 18) * 0.5 + 0.5;
      const grit = periodicFbm(u, v, 32, 16, 3, 673);
      out.r = out.g = out.b = 96 + band * 52 + (grit - 0.5) * 54;
      out.a = 255;
    },
    { isColor: false, repeatX: 8, repeatY: 1 }
  );

  return { timber, timberBump, walnutWood, earthStrata, earthStrataBump };
}

// 8. 靛蓝粗布棚纹理、战旗粗麻与胡商织锦驼毯纹理
function buildFabricTextures() {
  const indigo = hexToRgb(PALETTE.indigoAwning);

  const indigoCloth = makePixelTexture(512, 512, (u, v, _x, _y, _w, _h, out) => {
    // 经纬粗麻交织纹 + 布幅拼接缝 + 日晒泛白折痕
    const warp = Math.sin(u * Math.PI * 180) * 0.5 + 0.5;
    const weft = Math.sin(v * Math.PI * 180) * 0.5 + 0.5;
    const weave = (warp + weft) * 0.5;
    const panelFold = Math.sin(u * Math.PI * 8) * 0.5 + 0.5;
    const seam = Math.abs(((u * 4) % 1) - 0.5) < 0.016 ? 1 : 0;
    const sunFade = periodicFbm(u, v, 4, 4, 3, 701);

    // 檐口花边白蓝条纹
    const hemPattern =
      v > 0.88 && v < 0.94 && ((Math.floor(u * 32) + Math.floor(v * 64)) % 2 === 0);

    let r = indigo.r + (weave - 0.5) * 18 + panelFold * 16 + sunFade * 22;
    let g = indigo.g + (weave - 0.5) * 22 + panelFold * 20 + sunFade * 24;
    let b = indigo.b + (weave - 0.5) * 26 + panelFold * 24 + sunFade * 26;

    if (seam) {
      r -= 16;
      g -= 18;
      b -= 18;
    }
    if (hemPattern) {
      r = lerp(r, 222, 0.65);
      g = lerp(g, 214, 0.65);
      b = lerp(b, 198, 0.65);
    }
    out.r = r;
    out.g = g;
    out.b = b;
    out.a = 255;
  });

  const indigoClothBump = makePixelTexture(
    256,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const weave = (Math.sin(u * Math.PI * 120) + Math.sin(v * Math.PI * 120)) * 0.25 + 0.5;
      const fold = Math.sin(u * Math.PI * 8) * 0.5 + 0.5;
      out.r = out.g = out.b = 95 + fold * 55 + weave * 38;
      out.a = 255;
    },
    { isColor: false }
  );

  // 朱红迎风战旗（带泥金镶边与烽烟沙尘做旧）
  const flagCol = hexToRgb(PALETTE.crimsonFlag);
  const goldCol = hexToRgb(PALETTE.goldPlaque);
  const crimsonBanner = makePixelTexture(
    256,
    128,
    (u, v, _x, _y, _w, _h, out) => {
      const weave = periodicFbm(u, v, 24, 16, 2, 719);
      const smoke = u > 0.58 ? Math.pow((u - 0.58) / 0.42, 1.5) * 0.55 : 0;
      const border = v < 0.1 || v > 0.9 || u < 0.06;

      let r = flagCol.r + (weave - 0.5) * 28;
      let g = flagCol.g + (weave - 0.5) * 16;
      let b = flagCol.b + (weave - 0.5) * 14;

      if (border) {
        r = lerp(r, goldCol.r, 0.72);
        g = lerp(g, goldCol.g, 0.72);
        b = lerp(b, goldCol.b, 0.72);
      }
      // 旗尾硝烟做旧（呼应参考图红旗尾端深色烟熏质感）
      r = lerp(r, 52, smoke);
      g = lerp(g, 36, smoke);
      b = lerp(b, 26, smoke);

      out.r = r;
      out.g = g;
      out.b = b;
      out.a = 255;
    },
    { clampEdge: true }
  );

  // 西域粟特几何纹驼毯纹理
  const caravanRug = makePixelTexture(256, 256, (u, v, _x, _y, _w, _h, out) => {
    const weave = periodicNoise(u * 96, v * 96, 96, 96, 733);
    const border = u < 0.12 || u > 0.88 || v < 0.12 || v > 0.88;
    const innerFrame = Math.abs(u - 0.5) > 0.31 || Math.abs(v - 0.5) > 0.31;
    const diamond = Math.abs(((u * 4) % 1) - 0.5) + Math.abs(((v * 4) % 1) - 0.5);

    let r = 168;
    let g = 52;
    let b = 38;
    if (border) {
      r = 44;
      g = 78;
      b = 112;
    } else if (innerFrame) {
      r = 214;
      g = 164;
      b = 74;
    } else if (diamond < 0.34) {
      r = 224;
      g = 196;
      b = 138;
    } else if (diamond < 0.48) {
      r = 42;
      g = 80;
      b = 114;
    }

    out.r = r + (weave - 0.5) * 26;
    out.g = g + (weave - 0.5) * 22;
    out.b = b + (weave - 0.5) * 20;
    out.a = 255;
  });

  return { indigoCloth, indigoClothBump, crimsonBanner, caravanRug };
}

// 9. 黑底泥金牌匾纹理（「河西雄关」与「常平官署」）
function buildPlaqueTexture(titleText) {
  return makePixelTexture(
    512,
    256,
    (u, v, _x, _y, _w, _h, out) => {
      const grain = periodicFbm(u, v, 16, 6, 3, 761);
      const borderOuter = u < 0.045 || u > 0.955 || v < 0.09 || v > 0.91;
      const borderInner =
        !borderOuter &&
        (Math.abs(u - 0.075) < 0.012 ||
          Math.abs(u - 0.925) < 0.012 ||
          Math.abs(v - 0.15) < 0.022 ||
          Math.abs(v - 0.85) < 0.022);

      if (borderOuter || borderInner) {
        // 泥金雕花边线
        out.r = 196 + (grain - 0.5) * 34;
        out.g = 148 + (grain - 0.5) * 28;
        out.b = 64 + (grain - 0.5) * 18;
      } else {
        // 玄墨黑大漆木底
        out.r = 24 + grain * 14;
        out.g = 21 + grain * 12;
        out.b = 19 + grain * 11;
      }
      out.a = 255;
    },
    {
      clampEdge: true,
      postDraw(ctx, w, h) {
        // 四角回纹金饰
        ctx.strokeStyle = '#d9a74a';
        ctx.lineWidth = 3;
        const corners = [
          [44, 44],
          [w - 68, 44],
          [44, h - 68],
          [w - 68, h - 68]
        ];
        for (const [cx, cy] of corners) {
          ctx.strokeRect(cx, cy, 24, 24);
        }

        // 左侧朱砂官印小章
        ctx.fillStyle = '#b93224';
        ctx.fillRect(54, h * 0.5 - 18, 26, 36);
        ctx.strokeStyle = '#e8cfa6';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(57, h * 0.5 - 15, 20, 30);

        // 泥金榜书大字（带阴影浮雕厚度）
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 74px "Noto Serif SC", "Songti SC", "STSong", "KaiTi", serif';

        const chars = Array.from(titleText);
        const startX = 132;
        const endX = w - 88;
        const step = chars.length > 1 ? (endX - startX) / (chars.length - 1) : 0;

        for (let i = 0; i < chars.length; i++) {
          const px = startX + i * step;
          const py = h * 0.52;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          ctx.fillText(chars[i], px + 3, py + 4);

          const grad = ctx.createLinearGradient(px, py - 38, px, py + 38);
          grad.addColorStop(0, '#f5d584');
          grad.addColorStop(0.5, '#d9a74a');
          grad.addColorStop(1, '#a97728');
          ctx.fillStyle = grad;
          ctx.fillText(chars[i], px, py);
        }
      }
    }
  );
}

export function getTextureAtlas() {
  if (cachedAtlas) {
    return cachedAtlas;
  }

  const rammed = buildRammedEarthTextures();
  const plaster = buildPlasterWallTextures();
  const walls = buildWhiteAndAdobeTextures();
  const slate = buildSlateTileTextures();
  const road = buildStoneRoadTextures();
  const terrain = buildTerrainAndWaterTextures();
  const timber = buildTimberAndPlinthTextures();
  const fabric = buildFabricTextures();

  const plaqueGate = buildPlaqueTexture('河西雄关');
  const plaqueYamen = buildPlaqueTexture('常平官署');

  cachedAtlas = {
    rammedEarth: rammed.map,
    rammedEarthBump: rammed.bumpMap,
    rammedEarthRough: rammed.roughnessMap,

    plasterWall: plaster.map,
    plasterWallBump: plaster.bumpMap,

    whiteWall: walls.whiteWall,
    whiteWallBump: walls.whiteWallBump,
    adobeBrick: walls.adobeBrick,
    adobeBrickBump: walls.adobeBrickBump,

    slateTile: slate.map,
    slateTileBump: slate.bumpMap,
    slateTileRough: slate.roughnessMap,

    stoneRoad: road.map,
    stoneRoadBump: road.bumpMap,
    stoneRoadRough: road.roughnessMap,

    desertSand: terrain.desertSand,
    desertSandBump: terrain.desertSandBump,
    oasisSoil: terrain.oasisSoil,
    waterRipple: terrain.waterRipple,
    waterRippleBump: terrain.waterRippleBump,

    timber: timber.timber,
    timberBump: timber.timberBump,
    walnutWood: timber.walnutWood,
    earthStrata: timber.earthStrata,
    earthStrataBump: timber.earthStrataBump,

    indigoCloth: fabric.indigoCloth,
    indigoClothBump: fabric.indigoClothBump,
    crimsonBanner: fabric.crimsonBanner,
    caravanRug: fabric.caravanRug,

    plaqueGate,
    plaqueYamen
  };

  return cachedAtlas;
}
