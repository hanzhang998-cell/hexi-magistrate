// 《河西守令》写实微距标杆场景 —— 半埋古石板街、青石窄渠木桥、木构坊肆与细叶古树
import * as THREE from 'three';
import { build3DTiledRoof } from './materials.js';

// ============================================================================
// 确定性伪随机与二维风沙噪声工具
// ============================================================================

function createRng(seed = 1) {
  let s = (Math.abs(Math.floor(seed)) * 16807 + 12345) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x, z, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// ============================================================================
// 通用高精几何体构造器（合并网格、微倒角石块、渐变树枝管、旋转陶器、贴合山墙）
// ============================================================================

function mergeBufferGeometries(geometries) {
  let totalVerts = 0;
  let totalIndices = 0;

  const prepared = geometries.map((g) => {
    const geo = g.index ? g : g.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    totalVerts += geo.attributes.position.count;
    if (geo.index) {
      totalIndices += geo.index.count;
    } else {
      totalIndices += geo.attributes.position.count;
    }
    return geo;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const geo of prepared) {
    const posAttr = geo.attributes.position;
    const normAttr = geo.attributes.normal;
    const uvAttr = geo.attributes.uv;
    const vCount = posAttr.count;

    positions.set(posAttr.array, vOffset * 3);
    if (normAttr) {
      normals.set(normAttr.array, vOffset * 3);
    }
    if (uvAttr) {
      uvs.set(uvAttr.array, vOffset * 2);
    }

    if (geo.index) {
      const idxArr = geo.index.array;
      for (let k = 0; k < idxArr.length; k++) {
        indices[iOffset + k] = idxArr[k] + vOffset;
      }
      iOffset += idxArr.length;
    } else {
      for (let k = 0; k < vCount; k++) {
        indices[iOffset + k] = vOffset + k;
      }
      iOffset += vCount;
    }
    vOffset += vCount;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/**
 * 带微倒角与岁月磨损棱边的立体石板/条石几何体（单位 1×1×1，中心在原点）
 */
function createBeveledStoneBoxGeometry(bevelX = 0.055, bevelY = 0.14, bevelZ = 0.055) {
  const geo = new THREE.BoxGeometry(1, 1, 1, 3, 2, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ax = Math.abs(x);
    const ay = Math.abs(y);
    const az = Math.abs(z);

    // 顶边与四角做圆润风化微倒角，让斜阳与 IBL 在每块石板边缘打出真实高光
    const edgeCount = (ax > 0.48 ? 1 : 0) + (ay > 0.48 ? 1 : 0) + (az > 0.48 ? 1 : 0);
    if (edgeCount >= 2) {
      if (ax > 0.48) x -= Math.sign(x) * bevelX * (ay > 0.48 ? 1.0 : 0.65);
      if (ay > 0.48 && y > 0) y -= bevelY;
      if (az > 0.48) z -= Math.sign(z) * bevelZ * (ay > 0.48 ? 1.0 : 0.65);
    }

    // 极细微的自然石面凹凸
    const ripple = (Math.sin(x * 9.3 + z * 7.1) * 0.014 + Math.cos(x * 13.7 - z * 11.3) * 0.01) * (y > 0 ? 1 : 0.2);
    pos.setXYZ(i, x, y + ripple, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 连续收分弯曲树干/树枝 TubeGeometry（无球节断层，根部自然粗壮，梢头纤细）
 */
function createTaperedBranchGeometry(points, tubularSegments, rStart, rEnd, radialSegments = 7, rootFlare = 0) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = geo.attributes.position;
  const ringStride = radialSegments + 1;

  const center = new THREE.Vector3();
  const offset = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    let radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
    if (rootFlare > 0 && t < 0.25) {
      const flareT = 1 - t / 0.25;
      radius += rootFlare * flareT * flareT;
    }

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * ringStride + j;
      offset.set(pos.getX(idx), pos.getY(idx), pos.getZ(idx)).sub(center);
      const angle = (j / radialSegments) * Math.PI * 2;
      const barkFlute = rootFlare > 0 ? 1 + Math.sin(angle * 4 + t * 5) * 0.09 * (1 - t) : 1;
      offset.multiplyScalar(radius * barkFlute);
      pos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 贴地圆润羽化浮沙堆几何体（边缘高度平滑归零，漫掩外侧石板无硬切线）
 */
function createSandDriftMoundGeometry(seed = 1) {
  const rng = createRng(seed);
  const segX = 16;
  const segZ = 14;
  const geo = new THREE.PlaneGeometry(1, 1, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const p1 = rng() * 6.28;
  const p2 = rng() * 6.28;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 2; // [-1, 1]
    const z = pos.getZ(i) * 2; // [-1, 1]
    const warpX = x + Math.sin(z * 2.4 + p1) * 0.16;
    const warpZ = z + Math.cos(x * 2.2 + p2) * 0.16;
    const r2 = warpX * warpX + warpZ * warpZ;
    const falloff = Math.max(0, 1 - r2);
    const dome = Math.pow(falloff, 1.65);
    // 风纹棱脊感
    const ripple = (0.9 + 0.14 * Math.sin(x * 5.0 + z * 2.5 + p1)) * dome;
    pos.setXYZ(i, pos.getX(i) * (1 + 0.08 * Math.sin(z * 3 + p2)), ripple, pos.getZ(i));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 旋转对称陶瓮/水缸/酒坛/竹篓生成器
 */
function createPotteryGeometry(kind = 'urn') {
  let pts;
  if (kind === 'large_vat') {
    pts = [
      [0.0, 0.0],
      [0.19, 0.0],
      [0.26, 0.16],
      [0.32, 0.36],
      [0.30, 0.52],
      [0.23, 0.61],
      [0.25, 0.65],
      [0.21, 0.66],
      [0.18, 0.59]
    ];
  } else if (kind === 'wine_jar') {
    pts = [
      [0.0, 0.0],
      [0.11, 0.0],
      [0.18, 0.14],
      [0.21, 0.27],
      [0.16, 0.38],
      [0.09, 0.44],
      [0.11, 0.47],
      [0.08, 0.48],
      [0.0, 0.46]
    ];
  } else if (kind === 'small_pot') {
    pts = [
      [0.0, 0.0],
      [0.09, 0.0],
      [0.14, 0.1],
      [0.15, 0.2],
      [0.11, 0.27],
      [0.125, 0.3],
      [0.09, 0.305],
      [0.0, 0.29]
    ];
  } else {
    // basket 竹篓
    pts = [
      [0.0, 0.0],
      [0.14, 0.0],
      [0.19, 0.12],
      [0.22, 0.28],
      [0.235, 0.35],
      [0.21, 0.36],
      [0.19, 0.22],
      [0.0, 0.22]
    ];
  }
  const vecPts = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecPts, 16);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 与 materials.js 中 build3DTiledRoof 反宇曲线严丝合缝贴合的山墙三角墙面
 */
function createFittedGableWallGeometry(depth, height, curve, thickness) {
  const halfD = depth * 0.5;
  const roofY = (t) => {
    const base = (1 - t) * height;
    const sag = Math.sin(t * Math.PI) * height * curve;
    const flare = Math.pow(t, 3.2) * height * 0.08;
    return base - sag + flare;
  };

  const shape = new THREE.Shape();
  const spanHalf = halfD - 0.16;
  shape.moveTo(-spanHalf, -0.04);
  for (let i = 8; i >= 0; i--) {
    const t = (i / 8) * (spanHalf / halfD);
    shape.lineTo(-t * halfD, roofY(t) - 0.01);
  }
  for (let i = 1; i <= 8; i++) {
    const t = (i / 8) * (spanHalf / halfD);
    shape.lineTo(t * halfD, roofY(t) - 0.01);
  }
  shape.lineTo(spanHalf, -0.04);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness * 0.5);
  // 默认沿 X 法向（与 build3DTiledRoof 默认山墙在 ±X 一致）
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 全 3D 精细镂空古建木格栅花窗（真实立体棂条 + 内退温润背衬板，让 GTAO 与斜阳打出细腻木影）
 */
function build3DLatticeWindow({
  width = 0.95,
  height = 1.15,
  cols = 5,
  rows = 4,
  materials,
  withCrossApron = false,
  backingMaterial = null
}) {
  const winGroup = new THREE.Group();
  const frameDepth = 0.065;
  const frameThick = 0.048;
  const parts = [];

  const addBoxPart = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(g);
  };

  // 外框上下左右
  addBoxPart(width, frameThick, frameDepth, 0, height * 0.5 - frameThick * 0.5, 0);
  addBoxPart(width, frameThick, frameDepth, 0, -height * 0.5 + frameThick * 0.5, 0);
  addBoxPart(frameThick, height - frameThick * 2, frameDepth, -width * 0.5 + frameThick * 0.5, 0, 0);
  addBoxPart(frameThick, height - frameThick * 2, frameDepth, width * 0.5 - frameThick * 0.5, 0, 0);

  // 中间双扇立梃
  addBoxPart(frameThick * 0.72, height - frameThick * 2, frameDepth * 0.85, 0, 0, 0.004);

  const innerW = width - frameThick * 2;
  const innerH = height - frameThick * 2;
  const latticeY0 = withCrossApron ? -height * 0.5 + frameThick + innerH * 0.32 : -height * 0.5 + frameThick;
  const latticeH = withCrossApron ? innerH * 0.68 : innerH;

  if (withCrossApron) {
    // 下部裙板横枨
    addBoxPart(innerW, frameThick * 0.75, frameDepth * 0.85, 0, latticeY0, 0.004);
  }

  // 精细竖直木棂条
  const barThick = 0.018;
  const barDepth = 0.026;
  for (let c = 1; c < cols; c++) {
    const x = -innerW * 0.5 + (c / cols) * innerW;
    if (Math.abs(x) < 0.02) continue;
    addBoxPart(barThick, latticeH, barDepth, x, latticeY0 + latticeH * 0.5, 0.008);
  }

  // 横向步步锦格栅横档
  for (let r = 1; r < rows; r++) {
    const y = latticeY0 + (r / rows) * latticeH;
    addBoxPart(innerW, barThick, barDepth * 0.9, 0, y, 0.008);
  }

  // 传统步步锦中心小方格点缀
  if (cols >= 4 && rows >= 3) {
    const ringW = innerW * 0.42;
    const ringH = latticeH * 0.42;
    const cy = latticeY0 + latticeH * 0.5;
    addBoxPart(ringW, barThick * 1.1, barDepth, 0, cy + ringH * 0.5, 0.011);
    addBoxPart(ringW, barThick * 1.1, barDepth, 0, cy - ringH * 0.5, 0.011);
  }

  const mergedLattice = mergeBufferGeometries(parts);
  const latticeMesh = new THREE.Mesh(mergedLattice, materials.darkWalnutTimber);
  latticeMesh.castShadow = true;
  latticeMesh.receiveShadow = true;
  winGroup.add(latticeMesh);

  // 裙板浮雕芯板
  if (withCrossApron) {
    const apronH = innerH * 0.32 - 0.02;
    const apronMesh = new THREE.Mesh(
      new THREE.BoxGeometry(innerW - 0.02, apronH, 0.028),
      materials.weatheredTimberLight
    );
    apronMesh.position.set(0, -height * 0.5 + frameThick + apronH * 0.5, -0.006);
    apronMesh.castShadow = true;
    apronMesh.receiveShadow = true;
    winGroup.add(apronMesh);
  }

  // 内退深暗木纸背衬层（保证镂空棂条投出清晰立体阴影，同时避免看穿空腔）
  const backingMat = backingMaterial || materials.weatheredTimberLight;
  const backPanel = new THREE.Mesh(
    new THREE.BoxGeometry(innerW - 0.01, latticeH - 0.01, 0.014),
    backingMat
  );
  backPanel.position.set(0, latticeY0 + latticeH * 0.5, -0.024);
  backPanel.receiveShadow = true;
  winGroup.add(backPanel);

  return winGroup;
}

/**
 * 檐下暖橘小灯笼（含铸铁木盖、发光宣纸芯、底穗与可选柔和近景暖点光，注册入 lanterns）
 */
function createHangingLantern({
  materials,
  lanterns,
  swayList,
  scale = 1.0,
  cordLength = 0.16,
  withPointLight = false,
  phase = 0
}) {
  const pivot = new THREE.Group();

  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, cordLength, 5),
    materials.agedIron
  );
  cord.position.y = -cordLength * 0.5;
  pivot.add(cord);

  const bodyY = -cordLength - 0.11 * scale;

  const topCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045 * scale, 0.088 * scale, 0.036 * scale, 10),
    materials.darkWalnutTimber
  );
  topCap.position.y = bodyY + 0.095 * scale;
  topCap.castShadow = true;
  pivot.add(topCap);

  const paperGeo = new THREE.SphereGeometry(0.092 * scale, 12, 10);
  paperGeo.scale(0.92, 1.18, 0.92);
  const paperCore = new THREE.Mesh(paperGeo, materials.lanternPaper);
  paperCore.position.y = bodyY;
  pivot.add(paperCore);

  const botCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072 * scale, 0.042 * scale, 0.032 * scale, 10),
    materials.darkWalnutTimber
  );
  botCap.position.y = bodyY - 0.095 * scale;
  pivot.add(botCap);

  const tassel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014 * scale, 0.005 * scale, 0.08 * scale, 6),
    materials.agedCinnabarWood
  );
  tassel.position.y = bodyY - 0.145 * scale;
  pivot.add(tassel);

  let pointLight = null;
  if (withPointLight) {
    pointLight = new THREE.PointLight(0xff8e36, 0.34, 3.0, 2.0);
    pointLight.position.set(0, bodyY - 0.02 * scale, 0);
    pointLight.castShadow = false;
    pivot.add(pointLight);
  }

  paperCore.userData.lanternGroup = pivot;
  paperCore.userData.pointLight = pointLight;
  paperCore.userData.baseIntensity = pointLight ? pointLight.intensity : 0;
  paperCore.light = pointLight;
  lanterns.push(paperCore);

  if (swayList) {
    swayList.push({ pivot, light: pointLight, phase });
  }

  return pivot;
}

// ============================================================================
// 1. 高细分风积沙地（160×160, 30m×30m）与 440+ 块半埋错落古石板大道
// ============================================================================

function streetCenterX(z) {
  if (z <= -0.4) return 1.0;
  return 1.0 + Math.sin((z + 0.4) * 0.19) * 0.075;
}

function evaluateDesertTerrain(x, z) {
  // 基础微起伏沙地
  let y = (fbm2D(x * 0.18 + 11.3, z * 0.18 - 7.1, 3) - 0.5) * 0.075;
  y += (valueNoise2D(x * 0.65 + 3.1, z * 0.65 + 5.7) - 0.5) * 0.024;

  // 1) 城墙根 (z ≈ -0.55) 柔和风积浮沙坡（避开城门洞通道 x ∈ [-0.7, +2.7]）
  const gateOpenMask = 1.0 - smoothstep(2.05, 1.35, Math.abs(x - 1.0));
  const wallDist = Math.abs(z - (-0.52));
  const wallBerm = Math.exp(-(wallDist * wallDist) / (2 * 0.95 * 0.95)) * 0.21 * gateOpenMask;
  y += wallBerm * (0.82 + 0.35 * valueNoise2D(x * 0.9 + 2.0, z * 0.9));

  // 2) 左侧建筑群外缘与巷道之间的风积沙坡
  const leftSideDist = Math.abs(x - (-2.35));
  if (z > -0.4 && z < 13.5) {
    const leftDune = Math.exp(-(leftSideDist * leftSideDist) / (2 * 1.05 * 1.05)) * 0.135;
    y += leftDune * (0.75 + 0.45 * valueNoise2D(x * 0.7, z * 0.55 + 4.2));
  }
  // 左上土坯院房四周沙坡
  const nwHouseRing = Math.abs(Math.hypot(x - (-8.7), z - 1.5) - 2.65);
  y += Math.exp(-(nwHouseRing * nwHouseRing) / 1.1) * 0.13;

  // 3) 主街两侧路肩微隆浮沙带 + 路床与双车辙微凹
  const cx = streetCenterX(z);
  const dxRoad = x - cx;
  const inStreetZ = smoothstep(-5.2, -4.4, z) * (1 - smoothstep(14.6, 15.3, z));

  // 街道左肩隆起 (x ≈ cx - 1.85) 与右肩微隆 (x ≈ cx + 1.65，在窄渠西岸前收住)
  const leftShoulder = Math.exp(-Math.pow(dxRoad + 1.88, 2) / 0.42) * 0.125 * gateOpenMask;
  const rightShoulder = Math.exp(-Math.pow(dxRoad - 1.58, 2) / 0.22) * 0.085 * gateOpenMask * (z < 7.8 && z > 6.7 ? 0.3 : 1.0);
  y += (leftShoulder + rightShoulder) * inStreetZ * (0.8 + 0.36 * valueNoise2D(x * 1.1, z * 0.8));

  // 石板路床微压平与双道浅车辙
  const roadBedMask = (1 - smoothstep(1.45, 2.05, Math.abs(dxRoad))) * inStreetZ;
  const rut1 = Math.exp(-Math.pow(dxRoad + 0.52, 2) / 0.055);
  const rut2 = Math.exp(-Math.pow(dxRoad - 0.54, 2) / 0.055);
  const rutDepth = (rut1 + rut2) * 0.032;
  y = THREE.MathUtils.lerp(y, -0.012 - rutDepth, roadBedMask * 0.88);

  // 城门拱洞内部绝对平整过道 (z ∈ [-4.6, -0.4], x ∈ [-0.65, 2.65])
  const gateTunnelMask =
    (1 - smoothstep(1.35, 1.85, Math.abs(x - 1.0))) *
    smoothstep(-5.0, -4.3, z) *
    (1 - smoothstep(-0.6, 0.2, z));
  y = THREE.MathUtils.lerp(y, -0.008, gateTunnelMask);

  // 4) 右侧平直窄排水渠沟槽 (x = +3.35, z = +1.0 .. +15.0，宽 1.15m，深 0.56m)
  const canalZMask = smoothstep(0.75, 1.28, z) * (1 - smoothstep(14.85, 15.2, z));
  const canalHalfW = 0.575;
  const dxCanal = Math.abs(x - 3.35);
  const canalCross = 1 - smoothstep(canalHalfW - 0.16, canalHalfW + 0.06, dxCanal);
  const canalFactor = canalZMask * canalCross;
  if (canalFactor > 0.001) {
    const bottomNoise = (valueNoise2D(x * 3.2, z * 2.4) - 0.5) * 0.03;
    y = THREE.MathUtils.lerp(y, -0.56 + bottomNoise, canalFactor);
  }

  return { y, rutFactor: (rut1 + rut2) * roadBedMask, canalFactor };
}

function buildGroundAndFlagstoneAvenue(materials) {
  const section = new THREE.Group();
  section.name = 'DesertGroundAndFlagstones';

  // 1) 160×160 高细分 30m × 30m 荒漠风积沙地网格
  const groundGeo = new THREE.PlaneGeometry(30, 30, 160, 160);
  groundGeo.rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const { y, rutFactor, canalFactor } = evaluateDesertTerrain(x, z);
    pos.setY(i, y);

    // 顶点色严格保持 0.92 ~ 1.0 明亮温润基准，绝不涂黑泥巴色！
    const nWarm = fbm2D(x * 0.28 + 5.2, z * 0.28 + 9.4, 2);
    const nFine = valueNoise2D(x * 1.4 - 2.1, z * 1.4 + 3.7);
    let r = 0.945 + nWarm * 0.052;
    let g = 0.935 + nWarm * 0.048 + (nFine - 0.5) * 0.022;
    let b = 0.922 + nWarm * 0.042 - (nFine - 0.5) * 0.018;

    // 仅在车辙沟底轻压微湿砂土色
    if (rutFactor > 0.01) {
      const rf = Math.min(1, rutFactor * 0.85);
      r = THREE.MathUtils.lerp(r, 0.81, rf);
      g = THREE.MathUtils.lerp(g, 0.77, rf);
      b = THREE.MathUtils.lerp(b, 0.72, rf);
    }

    // 仅在窄排水渠底压暗为湿润砂土色
    if (canalFactor > 0.05) {
      const cf = smoothstep(0.1, 0.85, canalFactor);
      r = THREE.MathUtils.lerp(r, 0.56, cf);
      g = THREE.MathUtils.lerp(g, 0.51, cf);
      b = THREE.MathUtils.lerp(b, 0.44, cf);
    }

    colors[i * 3] = Math.min(1.0, r);
    colors[i * 3 + 1] = Math.min(1.0, g);
    colors[i * 3 + 2] = Math.min(1.0, b);
  }

  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const groundMesh = new THREE.Mesh(groundGeo, materials.desertGround);
  groundMesh.receiveShadow = true;
  groundMesh.castShadow = false;
  section.add(groundMesh);

  // 2) 440+ 块大小各异、错缝铺砌、半埋浮沙的立体微倒角古石板 (InstancedMesh)
  const rng = createRng(2026);
  const slabRecords = [];

  let curZ = -4.6;
  let rowIdx = 0;
  while (curZ < 14.95) {
    const rowDepth = 0.29 + rng() * 0.13; // 0.29 ~ 0.42m 细密错缝古石板
    const zCenter = curZ + rowDepth * 0.5;
    const inGate = zCenter < -0.45;
    const cx = streetCenterX(zCenter);
    const halfSpan = inGate ? 1.5 : 1.82 + (rng() - 0.5) * 0.18;

    // 外缘参差不齐自然收放（消灭直线路缘）
    const leftJitter = inGate ? 0 : (rng() - 0.38) * 0.3;
    const rightJitter = inGate ? 0 : (rng() - 0.42) * 0.22;
    let curX = cx - halfSpan + leftJitter + (rowIdx % 2 === 1 ? 0.12 : 0);
    const maxX = Math.min(2.7, cx + halfSpan + rightJitter);

    while (curX < maxX - 0.18) {
      let slabW = 0.27 + rng() * 0.29; // 0.27 ~ 0.56m 大小错落
      if (curX + slabW > maxX) {
        slabW = maxX - curX;
      }
      if (slabW < 0.18) break;

      const xCenter = curX + slabW * 0.5;
      const edgeDistRatio = Math.abs(xCenter - cx) / halfSpan;

      // 最外侧偶尔缺损或碎裂成两半，打破齐整阵列
      const skipOuter = !inGate && edgeDistRatio > 0.9 && rng() < 0.12;
      if (!skipOuter) {
        const splitTwo = !inGate && rowDepth > 0.36 && slabW > 0.42 && rng() < 0.22;
        if (splitTwo) {
          const halfD = (rowDepth - 0.026) * 0.5;
          for (const subS of [-1, 1]) {
            slabRecords.push({
              x: xCenter + (rng() - 0.5) * 0.018,
              z: zCenter + subS * (halfD * 0.5 + 0.013),
              w: slabW - 0.026,
              d: halfD,
              edgeRatio: edgeDistRatio
            });
          }
        } else {
          slabRecords.push({
            x: xCenter + (rng() - 0.5) * 0.02,
            z: zCenter + (rng() - 0.5) * 0.016,
            w: slabW - (0.022 + rng() * 0.02),
            d: rowDepth - (0.022 + rng() * 0.02),
            edgeRatio: edgeDistRatio
          });
        }
      }
      curX += slabW + 0.012 + rng() * 0.016;
    }

    curZ += rowDepth + 0.012 + rng() * 0.016;
    rowIdx++;
  }

  // 通往古旧小木桥 (z ≈ 7.3) 与民居门前的踏步青石板
  const bridgeSteppingStones = [
    { x: 4.38, z: 7.12, w: 0.52, d: 0.42, edgeRatio: 0.5 },
    { x: 4.46, z: 7.56, w: 0.48, d: 0.38, edgeRatio: 0.5 },
    { x: 4.92, z: 7.28, w: 0.54, d: 0.46, edgeRatio: 0.6 },
    { x: 5.42, z: 7.18, w: 0.46, d: 0.44, edgeRatio: 0.65 },
    // 茶肆抱厦前与蓝布棚前的零星散落踏脚石
    { x: -1.18, z: 2.35, w: 0.48, d: 0.38, edgeRatio: 0.85 },
    { x: -1.25, z: 2.82, w: 0.42, d: 0.35, edgeRatio: 0.85 },
    { x: -2.25, z: 7.85, w: 0.52, d: 0.42, edgeRatio: 0.8 },
    { x: -2.15, z: 8.38, w: 0.46, d: 0.38, edgeRatio: 0.8 }
  ];
  for (const st of bridgeSteppingStones) {
    slabRecords.push(st);
  }

  // 控制总数精准落在 400 ~ 480 块之间
  const finalSlabs = slabRecords.slice(0, 472);

  const slabGeo = createBeveledStoneBoxGeometry(0.055, 0.14, 0.055);
  const slabInst = new THREE.InstancedMesh(slabGeo, materials.flagstoneSlab, finalSlabs.length);
  slabInst.castShadow = true;
  slabInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = [
    new THREE.Color(0xc5bcb0), // 暖灰青石
    new THREE.Color(0xd7c4a6), // 苍黄砂岩
    new THREE.Color(0xcbb191), // 浅赭石
    new THREE.Color(0xbab3a8), // 风化青褐灰
    new THREE.Color(0xdecba9)  // 浮尘暖砂石
  ];
  const tmpColor = new THREE.Color();
  const maxTiltRad = THREE.MathUtils.degToRad(1.8);

  for (let i = 0; i < finalSlabs.length; i++) {
    const s = finalSlabs[i];
    const slabH = 0.115;

    // 路中微拱、车辙微沉、边缘略低以便半埋入浮沙
    const rutDip =
      (Math.exp(-Math.pow(s.x - (streetCenterX(s.z) - 0.52), 2) / 0.07) +
        Math.exp(-Math.pow(s.x - (streetCenterX(s.z) + 0.54), 2) / 0.07)) *
      0.018;
    const edgeSink = smoothstep(0.65, 1.0, s.edgeRatio) * 0.022;
    const topY = THREE.MathUtils.clamp(
      0.042 + rng() * 0.043 - rutDip - edgeSink,
      0.025,
      0.085
    );

    dummy.position.set(s.x, topY - slabH * 0.5, s.z);
    dummy.rotation.set(
      (rng() * 2 - 1) * maxTiltRad,
      (rng() * 2 - 1) * 0.042,
      (rng() * 2 - 1) * maxTiltRad
    );
    dummy.scale.set(s.w, slabH, s.d);
    dummy.updateMatrix();
    slabInst.setMatrixAt(i, dummy.matrix);

    // 暖灰青石、苍黄砂岩、浅赭石自然色彩混合
    const pA = palette[Math.floor(rng() * palette.length)];
    const pB = palette[Math.floor(rng() * palette.length)];
    col.copy(pA).lerp(pB, rng());
    // 越靠近沙缘的石板带一点点风沙暖调
    if (s.edgeRatio > 0.72) {
      tmpColor.setHex(0xe2cca9);
      col.lerp(tmpColor, (s.edgeRatio - 0.72) * 0.65);
    }
    const shade = 0.92 + rng() * 0.15;
    col.multiplyScalar(shade);
    slabInst.setColorAt(i, col);
  }

  slabInst.instanceMatrix.needsUpdate = true;
  if (slabInst.instanceColor) slabInst.instanceColor.needsUpdate = true;
  slabInst.computeBoundingSphere();
  section.add(slabInst);

  // 3) 关键接地细节：石板街两侧边缘与缝隙间堆叠圆润扁平 sandDrift 浮沙漫掩体块
  const driftGroup = new THREE.Group();
  const driftGeos = [
    createSandDriftMoundGeometry(11),
    createSandDriftMoundGeometry(29),
    createSandDriftMoundGeometry(47)
  ];

  const addDriftMound = (x, z, sx, sy, sz, rotY) => {
    const g = driftGeos[Math.floor(rng() * driftGeos.length)];
    const m = new THREE.Mesh(g, materials.sandDrift);
    const baseTerrain = evaluateDesertTerrain(x, z).y;
    m.position.set(x, Math.max(-0.01, baseTerrain - 0.012), z);
    m.rotation.y = rotY;
    m.scale.set(sx, sy, sz);
    m.receiveShadow = true;
    m.castShadow = false;
    driftGroup.add(m);
  };

  // 沿左路缘 (x ≈ -0.85 .. -0.35) 漫掩外侧石板半截入沙
  for (let z = -0.3; z <= 14.4; z += 0.82 + rng() * 0.45) {
    const cx = streetCenterX(z);
    addDriftMound(
      cx - 1.72 + (rng() - 0.5) * 0.28,
      z,
      0.85 + rng() * 0.55,
      0.052 + rng() * 0.036,
      1.15 + rng() * 0.75,
      (rng() - 0.5) * 0.7
    );
  }

  // 沿右路缘与窄渠青石岸之间 (x ≈ +2.45 .. +2.78) 漫掩碎沙舌
  for (let z = -0.2; z <= 14.4; z += 0.95 + rng() * 0.5) {
    if (z > 6.4 && z < 8.2) continue; // 避开木桥桥头踏面
    const cx = streetCenterX(z);
    addDriftMound(
      cx + 1.56 + (rng() - 0.5) * 0.22,
      z,
      0.68 + rng() * 0.36,
      0.044 + rng() * 0.028,
      1.05 + rng() * 0.65,
      (rng() - 0.5) * 0.6
    );
  }

  // 路心石缝间零星浅薄积沙舌与城门墙根风积沙包
  const accentDrifts = [
    [-1.35, -0.45, 1.8, 0.14, 1.25, 0.2],
    [-3.1, -0.48, 2.2, 0.15, 1.2, -0.1],
    [3.3, -0.42, 1.9, 0.13, 1.15, 0.15],
    [0.25, 0.35, 0.85, 0.038, 0.7, 0.4],
    [1.65, 3.6, 0.9, 0.04, 0.85, -0.3],
    [0.35, 5.4, 0.95, 0.042, 1.0, 0.25],
    [0.45, 10.6, 0.88, 0.039, 0.9, -0.2]
  ];
  for (const [x, z, sx, sy, sz, ry] of accentDrifts) {
    addDriftMound(x, z, sx, sy, sz, ry);
  }
  section.add(driftGroup);

  // 4) 城门前、顽石边与街口散落百余颗细碎砂砾小石子 (InstancedMesh)
  const pebbleCount = 155;
  const pebbleGeo = new THREE.DodecahedronGeometry(0.5, 0);
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, materials.flagstoneSlab, pebbleCount);
  pebbleInst.castShadow = true;
  pebbleInst.receiveShadow = true;

  for (let i = 0; i < pebbleCount; i++) {
    let px;
    let pz;
    const mode = rng();
    if (mode < 0.36) {
      // 城门前与左侧顽石周边
      px = -2.4 + rng() * 5.6;
      pz = -0.75 + rng() * 3.2;
    } else if (mode < 0.78) {
      // 石板路两侧沙肩与砖缝
      const z = -0.2 + rng() * 14.6;
      const side = rng() < 0.58 ? -1 : 1;
      px = streetCenterX(z) + side * (1.35 + rng() * 0.85);
      pz = z;
    } else {
      // 小木桥两岸与茶肆摊前
      px = (rng() < 0.5 ? -2.4 : 4.1) + (rng() - 0.5) * 1.6;
      pz = 2.5 + rng() * 8.5;
    }

    const py = Math.max(0.015, evaluateDesertTerrain(px, pz).y + 0.012);
    const sBase = 0.028 + rng() * 0.058;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rng() * 3.14, rng() * 3.14, rng() * 3.14);
    dummy.scale.set(sBase * (0.9 + rng() * 0.5), sBase * (0.48 + rng() * 0.35), sBase * (0.85 + rng() * 0.45));
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);

    const pShade = 0.72 + rng() * 0.32;
    col.setRGB(0.82 * pShade, 0.74 * pShade, 0.62 * pShade);
    pebbleInst.setColorAt(i, col);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  pebbleInst.computeBoundingSphere();
  section.add(pebbleInst);

  return section;
}

// ============================================================================
// 2. 青石护岸窄沟与沧桑古旧小木桥（x = +3.35, z = +1.0 .. +15.0，桥在 z = +7.3）
// ============================================================================

function buildStoneCanalAndWoodenBridge(materials, animatedState) {
  const group = new THREE.Group();
  group.name = 'StoneCanalAndWoodenBridge';
  const rng = createRng(7331);

  const canalX = 3.35;
  const zStart = 1.0;
  const zEnd = 15.0;

  // 1) 两侧错缝风化青石护岸条石墙 + 压顶条石 + 北端暗渠石券口 (InstancedMesh)
  const stoneBlocks = [];

  for (const bankSide of [-1, 1]) {
    const wallX = canalX + bankSide * 0.49;
    // 下部两层错缝护岸条石
    for (let layer = 0; layer < 2; layer++) {
      const yCenter = -0.39 + layer * 0.19;
      let z = zStart + (layer % 2 === 1 ? 0.24 : 0);
      while (z < zEnd - 0.15) {
        const len = 0.42 + rng() * 0.28;
        const actualLen = Math.min(len, zEnd - z);
        if (actualLen < 0.18) break;
        stoneBlocks.push({
          x: wallX + (rng() - 0.5) * 0.018,
          y: yCenter + (rng() - 0.5) * 0.01,
          z: z + actualLen * 0.5,
          w: 0.23 + rng() * 0.03,
          h: 0.178,
          d: actualLen - 0.018,
          rotX: (rng() - 0.5) * 0.02,
          rotY: (rng() - 0.5) * 0.025,
          rotZ: (rng() - 0.5) * 0.02,
          shade: 0.84 + rng() * 0.22
        });
        z += actualLen + 0.012;
      }
    }

    // 顶部厚实风化青石压顶石 (略微挑出沟壁，高低风化微差)
    const copeX = canalX + bankSide * 0.51;
    let zCope = zStart;
    while (zCope < zEnd - 0.15) {
      const len = 0.52 + rng() * 0.34;
      const actualLen = Math.min(len, zEnd - zCope);
      if (actualLen < 0.2) break;
      // 桥头落脚处略压实平整
      const nearBridge = Math.abs(zCope + actualLen * 0.5 - 7.3) < 0.95;
      stoneBlocks.push({
        x: copeX + (rng() - 0.5) * 0.016,
        y: (nearBridge ? 0.015 : 0.022) + (rng() - 0.5) * 0.018,
        z: zCope + actualLen * 0.5,
        w: 0.29 + rng() * 0.03,
        h: 0.125,
        d: actualLen - 0.02,
        rotX: (rng() - 0.5) * 0.022,
        rotY: (rng() - 0.5) * 0.03,
        rotZ: (rng() - 0.5) * 0.024,
        shade: 0.92 + rng() * 0.18
      });
      zCope += actualLen + 0.014;
    }
  }

  // 北端 z = +1.0 石砌暗渠涵洞端墙（防止 360° 旋转时看到沟头断口）
  stoneBlocks.push(
    { x: canalX, y: 0.01, z: zStart - 0.06, w: 1.24, h: 0.16, d: 0.26, rotX: 0, rotY: 0, rotZ: 0, shade: 0.96 },
    { x: canalX - 0.34, y: -0.24, z: zStart - 0.05, w: 0.36, h: 0.36, d: 0.24, rotX: 0, rotY: 0, rotZ: 0, shade: 0.86 },
    { x: canalX + 0.34, y: -0.24, z: zStart - 0.05, w: 0.36, h: 0.36, d: 0.24, rotX: 0, rotY: 0, rotZ: 0, shade: 0.88 }
  );

  // 沟底散落湿润鹅卵碎石
  for (let k = 0; k < 38; k++) {
    const sideBias = (rng() - 0.5) * 0.66;
    stoneBlocks.push({
      x: canalX + sideBias,
      y: -0.52 + rng() * 0.03,
      z: zStart + 0.3 + rng() * (zEnd - zStart - 0.5),
      w: 0.07 + rng() * 0.08,
      h: 0.045 + rng() * 0.035,
      d: 0.08 + rng() * 0.1,
      rotX: rng() * 0.5,
      rotY: rng() * 3.14,
      rotZ: rng() * 0.5,
      shade: 0.62 + rng() * 0.2
    });
  }

  const stoneGeo = createBeveledStoneBoxGeometry(0.06, 0.13, 0.06);
  const canalMasonryInst = new THREE.InstancedMesh(stoneGeo, materials.cutMasonryStone, stoneBlocks.length);
  canalMasonryInst.castShadow = true;
  canalMasonryInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < stoneBlocks.length; i++) {
    const b = stoneBlocks[i];
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    canalMasonryInst.setMatrixAt(i, dummy.matrix);

    // cutMasonryStone 本身带暖青砂色 0xb9aa95，instanceColor 围绕 1.0 微调明暗冷暖
    col.setRGB(b.shade * (0.97 + rng() * 0.06), b.shade * (0.98 + rng() * 0.04), b.shade * (0.99 + rng() * 0.05));
    canalMasonryInst.setColorAt(i, col);
  }
  canalMasonryInst.instanceMatrix.needsUpdate = true;
  if (canalMasonryInst.instanceColor) canalMasonryInst.instanceColor.needsUpdate = true;
  canalMasonryInst.computeBoundingSphere();
  group.add(canalMasonryInst);

  // 2) 沟底暗湿砂石层与一线低调清浅的反光溪水带（绝不用刺眼青绿色！）
  const wetSiltMat = new THREE.MeshStandardMaterial({
    color: 0x4b4235,
    normalMap: materials.desertGround.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.45
  });
  const wetSiltBed = new THREE.Mesh(new THREE.PlaneGeometry(0.76, zEnd - zStart, 4, 28), wetSiltMat);
  wetSiltBed.rotation.x = -Math.PI / 2;
  wetSiltBed.position.set(canalX, -0.525, (zStart + zEnd) * 0.5);
  wetSiltBed.receiveShadow = true;
  group.add(wetSiltBed);

  const waterGeo = new THREE.PlaneGeometry(0.46, zEnd - zStart - 0.15, 10, 56);
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const wz = wPos.getZ(i);
    // 蜿蜒窄浅细流边缘微卷
    const meander = Math.sin(wz * 0.85) * 0.055 + Math.cos(wz * 1.7) * 0.025;
    wPos.setX(i, wx * (0.86 + 0.18 * Math.sin(wz * 1.1)) + meander);
  }
  waterGeo.computeVertexNormals();

  const streamWaterMat = new THREE.MeshStandardMaterial({
    color: 0x3b382b, // 低调清浅暗茶褐水色，仅靠低粗糙度反射天光微澜
    normalMap: materials.desertGround.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.11,
    metalness: 0.12,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 1.25
  });
  const streamMesh = new THREE.Mesh(waterGeo, streamWaterMat);
  streamMesh.position.set(canalX, -0.475, (zStart + zEnd) * 0.5);
  streamMesh.receiveShadow = true;
  group.add(streamMesh);
  animatedState.waterMesh = streamMesh;

  // 3) 渠岸石缝与桥桩边的干枯细芦草丛
  const reedClumpSpots = [
    [2.98, 2.3], [3.72, 3.8], [2.96, 5.9], [3.74, 6.35],
    [2.95, 8.28], [3.75, 8.65], [3.0, 10.7], [3.71, 12.1], [2.97, 13.8]
  ];
  const reedGeo = new THREE.ConeGeometry(0.014, 1.0, 4);
  reedGeo.translate(0, 0.5, 0);
  const reedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0
  });
  const bladesPerSpot = 16;
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedClumpSpots.length * bladesPerSpot);
  reedInst.castShadow = true;
  reedInst.receiveShadow = true;

  let rIdx = 0;
  for (const [rx, rz] of reedClumpSpots) {
    for (let b = 0; b < bladesPerSpot; b++) {
      const h = 0.24 + rng() * 0.34;
      const spreadA = rng() * Math.PI * 2;
      const spreadR = rng() * 0.09;
      dummy.position.set(rx + Math.cos(spreadA) * spreadR, -0.32 + rng() * 0.16, rz + Math.sin(spreadA) * spreadR);
      dummy.rotation.set((rng() - 0.5) * 0.42, rng() * Math.PI, (rng() - 0.5) * 0.42);
      dummy.scale.set(0.8 + rng() * 0.5, h, 0.8 + rng() * 0.5);
      dummy.updateMatrix();
      reedInst.setMatrixAt(rIdx, dummy.matrix);

      const tint = 0.85 + rng() * 0.25;
      col.setRGB(0.72 * tint, 0.61 * tint, 0.39 * tint);
      reedInst.setColorAt(rIdx, col);
      rIdx++;
    }
  }
  reedInst.instanceMatrix.needsUpdate = true;
  if (reedInst.instanceColor) reedInst.instanceColor.needsUpdate = true;
  reedInst.computeBoundingSphere();
  group.add(reedInst);

  // 4) 原图右下同款沧桑古旧小木桥 (x = +3.35, z = +7.3)
  const bridge = new THREE.Group();
  bridge.position.set(canalX, 0, 7.3);

  // 桥头接地软阴影
  for (const sX of [-0.62, 0.62]) {
    const bridgeShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 1.75), materials.contactShadow);
    bridgeShadow.rotation.x = -Math.PI / 2;
    bridgeShadow.position.set(sX, 0.088, 0);
    bridge.add(bridgeShadow);
  }

  // 两根横跨青石渠岸的粗圆木纵梁 (沿 X 轴跨渠)
  for (const sZ of [-0.54, 0.54]) {
    const beamPts = [
      new THREE.Vector3(-0.92, 0.095, sZ),
      new THREE.Vector3(0, 0.12, sZ + (rng() - 0.5) * 0.02),
      new THREE.Vector3(0.92, 0.095, sZ)
    ];
    const beamGeo = createTaperedBranchGeometry(beamPts, 8, 0.078, 0.072, 8);
    const beamMesh = new THREE.Mesh(beamGeo, materials.darkWalnutTimber);
    beamMesh.castShadow = true;
    beamMesh.receiveShadow = true;
    bridge.add(beamMesh);
  }

  // 9 块宽窄微差且略带残损斜角的旧榆木桥面板 (weatheredTimberLight)
  const plankCount = 9;
  const spanX = 1.72;
  let curPX = -spanX * 0.5;
  const avgStep = spanX / plankCount;

  for (let i = 0; i < plankCount; i++) {
    const tNorm = (i + 0.5) / plankCount;
    const archY = Math.sin(tNorm * Math.PI) * 0.026;
    const plankW = avgStep * (0.82 + rng() * 0.16); // 留出真实木板缝隙
    const plankLen = 1.54 + (rng() - 0.5) * 0.11;
    const plankH = 0.044 + (rng() - 0.5) * 0.006;

    // 定制带残损斜角端头的旧榆木板几何体
    const pGeo = new THREE.BoxGeometry(plankW, plankH, plankLen, 2, 1, 4);
    const pPos = pGeo.attributes.position;
    const chipN = (rng() - 0.5) * 0.045;
    const chipS = (rng() - 0.5) * 0.045;
    for (let v = 0; v < pPos.count; v++) {
      let vx = pPos.getX(v);
      let vy = pPos.getY(v);
      let vz = pPos.getZ(v);
      if (vz > plankLen * 0.45) {
        vz += Math.sign(vx) * chipS;
        if (vy > 0) vy -= 0.006;
      } else if (vz < -plankLen * 0.45) {
        vz += Math.sign(vx) * chipN;
        if (vy > 0) vy -= 0.006;
      }
      pPos.setXYZ(v, vx, vy, vz);
    }
    pGeo.computeVertexNormals();

    const plank = new THREE.Mesh(pGeo, materials.weatheredTimberLight);
    plank.position.set(
      curPX + avgStep * 0.5 + (rng() - 0.5) * 0.006,
      0.166 + archY + (rng() - 0.5) * 0.006,
      (rng() - 0.5) * 0.035
    );
    plank.rotation.set(
      (rng() - 0.5) * 0.018,
      (rng() - 0.5) * 0.024,
      (rng() - 0.5) * 0.02
    );
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);

    curPX += avgStep;
  }

  // 四角细木桩 + 中段护桩 + 质朴细木横栏杆
  for (const sZ of [-1, 1]) {
    const zRail = sZ * 0.73;
    const postXs = [-0.74, 0.74];
    for (const px of postXs) {
      const postPts = [
        new THREE.Vector3(px, -0.44, zRail),
        new THREE.Vector3(px + (rng() - 0.5) * 0.02, 0.22, zRail),
        new THREE.Vector3(px + (rng() - 0.5) * 0.035, 0.74 + (rng() - 0.5) * 0.04, zRail + sZ * 0.015)
      ];
      const postMesh = new THREE.Mesh(
        createTaperedBranchGeometry(postPts, 6, 0.048, 0.036, 7),
        materials.darkWalnutTimber
      );
      postMesh.castShadow = true;
      postMesh.receiveShadow = true;
      bridge.add(postMesh);
    }

    // 顶横栏圆木与中档斜撑细杆
    const topRailPts = [
      new THREE.Vector3(-0.86, 0.65, zRail),
      new THREE.Vector3(0, 0.675 + (rng() - 0.5) * 0.02, zRail + sZ * 0.015),
      new THREE.Vector3(0.86, 0.64, zRail)
    ];
    const topRail = new THREE.Mesh(
      createTaperedBranchGeometry(topRailPts, 8, 0.032, 0.028, 7),
      materials.weatheredTimberLight
    );
    topRail.castShadow = true;
    topRail.receiveShadow = true;
    bridge.add(topRail);

    const midRailPts = [
      new THREE.Vector3(-0.76, 0.41, zRail),
      new THREE.Vector3(0, 0.425, zRail),
      new THREE.Vector3(0.76, 0.405, zRail)
    ];
    const midRail = new THREE.Mesh(
      createTaperedBranchGeometry(midRailPts, 6, 0.022, 0.02, 6),
      materials.darkWalnutTimber
    );
    midRail.castShadow = true;
    bridge.add(midRail);
  }

  group.add(bridge);
  return group;
}

// ============================================================================
// 3. 左侧层叠市井建筑群（平顶晒瓮土房、双层木构茶酒肆、灰靛布棚耳房、抱厦杂货摊、左下角摊檐）
// ============================================================================

/**
 * 构建梯形微收分风化土坯屋体（消除笔直方块棱角）
 */
function createBatteredAdobeBodyGeometry(wBase, dBase, height, taper = 0.14) {
  const geo = new THREE.BoxGeometry(wBase, height, dBase, 6, 5, 6);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, y / height));
    const scaleXZ = 1 - (t * taper * 2) / Math.max(wBase, dBase);
    x *= scaleXZ;
    z *= scaleXZ;
    const organic = (valueNoise2D(x * 1.9 + y * 1.5, z * 1.9 - y * 1.3) - 0.5) * 0.032;
    pos.setXYZ(i, x + organic, y, z + organic);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 构建自然悬链微垂与风吹褶皱的粗麻布棚网格
 */
function createDrapedAwningGeometry(projX, spanZ, dropY, rafters = 5) {
  const segU = 22;
  const segV = 24;
  const verts = [];
  const uvs = [];
  const indices = [];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU; // 0 在墙面横梁，1 在外挑前沿
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0..1 沿街道 Z 向
      const x = u * projX;
      const z = (v - 0.5) * spanZ;
      const catenary = -Math.sin(u * Math.PI) * 0.088;
      const fold = -Math.abs(Math.sin(v * Math.PI * rafters)) * 0.026 * Math.sin(u * Math.PI * 0.92);
      const edgeCurl = Math.pow(u, 4) * Math.sin(v * Math.PI * 9) * 0.012;
      const y = -u * dropY + catenary + fold + edgeCurl;
      verts.push(x, y, z);
      uvs.push(u * 1.4, v * 1.8);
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

  // 外挑前沿自然下垂波浪布帘边 (valence skirt)
  const skirtRowStart = verts.length / 3;
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const z = (v - 0.5) * spanZ;
    const topIdx = segU * (segV + 1) + iv;
    const topX = verts[topIdx * 3];
    const topY = verts[topIdx * 3 + 1];
    verts.push(topX, topY, z);
    uvs.push(1.4, v * 1.8);

    const waveH = 0.115 + Math.sin(v * Math.PI * 7) * 0.016;
    verts.push(topX + 0.012, topY - waveH, z);
    uvs.push(1.52, v * 1.8);
  }
  for (let iv = 0; iv < segV; iv++) {
    const a = skirtRowStart + iv * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, c, b, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 市场烟火小道具生成器（圆鼓麻袋、竹编箩筐、手工独轮/双把木板车）
 */
function createBurlapSackGeometry(seed = 1) {
  const rng = createRng(seed);
  const geo = new THREE.SphereGeometry(0.22, 10, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // 底部压扁贴地，上部收口扎绳褶皱
    if (y < 0) {
      y *= 0.55;
      x *= 1.16;
      z *= 1.12;
    } else {
      const pinch = 1 - smoothstep(0.06, 0.21, y) * 0.45;
      x *= pinch;
      z *= pinch;
      y *= 1.25;
    }
    x += (rng() - 0.5) * 0.014;
    z += (rng() - 0.5) * 0.014;
    pos.setXYZ(i, x, y + 0.12, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildWoodenHandcart(materials, sackMat) {
  const cart = new THREE.Group();

  // 10 辐条包铁箍木车轮
  const wheel = new THREE.Group();
  wheel.position.set(0, 0.27, -0.34);

  const ironTire = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.02, 8, 20), materials.agedIron);
  ironTire.rotation.y = Math.PI / 2;
  ironTire.castShadow = true;
  wheel.add(ironTire);

  const woodFelloe = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.024, 8, 20), materials.darkWalnutTimber);
  woodFelloe.rotation.y = Math.PI / 2;
  woodFelloe.castShadow = true;
  wheel.add(woodFelloe);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.14, 10), materials.darkWalnutTimber);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  for (let s = 0; s < 10; s++) {
    const ang = (s / 10) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.46, 5), materials.weatheredTimberLight);
    spoke.rotation.x = ang;
    spoke.castShadow = true;
    wheel.add(spoke);
  }
  cart.add(wheel);

  // 倾斜车辕、木格栅车斗与支腿（后把手轻落地面）
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, 0.27, -0.34);
  deckGroup.rotation.x = -0.17; // 后部支腿着地自然微倾

  for (const sX of [-0.27, 0.27]) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 1.48), materials.darkWalnutTimber);
    shaft.position.set(sX, 0.04, 0.42);
    shaft.castShadow = true;
    deckGroup.add(shaft);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.24, 0.042), materials.darkWalnutTimber);
    leg.position.set(sX, -0.08, 0.78);
    leg.rotation.x = 0.15;
    leg.castShadow = true;
    deckGroup.add(leg);
  }

  for (let p = 0; p < 5; p++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.028, 0.15), materials.weatheredTimberLight);
    slat.position.set(0, 0.08, -0.08 + p * 0.175);
    slat.castShadow = true;
    slat.receiveShadow = true;
    deckGroup.add(slat);
  }

  // 车上装载麻袋与木箱
  const sack = new THREE.Mesh(createBurlapSackGeometry(91), sackMat);
  sack.position.set(-0.08, 0.09, 0.18);
  sack.rotation.z = 0.22;
  sack.scale.set(1.05, 0.85, 1.15);
  sack.castShadow = true;
  sack.receiveShadow = true;
  deckGroup.add(sack);

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.26), materials.weatheredTimberLight);
  crate.position.set(0.13, 0.2, 0.44);
  crate.rotation.y = 0.14;
  crate.castShadow = true;
  crate.receiveShadow = true;
  deckGroup.add(crate);

  cart.add(deckGroup);
  return cart;
}

function buildLeftVernacularCluster(materials, lanterns, animatedState) {
  const cluster = new THREE.Group();
  cluster.name = 'LeftVernacularBazaar';

  const largeVatGeo = createPotteryGeometry('large_vat');
  const wineJarGeo = createPotteryGeometry('wine_jar');
  const smallPotGeo = createPotteryGeometry('small_pot');
  const basketGeo = createPotteryGeometry('basket');

  // 粗麻袋与竹编谷物暖黄材质（复用已有法线贴图，零外部资源依赖）
  const burlapMat = new THREE.MeshStandardMaterial({
    color: 0xc8a97e,
    normalMap: materials.indigoAwningCloth.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.45
  });
  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0xc89958,
    normalMap: materials.weatheredTimberLight.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.55
  });
  const grainHeapMat = new THREE.MeshStandardMaterial({
    color: 0xdcb468,
    normalMap: materials.desertGround.normalMap,
    roughness: 0.9,
    metalness: 0.0
  });
  const terracottaClothMat = new THREE.MeshStandardMaterial({
    color: 0xa6523b,
    normalMap: materials.indigoAwningCloth.normalMap,
    roughness: 0.9,
    side: THREE.DoubleSide
  });

  // --------------------------------------------------------------------------
  // 3A. 左上西北平顶土坯院房 (x = -8.7, z = +1.5) + 平顶 7 只晒陶瓮长影
  // --------------------------------------------------------------------------
  const nwHouse = new THREE.Group();
  nwHouse.position.set(-8.7, -0.05, 1.5);
  nwHouse.rotation.y = 0.02;

  const nwBody = new THREE.Mesh(
    createBatteredAdobeBodyGeometry(4.45, 4.25, 2.74, 0.16),
    materials.adobeHouse
  );
  nwBody.castShadow = true;
  nwBody.receiveShadow = true;
  nwHouse.add(nwBody);

  // 屋基接地软阴影
  const nwShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 4.7), materials.contactShadow);
  nwShadow.rotation.x = -Math.PI / 2;
  nwShadow.position.y = 0.08;
  nwHouse.add(nwShadow);

  // 平顶泥面与四周矮泥埂女儿墙
  const roofDeckY = 2.72;
  const parapetH = 0.24;
  const parapetT = 0.22;
  const topW = 4.18;
  const topD = 3.98;

  const parapetSpecs = [
    [topW, parapetH, parapetT, 0, roofDeckY + parapetH * 0.5, topD * 0.5 - parapetT * 0.5],
    [topW, parapetH, parapetT, 0, roofDeckY + parapetH * 0.5, -topD * 0.5 + parapetT * 0.5],
    [parapetT, parapetH, topD - parapetT * 2, topW * 0.5 - parapetT * 0.5, roofDeckY + parapetH * 0.5, 0],
    [parapetT, parapetH, topD - parapetT * 2, -topW * 0.5 + parapetT * 0.5, roofDeckY + parapetH * 0.5, 0]
  ];
  for (const [pw, ph, pd, px, py, pz] of parapetSpecs) {
    const pMesh = new THREE.Mesh(createBeveledStoneBoxGeometry(0.08, 0.16, 0.08), materials.adobeHouse);
    pMesh.position.set(px, py, pz);
    pMesh.scale.set(pw, ph, pd);
    pMesh.castShadow = true;
    pMesh.receiveShadow = true;
    nwHouse.add(pMesh);
  }

  // 挑出木排水槽 (雨漏木笕) + 外露墙头檩木头
  const spout = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.13), materials.darkWalnutTimber);
  spout.position.set(topW * 0.5 + 0.2, roofDeckY - 0.04, 0.65);
  spout.rotation.z = -0.08;
  spout.castShadow = true;
  nwHouse.add(spout);

  for (let b = -1.3; b <= 1.3; b += 0.65) {
    const beamTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.1), materials.darkWalnutTimber);
    beamTip.position.set(topW * 0.5 + 0.03, 2.42, b);
    beamTip.castShadow = true;
    nwHouse.add(beamTip);
  }

  // 土墙深陷木格小窗与斜倚木梯
  const nwWin = build3DLatticeWindow({ width: 0.72, height: 0.68, cols: 4, rows: 3, materials });
  nwWin.rotation.y = Math.PI / 2;
  nwWin.position.set(2.14, 1.55, -0.45);
  nwHouse.add(nwWin);

  const nwWinSouth = build3DLatticeWindow({ width: 0.76, height: 0.7, cols: 4, rows: 3, materials });
  nwWinSouth.position.set(0.55, 1.55, 2.04);
  nwHouse.add(nwWinSouth);

  // 平顶成排与成簇摆放 7 只深褐釉陶瓮与粗陶坛（在低斜阳下投出原图标志性颗粒长影！）
  const roofJars = [
    { x: -0.78, z: 0.52, geo: wineJarGeo, mat: materials.glazedTerracotta, s: 1.02 },
    { x: -0.36, z: 0.31, geo: wineJarGeo, mat: materials.glazedTerracotta, s: 1.12 },
    { x: 0.08, z: 0.10, geo: largeVatGeo, mat: materials.glazedTerracotta, s: 0.78 },
    { x: 0.52, z: -0.12, geo: wineJarGeo, mat: materials.matteClayJar, s: 1.06 },
    { x: 0.92, z: -0.32, geo: smallPotGeo, mat: materials.glazedTerracotta, s: 1.25 },
    { x: -0.18, z: 0.78, geo: smallPotGeo, mat: materials.matteClayJar, s: 1.18 },
    { x: 0.36, z: 0.56, geo: wineJarGeo, mat: materials.glazedTerracotta, s: 0.92 }
  ];
  for (const j of roofJars) {
    const jarMesh = new THREE.Mesh(j.geo, j.mat);
    jarMesh.position.set(j.x, roofDeckY + 0.01, j.z);
    jarMesh.scale.setScalar(j.s);
    jarMesh.castShadow = true;
    jarMesh.receiveShadow = true;
    nwHouse.add(jarMesh);

    const jarLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085 * j.s, 0.095 * j.s, 0.03 * j.s, 10),
      materials.weatheredTimberLight
    );
    jarLid.position.set(j.x, roofDeckY + (j.geo === largeVatGeo ? 0.65 : j.geo === wineJarGeo ? 0.47 : 0.3) * j.s, j.z);
    jarLid.castShadow = true;
    nwHouse.add(jarLid);
  }
  cluster.add(nwHouse);

  // --------------------------------------------------------------------------
  // 3B. 左中双层木构青瓦茶酒肆主楼 (x = -5.8, z = +5.6)
  // --------------------------------------------------------------------------
  const teahouse = new THREE.Group();
  teahouse.position.set(-5.8, 0, 5.6);

  const thW = 4.3; // X 向进深
  const thD = 4.55; // Z 向面阔

  // 青石台基与接地遮蔽带
  const thShadow = new THREE.Mesh(new THREE.PlaneGeometry(thW + 1.0, thD + 1.0), materials.contactShadow);
  thShadow.rotation.x = -Math.PI / 2;
  thShadow.position.y = 0.025;
  teahouse.add(thShadow);

  const thPlinth = new THREE.Mesh(createBeveledStoneBoxGeometry(0.03, 0.1, 0.03), materials.cutMasonryStone);
  thPlinth.position.set(0, 0.06, 0);
  thPlinth.scale.set(thW + 0.24, 0.3, thD + 0.24);
  thPlinth.castShadow = true;
  thPlinth.receiveShadow = true;
  teahouse.add(thPlinth);

  // 一层内退墙芯（留出朝街 +X 侧 0.95m 深敞廊）
  const gfH = 1.92;
  const gfCore = new THREE.Mesh(
    new THREE.BoxGeometry(thW - 0.95, gfH, thD - 0.24),
    materials.adobeHouse
  );
  gfCore.position.set(-0.46, 0.21 + gfH * 0.5, 0);
  gfCore.castShadow = true;
  gfCore.receiveShadow = true;
  teahouse.add(gfCore);

  // 一层深胡桃木立柱敞廊、雀替梁枋、木柜台与酒坛
  const colXs = [-thW * 0.5 + 0.12, 0.42, thW * 0.5 - 0.12];
  const colZs = [-thD * 0.5 + 0.14, -thD * 0.165, thD * 0.165, thD * 0.5 - 0.14];
  for (const cx of colXs) {
    for (const cz of colZs) {
      if (cx < 0 && Math.abs(cz) < thD * 0.4) continue;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, gfH, 0.16), materials.darkWalnutTimber);
      post.position.set(cx, 0.21 + gfH * 0.5, cz);
      post.castShadow = true;
      post.receiveShadow = true;
      teahouse.add(post);

      const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 8), materials.cutMasonryStone);
      stoneBase.position.set(cx, 0.24, cz);
      teahouse.add(stoneBase);
    }
  }

  // 一层前廊额枋与雕花雀替
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, thD), materials.darkWalnutTimber);
  frontBeam.position.set(thW * 0.5 - 0.12, 0.21 + gfH - 0.09, 0);
  frontBeam.castShadow = true;
  teahouse.add(frontBeam);

  // 一层敞廊内 L 形木酒柜台与成排酒坛
  const counterFront = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.82, 2.35), materials.darkWalnutTimber);
  counterFront.position.set(1.38, 0.62, -0.65);
  counterFront.castShadow = true;
  counterFront.receiveShadow = true;
  teahouse.add(counterFront);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 2.45), materials.weatheredTimberLight);
  counterTop.position.set(1.38, 1.05, -0.65);
  counterTop.castShadow = true;
  teahouse.add(counterTop);

  for (let j = 0; j < 4; j++) {
    const cJar = new THREE.Mesh(j % 2 === 0 ? wineJarGeo : smallPotGeo, materials.glazedTerracotta);
    cJar.position.set(1.38, 1.08, -1.45 + j * 0.52);
    cJar.scale.setScalar(0.76);
    cJar.castShadow = true;
    teahouse.add(cJar);
  }

  // 二层挑出木梁（朝 +X 大街与 +Z 侧挑出）
  const sfBaseY = 2.13;
  const sfH = 1.76;
  const cantProj = 0.26;

  for (let iz = 0; iz < 10; iz++) {
    const jz = -thD * 0.46 + (iz / 9) * (thD * 0.92);
    const joist = new THREE.Mesh(new THREE.BoxGeometry(thW + cantProj * 1.4, 0.11, 0.1), materials.darkWalnutTimber);
    joist.position.set(cantProj * 0.4, sfBaseY, jz);
    joist.castShadow = true;
    teahouse.add(joist);
  }

  const sfFloorSlab = new THREE.Mesh(
    new THREE.BoxGeometry(thW + cantProj, 0.1, thD + cantProj),
    materials.weatheredTimberLight
  );
  sfFloorSlab.position.set(cantProj * 0.35, sfBaseY + 0.09, cantProj * 0.25);
  sfFloorSlab.castShadow = true;
  sfFloorSlab.receiveShadow = true;
  teahouse.add(sfFloorSlab);

  // 二层内室背墙与四角立柱
  const sfCoreW = thW - 0.34;
  const sfCoreD = thD - 0.28;
  const sfRoomBox = new THREE.Mesh(
    new THREE.BoxGeometry(sfCoreW - 0.12, sfH - 0.08, sfCoreD - 0.12),
    materials.limePlasterWall
  );
  sfRoomBox.position.set(-0.08, sfBaseY + 0.14 + (sfH - 0.08) * 0.5, 0);
  sfRoomBox.castShadow = true;
  sfRoomBox.receiveShadow = true;
  teahouse.add(sfRoomBox);

  // 二层朝街 (+X) 4 扇全 3D 镂空木格栅花窗 + 南山墙 (+Z) 3 扇花窗
  const frontFaceX = sfCoreW * 0.5 - 0.05;
  for (let b = 0; b < 4; b++) {
    const bz = -1.56 + b * 1.04;
    const lattice = build3DLatticeWindow({
      width: 0.96,
      height: 1.46,
      cols: 5,
      rows: 4,
      materials,
      withCrossApron: true
    });
    lattice.rotation.y = Math.PI / 2;
    lattice.position.set(frontFaceX, sfBaseY + 0.92, bz);
    teahouse.add(lattice);

    const mullionPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, sfH, 0.12), materials.darkWalnutTimber);
    mullionPost.position.set(frontFaceX + 0.02, sfBaseY + 0.12 + sfH * 0.5, bz - 0.52);
    mullionPost.castShadow = true;
    teahouse.add(mullionPost);
  }

  const southFaceZ = sfCoreD * 0.5 - 0.04;
  for (let b = 0; b < 3; b++) {
    const bx = -1.25 + b * 1.18;
    const latticeS = build3DLatticeWindow({
      width: 1.06,
      height: 1.42,
      cols: 5,
      rows: 4,
      materials,
      withCrossApron: true
    });
    latticeS.position.set(bx, sfBaseY + 0.92, southFaceZ);
    teahouse.add(latticeS);
  }

  // 二层外挑木护栏（朝 +X 主街与 +Z 侧面）
  const railX = thW * 0.5 + cantProj * 0.72;
  const railH = 0.64;
  const topHandrail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, thD + cantProj), materials.darkWalnutTimber);
  topHandrail.position.set(railX, sfBaseY + 0.14 + railH, cantProj * 0.25);
  topHandrail.castShadow = true;
  teahouse.add(topHandrail);

  const botSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, thD + cantProj), materials.weatheredTimberLight);
  botSkirt.position.set(railX, sfBaseY + 0.23, cantProj * 0.25);
  botSkirt.castShadow = true;
  teahouse.add(botSkirt);

  const balusterParts = [];
  for (let k = 0; k <= 18; k++) {
    const kz = -thD * 0.5 + (k / 18) * (thD + cantProj * 0.5);
    const g = new THREE.BoxGeometry(0.036, railH - 0.18, 0.036);
    g.translate(railX, sfBaseY + 0.22 + (railH - 0.18) * 0.5, kz);
    balusterParts.push(g);
  }
  const balusterMesh = new THREE.Mesh(mergeBufferGeometries(balusterParts), materials.darkWalnutTimber);
  balusterMesh.castShadow = true;
  teahouse.add(balusterMesh);

  // 檐下额枋与成排飞椽头
  const eaveY = sfBaseY + sfH;
  const eavePlate = new THREE.Mesh(new THREE.BoxGeometry(thW + 0.36, 0.16, thD + 0.36), materials.darkWalnutTimber);
  eavePlate.position.set(0.06, eaveY - 0.04, 0);
  eavePlate.castShadow = true;
  teahouse.add(eavePlate);

  // 檐下垂挂两盏暖橘小灯笼（对标原图茶肆二层檐角暖光点）
  for (const [lx, lz, lPhase, hasLight] of [
    [2.42, -2.02, 0.3, true],
    [2.42, 2.08, 1.9, false]
  ]) {
    const lan = createHangingLantern({
      materials,
      lanterns,
      swayList: animatedState.lanternSways,
      scale: 0.95,
      cordLength: 0.16,
      withPointLight: hasLight,
      phase: lPhase
    });
    lan.position.set(lx, eaveY + 0.05, lz);
    teahouse.add(lan);
  }

  // 主屋顶：严格调用契约参数，并旋转 Math.PI / 2 使立体筒瓦垄顺着朝主街 (+X) 倾泻而下！
  const mainRoof = build3DTiledRoof({
    style: 'gable',
    width: 5.0,
    depth: 5.6,
    height: 1.48,
    curve: 0.17,
    materials,
    seed: 31
  });
  mainRoof.rotation.y = Math.PI / 2;
  mainRoof.position.set(0.06, eaveY, 0);
  teahouse.add(mainRoof);

  // 严丝合缝的山墙泥灰木骨填充（旋转 Math.PI / 2 对齐南北山墙 z = ±2.2）
  const thGableGeo = createFittedGableWallGeometry(5.6, 1.48, 0.17, 0.18);
  thGableGeo.rotateY(Math.PI / 2);
  for (const sZ of [-1, 1]) {
    const gableInfill = new THREE.Mesh(thGableGeo, materials.limePlasterWall);
    gableInfill.position.set(0.06, eaveY, sZ * (thD * 0.5 - 0.05));
    gableInfill.castShadow = true;
    gableInfill.receiveShadow = true;
    teahouse.add(gableInfill);

    const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.42, 0.22), materials.darkWalnutTimber);
    kingPost.position.set(0.06, eaveY + 0.71, sZ * (thD * 0.5 - 0.04));
    kingPost.castShadow = true;
    teahouse.add(kingPost);
  }

  cluster.add(teahouse);

  // --------------------------------------------------------------------------
  // 3C. 紧邻主楼右侧的阶梯平顶土坯耳房 (x = -4.2, z = +2.4) + 方形木窖口 + 3 只陶罐 + 灰靛粗麻布棚
  // --------------------------------------------------------------------------
  const annex = new THREE.Group();
  annex.position.set(-4.2, -0.04, 2.15);

  const axW = 2.85; // x ∈ [-5.62, -2.78]
  const axD = 2.48; // z ∈ [+0.91, +3.39]，与茶肆主楼北墙紧凑咬合
  const axH = 3.24;

  const annexBody = new THREE.Mesh(
    createBatteredAdobeBodyGeometry(axW, axD, axH, 0.11),
    materials.adobeHouse
  );
  annexBody.castShadow = true;
  annexBody.receiveShadow = true;
  annex.add(annexBody);

  const annexShadow = new THREE.Mesh(new THREE.PlaneGeometry(axW + 1.9, axD + 0.8), materials.contactShadow);
  annexShadow.rotation.x = -Math.PI / 2;
  annexShadow.position.set(0.75, 0.07, 0.1);
  annex.add(annexShadow);

  // 耳房平顶四周矮泥埂女儿墙
  const axTopW = axW - 0.2;
  const axTopD = axD - 0.2;
  for (const [pw, ph, pd, px, py, pz] of [
    [axTopW, 0.21, 0.18, 0, axH + 0.1, axTopD * 0.5 - 0.09],
    [axTopW, 0.21, 0.18, 0, axH + 0.1, -axTopD * 0.5 + 0.09],
    [0.18, 0.21, axTopD - 0.36, axTopW * 0.5 - 0.09, axH + 0.1, 0],
    [0.18, 0.21, axTopD - 0.36, -axTopW * 0.5 + 0.09, axH + 0.1, 0]
  ]) {
    const p = new THREE.Mesh(createBeveledStoneBoxGeometry(0.06, 0.15, 0.06), materials.adobeHouse);
    p.position.set(px, py, pz);
    p.scale.set(pw, ph, pd);
    p.castShadow = true;
    p.receiveShadow = true;
    annex.add(p);
  }

  // 原图灵魂细节：耳房平顶方形木窖口 (天窗木框) + 3 只成排深褐小陶罐
  const hatchCurb = new THREE.Group();
  hatchCurb.position.set(0.32, axH + 0.01, -0.34);
  for (const [hw, hh, hd, hx, hz] of [
    [0.86, 0.22, 0.09, 0, 0.33],
    [0.86, 0.22, 0.09, 0, -0.33],
    [0.09, 0.22, 0.57, 0.385, 0],
    [0.09, 0.22, 0.57, -0.385, 0]
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), materials.weatheredTimberLight);
    wall.position.set(hx, hh * 0.5, hz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    hatchCurb.add(wall);
  }
  const hatchRecess = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.56), materials.darkWalnutTimber);
  hatchRecess.position.y = 0.07;
  hatchRecess.receiveShadow = true;
  hatchCurb.add(hatchRecess);
  annex.add(hatchCurb);

  for (let k = 0; k < 3; k++) {
    const pot = new THREE.Mesh(k === 1 ? wineJarGeo : smallPotGeo, k === 2 ? materials.matteClayJar : materials.glazedTerracotta);
    pot.position.set(-0.56 + k * 0.31, axH + 0.01, 0.44 - k * 0.08);
    pot.scale.setScalar(k === 1 ? 0.72 : 0.96);
    pot.castShadow = true;
    pot.receiveShadow = true;
    annex.add(pot);
  }

  // 面向主街 (+X 侧，世界坐标 x ≈ -2.6 .. -1.2, z ≈ +2.4) 挑出带微垂弧度与褶皱的灰靛粗麻布棚
  const awningAnchorX = axW * 0.5 - 0.07;
  const awningAnchorY = 2.48;
  const awningProj = 1.56;
  const awningSpanZ = 2.86;
  const awningDrop = 0.74;

  const awningGeo = createDrapedAwningGeometry(awningProj, awningSpanZ, awningDrop, 5);
  const indigoAwning = new THREE.Mesh(awningGeo, materials.indigoAwningCloth);
  indigoAwning.position.set(awningAnchorX, awningAnchorY, 0.24);
  indigoAwning.castShadow = true;
  indigoAwning.receiveShadow = true;
  annex.add(indigoAwning);

  // 记录布棚基础顶点供微风拂动动画
  animatedState.awningMesh = indigoAwning;
  animatedState.awningBasePos = Float32Array.from(awningGeo.attributes.position.array);

  // 布棚下细木挑椽、前横杆与三根细木斜撑杆
  for (let r = 0; r <= 5; r++) {
    const rz = 0.24 - awningSpanZ * 0.48 + (r / 5) * (awningSpanZ * 0.96);
    const rafterPts = [
      new THREE.Vector3(awningAnchorX - 0.05, awningAnchorY - 0.03, rz),
      new THREE.Vector3(awningAnchorX + awningProj * 0.5, awningAnchorY - awningDrop * 0.5 - 0.07, rz),
      new THREE.Vector3(awningAnchorX + awningProj, awningAnchorY - awningDrop - 0.03, rz)
    ];
    const rafterPole = new THREE.Mesh(
      createTaperedBranchGeometry(rafterPts, 6, 0.025, 0.02, 6),
      materials.weatheredTimberLight
    );
    rafterPole.castShadow = true;
    annex.add(rafterPole);
  }

  const frontPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, awningSpanZ + 0.14, 7),
    materials.darkWalnutTimber
  );
  frontPole.rotation.x = Math.PI / 2;
  frontPole.position.set(awningAnchorX + awningProj - 0.02, awningAnchorY - awningDrop - 0.03, 0.24);
  frontPole.castShadow = true;
  annex.add(frontPole);

  for (const pz of [-1.06, 0.24, 1.52]) {
    const propPts = [
      new THREE.Vector3(awningAnchorX + awningProj - 0.06, 0.04, pz + 0.05),
      new THREE.Vector3(awningAnchorX + awningProj - 0.03, (awningAnchorY - awningDrop) * 0.5, pz),
      new THREE.Vector3(awningAnchorX + awningProj - 0.02, awningAnchorY - awningDrop - 0.03, pz)
    ];
    const propPole = new THREE.Mesh(
      createTaperedBranchGeometry(propPts, 5, 0.036, 0.028, 7),
      materials.darkWalnutTimber
    );
    propPole.castShadow = true;
    propPole.receiveShadow = true;
    annex.add(propPole);
  }

  // 蓝布棚下木货案、竹篓与布袋
  const stallTable = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 1.85), materials.weatheredTimberLight);
  stallTable.position.set(awningAnchorX + 0.62, 0.76, 0.18);
  stallTable.castShadow = true;
  stallTable.receiveShadow = true;
  annex.add(stallTable);

  for (const [lx, lz] of [[0.34, -0.62], [0.88, -0.62], [0.34, 0.98], [0.88, 0.98]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.06), materials.darkWalnutTimber);
    leg.position.set(awningAnchorX + lx, 0.38, lz);
    leg.castShadow = true;
    annex.add(leg);
  }

  for (let b = 0; b < 3; b++) {
    const bsk = new THREE.Mesh(basketGeo, bambooMat);
    bsk.position.set(awningAnchorX + 1.05 - (b % 2) * 0.28, 0.04, -0.65 + b * 0.58);
    bsk.scale.set(0.95, 0.85 + b * 0.1, 0.95);
    bsk.castShadow = true;
    bsk.receiveShadow = true;
    annex.add(bsk);

    const grain = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), grainHeapMat);
    grain.scale.set(1, 0.42, 1);
    grain.position.set(bsk.position.x, 0.25, bsk.position.z);
    annex.add(grain);
  }

  for (let s = 0; s < 3; s++) {
    const sack = new THREE.Mesh(createBurlapSackGeometry(30 + s), burlapMat);
    sack.position.set(awningAnchorX + 0.55 + (s % 2) * 0.32, 0.04, 0.95 + s * 0.24);
    sack.rotation.y = s * 0.9;
    sack.castShadow = true;
    sack.receiveShadow = true;
    annex.add(sack);
  }

  cluster.add(annex);

  // --------------------------------------------------------------------------
  // 3D. 紧邻主楼前侧（左下街边）的青瓦低矮抱厦前廊 (x = -4.1, z = +8.1) 与满地杂货板车
  // --------------------------------------------------------------------------
  const baoXia = new THREE.Group();
  baoXia.position.set(-4.1, 0, 8.1);

  const bxShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.6), materials.contactShadow);
  bxShadow.rotation.x = -Math.PI / 2;
  bxShadow.position.set(0.25, 0.025, 0.2);
  baoXia.add(bxShadow);

  const bxH = 2.12;
  const bxPostCoords = [
    [-0.95, -1.25], [1.05, -1.25],
    [-0.95, 0.0], [1.05, 0.0],
    [-0.95, 1.25], [1.05, 1.25]
  ];
  for (const [px, pz] of bxPostCoords) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, bxH, 0.13), materials.darkWalnutTimber);
    post.position.set(px, bxH * 0.5, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    baoXia.add(post);
  }

  // 横纵梁架与半高背板
  const bxFrontBeam = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 2.74), materials.darkWalnutTimber);
  bxFrontBeam.position.set(1.05, bxH - 0.06, 0);
  bxFrontBeam.castShadow = true;
  baoXia.add(bxFrontBeam);

  const bxBackWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, bxH, 2.55), materials.adobeHouse);
  bxBackWall.position.set(-0.98, bxH * 0.5, 0);
  bxBackWall.castShadow = true;
  bxBackWall.receiveShadow = true;
  baoXia.add(bxBackWall);

  // 青瓦小坡顶（旋转 Math.PI / 2，瓦垄同样朝主街 +X 倾斜，完全对齐原图！）
  const bxRoof = build3DTiledRoof({
    style: 'gable',
    width: 3.12,
    depth: 2.62,
    height: 0.74,
    curve: 0.16,
    materials,
    seed: 53
  });
  bxRoof.rotation.y = Math.PI / 2;
  bxRoof.position.set(0.08, bxH, 0);
  baoXia.add(bxRoof);

  const bxGableGeo = createFittedGableWallGeometry(2.62, 0.74, 0.16, 0.12);
  bxGableGeo.rotateY(Math.PI / 2);
  for (const sZ of [-1, 1]) {
    const gWall = new THREE.Mesh(bxGableGeo, materials.darkWalnutTimber);
    gWall.position.set(0.08, bxH, sZ * 1.28);
    gWall.castShadow = true;
    baoXia.add(gWall);
  }

  // 抱厦檐下两盏暖橘小灯笼（含一盏柔和近景暖光源照亮檐下陶瓮竹筐）
  for (const [lx, ly, lz, ph, hasL] of [
    [1.18, bxH - 0.02, -1.22, 0.8, true],
    [1.18, bxH - 0.34, -1.22, 2.1, false]
  ]) {
    const lan = createHangingLantern({
      materials,
      lanterns,
      swayList: animatedState.lanternSways,
      scale: 0.86,
      cordLength: 0.12,
      withPointLight: hasL,
      phase: ph
    });
    lan.position.set(lx, ly, lz);
    baoXia.add(lan);
  }

  // 抱厦檐下与前坪阳光斑驳处密集陈列：大陶缸、竹编箩筐、双层木货架、麻袋、独轮木板车
  // 双层木货架
  const rack = new THREE.Group();
  rack.position.set(-0.22, 0, -0.35);
  for (const [rx, rz] of [[-0.24, -0.68], [0.24, -0.68], [-0.24, 0.68], [0.24, 0.68]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.32, 0.055), materials.darkWalnutTimber);
    leg.position.set(rx, 0.66, rz);
    leg.castShadow = true;
    rack.add(leg);
  }
  for (const sy of [0.46, 0.96]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 1.48), materials.weatheredTimberLight);
    shelf.position.y = sy;
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    rack.add(shelf);

    for (let p = 0; p < 3; p++) {
      const jar = new THREE.Mesh(smallPotGeo, p % 2 === 0 ? materials.glazedTerracotta : materials.matteClayJar);
      jar.position.set(0, sy + 0.02, -0.45 + p * 0.45);
      jar.scale.setScalar(0.85);
      jar.castShadow = true;
      rack.add(jar);
    }
  }
  baoXia.add(rack);

  // 大陶缸群（檐前阳光处醒目的圆润陶瓮）
  const frontVats = [
    { x: 0.72, z: 1.05, geo: largeVatGeo, mat: materials.matteClayJar, s: 1.04 },
    { x: 0.25, z: 1.42, geo: largeVatGeo, mat: materials.glazedTerracotta, s: 0.92 },
    { x: 1.18, z: 0.65, geo: wineJarGeo, mat: materials.glazedTerracotta, s: 1.08 }
  ];
  for (const v of frontVats) {
    const m = new THREE.Mesh(v.geo, v.mat);
    m.position.set(v.x, 0.02, v.z);
    m.scale.setScalar(v.s);
    m.castShadow = true;
    m.receiveShadow = true;
    baoXia.add(m);
  }

  // 竹编箩筐群
  const frontBaskets = [
    { x: 0.98, z: 1.55, sx: 1.18, sy: 0.92 },
    { x: 0.62, z: 1.88, sx: 1.02, sy: 0.76 },
    { x: 1.32, z: 1.22, sx: 0.9, sy: 0.85 },
    { x: 0.35, z: 0.58, sx: 1.05, sy: 0.88 }
  ];
  for (const bk of frontBaskets) {
    const m = new THREE.Mesh(basketGeo, bambooMat);
    m.position.set(bk.x, 0.02, bk.z);
    m.scale.set(bk.sx, bk.sy, bk.sx);
    m.castShadow = true;
    m.receiveShadow = true;
    baoXia.add(m);

    const fill = new THREE.Mesh(new THREE.SphereGeometry(0.19 * bk.sx, 8, 6), grainHeapMat);
    fill.scale.set(1, 0.38, 1);
    fill.position.set(bk.x, 0.26 * bk.sy, bk.z);
    fill.receiveShadow = true;
    baoXia.add(fill);
  }

  // 成堆麻袋
  const sackCoords = [
    [0.52, -0.82, 0.1],
    [0.84, -0.72, -0.4],
    [0.68, -0.46, 0.7],
    [1.12, 0.05, 0.3]
  ];
  for (let i = 0; i < sackCoords.length; i++) {
    const [sx, sz, ry] = sackCoords[i];
    const sack = new THREE.Mesh(createBurlapSackGeometry(60 + i), burlapMat);
    sack.position.set(sx, 0.02, sz);
    sack.rotation.y = ry;
    sack.castShadow = true;
    sack.receiveShadow = true;
    baoXia.add(sack);
  }

  // 街边斜停手工木板车 (世界坐标约 x = -2.42, z = +9.35)
  const handcart = buildWoodenHandcart(materials, burlapMat);
  handcart.position.set(1.66, 0.02, 1.25);
  handcart.rotation.y = 0.48;
  baoXia.add(handcart);

  cluster.add(baoXia);

  // --------------------------------------------------------------------------
  // 3E. 左下角边缘露出一角的蓝布小摊与瓦檐 (x = -6.8, z = +12.5)
  // --------------------------------------------------------------------------
  const cornerStall = new THREE.Group();
  cornerStall.position.set(-6.8, 0, 12.5);
  cornerStall.rotation.y = 0.03;

  const csBody = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.25, 3.1), materials.adobeHouse);
  csBody.position.set(-0.4, 1.1, 0.1);
  csBody.castShadow = true;
  csBody.receiveShadow = true;
  cornerStall.add(csBody);

  const csRoof = build3DTiledRoof({
    style: 'gable',
    width: 3.4,
    depth: 3.0,
    height: 0.88,
    curve: 0.17,
    materials,
    seed: 71
  });
  csRoof.rotation.y = Math.PI / 2;
  csRoof.position.set(-0.2, 2.22, 0.1);
  cornerStall.add(csRoof);

  // 挑出灰靛布棚与旁边暖赭粗布遮阳棚一角（复刻原图左下角蓝棚 + 红褐布檐 + 暖灯）
  const csBlueCloth = new THREE.Mesh(
    createDrapedAwningGeometry(1.55, 2.4, 0.62, 4),
    materials.indigoAwningCloth
  );
  csBlueCloth.position.set(0.95, 2.02, 0.45);
  csBlueCloth.castShadow = true;
  csBlueCloth.receiveShadow = true;
  cornerStall.add(csBlueCloth);

  const csWarmCanopy = new THREE.Mesh(
    createDrapedAwningGeometry(1.25, 1.55, 0.42, 3),
    terracottaClothMat
  );
  csWarmCanopy.position.set(0.85, 2.16, -1.35);
  csWarmCanopy.castShadow = true;
  cornerStall.add(csWarmCanopy);

  for (const pz of [-0.65, 1.55]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.45, 7), materials.darkWalnutTimber);
    pole.position.set(2.42, 0.72, pz);
    pole.castShadow = true;
    cornerStall.add(pole);
  }

  const csLantern = createHangingLantern({
    materials,
    lanterns,
    swayList: animatedState.lanternSways,
    scale: 0.92,
    cordLength: 0.14,
    withPointLight: true,
    phase: 3.4
  });
  csLantern.position.set(2.25, 1.48, 0.55);
  cornerStall.add(csLantern);

  cluster.add(cornerStall);

  return cluster;
}

// ============================================================================
// 4. 右下白墙木骨青瓦民居 (x = +6.3, z = +6.9) 与底部前景虚化带两处青瓦屋顶
// ============================================================================

function buildRightHouseAndForegroundRoofs(materials, lanterns, animatedState) {
  const group = new THREE.Group();
  group.name = 'RightVernacularAndForegroundBokeh';

  // --------------------------------------------------------------------------
  // 4A. 右下白墙木骨青瓦民居 (x = +6.3, z = +6.9，微旋 -0.04 rad)
  // --------------------------------------------------------------------------
  const whiteHouse = new THREE.Group();
  whiteHouse.position.set(6.3, 0, 6.9);
  whiteHouse.rotation.y = -0.04;

  const whW = 4.25; // X 向面阔（屋脊沿 X 向，使 +Z 受光白墙带双木窗，+X 背光面呈现穿斗白灰山墙！）
  const whD = 3.42; // Z 向进深
  const plinthH = 0.28;
  const wallH = 2.26;

  // 接地阴影与青石勒脚台基
  const whShadow = new THREE.Mesh(new THREE.PlaneGeometry(whW + 1.0, whD + 1.0), materials.contactShadow);
  whShadow.rotation.x = -Math.PI / 2;
  whShadow.position.y = 0.03;
  whiteHouse.add(whShadow);

  const whPlinth = new THREE.Mesh(createBeveledStoneBoxGeometry(0.03, 0.12, 0.03), materials.cutMasonryStone);
  whPlinth.position.set(0, plinthH * 0.5 - 0.06, 0);
  whPlinth.scale.set(whW + 0.26, plinthH + 0.12, whD + 0.26);
  whPlinth.castShadow = true;
  whPlinth.receiveShadow = true;
  whiteHouse.add(whPlinth);

  // 温润斑驳白灰抹面主墙体 (limePlasterWall)
  const whWalls = new THREE.Mesh(
    new THREE.BoxGeometry(whW, wallH, whD),
    materials.limePlasterWall
  );
  whWalls.position.set(0, plinthH - 0.04 + wallH * 0.5, 0);
  whWalls.castShadow = true;
  whWalls.receiveShadow = true;
  whiteHouse.add(whWalls);

  // 外露深胡桃木梁柱框架 (darkWalnutTimber)：四角立柱、正面与山墙中柱、下槛、腰枋、檐檩
  const frameParts = [];
  const addFrameBox = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    frameParts.push(g);
  };

  const baseY = plinthH - 0.04;
  const topY = baseY + wallH;
  const postXs = [-whW * 0.5 + 0.06, 0, whW * 0.5 - 0.06];
  const postZs = [-whD * 0.5 + 0.06, 0, whD * 0.5 - 0.06];

  for (const px of postXs) {
    for (const pz of postZs) {
      if (px === 0 && pz === 0) continue;
      addFrameBox(0.15, wallH + 0.04, 0.15, px, baseY + wallH * 0.5, pz);
    }
  }

  // 上下横梁穿枋与窗台腰枋
  for (const sz of [-1, 1]) {
    const fz = sz * (whD * 0.5 + 0.01);
    addFrameBox(whW + 0.08, 0.14, 0.07, 0, topY - 0.07, fz);
    addFrameBox(whW + 0.06, 0.1, 0.05, 0, baseY + 0.06, fz);
    addFrameBox(whW + 0.06, 0.085, 0.055, 0, baseY + 0.78, fz);
  }
  for (const sx of [-1, 1]) {
    const fx = sx * (whW * 0.5 + 0.01);
    addFrameBox(0.07, 0.14, whD + 0.08, fx, topY - 0.07, 0);
    addFrameBox(0.05, 0.1, whD + 0.06, fx, baseY + 0.06, 0);
    addFrameBox(0.055, 0.085, whD + 0.06, fx, baseY + 1.05, 0);
  }

  // 檐口挑椽头
  for (let rx = -whW * 0.52; rx <= whW * 0.52; rx += 0.36) {
    for (const sz of [-1, 1]) {
      addFrameBox(0.065, 0.065, 0.36, rx, topY + 0.02, sz * (whD * 0.5 + 0.16));
    }
  }

  const whFrameMesh = new THREE.Mesh(mergeBufferGeometries(frameParts), materials.darkWalnutTimber);
  whFrameMesh.castShadow = true;
  whFrameMesh.receiveShadow = true;
  whiteHouse.add(whFrameMesh);

  // 受光正墙 (+Z 面) 两扇带立体木棂、横档与木百叶裙板的旧木窗（1:1 复刻原图右下亮部双木窗！）
  for (const wx of [-whW * 0.25, whW * 0.25]) {
    const win = build3DLatticeWindow({
      width: 1.18,
      height: 1.06,
      cols: 6,
      rows: 4,
      materials,
      withCrossApron: true,
      backingMaterial: materials.weatheredTimberLight
    });
    win.position.set(wx, baseY + 1.34, whD * 0.5 + 0.028);
    whiteHouse.add(win);

    // 凸出厚木窗台板（在白灰墙上投下清晰水平细阴影）
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.065, 0.12), materials.darkWalnutTimber);
    sill.position.set(wx, baseY + 0.79, whD * 0.5 + 0.045);
    sill.castShadow = true;
    whiteHouse.add(sill);
  }

  // 面向小木桥 (-X 山墙侧) 的质朴双扇老榆木门、门檐小灯笼与门前水瓮
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.72, 1.04), materials.darkWalnutTimber);
  doorFrame.position.set(-whW * 0.5 - 0.02, baseY + 0.86, 0.52);
  doorFrame.castShadow = true;
  whiteHouse.add(doorFrame);

  const doorPlanks = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.6, 0.9), materials.weatheredTimberLight);
  doorPlanks.position.set(-whW * 0.5 - 0.045, baseY + 0.84, 0.52);
  doorPlanks.castShadow = true;
  doorPlanks.receiveShadow = true;
  whiteHouse.add(doorPlanks);

  if (lanterns) {
    const doorLantern = createHangingLantern({
      materials,
      lanterns,
      swayList: animatedState?.lanternSways,
      scale: 0.82,
      cordLength: 0.14,
      withPointLight: false,
      phase: 2.6
    });
    doorLantern.position.set(-whW * 0.5 - 0.22, topY - 0.05, 0.02);
    whiteHouse.add(doorLantern);
  }

  const doorstepJar = new THREE.Mesh(createPotteryGeometry('large_vat'), materials.glazedTerracotta);
  doorstepJar.position.set(-whW * 0.5 - 0.36, 0.02, -0.78);
  doorstepJar.scale.setScalar(0.84);
  doorstepJar.castShadow = true;
  doorstepJar.receiveShadow = true;
  whiteHouse.add(doorstepJar);

  // 东西两侧 (±X) 穿斗木骨白灰三角山墙（与悬山屋顶反宇弧线精密咬合！）
  const roofWidth = 4.92;
  const roofDepth = 4.18;
  const roofHeight = 1.32;
  const roofCurve = 0.17;
  const whGableGeo = createFittedGableWallGeometry(roofDepth, roofHeight, roofCurve, 0.18);

  for (const sx of [-1, 1]) {
    const gx = sx * (whW * 0.5 - 0.06);
    const plasterGable = new THREE.Mesh(whGableGeo, materials.limePlasterWall);
    plasterGable.position.set(gx, topY - 0.03, 0);
    plasterGable.castShadow = true;
    plasterGable.receiveShadow = true;
    whiteHouse.add(plasterGable);

    // 山墙外露深胡桃木蜀柱（瓜柱）与穿枋横梁（复刻原图右下阴影面标志性二分白山墙！）
    const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, roofHeight - 0.05, 0.14), materials.darkWalnutTimber);
    kingPost.position.set(gx + sx * 0.07, topY + roofHeight * 0.46, 0);
    kingPost.castShadow = true;
    whiteHouse.add(kingPost);

    const collarBeam = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, whD * 0.56), materials.darkWalnutTimber);
    collarBeam.position.set(gx + sx * 0.07, topY + roofHeight * 0.42, 0);
    collarBeam.castShadow = true;
    whiteHouse.add(collarBeam);
  }

  // 顶部立体筒瓦双坡悬山屋顶
  const whRoof = build3DTiledRoof({
    style: 'gable',
    width: roofWidth,
    depth: roofDepth,
    height: roofHeight,
    curve: roofCurve,
    materials,
    seed: 89
  });
  whRoof.position.set(0, topY - 0.03, 0);
  whiteHouse.add(whRoof);

  group.add(whiteHouse);

  // 民居后院半矮夯土围墙与柴垛（充实民居与城墙之间的侧院纵深）
  const yardWall = new THREE.Mesh(
    createBatteredAdobeBodyGeometry(3.2, 0.34, 1.42, 0.06),
    materials.adobeHouse
  );
  yardWall.position.set(7.9, -0.04, 3.2);
  yardWall.rotation.y = -0.04;
  yardWall.castShadow = true;
  yardWall.receiveShadow = true;
  group.add(yardWall);

  // --------------------------------------------------------------------------
  // 4B. 底部前景虚化带两处邻居青瓦屋顶 (x = -0.5, z = +13.8 与 x = +4.6, z = +13.2)
  //     精确匹配 19° 长焦微距相机底缘焦外散景高度，且底层柱廊完全避让主街与青石窄渠！
  // --------------------------------------------------------------------------

  // 前景左中邻舍飞檐屋顶（退至底缘 z = +16.6，仅露屋脊入底边移轴散景，完整让出小木桥与青石窄渠视野！）
  const fgLeft = new THREE.Group();
  fgLeft.position.set(-1.6, -0.58, 16.6);
  fgLeft.rotation.y = 0.025;

  const fgLeftRoom = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.38, 2.6), materials.adobeHouse);
  fgLeftRoom.position.set(-1.55, 1.18, 0.1);
  fgLeftRoom.castShadow = true;
  fgLeftRoom.receiveShadow = true;
  fgLeft.add(fgLeftRoom);

  for (const pz of [-1.15, 0.05, 1.25]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.42, 0.14), materials.darkWalnutTimber);
    post.position.set(-0.52, 1.21, pz);
    post.castShadow = true;
    fgLeft.add(post);
  }
  const fgLeftBeam = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 2.7), materials.darkWalnutTimber);
  fgLeftBeam.position.set(-1.1, 2.36, 0.05);
  fgLeftBeam.castShadow = true;
  fgLeft.add(fgLeftBeam);

  const fgLeftRoof = build3DTiledRoof({
    style: 'gable',
    width: 3.6,
    depth: 3.3,
    height: 1.18,
    curve: 0.18,
    materials,
    seed: 103
  });
  fgLeftRoof.rotation.y = Math.PI / 2;
  fgLeftRoof.position.set(-0.35, 2.38, 0);
  fgLeft.add(fgLeftRoof);
  group.add(fgLeft);

  // 前景右中邻院青瓦屋顶（退至底缘 z = +16.1，绝不遮挡白墙木骨民居与小木桥）
  const fgRight = new THREE.Group();
  fgRight.position.set(4.9, -0.55, 16.1);
  fgRight.rotation.y = -0.03;

  // 墙身退在渠东岸 (局部 x = +0.55，宽度 2.1 -> 世界 x ∈ [4.1, 6.2]，窄渠 100% 畅通无阻)
  const fgRightBody = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.72, 3.05), materials.limePlasterWall);
  fgRightBody.position.set(0.55, 1.34, 0);
  fgRightBody.castShadow = true;
  fgRightBody.receiveShadow = true;
  fgRight.add(fgRightBody);

  for (const pz of [-1.42, 0, 1.42]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.76, 0.15), materials.darkWalnutTimber);
    post.position.set(-0.48, 1.36, pz);
    post.castShadow = true;
    fgRight.add(post);
  }
  const fgRightBeam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 3.15), materials.darkWalnutTimber);
  fgRightBeam.position.set(0.42, 2.7, 0);
  fgRightBeam.castShadow = true;
  fgRight.add(fgRightBeam);

  // 高度精准落入 19° 英雄镜头底边移轴奶油虚化带！
  const fgRightRoof = build3DTiledRoof({
    style: 'gable',
    width: 3.9,
    depth: 3.45,
    height: 1.28,
    curve: 0.18,
    materials,
    seed: 119
  });
  fgRightRoof.rotation.y = Math.PI / 2;
  fgRightRoof.position.set(0.12, 2.72, 0);
  fgRight.add(fgRightRoof);

  const fgRightGableGeo = createFittedGableWallGeometry(3.45, 1.28, 0.18, 0.16);
  fgRightGableGeo.rotateY(Math.PI / 2);
  for (const sZ of [-1, 1]) {
    const gw = new THREE.Mesh(fgRightGableGeo, materials.limePlasterWall);
    gw.position.set(0.12, 2.72, sZ * 1.62);
    gw.castShadow = true;
    fgRight.add(gw);
  }

  group.add(fgRight);

  return group;
}

// ============================================================================
// 5. 分形多级细枝碎叶写实秋树（每棵 540~620 片微曲细叶）与城门大顽石烟火细节
// ============================================================================

/**
 * 微曲折叠菱形秋叶单片几何体（单位长度 1.0，实际缩放至 0.07~0.13m）
 */
function createMicroCurvedLeafGeometry() {
  const geo = new THREE.BufferGeometry();
  // 6 顶点构成带叶脉微折角与纵向自然微弧的精致小叶片（仅 4 个三角形）
  const positions = new Float32Array([
    0.0, 0.0, -0.5,      // 0 叶柄根
    -0.27, 0.045, -0.1,  // 1 左下缘
    0.0, 0.015, -0.08,   // 2 中脉前点
    0.27, 0.045, -0.1,   // 3 右下缘
    0.0, 0.022, 0.22,    // 4 中脉后点
    0.0, -0.035, 0.5     // 5 叶尖微垂
  ]);
  const uvs = new Float32Array([
    0.5, 0.0,
    0.0, 0.35,
    0.5, 0.38,
    1.0, 0.35,
    0.5, 0.72,
    0.5, 1.0
  ]);
  const indices = [
    0, 2, 1,
    0, 3, 2,
    1, 2, 5,
    2, 3, 5
  ];
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 分形多级细枝古树生成器（苍劲弯曲树干 -> 4~5 根主枝 -> 16+ 二级侧枝 -> 55+ 纤细末梢枝 + 560+ 通透碎叶）
 */
function buildFractalAutumnTree({
  seed = 1,
  trunkHeight = 1.45,
  crownSpread = 1.35,
  leanX = 0.12,
  leanZ = 0.06,
  leafCount = 580,
  materials,
  leafGeo,
  leafMat
}) {
  const rng = createRng(seed);
  const treeGroup = new THREE.Group();
  const branchGeos = [];
  const twigAnchors = [];

  // 0) 苍劲扭曲主树干
  const p0 = new THREE.Vector3(0, -0.06, 0);
  const p1 = new THREE.Vector3(leanX * 0.28 + (rng() - 0.5) * 0.08, trunkHeight * 0.34, leanZ * 0.28 + (rng() - 0.5) * 0.08);
  const p2 = new THREE.Vector3(leanX * 0.68 + (rng() - 0.5) * 0.11, trunkHeight * 0.7, leanZ * 0.68 + (rng() - 0.5) * 0.11);
  const trunkTop = new THREE.Vector3(leanX, trunkHeight, leanZ);

  const rBase = 0.125 + rng() * 0.025;
  const rTop = 0.068 + rng() * 0.012;
  branchGeos.push(createTaperedBranchGeometry([p0, p1, p2, trunkTop], 11, rBase, rTop, 8, 0.055));

  // 裸露苍劲盘根
  for (let r = 0; r < 3; r++) {
    const rAng = (r / 3) * Math.PI * 2 + rng() * 0.8;
    const rootEnd = new THREE.Vector3(Math.cos(rAng) * 0.32, -0.05, Math.sin(rAng) * 0.32);
    const rootMid = new THREE.Vector3(Math.cos(rAng) * 0.16, 0.06, Math.sin(rAng) * 0.16);
    branchGeos.push(createTaperedBranchGeometry([new THREE.Vector3(0, 0.15, 0), rootMid, rootEnd], 5, 0.055, 0.018, 5));
  }

  // 1) 4 ~ 5 根一级主枝（向四周高低错落舒展，留出层间通透呼吸空间！）
  const primaryCount = 4 + (rng() > 0.35 ? 1 : 0);
  for (let i = 0; i < primaryCount; i++) {
    const azim = (i / primaryCount) * Math.PI * 2 + (rng() - 0.5) * 0.42;
    const elev = 0.46 + rng() * 0.42; // 仰角错落，形成自然分层枝冠
    const len1 = (0.78 + rng() * 0.38) * crownSpread;

    const start1 = trunkTop.clone().lerp(p2, i === 0 ? 0.28 : rng() * 0.18);
    const dir1 = new THREE.Vector3(
      Math.cos(azim) * Math.cos(elev),
      Math.sin(elev),
      Math.sin(azim) * Math.cos(elev)
    ).normalize();

    const mid1 = start1.clone().addScaledVector(dir1, len1 * 0.52);
    mid1.y += 0.08 + (rng() - 0.5) * 0.1;
    mid1.x += (rng() - 0.5) * 0.14;
    mid1.z += (rng() - 0.5) * 0.14;

    const end1 = start1.clone().addScaledVector(dir1, len1);
    end1.y += (rng() - 0.42) * 0.16;

    const r1Start = rTop * (0.76 - i * 0.04);
    const r1End = 0.029 + rng() * 0.007;
    branchGeos.push(createTaperedBranchGeometry([start1, mid1, end1], 8, r1Start, r1End, 6));

    // 2) 每根主枝分出 3 ~ 4 根二级侧枝（共 ~16-18 根二级枝）
    const secCount = 3 + Math.floor(rng() * 2);
    for (let j = 0; j < secCount; j++) {
      const branchT = 0.42 + (j / (secCount - 0.4)) * 0.58;
      const start2 = new THREE.Vector3().lerpVectors(mid1, end1, Math.min(1, branchT));
      const azim2 = azim + (j % 2 === 0 ? 1 : -1) * (0.38 + rng() * 0.48) + (rng() - 0.5) * 0.25;
      const elev2 = elev * 0.72 + (rng() - 0.32) * 0.45;
      const len2 = (0.45 + rng() * 0.28) * crownSpread;

      const dir2 = new THREE.Vector3(
        Math.cos(azim2) * Math.cos(elev2),
        Math.max(0.08, Math.sin(elev2)),
        Math.sin(azim2) * Math.cos(elev2)
      ).normalize();

      const mid2 = start2.clone().addScaledVector(dir2, len2 * 0.55);
      mid2.y += 0.04;
      const end2 = start2.clone().addScaledVector(dir2, len2);

      const r2Start = r1End * (0.85 - j * 0.08);
      const r2End = 0.012 + rng() * 0.004;
      branchGeos.push(createTaperedBranchGeometry([start2, mid2, end2], 6, r2Start, r2End, 5));

      // 3) 每根二级侧枝分出 3 ~ 4 根纤细末梢枝条（共 ~55-65 根三级细梢）
      const twigCount = 3 + (rng() > 0.45 ? 1 : 0);
      for (let k = 0; k < twigCount; k++) {
        const twigT = 0.38 + (k / twigCount) * 0.62;
        const start3 = new THREE.Vector3().lerpVectors(mid2, end2, Math.min(1, twigT));
        const azim3 = azim2 + (k - 1) * 0.52 + (rng() - 0.5) * 0.4;
        const elev3 = elev2 * 0.6 + (rng() - 0.35) * 0.55;
        const len3 = (0.22 + rng() * 0.2) * crownSpread;

        const dir3 = new THREE.Vector3(
          Math.cos(azim3) * Math.cos(elev3),
          Math.sin(elev3),
          Math.sin(azim3) * Math.cos(elev3)
        ).normalize();

        const mid3 = start3.clone().addScaledVector(dir3, len3 * 0.55);
        const end3 = start3.clone().addScaledVector(dir3, len3);
        end3.y -= 0.02; // 末梢细枝自然轻柔微垂

        branchGeos.push(createTaperedBranchGeometry([start3, mid3, end3], 4, 0.011, 0.0045, 4));

        // 记录细梢中段与梢头供叶片松散簇拥（保持各主枝叶团之间的呼吸感空隙！）
        twigAnchors.push({
          pos: end3,
          mid: mid3,
          branchGroup: i,
          sunExposure: THREE.MathUtils.clamp((end3.y - trunkHeight) / (crownSpread * 1.1) - end3.x * 0.15, 0, 1)
        });
      }
    }
  }

  const mergedWoodGeo = mergeBufferGeometries(branchGeos);
  const woodMesh = new THREE.Mesh(mergedWoodGeo, materials.darkWalnutTimber);
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;
  treeGroup.add(woodMesh);

  // 4) InstancedMesh 在细枝梢头松散通透排布 500+ 片细小微曲秋叶 (0.07 ~ 0.13m)
  const leavesInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leavesInst.castShadow = true;
  leavesInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const cOlive = new THREE.Color(0x6b6a3d);  // 灰橄榄绿
  const cOchre = new THREE.Color(0xb6883a);  // 秋赭黄
  const cGold = new THREE.Color(0xd8b05e);   // 暖金黄
  const cSunTip = new THREE.Color(0xe5c476); // 树梢透光亮金

  for (let i = 0; i < leafCount; i++) {
    const anchor = twigAnchors[i % twigAnchors.length];
    const alongTwig = rng();
    const basePt = alongTwig > 0.35 ? anchor.pos : anchor.mid;

    // 紧贴细枝末梢半径 0.08~0.24m 的扁平松散小叶簇，绝不填死枝间大空隙！
    const theta = rng() * Math.PI * 2;
    const rad = (0.04 + Math.pow(rng(), 0.85) * 0.21) * crownSpread;
    const lx = basePt.x + Math.cos(theta) * rad;
    const ly = basePt.y + (rng() - 0.45) * 0.16 * crownSpread;
    const lz = basePt.z + Math.sin(theta) * rad;

    const leafLen = 0.135 + rng() * 0.085;
    const leafWid = leafLen * (0.76 + rng() * 0.36);

    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(
      (rng() - 0.35) * 1.15,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 1.1
    );
    dummy.scale.set(leafWid, leafLen, leafLen);
    dummy.updateMatrix();
    leavesInst.setMatrixAt(i, dummy.matrix);

    // 灰绿 -> 秋赭 -> 暖金丰富过渡，受阳高枝偏暖金，内膛下枝偏灰绿苍赭
    const bias = THREE.MathUtils.clamp(anchor.sunExposure * 0.48 + rng() * 0.72, 0, 1);
    if (bias < 0.36) {
      col.copy(cOlive).lerp(cOchre, bias / 0.36);
    } else if (bias < 0.82) {
      col.copy(cOchre).lerp(cGold, (bias - 0.36) / 0.46);
    } else {
      col.copy(cGold).lerp(cSunTip, (bias - 0.82) / 0.18);
    }
    col.multiplyScalar(0.9 + rng() * 0.18);
    leavesInst.setColorAt(i, col);
  }

  leavesInst.instanceMatrix.needsUpdate = true;
  if (leavesInst.instanceColor) leavesInst.instanceColor.needsUpdate = true;
  leavesInst.computeBoundingSphere();
  treeGroup.add(leavesInst);

  return treeGroup;
}

/**
 * 雕刻层次分明的浅砂色风化大顽石几何体（沉积岩折面与风蚀棱角）
 */
function createWeatheredBoulderGeometry(radius = 0.52, seed = 17) {
  const rng = createRng(seed);
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;

  const planes = [];
  for (let p = 0; p < 7; p++) {
    const dir = new THREE.Vector3(rng() * 2 - 1, (rng() * 2 - 0.6) * 0.9, rng() * 2 - 1).normalize();
    planes.push({ dir, cut: radius * (0.68 + rng() * 0.24) });
  }

  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    for (const pl of planes) {
      const d = v.dot(pl.dir);
      if (d > pl.cut) {
        v.addScaledVector(pl.dir, (pl.cut - d) * 0.72);
      }
    }
    const strata = Math.sin(v.y * 14.0 + v.x * 4.0) * 0.022;
    const crag = (valueNoise2D(v.x * 4.5 + 2.1, v.z * 4.5 - 1.7) - 0.5) * 0.055;
    v.x += crag + strata;
    v.z += crag;
    if (v.y < -radius * 0.45) v.y = -radius * 0.45;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildTreesAndGateVignette(materials, animatedState) {
  const group = new THREE.Group();
  group.name = 'FractalAutumnTreesAndGateProps';

  const leafGeo = createMicroCurvedLeafGeometry();
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.74,
    metalness: 0.02,
    side: THREE.DoubleSide,
    envMapIntensity: 0.55
  });

  // 1) 按原图精准位置栽种 4 棵分形多级细枝碎叶秋树（每棵 530~640 片微曲细叶）
  const treeConfigs = [
    // (a) 灰靛布棚前 (x = -2.7, z = +3.7)：苍劲纤秀、枝干穿过碎金叶隙清晰可见，向街心轻探投下碎影
    {
      x: -2.7,
      z: 3.7,
      seed: 108,
      trunkHeight: 1.52,
      crownSpread: 1.24,
      leanX: 0.24,
      leanZ: 0.08,
      leafCount: 560,
      phase: 0.0
    },
    // (b) 茶肆抱厦前左 (x = -5.3, z = +9.3)：冠幅丰满苍茂的胡杨/老榆，掩映茶肆与低瓦抱厦
    {
      x: -5.3,
      z: 9.3,
      seed: 219,
      trunkHeight: 1.66,
      crownSpread: 1.44,
      leanX: 0.18,
      leanZ: -0.1,
      leafCount: 640,
      phase: 1.4
    },
    // (c) 小木桥头 (x = +4.0, z = +8.4)：临渠斜倚木桥南畔的清疏秋树
    {
      x: 4.0,
      z: 8.4,
      seed: 337,
      trunkHeight: 1.28,
      crownSpread: 1.08,
      leanX: -0.22,
      leanZ: -0.15,
      leafCount: 530,
      phase: 2.7
    },
    // (d) 城墙垛根 (x = -3.2, z = -0.4)：紧依夯土城墙受光面的耐旱边塞老树
    {
      x: -3.2,
      z: -0.4,
      seed: 451,
      trunkHeight: 1.18,
      crownSpread: 1.02,
      leanX: 0.12,
      leanZ: 0.22,
      leafCount: 520,
      phase: 4.1
    }
  ];

  for (const cfg of treeConfigs) {
    const tree = buildFractalAutumnTree({
      ...cfg,
      materials,
      leafGeo,
      leafMat
    });
    const groundY = Math.max(0, evaluateDesertTerrain(cfg.x, cfg.z).y);
    tree.position.set(cfg.x, groundY, cfg.z);
    group.add(tree);

    const treeBaseShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), materials.contactShadow);
    treeBaseShadow.rotation.x = -Math.PI / 2;
    treeBaseShadow.position.set(cfg.x, groundY + 0.02, cfg.z);
    group.add(treeBaseShadow);

    animatedState.treeGroups.push({ tree, phase: cfg.phase });
  }

  // 街面、木桥与蓝布棚边散落的 48 片金秋落叶（微距写实点睛细节）
  const rng = createRng(8848);
  const fallenInst = new THREE.InstancedMesh(leafGeo, leafMat, 48);
  fallenInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < 48; i++) {
    const srcTree = treeConfigs[i % treeConfigs.length];
    const ang = rng() * Math.PI * 2;
    const dist = 0.35 + rng() * 1.65;
    const fx = srcTree.x + Math.cos(ang) * dist;
    const fz = srcTree.z + Math.sin(ang) * dist;
    const fy = Math.max(0.055, evaluateDesertTerrain(fx, fz).y + 0.03);
    const sz = 0.075 + rng() * 0.045;
    dummy.position.set(fx, fy, fz);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * 6.28, (rng() - 0.5) * 0.25);
    dummy.scale.set(sz * 0.78, sz, sz);
    dummy.updateMatrix();
    fallenInst.setMatrixAt(i, dummy.matrix);
    col.setHex(rng() > 0.45 ? 0xc89a48 : 0x9b7638);
    fallenInst.setColorAt(i, col);
  }
  fallenInst.instanceMatrix.needsUpdate = true;
  if (fallenInst.instanceColor) fallenInst.instanceColor.needsUpdate = true;
  fallenInst.computeBoundingSphere();
  group.add(fallenInst);

  // 2) 城门拱洞左侧墙根 (x = -1.45, z = -0.45) 原图标志性浅砂色风化大顽石、两口深釉大陶瓮与枯黄沙蒿草丛
  const gateVignette = new THREE.Group();
  gateVignette.position.set(-1.45, 0, -0.45);

  const boulderShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.35), materials.contactShadow);
  boulderShadow.rotation.x = -Math.PI / 2;
  boulderShadow.position.set(0.22, 0.11, 0.05);
  gateVignette.add(boulderShadow);

  // 浅砂色风化大顽石（采用 pale warm sandstone 质感，复刻原图拱门左侧受光发亮的浅砂巨石！）
  const paleBoulderMat = new THREE.MeshStandardMaterial({
    color: 0xe6d2b2,
    map: materials.flagstoneSlab.map,
    normalMap: materials.flagstoneSlab.normalMap,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: materials.flagstoneSlab.roughnessMap,
    roughness: 0.88,
    metalness: 0.01,
    envMapIntensity: 0.55
  });

  const mainBoulder = new THREE.Mesh(createWeatheredBoulderGeometry(0.56, 77), paleBoulderMat);
  mainBoulder.position.set(-0.08, 0.34, 0.02);
  mainBoulder.scale.set(1.16, 0.84, 0.92);
  mainBoulder.rotation.set(0.08, 0.42, -0.06);
  mainBoulder.castShadow = true;
  mainBoulder.receiveShadow = true;
  gateVignette.add(mainBoulder);

  // 伴生风化碎石块
  const subRock1 = new THREE.Mesh(createWeatheredBoulderGeometry(0.24, 93), paleBoulderMat);
  subRock1.position.set(-0.56, 0.15, 0.24);
  subRock1.scale.set(1.15, 0.72, 0.95);
  subRock1.rotation.y = 1.1;
  subRock1.castShadow = true;
  subRock1.receiveShadow = true;
  gateVignette.add(subRock1);

  const subRock2 = new THREE.Mesh(createWeatheredBoulderGeometry(0.18, 105), materials.cutMasonryStone);
  subRock2.position.set(0.26, 0.12, 0.34);
  subRock2.scale.set(1.1, 0.65, 0.9);
  subRock2.castShadow = true;
  subRock2.receiveShadow = true;
  gateVignette.add(subRock2);

  // 两口深褐黑釉大陶瓮（紧靠顽石右侧、拱门左券脚旁，1:1 对齐原图圆鼓深色大水瓮！）
  const largeVatGeo = createPotteryGeometry('large_vat');
  const wineJarGeo = createPotteryGeometry('wine_jar');

  const bigGateUrn = new THREE.Mesh(largeVatGeo, materials.glazedTerracotta);
  bigGateUrn.position.set(0.62, 0.06, 0.04);
  bigGateUrn.scale.set(1.06, 1.04, 1.06);
  bigGateUrn.castShadow = true;
  bigGateUrn.receiveShadow = true;
  gateVignette.add(bigGateUrn);

  const secondGateUrn = new THREE.Mesh(wineJarGeo, materials.glazedTerracotta);
  secondGateUrn.position.set(0.35, 0.07, 0.32);
  secondGateUrn.scale.set(1.02, 0.98, 1.02);
  secondGateUrn.rotation.z = 0.05;
  secondGateUrn.castShadow = true;
  secondGateUrn.receiveShadow = true;
  gateVignette.add(secondGateUrn);

  // 枯黄沙蒿草丛（顽石石缝与墙根荒草）
  const wormwoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0
  });
  const twigBladeGeo = new THREE.ConeGeometry(0.015, 1.0, 4);
  twigBladeGeo.translate(0, 0.5, 0);

  const shrubCenters = [
    [-0.62, 0.06, -0.05],
    [-0.32, 0.08, 0.36],
    [0.22, 0.07, -0.14],
    [0.84, 0.05, 0.24],
    [-1.18, 0.1, -0.04]
  ];
  const stemsPerShrub = 18;
  const wormwoodInst = new THREE.InstancedMesh(twigBladeGeo, wormwoodMat, shrubCenters.length * stemsPerShrub);
  wormwoodInst.castShadow = true;
  wormwoodInst.receiveShadow = true;

  let wIdx = 0;
  for (const [sx, sy, sz] of shrubCenters) {
    for (let s = 0; s < stemsPerShrub; s++) {
      const a = (s / stemsPerShrub) * Math.PI * 2 + rng() * 0.4;
      const tilt = 0.18 + rng() * 0.52;
      const h = 0.22 + rng() * 0.32;
      dummy.position.set(sx + (rng() - 0.5) * 0.1, sy, sz + (rng() - 0.5) * 0.1);
      dummy.rotation.set(Math.sin(a) * tilt, a, Math.cos(a) * tilt);
      dummy.scale.set(0.85 + rng() * 0.4, h, 0.85 + rng() * 0.4);
      dummy.updateMatrix();
      wormwoodInst.setMatrixAt(wIdx, dummy.matrix);

      const tone = 0.8 + rng() * 0.28;
      col.setRGB(0.71 * tone, 0.59 * tone, 0.36 * tone);
      wormwoodInst.setColorAt(wIdx, col);
      wIdx++;
    }
  }
  wormwoodInst.instanceMatrix.needsUpdate = true;
  if (wormwoodInst.instanceColor) wormwoodInst.instanceColor.needsUpdate = true;
  wormwoodInst.computeBoundingSphere();
  gateVignette.add(wormwoodInst);

  group.add(gateVignette);

  return group;
}

// ============================================================================
// 主导出入口：buildStreetAndVernacular(materials) -> { group, lanterns, update(time) }
// ============================================================================

export function buildStreetAndVernacular(materials) {
  const group = new THREE.Group();
  group.name = 'StreetAndVernacularRoot';

  const lanterns = [];
  const animatedState = {
    treeGroups: [],
    lanternSways: [],
    awningMesh: null,
    awningBasePos: null,
    waterMesh: null
  };

  // 1. 高细分风积沙地与 440+ 块半埋错落古石板大道
  group.add(buildGroundAndFlagstoneAvenue(materials));

  // 2. 青石护岸窄沟与沧桑古旧小木桥
  group.add(buildStoneCanalAndWoodenBridge(materials, animatedState));

  // 3. 左侧层叠市井建筑群（平顶晒瓮土房、双层木构茶酒肆、灰靛布棚耳房、抱厦杂货摊、左下摊檐）
  group.add(buildLeftVernacularCluster(materials, lanterns, animatedState));

  // 4. 右下白墙木骨青瓦民居与底部前景虚化双屋脊
  group.add(buildRightHouseAndForegroundRoofs(materials, lanterns, animatedState));

  // 5. 分形多级细枝碎叶写实秋树与城门顽石大陶瓮烟火细节
  group.add(buildTreesAndGateVignette(materials, animatedState));

  function update(time = 0) {
    // 细枝秋树随边塞微风轻柔呼吸摇曳（树影在石板街与蓝布棚上微微浮动）
    for (const item of animatedState.treeGroups) {
      const swayZ = Math.sin(time * 1.15 + item.phase) * 0.0065 + Math.sin(time * 2.3 + item.phase) * 0.0022;
      const swayX = Math.cos(time * 0.92 + item.phase * 1.3) * 0.0045;
      item.tree.rotation.z = swayZ;
      item.tree.rotation.x = swayX;
    }

    // 灰靛粗麻布棚前沿微风轻颤
    if (animatedState.awningMesh && animatedState.awningBasePos) {
      const posAttr = animatedState.awningMesh.geometry.attributes.position;
      const base = animatedState.awningBasePos;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        const reach = THREE.MathUtils.clamp(bx / 1.56, 0, 1);
        const flutter = Math.sin(time * 2.4 + bz * 2.6 + bx * 1.8) * 0.009 * reach * reach;
        posAttr.setY(i, by + flutter);
      }
      posAttr.needsUpdate = true;
    }

    // 檐下暖橘小灯笼轻摆与暮色/夜灯模式联动微烛火呼吸（白昼保持纯粹深邃檐影不冲淡暗部）
    const paperEmissive = materials.lanternPaper?.emissiveIntensity ?? 1.7;
    const nightBoost = Math.max(0, (paperEmissive - 1.85) * 0.28);
    for (const lItem of animatedState.lanternSways) {
      lItem.pivot.rotation.z = Math.sin(time * 1.45 + lItem.phase) * 0.032;
      lItem.pivot.rotation.x = Math.cos(time * 1.18 + lItem.phase * 0.7) * 0.022;
      if (lItem.light) {
        if (nightBoost <= 0.001) {
          lItem.light.intensity = 0;
        } else {
          const flicker = 1 + Math.sin(time * 5.2 + lItem.phase) * 0.08 + Math.cos(time * 8.7 + lItem.phase * 1.9) * 0.05;
          lItem.light.intensity = nightBoost * flicker;
        }
      }
    }

    // 窄渠浅溪微光缓流
    if (animatedState.waterMesh) {
      animatedState.waterMesh.position.y = -0.475 + Math.sin(time * 1.6) * 0.0025;
    }
  }

  return { group, lanterns, update };
}
