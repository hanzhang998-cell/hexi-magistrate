// 《河西守令》移轴微缩渲染管线、三态昼夜光影与边塞天象系统
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  DAY_PHASES,
  WEATHER_TYPES,
  PALETTE
} from './contracts.js';

// 自研移轴微缩散景 + 暖金胶片微缩调色 + 极轻柔暗角后处理着色器（运行于线性 HDR 空间，接 OutputPass ACES 映射）
export const TiltShiftDioramaShader = {
  name: 'TiltShiftDioramaShader',
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uBlurStrength: { value: 1.0 },
    uFocusCenter: { value: 0.50 },
    uFocusBandHalf: { value: 0.22 }, // 清晰焦点带覆盖 uv.y [0.28, 0.72]
    uMaxBlurPx: { value: 13.5 },
    uWarmTint: { value: new THREE.Vector3(1.028, 1.004, 0.962) },
    uContrast: { value: 1.062 },
    uSaturation: { value: 1.055 },
    uVignette: { value: 0.155 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uBlurStrength;
    uniform float uFocusCenter;
    uniform float uFocusBandHalf;
    uniform float uMaxBlurPx;
    uniform vec3 uWarmTint;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;

    varying vec2 vUv;

    // 20 采样黄金角 Vogel 圆盘散景核，营造真实移轴微距镜头光学虚化光斑
    vec3 sampleTiltShiftBokeh(vec2 uv, float radiusPx) {
      vec4 centerTap = texture2D(tDiffuse, uv);
      if (radiusPx < 0.35) {
        return centerTap.rgb;
      }

      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      float centerLuma = dot(centerTap.rgb, vec3(0.2126, 0.7152, 0.0722));
      float totalWeight = 1.15;
      vec3 acc = centerTap.rgb * totalWeight;

      const int TAP_COUNT = 20;
      const float GOLDEN_ANGLE = 2.39996323;

      for (int i = 0; i < TAP_COUNT; i++) {
        float fi = float(i);
        float rNorm = sqrt((fi + 0.5) / float(TAP_COUNT));
        float theta = fi * GOLDEN_ANGLE;
        vec2 dir = vec2(cos(theta), sin(theta));
        vec2 sampleUv = clamp(uv + dir * (rNorm * radiusPx) * texel, vec2(0.001), vec2(0.999));

        vec3 sCol = texture2D(tDiffuse, sampleUv).rgb;
        float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));

        // 线性 HDR 高光散景轻微提权，使灯笼、飞檐反光与陶瓮高光化作柔润圆斑
        float apertureFalloff = 1.0 - 0.20 * rNorm * rNorm;
        float bokehHighlight = 1.0 + smoothstep(0.85, 3.2, max(luma, centerLuma * 0.35)) * 0.42;
        float w = apertureFalloff * bokehHighlight;

        acc += sCol * w;
        totalWeight += w;
      }

      return acc / max(totalWeight, 0.0001);
    }

    void main() {
      // 计算上下缘平滑移轴弥散圆系数（uv.y < 0.28 与 uv.y > 0.72 平滑过渡增强）
      float distFromFocus = abs(vUv.y - uFocusCenter);
      float rawCoc = smoothstep(uFocusBandHalf, uFocusBandHalf + 0.26, distFromFocus);
      // 画面底部近景略微增强微距浅景深感
      float nearBoost = mix(1.08, 0.96, vUv.y);
      float coc = pow(rawCoc, 1.22) * nearBoost * uBlurStrength;

      float resScale = clamp(uResolution.y / 900.0, 0.65, 1.45);
      float radiusPx = coc * uMaxBlurPx * resScale;

      vec3 col = sampleTiltShiftBokeh(vUv, radiusPx);

      // 微缩模型级暖金胶片微调色（保持线性 HDR 高光不裁切，交由 OutputPass ACES 自然滚降）
      col = max(col * uWarmTint, vec3(0.0));

      const float MID_GRAY = 0.18;
      col = MID_GRAY * pow(max(col / MID_GRAY, vec3(0.00001)), vec3(uContrast));

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(mix(vec3(luma), col, uSaturation), vec3(0.0));

      // 极轻柔案头沙盘暗角润色
      vec2 vigCoord = (vUv - 0.5) * vec2(1.04, 0.96);
      float vig = clamp(1.0 - dot(vigCoord, vigCoord) * uVignette, 0.74, 1.0);
      col *= vig;

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

// 3D 漫天飞沙粒子系统（黄沙漫卷 & 焚风轻尘）
function createSandstormParticleSystem() {
  const PARTICLE_COUNT = 2800;
  const BOX_HALF = 43.0;
  const BOX_SPAN = BOX_HALF * 2.0;

  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const seeds = new Float32Array(PARTICLE_COUNT * 3); // x: speedFactor, y: sizeFactor, z: kind(细沙/沙雾团)

  // 确定性伪随机，保证每次生成沙暴质感稳定匀称
  let rng = 0x5f3759df;
  const nextRand = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return ((rng >>> 0) % 100000) / 100000;
  };

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const isDustPuff = i >= PARTICLE_COUNT * 0.74;
    const heightCurve = Math.pow(nextRand(), isDustPuff ? 1.25 : 1.75);

    positions[i3] = (nextRand() * 2.0 - 1.0) * BOX_HALF;
    positions[i3 + 1] = 0.2 + heightCurve * (isDustPuff ? 18.5 : 14.5);
    positions[i3 + 2] = (nextRand() * 2.0 - 1.0) * BOX_HALF;

    seeds[i3] = 0.68 + nextRand() * 0.78; // 横掠速度倍率
    seeds[i3 + 1] = isDustPuff ? (15.0 + nextRand() * 17.0) : (2.0 + nextRand() * 3.1);
    seeds[i3 + 2] = isDustPuff ? 1.0 : 0.0;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    name: 'HexiSandstormPointsMaterial',
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uWindSpeed: { value: 26.0 },
      uPixelRatio: { value: 1.0 },
      uViewportHeight: { value: 720.0 },
      uSandColor: { value: new THREE.Color(PALETTE.sandLight) },
      uBoxHalf: { value: BOX_HALF },
      uBoxSpan: { value: BOX_SPAN }
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uWindSpeed;
      uniform float uPixelRatio;
      uniform float uViewportHeight;
      uniform float uBoxHalf;
      uniform float uBoxSpan;

      varying float vEdgeFade;
      varying float vKind;
      varying float vSeedPhase;

      void main() {
        float speed = uWindSpeed * aSeed.x;
        vKind = aSeed.z;
        vSeedPhase = aSeed.x * 19.7 + position.y * 0.7;

        // 自西向东 (+X) 疾掠沙盘，夹带微偏东南 (+Z) 的阵风与高低起伏湍流
        vec3 p = position;
        float gust = sin(uTime * 1.9 + position.z * 0.14 + aSeed.x * 6.2831) * 1.85;
        p.x = mod(p.x + uTime * speed + gust + uBoxHalf, uBoxSpan) - uBoxHalf;
        p.z = mod(p.z + uTime * (speed * 0.24) + cos(uTime * 1.3 + aSeed.x * 9.1) * 1.1 + uBoxHalf, uBoxSpan) - uBoxHalf;
        p.y = max(0.15, p.y + sin(uTime * 3.1 + p.x * 0.18 + vSeedPhase) * (vKind > 0.5 ? 0.65 : 0.32));

        // 沙盘四周边缘柔和渐隐，杜绝粒子突兀闪现
        float fadeX = smoothstep(uBoxHalf, uBoxHalf - 11.0, abs(p.x));
        float fadeZ = smoothstep(uBoxHalf, uBoxHalf - 11.0, abs(p.z));
        float fadeY = smoothstep(0.05, 0.9, p.y);
        vEdgeFade = fadeX * fadeZ * fadeY;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float dist = max(-mvPosition.z, 8.0);
        float projScale = (uViewportHeight / 720.0) * (72.0 / dist);
        gl_PointSize = clamp(aSeed.y * projScale, 1.2, 46.0) * uPixelRatio;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uSandColor;

      varying float vEdgeFade;
      varying float vKind;
      varying float vSeedPhase;

      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        // 细沙颗粒沿风向略呈流线椭圆，沙尘团呈柔边云絮
        if (vKind < 0.5) {
          c.y *= 1.55;
        }
        float r2 = dot(c, c);
        if (r2 > 0.25) discard;

        float radial = 1.0 - smoothstep(0.02, 0.25, r2);
        float baseAlpha = vKind > 0.5 ? (radial * radial * 0.20) : (radial * 0.72);
        float variation = 0.86 + 0.14 * sin(vSeedPhase);
        float alpha = baseAlpha * uOpacity * vEdgeFade;

        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uSandColor * variation, alpha);
      }
    `
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'HexiSandstormParticles';
  points.frustumCulled = false;
  points.renderOrder = 920;
  points.visible = false;
  return { points, material, geometry };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function isKeyDown(keysPressed, ...codes) {
  if (!keysPressed) return false;
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    if (typeof keysPressed.has === 'function') {
      if (keysPressed.has(code)) return true;
    } else if (typeof keysPressed === 'object' && keysPressed[code]) {
      return true;
    }
  }
  return false;
}

// 三态昼夜关键帧预设（严格对标参考图：暖杏黄底雾 × 低角度暖金斜阳 × 青灰瓦顶清冷天光补光）
const ATMOSPHERE_ANCHORS = {
  dawn: {
    bg: new THREE.Color(0xdcb48c),
    fogColor: new THREE.Color(0xdcb48c),
    fogDensity: 0.0029,
    sunPos: new THREE.Vector3(24, 19, 50),
    sunColor: new THREE.Color(0xffc78e),
    sunIntensity: 1.85,
    hemiSky: new THREE.Color(0xf6d8b4),
    hemiGround: new THREE.Color(0xa66e44),
    hemiIntensity: 0.68,
    rimColor: new THREE.Color(0x88b4dc),
    rimIntensity: 0.62,
    exposure: 1.03,
    bloomStrength: 0.19,
    bloomThreshold: 1.08,
    bloomRadius: 0.45,
    warmTint: new THREE.Vector3(1.036, 1.002, 0.955),
    sandColor: new THREE.Color(0xd7a86e)
  },
  day: {
    bg: new THREE.Color(0xe6cda6),
    fogColor: new THREE.Color(0xe6cda6),
    fogDensity: 0.0023,
    // 低角度暖金斜阳：同时照亮 +Z 与 +X 夯土墙面形成 3:1 立体明暗比，并向城楼右后上方投出深邃长影
    sunPos: new THREE.Vector3(18, 28, 52),
    sunColor: new THREE.Color(0xfff0d0),
    sunIntensity: 2.48,
    hemiSky: new THREE.Color(0xfce7c6),
    hemiGround: new THREE.Color(0xba7d4d),
    hemiIntensity: 0.78,
    // 背光侧冷青蓝天光补光，令深青灰筒瓦屋脊泛出参考图标志性清冷高光
    rimColor: new THREE.Color(0x8ec3e8),
    rimIntensity: 0.72,
    exposure: 1.06,
    bloomStrength: 0.13,
    bloomThreshold: 1.20,
    bloomRadius: 0.40,
    warmTint: new THREE.Vector3(1.028, 1.004, 0.962),
    sandColor: new THREE.Color(0xdcb478)
  },
  dusk: {
    bg: new THREE.Color(0xd79b66),
    fogColor: new THREE.Color(0xd79b66),
    fogDensity: 0.0033,
    // 鎏金夕照：太阳角度压得更低，琥珀橘红斜阳拉出悠长暖影
    sunPos: new THREE.Vector3(-14, 16.5, 54),
    sunColor: new THREE.Color(0xff9445),
    sunIntensity: 2.12,
    hemiSky: new THREE.Color(0xf2b57e),
    hemiGround: new THREE.Color(0x8f5130),
    hemiIntensity: 0.64,
    rimColor: new THREE.Color(0x769ad1),
    rimIntensity: 0.66,
    exposure: 1.04,
    bloomStrength: 0.23,
    bloomThreshold: 1.02,
    bloomRadius: 0.48,
    warmTint: new THREE.Vector3(1.055, 0.994, 0.936),
    sandColor: new THREE.Color(0xce8a4b)
  },
  nightCurfew: {
    bg: new THREE.Color(0x162234),
    fogColor: new THREE.Color(0x172437),
    fogDensity: 0.0040,
    // 边关冷月：清冷靛蓝银月斜照，屋瓦轮廓分明，长影幽静
    sunPos: new THREE.Vector3(-24, 32, 44),
    sunColor: new THREE.Color(0x80ace4),
    sunIntensity: 0.64,
    hemiSky: new THREE.Color(0x3a5680),
    hemiGround: new THREE.Color(0x231d1b),
    hemiIntensity: 0.44,
    rimColor: new THREE.Color(0x527eb8),
    rimIntensity: 0.46,
    exposure: 0.96,
    bloomStrength: 0.35,
    bloomThreshold: 0.78,
    bloomRadius: 0.54,
    warmTint: new THREE.Vector3(0.972, 0.996, 1.042),
    sandColor: new THREE.Color(0x4a453f)
  },
  nightMarket: {
    bg: new THREE.Color(0x1f283b),
    fogColor: new THREE.Color(0x222b3e),
    fogDensity: 0.0037,
    sunPos: new THREE.Vector3(-24, 32, 44),
    sunColor: new THREE.Color(0x8cb3e6),
    sunIntensity: 0.70,
    // 灯火夜市开启：地反光与泛光更温暖柔和，衬托满城商肆串灯与灯笼暖晕
    hemiSky: new THREE.Color(0x465f86),
    hemiGround: new THREE.Color(0x5c3920),
    hemiIntensity: 0.54,
    rimColor: new THREE.Color(0x5c85bd),
    rimIntensity: 0.48,
    exposure: 1.01,
    bloomStrength: 0.48,
    bloomThreshold: 0.68,
    bloomRadius: 0.62,
    warmTint: new THREE.Vector3(1.012, 0.998, 1.008),
    sandColor: new THREE.Color(0x5e4f3f)
  }
};

export function createRendererSystem(containerEl) {
  const getViewportSize = () => {
    const width = Math.max(
      1,
      (containerEl && containerEl.clientWidth) || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280
    );
    const height = Math.max(
      1,
      (containerEl && containerEl.clientHeight) || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720
    );
    return { width, height };
  };

  const initialSize = getViewportSize();
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);

  // 1. 场景与背景远雾
  const scene = new THREE.Scene();
  scene.background = ATMOSPHERE_ANCHORS.day.bg.clone();
  scene.fog = new THREE.FogExp2(ATMOSPHERE_ANCHORS.day.fogColor.getHex(), ATMOSPHERE_ANCHORS.day.fogDensity);

  // 2. 长焦微缩等轴测感透视相机（窄 FOV 22° 消除近大远小透视畸变）
  const camera = new THREE.PerspectiveCamera(22, initialSize.width / initialSize.height, 1.0, 380.0);

  // 3. WebGL 渲染器（PCFSoftShadowMap + ACESFilmicToneMapping）
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(initialSize.width, initialSize.height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = ATMOSPHERE_ANCHORS.day.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  if (containerEl && typeof containerEl.appendChild === 'function') {
    containerEl.appendChild(renderer.domElement);
  }

  // 4. 三点微缩摄影棚级布光（暖沙天光地反 + 高精度低斜阳主光 + 背光侧冷青蓝瓦面补光）
  const hemiLight = new THREE.HemisphereLight(
    ATMOSPHERE_ANCHORS.day.hemiSky.getHex(),
    ATMOSPHERE_ANCHORS.day.hemiGround.getHex(),
    ATMOSPHERE_ANCHORS.day.hemiIntensity
  );
  hemiLight.position.set(0, 48, 0);
  scene.add(hemiLight);

  const mainLight = new THREE.DirectionalLight(
    ATMOSPHERE_ANCHORS.day.sunColor.getHex(),
    ATMOSPHERE_ANCHORS.day.sunIntensity
  );
  mainLight.position.copy(ATMOSPHERE_ANCHORS.day.sunPos);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.set(2048, 2048);
  mainLight.shadow.camera.near = 4;
  mainLight.shadow.camera.far = 165;
  mainLight.shadow.camera.left = -38;
  mainLight.shadow.camera.right = 38;
  mainLight.shadow.camera.top = 38;
  mainLight.shadow.camera.bottom = -38;
  mainLight.shadow.bias = -0.0004;
  mainLight.shadow.normalBias = 0.02;
  mainLight.shadow.radius = 2.1;
  mainLight.target.position.set(0, 0, 0);
  scene.add(mainLight);
  scene.add(mainLight.target);

  const rimFillLight = new THREE.DirectionalLight(
    ATMOSPHERE_ANCHORS.day.rimColor.getHex(),
    ATMOSPHERE_ANCHORS.day.rimIntensity
  );
  rimFillLight.position.set(-38, 34, -34);
  rimFillLight.castShadow = false;
  scene.add(rimFillLight);

  // 5. 3D 沙暴飞沙粒子层
  const sandstorm = createSandstormParticleSystem();
  sandstorm.material.uniforms.uPixelRatio.value = dpr;
  sandstorm.material.uniforms.uViewportHeight.value = initialSize.height;
  scene.add(sandstorm.points);

  // 6. WebGL 移轴后处理管线：RenderPass -> UnrealBloomPass -> TiltShiftDioramaShader -> OutputPass
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(initialSize.width, initialSize.height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(initialSize.width, initialSize.height),
    ATMOSPHERE_ANCHORS.day.bloomStrength,
    ATMOSPHERE_ANCHORS.day.bloomRadius,
    ATMOSPHERE_ANCHORS.day.bloomThreshold
  );
  composer.addPass(bloomPass);

  const tiltShiftPass = new ShaderPass(TiltShiftDioramaShader);
  tiltShiftPass.uniforms.uResolution.value.set(initialSize.width * dpr, initialSize.height * dpr);
  composer.addPass(tiltShiftPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // 7. 相机轨道与焦点阻尼状态（焦点限制在 [-30, 30]，距离 [32, 125]，默认俯仰 0.66 rad，方位角 PI/4）
  const FOCUS_LIMIT = 30.0;
  const MIN_DISTANCE = 32.0;
  const MAX_DISTANCE = 125.0;
  const MIN_PITCH = 0.38;
  const MAX_PITCH = 1.16;

  const controlsState = {
    target: new THREE.Vector3(0, 0, 0),
    yaw: Math.PI / 4,
    pitch: 0.66,
    distance: 72.0
  };

  const desired = {
    target: controlsState.target.clone(),
    yaw: controlsState.yaw,
    pitch: controlsState.pitch,
    distance: controlsState.distance
  };

  const lastSynced = {
    target: controlsState.target.clone(),
    yaw: controlsState.yaw,
    pitch: controlsState.pitch,
    distance: controlsState.distance
  };

  const syncCameraTransform = () => {
    const cosPitch = Math.cos(controlsState.pitch);
    const sinPitch = Math.sin(controlsState.pitch);
    const sinYaw = Math.sin(controlsState.yaw);
    const cosYaw = Math.cos(controlsState.yaw);

    camera.position.set(
      controlsState.target.x + cosPitch * sinYaw * controlsState.distance,
      controlsState.target.y + sinPitch * controlsState.distance,
      controlsState.target.z + cosPitch * cosYaw * controlsState.distance
    );
    camera.lookAt(controlsState.target);
    camera.updateMatrixWorld();
  };

  syncCameraTransform();

  // 移轴虚化平滑开关
  let tiltShiftEnabled = true;
  let targetBlurStrength = 1.0;
  let currentBlurStrength = 1.0;

  function setTiltShift(enabled) {
    tiltShiftEnabled = Boolean(enabled);
    targetBlurStrength = tiltShiftEnabled ? 1.0 : 0.0;
    return tiltShiftEnabled;
  }

  // 天象与昼夜平滑插值工作变量
  const curAtmo = {
    bg: ATMOSPHERE_ANCHORS.day.bg.clone(),
    fogColor: ATMOSPHERE_ANCHORS.day.fogColor.clone(),
    fogDensity: ATMOSPHERE_ANCHORS.day.fogDensity,
    sunPos: ATMOSPHERE_ANCHORS.day.sunPos.clone(),
    sunColor: ATMOSPHERE_ANCHORS.day.sunColor.clone(),
    sunIntensity: ATMOSPHERE_ANCHORS.day.sunIntensity,
    hemiSky: ATMOSPHERE_ANCHORS.day.hemiSky.clone(),
    hemiGround: ATMOSPHERE_ANCHORS.day.hemiGround.clone(),
    hemiIntensity: ATMOSPHERE_ANCHORS.day.hemiIntensity,
    rimColor: ATMOSPHERE_ANCHORS.day.rimColor.clone(),
    rimIntensity: ATMOSPHERE_ANCHORS.day.rimIntensity,
    exposure: ATMOSPHERE_ANCHORS.day.exposure,
    bloomStrength: ATMOSPHERE_ANCHORS.day.bloomStrength,
    bloomThreshold: ATMOSPHERE_ANCHORS.day.bloomThreshold,
    bloomRadius: ATMOSPHERE_ANCHORS.day.bloomRadius,
    warmTint: ATMOSPHERE_ANCHORS.day.warmTint.clone(),
    sandColor: ATMOSPHERE_ANCHORS.day.sandColor.clone(),
    sandOpacity: 0.0,
    windSpeed: 18.0
  };

  const _tmpBg = new THREE.Color();
  const _tmpFog = new THREE.Color();
  const _tmpSunCol = new THREE.Color();
  const _tmpHemiSky = new THREE.Color();
  const _tmpHemiGround = new THREE.Color();
  const _tmpRimCol = new THREE.Color();
  const _tmpSandCol = new THREE.Color();
  const _tmpWeatherColor = new THREE.Color();
  const _tmpSunPos = new THREE.Vector3();
  const _tmpWarmTint = new THREE.Vector3();

  let elapsedAtmoTime = 0;

  function blendAnchors(a, b, t, out) {
    out.bg.copy(a.bg).lerp(b.bg, t);
    out.fogColor.copy(a.fogColor).lerp(b.fogColor, t);
    out.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);
    out.sunPos.copy(a.sunPos).lerp(b.sunPos, t);
    // 太阳/月亮交接时保持足够天顶高度，防止极低仰角投影撕裂
    out.sunPos.y = Math.max(14.5, out.sunPos.y);
    out.sunColor.copy(a.sunColor).lerp(b.sunColor, t);
    out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
    out.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, t);
    out.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, t);
    out.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
    out.rimColor.copy(a.rimColor).lerp(b.rimColor, t);
    out.rimIntensity = THREE.MathUtils.lerp(a.rimIntensity, b.rimIntensity, t);
    out.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t);
    out.bloomStrength = THREE.MathUtils.lerp(a.bloomStrength, b.bloomStrength, t);
    out.bloomThreshold = THREE.MathUtils.lerp(a.bloomThreshold, b.bloomThreshold, t);
    out.bloomRadius = THREE.MathUtils.lerp(a.bloomRadius, b.bloomRadius, t);
    out.warmTint.copy(a.warmTint).lerp(b.warmTint, t);
    out.sandColor.copy(a.sandColor).lerp(b.sandColor, t);
  }

  const _targetAtmo = {
    bg: _tmpBg,
    fogColor: _tmpFog,
    fogDensity: 0.0023,
    sunPos: _tmpSunPos,
    sunColor: _tmpSunCol,
    sunIntensity: 2.48,
    hemiSky: _tmpHemiSky,
    hemiGround: _tmpHemiGround,
    hemiIntensity: 0.78,
    rimColor: _tmpRimCol,
    rimIntensity: 0.72,
    exposure: 1.06,
    bloomStrength: 0.13,
    bloomThreshold: 1.20,
    bloomRadius: 0.40,
    warmTint: _tmpWarmTint,
    sandColor: _tmpSandCol
  };

  function resolveEffectiveProgress(dayProgress, phase) {
    const canonical =
      phase === DAY_PHASES.NIGHT ? 0.84 :
      phase === DAY_PHASES.DUSK ? 0.58 :
      0.24;

    if (typeof dayProgress !== 'number' || !Number.isFinite(dayProgress)) {
      return canonical;
    }

    const p = ((dayProgress % 1) + 1) % 1;
    if (!phase) return p;

    // 若外部只强制指定了 phase 而未同步更新 dayProgress，自动兼容显式 phase
    const matchesPhase =
      (phase === DAY_PHASES.DAY && (p <= 0.52 || p >= 0.96)) ||
      (phase === DAY_PHASES.DUSK && p >= 0.44 && p <= 0.74) ||
      (phase === DAY_PHASES.NIGHT && p >= 0.66);

    return matchesPhase ? p : canonical;
  }

  function updateAtmosphere({
    dayProgress,
    phase = DAY_PHASES.DAY,
    weather = WEATHER_TYPES.CLEAR,
    nightMarketActive = false,
    dt = 0.016
  } = {}) {
    const safeDt = clamp(typeof dt === 'number' && Number.isFinite(dt) ? dt : 0.016, 0.001, 0.25);
    elapsedAtmoTime += safeDt;

    const p = resolveEffectiveProgress(dayProgress, phase);
    const nightAnchor = nightMarketActive ? ATMOSPHERE_ANCHORS.nightMarket : ATMOSPHERE_ANCHORS.nightCurfew;

    // 按昼夜进度连续平滑过渡：破晓(0..0.08) -> 晴昼斜阳(0.08..0.45) -> 鎏金夕照(0.45..0.68) -> 边关夜色(0.68..0.94) -> 破晓前(0.94..1.0)
    if (p < 0.08) {
      const t = smoothstep(0.0, 0.08, p);
      blendAnchors(ATMOSPHERE_ANCHORS.dawn, ATMOSPHERE_ANCHORS.day, t, _targetAtmo);
    } else if (p < 0.45) {
      blendAnchors(ATMOSPHERE_ANCHORS.day, ATMOSPHERE_ANCHORS.day, 0, _targetAtmo);
      // 日间太阳微幅东向西巡移，阴影鲜活流动且始终保持低角度斜阳美感
      const arc = (p - 0.08) / 0.37;
      _targetAtmo.sunPos.set(
        THREE.MathUtils.lerp(24, 8, arc),
        26.5 + Math.sin(arc * Math.PI) * 3.5,
        52
      );
    } else if (p < 0.54) {
      const t = smoothstep(0.45, 0.54, p);
      blendAnchors(ATMOSPHERE_ANCHORS.day, ATMOSPHERE_ANCHORS.dusk, t, _targetAtmo);
    } else if (p < 0.67) {
      const arc = (p - 0.54) / 0.13;
      blendAnchors(ATMOSPHERE_ANCHORS.dusk, ATMOSPHERE_ANCHORS.dusk, 0, _targetAtmo);
      _targetAtmo.sunPos.set(
        THREE.MathUtils.lerp(-8, -20, arc),
        THREE.MathUtils.lerp(18.0, 14.8, arc),
        54
      );
    } else if (p < 0.74) {
      const t = smoothstep(0.67, 0.74, p);
      blendAnchors(ATMOSPHERE_ANCHORS.dusk, nightAnchor, t, _targetAtmo);
    } else if (p < 0.94) {
      blendAnchors(nightAnchor, nightAnchor, 0, _targetAtmo);
      const lunarArc = (p - 0.74) / 0.20;
      _targetAtmo.sunPos.set(
        THREE.MathUtils.lerp(-26, -14, lunarArc),
        31.5 + Math.sin(lunarArc * Math.PI) * 2.5,
        44
      );
    } else {
      const t = smoothstep(0.94, 1.0, p);
      blendAnchors(nightAnchor, ATMOSPHERE_ANCHORS.dawn, t, _targetAtmo);
    }

    // 叠加天象修正（clear 碧空晴沙 | dry_wind 焚风旱象 | sandstorm 黄沙漫卷）
    const isNightLike = p >= 0.70 && p < 0.95;
    let targetSandOpacity = 0.0;
    let targetWindSpeed = 16.0;

    if (weather === WEATHER_TYPES.DRY_WIND) {
      // 焚风旱象：燥热金黄薄霾，日光更炽烈微黄
      _tmpWeatherColor.setHex(isNightLike ? 0x3b3124 : 0xe0b56d);
      _targetAtmo.bg.lerp(_tmpWeatherColor, isNightLike ? 0.28 : 0.42);
      _targetAtmo.fogColor.lerp(_tmpWeatherColor, isNightLike ? 0.35 : 0.55);
      _targetAtmo.fogDensity = Math.max(_targetAtmo.fogDensity, isNightLike ? 0.0054 : 0.0058);
      _targetAtmo.sunColor.lerp(_tmpWeatherColor, 0.22);
      _targetAtmo.sunIntensity *= 1.04;
      _targetAtmo.warmTint.set(
        _targetAtmo.warmTint.x * 1.025,
        _targetAtmo.warmTint.y * 0.996,
        _targetAtmo.warmTint.z * 0.952
      );
      targetSandOpacity = 0.16;
      targetWindSpeed = 22.0;
    } else if (weather === WEATHER_TYPES.SANDSTORM) {
      // 黄沙漫卷：浓黄沙雾笼罩、日光显著压暗、漫天飞沙横吹整个沙盘
      _tmpWeatherColor.setHex(isNightLike ? 0x382e22 : 0xc79856);
      _targetAtmo.bg.lerp(_tmpWeatherColor, isNightLike ? 0.58 : 0.76);
      _targetAtmo.fogColor.lerp(_tmpWeatherColor, isNightLike ? 0.65 : 0.82);
      _targetAtmo.fogDensity = isNightLike ? 0.0108 : 0.0118;
      _targetAtmo.sunIntensity *= isNightLike ? 0.72 : 0.56;
      _targetAtmo.hemiSky.lerp(_tmpWeatherColor, 0.62);
      _targetAtmo.hemiIntensity *= 0.92;
      _targetAtmo.rimIntensity *= 0.55;
      _targetAtmo.exposure *= 0.94;
      _targetAtmo.warmTint.set(1.048, 0.988, 0.905);
      _targetAtmo.sandColor.lerp(_tmpWeatherColor, 0.45);
      targetSandOpacity = 0.86;
      targetWindSpeed = 34.0;
    }

    // 指数阻尼平滑插值，避免天气或政令切换瞬间跳变
    const lerpFactor = 1.0 - Math.exp(-4.2 * safeDt);

    curAtmo.bg.lerp(_targetAtmo.bg, lerpFactor);
    curAtmo.fogColor.lerp(_targetAtmo.fogColor, lerpFactor);
    curAtmo.fogDensity += (_targetAtmo.fogDensity - curAtmo.fogDensity) * lerpFactor;
    curAtmo.sunPos.lerp(_targetAtmo.sunPos, lerpFactor);
    curAtmo.sunColor.lerp(_targetAtmo.sunColor, lerpFactor);
    curAtmo.sunIntensity += (_targetAtmo.sunIntensity - curAtmo.sunIntensity) * lerpFactor;
    curAtmo.hemiSky.lerp(_targetAtmo.hemiSky, lerpFactor);
    curAtmo.hemiGround.lerp(_targetAtmo.hemiGround, lerpFactor);
    curAtmo.hemiIntensity += (_targetAtmo.hemiIntensity - curAtmo.hemiIntensity) * lerpFactor;
    curAtmo.rimColor.lerp(_targetAtmo.rimColor, lerpFactor);
    curAtmo.rimIntensity += (_targetAtmo.rimIntensity - curAtmo.rimIntensity) * lerpFactor;
    curAtmo.exposure += (_targetAtmo.exposure - curAtmo.exposure) * lerpFactor;
    curAtmo.bloomStrength += (_targetAtmo.bloomStrength - curAtmo.bloomStrength) * lerpFactor;
    curAtmo.bloomThreshold += (_targetAtmo.bloomThreshold - curAtmo.bloomThreshold) * lerpFactor;
    curAtmo.bloomRadius += (_targetAtmo.bloomRadius - curAtmo.bloomRadius) * lerpFactor;
    curAtmo.warmTint.lerp(_targetAtmo.warmTint, lerpFactor);
    curAtmo.sandColor.lerp(_targetAtmo.sandColor, lerpFactor);
    curAtmo.sandOpacity += (targetSandOpacity - curAtmo.sandOpacity) * lerpFactor;
    curAtmo.windSpeed += (targetWindSpeed - curAtmo.windSpeed) * lerpFactor;

    // 同步至场景、光源与后处理管线
    scene.background.copy(curAtmo.bg);
    if (scene.fog) {
      scene.fog.color.copy(curAtmo.fogColor);
      scene.fog.density = curAtmo.fogDensity;
    }

    mainLight.position.copy(curAtmo.sunPos);
    mainLight.color.copy(curAtmo.sunColor);
    mainLight.intensity = curAtmo.sunIntensity;

    hemiLight.color.copy(curAtmo.hemiSky);
    hemiLight.groundColor.copy(curAtmo.hemiGround);
    hemiLight.intensity = curAtmo.hemiIntensity;

    rimFillLight.color.copy(curAtmo.rimColor);
    rimFillLight.intensity = curAtmo.rimIntensity;

    renderer.toneMappingExposure = curAtmo.exposure;

    bloomPass.strength = curAtmo.bloomStrength;
    bloomPass.threshold = curAtmo.bloomThreshold;
    bloomPass.radius = curAtmo.bloomRadius;

    tiltShiftPass.uniforms.uWarmTint.value.copy(curAtmo.warmTint);

    // 驱动 3D 飞沙粒子
    sandstorm.material.uniforms.uTime.value = elapsedAtmoTime;
    sandstorm.material.uniforms.uOpacity.value = curAtmo.sandOpacity;
    sandstorm.material.uniforms.uWindSpeed.value = curAtmo.windSpeed;
    sandstorm.material.uniforms.uSandColor.value.copy(curAtmo.sandColor);
    sandstorm.points.visible = curAtmo.sandOpacity > 0.006;
  }

  // 初始化首帧天象为清晨暖阳（匹配 contracts.js 默认 dayProgress: 0.22）
  updateAtmosphere({
    dayProgress: 0.22,
    phase: DAY_PHASES.DAY,
    weather: WEATHER_TYPES.CLEAR,
    nightMarketActive: false,
    dt: 0.25
  });

  // 8. 相机交互与射线投影辅助接口
  function clampTarget(vec) {
    vec.x = clamp(vec.x, -FOCUS_LIMIT, FOCUS_LIMIT);
    vec.y = 0;
    vec.z = clamp(vec.z, -FOCUS_LIMIT, FOCUS_LIMIT);
  }

  // 沿当前相机水平朝向平移焦点（dx: 屏幕横向右/左，dz: 屏幕纵向近/远）
  function panCamera(dx = 0, dz = 0) {
    if (!Number.isFinite(dx) || !Number.isFinite(dz)) return;
    const sinYaw = Math.sin(desired.yaw);
    const cosYaw = Math.cos(desired.yaw);

    const rightX = cosYaw;
    const rightZ = -sinYaw;
    const backX = sinYaw;
    const backZ = cosYaw;

    desired.target.x += dx * rightX + dz * backX;
    desired.target.z += dx * rightZ + dz * backZ;
    clampTarget(desired.target);
  }

  function orbitCamera(dYaw = 0, dPitch = 0) {
    if (!Number.isFinite(dYaw) || !Number.isFinite(dPitch)) return;
    // 自适应弧度增量或原始像素增量
    const yawStep = Math.abs(dYaw) > 1.2 ? dYaw * 0.005 : dYaw;
    const pitchStep = Math.abs(dPitch) > 1.2 ? dPitch * 0.0045 : dPitch;

    desired.yaw += yawStep;
    desired.pitch = clamp(desired.pitch + pitchStep, MIN_PITCH, MAX_PITCH);
  }

  function zoomCamera(dZoom = 0) {
    if (!Number.isFinite(dZoom) || dZoom === 0) return;
    let delta = dZoom;
    if (Math.abs(dZoom) > 35) {
      // 兼容直接传入 wheel event.deltaY 像素值
      delta = clamp(dZoom * 0.08, -18, 18);
    } else if (dZoom === 1 || dZoom === -1) {
      // 兼容传入 Math.sign(deltaY) 单位步长
      delta = dZoom * 5.0;
    }
    desired.distance = clamp(desired.distance + delta, MIN_DISTANCE, MAX_DISTANCE);
  }

  function focusWorldPoint(wx = 0, wz = 0) {
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) return;
    desired.target.set(
      clamp(wx, -FOCUS_LIMIT, FOCUS_LIMIT),
      0,
      clamp(wz, -FOCUS_LIMIT, FOCUS_LIMIT)
    );
  }

  const _raycaster = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const _hitPoint = new THREE.Vector3();
  const _projVec = new THREE.Vector3();

  function getCanvasRect() {
    if (renderer.domElement && typeof renderer.domElement.getBoundingClientRect === 'function') {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return rect;
      }
    }
    const { width, height } = getViewportSize();
    return { left: 0, top: 0, width, height };
  }

  function screenToGround(clientX, clientY) {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    const rect = getCanvasRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    _raycaster.setFromCamera(_ndc, camera);
    const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  }

  function worldToScreen(wx, wy = 0, wz = 0) {
    let x = wx;
    let y = wy;
    let z = wz;
    if (typeof wx === 'object' && wx !== null) {
      x = wx.x ?? 0;
      y = wx.y ?? 0;
      z = wx.z ?? 0;
    }

    const rect = getCanvasRect();
    _projVec.set(x, y, z).project(camera);

    const inFront = _projVec.z >= -1 && _projVec.z <= 1;
    const visible =
      inFront &&
      _projVec.x >= -1.08 &&
      _projVec.x <= 1.08 &&
      _projVec.y >= -1.08 &&
      _projVec.y <= 1.08;

    return {
      x: rect.left + (_projVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-_projVec.y * 0.5 + 0.5) * rect.height,
      visible
    };
  }

  function update(dt = 0.016, keysPressed = null) {
    const safeDt = clamp(typeof dt === 'number' && Number.isFinite(dt) ? dt : 0.016, 0.0005, 0.12);

    // 若外部直接改写了 controlsState，同步至阻尼目标避免被覆盖
    if (controlsState.target.distanceToSquared(lastSynced.target) > 1e-7) {
      desired.target.copy(controlsState.target);
      clampTarget(desired.target);
    }
    if (Math.abs(controlsState.yaw - lastSynced.yaw) > 1e-6) {
      desired.yaw = controlsState.yaw;
    }
    if (Math.abs(controlsState.pitch - lastSynced.pitch) > 1e-6) {
      desired.pitch = clamp(controlsState.pitch, MIN_PITCH, MAX_PITCH);
    }
    if (Math.abs(controlsState.distance - lastSynced.distance) > 1e-5) {
      desired.distance = clamp(controlsState.distance, MIN_DISTANCE, MAX_DISTANCE);
    }

    // 响应 WASD / 方向键平移与 Q / E 旋转
    if (keysPressed) {
      const zoomScale = clamp(controlsState.distance / 72.0, 0.48, 1.75);
      const panSpeed = 26.0 * zoomScale * safeDt;
      const rotSpeed = 1.45 * safeDt;

      let moveX = 0;
      let moveZ = 0;
      if (isKeyDown(keysPressed, 'KeyW', 'ArrowUp', 'w', 'W')) moveZ -= 1;
      if (isKeyDown(keysPressed, 'KeyS', 'ArrowDown', 's', 'S')) moveZ += 1;
      if (isKeyDown(keysPressed, 'KeyA', 'ArrowLeft', 'a', 'A')) moveX -= 1;
      if (isKeyDown(keysPressed, 'KeyD', 'ArrowRight', 'd', 'D')) moveX += 1;

      if (moveX !== 0 || moveZ !== 0) {
        const invLen = 1 / Math.hypot(moveX, moveZ);
        panCamera(moveX * invLen * panSpeed, moveZ * invLen * panSpeed);
      }

      if (isKeyDown(keysPressed, 'KeyQ', 'q', 'Q')) {
        orbitCamera(-rotSpeed, 0);
      }
      if (isKeyDown(keysPressed, 'KeyE', 'e', 'E')) {
        orbitCamera(rotSpeed, 0);
      }
    }

    // 丝滑指数阻尼插值更新相机状态
    const damp = 1.0 - Math.exp(-10.5 * safeDt);
    controlsState.target.lerp(desired.target, damp);
    clampTarget(controlsState.target);
    controlsState.yaw += (desired.yaw - controlsState.yaw) * damp;
    controlsState.pitch = clamp(
      controlsState.pitch + (desired.pitch - controlsState.pitch) * damp,
      MIN_PITCH,
      MAX_PITCH
    );
    controlsState.distance = clamp(
      controlsState.distance + (desired.distance - controlsState.distance) * damp,
      MIN_DISTANCE,
      MAX_DISTANCE
    );

    lastSynced.target.copy(controlsState.target);
    lastSynced.yaw = controlsState.yaw;
    lastSynced.pitch = controlsState.pitch;
    lastSynced.distance = controlsState.distance;

    syncCameraTransform();

    // 平滑过渡移轴景深开关强度
    const blurDamp = 1.0 - Math.exp(-8.5 * safeDt);
    currentBlurStrength += (targetBlurStrength - currentBlurStrength) * blurDamp;
    tiltShiftPass.uniforms.uBlurStrength.value = currentBlurStrength;
  }

  function render() {
    composer.render();
  }

  function resize() {
    const { width, height } = getViewportSize();
    const nextDpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(nextDpr);
    renderer.setSize(width, height);

    composer.setPixelRatio(nextDpr);
    composer.setSize(width, height);

    bloomPass.resolution.set(width, height);
    tiltShiftPass.uniforms.uResolution.value.set(width * nextDpr, height * nextDpr);

    sandstorm.material.uniforms.uPixelRatio.value = nextDpr;
    sandstorm.material.uniforms.uViewportHeight.value = height;
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', resize);
  }

  return {
    scene,
    camera,
    renderer,
    composer,
    controlsState,
    setTiltShift,
    updateAtmosphere,
    panCamera,
    orbitCamera,
    zoomCamera,
    focusWorldPoint,
    screenToGround,
    worldToScreen,
    update,
    render,
    resize
  };
}
