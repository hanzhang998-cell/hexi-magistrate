// 《河西守令》写实微距标杆场景 —— 斑驳夯土雄关、楔石拱门与立体筒瓦歇山城楼 (fortress.js)
import * as THREE from 'three';
import { build3DTiledRoof } from './materials.js';

// ==================== 确定性伪随机与多频有机风化噪声 ====================
function createRng(seed = 101) {
  let s = (seed * 16807) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hash3(ix, iy, iz) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const lerp = (a, b, t) => a + (b - a) * t;
  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, ux);
  const x10 = lerp(c010, c110, ux);
  const x01 = lerp(c001, c101, ux);
  const x11 = lerp(c011, c111, ux);
  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz) * 2 - 1;
}

function fbm3(x, y, z, octaves = 3) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise3(x * freq, y * freq, z * freq);
    freq *= 2.13;
    amp *= 0.5;
  }
  return sum;
}

// 统一设置网格阴影（contactShadow 等透明贴地层除外）
function applyShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.userData.noShadow) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      } else {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    }
  });
}

// 生成带圆钝倒角与风化凹凸的有机夯土/石块几何体（彻底消除死直 CGI 棱角）
function createWeatheredBlockGeo(w, h, d, segX = 4, segY = 4, segZ = 3, amp = 0.018, taperTop = 1.0, seedOffset = 0) {
  const geo = new THREE.BoxGeometry(w, h, d, segX, segY, segZ);
  const pos = geo.attributes.position;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    const yNorm = (vy + hh) / Math.max(0.001, h); // 0..1
    const taper = 1 - (1 - taperTop) * yNorm;
    vx *= taper;
    vz *= taper;

    // 棱边圆钝化：越靠近顶角越向内微收
    const ex = Math.abs(vx) / Math.max(0.001, hw * taper);
    const ey = Math.abs(vy) / Math.max(0.001, hh);
    const ez = Math.abs(vz) / Math.max(0.001, hd * taper);
    const cornerness = Math.max(0, ex * ey + ey * ez + ex * ez - 1.15);
    const roundPull = cornerness * Math.min(w, h, d) * 0.065;
    vx -= Math.sign(vx) * roundPull * 0.6;
    vy -= Math.sign(vy) * roundPull * (vy > 0 ? 0.85 : 0.2);
    vz -= Math.sign(vz) * roundPull * 0.6;

    const n1 = fbm3((vx + seedOffset) * 2.4, (vy + seedOffset) * 2.6, vz * 2.4, 3);
    const n2 = fbm3((vx - seedOffset) * 5.2, vy * 1.8, (vz + seedOffset) * 5.2, 2);
    vx += n1 * amp;
    vy += n2 * amp * (yNorm > 0.8 ? 1.1 : 0.45);
    vz += n2 * amp;

    pos.setXYZ(i, vx, vy, vz);
  }
  geo.computeVertexNormals();
  return geo;
}

// ==================== 离屏 Canvas：「陽關驛」斑驳老黑漆泥金匾额与镶金战旗贴图 ====================
function createPlaqueMaterials(materials) {
  if (typeof document === 'undefined') {
    return {
      boardMat: new THREE.MeshStandardMaterial({
        color: 0x1e1a17,
        roughness: 0.72,
        metalness: 0.08
      })
    };
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  // 1. 沧桑剥落黑大漆老木底
  const bgGrad = ctx.createLinearGradient(0, 0, 1024, 384);
  bgGrad.addColorStop(0, '#1b1714');
  bgGrad.addColorStop(0.5, '#241e19');
  bgGrad.addColorStop(1, '#161210');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 384);

  // 横向老木纹理与风沙擦痕
  const rng = createRng(88);
  for (let i = 0; i < 240; i++) {
    const y = rng() * 384;
    const alpha = 0.03 + rng() * 0.08;
    ctx.strokeStyle = rng() > 0.45 ? `rgba(82,62,45,${alpha})` : `rgba(8,6,5,${alpha * 1.4})`;
    ctx.lineWidth = 0.8 + rng() * 2.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(340, y + (rng() - 0.5) * 10, 680, y + (rng() - 0.5) * 10, 1024, y + (rng() - 0.5) * 6);
    ctx.stroke();
  }

  // 2. 双道泥金回纹内框（略带岁月断金剥落）
  ctx.strokeStyle = 'rgba(202, 163, 88, 0.76)';
  ctx.lineWidth = 6;
  ctx.strokeRect(26, 24, 972, 336);
  ctx.strokeStyle = 'rgba(168, 130, 64, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(40, 38, 944, 308);

  // 3. 右首小字题款与左侧朱砂官印
  ctx.fillStyle = 'rgba(195, 158, 86, 0.68)';
  ctx.font = 'bold 24px "Noto Serif SC", "Songti SC", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.fillText('河', 928, 128);
  ctx.fillText('西', 928, 162);
  ctx.fillText('都', 928, 196);
  ctx.fillText('護', 928, 230);
  ctx.fillText('立', 928, 264);

  // 左侧暗朱砂方印
  ctx.fillStyle = 'rgba(148, 44, 32, 0.82)';
  ctx.fillRect(82, 224, 48, 48);
  ctx.strokeStyle = 'rgba(215, 185, 140, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(86, 228, 40, 40);
  ctx.fillStyle = 'rgba(226, 198, 156, 0.78)';
  ctx.font = 'bold 17px serif';
  ctx.fillText('陽關', 106, 247);
  ctx.fillText('守印', 106, 265);

  // 4. 苍劲泥金大字「陽 關 驛」（从右至左或从左至右：原图视觉从左至右稳重醒目「陽 關 驛」）
  const chars = ['陽', '關', '驛'];
  const xs = [278, 512, 746];
  ctx.textBaseline = 'middle';
  ctx.font = '900 176px "Noto Serif SC", "STKaiti", "KaiTi", "Songti SC", serif';

  for (let i = 0; i < 3; i++) {
    // 阴刻微凹暗影底
    ctx.fillStyle = 'rgba(5, 4, 3, 0.88)';
    ctx.fillText(chars[i], xs[i] + 4, 198 + 5);

    // 泥金渐变填充
    const goldGrad = ctx.createLinearGradient(xs[i] - 75, 105, xs[i] + 75, 285);
    goldGrad.addColorStop(0, '#ebd08e');
    goldGrad.addColorStop(0.45, '#cfa252');
    goldGrad.addColorStop(1, '#9b722e');
    ctx.fillStyle = goldGrad;
    ctx.fillText(chars[i], xs[i], 198);
  }

  // 5. 风沙斑驳磨损蒙版（让金字带真实剥落微粒感）
  for (let i = 0; i < 380; i++) {
    const px = 40 + rng() * 944;
    const py = 38 + rng() * 308;
    const r = 1.0 + rng() * 4.2;
    ctx.fillStyle = `rgba(28, 22, 18, ${0.18 + rng() * 0.35})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const boardMat = new THREE.MeshStandardMaterial({
    map: tex,
    normalMap: materials.darkWalnutTimber.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.62,
    metalness: 0.16,
    envMapIntensity: 0.85
  });

  return { boardMat };
}

function createWarBannerMaterial(materials) {
  if (typeof document === 'undefined') {
    return new THREE.MeshStandardMaterial({
      color: 0x8f291d,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // 暗朱红做旧粗麻战旗底色
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#8d2b1e');
  grad.addColorStop(0.55, '#a13322');
  grad.addColorStop(1, '#712015');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // 旧金黄镶边与燕尾锯齿火焰边
  ctx.strokeStyle = '#c89b49';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, 490, 298);

  ctx.strokeStyle = 'rgba(218, 178, 98, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(30, 30, 452, 260);

  // 旗心隐约篆书「關」或汉唐云雷暗纹
  ctx.fillStyle = 'rgba(208, 162, 78, 0.62)';
  ctx.font = 'bold 128px "Noto Serif SC", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('陽', 235, 162);

  // 风沙烟熏做旧污迹
  const rng = createRng(53);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = rng() > 0.5
      ? `rgba(42, 16, 10, ${0.04 + rng() * 0.1})`
      : `rgba(198, 152, 95, ${0.02 + rng() * 0.06})`;
    ctx.beginPath();
    ctx.arc(rng() * 512, rng() * 320, 4 + rng() * 18, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  return new THREE.MeshStandardMaterial({
    map: tex,
    normalMap: materials.indigoAwningCloth?.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
    metalness: 0.03,
    side: THREE.DoubleSide,
    envMapIntensity: 0.5
  });
}

// ==================== 灯笼构件（城门铁艺壁灯笼 + 飞檐四角垂挂小灯笼） ====================
function createLanternUnit(materials, lanterns, { scale = 1.0, withWallBracket = false, phase = 0 } = {}) {
  const unit = new THREE.Group();

  let lanternAnchor = unit;
  if (withWallBracket) {
    // 嵌入夯土墙的深胡桃木托臂 + 铁艺斜撑与挂钩
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.11, 0.52),
      materials.darkWalnutTimber
    );
    arm.position.set(0, 0.24, 0.22);
    unit.add(arm);

    const strut = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.36, 0.075),
      materials.darkWalnutTimber
    );
    strut.position.set(0, 0.08, 0.14);
    strut.rotation.x = -0.68;
    unit.add(strut);

    const wallPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.42, 0.05),
      materials.agedIron
    );
    wallPlate.position.set(0, 0.12, 0.02);
    unit.add(wallPlate);

    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6),
      materials.agedIron
    );
    chain.position.set(0, 0.14, 0.42);
    unit.add(chain);

    lanternAnchor = new THREE.Group();
    lanternAnchor.position.set(0, 0.06, 0.42);
    unit.add(lanternAnchor);
  } else {
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.18 * scale, 6),
      materials.agedIron
    );
    cord.position.set(0, -0.09 * scale, 0);
    unit.add(cord);

    lanternAnchor = new THREE.Group();
    lanternAnchor.position.set(0, -0.18 * scale, 0);
    unit.add(lanternAnchor);
  }

  // 六角木骨铁帽灯笼罩
  const capTop = new THREE.Mesh(
    new THREE.ConeGeometry(0.155 * scale, 0.11 * scale, 6),
    materials.agedIron
  );
  capTop.position.y = 0.02 * scale;
  lanternAnchor.add(capTop);

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115 * scale, 0.098 * scale, 0.24 * scale, 8),
    materials.lanternPaper
  );
  core.position.y = -0.13 * scale;
  core.userData.noShadow = true; // 发光灯芯不投硬黑影以免遮挡自身暖光
  lanternAnchor.add(core);

  // 细木骨竖框
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.018 * scale, 0.25 * scale, 0.018 * scale),
      materials.darkWalnutTimber
    );
    rib.position.set(Math.cos(ang) * 0.11 * scale, -0.13 * scale, Math.sin(ang) * 0.11 * scale);
    lanternAnchor.add(rib);
  }

  const capBot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105 * scale, 0.075 * scale, 0.05 * scale, 6),
    materials.darkWalnutTimber
  );
  capBot.position.y = -0.26 * scale;
  lanternAnchor.add(capBot);

  const tassel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016 * scale, 0.008 * scale, 0.11 * scale, 5),
    materials.agedCinnabarWood
  );
  tassel.position.y = -0.33 * scale;
  lanternAnchor.add(tassel);

  // 注册到 lanterns 数组（同时兼容 Mesh 属性与 { mesh, anchor, phase } 结构）
  core.anchor = lanternAnchor;
  core.mesh = core;
  core.phase = phase;
  lanterns.push(core);

  return unit;
}

// ==================== 1A. 连续收分夯土大城垣 + 扶壁垛柱 + 双层自然剥落泥皮浮雕 ====================
const WALL_Z = -2.4;
const WALL_H = 4.35;
const WALL_BOT_HALF = 1.80;   // 底厚 3.60m
const WALL_TOP_HALF = 1.425;  // 顶厚 2.85m
const WALL_X_MIN = -14.5;
const WALL_X_MAX = 14.5;
const GATE_X = 1.0;
const GATE_HALF_W = 1.55;     // 净宽 3.10m (x: -0.55 .. +2.55)
const GATE_SPRING_Y = 1.60;   // 拱脚起券高 1.60m + 半径 1.55m = 拱顶高 3.15m

function wallHalfThickAtY(y) {
  const t = Math.max(0, Math.min(1, y / WALL_H));
  return WALL_BOT_HALF + (WALL_TOP_HALF - WALL_BOT_HALF) * t;
}

// 构建连续有机收分梯形墙段（带门洞过梁弧形下缘裁切能力）
function buildContinuousBatteredWallSegment(x0, x1, segX, segY, archCut, mat) {
  const geo = new THREE.BufferGeometry();
  const verts = [];
  const uvs = [];
  const indices = [];

  // 沿横截面闭合环采样：前底 -> 前中 -> 前顶 -> 顶中 -> 后顶 -> 后中 -> 后底
  // 使用独立面组确保顶面与前后立面法线自然过渡但带版筑圆肩
  const ringProfile = [
    { s: 1, yFrac: 0.0, uOff: 0.0 },
    { s: 1, yFrac: 0.25, uOff: 0.25 },
    { s: 1, yFrac: 0.50, uOff: 0.50 },
    { s: 1, yFrac: 0.75, uOff: 0.75 },
    { s: 1, yFrac: 0.97, uOff: 0.97 },
    { s: 0.88, yFrac: 1.0, uOff: 1.03 },
    { s: 0.0, yFrac: 1.0, uOff: 1.38 },
    { s: -0.88, yFrac: 1.0, uOff: 1.73 },
    { s: -1, yFrac: 0.97, uOff: 1.79 },
    { s: -1, yFrac: 0.75, uOff: 2.01 },
    { s: -1, yFrac: 0.50, uOff: 2.26 },
    { s: -1, yFrac: 0.25, uOff: 2.51 },
    { s: -1, yFrac: 0.0, uOff: 2.76 }
  ];
  const pLen = ringProfile.length;

  for (let ix = 0; ix <= segX; ix++) {
    const fx = ix / segX;
    const x = x0 + (x1 - x0) * fx;

    // 若在拱门上方过梁区，底边下界贴合石券外弧（r = 1.88m 留给楔石券环嵌入）
    let yMin = 0;
    if (archCut) {
      const dx = x - GATE_X;
      const rOuter = GATE_HALF_W + 0.34;
      const inside = Math.max(0, rOuter * rOuter - dx * dx);
      yMin = GATE_SPRING_Y + Math.sqrt(inside) - 0.06;
    }

    for (let ip = 0; ip < pLen; ip++) {
      const rp = ringProfile[ip];
      let y = yMin + (WALL_H - yMin) * rp.yFrac;
      let halfT = wallHalfThickAtY(y);
      let z = WALL_Z + rp.s * halfT;

      // 高频+中频有机风化凹凸扰动（消除死直刀切边）
      const nLow = fbm3(x * 0.42, y * 0.65, z * 0.42, 3);
      const nHigh = fbm3(x * 1.9, y * 2.3, z * 1.9, 2);
      const edgeMask = (ix === 0 || ix === segX) ? 0.25 : 1.0;

      const xJit = nHigh * 0.022 * edgeMask;
      const yJit = rp.yFrac > 0.95 ? (nLow * 0.028 + nHigh * 0.012) : (rp.yFrac > 0.04 ? nHigh * 0.015 : 0);
      const zJit = Math.abs(rp.s) > 0.5 ? (nLow * 0.032 + nHigh * 0.016) * Math.sign(rp.s) : nHigh * 0.01;

      verts.push(x + xJit, y + yJit, z + zJit);
      uvs.push((x - WALL_X_MIN) * 0.22, rp.uOff * 0.85);
    }
  }

  for (let ix = 0; ix < segX; ix++) {
    for (let ip = 0; ip < pLen - 1; ip++) {
      const a = ix * pLen + ip;
      const b = (ix + 1) * pLen + ip;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  // 两端封口侧面
  for (const endIdx of [0, segX]) {
    const base = endIdx * pLen;
    const midTop = base + 6;
    for (let ip = 0; ip < 6; ip++) {
      if (endIdx === 0) {
        indices.push(midTop, base + ip + 1, base + ip);
      } else {
        indices.push(midTop, base + ip, base + ip + 1);
      }
    }
    for (let ip = 6; ip < pLen - 1; ip++) {
      if (endIdx === 0) {
        indices.push(midTop, base + ip + 1, base + ip);
      } else {
        indices.push(midTop, base + ip, base + ip + 1);
      }
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return new THREE.Mesh(geo, mat);
}

// 为每一跨墙面生成独一无二的「双层剥落浅黄泥皮浮雕」(THREE.Shape + ExtrudeGeometry + 中央风化凹斑孔洞)
function buildErodedPlasterBay(xLeft, xRight, baySeed, materials, isArchBay = false) {
  const bayGroup = new THREE.Group();
  const rng = createRng(baySeed);
  const span = xRight - xLeft;
  const wallSlopeAngle = Math.atan2(WALL_BOT_HALF - WALL_TOP_HALF, WALL_H); // 前坡后倾角 ~4.93°
  const cosSlope = Math.cos(wallSlopeAngle);

  // 1. 底层较深暖赭粗粝夯土芯面板（贴合该跨墙面，露出被风沙剥蚀后的深红褐土芯 rammedEarthCore）
  if (!isArchBay) {
    const coreH = 3.55;
    const coreGeo = new THREE.PlaneGeometry(span - 0.12, coreH / cosSlope, 18, 14);
    const cPos = coreGeo.attributes.position;
    const cUv = coreGeo.attributes.uv;
    for (let i = 0; i < cPos.count; i++) {
      const lx = cPos.getX(i);
      const ly = cPos.getY(i);
      const wx = (xLeft + xRight) * 0.5 + lx;
      const wy = 0.36 + (ly + (coreH / cosSlope) * 0.5) * cosSlope;
      const bump = fbm3(wx * 2.1 + baySeed, wy * 2.7, 0.5, 3) * 0.018;
      cPos.setZ(i, bump);
      cUv.setXY(i, (wx - WALL_X_MIN) * 0.35, wy * 0.35);
    }
    coreGeo.computeVertexNormals();
    const coreMesh = new THREE.Mesh(coreGeo, materials.rammedEarthCore);
    const midY = 0.36 + coreH * 0.5;
    coreMesh.position.set((xLeft + xRight) * 0.5, midY, WALL_Z + wallHalfThickAtY(midY) + 0.012);
    coreMesh.rotation.x = -wallSlopeAngle;
    bayGroup.add(coreMesh);
  }

  // 2. 表层 1.8cm 厚浅黄泥灰抹面 (erodedMudPlaster)：上半部较完整，下半部被风沙侵蚀成不规则波浪/锯齿悬崖轮廓！
  const shape = new THREE.Shape();
  const margin = 0.08;
  const w0 = -span * 0.5 + margin;
  const w1 = span * 0.5 - margin;
  const topS = (3.86 - 0.38) / cosSlope; // 排栿木下方抹面顶缘

  // 顶边与左右两侧自然起伏边
  const topSteps = 18;
  shape.moveTo(w0, topS - 0.05 * rng());
  for (let i = 1; i <= topSteps; i++) {
    const t = i / topSteps;
    const sx = w0 + (w1 - w0) * t;
    const sy = topS - 0.02 - 0.055 * Math.abs(fbm3(sx * 1.8 + baySeed, 9.1, 0, 2));
    shape.lineTo(sx, sy);
  }

  // 右侧边缘向下延伸至右端剥落高度
  const rightDropS = isArchBay ? (1.65 - 0.38) / cosSlope : (1.05 + rng() * 0.65) / cosSlope;
  const sideSteps = 10;
  for (let i = 1; i <= sideSteps; i++) {
    const t = i / sideSteps;
    const sy = topS + (rightDropS - topS) * t;
    const sx = w1 - 0.03 * Math.abs(fbm3(sy * 2.4, baySeed, 1.3, 2)) - (t > 0.7 ? (t - 0.7) * 0.22 : 0);
    shape.lineTo(sx, sy);
  }

  // 灵魂下缘：36~44 个高密采样点雕刻不规则波浪/锯齿/半岛状风化断茬轮廓！
  const botSteps = 40;
  const phaseA = rng() * Math.PI * 2;
  const phaseB = rng() * Math.PI * 2;
  const leftDropS = isArchBay ? (1.58 - 0.38) / cosSlope : (0.95 + rng() * 0.72) / cosSlope;

  for (let i = 1; i < botSteps; i++) {
    const t = i / botSteps; // 从右(w1)向左(w0)
    const sx = w1 - (w1 - w0) * t;
    const wx = (xLeft + xRight) * 0.5 + sx;

    let baseS;
    if (isArchBay) {
      // 城门跨：绕开中央半圆石券与上方门匾，左右肩部垂下残存浅黄泥皮
      const dx = Math.abs(wx - GATE_X);
      if (dx < GATE_HALF_W + 0.42) {
        const archClearY = GATE_SPRING_Y + Math.sqrt(Math.max(0, Math.pow(GATE_HALF_W + 0.46, 2) - dx * dx)) + 0.16;
        baseS = Math.max(1.4, (archClearY - 0.38) / cosSlope);
      } else {
        baseS = (1.15 + 0.45 * Math.sin(t * Math.PI * 3 + phaseA)) / cosSlope;
      }
    } else {
      const lin = rightDropS * (1 - t) + leftDropS * t;
      const wave1 = Math.sin(t * Math.PI * (2.3 + (baySeed % 3) * 0.6) + phaseA) * 0.34;
      const wave2 = Math.sin(t * Math.PI * 6.7 + phaseB) * 0.16;
      const jag = fbm3(sx * 3.4 + baySeed * 1.7, 2.2, baySeed * 0.3, 3) * 0.32;
      // 制造原图那种参差陡峭的泥皮剥落缺口与下垂舌状残片
      const cliff = Math.sign(wave1 + jag * 0.6) * Math.pow(Math.abs(wave1 + jag * 0.6), 0.75) * 0.24;
      baseS = Math.max(0.32, Math.min(topS - 0.55, lin + wave1 * 0.55 + wave2 + jag + cliff));
    }
    shape.lineTo(sx, baseS);
  }

  // 左侧边缘向上闭合
  for (let i = sideSteps; i >= 1; i--) {
    const t = i / sideSteps;
    const sy = topS + (leftDropS - topS) * t;
    const sx = w0 + 0.03 * Math.abs(fbm3(sy * 2.3, baySeed + 5, 2.1, 2)) + (t > 0.7 ? (t - 0.7) * 0.2 : 0);
    shape.lineTo(sx, sy);
  }
  shape.closePath();

  // 3. 泥皮中央 1~2 处风化剥落凹斑孔洞 (shape.holes)，露出底层深色 rammedEarthCore！
  if (!isArchBay) {
    const holeCount = span > 3.6 ? (rng() > 0.32 ? 2 : 1) : 1;
    for (let h = 0; h < holeCount; h++) {
      const hx = (h === 0 ? (rng() - 0.5) * span * 0.28 : (rng() > 0.5 ? 0.26 : -0.26) * span);
      const hy = topS * (0.60 + rng() * 0.18) - h * 0.22;
      const rx = 0.20 + rng() * 0.19;
      const ry = 0.15 + rng() * 0.15;

      // 确保孔洞完全位于泥皮内部安全区
      if (Math.abs(hx) + rx < span * 0.5 - 0.32 && hy - ry > 1.55) {
        const hole = new THREE.Path();
        const pts = 18;
        for (let k = 0; k < pts; k++) {
          // Path 孔洞顺时针缠绕
          const ang = -(k / pts) * Math.PI * 2;
          const radMod = 0.76 + 0.42 * (0.5 + 0.5 * fbm3(Math.cos(ang) * 2.1 + baySeed + h * 7, Math.sin(ang) * 2.1, h, 2));
          const px = hx + Math.cos(ang) * rx * radMod;
          const py = hy + Math.sin(ang) * ry * radMod;
          if (k === 0) hole.moveTo(px, py);
          else hole.lineTo(px, py);
        }
        hole.closePath();
        shape.holes.push(hole);
      }
    }
  }

  const plasterGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.021, // 约 1.8~2.1cm 真实泥皮厚度，低斜阳下断茬阴影清晰锐利！
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 4
  });

  // 重映射泥皮 UV 并赋予细微表面凹凸，消除平板感
  const pPos = plasterGeo.attributes.position;
  const pUv = plasterGeo.attributes.uv;
  for (let i = 0; i < pPos.count; i++) {
    const lx = pPos.getX(i);
    const ly = pPos.getY(i);
    const lz = pPos.getZ(i);
    const wx = (xLeft + xRight) * 0.5 + lx;
    const wy = 0.38 + ly * cosSlope;
    const micro = fbm3(wx * 2.2 + baySeed, wy * 2.4, 1.7, 2) * 0.012;
    pPos.setZ(i, lz + micro);
    pUv.setXY(i, wx * 0.38, wy * 0.38);
  }
  plasterGeo.computeVertexNormals();

  const plasterMesh = new THREE.Mesh(plasterGeo, materials.erodedMudPlaster);
  // 基准原点位于 (xMid, y = 0.38, z = 前墙坡面)
  const baseY = 0.38;
  plasterMesh.position.set(
    (xLeft + xRight) * 0.5,
    baseY,
    WALL_Z + wallHalfThickAtY(baseY) + 0.016
  );
  plasterMesh.rotation.x = -wallSlopeAngle;
  bayGroup.add(plasterMesh);

  // 4. 剥落主缘下方散落 1~2 小块孤岛状残存泥皮斑块（高度还原参考图下半墙斑驳感）
  if (!isArchBay) {
    const flakeCount = 1 + (baySeed % 2);
    for (let f = 0; f < flakeCount; f++) {
      const fx = (f === 0 ? -0.22 : 0.24) * span + (rng() - 0.5) * 0.4;
      const fy = 0.42 + rng() * 0.38;
      const flakeShape = new THREE.Shape();
      const fPts = 12;
      const frx = 0.16 + rng() * 0.16;
      const fry = 0.10 + rng() * 0.11;
      for (let k = 0; k < fPts; k++) {
        const ang = (k / fPts) * Math.PI * 2;
        const rm = 0.72 + 0.45 * (0.5 + 0.5 * fbm3(Math.cos(ang) * 2 + f * 9, Math.sin(ang) * 2 + baySeed, 0, 2));
        const px = fx + Math.cos(ang) * frx * rm;
        const py = fy + Math.sin(ang) * fry * rm;
        if (k === 0) flakeShape.moveTo(px, py);
        else flakeShape.lineTo(px, py);
      }
      flakeShape.closePath();
      const fGeo = new THREE.ExtrudeGeometry(flakeShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.005,
        bevelSegments: 1
      });
      const fUv = fGeo.attributes.uv;
      const fPos = fGeo.attributes.position;
      for (let i = 0; i < fPos.count; i++) {
        fUv.setXY(i, ((xLeft + xRight) * 0.5 + fPos.getX(i)) * 0.38, (0.38 + fPos.getY(i)) * 0.38);
      }
      fGeo.computeVertexNormals();
      const fMesh = new THREE.Mesh(fGeo, materials.erodedMudPlaster);
      fMesh.position.copy(plasterMesh.position);
      fMesh.rotation.copy(plasterMesh.rotation);
      bayGroup.add(fMesh);
    }
  }

  return bayGroup;
}

// ==================== 1B & 2. 完整夯土大城垣、排栿垛口、21楔石拱券城门与「陽關驛」古匾 ====================
function createWedgeVoussoirGeo(rInner, rOuter, dTheta, depth, seedOff = 0) {
  // 独立倒角楔形拱石截面（在 XY 平面以拱心为局部参考，再平移到石块质心）
  const halfA = dTheta * 0.488; // 留出真实微距灰缝！
  const shape = new THREE.Shape();
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const a = -halfA + (2 * halfA * i) / steps;
    const px = Math.cos(a) * rInner;
    const py = Math.sin(a) * rInner;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  for (let i = steps; i >= 0; i--) {
    const a = -halfA + (2 * halfA * i) / steps;
    const rJit = rOuter + 0.014 * Math.sin(i * 2.1 + seedOff);
    shape.lineTo(Math.cos(a) * rJit, Math.sin(a) * rJit);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 1,
    steps: 2
  });
  geo.translate(0, 0, -depth * 0.5);

  // 轻微石面风化凹凸
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = fbm3((vx + seedOff) * 3.1, (vy - seedOff) * 3.1, vz * 2.4, 2) * 0.008;
    pos.setXYZ(i, vx + n, vy + n, vz + n * 0.8);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildGreatWallAndArchway(materials, lanterns) {
  const wallGroup = new THREE.Group();
  const rng = createRng(2026);
  const wallSlopeAngle = Math.atan2(WALL_BOT_HALF - WALL_TOP_HALF, WALL_H);

  // 青石深浅风化变体材质（严禁改 materials.js，通过 clone 赋予自然石色微差）
  const stoneVariants = [0.91, 0.98, 1.05, 0.86].map((mul) => {
    const m = materials.cutMasonryStone.clone();
    m.color.multiplyScalar(mul);
    return m;
  });

  // 1. 连续收分夯土主体（左翼 + 右翼 + 拱门过梁，杜绝任何 2m 小方块拼接）
  const leftWing = buildContinuousBatteredWallSegment(
    WALL_X_MIN,
    GATE_X - GATE_HALF_W,
    38,
    8,
    false,
    materials.rammedEarthWall
  );
  const rightWing = buildContinuousBatteredWallSegment(
    GATE_X + GATE_HALF_W,
    WALL_X_MAX,
    34,
    8,
    false,
    materials.rammedEarthWall
  );
  const archSpandrel = buildContinuousBatteredWallSegment(
    GATE_X - GATE_HALF_W - 0.04,
    GATE_X + GATE_HALF_W + 0.04,
    18,
    5,
    true,
    materials.rammedEarthWall
  );
  wallGroup.add(leftWing, rightWing, archSpandrel);

  // 2. 墙根错缝风化青石条基座 (cutMasonryStone) + 接地物理暗部遮蔽带 (contactShadow)
  const plinthUnitGeo = createWeatheredBlockGeo(1.0, 0.36, 0.42, 3, 2, 2, 0.012, 0.94, 3.1);
  const plinthBlocks = [];
  for (const side of [1, -1]) {
    let curX = WALL_X_MIN - 0.1;
    while (curX < WALL_X_MAX - 0.2) {
      const bw = 0.72 + rng() * 0.52;
      const cx = curX + bw * 0.5;
      curX += bw + 0.018;
      // 跳过拱门净空开口
      if (cx > GATE_X - GATE_HALF_W - 0.15 && cx < GATE_X + GATE_HALF_W + 0.15) continue;
      plinthBlocks.push({
        x: cx,
        y: 0.17 + (rng() - 0.5) * 0.025,
        z: WALL_Z + side * (WALL_BOT_HALF - 0.03 + (rng() - 0.5) * 0.03),
        sx: bw,
        sy: 0.92 + rng() * 0.18,
        sz: 1.0 + rng() * 0.12,
        ry: (rng() - 0.5) * 0.025
      });
    }
  }
  const plinthInstMat = materials.cutMasonryStone.clone();
  plinthInstMat.color.setHex(0xffffff);
  const plinthInst = new THREE.InstancedMesh(plinthUnitGeo, plinthInstMat, plinthBlocks.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  plinthBlocks.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.ry, (rng() - 0.5) * 0.016);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    plinthInst.setMatrixAt(idx, dummy.matrix);
    const sh = 0.64 + rng() * 0.22;
    col.setRGB(sh * 1.08, sh * 1.0, sh * 0.88);
    plinthInst.setColorAt(idx, col);
  });
  plinthInst.instanceMatrix.needsUpdate = true;
  if (plinthInst.instanceColor) plinthInst.instanceColor.needsUpdate = true;
  wallGroup.add(plinthInst);

  // 墙根前后接地暗部遮蔽带
  for (const side of [1, -1]) {
    for (const seg of [
      { x0: WALL_X_MIN, x1: GATE_X - GATE_HALF_W },
      { x0: GATE_X + GATE_HALF_W, x1: WALL_X_MAX }
    ]) {
      const w = seg.x1 - seg.x0;
      const cs = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.85), materials.contactShadow);
      cs.rotation.x = -Math.PI / 2;
      cs.position.set((seg.x0 + seg.x1) * 0.5, 0.018, WALL_Z + side * (WALL_BOT_HALF + 0.16));
      cs.userData.noShadow = true;
      wallGroup.add(cs);
    }
  }

  // 3. 梯形收分夯土附墙垛柱（扶壁墩：每隔 ~4.4m）
  const buttressXs = [-14.15, -10.2, -5.8, -1.6, 3.6, 8.0, 12.4, 14.15];
  buttressXs.forEach((bx, idx) => {
    // 正面 (+Z) 主扶壁垛柱：下宽 0.86m、厚挑出 0.28m，随墙身一同向后收分
    const bGeo = createWeatheredBlockGeo(0.86, 4.18, 0.56, 4, 8, 3, 0.019, 0.78, idx * 4.7);
    const bMesh = new THREE.Mesh(bGeo, materials.rammedEarthWall);
    const midY = 2.15;
    bMesh.position.set(bx, midY, WALL_Z + wallHalfThickAtY(midY) + 0.11);
    bMesh.rotation.x = -wallSlopeAngle * 1.08;
    wallGroup.add(bMesh);

    // 垛柱脚青石垫础
    const footGeo = createWeatheredBlockGeo(0.96, 0.40, 0.62, 3, 2, 2, 0.012, 0.92, idx * 2.3);
    const footMesh = new THREE.Mesh(footGeo, stoneVariants[idx % stoneVariants.length]);
    footMesh.position.set(bx, 0.19, WALL_Z + WALL_BOT_HALF + 0.10);
    wallGroup.add(footMesh);

    // 背面 (-Z) 低调结构扶壁墩（360° 旋转观赏同样考究）
    const backGeo = createWeatheredBlockGeo(0.76, 4.05, 0.44, 3, 6, 2, 0.016, 0.80, idx * 3.1 + 19);
    const backMesh = new THREE.Mesh(backGeo, materials.rammedEarthWall);
    backMesh.position.set(bx, 2.10, WALL_Z - wallHalfThickAtY(2.10) - 0.07);
    backMesh.rotation.x = wallSlopeAngle * 1.05;
    wallGroup.add(backMesh);
  });

  // 4. 原图标志性灵魂：每一跨垛柱之间的「双层自然剥落浅黄泥皮浮雕」
  for (let i = 0; i < buttressXs.length - 1; i++) {
    const xL = buttressXs[i] + 0.41;
    const xR = buttressXs[i + 1] - 0.41;
    const isArch = xL < GATE_X && xR > GATE_X;
    const plasterBay = buildErodedPlasterBay(xL, xR, 307 + i * 97, materials, isArch);
    wallGroup.add(plasterBay);
  }

  // 5. 墙顶马道砖石铺地 + 前后女墙矮基 + 风化圆角夯土垛口 + 垛口下外露排栿方木头
  const walkwayGeo = createWeatheredBlockGeo(WALL_X_MAX - WALL_X_MIN - 0.12, 0.12, WALL_TOP_HALF * 2 - 0.42, 26, 1, 4, 0.01, 1.0, 11.2);
  const walkwayMat = materials.cutMasonryStone.clone();
  walkwayMat.color.setHex(0xa89882);
  const walkway = new THREE.Mesh(walkwayGeo, walkwayMat);
  walkway.position.set(0, WALL_H + 0.03, WALL_Z);
  wallGroup.add(walkway);

  // 3 种不同风化形态的圆钝夯土垛口几何体（彻底拒绝机械克隆）
  const merlonGeos = [
    createWeatheredBlockGeo(0.63, 0.56, 0.36, 4, 4, 3, 0.021, 0.87, 1.5),
    createWeatheredBlockGeo(0.61, 0.54, 0.36, 4, 4, 3, 0.024, 0.84, 8.9),
    createWeatheredBlockGeo(0.64, 0.57, 0.35, 4, 4, 3, 0.019, 0.89, 15.3)
  ];

  // 外露排栿木头 InstancedMesh（正面 + 背面垛口正下方一排深胡桃木方栿头）
  const rafterHeadGeo = createWeatheredBlockGeo(0.13, 0.13, 0.36, 2, 2, 2, 0.005, 0.96, 4.4);
  const rafterTransforms = [];

  for (const side of [1, -1]) {
    // 连续女墙低矮裙基 (y = 4.35 .. 4.58)
    const parapetBaseGeo = createWeatheredBlockGeo(WALL_X_MAX - WALL_X_MIN - 0.06, 0.28, 0.38, 32, 2, 2, 0.015, 0.93, side * 6.2);
    const parapetBase = new THREE.Mesh(parapetBaseGeo, materials.rammedEarthWall);
    parapetBase.position.set(0, WALL_H + 0.12, WALL_Z + side * (WALL_TOP_HALF - 0.20));
    wallGroup.add(parapetBase);

    // 女墙根部一条细微浅泥灰残带
    const beltGeo = createWeatheredBlockGeo(WALL_X_MAX - WALL_X_MIN - 0.16, 0.15, 0.04, 28, 1, 1, 0.008, 1.0, side * 3.7);
    const belt = new THREE.Mesh(beltGeo, materials.erodedMudPlaster);
    belt.position.set(0, WALL_H - 0.16, WALL_Z + side * (wallHalfThickAtY(WALL_H - 0.16) + 0.01));
    wallGroup.add(belt);

    // 排列圆角风化夯土垛口（每齿宽 ~0.62m，间距 ~0.42m，步长 1.04m）
    const pitch = 1.04;
    for (let mx = WALL_X_MIN + 0.55; mx <= WALL_X_MAX - 0.55; mx += pitch) {
      // 后侧女墙在主城楼台基登城口留出自然通道
      if (side === -1 && Math.abs(mx - GATE_X) < 1.6) continue;

      const gIdx = Math.floor(rng() * merlonGeos.length);
      const merlon = new THREE.Mesh(
        merlonGeos[gIdx],
        rng() > 0.25 ? materials.rammedEarthWall : materials.erodedMudPlaster
      );
      const hScale = 0.91 + rng() * 0.17;
      const wScale = 0.94 + rng() * 0.12;
      merlon.scale.set(wScale, hScale, 0.95 + rng() * 0.1);
      merlon.position.set(
        mx + (rng() - 0.5) * 0.04,
        WALL_H + 0.24 + 0.27 * hScale,
        WALL_Z + side * (WALL_TOP_HALF - 0.20 + (rng() - 0.5) * 0.025)
      );
      merlon.rotation.set(
        (rng() - 0.5) * 0.035,
        (rng() - 0.5) * 0.03,
        (rng() - 0.5) * 0.038
      );
      wallGroup.add(merlon);

      // 每个垛口正下方对应伸出一根沧桑排栿方木头
      const beamY = WALL_H - 0.36 + (rng() - 0.5) * 0.02;
      rafterTransforms.push({
        x: mx + (rng() - 0.5) * 0.03,
        y: beamY,
        z: WALL_Z + side * (wallHalfThickAtY(beamY) + 0.09 + rng() * 0.04),
        rx: (rng() - 0.5) * 0.04,
        ry: (rng() - 0.5) * 0.04,
        rz: (rng() - 0.5) * 0.05,
        sz: 0.92 + rng() * 0.24
      });
    }
  }

  const rafterInst = new THREE.InstancedMesh(rafterHeadGeo, materials.darkWalnutTimber, rafterTransforms.length);
  rafterTransforms.forEach((rt, idx) => {
    dummy.position.set(rt.x, rt.y, rt.z);
    dummy.rotation.set(rt.rx, rt.ry, rt.rz);
    dummy.scale.set(1, 1, rt.sz);
    dummy.updateMatrix();
    rafterInst.setMatrixAt(idx, dummy.matrix);
  });
  rafterInst.instanceMatrix.needsUpdate = true;
  wallGroup.add(rafterInst);

  // 6. 立体 21 块楔石半圆拱门洞 (中心 x = 1.0, z = -2.4, 净宽 3.1m, 拱高 3.15m, 贯穿纵深 3.7m)
  const archGroup = new THREE.Group();
  archGroup.position.set(GATE_X, 0, WALL_Z);
  wallGroup.add(archGroup);

  // 6a. 左右拱脚错缝青石门墩壁柱 (y = 0 .. 1.60m, 纵深贯穿 3.68m)
  const jambCourses = 5;
  const courseH = GATE_SPRING_Y / jambCourses;
  for (const sX of [-1, 1]) {
    for (let c = 0; c < jambCourses; c++) {
      const cy = (c + 0.5) * courseH;
      const halfZ = wallHalfThickAtY(cy) + 0.05;
      // 前后立面外露宽厚隅石 + 洞内纵深条石
      const subBlocks = c % 2 === 0 ? [-0.62, 0.0, 0.62] : [-0.48, 0.48];
      const segDepth = (halfZ * 2) / subBlocks.length;
      subBlocks.forEach((zf, bi) => {
        const wStone = 0.36 + ((c + bi) % 2) * 0.08 + rng() * 0.04;
        const jGeo = createWeatheredBlockGeo(wStone, courseH - 0.014, segDepth - 0.015, 2, 2, 2, 0.008, 1.0, c * 5 + bi);
        const jMesh = new THREE.Mesh(jGeo, stoneVariants[(c + bi + (sX > 0 ? 1 : 0)) % stoneVariants.length]);
        // 内缘严格对齐净空 ±GATE_HALF_W (±1.55m)
        jMesh.position.set(
          sX * (GATE_HALF_W + wStone * 0.5 - 0.02),
          cy,
          ( -halfZ + (bi + 0.5) * segDepth )
        );
        archGroup.add(jMesh);
      });
    }
  }

  // 6b. 21 块独立倒角楔形青石拱券（正面券脸 21 块 + 背面券脸 21 块 + 拱洞深处石券筒衬）
  const VOUSSOIR_COUNT = 21;
  const dTheta = Math.PI / VOUSSOIR_COUNT;
  for (let i = 0; i < VOUSSOIR_COUNT; i++) {
    const theta = (i + 0.5) * dTheta; // 0 .. PI
    const isKeystone = i === 10;
    const rOuter = GATE_HALF_W + (isKeystone ? 0.43 : 0.36 + ((i % 2) * 0.045) + (rng() - 0.5) * 0.025);
    const stoneY = GATE_SPRING_Y + Math.sin(theta) * (GATE_HALF_W + 0.18);
    const frontHalfZ = wallHalfThickAtY(stoneY);

    // 正面外露立体楔石（略凸出夯土与泥皮面 5~7cm，形成鲜明石券阴影圈！）
    const frontDepth = 0.56 + (rng() - 0.5) * 0.04;
    const vGeoFront = createWedgeVoussoirGeo(GATE_HALF_W, rOuter, dTheta, frontDepth, i * 3.7);
    const vMatFront = stoneVariants[(i * 3 + (isKeystone ? 2 : 0)) % stoneVariants.length];
    const vFront = new THREE.Mesh(vGeoFront, vMatFront);
    vFront.position.set(0, GATE_SPRING_Y, frontHalfZ - frontDepth * 0.5 + 0.065 + (isKeystone ? 0.02 : 0));
    vFront.rotation.z = theta;
    archGroup.add(vFront);

    // 背面外露立体楔石
    const vGeoBack = createWedgeVoussoirGeo(GATE_HALF_W, rOuter - 0.02, dTheta, 0.52, i * 2.9 + 40);
    const vBack = new THREE.Mesh(vGeoBack, stoneVariants[(i + 1) % stoneVariants.length]);
    vBack.position.set(0, GATE_SPRING_Y, -frontHalfZ + 0.26 - 0.055);
    vBack.rotation.z = theta;
    archGroup.add(vBack);
  }

  // 6c. 贯穿墙体 3.7m 的深暗石砌拱顶筒壁与侧壁内衬（压住城门洞深邃墨褐暗部）
  const darkVaultMat = materials.cutMasonryStone.clone();
  darkVaultMat.color.setHex(0x63584b);
  darkVaultMat.roughness = 0.94;
  darkVaultMat.side = THREE.DoubleSide;

  // 参数化半圆拱筒内衬 BufferGeometry，法线朝向洞内且双面投影密封
  const tunnelGeo = new THREE.BufferGeometry();
  const tVerts = [];
  const tUvs = [];
  const tIdx = [];
  const tSegA = 22;
  const tSegZ = 6;
  const tunnelLen = 3.52;
  for (let iz = 0; iz <= tSegZ; iz++) {
    const fz = iz / tSegZ;
    const z = -tunnelLen * 0.5 + fz * tunnelLen;
    for (let ia = 0; ia <= tSegA; ia++) {
      const a = (ia / tSegA) * Math.PI;
      const r = GATE_HALF_W + 0.015;
      const x = Math.cos(a) * r;
      const y = GATE_SPRING_Y + Math.sin(a) * r;
      tVerts.push(x, y, z);
      tUvs.push((ia / tSegA) * 3.0, fz * 2.2);
    }
  }
  for (let iz = 0; iz < tSegZ; iz++) {
    for (let ia = 0; ia < tSegA; ia++) {
      const a = iz * (tSegA + 1) + ia;
      const b = (iz + 1) * (tSegA + 1) + ia;
      const c = a + 1;
      const d = b + 1;
      // 法线朝向拱心内部
      tIdx.push(a, b, c, b, d, c);
    }
  }
  tunnelGeo.setAttribute('position', new THREE.Float32BufferAttribute(tVerts, 3));
  tunnelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUvs, 2));
  tunnelGeo.setIndex(tIdx);
  tunnelGeo.computeVertexNormals();
  const tunnelLiner = new THREE.Mesh(tunnelGeo, darkVaultMat);
  archGroup.add(tunnelLiner);

  // 洞内两侧下部暗青石内壁衬板
  for (const sX of [-1, 1]) {
    const sideWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, GATE_SPRING_Y + 0.05, 3.45),
      darkVaultMat
    );
    sideWall.position.set(sX * (GATE_HALF_W + 0.06), GATE_SPRING_Y * 0.5, 0);
    archGroup.add(sideWall);
  }

  // 门洞地面接触暗影带
  const gateShadow = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF_W * 2.1, 3.8), materials.contactShadow);
  gateShadow.rotation.x = -Math.PI / 2;
  gateShadow.position.set(0, 0.02, 0);
  gateShadow.userData.noShadow = true;
  archGroup.add(gateShadow);

  // 6d. 青石门枕石 + 向内半开的厚重包铁铆钉老榆木双扇城门
  const leafWidth = GATE_HALF_W - 0.04; // 单扇宽 ~1.51m
  const doorZ = 0.25; // 设在门洞中前段石槽后方
  const studGeo = new THREE.SphereGeometry(0.024, 6, 5);
  const studTransforms = [];

  for (const sX of [-1, 1]) {
    // 鼓形雕花青石门枕石
    const pillowBase = new THREE.Mesh(
      createWeatheredBlockGeo(0.28, 0.32, 0.64, 2, 2, 2, 0.008, 0.94, sX * 4),
      stoneVariants[0]
    );
    pillowBase.position.set(sX * (GATE_HALF_W - 0.13), 0.16, doorZ + 0.08);
    archGroup.add(pillowBase);

    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12),
      stoneVariants[2]
    );
    drum.rotation.z = Math.PI / 2;
    drum.position.set(sX * (GATE_HALF_W - 0.13), 0.34, doorZ + 0.22);
    archGroup.add(drum);

    // 门轴枢点：向门洞内侧 (-Z) 敞开约 56°~62°，从正外斜阳视角隐约可见厚重铆钉门板！
    const pivot = new THREE.Group();
    pivot.position.set(sX * (GATE_HALF_W - 0.06), 0, doorZ);
    const openAngle = sX < 0 ? 1.02 : -0.96; // 向 -Z 洞内半敞
    pivot.rotation.y = openAngle;
    archGroup.add(pivot);

    // 拱顶弧形裁切老榆木门扇（下部矩形 + 上部贴合拱弧阶梯厚木板）
    const plankCount = 6;
    const plankW = leafWidth / plankCount;
    for (let p = 0; p < plankCount; p++) {
      const distFromHinge = (p + 0.5) * plankW;
      const xWhenClosed = Math.abs(GATE_HALF_W - 0.06 - distFromHinge);
      const topH = GATE_SPRING_Y + Math.sqrt(Math.max(0, (GATE_HALF_W - 0.05) ** 2 - xWhenClosed ** 2)) - 0.04;
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(plankW - 0.008, topH, 0.11),
        p % 2 === 0 ? materials.darkWalnutTimber : materials.weatheredTimberLight
      );
      plank.position.set(-sX * distFromHinge, topH * 0.5 + 0.02, 0);
      pivot.add(plank);
    }

    // 四道包铁横攀带 + 成排鼓钉铆钉 + 铺首门环
    for (const bandY of [0.42, 1.05, 1.68, 2.26]) {
      const maxSpan = bandY <= GATE_SPRING_Y
        ? leafWidth - 0.05
        : Math.max(0.45, leafWidth - (GATE_HALF_W - Math.sqrt(Math.max(0.1, GATE_HALF_W ** 2 - (bandY - GATE_SPRING_Y) ** 2))));
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(maxSpan, 0.075, 0.125),
        materials.agedIron
      );
      strap.position.set(-sX * (maxSpan * 0.5 + 0.02), bandY, 0);
      pivot.add(strap);

      // 转换包铁铆钉世界/门洞局部坐标收集进 InstancedMesh
      const studCols = Math.max(2, Math.floor(maxSpan / 0.24));
      for (let sc = 0; sc < studCols; sc++) {
        const lx = -sX * (0.12 + sc * 0.24);
        const lz = 0.066;
        const cosA = Math.cos(openAngle);
        const sinA = Math.sin(openAngle);
        studTransforms.push({
          x: pivot.position.x + lx * cosA + lz * sinA,
          y: bandY,
          z: pivot.position.z - lx * sinA + lz * cosA
        });
      }
    }

    // 兽面铁铺首与门环
    const ringPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 8), materials.agedIron);
    ringPlate.rotation.x = Math.PI / 2;
    ringPlate.position.set(-sX * (leafWidth - 0.22), 1.36, 0.065);
    pivot.add(ringPlate);

    const knocker = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.014, 6, 12), materials.agedIron);
    knocker.position.set(-sX * (leafWidth - 0.22), 1.29, 0.082);
    pivot.add(knocker);
  }

  const studInst = new THREE.InstancedMesh(studGeo, materials.agedIron, studTransforms.length);
  studTransforms.forEach((st, idx) => {
    dummy.position.set(st.x, st.y, st.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 0.7);
    dummy.updateMatrix();
    studInst.setMatrixAt(idx, dummy.matrix);
  });
  studInst.instanceMatrix.needsUpdate = true;
  archGroup.add(studInst);

  // 7. 拱顶正上方：青石雕花匾框 + 离屏 Canvas 斑驳老黑漆泥金「陽 關 驛」古匾
  const plaqueY = 3.58;
  const plaqueZ = WALL_Z + wallHalfThickAtY(plaqueY) + 0.055;
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(GATE_X, plaqueY, plaqueZ);
  plaqueGroup.rotation.x = -wallSlopeAngle;
  wallGroup.add(plaqueGroup);

  // 青石凹槽衬底与四周边石框
  const frameW = 1.98;
  const frameH = 0.74;
  const stoneBacking = new THREE.Mesh(
    createWeatheredBlockGeo(frameW + 0.16, frameH + 0.16, 0.14, 4, 2, 2, 0.007, 1.0, 21),
    stoneVariants[1]
  );
  plaqueGroup.add(stoneBacking);

  // 上下雕花青石额托
  const sillTop = new THREE.Mesh(
    createWeatheredBlockGeo(frameW + 0.28, 0.10, 0.20, 4, 1, 2, 0.006, 0.96, 22),
    stoneVariants[2]
  );
  sillTop.position.set(0, frameH * 0.5 + 0.07, 0.02);
  plaqueGroup.add(sillTop);

  const sillBot = new THREE.Mesh(
    createWeatheredBlockGeo(frameW + 0.24, 0.09, 0.19, 4, 1, 2, 0.006, 1.0, 23),
    stoneVariants[0]
  );
  sillBot.position.set(0, -frameH * 0.5 - 0.06, 0.02);
  plaqueGroup.add(sillBot);

  // 黑漆木框四边立体边框条
  const woodRimThick = 0.055;
  for (const sy of [-1, 1]) {
    const hRim = new THREE.Mesh(
      new THREE.BoxGeometry(frameW - 0.04, woodRimThick, 0.08),
      materials.darkWalnutTimber
    );
    hRim.position.set(0, sy * (frameH * 0.5 - woodRimThick * 0.5), 0.065);
    plaqueGroup.add(hRim);
  }
  for (const sx of [-1, 1]) {
    const vRim = new THREE.Mesh(
      new THREE.BoxGeometry(woodRimThick, frameH - 0.04, 0.08),
      materials.darkWalnutTimber
    );
    vRim.position.set(sx * (frameW * 0.5 - woodRimThick * 0.5), 0, 0.065);
    plaqueGroup.add(vRim);
  }

  const { boardMat } = createPlaqueMaterials(materials);
  const plaqueBoard = new THREE.Mesh(
    new THREE.BoxGeometry(frameW - 0.12, frameH - 0.12, 0.045),
    boardMat
  );
  plaqueBoard.position.set(0, 0, 0.068);
  plaqueGroup.add(plaqueBoard);

  // 8. 城门拱券左右两侧外墙各挂一盏铁艺木托壁灯笼（对标原图拱门两侧壁灯位置与长影）
  for (const [idx, lx] of [-1.02, 3.02].entries()) {
    const ly = 2.34;
    const lz = WALL_Z + wallHalfThickAtY(ly) + 0.02;
    const wallLantern = createLanternUnit(materials, lanterns, {
      scale: 1.05,
      withWallBracket: true,
      phase: idx * 1.9
    });
    wallLantern.position.set(lx, ly, lz);
    wallGroup.add(wallLantern);
  }

  return wallGroup;
}

// ==================== 3. 歇山飞檐大城楼（全3D镂空细木格栅 + 双层立体斗拱 + 立体筒瓦大屋顶） ====================
function build3DLatticeAndDougongGatehouse(materials, lanterns) {
  const tower = new THREE.Group();
  // 坐落于 x = 1.0, z = -2.4, y = 4.35 城台之上（完美居中于前后垛口之间）
  tower.position.set(GATE_X, WALL_H, WALL_Z);

  const stoneMat = materials.cutMasonryStone.clone();
  stoneMat.color.multiplyScalar(0.95);

  // 1. 城楼青砖石须弥台基（宽 6.16m，深 2.24m，恰好夹在前后女墙内侧，抬高 0.36m 让朱红柱廊傲立于垛口之上）
  const podiumH = 0.36;
  const podiumW = 6.18;
  const podiumD = 2.26;
  const podium = new THREE.Mesh(
    createWeatheredBlockGeo(podiumW, podiumH, podiumD, 8, 2, 4, 0.008, 0.98, 31),
    stoneMat
  );
  podium.position.set(0, podiumH * 0.5, 0);
  tower.add(podium);

  // 台基上沿挑出回廊木平座（探出前后女墙内沿上方，宽 6.46m，深 2.68m）
  const deckY = podiumH + 0.06;
  const deckW = 6.46;
  const deckD = 2.68;
  const woodDeck = new THREE.Mesh(
    new THREE.BoxGeometry(deckW, 0.12, deckD),
    materials.darkWalnutTimber
  );
  woodDeck.position.set(0, podiumH + 0.04, 0);
  tower.add(woodDeck);

  // 2. 暗朱红老漆木明柱阵列 (agedCinnabarWood: 面阔三间 4 柱 × 进深两间 3 柱)
  const colXs = [-2.85, -0.95, 0.95, 2.85];
  const colZs = [-1.12, 0.0, 1.12];
  const colH = 1.72;
  const colBaseY = deckY;
  const colTopY = colBaseY + colH;

  const plinthGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.10, 10);
  const colGeo = new THREE.CylinderGeometry(0.108, 0.122, colH, 12); // 古建梭柱收分

  for (let ix = 0; ix < colXs.length; ix++) {
    for (let iz = 0; iz < colZs.length; iz++) {
      // 仅外圈廊柱立明柱
      if (ix > 0 && ix < colXs.length - 1 && iz === 1) continue;
      const cx = colXs[ix];
      const cz = colZs[iz];

      const cBase = new THREE.Mesh(plinthGeo, stoneMat);
      cBase.position.set(cx, colBaseY + 0.04, cz);
      tower.add(cBase);

      const colMesh = new THREE.Mesh(colGeo, materials.agedCinnabarWood);
      colMesh.position.set(cx, colBaseY + colH * 0.5 + 0.04, cz);
      tower.add(colMesh);
    }
  }

  // 3. 回廊四周深胡桃木「美人靠 / 寻杖木栏杆」（立体望柱 + 寻杖扶手 + 华板 + 密集立体蜀柱）
  const railH = 0.56;
  const railHalfX = deckW * 0.5 - 0.10;
  const railHalfZ = deckD * 0.5 - 0.10;
  const balusterBars = [];

  // 前后长边栏杆
  for (const sZ of [-1, 1]) {
    const rz = sZ * railHalfZ;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(railHalfX * 2 + 0.08, 0.06, 0.065), materials.darkWalnutTimber);
    topRail.position.set(0, colBaseY + railH, rz);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(railHalfX * 2, 0.045, 0.05), materials.darkWalnutTimber);
    midRail.position.set(0, colBaseY + railH * 0.62, rz);
    const botSill = new THREE.Mesh(new THREE.BoxGeometry(railHalfX * 2, 0.11, 0.055), materials.darkWalnutTimber);
    botSill.position.set(0, colBaseY + 0.10, rz);
    tower.add(topRail, midRail, botSill);

    for (let bx = -railHalfX + 0.18; bx <= railHalfX - 0.15; bx += 0.22) {
      balusterBars.push({ x: bx, y: colBaseY + railH * 0.52, z: rz, h: railH - 0.08 });
    }
  }
  // 左右短边栏杆
  for (const sX of [-1, 1]) {
    const rx = sX * railHalfX;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.06, railHalfZ * 2 + 0.08), materials.darkWalnutTimber);
    topRail.position.set(rx, colBaseY + railH, 0);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, railHalfZ * 2), materials.darkWalnutTimber);
    midRail.position.set(rx, colBaseY + railH * 0.62, 0);
    const botSill = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, railHalfZ * 2), materials.darkWalnutTimber);
    botSill.position.set(rx, colBaseY + 0.10, 0);
    tower.add(topRail, midRail, botSill);

    for (let bz = -railHalfZ + 0.18; bz <= railHalfZ - 0.15; bz += 0.22) {
      balusterBars.push({ x: rx, y: colBaseY + railH * 0.52, z: bz, h: railH - 0.08 });
    }
  }
  // 四角与分间望柱头
  for (const px of [-railHalfX, -0.95, 0.95, railHalfX]) {
    for (const pz of [-railHalfZ, railHalfZ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, railH + 0.12, 0.085), materials.darkWalnutTimber);
      post.position.set(px, colBaseY + (railH + 0.12) * 0.5, pz);
      tower.add(post);
    }
  }

  // 4. 殿身内退暗室核 + 全 3D 镂空细木条格栅门窗（绝不用贴图色块糊弄！）
  const coreW = 5.16;
  const coreD = 1.76;
  const coreH = colH - 0.04;
  // 深墨褐幽暗内堂衬核（退在立体木棂后方 9cm，让阳光照在立体木棂上在后方内衬投出深邃微距立体投影！）
  const darkRoomMat = new THREE.MeshStandardMaterial({
    color: 0x18110c,
    roughness: 0.95,
    metalness: 0.0
  });
  const innerChamber = new THREE.Mesh(
    new THREE.BoxGeometry(coreW - 0.18, coreH - 0.06, coreD - 0.18),
    darkRoomMat
  );
  innerChamber.position.set(0, colBaseY + coreH * 0.5, 0);
  tower.add(innerChamber);

  const latticeBars = []; // { x, y, z, sx, sy, sz }
  const waistH = 0.54;
  const winBottom = colBaseY + waistH;
  const winTop = colBaseY + coreH - 0.12;
  const winH = winTop - winBottom;

  // 前后立面：各 3 开间，每间 4 扇隔扇花窗（带裙板、绦环板与密格直棂步步锦 3D 木条）
  for (const sZ of [1, -1]) {
    const fz = sZ * (coreD * 0.5);
    // 下部实木裙板与浮雕绦环板线脚
    const waistBoard = new THREE.Mesh(
      new THREE.BoxGeometry(coreW, waistH, 0.055),
      materials.darkWalnutTimber
    );
    waistBoard.position.set(0, colBaseY + waistH * 0.5, fz - sZ * 0.015);
    tower.add(waistBoard);

    // 上部中槛、上槛与每扇窗隔框
    for (const hy of [winBottom, winBottom + winH * 0.32, winBottom + winH * 0.68, winTop]) {
      latticeBars.push({ x: 0, y: hy, z: fz, sx: coreW, sy: 0.042, sz: 0.048 });
    }

    const panelCount = 12; // 3 间 × 4 扇隔扇门
    const panelW = coreW / panelCount;
    for (let p = 0; p <= panelCount; p++) {
      const px = -coreW * 0.5 + p * panelW;
      // 隔扇粗竖框
      latticeBars.push({ x: px, y: colBaseY + coreH * 0.5, z: fz, sx: 0.044, sy: coreH, sz: 0.052 });

      if (p < panelCount) {
        // 裙板浮雕方框芯板
        const cx = px + panelW * 0.5;
        latticeBars.push({ x: cx, y: colBaseY + waistH * 0.52, z: fz + sZ * 0.012, sx: panelW * 0.72, sy: waistH * 0.56, sz: 0.03 });

        // 扇心镂空细木竖棂（每扇 3 根 2.2cm 真实立体细木条！）
        for (let m = 1; m <= 3; m++) {
          const mx = px + (m / 4) * panelW;
          latticeBars.push({ x: mx, y: winBottom + winH * 0.5, z: fz, sx: 0.021, sy: winH, sz: 0.028 });
        }
        // 步步锦几何短横枨交织
        latticeBars.push({ x: cx - panelW * 0.12, y: winBottom + winH * 0.50, z: fz, sx: panelW * 0.48, sy: 0.020, sz: 0.028 });
        latticeBars.push({ x: cx + panelW * 0.12, y: winBottom + winH * 0.84, z: fz, sx: panelW * 0.48, sy: 0.020, sz: 0.028 });
        latticeBars.push({ x: cx, y: winBottom + winH * 0.16, z: fz, sx: panelW * 0.56, sy: 0.020, sz: 0.028 });
      }
    }
  }

  // 左右山面：各 2 开间立体木格栅窗
  for (const sX of [-1, 1]) {
    const fx = sX * (coreW * 0.5);
    const waistSide = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, waistH, coreD),
      materials.darkWalnutTimber
    );
    waistSide.position.set(fx - sX * 0.015, colBaseY + waistH * 0.5, 0);
    tower.add(waistSide);

    for (const hy of [winBottom, winBottom + winH * 0.5, winTop]) {
      latticeBars.push({ x: fx, y: hy, z: 0, sx: 0.048, sy: 0.042, sz: coreD });
    }
    const sidePanels = 4;
    const spW = coreD / sidePanels;
    for (let p = 0; p <= sidePanels; p++) {
      const pz = -coreD * 0.5 + p * spW;
      latticeBars.push({ x: fx, y: colBaseY + coreH * 0.5, z: pz, sx: 0.052, sy: coreH, sz: 0.044 });
      if (p < sidePanels) {
        for (let m = 1; m <= 3; m++) {
          const mz = pz + (m / 4) * spW;
          latticeBars.push({ x: fx, y: winBottom + winH * 0.5, z: mz, sx: 0.028, sy: winH, sz: 0.021 });
        }
      }
    }
  }

  // 合并栏杆蜀柱与全部 3D 窗棂为一个高效 InstancedMesh
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const totalTimberInst = balusterBars.length + latticeBars.length;
  const latticeInst = new THREE.InstancedMesh(unitBox, materials.weatheredTimberLight, totalTimberInst);
  const dummy = new THREE.Object3D();
  let tIdx = 0;
  for (const b of balusterBars) {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.036, b.h, 0.036);
    dummy.updateMatrix();
    latticeInst.setMatrixAt(tIdx++, dummy.matrix);
  }
  for (const l of latticeBars) {
    dummy.position.set(l.x, l.y, l.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(l.sx, l.sy, l.sz);
    dummy.updateMatrix();
    latticeInst.setMatrixAt(tIdx++, dummy.matrix);
  }
  latticeInst.instanceMatrix.needsUpdate = true;
  tower.add(latticeInst);

  // 5. 柱头阑额、普拍枋与双层立体斗拱挑檐层 (colTopY .. roofBaseY)
  const architraveW = 5.92;
  const architraveD = 2.42;
  // 阑额（暗朱红额枋）与普拍枋（深胡桃木）
  for (const sZ of [-1, 1]) {
    const beam1 = new THREE.Mesh(new THREE.BoxGeometry(architraveW, 0.14, 0.16), materials.agedCinnabarWood);
    beam1.position.set(0, colTopY - 0.06, sZ * 1.12);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(architraveW + 0.16, 0.08, 0.22), materials.darkWalnutTimber);
    beam2.position.set(0, colTopY + 0.05, sZ * 1.12);
    tower.add(beam1, beam2);
  }
  for (const sX of [-1, 1]) {
    const sBeam1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, architraveD), materials.agedCinnabarWood);
    sBeam1.position.set(sX * 2.85, colTopY - 0.06, 0);
    const sBeam2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, architraveD + 0.16), materials.darkWalnutTimber);
    sBeam2.position.set(sX * 2.85, colTopY + 0.05, 0);
    tower.add(sBeam1, sBeam2);
  }

  // 双层立体斗拱群（柱头科 + 补间铺作 + 转角铺作：栌斗 + 第一跳华拱/泥道拱 + 第二跳挑檐令拱/耍头）
  const dougongParts = [];
  const dgY = colTopY + 0.10;
  const frontDgXs = [-2.85, -1.90, -0.95, 0.0, 0.95, 1.90, 2.85];
  for (const sZ of [-1, 1]) {
    const baseZ = sZ * 1.12;
    for (const dx of frontDgXs) {
      // 栌斗
      dougongParts.push({ x: dx, y: dgY + 0.04, z: baseZ, sx: 0.22, sy: 0.09, sz: 0.22 });
      // 第一层泥道横拱 + 出跳华拱
      dougongParts.push({ x: dx, y: dgY + 0.12, z: baseZ, sx: 0.44, sy: 0.075, sz: 0.11 });
      dougongParts.push({ x: dx, y: dgY + 0.12, z: baseZ + sZ * 0.12, sx: 0.11, sy: 0.08, sz: 0.46 });
      // 第二层慢拱 + 外跳挑檐令拱与昂嘴耍头
      dougongParts.push({ x: dx, y: dgY + 0.21, z: baseZ + sZ * 0.24, sx: 0.58, sy: 0.075, sz: 0.11 });
      dougongParts.push({ x: dx, y: dgY + 0.20, z: baseZ + sZ * 0.28, sx: 0.10, sy: 0.075, sz: 0.68 });
    }
    // 挑檐檩与替木枋
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(6.85, 0.11, 0.14), materials.darkWalnutTimber);
    purlin.position.set(0, dgY + 0.28, sZ * 1.48);
    tower.add(purlin);
  }

  for (const sX of [-1, 1]) {
    const baseX = sX * 2.85;
    for (const dz of [-1.12, -0.56, 0.0, 0.56, 1.12]) {
      dougongParts.push({ x: baseX, y: dgY + 0.04, z: dz, sx: 0.22, sy: 0.09, sz: 0.22 });
      dougongParts.push({ x: baseX + sX * 0.12, y: dgY + 0.12, z: dz, sx: 0.46, sy: 0.08, sz: 0.11 });
      dougongParts.push({ x: baseX + sX * 0.24, y: dgY + 0.21, z: dz, sx: 0.11, sy: 0.075, sz: 0.54 });
      dougongParts.push({ x: baseX + sX * 0.28, y: dgY + 0.20, z: dz, sx: 0.66, sy: 0.075, sz: 0.10 });
    }
    const sidePurlin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 3.65), materials.darkWalnutTimber);
    sidePurlin.position.set(sX * 3.22, dgY + 0.28, 0);
    tower.add(sidePurlin);
  }

  // 檐下密集出挑飞椽列（让仰视与斜阳下檐口阴影富有极细微距层次）
  const roofBaseY = dgY + 0.31;
  for (const sZ of [-1, 1]) {
    for (let rx = -3.85; rx <= 3.85; rx += 0.22) {
      dougongParts.push({ x: rx, y: roofBaseY - 0.02, z: sZ * 2.08, sx: 0.055, sy: 0.055, sz: 1.38 });
    }
  }
  for (const sX of [-1, 1]) {
    for (let rz = -2.45; rz <= 2.45; rz += 0.22) {
      dougongParts.push({ x: sX * 3.55, y: roofBaseY - 0.02, z: rz, sx: 1.28, sy: 0.055, sz: 0.055 });
    }
  }

  const dgInst = new THREE.InstancedMesh(unitBox, materials.darkWalnutTimber, dougongParts.length);
  dougongParts.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    dgInst.setMatrixAt(idx, dummy.matrix);
  });
  dgInst.instanceMatrix.needsUpdate = true;
  tower.add(dgInst);

  // 6. 歇山立体筒瓦飞檐大屋顶（严格按契约调用共享 build3DTiledRoof）
  const mainRoof = build3DTiledRoof({
    style: 'hip_gable',
    width: 8.6,
    depth: 5.8,
    height: 2.15,
    curve: 0.19,
    materials,
    seed: 11
  });
  mainRoof.position.set(0, roofBaseY, 0);
  tower.add(mainRoof);

  // 檐下木平棊吊顶暗衬板（封住歇山大屋顶底面仰视缝隙，绝不穿出屋面瓦坡）
  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(6.95, 0.08, 4.15),
    materials.darkWalnutTimber
  );
  soffit.position.set(0, roofBaseY + 0.02, 0);
  tower.add(soffit);

  // 7. 飞檐四角垂挂暖橘小灯笼（注册进 lanterns）
  let lPhase = 0.7;
  for (const sX of [-1, 1]) {
    for (const sZ of [-1, 1]) {
      const eaveLantern = createLanternUnit(materials, lanterns, {
        scale: 0.78,
        withWallBracket: false,
        phase: (lPhase += 1.35)
      });
      // 恰好挂在四角翼角飞翘挑檐下沿
      eaveLantern.position.set(sX * 3.92, roofBaseY + 0.24, sZ * 2.58);
      tower.add(eaveLantern);
    }
  }

  return tower;
}

// ==================== 4. 城头左右敌楼小亭、微风朱红战旗与城后两进平顶内署院落 ====================
function buildWatchPavilion({
  width,
  depth,
  roofHeight,
  roofStyle,
  seed,
  materials,
  lanterns,
  hasGong = false
}) {
  const pav = new THREE.Group();

  // 低矮青石基台
  const baseH = 0.22;
  const colSpanX = width - 0.92;
  const colSpanZ = Math.min(depth - 0.82, 1.88);
  const plinth = new THREE.Mesh(
    createWeatheredBlockGeo(colSpanX + 0.42, baseH, colSpanZ + 0.36, 4, 1, 3, 0.008, 0.98, seed),
    materials.cutMasonryStone
  );
  plinth.position.y = baseH * 0.5;
  pav.add(plinth);

  // 四根敞轩老木柱 + 美人靠坐凳低栏
  const postH = 1.38;
  const postGeo = new THREE.CylinderGeometry(0.082, 0.094, postH, 10);
  for (const sX of [-1, 1]) {
    for (const sZ of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, materials.darkWalnutTimber);
      post.position.set(sX * colSpanX * 0.5, baseH + postH * 0.5, sZ * colSpanZ * 0.5);
      pav.add(post);
    }
  }

  // 左右两侧美人靠长凳与前后额枋雀替
  for (const sX of [-1, 1]) {
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.06, colSpanZ),
      materials.weatheredTimberLight
    );
    bench.position.set(sX * colSpanX * 0.5, baseH + 0.38, 0);
    const backRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.24, colSpanZ),
      materials.darkWalnutTimber
    );
    backRail.position.set(sX * (colSpanX * 0.5 + 0.08), baseH + 0.54, 0);
    pav.add(bench, backRail);

    const sideBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.13, colSpanZ + 0.26),
      materials.darkWalnutTimber
    );
    sideBeam.position.set(sX * colSpanX * 0.5, baseH + postH - 0.05, 0);
    pav.add(sideBeam);
  }

  for (const sZ of [-1, 1]) {
    const frontBeam = new THREE.Mesh(
      new THREE.BoxGeometry(colSpanX + 0.34, 0.13, 0.11),
      materials.agedCinnabarWood
    );
    frontBeam.position.set(0, baseH + postH - 0.05, sZ * colSpanZ * 0.5);
    const subTie = new THREE.Mesh(
      new THREE.BoxGeometry(colSpanX + 0.44, 0.09, 0.14),
      materials.darkWalnutTimber
    );
    subTie.position.set(0, baseH + postH + 0.05, sZ * colSpanZ * 0.5);
    pav.add(frontBeam, subTie);
  }

  // 巡更小亭内悬铁边铜更锣与鼓架（丰富微距细节）
  if (hasGong) {
    const gongCross = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.05), materials.darkWalnutTimber);
    gongCross.position.set(0.35, baseH + postH - 0.16, 0);
    const gongDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20, 0.20, 0.035, 16),
      new THREE.MeshStandardMaterial({ color: 0xb68b42, roughness: 0.38, metalness: 0.72 })
    );
    gongDisk.rotation.z = Math.PI / 2;
    gongDisk.rotation.y = 0.4;
    gongDisk.position.set(0.35, baseH + postH - 0.48, 0);
    pav.add(gongCross, gongDisk);
  }

  // 檐角挂一盏小守夜灯笼
  const pavLantern = createLanternUnit(materials, lanterns, {
    scale: 0.65,
    withWallBracket: false,
    phase: seed * 0.31
  });
  pavLantern.position.set(width * 0.42, baseH + postH + 0.08, depth * 0.42);
  pav.add(pavLantern);

  const roof = build3DTiledRoof({
    style: roofStyle,
    width,
    depth,
    height: roofHeight,
    curve: 0.16,
    materials,
    seed
  });
  roof.position.y = baseH + postH + 0.09;
  pav.add(roof);

  return pav;
}

// 构建多段曲面垂坠褶皱的暗朱红镶旧金边战旗 + 老木旗杆
function buildWarBanner(materials) {
  const bannerGroup = new THREE.Group();
  // 位于左敌楼左侧城头前沿 (x = -6.9, z = -1.25, y = 4.35)
  bannerGroup.position.set(-6.9, WALL_H, -1.25);

  // 夹杆青石座与木楔
  const stoneClamp = new THREE.Mesh(
    createWeatheredBlockGeo(0.46, 0.44, 0.42, 3, 2, 2, 0.01, 0.88, 61),
    materials.cutMasonryStone
  );
  stoneClamp.position.y = 0.22;
  bannerGroup.add(stoneClamp);

  const poleH = 3.35;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.068, poleH, 10),
    materials.darkWalnutTimber
  );
  pole.position.y = poleH * 0.5 + 0.1;
  bannerGroup.add(pole);

  // 铁矛枪头与朱缨顶饰
  const spear = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.24, 6), materials.agedIron);
  spear.position.y = poleH + 0.22;
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 8), materials.agedCinnabarWood);
  tuft.position.y = poleH + 0.08;
  bannerGroup.add(spear, tuft);

  // 挑旗斜横木杆（让战旗如原图般饱满舒展而不干瘪）
  const topArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.35, 6), materials.darkWalnutTimber);
  topArm.rotation.z = -Math.PI / 2 - 0.18;
  topArm.position.set(0.66, poleH - 0.16, 0.02);
  bannerGroup.add(topArm);

  // 多段细分曲面垂坠褶皱旗面（24×14 网格，支持 update(time) 微风轻拂）
  const segU = 24;
  const segV = 14;
  const flagW = 1.62;
  const flagH = 0.96;
  const flagGeo = new THREE.BufferGeometry();
  const verts = new Float32Array((segU + 1) * (segV + 1) * 3);
  const baseCoords = new Float32Array((segU + 1) * (segV + 1) * 2);
  const uvs = new Float32Array((segU + 1) * (segV + 1) * 2);
  const indices = [];

  let ptr = 0;
  let uvPtr = 0;
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU; // 0 (绑杆侧) -> 1 (飘尾燕尾侧)
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 (下缘) -> 1 (上缘)
      baseCoords[uvPtr] = u;
      baseCoords[uvPtr + 1] = v;
      uvs[uvPtr] = u;
      uvs[uvPtr + 1] = v;
      uvPtr += 2;
      ptr += 3;
    }
  }

  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * (segV + 1) + iv;
      const b = (iu + 1) * (segV + 1) + iv;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  flagGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  flagGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  flagGeo.setIndex(indices);

  const deformFlag = (time = 0) => {
    const pos = flagGeo.attributes.position;
    const count = (segU + 1) * (segV + 1);
    for (let i = 0; i < count; i++) {
      const u = baseCoords[i * 2];
      const v = baseCoords[i * 2 + 1];

      // 燕尾轻微内凹切口 + 重力自然悬垂折皱
      const swallowIndent = u > 0.82 ? ((u - 0.82) / 0.18) * (1 - Math.abs(v - 0.5) * 2) * 0.24 : 0;
      const x = 0.05 + (u * flagW - swallowIndent) * (1 - 0.04 * u);

      // 重力下垂：旗尾及下沿顺斜杆自然下坠，并叠加斜向布料折痕高度差
      const droop = Math.pow(u, 1.45) * 0.34 + Math.sin(u * Math.PI) * (1 - v) * 0.11;
      const y = (poleH - 0.06) - (1 - v) * flagH * (1 - 0.08 * u) - droop + Math.sin(u * 6.5 - time * 2.1) * 0.025 * u;

      // 多频斜向布料褶皱（即便静态帧也极具雕塑感垂坠波纹，动态微风柔和拂动）
      const pleat1 = Math.sin(u * 7.2 - v * 2.6 - time * 2.35) * 0.13 * Math.pow(u, 0.85);
      const pleat2 = Math.sin(u * 14.5 - v * 4.2 - time * 3.7 + 1.1) * 0.048 * u;
      const windSway = Math.sin(time * 1.4 + u * 2.2) * 0.065 * u + u * 0.14;
      const z = pleat1 + pleat2 + windSway;

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    flagGeo.computeVertexNormals();
  };

  deformFlag(0.6); // 初始帧即呈现优美饱满的自然风动褶皱

  const flagMat = createWarBannerMaterial(materials);
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  bannerGroup.add(flagMesh);

  return { group: bannerGroup, updateFlag: deformFlag };
}

// 城墙后方内城：两进平顶土坯结合木廊的内署院落（精准卡位英雄镜头城楼左后上方背景）
function buildInnerFortressCompound(materials) {
  const compound = new THREE.Group();
  compound.position.set(-2.4, 0, -8.0);

  // 1. 内署夯土院墙圈与东侧配厢房 (x 局部: -5.2 .. +3.2, z 局部: -3.2 .. +2.2)
  const yardWallBack = new THREE.Mesh(
    createWeatheredBlockGeo(8.2, 2.75, 0.48, 8, 3, 2, 0.018, 0.90, 71),
    materials.adobeHouse
  );
  yardWallBack.position.set(-1.0, 1.375, -3.1);
  const yardWallEast = new THREE.Mesh(
    createWeatheredBlockGeo(0.48, 2.65, 5.2, 2, 3, 6, 0.016, 0.90, 72),
    materials.adobeHouse
  );
  yardWallEast.position.set(3.0, 1.325, -0.5);
  compound.add(yardWallBack, yardWallEast);

  // 前进东厢平顶土坯木廊房（单层高 3.55m）
  const frontWing = new THREE.Mesh(
    createWeatheredBlockGeo(3.6, 3.45, 2.5, 5, 4, 3, 0.016, 0.93, 73),
    materials.adobeHouse
  );
  frontWing.position.set(0.8, 1.725, -0.3);
  const frontParapet = new THREE.Mesh(
    createWeatheredBlockGeo(3.72, 0.28, 2.62, 5, 1, 3, 0.01, 0.96, 74),
    materials.erodedMudPlaster
  );
  frontParapet.position.set(0.8, 3.52, -0.3);
  compound.add(frontWing, frontParapet);

  // 2. 后进双层平顶土坯木廊主堂（高 5.15m，从默认黄金机位恰好在左敌楼与主城楼屋顶缺口后上方露出暖土黄二层与深色木柱廊！）
  const hallX = -2.5;
  const hallZ = -1.1;
  const hallW = 4.8;
  const hallD = 3.1;
  const hallH1 = 2.85;
  const hallH2 = 2.15;

  // 一层厚重收分土坯台身
  const lowerBody = new THREE.Mesh(
    createWeatheredBlockGeo(hallW, hallH1, hallD, 6, 4, 4, 0.02, 0.92, 75),
    materials.adobeHouse
  );
  lowerBody.position.set(hallX, hallH1 * 0.5, hallZ);
  compound.add(lowerBody);

  // 二层退台土坯堂身 + 朝前 (+Z) 与朝东 (+X) 木构柱廊与格栅暗窗（复刻原图顶部虚化古建暖黄与深褐对比！）
  const upperW = 4.35;
  const upperD = 2.65;
  const upperBody = new THREE.Mesh(
    createWeatheredBlockGeo(upperW - 0.45, hallH2, upperD - 0.45, 6, 3, 4, 0.016, 0.95, 76),
    materials.erodedMudPlaster
  );
  upperBody.position.set(hallX - 0.15, hallH1 + hallH2 * 0.5, hallZ - 0.15);
  compound.add(upperBody);

  // 二层深凹阴影暗窗带
  const shadowBandMat = new THREE.MeshStandardMaterial({ color: 0x221710, roughness: 0.95 });
  const winBandFront = new THREE.Mesh(new THREE.BoxGeometry(upperW - 0.8, 0.95, 0.12), shadowBandMat);
  winBandFront.position.set(hallX - 0.15, hallH1 + 1.15, hallZ + (upperD - 0.45) * 0.5 - 0.12);
  const winBandEast = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, upperD - 0.8), shadowBandMat);
  winBandEast.position.set(hallX + (upperW - 0.45) * 0.5 - 0.12, hallH1 + 1.15, hallZ - 0.15);
  compound.add(winBandFront, winBandEast);

  // 二层外挑木廊柱、额枋与屋顶女儿墙压檐梁
  const verandaTopY = hallH1 + hallH2;
  for (let i = 0; i < 5; i++) {
    const px = hallX - upperW * 0.46 + i * (upperW * 0.92 / 4);
    const vCol = new THREE.Mesh(new THREE.BoxGeometry(0.12, hallH2, 0.12), materials.darkWalnutTimber);
    vCol.position.set(px, hallH1 + hallH2 * 0.5, hallZ + upperD * 0.45);
    compound.add(vCol);
  }
  for (let j = 0; j < 3; j++) {
    const pz = hallZ - upperD * 0.42 + j * (upperD * 0.42);
    const eCol = new THREE.Mesh(new THREE.BoxGeometry(0.12, hallH2, 0.12), materials.darkWalnutTimber);
    eCol.position.set(hallX + upperW * 0.44, hallH1 + hallH2 * 0.5, pz);
    compound.add(eCol);
  }

  // 平顶厚重木挑檐枋 + 土坯矮女儿墙围边 + 排栿排水槽
  const eaveTimber = new THREE.Mesh(
    new THREE.BoxGeometry(upperW + 0.24, 0.16, upperD + 0.24),
    materials.darkWalnutTimber
  );
  eaveTimber.position.set(hallX, verandaTopY + 0.04, hallZ);
  compound.add(eaveTimber);

  const roofSlab = new THREE.Mesh(
    createWeatheredBlockGeo(upperW + 0.12, 0.16, upperD + 0.12, 5, 1, 3, 0.01, 1.0, 77),
    materials.adobeHouse
  );
  roofSlab.position.set(hallX, verandaTopY + 0.18, hallZ);
  compound.add(roofSlab);

  // 屋顶四周矮泥埂女儿墙
  for (const sZ of [-1, 1]) {
    const rimZ = new THREE.Mesh(
      createWeatheredBlockGeo(upperW + 0.14, 0.26, 0.22, 5, 1, 1, 0.01, 0.92, 78 + sZ),
      materials.erodedMudPlaster
    );
    rimZ.position.set(hallX, verandaTopY + 0.34, hallZ + sZ * (upperD * 0.5 - 0.04));
    compound.add(rimZ);
  }
  for (const sX of [-1, 1]) {
    const rimX = new THREE.Mesh(
      createWeatheredBlockGeo(0.22, 0.26, upperD + 0.14, 1, 1, 4, 0.01, 0.92, 81 + sX),
      materials.erodedMudPlaster
    );
    rimX.position.set(hallX + sX * (upperW * 0.5 - 0.04), verandaTopY + 0.34, hallZ);
    compound.add(rimX);
  }

  // 内署平顶上点缀 3 只储水陶瓮
  for (const [jx, jz, sc] of [[-0.9, 0.4, 1.0], [-0.55, 0.55, 0.78], [0.85, -0.35, 0.9]]) {
    const jar = new THREE.Mesh(
      new THREE.SphereGeometry(0.19 * sc, 10, 8),
      sc > 0.85 ? materials.glazedTerracotta : materials.matteClayJar
    );
    jar.scale.y = 1.28;
    jar.position.set(hallX + jx, verandaTopY + 0.26 + 0.18 * sc, hallZ + jz);
    compound.add(jar);
  }

  return compound;
}

// ==================== 主导出入口：buildFortressMonument(materials) ====================
export function buildFortressMonument(materials) {
  const group = new THREE.Group();
  group.name = 'HexiFortressMonument';
  const lanterns = [];

  // 1 & 2. 连续收分夯土大城垣 + 剥落浅黄泥皮浮雕 + 排栿垛口 + 21楔石半圆拱券与「陽關驛」古匾
  const greatWall = buildGreatWallAndArchway(materials, lanterns);
  group.add(greatWall);

  // 3. 城门主歇山飞檐大城楼 (x = 1.0, z = -2.4, y = 4.35)
  const mainGatehouse = build3DLatticeAndDougongGatehouse(materials, lanterns);
  group.add(mainGatehouse);

  // 4a. 主城楼左上方城头：四柱敞轩青瓦悬山敌楼小亭 (x = -4.5, z = -2.4, y = 4.35)
  const leftPavilion = buildWatchPavilion({
    width: 3.4,
    depth: 2.7,
    roofHeight: 0.95,
    roofStyle: 'gable',
    seed: 23,
    materials,
    lanterns,
    hasGong: false
  });
  leftPavilion.position.set(-4.5, WALL_H, WALL_Z);
  group.add(leftPavilion);

  // 4b. 左敌楼左侧城头：老木旗杆与多段曲面褶皱暗朱红镶旧金边战旗 (x = -6.9, z = -1.25, y = 4.35)
  const { group: warBannerGroup, updateFlag } = buildWarBanner(materials);
  group.add(warBannerGroup);

  // 4c. 主城楼右侧城头：青瓦敌楼巡更小亭 (x = +6.9, z = -2.4, y = 4.35, width: 3.5, depth: 2.8)
  const rightPavilion = buildWatchPavilion({
    width: 3.5,
    depth: 2.8,
    roofHeight: 1.02,
    roofStyle: 'hip_gable',
    seed: 37,
    materials,
    lanterns,
    hasGong: true
  });
  rightPavilion.position.set(6.9, WALL_H, WALL_Z);
  group.add(rightPavilion);

  // 4d. 城墙后方内城：半座两进平顶土坯结合木廊的内署院落 (x = -2.4, z = -8.0, y = 0)
  const innerCompound = buildInnerFortressCompound(materials);
  group.add(innerCompound);

  // 5. 全网格投射与接收阴影统一校验
  applyShadows(group);

  // 动态呼吸与微风动画更新
  function update(time = 0) {
    updateFlag(time);

    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      if (l.anchor) {
        const ph = l.phase || 0;
        l.anchor.rotation.z = Math.sin(time * 1.35 + ph) * 0.032;
        l.anchor.rotation.x = Math.cos(time * 1.05 + ph * 0.7) * 0.022;
      }
    }
  }

  return { group, lanterns, update };
}
