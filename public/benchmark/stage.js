// 《河西守令》阳关城门微距写实视觉标杆 —— 高对比微距斜阳、对称视界微距 SSAO 与移轴光学散景舞台
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// 黄金微距机位常量（完整收入歇山城楼吻兽、朱红战旗、左上晒陶瓮平顶土屋、蓝布棚茶肆、埋沙古石板街、青石窄渠小木桥与白墙民居）
const HERO_TARGET = new THREE.Vector3(-1.15, 2.22, 1.45);
const HERO_DISTANCE = 49.4;
const HERO_DIRECTION = new THREE.Vector3(
  17.2 - HERO_TARGET.x,
  19.8 - HERO_TARGET.y,
  21.8 - HERO_TARGET.z
).normalize();
const HERO_POSITION = HERO_TARGET.clone().addScaledVector(HERO_DIRECTION, HERO_DISTANCE);

// 三档微距摄影布光预设（高对比低斜阳 + 充足沙漠暖地反与冷蓝天穹顶光，令背阴瓦垄清冷透亮、暗部深邃不死黑）
const SUN_PRESETS = {
  morning_gold: {
    sunPosition: new THREE.Vector3(-19.5, 17.2, 27.0),
    sunTarget: new THREE.Vector3(0.0, 1.2, 1.2),
    sunColor: new THREE.Color('#fff1d4'),
    sunIntensity: 3.35,
    hemiSkyColor: new THREE.Color('#e4effa'),
    hemiGroundColor: new THREE.Color('#8f633e'),
    hemiIntensity: 1.06,
    rimPosition: new THREE.Vector3(12.0, 26.0, -14.0),
    rimColor: new THREE.Color('#b6cfe8'),
    rimIntensity: 0.86,
    bouncePosition: new THREE.Vector3(-11.0, 6.5, 19.0),
    bounceColor: new THREE.Color('#ecc38c'),
    bounceIntensity: 0.54,
    exposure: 1.08,
    backgroundColor: new THREE.Color('#e2d2b9'),
    bloomStrength: 0.08,
    lanternIntensity: 0.0
  },
  dusk_amber: {
    sunPosition: new THREE.Vector3(-24.0, 11.2, 24.0),
    sunTarget: new THREE.Vector3(0.0, 1.2, 1.2),
    sunColor: new THREE.Color('#ffb15e'),
    sunIntensity: 3.2,
    hemiSkyColor: new THREE.Color('#afc4e3'),
    hemiGroundColor: new THREE.Color('#6b3f22'),
    hemiIntensity: 0.82,
    rimPosition: new THREE.Vector3(14.5, 22.0, -16.0),
    rimColor: new THREE.Color('#8faad4'),
    rimIntensity: 0.68,
    bouncePosition: new THREE.Vector3(-12.0, 5.5, 17.0),
    bounceColor: new THREE.Color('#e69b56'),
    bounceIntensity: 0.46,
    exposure: 1.06,
    backgroundColor: new THREE.Color('#cca880'),
    bloomStrength: 0.14,
    lanternIntensity: 1.15
  },
  lantern_night: {
    sunPosition: new THREE.Vector3(15.0, 19.5, 18.0),
    sunTarget: new THREE.Vector3(0.0, 1.2, 1.2),
    sunColor: new THREE.Color('#9abde8'),
    sunIntensity: 1.05,
    hemiSkyColor: new THREE.Color('#425e8c'),
    hemiGroundColor: new THREE.Color('#281f1a'),
    hemiIntensity: 0.68,
    rimPosition: new THREE.Vector3(-14.0, 18.0, -15.5),
    rimColor: new THREE.Color('#6c8ec2'),
    rimIntensity: 0.48,
    bouncePosition: new THREE.Vector3(0.0, 5.0, 9.0),
    bounceColor: new THREE.Color('#ff9a4a'),
    bounceIntensity: 0.34,
    exposure: 1.04,
    backgroundColor: new THREE.Color('#182233'),
    bloomStrength: 0.24,
    lanternIntensity: 3.4
  }
};

const SUN_MODE_ALIASES = {
  morning: 'morning_gold',
  day: 'morning_gold',
  gold: 'morning_gold',
  dusk: 'dusk_amber',
  sunset: 'dusk_amber',
  night: 'lantern_night',
  lantern: 'lantern_night'
};

// Pass 1: 单层扁平循环对称视界微距 SSAO 着色器（无嵌套循环，严守 GLSL ES 1.00 规范）
const MacroSsaoShader = {
  name: 'MacroSsaoShader',
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uAoStrength: { value: 1.0 },
    uCameraNear: { value: 0.4 },
    uCameraFar: { value: 160.0 },
    uAspectInv: { value: 900 / 1440 }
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
    uniform sampler2D tDepth;
    uniform float uAoStrength;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uAspectInv;
    varying vec2 vUv;

    const vec4 UNPACK_FACTORS = vec4(
      255.0 / 256.0,
      255.0 / 65536.0,
      255.0 / 16777216.0,
      1.0 / 16777216.0
    );

    float readDist(vec2 coord) {
      vec4 rgba = texture2D(tDepth, clamp(coord, vec2(0.001), vec2(0.999)));
      float d = dot(rgba, UNPACK_FACTORS);
      if (d <= 0.0002 || d >= 0.9995) return -1.0;
      return -(uCameraNear * uCameraFar) / ((uCameraFar - uCameraNear) * d - uCameraFar);
    }

    void main() {
      vec4 baseTex = texture2D(tDiffuse, vUv);
      if (uAoStrength <= 0.001) {
        gl_FragColor = baseTex;
        return;
      }
      float centerDist = readDist(vUv);
      if (centerDist <= 0.0) {
        gl_FragColor = baseTex;
        return;
      }

      float distScale = clamp(44.0 / max(centerDist, 10.0), 0.55, 2.2);
      vec2 aspectVec = vec2(uAspectInv, 1.0) * distScale;
      float occ = 0.0;
      float validPairs = 0.0;

      for (int i = 0; i < 8; i++) {
        float fi = float(i);
        float angle = fi * 2.39996323;
        vec2 dir = vec2(cos(angle), sin(angle));
        float isMacro = step(3.5, fi);
        float rad = mix(0.0024 + fi * 0.0016, 0.009 + (fi - 4.0) * 0.005, isMacro);
        float rangeLimit = mix(0.55, 1.85, isMacro);

        vec2 off = dir * rad * aspectVec;
        float dPlus = readDist(vUv + off);
        float dMinus = readDist(vUv - off);
        if (dPlus > 0.0 && dMinus > 0.0) {
          float w1 = 1.0 - smoothstep(rangeLimit * 0.45, rangeLimit, abs(dPlus - centerDist));
          float w2 = 1.0 - smoothstep(rangeLimit * 0.45, rangeLimit, abs(dMinus - centerDist));
          float valley = max(0.0, centerDist - 0.5 * (dPlus + dMinus) - 0.006);
          occ += clamp(valley / (rangeLimit * 0.26), 0.0, 1.0) * (w1 * w2);
          validPairs += 1.0;
        }
      }

      float ao = 1.0;
      if (validPairs > 0.0) {
        ao = clamp(1.0 - (occ / validPairs) * 1.75 * uAoStrength, 0.26, 1.0);
      }
      vec3 aoTint = mix(vec3(0.11, 0.07, 0.045), vec3(1.0), ao);
      gl_FragColor = vec4(baseTex.rgb * aoTint, baseTex.a);
    }
  `
};

// Pass 2: 实机验证 100% 兼容的斜轴移轴 20 采样圆盘光学散景 + 暖金微缩胶片润色着色器
const TiltShiftMacroShader = {
  name: 'TiltShiftMacroShader',
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1440, 900) },
    uTiltAmount: { value: 1.0 },
    uMaxBlurPx: { value: 15.5 },
    uVignette: { value: 0.15 },
    uContrast: { value: 1.055 }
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
    uniform float uTiltAmount;
    uniform float uMaxBlurPx;
    uniform float uVignette;
    uniform float uContrast;
    varying vec2 vUv;

    vec3 sampleBokehDisc(vec2 uv, float radiusPx) {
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
        float apertureFalloff = 1.0 - 0.18 * rNorm * rNorm;
        float bokehHighlight = 1.0 + smoothstep(0.85, 3.2, max(luma, centerLuma * 0.35)) * 0.38;
        float w = apertureFalloff * bokehHighlight;

        acc += sCol * w;
        totalWeight += w;
      }
      return acc / max(totalWeight, 0.0001);
    }

    void main() {
      // 斜轴移轴焦平面：城门主楼、茶肆蓝布棚与中央石板街锐利，左上远墙尾端与底部前景青瓦屋脊奶油虚化
      float tiltAxis = vUv.y + (vUv.x - 0.5) * 0.14;
      float distFromFocus = abs(tiltAxis - 0.50);
      float rawCoc = smoothstep(0.21, 0.48, distFromFocus);
      float nearBoost = mix(1.12, 0.96, vUv.y);
      float coc = rawCoc * sqrt(max(rawCoc, 0.0001)) * nearBoost * uTiltAmount;

      float resScale = clamp(uResolution.y / 900.0, 0.65, 1.45);
      vec3 col = sampleBokehDisc(vUv, coc * uMaxBlurPx * resScale);

      col = max(col * vec3(1.022, 1.002, 0.968), vec3(0.0));
      const float MID_GRAY = 0.18;
      col = MID_GRAY * pow(max(col / MID_GRAY, vec3(0.00001)), vec3(uContrast));

      vec2 vigCoord = (vUv - 0.5) * vec2(1.05, 0.96);
      float vig = clamp(1.0 - dot(vigCoord, vigCoord) * uVignette, 0.76, 1.0);
      col *= vig;

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

function detectSoftwareRenderer(renderer) {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const unmasked = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|software|softpipe/i.test(unmasked)) {
        return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

export function createBenchmarkStage(containerEl) {
  const getContainerSize = () => {
    const w = Math.max(1, Math.floor(containerEl?.clientWidth || window.innerWidth || 1280));
    const h = Math.max(1, Math.floor(containerEl?.clientHeight || window.innerHeight || 720));
    return { width: w, height: h };
  };

  const initialSize = getContainerSize();

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
    stencil: false
  });

  const isSoftware = detectSoftwareRenderer(renderer);
  const getClampedDpr = () => (isSoftware ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5));

  renderer.setPixelRatio(getClampedDpr());
  renderer.setSize(initialSize.width, initialSize.height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = SUN_PRESETS.morning_gold.exposure;

  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = SUN_PRESETS.morning_gold.backgroundColor.clone();
  scene.fog = new THREE.Fog(SUN_PRESETS.morning_gold.backgroundColor.clone(), 68, 148);

  const camera = new THREE.PerspectiveCamera(
    19,
    initialSize.width / initialSize.height,
    0.4,
    160
  );
  camera.position.copy(HERO_POSITION);
  camera.lookAt(HERO_TARGET);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HERO_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enableRotate = true;
  controls.rotateSpeed = 0.78;
  controls.enableZoom = true;
  controls.zoomSpeed = 0.92;
  controls.enablePan = true;
  controls.panSpeed = 0.88;
  controls.screenSpacePanning = false;
  controls.minDistance = 14;
  controls.maxDistance = 54;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI * 0.465;
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.PAN,
    RIGHT: THREE.MOUSE.PAN
  };
  controls.saveState();

  const heroTween = {
    active: false,
    elapsed: 0,
    duration: 0.75,
    startTarget: new THREE.Vector3(),
    endTarget: HERO_TARGET.clone(),
    startSpherical: new THREE.Spherical(),
    endSpherical: new THREE.Spherical().setFromVector3(HERO_POSITION.clone().sub(HERO_TARGET))
  };

  controls.addEventListener('start', () => {
    heroTween.active = false;
  });

  const pressedKeys = new Set();
  const TRACKED_CODES = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyQ', 'KeyE'
  ]);

  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (TRACKED_CODES.has(e.code)) {
      pressedKeys.add(e.code);
      heroTween.active = false;
    }
  });
  window.addEventListener('keyup', (e) => pressedKeys.delete(e.code));
  window.addEventListener('blur', () => pressedKeys.clear());

  const initialPreset = SUN_PRESETS.morning_gold;
  const shadowRes = isSoftware ? 2048 : 4096;

  const sunLight = new THREE.DirectionalLight(
    initialPreset.sunColor.clone(),
    initialPreset.sunIntensity
  );
  sunLight.position.copy(initialPreset.sunPosition);
  sunLight.target.position.copy(initialPreset.sunTarget);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.left = -16.5;
  sunLight.shadow.camera.right = 16.5;
  sunLight.shadow.camera.top = 16.5;
  sunLight.shadow.camera.bottom = -16.5;
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 72;
  sunLight.shadow.bias = -0.00028;
  sunLight.shadow.normalBias = 0.018;
  sunLight.shadow.radius = 2.0;
  sunLight.shadow.camera.updateProjectionMatrix();
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(
    initialPreset.hemiSkyColor.clone(),
    initialPreset.hemiGroundColor.clone(),
    initialPreset.hemiIntensity
  );
  hemiLight.position.set(0, 28, 0);
  scene.add(hemiLight);

  // 冷灰蓝天穹背光：赋予青灰筒瓦清冷陶质高光
  const rimLight = new THREE.DirectionalLight(
    initialPreset.rimColor.clone(),
    initialPreset.rimIntensity
  );
  rimLight.position.copy(initialPreset.rimPosition);
  scene.add(rimLight);

  // 沙漠暖金地面漫反射补光：赋予城墙檐底温润暖沙反射层次
  const bounceLight = new THREE.DirectionalLight(
    initialPreset.bounceColor.clone(),
    initialPreset.bounceIntensity
  );
  bounceLight.position.copy(initialPreset.bouncePosition);
  scene.add(bounceLight);

  const lanternFillConfigs = [
    { pos: new THREE.Vector3(1.0, 3.85, -0.35), color: '#ff8a33', weight: 1.0, distance: 12.5 },
    { pos: new THREE.Vector3(-4.55, 2.55, 7.2), color: '#ff842a', weight: 0.92, distance: 11.0 },
    { pos: new THREE.Vector3(4.65, 2.25, 7.3), color: '#ff9440', weight: 0.72, distance: 9.5 }
  ];
  const lanternLights = lanternFillConfigs.map((cfg) => {
    const light = new THREE.PointLight(cfg.color, 0, cfg.distance, 1.85);
    light.position.copy(cfg.pos);
    light.visible = false;
    light.userData.weight = cfg.weight;
    scene.add(light);
    return light;
  });

  const initialDpr = getClampedDpr();
  const effectiveW = Math.max(1, Math.floor(initialSize.width * initialDpr));
  const effectiveH = Math.max(1, Math.floor(initialSize.height * initialDpr));
  const depthScale = isSoftware ? 0.5 : 0.75;

  const depthRT = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(effectiveW * depthScale)),
    Math.max(1, Math.floor(effectiveH * depthScale)),
    {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false
    }
  );
  const depthOverrideMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking
  });

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(initialDpr);
  composer.setSize(initialSize.width, initialSize.height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(initialSize.width, initialSize.height),
    0.10,
    0.35,
    1.15
  );
  composer.addPass(bloomPass);

  const ssaoPass = new ShaderPass(MacroSsaoShader);
  ssaoPass.uniforms.tDepth.value = depthRT.texture;
  ssaoPass.uniforms.uCameraNear.value = camera.near;
  ssaoPass.uniforms.uCameraFar.value = camera.far;
  ssaoPass.uniforms.uAspectInv.value = initialSize.height / initialSize.width;
  ssaoPass.uniforms.uAoStrength.value = 1.0;
  composer.addPass(ssaoPass);

  const tiltShiftPass = new ShaderPass(TiltShiftMacroShader);
  tiltShiftPass.uniforms.uResolution.value.set(effectiveW, effectiveH);
  tiltShiftPass.uniforms.uTiltAmount.value = 1.0;
  composer.addPass(tiltShiftPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let currentSunMode = 'morning_gold';
  let activePreset = SUN_PRESETS.morning_gold;
  let aoEnabled = true;
  let tiltShiftEnabled = true;
  let depthDirty = true;

  function applyPresetImmediate(preset) {
    sunLight.position.copy(preset.sunPosition);
    sunLight.target.position.copy(preset.sunTarget);
    sunLight.target.updateMatrixWorld();
    sunLight.color.copy(preset.sunColor);
    sunLight.intensity = preset.sunIntensity;

    hemiLight.color.copy(preset.hemiSkyColor);
    hemiLight.groundColor.copy(preset.hemiGroundColor);
    hemiLight.intensity = preset.hemiIntensity;

    rimLight.position.copy(preset.rimPosition);
    rimLight.color.copy(preset.rimColor);
    rimLight.intensity = preset.rimIntensity;

    bounceLight.position.copy(preset.bouncePosition);
    bounceLight.color.copy(preset.bounceColor);
    bounceLight.intensity = preset.bounceIntensity;

    renderer.toneMappingExposure = preset.exposure;
    scene.background.copy(preset.backgroundColor);
    if (scene.fog) scene.fog.color.copy(preset.backgroundColor);

    bloomPass.strength = preset.bloomStrength;
    for (const light of lanternLights) {
      const val = preset.lanternIntensity * (light.userData.weight || 1);
      light.intensity = val;
      light.visible = val > 0.005;
    }
    renderer.shadowMap.needsUpdate = true;
  }

  function setSunTime(mode) {
    const rawKey = typeof mode === 'string' ? mode.trim().toLowerCase() : 'morning_gold';
    const resolvedKey = SUN_PRESETS[rawKey] ? rawKey : (SUN_MODE_ALIASES[rawKey] || 'morning_gold');
    currentSunMode = resolvedKey;
    activePreset = SUN_PRESETS[resolvedKey];
    applyPresetImmediate(activePreset);
    return currentSunMode;
  }

  function setTiltShift(enabled) {
    tiltShiftEnabled = Boolean(enabled);
    tiltShiftPass.uniforms.uTiltAmount.value = tiltShiftEnabled ? 1.0 : 0.0;
    return tiltShiftEnabled;
  }

  function setAoEnabled(enabled) {
    aoEnabled = Boolean(enabled);
    ssaoPass.uniforms.uAoStrength.value = aoEnabled ? 1.0 : 0.0;
    if (aoEnabled) depthDirty = true;
    return aoEnabled;
  }

  function resetHeroView(immediate = false) {
    pressedKeys.clear();
    if (immediate || isSoftware) {
      heroTween.active = false;
      controls.target.copy(HERO_TARGET);
      camera.position.copy(HERO_POSITION);
      camera.lookAt(HERO_TARGET);
      controls.update();
      depthDirty = true;
      return;
    }
    const currentOffset = camera.position.clone().sub(controls.target);
    heroTween.startTarget.copy(controls.target);
    heroTween.endTarget.copy(HERO_TARGET);
    heroTween.startSpherical.setFromVector3(currentOffset);
    heroTween.endSpherical.setFromVector3(HERO_POSITION.clone().sub(HERO_TARGET));
    let deltaTheta = heroTween.endSpherical.theta - heroTween.startSpherical.theta;
    while (deltaTheta > Math.PI) deltaTheta -= Math.PI * 2;
    while (deltaTheta < -Math.PI) deltaTheta += Math.PI * 2;
    heroTween.endSpherical.theta = heroTween.startSpherical.theta + deltaTheta;
    heroTween.elapsed = 0;
    heroTween.active = true;
  }

  resetHeroView(true);
  applyPresetImmediate(SUN_PRESETS.morning_gold);

  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpSpherical = new THREE.Spherical();
  const tmpOffset = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const prevCamPos = camera.position.clone();
  const prevTargetPos = controls.target.clone();

  function update(dt = 0.016) {
    const safeDt = Math.min(Math.max(Number(dt) || 0.016, 0.001), 0.1);
    let camMoved = false;

    if (heroTween.active) {
      heroTween.elapsed += safeDt;
      const t = Math.min(1, heroTween.elapsed / heroTween.duration);
      const ease = 1 - Math.pow(1 - t, 4);
      controls.target.lerpVectors(heroTween.startTarget, heroTween.endTarget, ease);
      tmpSpherical.radius = THREE.MathUtils.lerp(heroTween.startSpherical.radius, heroTween.endSpherical.radius, ease);
      tmpSpherical.phi = THREE.MathUtils.lerp(heroTween.startSpherical.phi, heroTween.endSpherical.phi, ease);
      tmpSpherical.theta = THREE.MathUtils.lerp(heroTween.startSpherical.theta, heroTween.endSpherical.theta, ease);
      tmpSpherical.makeSafe();
      tmpOffset.setFromSpherical(tmpSpherical);
      camera.position.copy(controls.target).add(tmpOffset);
      if (t >= 1) {
        heroTween.active = false;
        controls.target.copy(HERO_TARGET);
        camera.position.copy(HERO_POSITION);
      }
      controls.update();
      camMoved = true;
    } else {
      const fwd = (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp') ? 1 : 0) -
                  (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown') ? 1 : 0);
      const rgt = (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight') ? 1 : 0) -
                  (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft') ? 1 : 0);
      const yaw = (pressedKeys.has('KeyQ') ? 1 : 0) - (pressedKeys.has('KeyE') ? 1 : 0);

      if (fwd !== 0 || rgt !== 0) {
        tmpForward.subVectors(controls.target, camera.position);
        tmpForward.y = 0;
        if (tmpForward.lengthSq() > 1e-6) {
          tmpForward.normalize();
          tmpRight.crossVectors(tmpForward, worldUp).normalize();
          const panSpeed = 10.5 * safeDt;
          const dx = (tmpRight.x * rgt + tmpForward.x * fwd) * panSpeed;
          const dz = (tmpRight.z * rgt + tmpForward.z * fwd) * panSpeed;
          controls.target.x = THREE.MathUtils.clamp(controls.target.x + dx, -13.5, 13.5);
          controls.target.z = THREE.MathUtils.clamp(controls.target.z + dz, -11.5, 14.5);
          camera.position.x += dx;
          camera.position.z += dz;
        }
      }
      if (yaw !== 0) {
        tmpOffset.subVectors(camera.position, controls.target);
        tmpSpherical.setFromVector3(tmpOffset);
        tmpSpherical.theta += yaw * 1.15 * safeDt;
        tmpSpherical.makeSafe();
        tmpOffset.setFromSpherical(tmpSpherical);
        camera.position.copy(controls.target).add(tmpOffset);
      }
      controls.update();
    }

    if (
      camera.position.distanceToSquared(prevCamPos) > 1e-6 ||
      controls.target.distanceToSquared(prevTargetPos) > 1e-6
    ) {
      camMoved = true;
      depthDirty = true;
      prevCamPos.copy(camera.position);
      prevTargetPos.copy(controls.target);
    }

    return camMoved;
  }

  const hiddenDuringDepth = [];
  function renderDepthBuffer() {
    if (!aoEnabled || !depthDirty) return;
    depthDirty = false;
    hiddenDuringDepth.length = 0;
    scene.traverse((obj) => {
      if (obj.visible && obj.isMesh && obj.material && !Array.isArray(obj.material)) {
        if (obj.material.transparent && obj.material.depthWrite === false) {
          obj.visible = false;
          hiddenDuringDepth.push(obj);
        }
      }
    });

    const prevBg = scene.background;
    const prevFog = scene.fog;
    const prevClearColor = renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = renderer.getClearAlpha();

    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = depthOverrideMat;
    renderer.setClearColor(0xffffff, 1.0);
    renderer.setRenderTarget(depthRT);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    scene.overrideMaterial = null;
    scene.background = prevBg;
    scene.fog = prevFog;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.setRenderTarget(null);

    for (let i = 0; i < hiddenDuringDepth.length; i++) {
      hiddenDuringDepth[i].visible = true;
    }
    ssaoPass.uniforms.tDepth.value = depthRT.texture;
  }

  function markSceneDirty(refreshShadow = false) {
    depthDirty = true;
    if (refreshShadow) {
      renderer.shadowMap.needsUpdate = true;
    }
  }

  let renderTier = 'full-composer';
  let verifiedNonBlack = false;
  const probeBuf = new Uint8Array(16);

  function checkFramebufferNonBlack() {
    try {
      const gl = renderer.getContext();
      gl.finish?.();
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      if (w < 4 || h < 4) return true;
      const pts = [
        [Math.floor(w * 0.92), Math.floor(h * 0.92)],
        [Math.floor(w * 0.5), Math.floor(h * 0.5)],
        [Math.floor(w * 0.5), Math.floor(h * 0.25)],
        [Math.floor(w * 0.35), Math.floor(h * 0.55)]
      ];
      let sum = 0;
      for (const [px, py] of pts) {
        gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probeBuf);
        sum += probeBuf[0] + probeBuf[1] + probeBuf[2];
      }
      if (containerEl) {
        containerEl.dataset.renderDiag = `${renderTier}:rgb(${probeBuf[0]},${probeBuf[1]},${probeBuf[2]}):sum=${sum}`;
      }
      return sum > 10;
    } catch {
      return true;
    }
  }

  function render() {
    if (renderTier === 'direct-render') {
      renderer.render(scene, camera);
      if (!verifiedNonBlack && containerEl?.dataset?.texturesLoaded) {
        checkFramebufferNonBlack();
      }
      return;
    }

    if (ssaoPass.enabled) {
      renderDepthBuffer();
    }
    composer.render();

    if (!verifiedNonBlack && containerEl?.dataset?.texturesLoaded) {
      if (checkFramebufferNonBlack()) {
        verifiedNonBlack = true;
        return;
      }
      // Tier 1: disable Bloom, keep SSAO + Tilt-Shift
      bloomPass.enabled = false;
      renderTier = 'ssao-tilt-composer';
      composer.render();
      if (checkFramebufferNonBlack()) {
        verifiedNonBlack = true;
        return;
      }
      // Tier 2: disable SSAO, keep proven Tilt-Shift optical bokeh + OutputPass
      ssaoPass.enabled = false;
      renderTier = 'tilt-only-composer';
      composer.render();
      if (checkFramebufferNonBlack()) {
        verifiedNonBlack = true;
        return;
      }
      // Tier 3: direct render safety net
      renderTier = 'direct-render';
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      checkFramebufferNonBlack();
      verifiedNonBlack = true;
    }
  }

  function resize() {
    const { width, height } = getContainerSize();
    const dpr = getClampedDpr();
    const effW = Math.max(1, Math.floor(width * dpr));
    const effH = Math.max(1, Math.floor(height * dpr));

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);

    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    bloomPass.resolution.set(width, height);

    depthRT.setSize(
      Math.max(1, Math.floor(effW * depthScale)),
      Math.max(1, Math.floor(effH * depthScale))
    );
    depthDirty = true;

    ssaoPass.uniforms.uAspectInv.value = height / width;
    tiltShiftPass.uniforms.uResolution.value.set(effW, effH);
  }

  return {
    scene,
    camera,
    renderer,
    composer,
    controls,
    isSoftware,
    markSceneDirty,
    setSunTime,
    setTiltShift,
    setAoEnabled,
    resetHeroView,
    update,
    render,
    resize
  };
}
