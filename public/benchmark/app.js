// 《河西守令》阳关城门微距写实视觉标杆 —— 总装启动器（收敛后 0% 负载保真驻留，交互瞬时唤醒）
import * as THREE from 'three';
import { createBenchmarkMaterials } from './materials.js';
import { createBenchmarkStage } from './stage.js';
import { buildFortressMonument } from './fortress.js';
import { buildStreetAndVernacular } from './street.js';

function bootstrapBenchmark() {
  const stageEl = document.getElementById('benchmark-stage');
  if (!stageEl) return;

  let pendingFrames = 0;
  let texTimer = null;

  function wakeRender(frames = 2, refreshShadow = false) {
    const targetFrames = stage?.isSoftware ? Math.min(frames, 2) : frames;
    pendingFrames = Math.max(pendingFrames, targetFrames);
    if (stage) {
      stage.markSceneDirty?.(refreshShadow);
    }
  }

  THREE.DefaultLoadingManager.onLoad = () => {
    if (texTimer) clearTimeout(texTimer);
    stageEl.dataset.texturesLoaded = 'true';
    wakeRender(2, true);
  };

  const stage = createBenchmarkStage(stageEl);
  const materials = createBenchmarkMaterials(stage.renderer);

  const fortress = buildFortressMonument(materials);
  const street = buildStreetAndVernacular(materials);

  if (fortress?.group) stage.scene.add(fortress.group);
  else if (fortress?.isObject3D) stage.scene.add(fortress);

  if (street?.group) stage.scene.add(street.group);
  else if (street?.isObject3D) stage.scene.add(street);

  // 外围无缝瀚海远景沙坪裙边（彻底消除 30m 沙盘边缘在微距移轴顶角露出的几何方角切线）
  const apronTex = materials.desertGround.map.clone();
  apronTex.needsUpdate = true;
  apronTex.repeat.set(24, 24);
  const apronNormal = materials.desertGround.normalMap.clone();
  apronNormal.needsUpdate = true;
  apronNormal.repeat.set(24, 24);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0xf4e3c8,
    map: apronTex,
    normalMap: apronNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.96,
    metalness: 0.0
  });
  const apronGeo = new THREE.PlaneGeometry(110, 110, 24, 24);
  apronGeo.rotateX(-Math.PI / 2);
  // 中心微压低 -0.09m 绝不穿透街心主地形，外缘在 16m 外自然缓升形成远方微沙丘过渡
  const aPos = apronGeo.attributes.position;
  for (let i = 0; i < aPos.count; i++) {
    const ax = aPos.getX(i);
    const az = aPos.getZ(i);
    const cheb = Math.max(Math.abs(ax), Math.abs(az));
    const outerLift = Math.max(0, cheb - 14.8) * 0.035 + Math.sin(ax * 0.14 + az * 0.11) * Math.max(0, (cheb - 15.0) * 0.015);
    aPos.setY(i, -0.08 + outerLift);
  }
  apronGeo.computeVertexNormals();
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.receiveShadow = true;
  stage.scene.add(apronMesh);

  fortress?.update?.(1.2, 0.016);
  street?.update?.(1.2, 0.016);
  stage.markSceneDirty?.(true);

  if (!stage.isSoftware) {
    pendingFrames = 3;
  } else {
    // 保底定时器：万一某贴图缓存直通未触发 onLoad，1.4s 后强制渲染
    texTimer = setTimeout(() => {
      if (stageEl.dataset.texturesLoaded !== 'true') {
        stageEl.dataset.texturesLoaded = 'fallback';
        wakeRender(2, true);
      }
    }, 1400);
  }

  // 隔离右下角控制栏指针冒泡
  const studioDock = document.querySelector('.studio-dock');
  if (studioDock) {
    for (const evt of ['pointerdown', 'mousedown', 'click', 'wheel']) {
      studioDock.addEventListener(evt, (e) => e.stopPropagation());
    }
  }

  stage.controls?.addEventListener?.('change', () => wakeRender(2, false));
  stageEl.addEventListener('pointerdown', () => wakeRender(2, false), { passive: true });
  stageEl.addEventListener('pointermove', (e) => {
    if (e.buttons !== 0) wakeRender(2, false);
  }, { passive: true });
  stageEl.addEventListener('wheel', () => wakeRender(3, false), { passive: true });
  window.addEventListener('keydown', () => wakeRender(8, false));
  window.addEventListener('resize', () => {
    stage.resize?.();
    wakeRender(2, false);
  });

  function syncLanternGlow(mode) {
    if (materials.lanternPaper) {
      materials.lanternPaper.emissiveIntensity =
        mode === 'lantern_night' ? 4.2 : mode === 'dusk_amber' ? 2.8 : 1.5;
    }
  }
  syncLanternGlow('morning_gold');

  const btnHero = document.getElementById('btn-hero-view');
  const btnMorning = document.getElementById('btn-sun-morning');
  const btnDusk = document.getElementById('btn-sun-dusk');
  const btnNight = document.getElementById('btn-sun-night');
  const btnTilt = document.getElementById('btn-toggle-tilt');
  const btnAo = document.getElementById('btn-toggle-ao');

  const sunBtns = [
    ['morning_gold', btnMorning],
    ['dusk_amber', btnDusk],
    ['lantern_night', btnNight]
  ];

  function activateSunMode(mode) {
    stage.setSunTime?.(mode);
    syncLanternGlow(mode);
    for (const [m, btn] of sunBtns) {
      if (btn) btn.classList.toggle('is-active', m === mode);
    }
    wakeRender(2, true);
  }

  btnHero?.addEventListener('click', () => {
    stage.resetHeroView?.(false);
    wakeRender(stage.isSoftware ? 2 : 40, false);
  });

  for (const [mode, btn] of sunBtns) {
    btn?.addEventListener('click', () => activateSunMode(mode));
  }

  let tiltEnabled = true;
  btnTilt?.addEventListener('click', () => {
    tiltEnabled = !tiltEnabled;
    stage.setTiltShift?.(tiltEnabled);
    btnTilt.classList.toggle('is-active', tiltEnabled);
    wakeRender(1, false);
  });

  let aoEnabled = true;
  btnAo?.addEventListener('click', () => {
    aoEnabled = !aoEnabled;
    stage.setAoEnabled?.(aoEnabled);
    btnAo.classList.toggle('is-active', aoEnabled);
    wakeRender(1, false);
  });

  let lastTime = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (pendingFrames <= 0) {
      return;
    }
    pendingFrames--;

    if (!stage.isSoftware) {
      const elapsed = now * 0.001;
      fortress?.update?.(elapsed, dt);
      street?.update?.(elapsed, dt);
    }
    const camMoved = stage.update?.(dt);
    if (camMoved && !stage.isSoftware) {
      pendingFrames = Math.max(pendingFrames, 2);
    }
    stage.render?.();
  }
  requestAnimationFrame(tick);

  window.__BENCHMARK__ = {
    stage,
    materials,
    fortress,
    street,
    activateSunMode,
    wakeRender
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapBenchmark);
} else {
  bootstrapBenchmark();
}
