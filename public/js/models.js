// 《河西守令》微缩沙盘程序化古建筑、地形地貌、城垣桥梁与丝路行者模型工厂
// 严格对齐参考图手工微缩模型质感与 ARCHITECTURE.md 空间方向契约

import * as THREE from 'three';
import {
  GRID_SIZE,
  TILE_SIZE,
  HALF_WORLD,
  PALETTE,
  TERRAIN_TYPES,
  gridToWorld
} from './contracts.js';
import { getTextureAtlas } from './textures.js';

// 确定性伪随机生成器（用于树木、山石、商队、晒罐微偏移）
function makeRng(seed = 1) {
  let s = (Number(seed) * 2654435761 + 1013904223) >>> 0;
  if (s === 0) s = 123456789;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hashGrid(ix, iz, seed = 17) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise2D(x, z, seed = 17) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const n00 = hashGrid(ix, iz, seed);
  const n10 = hashGrid(ix + 1, iz, seed);
  const n01 = hashGrid(ix, iz + 1, seed);
  const n11 = hashGrid(ix + 1, iz + 1, seed);
  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
}

// 统一启用投影与受影（排除纯特效光晕/水面投射硬黑影）
function applyShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.userData.noCastShadow) {
        obj.castShadow = false;
      } else {
        obj.castShadow = true;
      }
      if (obj.userData.noReceiveShadow) {
        obj.receiveShadow = false;
      } else {
        obj.receiveShadow = true;
      }
    }
  });
  return root;
}

// 生成下宽上窄的收分台体几何（夯土墙、城台、敌台、厚墙粮仓核心原语），底部位于 y = 0
function createTaperedBoxGeometry(bottomW, bottomD, topW, topD, height) {
  const geom = new THREE.BoxGeometry(1, height, 1, 1, 2, 1);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i) + height * 0.5; // 0..height
    const t = clamp01(py / Math.max(0.0001, height));
    const sx = lerp(bottomW, topW, t);
    const sz = lerp(bottomD, topD, t);
    pos.setX(i, pos.getX(i) * sx);
    pos.setY(i, py);
    pos.setZ(i, pos.getZ(i) * sz);
  }
  geom.computeVertexNormals();
  return geom;
}

// 生成中式反宇曲坡 + 飞檐翘角屋顶几何（支持 'xieshan' 歇山顶 / 'gable' 悬山双坡顶 / 'pyramid' 攒尖顶）
function createChineseRoofSlabGeometry({
  width,
  depth,
  height,
  style = 'gable',
  flare = 0.16,
  thickness = 0.1
}) {
  const segX = style === 'gable' ? 12 : 18;
  const segZ = 14;
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const ridgeHalfX = style === 'xieshan' ? width * 0.27 : style === 'pyramid' ? 0.0 : hw;

  const positions = [];
  const uvs = [];
  const indices = [];

  const evalPoint = (ix, iz, isBottom) => {
    const nx = (ix / segX) * 2 - 1; // -1..1
    const nz = (iz / segZ) * 2 - 1; // -1..1
    const ax = Math.abs(nx);
    const az = Math.abs(nz);

    let slopeDist;
    if (style === 'gable') {
      slopeDist = az;
    } else {
      const worldAbsX = ax * hw;
      const dx =
        hw > ridgeHalfX ? Math.max(0, worldAbsX - ridgeHalfX) / (hw - ridgeHalfX) : 0;
      slopeDist = Math.max(dx, az);
    }

    // 中式反宇凹曲坡面：脊部陡峻，檐部舒展平缓
    let y = height * Math.pow(Math.max(0, 1 - slopeDist), 1.38);

    // 翼角起翘与外撇
    const cornerX = ax > 0.58 ? (ax - 0.58) / 0.42 : 0;
    const cornerZ = az > 0.58 ? (az - 0.58) / 0.42 : 0;
    const cornerFactor = Math.pow(cornerX * cornerZ, 1.45);
    y += flare * cornerFactor;

    // 悬山屋脊两端微翘
    if (style === 'gable' && ax > 0.65) {
      y += flare * 0.38 * Math.pow((ax - 0.65) / 0.35, 1.6) * (1 - az * 0.5);
    }

    const outFlare = 1 + cornerFactor * 0.055;
    const px = nx * hw * outFlare;
    const pz = nz * hd * outFlare;
    const py = isBottom ? y - thickness : y;

    // UV 让筒瓦垄沿坡面自然朝檐口排列
    const tileU = style === 'gable' ? (nx * 0.5 + 0.5) * (width / 2.2) : ((nx + nz) * 0.5 + 0.5) * (width / 2.4);
    const tileV = slopeDist * (depth / 1.9);
    return { px, py, pz, u: tileU, v: tileV };
  };

  const stride = segX + 1;
  // 顶面顶点 [0 .. count-1]
  for (let iz = 0; iz <= segZ; iz++) {
    for (let ix = 0; ix <= segX; ix++) {
      const p = evalPoint(ix, iz, false);
      positions.push(p.px, p.py, p.pz);
      uvs.push(p.u, p.v);
    }
  }
  const bottomOffset = (segX + 1) * (segZ + 1);
  // 底面顶点
  for (let iz = 0; iz <= segZ; iz++) {
    for (let ix = 0; ix <= segX; ix++) {
      const p = evalPoint(ix, iz, true);
      positions.push(p.px, p.py, p.pz);
      uvs.push(p.u, p.v);
    }
  }

  // 顶面与底面三角网
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);

      const ba = bottomOffset + a;
      const bb = bottomOffset + b;
      const bc = bottomOffset + c;
      const bd = bottomOffset + d;
      indices.push(ba, bb, bc, bb, bd, bc);
    }
  }

  // 四周封檐侧边
  const addQuad = (t0, t1, b0, b1) => {
    indices.push(t0, b0, t1, t1, b0, b1);
  };
  for (let ix = 0; ix < segX; ix++) {
    // 北侧 iz = 0
    addQuad(ix, ix + 1, bottomOffset + ix, bottomOffset + ix + 1);
    // 南侧 iz = segZ
    const s0 = segZ * stride + ix;
    addQuad(s0 + 1, s0, bottomOffset + s0 + 1, bottomOffset + s0);
  }
  for (let iz = 0; iz < segZ; iz++) {
    // 西侧 ix = 0
    const w0 = iz * stride;
    const w1 = (iz + 1) * stride;
    addQuad(w1, w0, bottomOffset + w1, bottomOffset + w0);
    // 东侧 ix = segX
    const e0 = iz * stride + segX;
    const e1 = (iz + 1) * stride + segX;
    addQuad(e0, e1, bottomOffset + e0, bottomOffset + e1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// 组装完整中式古建青瓦屋顶（含瓦坡、正脊、鸱吻、垂脊/戗脊、山花博风板、四角垂灯）
function buildChineseRoofGroup({
  width,
  depth,
  height,
  style = 'gable',
  flare = 0.16,
  mats,
  hangingLanternMat = null
}) {
  const group = new THREE.Group();
  const roofGeo = createChineseRoofSlabGeometry({ width, depth, height, style, flare, thickness: 0.09 });
  const roofMesh = new THREE.Mesh(roofGeo, mats.slateRoof);
  group.add(roofMesh);

  const hw = width * 0.5;
  const hd = depth * 0.5;

  if (style === 'gable') {
    // 正脊与两端翘起鸱吻
    const mainRidge = new THREE.Mesh(
      new THREE.BoxGeometry(width * 1.01, 0.12, 0.11),
      mats.ridgeStone
    );
    mainRidge.position.y = height + 0.05;
    group.add(mainRidge);

    for (const sx of [-1, 1]) {
      const finial = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.14), mats.ridgeStone);
      finial.position.set(sx * (hw * 0.98), height + flare * 0.35 + 0.09, 0);
      finial.rotation.z = -sx * 0.22;
      group.add(finial);

      // 悬山博风木封檐与山墙三角白灰芯
      const gableFill = new THREE.Mesh(
        new THREE.ConeGeometry(hd * 0.88, height * 0.88, 3),
        mats.timberDark
      );
      gableFill.scale.set(0.08, 1, 1);
      gableFill.rotation.y = sx > 0 ? 0 : Math.PI;
      gableFill.position.set(sx * (hw * 0.84), height * 0.42, 0);
      group.add(gableFill);
    }
  } else if (style === 'xieshan' || style === 'pyramid') {
    const ridgeSpan = style === 'xieshan' ? width * 0.54 : 0.18;
    if (style === 'xieshan') {
      const mainRidge = new THREE.Mesh(
        new THREE.BoxGeometry(ridgeSpan + 0.12, 0.14, 0.13),
        mats.ridgeStone
      );
      mainRidge.position.y = height + 0.06;
      group.add(mainRidge);

      for (const sx of [-1, 1]) {
        const chiwen = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.16), mats.ridgeStone);
        chiwen.position.set(sx * (ridgeSpan * 0.5 + 0.03), height + 0.14, 0);
        chiwen.rotation.z = -sx * 0.25;
        group.add(chiwen);

        // 歇山山花三角木格匾心
        const pediment = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, height * 0.44, depth * 0.36),
          mats.timberDark
        );
        pediment.position.set(sx * (ridgeSpan * 0.52), height * 0.62, 0);
        group.add(pediment);
      }
    } else {
      // 攒尖宝顶
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 8), mats.goldTrim);
      finial.position.y = height + 0.12;
      group.add(finial);
    }

    // 四条斜向戗脊直达飞檐翼角
    const rx0 = style === 'xieshan' ? ridgeSpan * 0.5 : 0;
    const cornerX = hw * 1.03;
    const cornerZ = hd * 1.03;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p0 = new THREE.Vector3(sx * rx0, height + 0.04, 0);
        const pMid = new THREE.Vector3(
          sx * lerp(rx0, cornerX, 0.55),
          height * 0.36,
          sz * cornerZ * 0.55
        );
        const p1 = new THREE.Vector3(sx * cornerX, flare + 0.04, sz * cornerZ);
        const curve = new THREE.QuadraticBezierCurve3(p0, pMid, p1);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 10, 0.045, 6, false),
          mats.ridgeStone
        );
        group.add(tube);

        // 翼角走兽翘尖
        const tipBeast = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 5), mats.ridgeStone);
        tipBeast.position.set(sx * cornerX * 0.98, flare + 0.1, sz * cornerZ * 0.98);
        tipBeast.rotation.x = sz * 0.28;
        tipBeast.rotation.z = -sx * 0.28;
        group.add(tipBeast);

        if (hangingLanternMat) {
          const lantern = buildHangingLantern(mats, hangingLanternMat, 0.95);
          lantern.position.set(sx * (hw * 0.92), flare - 0.18, sz * (hd * 0.92));
          group.add(lantern);
        }
      }
    }
  }

  return group;
}

// 精致暖橘垂挂灯笼
function buildHangingLantern(mats, lightMat, scale = 1) {
  const g = new THREE.Group();
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), mats.ironDark);
  cord.position.y = 0.12;
  g.add(cord);

  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.035, 8), mats.timberDark);
  capTop.position.y = 0.04;
  g.add(capTop);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), lightMat);
  bulb.scale.set(0.95, 1.15, 0.95);
  bulb.position.y = -0.05;
  bulb.userData.noCastShadow = true;
  g.add(bulb);

  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.03, 8), mats.timberDark);
  capBot.position.y = -0.15;
  g.add(capBot);

  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 5), mats.crimsonCloth);
  tassel.rotation.x = Math.PI;
  tassel.position.y = -0.21;
  g.add(tassel);

  g.scale.setScalar(scale);
  return g;
}

// 参考图左上角标志性西北红褐大肚晒粮/储水陶罐
function buildTerracottaJar(mats, scale = 1) {
  const g = new THREE.Group();
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mats.terracotta);
  belly.scale.set(1, 1.18, 1);
  belly.position.y = 0.15;
  g.add(belly);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 8), mats.terracotta);
  neck.position.y = 0.29;
  g.add(neck);

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.028, 8), mats.timberDark);
  lid.position.y = 0.34;
  g.add(lid);

  g.scale.setScalar(scale);
  return g;
}

// 麻布粮袋
function buildGrainSack(mats, scale = 1) {
  const g = new THREE.Group();
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 7), mats.burlap);
  sack.scale.set(1.15, 0.78, 0.88);
  sack.position.y = 0.11;
  g.add(sack);

  const tie = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.07, 6), mats.burlap);
  tie.position.set(0.12, 0.18, 0);
  tie.rotation.z = -0.5;
  g.add(tie);

  g.scale.setScalar(scale);
  return g;
}

// 铸铁火把壁灯
function buildWallTorch(mats, torchLightMat, animatedRegistry) {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.04), mats.ironDark);
  g.add(plate);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.32, 6), mats.ironDark);
  arm.rotation.x = Math.PI * 0.32;
  arm.position.set(0, 0.06, 0.13);
  g.add(arm);

  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.045, 0.12, 7), mats.ironDark);
  basket.position.set(0, 0.17, 0.25);
  g.add(basket);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 6), torchLightMat);
  flame.position.set(0, 0.3, 0.25);
  flame.userData.noCastShadow = true;
  flame.userData.baseY = 0.3;
  g.add(flame);

  if (animatedRegistry) {
    animatedRegistry.torchFlames.add(flame);
  }
  return g;
}

// 迎风飘扬旌旗（保存原始顶点，供 updateNightLighting 实时风浪变形）
function buildWarBanner({ poleHeight = 1.95, flagW = 0.88, flagH = 0.46, mats, bannerMat, animatedRegistry }) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.045, poleHeight, 8),
    mats.timberDark
  );
  pole.position.y = poleHeight * 0.5;
  g.add(pole);

  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), mats.goldTrim);
  spearTip.position.y = poleHeight + 0.08;
  g.add(spearTip);

  const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), mats.crimsonCloth);
  tassel.position.y = poleHeight - 0.02;
  g.add(tassel);

  const clothGeo = new THREE.PlaneGeometry(flagW, flagH, 10, 4);
  clothGeo.translate(flagW * 0.5, 0, 0);
  const basePos = new Float32Array(clothGeo.attributes.position.array);
  const cloth = new THREE.Mesh(clothGeo, bannerMat || mats.warBanner);
  cloth.position.set(0.02, poleHeight - flagH * 0.58, 0);
  cloth.userData.isFlag = true;
  cloth.userData.basePositions = basePos;
  cloth.userData.flagWidth = flagW;
  cloth.userData.phaseOffset = Math.random() * Math.PI * 2;
  g.add(cloth);

  if (animatedRegistry) {
    animatedRegistry.flags.add(cloth);
  }
  return g;
}

export function createModelFactory() {
  const atlas = getTextureAtlas();

  // 动态受控动画节点注册表（结合父级在场判定，零泄漏、O(N_active) 超快更新）
  const animatedRegistry = {
    flags: new Set(),
    torchFlames: new Set(),
    fireGroups: new Set(),
    foliageCrowns: new Set()
  };

  // 自发光分类共享材质（通过改材质 emissiveIntensity 即可 O(1) 同步全城昼夜灯火）
  const lightMats = {
    // 城门四角灯笼、谯楼、县衙官灯：入夜常亮
    alwaysLantern: new THREE.MeshStandardMaterial({
      color: 0xffb35c,
      emissive: new THREE.Color(PALETTE.lanternGlow),
      emissiveIntensity: 0.05,
      roughness: 0.4
    }),
    // 城墙壁灯火把、谯楼火盆、流民营火：入夜跃动火光
    wallTorch: new THREE.MeshStandardMaterial({
      color: 0xffaa44,
      emissive: new THREE.Color(0xff7b22),
      emissiveIntensity: 0.12,
      roughness: 0.35
    }),
    // 商肆串灯、客栈酒楼灯笼与商铺亮窗：灯火夜市璀璨，宵禁则熄灭微暗
    commerceLantern: new THREE.MeshStandardMaterial({
      color: 0xffbe6b,
      emissive: new THREE.Color(PALETTE.lanternGlow),
      emissiveIntensity: 0.04,
      roughness: 0.38
    }),
    // 民坊窗格烛光：夜市温暖明亮，宵禁微弱温馨烛火
    houseWindow: new THREE.MeshStandardMaterial({
      color: 0xd9b37c,
      emissive: new THREE.Color(0xffa048),
      emissiveIntensity: 0.0,
      roughness: 0.55
    }),
    // 巡夜更夫手提灯笼
    watchmanLantern: new THREE.MeshStandardMaterial({
      color: 0xffbe66,
      emissive: new THREE.Color(PALETTE.lanternGlow),
      emissiveIntensity: 0.08,
      roughness: 0.35
    })
  };

  // 核心手工微缩模型 PBR 材质库
  const mats = {
    rammedEarth: new THREE.MeshStandardMaterial({
      color: 0xdca47a,
      map: atlas.rammedEarth,
      bumpMap: atlas.rammedEarthBump,
      bumpScale: 0.055,
      roughnessMap: atlas.rammedEarthRough,
      roughness: 0.92,
      metalness: 0.01
    }),
    rammedEarthDark: new THREE.MeshStandardMaterial({
      color: 0xba8058,
      map: atlas.rammedEarth,
      bumpMap: atlas.rammedEarthBump,
      bumpScale: 0.05,
      roughness: 0.94,
      metalness: 0.01
    }),
    plasterCore: new THREE.MeshStandardMaterial({
      color: 0xe2ba90,
      map: atlas.plasterWall,
      bumpMap: atlas.plasterWallBump,
      bumpScale: 0.065,
      roughness: 0.9,
      metalness: 0.01
    }),
    whiteWall: new THREE.MeshStandardMaterial({
      color: 0xf2e6d2,
      map: atlas.whiteWall,
      bumpMap: atlas.whiteWallBump,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.01
    }),
    adobeWall: new THREE.MeshStandardMaterial({
      color: 0xdcb286,
      map: atlas.adobeBrick,
      bumpMap: atlas.adobeBrickBump,
      bumpScale: 0.05,
      roughness: 0.92,
      metalness: 0.01
    }),
    slateRoof: new THREE.MeshStandardMaterial({
      color: 0x838d94,
      map: atlas.slateTile,
      bumpMap: atlas.slateTileBump,
      bumpScale: 0.075,
      roughnessMap: atlas.slateTileRough,
      roughness: 0.68,
      metalness: 0.06
    }),
    ridgeStone: new THREE.MeshStandardMaterial({
      color: PALETTE.slateTileRidge,
      roughness: 0.62,
      metalness: 0.08
    }),
    stoneRoad: new THREE.MeshStandardMaterial({
      color: 0xc2b39c,
      map: atlas.stoneRoad,
      bumpMap: atlas.stoneRoadBump,
      bumpScale: 0.065,
      roughnessMap: atlas.stoneRoadRough,
      roughness: 0.86,
      metalness: 0.02
    }),
    cutStone: new THREE.MeshStandardMaterial({
      color: 0x9b8e7e,
      bumpMap: atlas.stoneRoadBump,
      bumpScale: 0.03,
      roughness: 0.82,
      metalness: 0.03
    }),
    sandEdge: new THREE.MeshStandardMaterial({
      color: PALETTE.sandMid,
      roughness: 0.95,
      metalness: 0.0
    }),
    timberDark: new THREE.MeshStandardMaterial({
      color: 0x966c4e,
      map: atlas.timber,
      bumpMap: atlas.timberBump,
      bumpScale: 0.04,
      roughness: 0.82,
      metalness: 0.02
    }),
    timberWarm: new THREE.MeshStandardMaterial({
      color: 0xbe8d66,
      map: atlas.timber,
      bumpMap: atlas.timberBump,
      bumpScale: 0.04,
      roughness: 0.8,
      metalness: 0.02
    }),
    vermilionPillar: new THREE.MeshStandardMaterial({
      color: 0xa62f22,
      bumpMap: atlas.timberBump,
      bumpScale: 0.02,
      roughness: 0.52,
      metalness: 0.06
    }),
    indigoAwning: new THREE.MeshStandardMaterial({
      color: 0xc8d2dc,
      map: atlas.indigoCloth,
      bumpMap: atlas.indigoClothBump,
      bumpScale: 0.04,
      roughness: 0.9,
      metalness: 0.01,
      side: THREE.DoubleSide
    }),
    warBanner: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlas.crimsonBanner,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide
    }),
    wineBanner: new THREE.MeshStandardMaterial({
      color: 0xd99b38,
      roughness: 0.8,
      side: THREE.DoubleSide
    }),
    crimsonCloth: new THREE.MeshStandardMaterial({
      color: PALETTE.crimsonFlag,
      roughness: 0.76
    }),
    caravanRug: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlas.caravanRug,
      roughness: 0.85
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: PALETTE.goldPlaque,
      roughness: 0.34,
      metalness: 0.62
    }),
    ironDark: new THREE.MeshStandardMaterial({
      color: 0x2a2624,
      roughness: 0.52,
      metalness: 0.55
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0x9e5134,
      roughness: 0.64,
      metalness: 0.04
    }),
    burlap: new THREE.MeshStandardMaterial({
      color: 0xc5a87d,
      roughness: 0.92
    }),
    plaqueGate: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlas.plaqueGate,
      roughness: 0.42,
      metalness: 0.22
    }),
    plaqueYamen: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlas.plaqueYamen,
      roughness: 0.42,
      metalness: 0.22
    }),
    walnutPlinth: new THREE.MeshStandardMaterial({
      color: 0x704c34,
      map: atlas.walnutWood,
      roughness: 0.44,
      metalness: 0.06
    }),
    earthStrata: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlas.earthStrata,
      bumpMap: atlas.earthStrataBump,
      bumpScale: 0.06,
      roughness: 0.9,
      metalness: 0.02
    }),
    oasisWater: new THREE.MeshStandardMaterial({
      color: 0x5cc7b8,
      emissive: 0x0e3b36,
      emissiveIntensity: 0.35,
      map: atlas.waterRipple,
      bumpMap: atlas.waterRippleBump,
      bumpScale: 0.04,
      transparent: true,
      opacity: 0.88,
      roughness: 0.14,
      metalness: 0.14
    }),
    terrainBase: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlas.desertSand,
      bumpMap: atlas.desertSandBump,
      bumpScale: 0.045,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.01
    })
  };

  // 浏览器运行时绑定高清写实无缝 PBR 贴图集（与阳关微距标杆同源法线/粗糙度贴图）
  if (typeof document !== 'undefined') {
    const pbrLoader = new THREE.TextureLoader();
    const loadPbr = (baseName, rx, ry) => {
      const cfg = (tex, srgb) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(rx, ry);
        tex.anisotropy = 4;
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return tex;
      };
      return {
        map: cfg(pbrLoader.load(`/textures/${baseName}.jpg`), true),
        normalMap: cfg(pbrLoader.load(`/textures/${baseName}_normal.jpg`), false),
        roughnessMap: cfg(pbrLoader.load(`/textures/${baseName}_rough.jpg`), false)
      };
    };
    const bindPbr = (mat, pbr, normalStrength = 0.95) => {
      mat.map = pbr.map;
      mat.bumpMap = null;
      mat.normalMap = pbr.normalMap;
      mat.normalScale = new THREE.Vector2(normalStrength, normalStrength);
      mat.roughnessMap = pbr.roughnessMap;
      mat.needsUpdate = true;
    };

    const pbrRammed = loadPbr('rammed_earth', 1.6, 1.1);
    const pbrPlaster = loadPbr('lime_plaster', 1.4, 1.4);
    const pbrSlate = loadPbr('slate_tiles', 2.0, 1.8);
    const pbrStone = loadPbr('sandstone', 1.5, 1.5);
    const pbrTimber = loadPbr('walnut_timber', 1.6, 1.6);
    const pbrIndigo = loadPbr('indigo_cloth', 1.6, 1.6);
    const pbrSand = loadPbr('desert_sand', 10.0, 10.0);

    bindPbr(mats.rammedEarth, pbrRammed, 1.1);
    bindPbr(mats.rammedEarthDark, pbrRammed, 1.2);
    bindPbr(mats.adobeWall, pbrRammed, 0.95);
    bindPbr(mats.plasterCore, pbrPlaster, 0.85);
    bindPbr(mats.whiteWall, pbrPlaster, 0.85);
    bindPbr(mats.slateRoof, pbrSlate, 1.15);
    bindPbr(mats.stoneRoad, pbrStone, 1.1);
    bindPbr(mats.cutStone, pbrStone, 0.85);
    bindPbr(mats.timberDark, pbrTimber, 0.95);
    bindPbr(mats.timberWarm, pbrTimber, 0.9);
    bindPbr(mats.walnutPlinth, pbrTimber, 0.65);
    bindPbr(mats.indigoAwning, pbrIndigo, 0.9);
    bindPbr(mats.terrainBase, pbrSand, 0.8);
  }

  // ============================================================================
  // 1. 博物馆级深胡桃木边框 + 夯土砂岩地质剖面底座
  // ============================================================================
  function createDioramaPlinth(worldSize = GRID_SIZE * TILE_SIZE) {
    const size = Number(worldSize) > 0 ? Number(worldSize) : GRID_SIZE * TILE_SIZE;
    const half = size * 0.5;
    const group = new THREE.Group();
    group.name = 'DioramaPlinth';

    // 外围四边砂岩与黄土沉积地质剖面裙边 + 深层底板（避免实心顶面遮挡内部下凹绿洲河床与碧水）
    const strataDepth = 2.45;
    const skirtThick = 0.36;
    const strataBottom = new THREE.Mesh(
      new THREE.BoxGeometry(size - 0.04, strataDepth - 0.66, size - 0.04),
      mats.earthStrata
    );
    strataBottom.position.y = -(strataDepth - 0.66) * 0.5 - 0.68;
    group.add(strataBottom);

    const strataSides = [
      { w: size - 0.04, d: skirtThick, x: 0, z: half - skirtThick * 0.5 - 0.02 },
      { w: size - 0.04, d: skirtThick, x: 0, z: -(half - skirtThick * 0.5 - 0.02) },
      { w: skirtThick, d: size - 0.04, x: half - skirtThick * 0.5 - 0.02, z: 0 },
      { w: skirtThick, d: size - 0.04, x: -(half - skirtThick * 0.5 - 0.02), z: 0 }
    ];
    for (const st of strataSides) {
      const sideMesh = new THREE.Mesh(
        new THREE.BoxGeometry(st.w, 0.72, st.d),
        mats.earthStrata
      );
      sideMesh.position.set(st.x, -0.38, st.z);
      sideMesh.receiveShadow = true;
      group.add(sideMesh);
    }

    // 外围深胡桃木博物馆沙盘画框底座（略低于 y=0 地表以露出珍藏地质剖面切边）
    const frameThick = 1.25;
    const frameHeight = 2.85;
    const frameTopY = -0.34;
    const frameCenterY = frameTopY - frameHeight * 0.5;
    const outerSpan = size + frameThick * 2;

    const sideSpecs = [
      { w: outerSpan, d: frameThick, x: 0, z: half + frameThick * 0.5 },
      { w: outerSpan, d: frameThick, x: 0, z: -(half + frameThick * 0.5) },
      { w: frameThick, d: size, x: half + frameThick * 0.5, z: 0 },
      { w: frameThick, d: size, x: -(half + frameThick * 0.5), z: 0 }
    ];

    for (const s of sideSpecs) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(s.w, frameHeight, s.d),
        mats.walnutPlinth
      );
      beam.position.set(s.x, frameCenterY, s.z);
      group.add(beam);

      // 顶缘斜切装饰木线脚
      const molding = new THREE.Mesh(
        new THREE.BoxGeometry(s.w + 0.16, 0.22, s.d + 0.16),
        mats.walnutPlinth
      );
      molding.position.set(s.x, frameTopY - 0.12, s.z);
      group.add(molding);

      // 底部宽阶展台裙座
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(s.w + 0.44, 0.36, s.d + 0.44),
        mats.walnutPlinth
      );
      skirt.position.set(s.x, frameTopY - frameHeight + 0.18, s.z);
      group.add(skirt);
    }

    // 底盘封底板
    const bottomPlate = new THREE.Mesh(
      new THREE.BoxGeometry(outerSpan, 0.2, outerSpan),
      mats.walnutPlinth
    );
    bottomPlate.position.y = frameTopY - frameHeight + 0.1;
    group.add(bottomPlate);

    // 四角泥金黄铜包角护件与正面博物馆铭牌
    const cornerOffset = half + frameThick - 0.02;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, frameHeight + 0.04, 0.68),
          mats.goldTrim
        );
        bracket.position.set(sx * (cornerOffset - 0.28), frameCenterY, sz * (cornerOffset - 0.28));
        group.add(bracket);
      }
    }

    // 南侧与东侧胡桃木框正中央镶嵌泥金铭牌
    const frontPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.72, 0.12),
      mats.plaqueGate
    );
    frontPlaque.position.set(0, frameCenterY + 0.15, half + frameThick + 0.04);
    group.add(frontPlaque);

    const eastPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.72, 5.6),
      mats.plaqueGate
    );
    eastPlaque.position.set(half + frameThick + 0.04, frameCenterY + 0.15, 0);
    group.add(eastPlaque);

    return applyShadows(group);
  }

  // ============================================================================
  // 2. 32×32 微起伏戈壁绿洲地形、下凹水渠河床、波光水面与丝路车辙古道
  // ============================================================================
  function createTerrainChunkMesh(grid) {
    const group = new THREE.Group();
    group.name = 'TerrainChunk';

    const getCell = (gx, gz) => {
      const cx = Math.max(0, Math.min(GRID_SIZE - 1, gx));
      const cz = Math.max(0, Math.min(GRID_SIZE - 1, gz));
      if (Array.isArray(grid) && Array.isArray(grid[cx]) && grid[cx][cz]) {
        return grid[cx][cz];
      }
      return { terrain: TERRAIN_TYPES.SAND, canal: false };
    };

    const isCellCanal = (cell) =>
      Boolean(cell && (cell.canal === true || cell.terrain === TERRAIN_TYPES.CANAL));

    // 预计算每格属性权重供双线性平滑插值（营造自然下凹河岸与绿洲湿润过渡带）
    const canalWeight = new Float32Array(GRID_SIZE * GRID_SIZE);
    const oasisWeight = new Float32Array(GRID_SIZE * GRID_SIZE);
    const trackWeight = new Float32Array(GRID_SIZE * GRID_SIZE);
    const rockWeight = new Float32Array(GRID_SIZE * GRID_SIZE);
    const flatWeight = new Float32Array(GRID_SIZE * GRID_SIZE);

    const canalCells = [];

    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const idx = gx * GRID_SIZE + gz;
        const cell = getCell(gx, gz);
        const canal = isCellCanal(cell);
        if (canal) {
          canalWeight[idx] = 1.0;
          canalCells.push({ gx, gz });
        }
        if (cell.terrain === TERRAIN_TYPES.OASIS_SOIL || cell.irrigated) {
          oasisWeight[idx] = 1.0;
        }
        if (cell.terrain === TERRAIN_TYPES.TRACK) {
          trackWeight[idx] = 1.0;
        }
        if (cell.terrain === TERRAIN_TYPES.ROCK) {
          rockWeight[idx] = 1.0;
        }
        if (cell.road || cell.wall || cell.building || cell.terrain === TERRAIN_TYPES.TRACK) {
          flatWeight[idx] = 1.0;
        }
      }
    }

    // 绿洲水渠沿岸自动晕染 1.8 格湿润河滩草泥带
    for (const c of canalCells) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const nx = c.gx + dx;
          const nz = c.gz + dz;
          if (nx >= 0 && nx < GRID_SIZE && nz >= 0 && nz < GRID_SIZE) {
            const dist = Math.hypot(dx, dz);
            if (dist <= 2.2) {
              const nIdx = nx * GRID_SIZE + nz;
              oasisWeight[nIdx] = Math.max(oasisWeight[nIdx], clamp01(1.15 - dist * 0.45));
            }
          }
        }
      }
    }

    const sampleField = (arr, fgx, fgz) => {
      const x0 = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(fgx)));
      const z0 = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(fgz)));
      const x1 = Math.max(0, Math.min(GRID_SIZE - 1, x0 + 1));
      const z1 = Math.max(0, Math.min(GRID_SIZE - 1, z0 + 1));
      const tx = clamp01(fgx - Math.floor(fgx));
      const tz = clamp01(fgz - Math.floor(fgz));

      const v00 = arr[x0 * GRID_SIZE + z0];
      const v10 = arr[x1 * GRID_SIZE + z0];
      const v01 = arr[x0 * GRID_SIZE + z1];
      const v11 = arr[x1 * GRID_SIZE + z1];
      return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), tz);
    };

    const worldSpan = GRID_SIZE * TILE_SIZE;
    const segs = GRID_SIZE * 4; // 128×128 细分网格（每格 4×4 顶点）
    const terrainGeo = new THREE.PlaneGeometry(worldSpan, worldSpan, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    // 注意：terrainBase 已绑定暖黄沙贴图 atlas.desertSand，顶点色作为乘法调制须以接近纯白为基准，避免贴图×暗色二次变黑
    const cSandLight = new THREE.Color(0xffffff);
    const cSandMid = new THREE.Color(0xf5ead9);
    const cOasis = new THREE.Color(0xdce2be);
    const cOlive = new THREE.Color(0xb8cc8e);
    const cTrack = new THREE.Color(0xe5cfb2);
    const cCanalBed = new THREE.Color(0x63988e);
    const cRock = new THREE.Color(0xd4c6b0);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const fgx = (vx + HALF_WORLD) / TILE_SIZE - 0.5;
      const fgz = (vz + HALF_WORLD) / TILE_SIZE - 0.5;

      const wCanal = sampleField(canalWeight, fgx, fgz);
      const wOasis = sampleField(oasisWeight, fgx, fgz);
      const wTrack = sampleField(trackWeight, fgx, fgz);
      const wRock = sampleField(rockWeight, fgx, fgz);
      const wFlat = sampleField(flatWeight, fgx, fgz);

      // 微起伏风积沙丘（遇到古道/建筑/水渠平滑压平，防止悬空或穿模）
      const dune1 = smoothNoise2D(vx * 0.085 + 11.3, vz * 0.085 + 5.7, 91);
      const dune2 = smoothNoise2D(vx * 0.22 + 3.1, vz * 0.22 + 19.4, 107);
      let duneH = ((dune1 - 0.35) * 0.22 + (dune2 - 0.5) * 0.08) * (1 - Math.max(wFlat, wCanal));
      duneH = Math.max(-0.02, duneH);

      // 戈壁砾石滩微隆起
      const rockBump = wRock * (0.06 + (dune2 - 0.5) * 0.08) * (1 - wCanal);

      // 原始丝路古道双车辙压痕（东西向双轮辙槽）
      let rutDrop = 0;
      if (wTrack > 0.15 && wCanal < 0.2) {
        const localZ = ((vz + HALF_WORLD) % TILE_SIZE) - TILE_SIZE * 0.5;
        const rut1 = Math.exp(-Math.pow((Math.abs(localZ) - 0.42) * 7.5, 2));
        rutDrop = wTrack * rut1 * 0.045;
      }

      // 绿洲水渠宽润下凹河床（确保折角处亦低于水面，完整露出清澈碧水）
      const canalCurve = Math.pow(clamp01(wCanal * 1.32), 0.92);
      const y = lerp(duneH + rockBump - rutDrop, -0.52, canalCurve);
      pos.setY(i, y);

      // 顶点色彩层次融合
      tmpCol.copy(cSandMid).lerp(cSandLight, clamp01(0.35 + dune1 * 0.65));
      if (wOasis > 0.01) {
        const lush = clamp01(wOasis);
        tmpCol.lerp(cOasis, lush * 0.65);
        if (lush > 0.45) {
          tmpCol.lerp(cOlive, (lush - 0.45) * 0.58);
        }
      }
      if (wRock > 0.01) {
        tmpCol.lerp(cRock, wRock * 0.7);
      }
      if (wTrack > 0.01) {
        tmpCol.lerp(cTrack, wTrack * 0.68);
        if (rutDrop > 0.012) {
          tmpCol.multiplyScalar(0.92);
        }
      }
      if (wCanal > 0.05) {
        tmpCol.lerp(cCanalBed, clamp01(wCanal * 1.3));
      }

      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(terrainGeo, mats.terrainBase);
    terrainMesh.name = 'DesertOasisGround';
    terrainMesh.castShadow = false;
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // 生成连续波光半透明水渠水面与河畔芦草护岸细节
    if (canalCells.length > 0) {
      const waterPositions = [];
      const waterUvs = [];
      const waterIndices = [];
      let vCursor = 0;
      const waterY = -0.09;

      const bankDecor = new THREE.Group();
      bankDecor.name = 'CanalBankDetails';

      for (const { gx, gz } of canalCells) {
        const center = gridToWorld(gx, gz);
        // 略向外延展 0.24 以嵌入斜坡河岸，杜绝水面缝隙
        const halfTile = TILE_SIZE * 0.5 + 0.24;
        const x0 = center.x - halfTile;
        const x1 = center.x + halfTile;
        const z0 = center.z - halfTile;
        const z1 = center.z + halfTile;

        waterPositions.push(x0, waterY, z0, x1, waterY, z0, x0, waterY, z1, x1, waterY, z1);
        const u0 = (x0 + HALF_WORLD) * 0.25;
        const u1 = (x1 + HALF_WORLD) * 0.25;
        const v0 = (z0 + HALF_WORLD) * 0.25;
        const v1 = (z1 + HALF_WORLD) * 0.25;
        waterUvs.push(u0, v0, u1, v0, u0, v1, u1, v1);
        waterIndices.push(
          vCursor,
          vCursor + 2,
          vCursor + 1,
          vCursor + 1,
          vCursor + 2,
          vCursor + 3
        );
        vCursor += 4;

        // 河岸非水渠侧点缀细碎水草芦苇与护岸鹅卵石
        const rng = makeRng(gx * 73 + gz * 139 + 19);
        const neighbors = [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0]
        ];
        for (const [dx, dz] of neighbors) {
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx >= 0 && nx < GRID_SIZE && nz >= 0 && nz < GRID_SIZE) {
            if (!isCellCanal(getCell(nx, nz)) && rng() > 0.42) {
              const reed = new THREE.Mesh(
                new THREE.ConeGeometry(0.11 + rng() * 0.06, 0.28 + rng() * 0.16, 5),
                mats.reedGrass ||
                  (mats.reedGrass = new THREE.MeshStandardMaterial({
                    color: PALETTE.foliageOlive,
                    roughness: 0.88
                  }))
              );
              reed.position.set(
                center.x + dx * 0.86 + (rng() - 0.5) * 0.55,
                0.04,
                center.z + dz * 0.86 + (rng() - 0.5) * 0.55
              );
              reed.castShadow = true;
              reed.receiveShadow = true;
              bankDecor.add(reed);
            }
          }
        }
      }

      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
      waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(waterUvs, 2));
      waterGeo.setIndex(waterIndices);
      waterGeo.computeVertexNormals();

      const waterMesh = new THREE.Mesh(waterGeo, mats.oasisWater);
      waterMesh.name = 'OasisCanalWater';
      waterMesh.userData.isWater = true;
      waterMesh.userData.noCastShadow = true;
      waterMesh.receiveShadow = true;
      group.add(waterMesh);
      group.add(bankDecor);
    }

    return group;
  }

  // ============================================================================
  // 3. 青石板古道与跨水渠古风木桥（木桩桥墩、横铺木板桥面、双侧木栏杆）
  // ============================================================================
  function createRoadMesh({ isBridge = false, mask = 0 } = {}) {
    const group = new THREE.Group();
    const m = Number(mask) || 0;
    const hasN = (m & 1) !== 0;
    const hasE = (m & 2) !== 0;
    const hasS = (m & 4) !== 0;
    const hasW = (m & 8) !== 0;

    if (isBridge) {
      group.name = 'AncientTimberBridge';
      // 判断桥面通行走向：若东西连通为主则沿 X 铺桥，否则沿 Z（南北）跨渠
      const ewScore = (hasE ? 1 : 0) + (hasW ? 1 : 0);
      const nsScore = (hasN ? 1 : 0) + (hasS ? 1 : 0);
      const alongX = ewScore > nsScore;

      const bridgeGroup = new THREE.Group();
      // 默认在局部沿 Z（南北跨渠，栏杆在左右 ±X）；若沿 X 通行则旋转 90°
      if (alongX) {
        bridgeGroup.rotation.y = Math.PI * 0.5;
      }

      const openFront = alongX ? hasE : hasS;
      const openBack = alongX ? hasW : hasN;
      const railLeft = alongX ? !hasN : !hasW;
      const railRight = alongX ? !hasS : !hasE;

      // 4 根深入渠底的圆木桥桩与横向托梁
      for (const sx of [-0.66, 0.66]) {
        for (const sz of [-0.58, 0.58]) {
          const pile = new THREE.Mesh(
            new THREE.CylinderGeometry(0.085, 0.095, 0.78, 8),
            mats.timberDark
          );
          pile.position.set(sx, -0.22, sz);
          bridgeGroup.add(pile);
        }
      }
      for (const sz of [-0.58, 0.58]) {
        const crossBeam = new THREE.Mesh(
          new THREE.BoxGeometry(1.56, 0.11, 0.13),
          mats.timberDark
        );
        crossBeam.position.set(0, 0.12, sz);
        bridgeGroup.add(crossBeam);
      }

      // 两侧纵梁（带微拱弧度）
      for (const sx of [-0.62, 0, 0.62]) {
        const stringer = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.1, 1.96),
          mats.timberDark
        );
        stringer.position.set(sx, 0.17, 0);
        bridgeGroup.add(stringer);
      }

      // 9 块独立横铺原木桥面板（带自然木缝与微高低做旧，还原参考图右下角小木桥）
      const plankCount = 9;
      for (let i = 0; i < plankCount; i++) {
        const t = i / (plankCount - 1); // 0..1
        const pz = lerp(-0.88, 0.88, t);
        const archY = 0.22 + Math.sin(t * Math.PI) * 0.055;
        const jitter = ((i * 37) % 5) * 0.004;
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(1.64, 0.055, 0.175),
          i % 3 === 0 ? mats.timberDark : mats.timberWarm
        );
        plank.position.set(0, archY + jitter, pz);
        bridgeGroup.add(plank);
      }

      // 桥头青石引道踏石
      for (const [sz, isJoined] of [
        [-0.96, openBack],
        [0.96, openFront]
      ]) {
        if (!isJoined) {
          const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 0.24), mats.stoneRoad);
          ramp.position.set(0, 0.09, sz);
          ramp.rotation.x = sz > 0 ? 0.24 : -0.24;
          bridgeGroup.add(ramp);
        }
      }

      // 双侧古朴木栏杆（立柱 + 上下双横阑）
      const buildRailing = (sideX) => {
        for (const pz of [-0.82, 0, 0.82]) {
          const archY = 0.22 + Math.cos((pz / 0.9) * Math.PI * 0.5) * 0.05;
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.095, 0.52, 0.095),
            mats.timberDark
          );
          post.position.set(sideX, archY + 0.26, pz);
          bridgeGroup.add(post);

          const postCap = new THREE.Mesh(
            new THREE.BoxGeometry(0.125, 0.05, 0.125),
            mats.timberWarm
          );
          postCap.position.set(sideX, archY + 0.53, pz);
          bridgeGroup.add(postCap);
        }

        const topRail = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, 0.065, 1.84),
          mats.timberWarm
        );
        topRail.position.set(sideX, 0.69, 0);
        bridgeGroup.add(topRail);

        const midRail = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.05, 1.76),
          mats.timberDark
        );
        midRail.position.set(sideX, 0.48, 0);
        bridgeGroup.add(midRail);
      };

      if (railLeft) buildRailing(-0.76);
      if (railRight) buildRailing(0.76);

      group.add(bridgeGroup);
      return applyShadows(group);
    }

    // 普通积沙磨损青石板古道
    group.name = 'BluestoneRoad';
    const baseHeight = 0.055;

    // 路心主石板层
    const centerSlab = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, baseHeight, 1.62),
      mats.stoneRoad
    );
    centerSlab.position.y = baseHeight * 0.5;
    group.add(centerSlab);

    // 四个方向连通延展或边缘积沙路缘石
    const dirs = [
      { connected: hasN, dx: 0, dz: -0.9, w: 1.58, d: 0.22 },
      { connected: hasS, dx: 0, dz: 0.9, w: 1.58, d: 0.22 },
      { connected: hasE, dx: 0.9, dz: 0, w: 0.22, d: 1.58 },
      { connected: hasW, dx: -0.9, dz: 0, w: 0.22, d: 1.58 }
    ];

    for (const d of dirs) {
      if (d.connected) {
        const ext = new THREE.Mesh(
          new THREE.BoxGeometry(d.w, baseHeight, d.d),
          mats.stoneRoad
        );
        ext.position.set(d.dx, baseHeight * 0.5, d.dz);
        group.add(ext);
      } else {
        // 未连通侧做错落青石路牙与风积漫沙斜坡
        const sandDrift = new THREE.Mesh(
          new THREE.BoxGeometry(d.w * 0.92, 0.032, d.d * 1.15),
          mats.sandEdge
        );
        sandDrift.position.set(d.dx * 0.94, 0.016, d.dz * 0.94);
        group.add(sandDrift);
      }
    }

    // 表面微凸立体独立大青石块（打破纯平面感，斜阳下投出细腻石缝微阴影）
    const reliefSpecs = [
      { x: -0.38, z: -0.34, w: 0.54, d: 0.44, h: 0.018 },
      { x: 0.34, z: -0.26, w: 0.48, d: 0.52, h: 0.022 },
      { x: -0.26, z: 0.36, w: 0.58, d: 0.42, h: 0.02 },
      { x: 0.38, z: 0.38, w: 0.46, d: 0.44, h: 0.016 }
    ];
    for (const s of reliefSpecs) {
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(s.w, baseHeight + s.h, s.d),
        mats.stoneRoad
      );
      stone.position.set(s.x, (baseHeight + s.h) * 0.5, s.z);
      group.add(stone);
    }

    return applyShadows(group);
  }

  // ============================================================================
  // 4. 斑驳收分夯土城墙（内凹浅色抹灰墙芯、顶部双侧垛口、拐角厚重敌台、战旗与火把）
  // ============================================================================
  function createWallMesh({ mask = 0, hasFlag = false, hasTorch = false } = {}) {
    const group = new THREE.Group();
    group.name = 'RammedEarthWall';

    const m = Number(mask) || 0;
    const hasN = (m & 1) !== 0;
    const hasE = (m & 2) !== 0;
    const hasS = (m & 4) !== 0;
    const hasW = (m & 8) !== 0;

    const isStraightNS = m === 5; // N + S
    const isStraightEW = m === 10; // E + W
    const isBastion = !isStraightNS && !isStraightEW;

    const wallH = 2.35;
    const baseThick = 1.46;
    const topThick = 1.22;

    // 铺筑单侧垛口排辅助函数
    const addMerlonRow = (length, fixedCoord, alongX, baseY, count = 3) => {
      const merlonW = Math.min(0.44, (length / count) * 0.68);
      const step = length / count;
      for (let i = 0; i < count; i++) {
        const offset = -length * 0.5 + step * (i + 0.5);
        const merlon = new THREE.Mesh(
          createTaperedBoxGeometry(
            alongX ? merlonW : 0.22,
            alongX ? 0.22 : merlonW,
            alongX ? merlonW * 0.92 : 0.18,
            alongX ? 0.18 : merlonW * 0.92,
            0.38
          ),
          mats.rammedEarth
        );
        if (alongX) {
          merlon.position.set(offset, baseY, fixedCoord);
        } else {
          merlon.position.set(fixedCoord, baseY, offset);
        }
        group.add(merlon);
      }
    };

    if (!isBastion) {
      // 标准直线城墙段：收分夯土立柱框 + 两侧内凹浅色剥落抹灰斑驳墙芯（100% 还原参考图城墙肌理！）
      const alongX = isStraightEW;
      const mainBody = new THREE.Mesh(
        createTaperedBoxGeometry(
          alongX ? 2.02 : baseThick,
          alongX ? baseThick : 2.02,
          alongX ? 2.02 : topThick,
          alongX ? topThick : 2.02,
          wallH
        ),
        mats.rammedEarth
      );
      group.add(mainBody);

      // 墙面两侧内凹浅色斑驳抹灰芯 + 上下夯土挑檐框与两端扶壁柱
      const recessSpan = 1.54;
      const recessH = 1.52;
      const coreThickBase = baseThick - 0.1;
      const coreThickTop = topThick - 0.08;

      // 让夯土边框凸出抹灰芯外侧：在格子交界处立夯土肋柱 + 顶部挑檐腰线，中央贴浅色剥落抹灰面
      const plasterPanel = new THREE.Mesh(
        createTaperedBoxGeometry(
          alongX ? recessSpan : baseThick + 0.03,
          alongX ? baseThick + 0.03 : recessSpan,
          alongX ? recessSpan : topThick + 0.03,
          alongX ? topThick + 0.03 : recessSpan,
          recessH
        ),
        mats.plasterCore
      );
      plasterPanel.position.y = 0.34;
      group.add(plasterPanel);

      // 底部收分夯土勒脚裙座 + 两侧夯土肋柱（形成参考图中四边围框的内凹斑驳抹灰墙芯结构！）
      const footSill = new THREE.Mesh(
        createTaperedBoxGeometry(
          alongX ? 2.02 : baseThick + 0.09,
          alongX ? baseThick + 0.09 : 2.02,
          alongX ? 2.02 : baseThick + 0.03,
          alongX ? baseThick + 0.03 : 2.02,
          0.36
        ),
        mats.rammedEarth
      );
      group.add(footSill);

      for (const endPos of [-0.88, 0.88]) {
        const pilaster = new THREE.Mesh(
          createTaperedBoxGeometry(
            alongX ? 0.26 : baseThick + 0.1,
            alongX ? baseThick + 0.1 : 0.26,
            alongX ? 0.24 : topThick + 0.08,
            alongX ? topThick + 0.08 : 0.24,
            wallH + 0.02
          ),
          mats.rammedEarth
        );
        if (alongX) {
          pilaster.position.x = endPos;
        } else {
          pilaster.position.z = endPos;
        }
        group.add(pilaster);
      }

      // 顶部挑檐腰线与青砖巡城马道
      const cornice = new THREE.Mesh(
        new THREE.BoxGeometry(
          alongX ? 2.02 : topThick + 0.12,
          0.14,
          alongX ? topThick + 0.12 : 2.02
        ),
        mats.rammedEarth
      );
      cornice.position.y = wallH - 0.07;
      group.add(cornice);

      const walkway = new THREE.Mesh(
        new THREE.BoxGeometry(
          alongX ? 2.02 : topThick - 0.24,
          0.05,
          alongX ? topThick - 0.24 : 2.02
        ),
        mats.stoneRoad
      );
      walkway.position.y = wallH + 0.01;
      group.add(walkway);

      // 双侧女墙垛口
      const edgeOffset = topThick * 0.5 - 0.08;
      addMerlonRow(1.96, -edgeOffset, alongX, wallH, 3);
      addMerlonRow(1.96, edgeOffset, alongX, wallH, 3);
    } else {
      // 拐角 / 尽头 / 丁字口 / 独立墩台：自动升起厚重收分角墩敌台
      const bastionH = 2.58;
      const bBase = 1.76;
      const bTop = 1.52;

      const bastion = new THREE.Mesh(
        createTaperedBoxGeometry(bBase, bBase, bTop, bTop, bastionH),
        mats.rammedEarth
      );
      group.add(bastion);

      const bastionSill = new THREE.Mesh(
        createTaperedBoxGeometry(bBase + 0.08, bBase + 0.08, bBase + 0.02, bBase + 0.02, 0.38),
        mats.rammedEarth
      );
      group.add(bastionSill);

      // 角墩未连接的外露立面镶嵌斑驳抹灰墙芯
      const plasterBlock = new THREE.Mesh(
        createTaperedBoxGeometry(bBase - 0.36, bBase + 0.03, bTop - 0.34, bTop + 0.03, 1.56),
        mats.plasterCore
      );
      plasterBlock.position.y = 0.38;
      if (!hasN || !hasS) group.add(plasterBlock);

      const plasterBlockEW = new THREE.Mesh(
        createTaperedBoxGeometry(bBase + 0.03, bBase - 0.36, bTop + 0.03, bTop - 0.34, 1.56),
        mats.plasterCore
      );
      plasterBlockEW.position.y = 0.38;
      if (!hasE || !hasW) group.add(plasterBlockEW);

      // 四角包边扶壁柱与顶部腰线
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cornerRib = new THREE.Mesh(
            createTaperedBoxGeometry(0.28, 0.28, 0.22, 0.22, bastionH + 0.02),
            mats.rammedEarth
          );
          cornerRib.position.set(sx * (bTop * 0.46), 0, sz * (bTop * 0.46));
          group.add(cornerRib);
        }
      }

      const capCornice = new THREE.Mesh(
        new THREE.BoxGeometry(bTop + 0.14, 0.14, bTop + 0.14),
        mats.rammedEarth
      );
      capCornice.position.y = bastionH - 0.06;
      group.add(capCornice);

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(bTop - 0.18, 0.06, bTop - 0.18),
        mats.stoneRoad
      );
      deck.position.y = bastionH + 0.01;
      group.add(deck);

      // 向已连通的四邻方向伸出衔接墙臂
      const armSpecs = [
        { active: hasN, dx: 0, dz: -0.78, alongX: false, merlonDir: -1 },
        { active: hasS, dx: 0, dz: 0.78, alongX: false, merlonDir: 1 },
        { active: hasE, dx: 0.78, dz: 0, alongX: true, merlonDir: 1 },
        { active: hasW, dx: -0.78, dz: 0, alongX: true, merlonDir: -1 }
      ];
      for (const arm of armSpecs) {
        if (arm.active) {
          const armMesh = new THREE.Mesh(
            createTaperedBoxGeometry(
              arm.alongX ? 0.52 : baseThick,
              arm.alongX ? baseThick : 0.52,
              arm.alongX ? 0.52 : topThick,
              arm.alongX ? topThick : 0.52,
              wallH
            ),
            mats.rammedEarth
          );
          armMesh.position.set(arm.dx, 0, arm.dz);
          group.add(armMesh);
        }
      }

      // 角墩顶部未开口侧围合女墙垛口
      const bEdge = bTop * 0.5 - 0.09;
      if (!hasN) addMerlonRow(bTop, -bEdge, true, bastionH, 3);
      if (!hasS) addMerlonRow(bTop, bEdge, true, bastionH, 3);
      if (!hasW) addMerlonRow(bTop, -bEdge, false, bastionH, 3);
      if (!hasE) addMerlonRow(bTop, bEdge, false, bastionH, 3);
    }

    // 挂载迎风飘扬的朱红战旗
    if (hasFlag) {
      const topY = isBastion ? 2.6 : wallH;
      const banner = buildWarBanner({
        poleHeight: 1.95,
        flagW: 0.92,
        flagH: 0.48,
        mats,
        bannerMat: mats.warBanner,
        animatedRegistry
      });
      banner.position.set(0.12, topY, 0.12);
      group.add(banner);
    }

    // 挂载铸铁火把壁灯（挂在外露墙面上，内外视角均可见暖橘火光）
    if (hasTorch) {
      const torchSides = [];
      if (!hasS) torchSides.push({ x: 0, z: isBastion ? 0.84 : 0.69, ry: 0 });
      if (!hasN) torchSides.push({ x: 0, z: isBastion ? -0.84 : -0.69, ry: Math.PI });
      if (torchSides.length === 0) {
        if (!hasE) torchSides.push({ x: isBastion ? 0.84 : 0.69, z: 0, ry: Math.PI * 0.5 });
        if (!hasW) torchSides.push({ x: isBastion ? -0.84 : -0.69, z: 0, ry: -Math.PI * 0.5 });
      }
      for (const side of torchSides) {
        const torch = buildWallTorch(mats, lightMats.wallTorch, animatedRegistry);
        torch.position.set(side.x, 1.56, side.z);
        torch.rotation.y = side.ry;
        group.add(torch);
      }
    }

    return applyShadows(group);
  }

  // ============================================================================
  // 5A. 灵魂地标：'gate' 飞檐关门楼 (3×1 -> rotation=0 时宽 6.0 沿 X，拱门沿 Z 贯通)
  // ============================================================================
  function buildGateTower() {
    const group = new THREE.Group();
    group.name = 'HexiGateTower';

    const deckH = 2.86;
    const archHalfW = 0.82;
    const archSpringY = 1.18;

    // 1. 城门洞内青石板过道地面
    const tunnelFloor = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.06, 2.02),
      mats.stoneRoad
    );
    tunnelFloor.position.y = 0.03;
    group.add(tunnelFloor);

    // 2. 左右两侧厚重收分夯土包砖城台墩（x in [-3.0, -0.82] 与 [0.82, 3.0]）
    const pierWBase = 2.18;
    const pierWTop = 2.06;
    for (const sx of [-1, 1]) {
      const pier = new THREE.Mesh(
        createTaperedBoxGeometry(pierWBase, 1.94, pierWTop, 1.72, deckH),
        mats.rammedEarth
      );
      pier.position.x = sx * (archHalfW + pierWBase * 0.5 - 0.02);
      group.add(pier);

      // 城台底部青石须弥座包边
      const stonePlinth = new THREE.Mesh(
        new THREE.BoxGeometry(pierWBase + 0.06, 0.28, 1.98),
        mats.cutStone
      );
      stonePlinth.position.set(pier.position.x, 0.14, 0);
      group.add(stonePlinth);

      // 正背面内凹浅色剥落抹灰墙芯（与两侧城墙肌理浑然一体！）
      const plasterInset = new THREE.Mesh(
        createTaperedBoxGeometry(1.36, 1.97, 1.28, 1.76, 1.76),
        mats.plasterCore
      );
      plasterInset.position.set(sx * 1.96, 0.44, 0);
      group.add(plasterInset);

      // 外侧收分夯土包角柱
      const outerButtress = new THREE.Mesh(
        createTaperedBoxGeometry(0.38, 1.98, 0.32, 1.78, deckH + 0.02),
        mats.rammedEarth
      );
      outerButtress.position.set(sx * 2.82, 0, 0);
      group.add(outerButtress);
    }

    // 3. 拱门上方过梁夯土桥体（y = 1.92 .. 2.86）
    const lintelBridge = new THREE.Mesh(
      createTaperedBoxGeometry(1.88, 1.82, 1.84, 1.72, deckH - 1.86),
      mats.rammedEarth
    );
    lintelBridge.position.y = 1.86;
    group.add(lintelBridge);

    // 4. 半圆石券拱形城门洞（放射楔形青石拱券 + 门洞内壁青石拱顶）
    const archSegments = 11;
    for (let i = 0; i < archSegments; i++) {
      const a0 = (i / archSegments) * Math.PI;
      const a1 = ((i + 1) / archSegments) * Math.PI;
      const amid = (a0 + a1) * 0.5;
      const rMid = archHalfW + 0.12;
      const vx = Math.cos(amid) * rMid;
      const vy = archSpringY + Math.sin(amid) * (archHalfW * 0.92);

      // 正反两面凸出的青石拱券石 (Voussoirs)
      for (const sz of [-0.9, 0.9]) {
        const voussoir = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.25, 0.18),
          mats.cutStone
        );
        voussoir.position.set(vx, vy, sz);
        voussoir.rotation.z = amid - Math.PI * 0.5;
        group.add(voussoir);
      }

      // 拱洞内部筒拱顶盖石
      const vaultPlank = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.12, 1.82),
        mats.rammedEarthDark
      );
      vaultPlank.position.set(
        Math.cos(amid) * (archHalfW + 0.04),
        archSpringY + Math.sin(amid) * (archHalfW * 0.88),
        0
      );
      vaultPlank.rotation.z = amid - Math.PI * 0.5;
      group.add(vaultPlank);
    }

    // 拱门两侧垂直青石门框柱
    for (const sx of [-1, 1]) {
      for (const sz of [-0.88, 0.88]) {
        const jamb = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, archSpringY + 0.06, 0.2),
          mats.cutStone
        );
        jamb.position.set(sx * (archHalfW + 0.07), (archSpringY + 0.06) * 0.5, sz);
        group.add(jamb);
      }
    }

    // 5. 微敞双扇铆钉木城门（向洞内敞开约 70°，留出宽阔丝路商队通道）
    for (const sx of [-1, 1]) {
      const doorPivot = new THREE.Group();
      doorPivot.position.set(sx * (archHalfW - 0.04), 0.04, 0.68);
      doorPivot.rotation.y = sx * 1.18;

      const leafW = 0.74;
      const leafH = 1.62;
      const doorLeaf = new THREE.Mesh(
        new THREE.BoxGeometry(leafW, leafH, 0.08),
        mats.timberDark
      );
      doorLeaf.position.set(-sx * (leafW * 0.5), leafH * 0.5, 0);
      doorPivot.add(doorLeaf);

      // 鎏金铜门钉排与铁箍条
      for (const ry of [0.35, 0.82, 1.28]) {
        const strap = new THREE.Mesh(
          new THREE.BoxGeometry(leafW * 0.94, 0.05, 0.095),
          mats.ironDark
        );
        strap.position.set(-sx * (leafW * 0.5), ry, 0);
        doorPivot.add(strap);

        for (let k = 0; k < 4; k++) {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 5), mats.goldTrim);
          stud.position.set(-sx * (0.12 + k * 0.17), ry + 0.11, 0.045);
          doorPivot.add(stud);
        }
      }
      group.add(doorPivot);
    }

    // 6. 黑底泥金「河西雄关」御赐牌匾 + 两侧铸铁火把壁灯（正反双面均完整呈现！）
    for (const [sz, ry] of [
      [0.9, 0],
      [-0.9, Math.PI]
    ]) {
      const plaqueHolder = new THREE.Group();
      plaqueHolder.position.set(0, 2.34, sz);
      plaqueHolder.rotation.y = ry;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.54, 0.1), mats.timberDark);
      frame.rotation.x = 0.08;
      plaqueHolder.add(frame);

      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.44), mats.plaqueGate);
      face.position.z = 0.056;
      face.rotation.x = 0.08;
      plaqueHolder.add(face);
      group.add(plaqueHolder);

      // 拱门两侧壁灯火把（精准复刻参考图拱门左右两盏暖灯！）
      for (const sx of [-1.22, 1.22]) {
        const torch = buildWallTorch(mats, lightMats.wallTorch, animatedRegistry);
        torch.position.set(sx, 1.62, sz * 0.98);
        torch.rotation.y = ry;
        group.add(torch);
      }
    }

    // 7. 城台顶部挑檐腰线、青砖平台与环绕女墙垛口
    const topCornice = new THREE.Mesh(
      new THREE.BoxGeometry(6.04, 0.16, 1.86),
      mats.rammedEarth
    );
    topCornice.position.y = deckH - 0.08;
    group.add(topCornice);

    const topDeck = new THREE.Mesh(
      new THREE.BoxGeometry(5.86, 0.06, 1.68),
      mats.stoneRoad
    );
    topDeck.position.y = deckH + 0.02;
    group.add(topDeck);

    // 城台前后边缘成排垛口
    const merlonCount = 9;
    for (let i = 0; i < merlonCount; i++) {
      const mx = -2.65 + (i / (merlonCount - 1)) * 5.3;
      for (const sz of [-0.78, 0.78]) {
        const merlon = new THREE.Mesh(
          createTaperedBoxGeometry(0.4, 0.2, 0.36, 0.16, 0.36),
          mats.rammedEarth
        );
        merlon.position.set(mx, deckH, sz);
        group.add(merlon);
      }
    }

    // 8. 上部重檐歇山飞檐大城楼（朱红明柱、雕花木栏、夜光木格门窗、斗拱、深青灰筒瓦大屋顶与四角垂灯）
    const hallBaseY = deckH + 0.05;
    const hallW = 3.85;
    const hallD = 1.32;
    const hallH = 1.32;

    // 城楼木台基
    const hallPlinth = new THREE.Mesh(
      new THREE.BoxGeometry(hallW + 0.28, 0.16, hallD + 0.24),
      mats.cutStone
    );
    hallPlinth.position.y = hallBaseY + 0.08;
    group.add(hallPlinth);

    const colBottomY = hallBaseY + 0.16;
    // 内芯木构墙体与透光格扇窗
    const hallCore = new THREE.Mesh(
      new THREE.BoxGeometry(hallW - 0.52, hallH - 0.06, hallD - 0.38),
      mats.timberDark
    );
    hallCore.position.y = colBottomY + (hallH - 0.06) * 0.5;
    group.add(hallCore);

    // 前后三开间夜光木格窗
    for (const wx of [-0.96, 0, 0.96]) {
      for (const sz of [-(hallD - 0.36) * 0.5, (hallD - 0.36) * 0.5]) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.68, 0.72),
          lightMats.alwaysLantern
        );
        win.position.set(wx, colBottomY + 0.66, sz + (sz > 0 ? 0.01 : -0.01));
        if (sz < 0) win.rotation.y = Math.PI;
        win.userData.noCastShadow = true;
        group.add(win);

        // 窗格竖棂条
        for (const barX of [-0.16, 0.16]) {
          const mullion = new THREE.Mesh(
            new THREE.BoxGeometry(0.035, 0.74, 0.04),
            mats.timberDark
          );
          mullion.position.set(wx + barX, colBottomY + 0.66, sz);
          group.add(mullion);
        }
      }
    }

    // 10 根朱漆大明柱与回廊朱红木护栏
    const colXs = [-1.78, -0.92, 0, 0.92, 1.78];
    const colZs = [-hallD * 0.5 + 0.06, hallD * 0.5 - 0.06];
    for (const cx of colXs) {
      for (const cz of colZs) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.085, hallH, 10),
          mats.vermilionPillar
        );
        pillar.position.set(cx, colBottomY + hallH * 0.5, cz);
        group.add(pillar);

        // 柱顶斗拱挑托
        const dougong = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.16, 0.28),
          mats.timberDark
        );
        dougong.position.set(cx, colBottomY + hallH - 0.04, cz);
        group.add(dougong);
      }
    }

    // 朱红雕花护栏
    for (const cz of colZs) {
      const railTop = new THREE.Mesh(
        new THREE.BoxGeometry(hallW, 0.06, 0.06),
        mats.vermilionPillar
      );
      railTop.position.set(0, colBottomY + 0.36, cz);
      group.add(railTop);

      const railPanel = new THREE.Mesh(
        new THREE.BoxGeometry(hallW - 0.16, 0.24, 0.035),
        mats.timberWarm
      );
      railPanel.position.set(0, colBottomY + 0.18, cz);
      group.add(railPanel);
    }

    // 檐下额枋垫板
    const eaveBeam = new THREE.Mesh(
      new THREE.BoxGeometry(hallW + 0.2, 0.16, hallD + 0.16),
      mats.timberDark
    );
    eaveBeam.position.y = colBottomY + hallH + 0.04;
    group.add(eaveBeam);

    // 深青灰筒瓦歇山飞檐大屋顶 + 四角暖橘垂灯！
    const mainRoof = buildChineseRoofGroup({
      width: 5.25,
      depth: 2.68,
      height: 1.24,
      style: 'xieshan',
      flare: 0.24,
      mats,
      hangingLanternMat: lightMats.alwaysLantern
    });
    mainRoof.position.y = colBottomY + hallH + 0.08;
    group.add(mainRoof);

    return applyShadows(group);
  }

  // ============================================================================
  // 5B. 'market' 胡汉商肆 (2×2 -> 4.0×4.0)：双层木骨白墙青瓦商铺 + 醒目靛蓝斜撑布棚 + 货物串灯
  // ============================================================================
  function buildMarketBuilding() {
    const group = new THREE.Group();
    group.name = 'SilkRoadMarket';

    // 青石街肆院坪地基
    const yard = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.07, 3.88), mats.stoneRoad);
    yard.position.y = 0.035;
    group.add(yard);

    // 后侧双层木骨白墙主商楼 (x in [-1.75, 1.75], z in [-1.68, 0.25])
    const shopW = 3.32;
    const shopD = 1.78;
    const shopZ = -0.72;

    // 一层白墙木骨与开敞柜台
    const f1H = 1.22;
    const f1Body = new THREE.Mesh(
      new THREE.BoxGeometry(shopW, f1H, shopD),
      mats.whiteWall
    );
    f1Body.position.set(0, 0.07 + f1H * 0.5, shopZ);
    group.add(f1Body);

    // 木骨立柱框架（还原参考图白墙黑褐木骨交梁）
    for (const px of [-1.62, -0.54, 0.54, 1.62]) {
      for (const pz of [shopZ - shopD * 0.5, shopZ + shopD * 0.5]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 2.32, 0.11),
          mats.timberDark
        );
        post.position.set(px, 0.07 + 1.16, pz);
        group.add(post);
      }
    }

    // 一二层间挑出木腰檐与外廊木栏
    const beltBeam = new THREE.Mesh(
      new THREE.BoxGeometry(shopW + 0.18, 0.12, shopD + 0.34),
      mats.timberDark
    );
    beltBeam.position.set(0, 0.07 + f1H, shopZ + 0.08);
    group.add(beltBeam);

    // 二层木构阁楼与木雕花格窗
    const f2H = 1.06;
    const f2Body = new THREE.Mesh(
      new THREE.BoxGeometry(shopW - 0.12, f2H, shopD - 0.12),
      mats.whiteWall
    );
    f2Body.position.set(0, 0.07 + f1H + f2H * 0.5, shopZ);
    group.add(f2Body);

    // 二层前廊雕花木栏杆与商铺亮窗
    const galleryRail = new THREE.Mesh(
      new THREE.BoxGeometry(shopW + 0.06, 0.34, 0.06),
      mats.timberWarm
    );
    galleryRail.position.set(0, 0.07 + f1H + 0.2, shopZ + shopD * 0.5 + 0.18);
    group.add(galleryRail);

    for (const wx of [-1.05, 0, 1.05]) {
      const shopWin = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.58),
        lightMats.commerceLantern
      );
      shopWin.position.set(wx, 0.07 + f1H + 0.56, shopZ + shopD * 0.5 - 0.04);
      shopWin.userData.noCastShadow = true;
      group.add(shopWin);
    }

    // 主楼深青灰筒瓦双坡悬山飞檐顶
    const mainRoof = buildChineseRoofGroup({
      width: shopW + 0.54,
      depth: shopD + 0.72,
      height: 0.92,
      style: 'gable',
      flare: 0.16,
      mats
    });
    mainRoof.position.set(0, 0.07 + f1H + f2H, shopZ);
    group.add(mainRoof);

    // 标志性醒目「靛蓝斜撑粗布棚」（高度还原参考图城墙下靛蓝商肆布棚！）
    const awningW = 3.18;
    const awningD = 1.48;
    const awningGeo = new THREE.PlaneGeometry(awningW, awningD, 12, 4);
    const aPos = awningGeo.attributes.position;
    for (let i = 0; i < aPos.count; i++) {
      const u = aPos.getX(i) / awningW;
      const v = aPos.getY(i) / awningD + 0.5; // 0(外檐)..1(靠墙)
      // 自然重力微垂弧度与竹竿搭接波浪纹
      const sag = -Math.sin(v * Math.PI) * 0.07 + Math.cos(u * Math.PI * 6) * 0.018;
      aPos.setZ(i, sag);
    }
    awningGeo.computeVertexNormals();

    const awningGroup = new THREE.Group();
    awningGroup.position.set(0, 1.32, shopZ + shopD * 0.5 + 0.62);
    awningGroup.rotation.x = -Math.PI * 0.5 + 0.34;

    const awningCloth = new THREE.Mesh(awningGeo, mats.indigoAwning);
    awningGroup.add(awningCloth);
    group.add(awningGroup);

    // 布棚前沿垂帘幔边
    const valance = new THREE.Mesh(
      new THREE.BoxGeometry(awningW, 0.18, 0.03),
      mats.indigoAwning
    );
    valance.position.set(0, 1.02, shopZ + shopD * 0.5 + 1.28);
    group.add(valance);

    // 支撑布棚的斜撑细木柱
    for (const px of [-1.46, 0, 1.46]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.048, 1.06, 6),
        mats.timberWarm
      );
      pole.position.set(px, 0.58, shopZ + shopD * 0.5 + 1.24);
      group.add(pole);
    }

    // 棚下商货陈设：木柜台、西域香料敞口麻袋（姜黄/朱红香料堆）、红褐陶瓮、木货箱
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.52, 0.46),
      mats.timberWarm
    );
    counter.position.set(-0.55, 0.33, 0.52);
    group.add(counter);

    const spiceColors = [0xdba034, 0xc2462b, 0x8f9a46];
    for (let i = 0; i < 3; i++) {
      const basket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.15, 0.24, 8),
        mats.burlap
      );
      basket.position.set(0.62 + i * 0.42, 0.19, 0.68 + (i % 2) * 0.28);
      group.add(basket);

      const spiceMound = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.14, 8),
        new THREE.MeshStandardMaterial({ color: spiceColors[i], roughness: 0.9 })
      );
      spiceMound.position.set(basket.position.x, 0.35, basket.position.z);
      group.add(spiceMound);
    }

    for (const [jx, jz, sc] of [
      [-1.56, 1.18, 1.05],
      [-1.25, 1.36, 0.85],
      [1.52, 1.32, 1.1]
    ]) {
      const jar = buildTerracottaJar(mats, sc);
      jar.position.set(jx, 0.07, jz);
      group.add(jar);
    }

    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.44), mats.timberDark);
    crate.position.set(-0.98, 0.28, 1.35);
    crate.rotation.y = 0.25;
    group.add(crate);

    // 檐下夜市暖橘串灯（开放灯火夜市时璀璨夺目）
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const lx = lerp(-1.38, 1.38, t);
      const sagY = 1.06 - Math.sin(t * Math.PI) * 0.08;
      const lantern = buildHangingLantern(mats, lightMats.commerceLantern, 0.78);
      lantern.position.set(lx, sagY, shopZ + shopD * 0.5 + 1.25);
      group.add(lantern);
    }

    return applyShadows(group);
  }

  // ============================================================================
  // 5C. 'inn' 丝路客栈 (2×2 -> 4.0×4.0)：二楼木栏挑台、迎风酒旗、拴驼木桩、露天茶席
  // ============================================================================
  function buildInnBuilding() {
    const group = new THREE.Group();
    group.name = 'SilkRoadInn';

    const yard = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.07, 3.88), mats.stoneRoad);
    yard.position.y = 0.035;
    group.add(yard);

    // L 型主酒楼（西翼双层飞檐楼 + 北翼单层耳房厨房）
    const mainW = 2.25;
    const mainD = 3.15;
    const mainX = -0.68;
    const mainZ = -0.18;

    const f1 = new THREE.Mesh(new THREE.BoxGeometry(mainW, 1.24, mainD), mats.whiteWall);
    f1.position.set(mainX, 0.07 + 0.62, mainZ);
    group.add(f1);

    const f2 = new THREE.Mesh(
      new THREE.BoxGeometry(mainW + 0.14, 1.08, mainD - 0.18),
      mats.timberDark
    );
    f2.position.set(mainX + 0.08, 0.07 + 1.24 + 0.54, mainZ);
    group.add(f2);

    // 二楼临院挑出木雕栏杆露台
    const balconyFloor = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.1, mainD - 0.1),
      mats.timberWarm
    );
    balconyFloor.position.set(mainX + mainW * 0.5 + 0.24, 1.31, mainZ);
    group.add(balconyFloor);

    const balconyRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.36, mainD - 0.14),
      mats.timberWarm
    );
    balconyRail.position.set(mainX + mainW * 0.5 + 0.48, 1.52, mainZ);
    group.add(balconyRail);

    // 二楼暖灯亮窗
    for (const wz of [-0.88, 0, 0.88]) {
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 0.62),
        lightMats.commerceLantern
      );
      win.rotation.y = Math.PI * 0.5;
      win.position.set(mainX + mainW * 0.5 + 0.16, 1.86, mainZ + wz);
      win.userData.noCastShadow = true;
      group.add(win);
    }

    // 主楼歇山飞檐青瓦顶（旋转 90° 使长脊沿南北向）
    const innRoof = buildChineseRoofGroup({
      width: mainD + 0.58,
      depth: mainW + 0.82,
      height: 0.98,
      style: 'xieshan',
      flare: 0.18,
      mats,
      hangingLanternMat: lightMats.commerceLantern
    });
    innRoof.rotation.y = Math.PI * 0.5;
    innRoof.position.set(mainX + 0.1, 0.07 + 2.32, mainZ);
    group.add(innRoof);

    // 东北侧单层青瓦茶灶厢房
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.18, 1.36), mats.whiteWall);
    wing.position.set(1.06, 0.07 + 0.59, -1.04);
    group.add(wing);

    const wingRoof = buildChineseRoofGroup({
      width: 1.72,
      depth: 1.66,
      height: 0.56,
      style: 'gable',
      flare: 0.1,
      mats
    });
    wingRoof.position.set(1.06, 0.07 + 1.18, -1.04);
    group.add(wingRoof);

    // 客栈门前高挑迎风酒旗（金黄酒幌）
    const winePole = buildWarBanner({
      poleHeight: 2.85,
      flagW: 0.78,
      flagH: 0.42,
      mats,
      bannerMat: mats.wineBanner,
      animatedRegistry
    });
    winePole.position.set(1.52, 0.07, 1.46);
    group.add(winePole);

    // 露天茶席（八仙方桌、四条长凳、酒坛）
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.62), mats.timberWarm);
    table.position.set(1.05, 0.24, 0.28);
    group.add(table);
    for (const [bx, bz] of [
      [1.05, -0.18],
      [1.05, 0.74],
      [0.58, 0.28],
      [1.52, 0.28]
    ]) {
      const stool = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), mats.timberDark);
      stool.position.set(bx, 0.17, bz);
      group.add(stool);
    }

    // 拴驼木桩与石饮水槽
    const hitchPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 0.76, 7),
      mats.timberDark
    );
    hitchPost.position.set(0.72, 0.45, 1.48);
    group.add(hitchPost);

    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.34), mats.cutStone);
    trough.position.set(1.16, 0.2, 1.52);
    group.add(trough);

    const troughWater = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.22),
      mats.oasisWater
    );
    troughWater.rotation.x = -Math.PI * 0.5;
    troughWater.position.set(1.16, 0.34, 1.52);
    troughWater.userData.noCastShadow = true;
    group.add(troughWater);

    return applyShadows(group);
  }

  // ============================================================================
  // 5D. 'yamen' 县衙官署 (3×2 -> 6.0×4.0)：青瓦正堂、朱漆明柱、黑底金字「常平官署」、登闻鼓、牌坊与秋树
  // ============================================================================
  function buildYamenBuilding() {
    const group = new THREE.Group();
    group.name = 'CountyYamen';

    // 官署全院青石台坪
    const baseCourt = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.08, 3.88), mats.stoneRoad);
    baseCourt.position.y = 0.04;
    group.add(baseCourt);

    // 四周围合矮院墙（后墙及左右山墙，正南开八字仪门）
    const wallMat = mats.whiteWall;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.76, 0.92, 0.16), wallMat);
    backWall.position.set(0, 0.54, -1.86);
    group.add(backWall);

    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 3.68), wallMat);
      sideWall.position.set(sx * 2.84, 0.54, 0);
      group.add(sideWall);

      const sideWallCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.08, 3.74),
        mats.slateRoof
      );
      sideWallCap.position.set(sx * 2.84, 1.02, 0);
      group.add(sideWallCap);

      const frontHalf = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.92, 0.16), wallMat);
      frontHalf.position.set(sx * 1.96, 0.54, 1.84);
      group.add(frontHalf);
    }

    // 1. 北侧威严升堂正堂（坐北朝南，z = -0.82）
    const hallZ = -0.82;
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.34, 1.72), mats.cutStone);
    terrace.position.set(0, 0.24, hallZ);
    group.add(terrace);

    // 正堂中央御路踏跺石阶
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 0.11, 0.22),
        mats.cutStone
      );
      step.position.set(0, 0.12 + s * 0.1, hallZ + 0.92 - s * 0.12);
      group.add(step);
    }

    const hallW = 3.46;
    const hallD = 1.38;
    const hallH = 1.46;
    const hallBaseY = 0.41;

    const hallBody = new THREE.Mesh(
      new THREE.BoxGeometry(hallW - 0.32, hallH, hallD - 0.26),
      mats.whiteWall
    );
    hallBody.position.set(0, hallBaseY + hallH * 0.5, hallZ);
    group.add(hallBody);

    // 正堂朱红大明柱与公堂暖光格扇门
    for (const cx of [-1.58, -0.78, 0.78, 1.58]) {
      for (const cz of [hallZ - hallD * 0.5 + 0.04, hallZ + hallD * 0.5 - 0.04]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.085, hallH, 10),
          mats.vermilionPillar
        );
        col.position.set(cx, hallBaseY + hallH * 0.5, cz);
        group.add(col);
      }
    }

    const hallDoorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 0.96),
      lightMats.alwaysLantern
    );
    hallDoorGlow.position.set(0, hallBaseY + 0.56, hallZ + (hallD - 0.24) * 0.5 + 0.01);
    hallDoorGlow.userData.noCastShadow = true;
    group.add(hallDoorGlow);

    // 正堂檐下黑底泥金「常平官署」大匾
    const yamenPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.42, 0.08),
      mats.plaqueYamen
    );
    yamenPlaque.position.set(0, hallBaseY + hallH - 0.16, hallZ + hallD * 0.5 + 0.06);
    yamenPlaque.rotation.x = 0.08;
    group.add(yamenPlaque);

    const hallRoof = buildChineseRoofGroup({
      width: 4.18,
      depth: 2.08,
      height: 1.08,
      style: 'xieshan',
      flare: 0.2,
      mats,
      hangingLanternMat: lightMats.alwaysLantern
    });
    hallRoof.position.set(0, hallBaseY + hallH, hallZ);
    group.add(hallRoof);

    // 2. 东西六房典吏厢房 (x = ±2.22, z = 0.35)
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.08, 1.68), mats.whiteWall);
      wing.position.set(sx * 2.18, 0.08 + 0.54, 0.38);
      group.add(wing);

      const wingRoof = buildChineseRoofGroup({
        width: 1.92,
        depth: 1.22,
        height: 0.52,
        style: 'gable',
        flare: 0.1,
        mats
      });
      wingRoof.rotation.y = Math.PI * 0.5;
      wingRoof.position.set(sx * 2.18, 0.08 + 1.08, 0.38);
      group.add(wingRoof);
    }

    // 3. 正南仪门牌坊门楼 (z = 1.82)
    for (const sx of [-0.82, 0.82]) {
      const gatePost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.085, 1.56, 8),
        mats.vermilionPillar
      );
      gatePost.position.set(sx, 0.08 + 0.78, 1.82);
      group.add(gatePost);
    }
    const paifangRoof = buildChineseRoofGroup({
      width: 2.24,
      depth: 0.86,
      height: 0.56,
      style: 'xieshan',
      flare: 0.14,
      mats,
      hangingLanternMat: lightMats.alwaysLantern
    });
    paifangRoof.position.set(0, 0.08 + 1.54, 1.82);
    group.add(paifangRoof);

    // 4. 院前朱漆「登闻鼓」鼓架与古胡杨秋树
    const drumStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.56, 0.34),
      mats.vermilionPillar
    );
    drumStand.position.set(-1.26, 0.36, 1.28);
    group.add(drumStand);

    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0xe6d2a8, roughness: 0.7 })
    );
    drum.rotation.x = Math.PI * 0.5;
    drum.position.set(-1.26, 0.62, 1.28);
    group.add(drum);

    // 庭院金秋胡杨树点缀
    const courtyardTree = createSceneryProp('poplar', 88);
    courtyardTree.scale.setScalar(0.76);
    courtyardTree.position.set(1.32, 0.08, 0.92);
    group.add(courtyardTree);

    return applyShadows(group);
  }

  // ============================================================================
  // 5E. 'granary' 常平粮仓 (2×2 -> 4.0×4.0)：厚重平顶土坯仓房 + 屋顶成排红褐陶罐 + 气楼坡顶仓廒
  // ============================================================================
  function buildGranaryBuilding() {
    const group = new THREE.Group();
    group.name = 'EverNormalGranary';

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.08, 3.86), mats.rammedEarthDark);
    base.position.y = 0.04;
    group.add(base);

    // 左侧：参考图左上角同款「厚重收分平顶土坯晒台大仓」
    const vaultW = 2.08;
    const vaultD = 2.36;
    const vaultH = 1.62;
    const vx = -0.78;
    const vz = -0.46;

    const adobeVault = new THREE.Mesh(
      createTaperedBoxGeometry(vaultW, vaultD, vaultW - 0.16, vaultD - 0.16, vaultH),
      mats.adobeWall
    );
    adobeVault.position.set(vx, 0.08, vz);
    group.add(adobeVault);

    // 西北土屋标志性出头圆木檩条排
    for (let i = -3; i <= 3; i++) {
      const joist = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, vaultW + 0.18, 6),
        mats.timberDark
      );
      joist.rotation.z = Math.PI * 0.5;
      joist.position.set(vx, 0.08 + vaultH - 0.22, vz + i * 0.3);
      group.add(joist);
    }

    // 平顶四周矮女儿墙围边（形成内凹晒台屋顶，复刻参考图左上角！）
    const rimW = vaultW - 0.14;
    const rimD = vaultD - 0.14;
    const rimY = 0.08 + vaultH + 0.09;
    for (const sz of [-1, 1]) {
      const rFB = new THREE.Mesh(new THREE.BoxGeometry(rimW, 0.18, 0.14), mats.adobeWall);
      rFB.position.set(vx, rimY, vz + sz * (rimD * 0.5 - 0.07));
      group.add(rFB);
    }
    for (const sx of [-1, 1]) {
      const rLR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, rimD), mats.adobeWall);
      rLR.position.set(vx + sx * (rimW * 0.5 - 0.07), rimY, vz);
      group.add(rLR);
    }

    // 平顶晒台上成排陈列的 8 只红褐大肚储粮陶罐！（致敬参考图左上角神级细节）
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const jar = buildTerracottaJar(mats, 0.92 + ((row + col) % 2) * 0.12);
        jar.position.set(
          vx - 0.56 + col * 0.37,
          0.08 + vaultH,
          vz - 0.36 + row * 0.52
        );
        group.add(jar);
      }
    }

    // 登顶木梯
    const ladder = new THREE.Group();
    for (const lx of [-0.14, 0.14]) {
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 1.82, 5),
        mats.timberWarm
      );
      rail.position.x = lx;
      ladder.add(rail);
    }
    for (let r = 0; r < 6; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.025), mats.timberWarm);
      rung.position.y = -0.68 + r * 0.27;
      ladder.add(rung);
    }
    ladder.position.set(vx - 0.36, 0.96, vz + vaultD * 0.5 + 0.1);
    ladder.rotation.x = -0.18;
    group.add(ladder);

    // 右侧：带通风气楼的青瓦坡顶仓廒
    const hallX = 0.98;
    const hallZ = -0.32;
    const barn = new THREE.Mesh(
      createTaperedBoxGeometry(1.52, 2.58, 1.42, 2.48, 1.38),
      mats.adobeWall
    );
    barn.position.set(hallX, 0.08, hallZ);
    group.add(barn);

    const barnRoof = buildChineseRoofGroup({
      width: 2.86,
      depth: 1.86,
      height: 0.72,
      style: 'gable',
      flare: 0.12,
      mats
    });
    barnRoof.rotation.y = Math.PI * 0.5;
    barnRoof.position.set(hallX, 0.08 + 1.38, hallZ);
    group.add(barnRoof);

    // 屋脊通风小气楼
    const ventClerestory = buildChineseRoofGroup({
      width: 1.32,
      depth: 0.72,
      height: 0.32,
      style: 'gable',
      flare: 0.06,
      mats
    });
    ventClerestory.rotation.y = Math.PI * 0.5;
    ventClerestory.position.set(hallX, 0.08 + 2.08, hallZ);
    group.add(ventClerestory);

    // 前坪圆形竹编大粮囤与成摞麻袋堆
    const siloBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.48, 0.88, 12),
      mats.burlap
    );
    siloBody.position.set(-1.12, 0.52, 1.24);
    group.add(siloBody);

    const siloCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.58, 0.44, 12),
      new THREE.MeshStandardMaterial({ color: 0xc29b58, roughness: 0.92 })
    );
    siloCone.position.set(-1.12, 1.16, 1.24);
    group.add(siloCone);

    const sackCoords = [
      [0.18, 0.08, 1.18],
      [0.54, 0.08, 1.22],
      [0.36, 0.25, 1.2],
      [0.92, 0.08, 1.34],
      [1.26, 0.08, 1.28]
    ];
    for (const [sx, sy, sz] of sackCoords) {
      const sack = buildGrainSack(mats, 1.05);
      sack.position.set(sx, sy, sz);
      sack.rotation.y = sx * 1.7;
      group.add(sack);
    }

    return applyShadows(group);
  }

  // ============================================================================
  // 5F. 'house' 土坯民坊 (2×2 -> 4.0×4.0)：平顶土坯主屋晒陶罐 + 白墙木骨青瓦门廊小院 + 夜光窗格
  // ============================================================================
  function buildHouseBuilding() {
    const group = new THREE.Group();
    group.name = 'AdobeCourtyardHouse';

    const court = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.06, 3.86), mats.sandEdge);
    court.position.y = 0.03;
    group.add(court);

    // 夯土矮院墙围合温馨小院
    const yardWallBack = new THREE.Mesh(
      new THREE.BoxGeometry(3.72, 0.74, 0.14),
      mats.adobeWall
    );
    yardWallBack.position.set(0, 0.4, -1.8);
    group.add(yardWallBack);

    const yardWallEast = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.74, 3.68),
      mats.adobeWall
    );
    yardWallEast.position.set(1.8, 0.4, 0);
    group.add(yardWallEast);

    const yardWallFront = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.74, 0.14),
      mats.adobeWall
    );
    yardWallFront.position.set(1.06, 0.4, 1.8);
    group.add(yardWallFront);

    // 西北侧：平顶厚土坯主屋 + 屋顶天窗井与晒罐（参考图左上角风格）
    const adobeX = -0.82;
    const adobeZ = -0.76;
    const adobeMain = new THREE.Mesh(
      createTaperedBoxGeometry(2.04, 1.88, 1.92, 1.76, 1.48),
      mats.adobeWall
    );
    adobeMain.position.set(adobeX, 0.06, adobeZ);
    group.add(adobeMain);

    // 屋顶围沿、方形木挡晒台与红褐晒罐
    for (const sz of [-0.82, 0.82]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.15, 0.12), mats.adobeWall);
      parapet.position.set(adobeX, 1.61, adobeZ + sz);
      group.add(parapet);
    }
    for (const sx of [-0.9, 0.9]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 1.76), mats.adobeWall);
      parapet.position.set(adobeX + sx, 1.61, adobeZ);
      group.add(parapet);
    }

    // 屋顶天窗小阁与晾晒玉米粟米金黄席垫
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.54), mats.adobeWall);
    hatch.position.set(adobeX - 0.36, 1.7, adobeZ - 0.28);
    group.add(hatch);

    const dryMat = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.04, 0.58),
      new THREE.MeshStandardMaterial({ color: 0xd9a848, roughness: 0.9 })
    );
    dryMat.position.set(adobeX + 0.34, 1.56, adobeZ - 0.24);
    group.add(dryMat);

    for (let k = 0; k < 3; k++) {
      const jar = buildTerracottaJar(mats, 0.85);
      jar.position.set(adobeX - 0.38 + k * 0.36, 1.54, adobeZ + 0.42);
      group.add(jar);
    }

    // 南侧与东侧衔接：白墙木骨青瓦坡顶堂屋（参考图右下角民居风格！）
    const wingX = 0.58;
    const wingZ = -0.58;
    const whiteHouse = new THREE.Mesh(
      new THREE.BoxGeometry(1.96, 1.24, 1.66),
      mats.whiteWall
    );
    whiteHouse.position.set(wingX, 0.06 + 0.62, wingZ);
    group.add(whiteHouse);

    // 木骨柱框与温暖夜光木格窗
    for (const px of [wingX - 0.95, wingX, wingX + 0.95]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.26, 0.09), mats.timberDark);
      post.position.set(px, 0.06 + 0.63, wingZ + 0.83);
      group.add(post);
    }

    for (const wx of [wingX - 0.46, wingX + 0.46]) {
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(0.54, 0.52),
        lightMats.houseWindow
      );
      win.position.set(wx, 0.78, wingZ + 0.84);
      win.userData.noCastShadow = true;
      group.add(win);
    }
    const adobeWin = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.46),
      lightMats.houseWindow
    );
    adobeWin.position.set(adobeX - 0.15, 0.82, adobeZ + 0.92);
    adobeWin.userData.noCastShadow = true;
    group.add(adobeWin);

    const houseRoof = buildChineseRoofGroup({
      width: 2.34,
      depth: 2.12,
      height: 0.72,
      style: 'gable',
      flare: 0.13,
      mats
    });
    houseRoof.position.set(wingX, 0.06 + 1.24, wingZ);
    group.add(houseRoof);

    // 前院青瓦小门楼与院内柴火垛、水缸、金秋小树
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.16, 0.24), mats.whiteWall);
    gateFrame.position.set(-0.62, 0.64, 1.76);
    group.add(gateFrame);

    const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.88, 0.28), mats.timberDark);
    gateDoor.position.set(-0.62, 0.5, 1.76);
    group.add(gateDoor);

    const gateRoof = buildChineseRoofGroup({
      width: 1.22,
      depth: 0.68,
      height: 0.34,
      style: 'gable',
      flare: 0.08,
      mats
    });
    gateRoof.position.set(-0.62, 1.22, 1.76);
    group.add(gateRoof);

    const yardJar = buildTerracottaJar(mats, 1.15);
    yardJar.position.set(0.32, 0.06, 0.82);
    group.add(yardJar);

    // 院角小胡杨
    const miniTree = createSceneryProp('poplar', 41);
    miniTree.scale.setScalar(0.62);
    miniTree.position.set(1.18, 0.06, 0.96);
    group.add(miniTree);

    return applyShadows(group);
  }

  // ============================================================================
  // 5G. 'well' 坎儿井水坊 (1×1 -> 2.0×2.0)：青石井台、木构青瓦遮阳辘轳架、蓄水石槽
  // ============================================================================
  function buildWellBuilding() {
    const group = new THREE.Group();
    group.name = 'KarezWellPavilion';

    const platform = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 1.86), mats.stoneRoad);
    platform.position.y = 0.07;
    group.add(platform);

    // 八角青石井圈与清澈井水
    const wellRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.48, 0.42, 8),
      mats.cutStone
    );
    wellRing.position.set(-0.14, 0.34, -0.1);
    group.add(wellRing);

    const wellInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.44, 8),
      mats.ironDark
    );
    wellInner.position.set(-0.14, 0.34, -0.1);
    group.add(wellInner);

    const wellWater = new THREE.Mesh(
      new THREE.CircleGeometry(0.31, 10),
      mats.oasisWater
    );
    wellWater.rotation.x = -Math.PI * 0.5;
    wellWater.position.set(-0.14, 0.56, -0.1);
    wellWater.userData.noCastShadow = true;
    group.add(wellWater);

    // 四柱木构青瓦遮阳井亭
    const pavilionH = 1.32;
    for (const sx of [-0.62, 0.62]) {
      for (const sz of [-0.62, 0.62]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.058, pavilionH, 7),
          mats.timberDark
        );
        post.position.set(-0.14 + sx, 0.14 + pavilionH * 0.5, -0.1 + sz);
        group.add(post);
      }
    }

    const wellRoof = buildChineseRoofGroup({
      width: 1.66,
      depth: 1.66,
      height: 0.58,
      style: 'pyramid',
      flare: 0.12,
      mats
    });
    wellRoof.position.set(-0.14, 0.14 + pavilionH, -0.1);
    group.add(wellRoof);

    // 木辘轳卷筒、摇柄与悬吊木水桶
    const roller = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.78, 8),
      mats.timberWarm
    );
    roller.rotation.z = Math.PI * 0.5;
    roller.position.set(-0.14, 0.96, -0.1);
    group.add(roller);

    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.36, 5),
      mats.burlap
    );
    rope.position.set(-0.14, 0.78, -0.1);
    group.add(rope);

    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.08, 0.18, 8),
      mats.timberWarm
    );
    bucket.position.set(-0.14, 0.62, -0.1);
    group.add(bucket);

    // 侧面引水青石蓄水槽与水瓮
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 1.12), mats.cutStone);
    trough.position.set(0.64, 0.26, 0.12);
    group.add(trough);

    const troughWater = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.96),
      mats.oasisWater
    );
    troughWater.rotation.x = -Math.PI * 0.5;
    troughWater.position.set(0.64, 0.41, 0.12);
    troughWater.userData.noCastShadow = true;
    group.add(troughWater);

    const waterJar = buildTerracottaJar(mats, 0.78);
    waterJar.position.set(0.56, 0.14, -0.68);
    group.add(waterJar);

    return applyShadows(group);
  }

  // ============================================================================
  // 5H. 'watchtower' 巡夜谯楼 (1×1 -> 2.0×2.0)：夯土高台、木构攒尖楼、悬铜锣、太平水龙缸与火盆
  // ============================================================================
  function buildWatchtowerBuilding() {
    const group = new THREE.Group();
    group.name = 'NightWatchtower';

    // 收分夯土高台基座
    const baseH = 1.88;
    const earthTower = new THREE.Mesh(
      createTaperedBoxGeometry(1.74, 1.74, 1.38, 1.38, baseH),
      mats.rammedEarth
    );
    group.add(earthTower);

    // 台面斑驳抹灰芯
    const plasterBand = new THREE.Mesh(
      createTaperedBoxGeometry(1.22, 1.77, 1.04, 1.42, 1.16),
      mats.plasterCore
    );
    plasterBand.position.y = 0.36;
    group.add(plasterBand);

    // 台顶木挑台与护栏
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.62), mats.timberDark);
    deck.position.y = baseH + 0.06;
    group.add(deck);

    const galleryH = 1.36;
    const gBaseY = baseH + 0.13;
    for (const sx of [-0.64, 0.64]) {
      for (const sz of [-0.64, 0.64]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.065, galleryH, 8),
          mats.vermilionPillar
        );
        post.position.set(sx, gBaseY + galleryH * 0.5, sz);
        group.add(post);
      }
    }

    // 四周木护栏
    for (const sz of [-0.64, 0.64]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.28, 0.05), mats.timberWarm);
      r.position.set(0, gBaseY + 0.18, sz);
      group.add(r);
    }
    for (const sx of [-0.64, 0.64]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 1.34), mats.timberWarm);
      r.position.set(sx, gBaseY + 0.18, 0);
      group.add(r);
    }

    // 悬吊黄铜巡夜大铜锣！
    const gongBeam = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.06), mats.timberDark);
    gongBeam.position.set(0, gBaseY + 1.12, 0.28);
    group.add(gongBeam);

    const brassGong = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.045, 16),
      mats.goldTrim
    );
    brassGong.rotation.x = Math.PI * 0.5;
    brassGong.position.set(0, gBaseY + 0.78, 0.28);
    group.add(brassGong);

    // 攒尖飞檐青瓦顶 + 对角巡夜红灯笼
    const towerRoof = buildChineseRoofGroup({
      width: 1.98,
      depth: 1.98,
      height: 0.96,
      style: 'pyramid',
      flare: 0.18,
      mats,
      hangingLanternMat: lightMats.alwaysLantern
    });
    towerRoof.position.y = gBaseY + galleryH;
    group.add(towerRoof);

    // 楼下「太平水龙大水缸」（防火重器）与铸铁火盆
    const fireVat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.2, 0.42, 12),
      mats.terracotta
    );
    fireVat.position.set(-0.66, 0.21, 0.76);
    group.add(fireVat);

    const vatWater = new THREE.Mesh(new THREE.CircleGeometry(0.25, 10), mats.oasisWater);
    vatWater.rotation.x = -Math.PI * 0.5;
    vatWater.position.set(-0.66, 0.43, 0.76);
    vatWater.userData.noCastShadow = true;
    group.add(vatWater);

    const brazier = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.12, 0.24, 8),
      mats.ironDark
    );
    brazier.position.set(0.68, 0.14, 0.76);
    group.add(brazier);

    const brazierFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.24, 6),
      lightMats.wallTorch
    );
    brazierFlame.position.set(0.68, 0.34, 0.76);
    brazierFlame.userData.baseY = 0.34;
    brazierFlame.userData.noCastShadow = true;
    group.add(brazierFlame);
    animatedRegistry.torchFlames.add(brazierFlame);

    return applyShadows(group);
  }

  // ============================================================================
  // 5I. 'farm' 绿洲屯田 (2×2 -> 4.0×4.0)：麦粟田垄与引水支渠，支持 setIrrigated(bool) 动态切换
  // ============================================================================
  function buildFarmBuilding(options = {}) {
    const group = new THREE.Group();
    group.name = 'OasisFarmPlot';

    // 每块农田使用独立克隆材质，确保单块农田切换有水/旱裂时绝不污染其他农田！
    const soilMat = new THREE.MeshStandardMaterial({
      color: 0x6f5c3e,
      bumpMap: atlas.desertSandBump,
      bumpScale: 0.03,
      roughness: 0.94
    });
    const stalkMat = new THREE.MeshStandardMaterial({
      color: 0x5c8736,
      roughness: 0.84
    });
    const earMat = new THREE.MeshStandardMaterial({
      color: 0xdab048,
      roughness: 0.78
    });

    // 田块基底
    const plotBase = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.08, 3.88), soilMat);
    plotBase.position.y = 0.04;
    group.add(plotBase);

    // 北侧引水小支渠与木分水闸板
    const ditchWall1 = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.14, 0.12), soilMat);
    ditchWall1.position.set(0, 0.11, -1.78);
    group.add(ditchWall1);

    const ditchWall2 = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.14, 0.12), soilMat);
    ditchWall2.position.set(0, 0.11, -1.36);
    group.add(ditchWall2);

    const ditchWater = new THREE.Mesh(
      new THREE.BoxGeometry(3.76, 0.06, 0.32),
      mats.oasisWater
    );
    ditchWater.position.set(0, 0.11, -1.57);
    ditchWater.userData.noCastShadow = true;
    group.add(ditchWater);

    const sluiceGate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.48), mats.timberDark);
    sluiceGate.position.set(-1.62, 0.22, -1.57);
    group.add(sluiceGate);

    // 5 道平行田垄与麦粟植株簇
    const cropClusters = [];
    const rng = makeRng(317);

    for (let r = 0; r < 5; r++) {
      const rx = -1.44 + r * 0.72;
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 2.86), soilMat);
      ridge.position.set(rx, 0.11, 0.28);
      group.add(ridge);

      // 每道田垄种植 7 丛丰茂边塞麦粟
      for (let k = 0; k < 7; k++) {
        const cz = -0.94 + k * 0.41 + (rng() - 0.5) * 0.08;
        const cx = rx + (rng() - 0.5) * 0.12;
        const cluster = new THREE.Group();
        cluster.position.set(cx, 0.15, cz);

        for (let b = 0; b < 3; b++) {
          const angle = (b / 3) * Math.PI * 2 + rng() * 0.6;
          const stalk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.016, 0.024, 0.34, 5),
            stalkMat
          );
          stalk.position.set(Math.cos(angle) * 0.05, 0.17, Math.sin(angle) * 0.05);
          stalk.rotation.z = Math.cos(angle) * 0.16;
          stalk.rotation.x = Math.sin(angle) * 0.16;
          cluster.add(stalk);

          const grainEar = new THREE.Mesh(
            new THREE.ConeGeometry(0.042, 0.15, 5),
            earMat
          );
          grainEar.position.set(Math.cos(angle) * 0.08, 0.36, Math.sin(angle) * 0.08);
          grainEar.rotation.z = Math.cos(angle) * 0.26;
          grainEar.rotation.x = Math.sin(angle) * 0.26;
          cluster.add(grainEar);
        }

        group.add(cluster);
        cropClusters.push(cluster);
      }
    }

    // 田角草垛小景
    const haystack = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.44, 8),
      new THREE.MeshStandardMaterial({ color: 0xc89e52, roughness: 0.92 })
    );
    haystack.position.set(1.58, 0.28, -1.56);
    group.add(haystack);

    group.userData.setIrrigated = (isWet) => {
      const wet = Boolean(isWet);
      group.userData.irrigated = wet;
      ditchWater.visible = wet;

      if (wet) {
        soilMat.color.setHex(0x6d5a3d);
        stalkMat.color.setHex(0x5b8a35);
        earMat.color.setHex(0xdfb347);
        for (let i = 0; i < cropClusters.length; i++) {
          const c = cropClusters[i];
          c.scale.set(1.0, 1.0, 1.0);
          c.rotation.z = 0;
        }
      } else {
        soilMat.color.setHex(0xc4a77d);
        stalkMat.color.setHex(0xa88c54);
        earMat.color.setHex(0x967947);
        for (let i = 0; i < cropClusters.length; i++) {
          const c = cropClusters[i];
          c.scale.set(0.86, 0.58, 0.86);
          c.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.24;
        }
      }
    };

    group.userData.setIrrigated(options?.irrigated !== false);
    return applyShadows(group);
  }

  // ============================================================================
  // 5. 统一建筑网格路由工厂（中心严格对齐占地几何中心，遵循 rotation 朝向契约）
  // ============================================================================
  function createBuildingMesh(type, rotation = 0, options = {}) {
    let mesh;
    switch (type) {
      case 'gate':
        mesh = buildGateTower(options);
        break;
      case 'market':
        mesh = buildMarketBuilding(options);
        break;
      case 'inn':
        mesh = buildInnBuilding(options);
        break;
      case 'yamen':
        mesh = buildYamenBuilding(options);
        break;
      case 'granary':
        mesh = buildGranaryBuilding(options);
        break;
      case 'house':
        mesh = buildHouseBuilding(options);
        break;
      case 'well':
        mesh = buildWellBuilding(options);
        break;
      case 'watchtower':
        mesh = buildWatchtowerBuilding(options);
        break;
      case 'farm':
        mesh = buildFarmBuilding(options);
        break;
      case 'road':
        mesh = createRoadMesh(options);
        break;
      case 'wall':
        mesh = createWallMesh(options);
        break;
      default:
        mesh = buildHouseBuilding(options);
        break;
    }

    const rotNum = Number(rotation) || 0;
    const angle = Number.isInteger(rotNum) ? rotNum * (Math.PI * 0.5) : rotNum;
    mesh.rotation.y = angle;
    mesh.userData.buildingType = type;
    return mesh;
  }

  // ============================================================================
  // 6. 自然与事件道具：金秋胡杨、戈壁砾石、奉旨筑城碑、城外流民营帐、火灾烈焰黑烟
  // ============================================================================
  function createSceneryProp(kind, seed = 1) {
    const rng = makeRng(seed);
    const group = new THREE.Group();

    if (kind === 'poplar') {
      group.name = 'GoldenDesertPoplar';
      const trunkH = 1.05 + rng() * 0.45;
      const leanX = (rng() - 0.5) * 0.22;
      const leanZ = (rng() - 0.5) * 0.22;

      // 苍劲虬曲胡杨主干
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.15, trunkH, 7),
        mats.timberDark
      );
      trunk.position.set(leanX * 0.5, trunkH * 0.48, leanZ * 0.5);
      trunk.rotation.z = -leanX * 0.6;
      trunk.rotation.x = leanZ * 0.6;
      group.add(trunk);

      // 错落分枝与金秋琥珀/橄榄树冠团（在斜阳下投出参考图那种绝美斑驳树影！）
      const crownGroup = new THREE.Group();
      crownGroup.position.set(leanX, trunkH * 0.92, leanZ);
      crownGroup.userData.swayPhase = rng() * Math.PI * 2;

      const foliagePalette = [
        PALETTE.foliageAutumn,
        0xdda83c,
        0xb8822e,
        PALETTE.foliageOlive
      ];
      const foliageMats = foliagePalette.map(
        (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.86, flatShading: true })
      );

      const branchCount = 4 + Math.floor(rng() * 3);
      for (let i = 0; i < branchCount; i++) {
        const ang = (i / branchCount) * Math.PI * 2 + rng() * 0.7;
        const spread = 0.24 + rng() * 0.34;
        const bLen = 0.45 + rng() * 0.35;

        const limb = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.065, bLen, 5),
          mats.timberDark
        );
        limb.position.set(Math.cos(ang) * spread * 0.5, bLen * 0.34, Math.sin(ang) * spread * 0.5);
        limb.rotation.z = -Math.cos(ang) * 0.55;
        limb.rotation.x = Math.sin(ang) * 0.55;
        crownGroup.add(limb);

        const puffRadius = 0.34 + rng() * 0.22;
        const foliageMat = foliageMats[Math.floor(rng() * foliageMats.length)];
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(puffRadius, 1),
          foliageMat
        );
        puff.scale.set(1.12, 0.78 + rng() * 0.25, 1.08);
        puff.position.set(
          Math.cos(ang) * spread,
          bLen * 0.65 + rng() * 0.22,
          Math.sin(ang) * spread
        );
        puff.rotation.set(rng(), rng(), rng());
        crownGroup.add(puff);
      }

      // 顶部主树冠
      const topCrown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.44 + rng() * 0.14, 1),
        foliageMats[0]
      );
      topCrown.scale.set(1.15, 0.84, 1.15);
      topCrown.position.set(0, 0.68 + rng() * 0.2, 0);
      crownGroup.add(topCrown);

      group.add(crownGroup);
      animatedRegistry.foliageCrowns.add(crownGroup);
      return applyShadows(group);
    }

    if (kind === 'stele') {
      group.name = 'ImperialFrontierStele';
      // 奉旨筑城界碑：重石基座 + 赑屃石趺 + 泥金铭文青石碑身 + 盘首碑额
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.82), mats.cutStone);
      plinth.position.y = 0.08;
      group.add(plinth);

      const tortoiseBase = new THREE.Mesh(
        createTaperedBoxGeometry(0.76, 0.56, 0.66, 0.48, 0.28),
        mats.cutStone
      );
      tortoiseBase.position.y = 0.16;
      group.add(tortoiseBase);

      const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.24, 0.16), mats.ridgeStone);
      tablet.position.y = 0.44 + 0.62;
      group.add(tablet);

      const inscription = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.22),
        mats.plaqueGate
      );
      inscription.position.set(0, 1.34, 0.085);
      group.add(inscription);

      const crownCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8),
        mats.cutStone
      );
      crownCap.rotation.x = Math.PI * 0.5;
      crownCap.scale.set(1.05, 1, 0.75);
      crownCap.position.y = 1.68;
      group.add(crownCap);

      // 碑头系挂祈福朱红绸带
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.2), mats.crimsonCloth);
      ribbon.position.y = 1.54;
      group.add(ribbon);

      return applyShadows(group);
    }

    if (kind === 'refugee_tent') {
      group.name = 'RefugeeCampTent';
      // 粗麻斜搭流民窝棚 + 行囊包裹 + 石圈篝火堆
      const tentMat = new THREE.MeshStandardMaterial({
        color: rng() > 0.5 ? 0xb59c79 : 0x7c868e,
        roughness: 0.94,
        side: THREE.DoubleSide
      });

      const ridgeLen = 1.28;
      for (const sz of [-0.52, 0.52]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen, 0.04, 0.88), tentMat);
        slope.position.set(-0.24, 0.42, sz * 0.58);
        slope.rotation.x = sz > 0 ? 0.72 : -0.72;
        group.add(slope);
      }

      const ridgePole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, ridgeLen + 0.26, 6),
        mats.timberDark
      );
      ridgePole.rotation.z = Math.PI * 0.5;
      ridgePole.position.set(-0.24, 0.72, 0);
      group.add(ridgePole);

      for (const px of [-0.88, 0.4]) {
        const upright = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.04, 0.78, 5),
          mats.timberDark
        );
        upright.position.set(px, 0.39, 0);
        group.add(upright);
      }

      const bundle = buildGrainSack(mats, 0.9);
      bundle.position.set(-0.32, 0.02, 0.58);
      group.add(bundle);

      // 窝棚前篝火堆
      const fireX = 0.68;
      const fireZ = 0.34;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), mats.cutStone);
        stone.position.set(fireX + Math.cos(a) * 0.18, 0.05, fireZ + Math.sin(a) * 0.18);
        group.add(stone);
      }
      for (let k = 0; k < 3; k++) {
        const log = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.028, 0.34, 5),
          mats.timberDark
        );
        log.position.set(fireX, 0.07, fireZ);
        log.rotation.set(0.4, (k * Math.PI) / 3, Math.PI * 0.35);
        group.add(log);
      }
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), lightMats.wallTorch);
      flame.position.set(fireX, 0.22, fireZ);
      flame.userData.baseY = 0.22;
      flame.userData.noCastShadow = true;
      group.add(flame);
      animatedRegistry.torchFlames.add(flame);

      return applyShadows(group);
    }

    if (kind === 'fire_fx') {
      group.name = 'BuildingFireFX';
      group.userData.isFireFx = true;

      const flameOuterMat = new THREE.MeshStandardMaterial({
        color: 0xff5a14,
        emissive: new THREE.Color(0xff4d00),
        emissiveIntensity: 2.2,
        roughness: 0.3,
        transparent: true,
        opacity: 0.92
      });
      const flameCoreMat = new THREE.MeshStandardMaterial({
        color: 0xffe066,
        emissive: new THREE.Color(0xffaa22),
        emissiveIntensity: 2.6,
        roughness: 0.2
      });
      const smokeMat = new THREE.MeshStandardMaterial({
        color: 0x262322,
        roughness: 0.96,
        transparent: true,
        opacity: 0.78
      });

      const flames = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + rng() * 0.5;
        const dist = i === 0 ? 0 : 0.22 + rng() * 0.28;
        const h = 0.58 + rng() * 0.45;
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.18 + rng() * 0.1, h, 6),
          i % 2 === 0 ? flameCoreMat : flameOuterMat
        );
        cone.position.set(Math.cos(ang) * dist, h * 0.45, Math.sin(ang) * dist);
        cone.userData.basePos = cone.position.clone();
        cone.userData.phase = rng() * Math.PI * 2;
        cone.userData.speed = 6.5 + rng() * 4.5;
        cone.userData.noCastShadow = true;
        group.add(cone);
        flames.push(cone);
      }

      const smokes = [];
      for (let i = 0; i < 7; i++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24 + (i / 7) * 0.18, 1),
          smokeMat
        );
        puff.userData.seedOffset = i / 7;
        puff.userData.driftX = (rng() - 0.3) * 0.75;
        puff.userData.driftZ = (rng() - 0.5) * 0.55;
        puff.position.set(0, 0.8 + i * 0.32, 0);
        group.add(puff);
        smokes.push(puff);
      }

      group.userData.animate = (t = 0) => {
        for (const f of flames) {
          const s = Math.sin(t * f.userData.speed + f.userData.phase);
          f.scale.set(1 + s * 0.16, 1 + Math.cos(t * f.userData.speed * 1.3 + f.userData.phase) * 0.28, 1 - s * 0.12);
          f.position.y = f.userData.basePos.y + Math.abs(s) * 0.12;
          f.rotation.z = s * 0.18;
        }
        for (const sm of smokes) {
          const cycle = (t * 0.55 + sm.userData.seedOffset) % 1;
          sm.position.set(
            sm.userData.driftX * cycle + Math.sin(t * 2 + sm.userData.seedOffset * 6) * 0.08,
            0.65 + cycle * 2.35,
            sm.userData.driftZ * cycle
          );
          const grow = 0.55 + Math.sin(cycle * Math.PI) * 0.95;
          sm.scale.setScalar(grow);
        }
      };

      animatedRegistry.fireGroups.add(group);
      return applyShadows(group);
    }

    // 默认 'rock'（戈壁风蚀砂岩砾石组）
    group.name = 'GobiRockCluster';
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xa48c70,
      bumpMap: atlas.rammedEarthBump,
      bumpScale: 0.04,
      roughness: 0.92,
      flatShading: true
    });

    const mainRock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.36 + rng() * 0.22, 0),
      rockMat
    );
    mainRock.scale.set(1.25, 0.65 + rng() * 0.3, 0.95);
    mainRock.position.y = 0.18;
    mainRock.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
    group.add(mainRock);

    const subCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < subCount; i++) {
      const a = (i / subCount) * Math.PI * 2 + rng();
      const pebble = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.16 + rng() * 0.1, 0),
        rockMat
      );
      pebble.scale.set(1.1, 0.62, 0.9);
      pebble.position.set(Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.38);
      pebble.rotation.y = rng() * Math.PI;
      group.add(pebble);
    }

    return applyShadows(group);
  }

  // ============================================================================
  // 7. 丝路商队行者：牵驼粟特胡商 + 2 峰双峰骆驼（背负彩毯香料包，局部 +Z 为行进正前方）
  // ============================================================================
  function createCaravanActor(seed = 1) {
    const rng = makeRng(seed);
    const actor = new THREE.Group();
    actor.name = 'SilkRoadCaravan';

    const camelFurHex = rng() > 0.45 ? 0xb98552 : 0xa57244;
    const camelMat = new THREE.MeshStandardMaterial({ color: camelFurHex, roughness: 0.88 });
    const camelDarkMat = new THREE.MeshStandardMaterial({ color: 0x744c2c, roughness: 0.9 });
    const merchantCoatMat = new THREE.MeshStandardMaterial({
      color: rng() > 0.5 ? 0x2d587a : 0x8f3428,
      roughness: 0.82
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdba87e, roughness: 0.78 });

    // 构建单峰造型精良的丝路双峰骆驼（+Z 朝前）
    const buildBactrianCamel = (packVariant = 0) => {
      const camel = new THREE.Group();

      // 躯干
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.84), camelMat);
      torso.position.set(0, 0.68, 0);
      camel.add(torso);

      // 前后双驼峰
      const humpFront = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 7), camelMat);
      humpFront.position.set(0, 0.99, 0.19);
      camel.add(humpFront);

      const humpBack = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.25, 7), camelMat);
      humpBack.position.set(0, 1.0, -0.21);
      camel.add(humpBack);

      // 西域织锦驼毯与双侧饱满香料货包
      const saddleRug = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.26, 0.58),
        mats.caravanRug
      );
      saddleRug.position.set(0, 0.78, -0.01);
      camel.add(saddleRug);

      for (const sx of [-1, 1]) {
        const pack = buildGrainSack(mats, 0.92);
        pack.rotation.z = sx * 1.3;
        pack.position.set(sx * 0.27, 0.72, 0.02);
        camel.add(pack);

        if (packVariant === 1) {
          const silkRoll = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.46, 7),
            mats.crimsonCloth
          );
          silkRoll.rotation.x = Math.PI * 0.5;
          silkRoll.position.set(sx * 0.24, 0.92, -0.02);
          camel.add(silkRoll);
        } else {
          const sideJar = buildTerracottaJar(mats, 0.55);
          sideJar.position.set(sx * 0.25, 0.82, -0.14);
          camel.add(sideJar);
        }
      }

      // 弯曲驼颈与头部枢轴（供行走点头与候检左顾右盼动画）
      const neckPivot = new THREE.Group();
      neckPivot.position.set(0, 0.68, 0.38);

      const neckLower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.125, 0.38, 7),
        camelDarkMat
      );
      neckLower.rotation.x = 0.62;
      neckLower.position.set(0, 0.14, 0.14);
      neckPivot.add(neckLower);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.26), camelMat);
      head.position.set(0, 0.34, 0.26);
      neckPivot.add(head);

      // 铜驼铃
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), mats.goldTrim);
      bell.position.set(0, 0.14, 0.24);
      neckPivot.add(bell);

      camel.add(neckPivot);

      // 四条带关节枢轴的长腿
      const legs = [];
      const legCoords = [
        [-0.14, 0.52, 0.28], // 左前
        [0.14, 0.52, 0.28],  // 右前
        [-0.14, 0.52, -0.28], // 左后
        [0.14, 0.52, -0.28]   // 右后
      ];
      for (const [lx, ly, lz] of legCoords) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, ly, lz);
        const legMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.042, 0.52, 6),
          camelDarkMat
        );
        legMesh.position.y = -0.26;
        legPivot.add(legMesh);
        camel.add(legPivot);
        legs.push(legPivot);
      }

      const tail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.03, 0.26, 5),
        camelDarkMat
      );
      tail.position.set(0, 0.62, -0.44);
      tail.rotation.x = -0.25;
      camel.add(tail);

      return { camel, neckPivot, legs };
    };

    // 前导牵驼粟特胡商 (+Z = +1.08)
    const leader = new THREE.Group();
    leader.position.set(0, 0, 1.08);

    const torso = new THREE.Mesh(
      createTaperedBoxGeometry(0.26, 0.18, 0.22, 0.15, 0.36),
      merchantCoatMat
    );
    torso.position.y = 0.22;
    leader.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), skinMat);
    head.position.y = 0.66;
    leader.add(head);

    // 西域胡商尖顶毡帽
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 7), mats.goldTrim);
    hat.position.y = 0.79;
    leader.add(hat);

    const mLegs = [];
    for (const sx of [-0.065, 0.065]) {
      const lp = new THREE.Group();
      lp.position.set(sx, 0.24, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.24, 6), mats.timberDark);
      leg.position.y = -0.12;
      lp.add(leg);
      leader.add(lp);
      mLegs.push(lp);
    }

    // 胡商手持行路木杖
    const staffArm = new THREE.Group();
    staffArm.position.set(0.15, 0.52, 0);
    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.78, 5),
      mats.timberWarm
    );
    staff.position.set(0.02, -0.14, 0.08);
    staff.rotation.x = 0.18;
    staffArm.add(staff);
    leader.add(staffArm);

    actor.add(leader);

    const c1 = buildBactrianCamel(0);
    c1.camel.position.set(0, 0, 0.04);
    actor.add(c1.camel);

    const c2 = buildBactrianCamel(1);
    c2.camel.position.set(0, 0, -1.28);
    actor.add(c2.camel);

    // 牵驼麻绳连线
    const rope1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.74, 4), mats.burlap);
    rope1.rotation.x = Math.PI * 0.42;
    rope1.position.set(0, 0.68, 0.72);
    actor.add(rope1);

    const rope2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.76, 4), mats.burlap);
    rope2.rotation.x = Math.PI * 0.45;
    rope2.position.set(0, 0.76, -0.58);
    actor.add(rope2);

    const phaseSeed = rng() * Math.PI * 2;
    actor.userData.animate = (time = 0, moveSpeed = 1, isWaiting = false) => {
      const spd = Number(moveSpeed) || 0;
      const walking = !isWaiting && spd > 0.02;
      const cycle = time * (3.6 + Math.min(spd, 4.0) * 1.4) + phaseSeed;

      if (walking) {
        const stride = Math.sin(cycle) * 0.42;
        mLegs[0].rotation.x = stride;
        mLegs[1].rotation.x = -stride;
        staffArm.rotation.x = -stride * 0.55;
        leader.position.y = Math.abs(Math.cos(cycle)) * 0.03;

        for (let idx = 0; idx < 2; idx++) {
          const cm = idx === 0 ? c1 : c2;
          const cPhase = cycle - idx * 1.3;
          const legSwing = Math.sin(cPhase) * 0.36;
          cm.legs[0].rotation.x = legSwing;
          cm.legs[3].rotation.x = legSwing;
          cm.legs[1].rotation.x = -legSwing;
          cm.legs[2].rotation.x = -legSwing;
          cm.neckPivot.rotation.x = Math.sin(cPhase * 2) * 0.08;
          cm.neckPivot.rotation.y = 0;
          cm.camel.position.y = Math.abs(Math.cos(cPhase)) * 0.035;
        }
      } else {
        // 城门候检排队时自然驻足、驼首微转咀嚼喘息
        mLegs[0].rotation.x *= 0.8;
        mLegs[1].rotation.x *= 0.8;
        staffArm.rotation.x = 0;
        leader.position.y = 0;

        for (let idx = 0; idx < 2; idx++) {
          const cm = idx === 0 ? c1 : c2;
          for (const l of cm.legs) l.rotation.x *= 0.8;
          cm.camel.position.y = 0;
          cm.neckPivot.rotation.y = Math.sin(time * 1.1 + phaseSeed + idx * 2.1) * 0.22;
          cm.neckPivot.rotation.x = Math.sin(time * 1.8 + idx) * 0.05;
        }
      }
    };

    return applyShadows(actor);
  }

  // ============================================================================
  // 8. 市井百姓与巡夜提灯更夫 ('villager' | 'farmer' | 'merchant' | 'watchman')
  // ============================================================================
  function createCitizenActor(role = 'villager', seed = 1) {
    const rng = makeRng(seed);
    const actor = new THREE.Group();
    actor.name = `Citizen_${role}`;

    const rolePalette = {
      villager: [0x9e7b56, 0x7c8678, 0xb88b5a],
      farmer: [0x6e7b4c, 0x8b6e4a, 0x566948],
      merchant: [0x2c5378, 0x8e3529, 0x6b476e],
      watchman: [0x283440]
    };
    const choices = rolePalette[role] || rolePalette.villager;
    const robeHex = choices[Math.floor(rng() * choices.length)];

    const robeMat = new THREE.MeshStandardMaterial({ color: robeHex, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb088, roughness: 0.78 });

    // 长袍/短褐身躯
    const body = new THREE.Mesh(
      createTaperedBoxGeometry(0.24, 0.18, 0.2, 0.15, 0.34),
      robeMat
    );
    body.position.y = 0.2;
    actor.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 7), skinMat);
    head.position.y = 0.62;
    actor.add(head);

    // 身份特征冠帽与道具
    if (role === 'farmer') {
      // 农夫宽檐竹编斗笠
      const strawHat = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.11, 10),
        new THREE.MeshStandardMaterial({ color: 0xd4b26e, roughness: 0.9 })
      );
      strawHat.position.y = 0.71;
      actor.add(strawHat);
    } else if (role === 'merchant') {
      // 商贾员外圆帽
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.092, 0.096, 0.08, 8),
        mats.timberDark
      );
      cap.position.y = 0.7;
      actor.add(cap);
    } else if (role === 'watchman') {
      // 巡夜更夫皂隶窄檐官帽 + 朱红腰带
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.025, 10),
        mats.ironDark
      );
      brim.position.y = 0.69;
      actor.add(brim);
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.09, 0.09, 8),
        mats.crimsonCloth
      );
      crown.position.y = 0.73;
      actor.add(crown);
    } else {
      // 百姓布巾发髻
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), mats.timberDark);
      bun.position.set(0, 0.71, -0.02);
      actor.add(bun);
    }

    // 双腿
    const legs = [];
    for (const sx of [-0.055, 0.055]) {
      const lp = new THREE.Group();
      lp.position.set(sx, 0.21, 0);
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.03, 0.21, 6),
        mats.timberDark
      );
      leg.position.y = -0.105;
      lp.add(leg);
      actor.add(lp);
      legs.push(lp);
    }

    // 双臂与角色专属手持物件
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.14, 0.5, 0);
    const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.22, 6), robeMat);
    lMesh.position.y = -0.1;
    leftArm.add(lMesh);
    actor.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.14, 0.5, 0);
    const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.22, 6), robeMat);
    rMesh.position.y = -0.1;
    rightArm.add(rMesh);
    actor.add(rightArm);

    let handLanternMat = null;
    let lanternSwingGroup = null;

    if (role === 'watchman') {
      // 更夫右手前伸提灯杆与自发光暖橘灯笼，左手持铜更锣槌
      handLanternMat = lightMats.watchmanLantern.clone();
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.46, 5),
        mats.timberWarm
      );
      stick.rotation.x = Math.PI * 0.36;
      stick.position.set(0, -0.12, 0.18);
      rightArm.add(stick);

      lanternSwingGroup = buildHangingLantern(mats, handLanternMat, 0.68);
      lanternSwingGroup.position.set(0, -0.02, 0.38);
      rightArm.add(lanternSwingGroup);

      const handGong = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.022, 10),
        mats.goldTrim
      );
      handGong.rotation.z = Math.PI * 0.5;
      handGong.position.set(-0.03, -0.21, 0.04);
      leftArm.add(handGong);
    } else if (role === 'farmer') {
      // 农夫肩扛锄柄
      const hoe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.58, 5),
        mats.timberWarm
      );
      hoe.rotation.x = 0.65;
      hoe.position.set(0.02, 0.04, -0.04);
      rightArm.add(hoe);
    }

    const phaseOffset = rng() * Math.PI * 2;
    actor.userData.role = role;
    actor.userData.animate = (time = 0, moveSpeed = 1, isNight = false) => {
      const spd = Number(moveSpeed) || 0;
      const cycle = time * (4.8 + Math.min(spd, 4.0) * 1.8) + phaseOffset;

      if (spd > 0.02) {
        const swing = Math.sin(cycle) * 0.48;
        legs[0].rotation.x = swing;
        legs[1].rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.7;
        rightArm.rotation.x = role === 'watchman' ? -0.35 + swing * 0.22 : swing * 0.7;
        body.position.y = 0.2 + Math.abs(Math.cos(cycle)) * 0.022;
      } else {
        legs[0].rotation.x *= 0.8;
        legs[1].rotation.x *= 0.8;
        leftArm.rotation.x *= 0.8;
        rightArm.rotation.x = role === 'watchman' ? -0.32 : 0;
        body.position.y = 0.2;
      }

      if (handLanternMat && lanternSwingGroup) {
        const nightVal = typeof isNight === 'number' ? clamp01(isNight) : isNight ? 1.0 : 0.08;
        handLanternMat.emissiveIntensity = 0.15 + nightVal * (2.15 + Math.sin(time * 7 + phaseOffset) * 0.2);
        lanternSwingGroup.rotation.z = Math.sin(cycle) * 0.14;
      }
    };

    return applyShadows(actor);
  }

  // ============================================================================
  // 9. 统一夜色灯火、夜市霓彩、战旗猎猎风浪、水渠波光与失火浓烟实时驱动
  // ============================================================================
  function isNodeInScene(node, rootGroup) {
    let cur = node;
    while (cur) {
      if (cur === rootGroup) return true;
      cur = cur.parent;
    }
    return false;
  }

  function updateNightLighting(rootGroup, state = {}) {
    const t = Number(state.time) || 0;
    const nightMarket = Boolean(state.nightMarketActive);

    // 兼容直接传 nightFactor 或传 dayProgress/phase
    let nf = 0;
    if (typeof state.nightFactor === 'number') {
      nf = clamp01(state.nightFactor);
    } else if (typeof state.dayProgress === 'number') {
      const dp = state.dayProgress;
      if (dp >= 0.7) {
        nf = clamp01((dp - 0.7) / 0.08);
      } else if (dp >= 0.52) {
        nf = clamp01((dp - 0.52) / 0.18) * 0.65;
      } else if (dp < 0.08) {
        nf = clamp01(1 - dp / 0.08);
      }
    } else if (state.phase === 'night') {
      nf = 1.0;
    } else if (state.phase === 'dusk') {
      nf = 0.55;
    }

    const pulseSlow = Math.sin(t * 2.6) * 0.08;
    const torchFlicker = Math.sin(t * 11.3) * 0.14 + Math.cos(t * 17.7) * 0.09;

    // 1. O(1) 更新五大灯火自发光分类共享材质
    lightMats.alwaysLantern.emissiveIntensity =
      0.04 + nf * (1.92 + pulseSlow);

    lightMats.wallTorch.emissiveIntensity =
      0.14 + (0.22 + 0.78 * nf) * Math.max(0.2, 1.65 + torchFlicker);

    lightMats.commerceLantern.emissiveIntensity = nightMarket
      ? 0.06 + nf * (2.45 + pulseSlow * 1.4)
      : 0.02 + nf * 0.07;

    lightMats.houseWindow.emissiveIntensity = nightMarket
      ? nf * (1.18 + pulseSlow * 0.5)
      : nf * (0.44 + pulseSlow * 0.3);

    lightMats.watchmanLantern.emissiveIntensity =
      0.08 + nf * (2.15 + pulseSlow);

    // 2. 水渠波光微澜流动
    atlas.waterRipple.offset.x = (t * 0.032) % 1;
    atlas.waterRipple.offset.y = (t * 0.019) % 1;
    atlas.waterRippleBump.offset.x = (-t * 0.024) % 1;
    atlas.waterRippleBump.offset.y = (t * 0.028) % 1;

    // 3. 战旗与酒旗迎风猎猎翻卷变形
    for (const flagMesh of animatedRegistry.flags) {
      if (!flagMesh.parent) continue;
      if (rootGroup && !isNodeInScene(flagMesh, rootGroup)) continue;

      const posAttr = flagMesh.geometry.attributes.position;
      const base = flagMesh.userData.basePositions;
      const fw = flagMesh.userData.flagWidth || 0.9;
      const ph = flagMesh.userData.phaseOffset || 0;

      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const pinFactor = clamp01(bx / fw);
        const waveZ =
          Math.sin(t * 5.6 - bx * 5.2 + ph) * 0.13 * pinFactor +
          Math.cos(t * 8.4 - bx * 8.5 + by * 3.0 + ph) * 0.045 * pinFactor;
        const flutterY = Math.sin(t * 4.2 - bx * 3.8 + ph) * 0.03 * pinFactor;
        posAttr.setY(i, by + flutterY);
        posAttr.setZ(i, waveZ);
      }
      posAttr.needsUpdate = true;
    }

    // 4. 壁灯与营火火舌跳跃
    for (const flame of animatedRegistry.torchFlames) {
      if (!flame.parent) continue;
      if (rootGroup && !isNodeInScene(flame, rootGroup)) continue;

      const f = Math.sin(t * 13.0 + flame.id * 1.7);
      flame.scale.set(1 + f * 0.12, 1 + Math.cos(t * 16.5 + flame.id) * 0.22, 1 - f * 0.1);
      flame.position.y = (flame.userData.baseY || 0.3) + Math.abs(f) * 0.03;
    }

    // 5. 胡杨树冠微风轻摇
    for (const crown of animatedRegistry.foliageCrowns) {
      if (!crown.parent) continue;
      if (rootGroup && !isNodeInScene(crown, rootGroup)) continue;

      const ph = crown.userData.swayPhase || 0;
      crown.rotation.z = Math.sin(t * 1.35 + ph) * 0.032;
      crown.rotation.x = Math.cos(t * 1.05 + ph) * 0.024;
    }

    // 6. 火灾烈焰与黑烟翻滚动画
    for (const fireGrp of animatedRegistry.fireGroups) {
      if (!fireGrp.parent || !fireGrp.visible) continue;
      if (rootGroup && !isNodeInScene(fireGrp, rootGroup)) continue;
      if (typeof fireGrp.userData.animate === 'function') {
        fireGrp.userData.animate(t);
      }
    }
  }

  return {
    atlas,
    createDioramaPlinth,
    createTerrainChunkMesh,
    createRoadMesh,
    createWallMesh,
    createBuildingMesh,
    createSceneryProp,
    createCaravanActor,
    createCitizenActor,
    updateNightLighting
  };
}
