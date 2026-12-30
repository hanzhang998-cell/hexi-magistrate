// 《河西守令》写实微距标杆场景 —— 共享高清 PBR 材质库与 3D 立体筒瓦屋面生成器（只读共享契约）
import * as THREE from 'three';

function loadPbrSet(loader, baseName, repeatX = 1, repeatY = 1, maxAniso = 8) {
  const configure = (tex, isSrgb) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };

  const map = configure(loader.load(`/textures/${baseName}.jpg`), true);
  const normalMap = configure(loader.load(`/textures/${baseName}_normal.jpg`), false);
  const roughnessMap = configure(loader.load(`/textures/${baseName}_rough.jpg`), false);
  return { map, normalMap, roughnessMap };
}

export function createBenchmarkMaterials(renderer) {
  const maxAniso = renderer?.capabilities?.getMaxAnisotropy
    ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
    : 4;
  const loader = new THREE.TextureLoader();

  const rammedWallTex = loadPbrSet(loader, 'rammed_earth', 2.4, 1.1, maxAniso);
  const rammedFineTex = loadPbrSet(loader, 'rammed_earth', 1.2, 1.2, maxAniso);
  const slateTex = loadPbrSet(loader, 'slate_tiles', 2.2, 2.0, maxAniso);
  const stoneTex = loadPbrSet(loader, 'sandstone', 1.0, 1.0, maxAniso);
  const stoneWallTex = loadPbrSet(loader, 'sandstone', 2.6, 1.2, maxAniso);
  const sandTex = loadPbrSet(loader, 'desert_sand', 7.5, 7.5, maxAniso);
  const sandDetailTex = loadPbrSet(loader, 'desert_sand', 2.2, 2.2, maxAniso);
  const timberTex = loadPbrSet(loader, 'walnut_timber', 1.6, 1.6, maxAniso);
  const plasterTex = loadPbrSet(loader, 'lime_plaster', 1.4, 1.4, maxAniso);
  const indigoTex = loadPbrSet(loader, 'indigo_cloth', 1.8, 1.8, maxAniso);

  const materials = {
    // 1. 夯土大城墙主材（暖赭版筑层理 + 剥落泥灰法线）
    rammedEarthWall: new THREE.MeshStandardMaterial({
      color: 0xca8d63,
      map: rammedWallTex.map,
      normalMap: rammedWallTex.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: rammedWallTex.roughnessMap,
      roughness: 0.94,
      metalness: 0.01
    }),

    // 2. 夯土深色风化底层（泥皮剥落后露出的粗粝暖褐黄土芯）
    rammedEarthCore: new THREE.MeshStandardMaterial({
      color: 0xa96c45,
      map: rammedFineTex.map,
      normalMap: rammedFineTex.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: rammedFineTex.roughnessMap,
      roughness: 0.96,
      metalness: 0.0
    }),

    // 3. 城墙表面残存的浅赭黄土泥灰抹面（与土芯同属西北黄土色系，自然温润不突兀发白）
    erodedMudPlaster: new THREE.MeshStandardMaterial({
      color: 0xdfb286,
      map: rammedFineTex.map,
      normalMap: plasterTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: plasterTex.roughnessMap,
      roughness: 0.93,
      metalness: 0.01
    }),

    // 4. 西北平顶土坯房墙体
    adobeHouse: new THREE.MeshStandardMaterial({
      color: 0xd9ae83,
      map: rammedFineTex.map,
      normalMap: rammedFineTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: rammedFineTex.roughnessMap,
      roughness: 0.93,
      metalness: 0.01
    }),

    // 5. 民居做旧白灰抹墙（右下白墙木骨青瓦房）
    limePlasterWall: new THREE.MeshStandardMaterial({
      color: 0xf0e4cf,
      map: plasterTex.map,
      normalMap: plasterTex.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: plasterTex.roughnessMap,
      roughness: 0.9,
      metalness: 0.01
    }),

    // 6. 古建青灰陶瓦底面与立体筒瓦材质（还原原图清冷灰蓝陶瓦光泽，背阴面亦清晰见瓦垄）
    slateRoofBase: new THREE.MeshStandardMaterial({
      color: 0xaec0cd,
      map: slateTex.map,
      normalMap: slateTex.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: slateTex.roughnessMap,
      roughness: 0.58,
      metalness: 0.07
    }),

    slateTileRib: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: slateTex.map,
      normalMap: slateTex.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.54,
      metalness: 0.08
    }),

    // 7. 灰泥青砖屋脊
    roofRidgeMortar: new THREE.MeshStandardMaterial({
      color: 0x839099,
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.76,
      metalness: 0.04
    }),

    // 8. 错落古石板材质
    flagstoneSlab: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: stoneTex.roughnessMap,
      roughness: 0.85,
      metalness: 0.02
    }),

    // 9. 城门石券、青石渠岸与顽石
    cutMasonryStone: new THREE.MeshStandardMaterial({
      color: 0xc2b39e,
      map: stoneWallTex.map,
      normalMap: stoneWallTex.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: stoneWallTex.roughnessMap,
      roughness: 0.85,
      metalness: 0.02
    }),

    // 10. 荒漠浮沙与积尘地面
    desertGround: new THREE.MeshStandardMaterial({
      color: 0xf7e7ce,
      map: sandTex.map,
      normalMap: sandTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: sandTex.roughnessMap,
      roughness: 0.95,
      metalness: 0.0,
      vertexColors: true
    }),

    sandDrift: new THREE.MeshStandardMaterial({
      color: 0xedd6b5,
      map: sandDetailTex.map,
      normalMap: sandDetailTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.96,
      metalness: 0.0
    }),

    // 11. 老榆木/胡桃木梁柱、花窗与木桥
    darkWalnutTimber: new THREE.MeshStandardMaterial({
      color: 0x8a664d,
      map: timberTex.map,
      normalMap: timberTex.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: timberTex.roughnessMap,
      roughness: 0.8,
      metalness: 0.02
    }),

    weatheredTimberLight: new THREE.MeshStandardMaterial({
      color: 0xb38f70,
      map: timberTex.map,
      normalMap: timberTex.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: timberTex.roughnessMap,
      roughness: 0.84,
      metalness: 0.02
    }),

    // 12. 城楼暗朱红做旧漆柱
    agedCinnabarWood: new THREE.MeshStandardMaterial({
      color: 0x8f392c,
      map: timberTex.map,
      normalMap: timberTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.66,
      metalness: 0.04
    }),

    // 13. 做旧灰靛粗麻商肆布棚（提亮灰蓝织物色泽，背阴亦见麻布肌理）
    indigoAwningCloth: new THREE.MeshStandardMaterial({
      color: 0xaac6e2,
      map: indigoTex.map,
      normalMap: indigoTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: indigoTex.roughnessMap,
      roughness: 0.88,
      metalness: 0.01,
      side: THREE.DoubleSide
    }),

    // 14. 粗陶水瓮、陶罐与铸铁件
    glazedTerracotta: new THREE.MeshStandardMaterial({
      color: 0x6e3f28,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 1.0
    }),

    matteClayJar: new THREE.MeshStandardMaterial({
      color: 0x9c6544,
      normalMap: rammedFineTex.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.65
    }),

    agedIron: new THREE.MeshStandardMaterial({
      color: 0x2c2623,
      roughness: 0.55,
      metalness: 0.65,
      envMapIntensity: 0.9
    }),

    // 15. 檐下暖橘小灯笼自发光材质
    lanternPaper: new THREE.MeshStandardMaterial({
      color: 0xffb35c,
      emissive: 0xff7b1f,
      emissiveIntensity: 2.2,
      roughness: 0.6,
      metalness: 0.0
    }),

    // 16. 墙根/檐下物理接触软阴影遮蔽带（加深微距落地厚重感）
    contactShadow: new THREE.MeshBasicMaterial({
      color: 0x120c07,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    })
  };

  return materials;
}

/**
 * 共享高精 3D 立体筒瓦坡屋顶生成器（自动铺设反宇微曲坡面、成排 3D 筒瓦垄、檐口瓦当与厚重灰泥屋脊）
 * @param {object} opts
 * @param {'gable'|'hip_gable'} opts.style 'gable' 悬山双坡顶 | 'hip_gable' 歇山四坡飞檐顶
 * @param {number} opts.width 屋身方向总宽（X）
 * @param {number} opts.depth 进深方向总深（Z）
 * @param {number} opts.height 屋脊高
 * @param {number} opts.curve 反宇下凹曲率 (0.12 ~ 0.24)
 * @param {object} opts.materials createBenchmarkMaterials 返回对象
 * @param {number} [opts.seed=1] 随机风化色差种子
 */
export function build3DTiledRoof({
  style = 'gable',
  width = 5.0,
  depth = 4.0,
  height = 1.45,
  curve = 0.16,
  materials,
  seed = 1
}) {
  const group = new THREE.Group();
  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  let s = (seed * 16807) % 2147483647;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // 反宇曲线：t=0 在屋脊(y=height)，t=1 在檐口(y=0)，中段微凹、檐口轻翘
  const roofY = (t) => {
    const base = (1 - t) * height;
    const sag = Math.sin(t * Math.PI) * height * curve;
    const flare = Math.pow(t, 3.2) * height * 0.08;
    return base - sag + flare;
  };

  if (style === 'gable') {
    // 1. 悬山双坡弯曲底瓦板
    const segU = 12;
    const segV = 12;
    for (const side of [-1, 1]) {
      const geo = new THREE.BufferGeometry();
      const verts = [];
      const uvs = [];
      const indices = [];
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const x = -halfW + u * width;
        for (let iv = 0; iv <= segV; iv++) {
          const t = iv / segV;
          const z = side * t * halfD;
          const y = roofY(t);
          verts.push(x, y, z);
          uvs.push(u * (width * 0.55), t * (halfD * 0.65));
        }
      }
      for (let iu = 0; iu < segU; iu++) {
        for (let iv = 0; iv < segV; iv++) {
          const a = iu * (segV + 1) + iv;
          const b = (iu + 1) * (segV + 1) + iv;
          const c = a + 1;
          const d = b + 1;
          if (side > 0) {
            indices.push(a, c, b, b, c, d);
          } else {
            indices.push(a, b, c, b, d, c);
          }
        }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const slopeMesh = new THREE.Mesh(geo, materials.slateRoofBase);
      slopeMesh.castShadow = true;
      slopeMesh.receiveShadow = true;
      group.add(slopeMesh);

      // 檐口封檐木板
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.11, 0.08),
        materials.darkWalnutTimber
      );
      fascia.position.set(0, roofY(1) - 0.04, side * (halfD - 0.03));
      fascia.castShadow = true;
      group.add(fascia);
    }

    // 山墙三角形木骨泥灰博风板
    for (const endSide of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(-halfD + 0.14, 0);
      for (let i = 4; i >= 0; i--) {
        const t = i / 4;
        shape.lineTo(-t * (halfD - 0.14), roofY(t) - 0.03);
      }
      for (let i = 1; i <= 4; i++) {
        const t = i / 4;
        shape.lineTo(t * (halfD - 0.14), roofY(t) - 0.03);
      }
      shape.closePath();
      const gGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
      gGeo.rotateY(Math.PI / 2);
      const gableWall = new THREE.Mesh(gGeo, materials.darkWalnutTimber);
      gableWall.position.set(endSide * (halfW - 0.16), 0, 0);
      gableWall.castShadow = true;
      gableWall.receiveShadow = true;
      group.add(gableWall);
    }

    // 2. 3D 实体筒瓦垄 + 檐口圆形瓦当（InstancedMesh 高密排布）
    const ribSpacing = 0.165;
    const ribCountPerSide = Math.max(6, Math.floor((width - 0.18) / ribSpacing));
    const segsAlongSlope = 4;
    const totalRibSegs = ribCountPerSide * 2 * segsAlongSlope;

    const cylGeo = new THREE.CylinderGeometry(0.036, 0.041, 1.0, 7, 1, false, 0, Math.PI);
    // 让半圆弧面朝外上方 (+Z in local before quaternion alignment)
    const ribInst = new THREE.InstancedMesh(cylGeo, materials.slateTileRib, totalRibSegs);
    ribInst.castShadow = true;
    ribInst.receiveShadow = true;

    const capGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.045, 10);
    capGeo.rotateX(Math.PI / 2);
    const capInst = new THREE.InstancedMesh(capGeo, materials.slateTileRib, ribCountPerSide * 2);
    capInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const upVec = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    let rIdx = 0;
    let cIdx = 0;

    for (const side of [-1, 1]) {
      for (let i = 0; i < ribCountPerSide; i++) {
        const x = -halfW + 0.12 + (i + 0.5) * ((width - 0.24) / ribCountPerSide);
        const rowShade = 0.72 + rand() * 0.34;
        for (let sg = 0; sg < segsAlongSlope; sg++) {
          const t0 = sg / segsAlongSlope;
          const t1 = (sg + 1) / segsAlongSlope;
          const z0 = side * t0 * halfD;
          const z1 = side * t1 * halfD;
          const y0 = roofY(t0) + 0.018;
          const y1 = roofY(t1) + 0.018;

          dirVec.set(0, y1 - y0, z1 - z0);
          const len = dirVec.length();
          dirVec.normalize();

          dummy.position.set(x, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
          dummy.quaternion.setFromUnitVectors(upVec, dirVec);
          dummy.scale.set(1, len * 1.03, 1);
          dummy.updateMatrix();
          ribInst.setMatrixAt(rIdx, dummy.matrix);

          const jitter = rowShade * (0.93 + rand() * 0.14);
          col.setRGB(0.56 * jitter, 0.65 * jitter, 0.73 * jitter);
          ribInst.setColorAt(rIdx, col);
          rIdx++;
        }

        // 檐口圆形瓦当
        dummy.position.set(x, roofY(1) + 0.022, side * halfD);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        capInst.setMatrixAt(cIdx, dummy.matrix);
        col.setRGB(0.58 * rowShade, 0.67 * rowShade, 0.75 * rowShade);
        capInst.setColorAt(cIdx, col);
        cIdx++;
      }
    }
    ribInst.instanceMatrix.needsUpdate = true;
    if (ribInst.instanceColor) ribInst.instanceColor.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
    group.add(ribInst, capInst);

    // 3. 厚重灰泥正脊与两端吻兽翘起
    const ridgeMain = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.08, 0.18, 0.16),
      materials.roofRidgeMortar
    );
    ridgeMain.position.set(0, height + 0.07, 0);
    ridgeMain.castShadow = true;
    ridgeMain.receiveShadow = true;
    group.add(ridgeMain);

    for (const endSide of [-1, 1]) {
      const finial = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.28, 0.2),
        materials.roofRidgeMortar
      );
      finial.position.set(endSide * (halfW - 0.04), height + 0.14, 0);
      finial.castShadow = true;
      group.add(finial);
    }

    return group;
  }

  // ========== 'hip_gable' 歇山飞檐大屋顶（城门主楼与敌楼专用，严格还原原图四角飞翘与高脊） ==========
  const ridgeHalfX = Math.max(0.6, halfW - halfD * 0.68);
  const gridN = 18;
  const geo = new THREE.BufferGeometry();
  const verts = [];
  const uvs = [];
  const indices = [];

  const evalHipPoint = (uNorm, vNorm) => {
    // uNorm, vNorm in [-1, 1]
    const xBase = uNorm * halfW;
    const zBase = vNorm * halfD;
    const tx = Math.max(0, (Math.abs(xBase) - ridgeHalfX) / Math.max(0.001, halfW - ridgeHalfX));
    const tz = Math.abs(zBase) / halfD;
    const t = Math.min(1, Math.max(tx, tz));

    // 四角翼角反宇飞翘加成（越靠近四角 |uNorm|*|vNorm|->1 越向上向外轻盈起翘！）
    const cornerWeight = Math.pow(Math.abs(uNorm) * Math.abs(vNorm), 2.1);
    const y = roofY(t) + cornerWeight * height * 0.24;
    const xFlare = xBase * (1 + cornerWeight * 0.055);
    const zFlare = zBase * (1 + cornerWeight * 0.055);
    return { x: xFlare, y, z: zFlare, t };
  };

  for (let ix = 0; ix <= gridN; ix++) {
    const u = (ix / gridN) * 2 - 1;
    for (let iz = 0; iz <= gridN; iz++) {
      const v = (iz / gridN) * 2 - 1;
      const p = evalHipPoint(u, v);
      verts.push(p.x, p.y, p.z);
      uvs.push((u * 0.5 + 0.5) * width * 0.6, (v * 0.5 + 0.5) * depth * 0.6);
    }
  }
  for (let ix = 0; ix < gridN; ix++) {
    for (let iz = 0; iz < gridN; iz++) {
      const a = ix * (gridN + 1) + iz;
      const b = (ix + 1) * (gridN + 1) + iz;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const hipMesh = new THREE.Mesh(geo, materials.slateRoofBase);
  hipMesh.castShadow = true;
  hipMesh.receiveShadow = true;
  group.add(hipMesh);

  // 歇山四面 3D 实体筒瓦垄（前后长坡 + 左右山花斜坡）
  const ribSpacing = 0.16;
  const frontRibCount = Math.floor((width - 0.3) / ribSpacing);
  const sideRibCount = Math.floor((depth - 0.3) / ribSpacing);
  const slopeSegs = 5;
  const maxInst = (frontRibCount * 2 + sideRibCount * 2) * slopeSegs;

  const cylGeo = new THREE.CylinderGeometry(0.034, 0.039, 1.0, 7);
  const ribInst = new THREE.InstancedMesh(cylGeo, materials.slateTileRib, maxInst);
  ribInst.castShadow = true;
  ribInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();
  let count = 0;

  // 前后坡筒瓦垄
  for (const sZ of [-1, 1]) {
    for (let i = 0; i < frontRibCount; i++) {
      const u = -0.95 + (i + 0.5) * (1.9 / frontRibCount);
      const xAbs = Math.abs(u * halfW);
      const vStart = xAbs <= ridgeHalfX ? 0 : (xAbs - ridgeHalfX) / Math.max(0.01, halfW - ridgeHalfX);
      if (vStart >= 0.94) continue;
      const shade = 0.72 + rand() * 0.34;

      for (let sg = 0; sg < slopeSegs; sg++) {
        const v0 = sZ * (vStart + (sg / slopeSegs) * (1 - vStart));
        const v1 = sZ * (vStart + ((sg + 1) / slopeSegs) * (1 - vStart));
        const p0 = evalHipPoint(u, v0);
        const p1 = evalHipPoint(u, v1);
        dirVec.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
        const len = dirVec.length();
        if (len < 0.02) continue;
        dirVec.normalize();

        dummy.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5 + 0.02, (p0.z + p1.z) * 0.5);
        dummy.quaternion.setFromUnitVectors(upVec, dirVec);
        dummy.scale.set(1, len * 1.04, 1);
        dummy.updateMatrix();
        ribInst.setMatrixAt(count, dummy.matrix);
        const j = shade * (0.94 + rand() * 0.12);
        col.setRGB(0.56 * j, 0.65 * j, 0.73 * j);
        ribInst.setColorAt(count, col);
        count++;
      }
    }
  }

  // 左右坡筒瓦垄
  for (const sX of [-1, 1]) {
    for (let i = 0; i < sideRibCount; i++) {
      const v = -0.94 + (i + 0.5) * (1.88 / sideRibCount);
      const uStart = ridgeHalfX / halfW + Math.abs(v) * (1 - ridgeHalfX / halfW);
      if (uStart >= 0.96) continue;
      const shade = 0.72 + rand() * 0.34;

      for (let sg = 0; sg < slopeSegs; sg++) {
        const u0 = sX * (uStart + (sg / slopeSegs) * (1 - uStart));
        const u1 = sX * (uStart + ((sg + 1) / slopeSegs) * (1 - uStart));
        const p0 = evalHipPoint(u0, v);
        const p1 = evalHipPoint(u1, v);
        dirVec.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
        const len = dirVec.length();
        if (len < 0.02) continue;
        dirVec.normalize();

        dummy.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5 + 0.02, (p0.z + p1.z) * 0.5);
        dummy.quaternion.setFromUnitVectors(upVec, dirVec);
        dummy.scale.set(1, len * 1.04, 1);
        dummy.updateMatrix();
        ribInst.setMatrixAt(count, dummy.matrix);
        const j = shade * (0.94 + rand() * 0.12);
        col.setRGB(0.56 * j, 0.65 * j, 0.73 * j);
        ribInst.setColorAt(count, col);
        count++;
      }
    }
  }

  ribInst.count = count;
  ribInst.instanceMatrix.needsUpdate = true;
  if (ribInst.instanceColor) ribInst.instanceColor.needsUpdate = true;
  group.add(ribInst);

  // 高耸灰泥正脊 + 吻兽 + 四条弯曲戗脊直达飞檐翼角
  const mainRidge = new THREE.Mesh(
    new THREE.BoxGeometry(ridgeHalfX * 2 + 0.24, 0.24, 0.2),
    materials.roofRidgeMortar
  );
  mainRidge.position.set(0, height + 0.1, 0);
  mainRidge.castShadow = true;
  group.add(mainRidge);

  for (const sX of [-1, 1]) {
    const owlFinial = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.38, 0.24),
      materials.roofRidgeMortar
    );
    owlFinial.position.set(sX * (ridgeHalfX + 0.04), height + 0.2, 0);
    owlFinial.castShadow = true;
    group.add(owlFinial);

    for (const sZ of [-1, 1]) {
      const curvePts = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const u = sX * ((ridgeHalfX / halfW) + t * (1 - ridgeHalfX / halfW));
        const v = sZ * t;
        const pt = evalHipPoint(u, v);
        curvePts.push(new THREE.Vector3(pt.x, pt.y + 0.055, pt.z));
      }
      const hipCurve = new THREE.CatmullRomCurve3(curvePts);
      const hipRidgeGeo = new THREE.TubeGeometry(hipCurve, 12, 0.068, 6, false);
      const hipRidgeMesh = new THREE.Mesh(hipRidgeGeo, materials.roofRidgeMortar);
      hipRidgeMesh.castShadow = true;
      group.add(hipRidgeMesh);
    }
  }

  return group;
}
