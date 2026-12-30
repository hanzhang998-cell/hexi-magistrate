// 《河西守令》丝路雅乐与边塞环境音效合成器（纯 WebAudio 零外部依赖）

import { DAY_PHASES, WEATHER_TYPES } from './contracts.js';

const PENTATONIC_SCALES = {
  [DAY_PHASES.DAY]: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25],
  [DAY_PHASES.DUSK]: [220.0, 246.94, 293.66, 329.63, 369.99, 440.0, 493.88],
  [DAY_PHASES.NIGHT]: [146.83, 220.0, 246.94, 293.66, 329.63, 440.0]
};

const MIN_RETRIGGER_MS = {
  build: 48,
  demolish: 60,
  coin: 55,
  camel_bell: 140,
  gavel: 120,
  gong: 400,
  seal: 120,
  alert: 180,
  relief: 200
};

export function createAudioSystem() {
  let ctx = null;
  let masterGain = null;
  let sfxBus = null;
  let ambientBus = null;
  let noiseBuffer = null;
  let windBuffer = null;

  let windSource = null;
  let windFilter = null;
  let windGain = null;
  let windLfo = null;
  let windLfoGain = null;

  let ambientStarted = false;
  let ambientDesired = false;
  let guqinTimer = null;

  let muted = false;
  let currentPhase = DAY_PHASES.DAY;
  let currentWeather = WEATHER_TYPES.CLEAR;
  let lastNoteIdx = -1;
  const lastPlayedAt = new Map();

  function getAudioContextClass() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = getAudioContextClass();
    if (!AudioCtx) return null;

    try {
      ctx = new AudioCtx();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0.0001 : 0.8, ctx.currentTime);

      sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(0.85, ctx.currentTime);

      ambientBus = ctx.createGain();
      ambientBus.gain.setValueAtTime(0.65, ctx.currentTime);

      sfxBus.connect(compressor);
      ambientBus.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      buildBuffers();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function buildBuffers() {
    if (!ctx) return;
    const sr = ctx.sampleRate;

    // 1.5s 短促音效噪声缓冲
    const shortLen = Math.floor(sr * 1.5);
    noiseBuffer = ctx.createBuffer(1, shortLen, sr);
    const shortData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < shortLen; i++) {
      shortData[i] = Math.random() * 2 - 1;
    }

    // 4.5s 柔和粉红/棕红大漠风声循环缓冲（首尾交叉淡化无缝衔接）
    const windLen = Math.floor(sr * 4.5);
    windBuffer = ctx.createBuffer(1, windLen, sr);
    const windData = windBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < windLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.992 * b0 + white * 0.075;
      b1 = 0.965 * b1 + white * 0.115;
      b2 = 0.870 * b2 + white * 0.185;
      windData[i] = (b0 + b1 + b2) * 0.36;
    }
    // 首尾 0.25s 平滑过渡，消除循环接缝
    const fadeSamples = Math.floor(sr * 0.25);
    for (let i = 0; i < fadeSamples; i++) {
      const alpha = i / fadeSamples;
      const tailIdx = windLen - fadeSamples + i;
      windData[tailIdx] = windData[tailIdx] * (1 - alpha) + windData[i] * alpha;
    }
  }

  function unlock() {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (ambientDesired && !ambientStarted) {
      initAmbientNodes();
    }
    return true;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.8, now, 0.045);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  // --- 精细乐音与拟音合成配方 ---

  // 夯土筑城与木槌落定声
  function synthBuild(now) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(156, now);
    osc.frequency.exponentialRampToValueAtTime(56, now + 0.13);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(sfxBus);
    osc.start(now);
    osc.stop(now + 0.16);

    // 木杵敲击声
    const wood = ctx.createOscillator();
    const woodGain = ctx.createGain();
    wood.type = 'sine';
    wood.frequency.setValueAtTime(560, now + 0.008);
    wood.frequency.exponentialRampToValueAtTime(270, now + 0.055);
    woodGain.gain.setValueAtTime(0.16, now + 0.008);
    woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    wood.connect(woodGain);
    woodGain.connect(sfxBus);
    wood.start(now + 0.008);
    wood.stop(now + 0.065);

    // 夯土沙尘摩擦
    if (noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(440, now);
      filter.Q.setValueAtTime(1.8, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.18, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(sfxBus);
      noise.start(now, Math.random() * 0.4, 0.1);
    }
  }

  // 拆毁土石散落声
  function synthDemolish(now) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(sfxBus);
    osc.start(now);
    osc.stop(now + 0.25);

    if (noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.24);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(sfxBus);
      noise.start(now, Math.random() * 0.3, 0.26);
    }
  }

  // 碎银铜钱入库清脆声
  function synthCoin(now) {
    const strikes = [
      { t: 0, f1: 2460, f2: 3710, amp: 0.14, dur: 0.19 },
      { t: 0.058, f1: 2940, f2: 4380, amp: 0.16, dur: 0.25 }
    ];
    for (const s of strikes) {
      for (const freq of [s.f1, s.f2]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + s.t);
        gain.gain.setValueAtTime(0.0001, now + s.t);
        gain.gain.linearRampToValueAtTime(s.amp * (freq === s.f1 ? 1 : 0.55), now + s.t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + s.t + s.dur);
        osc.connect(gain);
        gain.connect(sfxBus);
        osc.start(now + s.t);
        osc.stop(now + s.t + s.dur + 0.01);
      }
    }
  }

  // 公堂惊堂木清脆拍击声
  function synthGavel(now) {
    const modes = [
      { freq: 392, amp: 0.32, dur: 0.095 },
      { freq: 865, amp: 0.24, dur: 0.068 },
      { freq: 1640, amp: 0.15, dur: 0.042 }
    ];
    for (const m of modes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(m.freq * 1.08, now);
      osc.frequency.exponentialRampToValueAtTime(m.freq * 0.92, now + m.dur);
      gain.gain.setValueAtTime(m.amp, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + m.dur);
      osc.connect(gain);
      gain.connect(sfxBus);
      osc.start(now);
      osc.stop(now + m.dur + 0.01);
    }

    if (noiseBuffer) {
      const snap = ctx.createBufferSource();
      snap.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1480, now);
      bp.Q.setValueAtTime(2.4, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.38, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      snap.connect(bp);
      bp.connect(nGain);
      nGain.connect(sfxBus);
      snap.start(now, 0.1, 0.035);
    }
  }

  // 入夜巡城铜锣深沉余韵
  function synthGong(now) {
    const base = 146.83; // D3
    const partials = [
      { ratio: 1.0, amp: 0.26, dur: 2.5 },
      { ratio: 1.47, amp: 0.15, dur: 2.0 },
      { ratio: 2.02, amp: 0.12, dur: 1.65 },
      { ratio: 2.58, amp: 0.07, dur: 1.25 },
      { ratio: 3.15, amp: 0.045, dur: 0.9 }
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const f = base * p.ratio;
      osc.frequency.setValueAtTime(f * 0.988, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.006, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(f, now + p.dur);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + p.dur);

      osc.connect(gain);
      gain.connect(sfxBus);
      osc.start(now);
      osc.stop(now + p.dur + 0.04);
    }

    // 锣槌软毡撞击瞬态
    if (noiseBuffer) {
      const hit = ctx.createBufferSource();
      hit.buffer = noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(360, now);
      lp.Q.setValueAtTime(1.4, now);
      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.18, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      hit.connect(lp);
      lp.connect(hGain);
      hGain.connect(sfxBus);
      hit.start(now, 0.2, 0.11);
    }
  }

  // 丝路驼铃悠扬叮当
  function synthCamelBell(now) {
    const chimes = [
      { t: 0, freqs: [783.99, 1188, 1995], amp: 0.13, dur: 0.44 },
      { t: 0.165, freqs: [659.25, 996, 1680], amp: 0.095, dur: 0.38 }
    ];
    for (const c of chimes) {
      c.freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + c.t);
        const level = c.amp * (idx === 0 ? 1 : idx === 1 ? 0.52 : 0.25);
        gain.gain.setValueAtTime(0.0001, now + c.t);
        gain.gain.linearRampToValueAtTime(level, now + c.t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + c.t + c.dur);
        osc.connect(gain);
        gain.connect(sfxBus);
        osc.start(now + c.t);
        osc.stop(now + c.t + c.dur + 0.02);
      });
    }
  }

  // 守令大印盖章沉稳声（印泥吸附 + 案几低沉落印）
  function synthSeal(now) {
    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(104, now);
    thud.frequency.exponentialRampToValueAtTime(39, now + 0.13);
    tGain.gain.setValueAtTime(0.36, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.145);
    thud.connect(tGain);
    tGain.connect(sfxBus);
    thud.start(now);
    thud.stop(now + 0.155);

    if (noiseBuffer) {
      const press = ctx.createBufferSource();
      press.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now);
      bp.Q.setValueAtTime(1.9, now);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.001, now);
      pGain.gain.linearRampToValueAtTime(0.22, now + 0.012);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      press.connect(bp);
      bp.connect(pGain);
      pGain.connect(sfxBus);
      press.start(now, 0.35, 0.11);
    }
  }

  // 走水或急报梆子警讯声
  function synthAlert(now) {
    const hits = [0, 0.13];
    hits.forEach((offset, idx) => {
      const t = now + offset;
      const f = idx === 0 ? 740 : 622.25;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc2.frequency.setValueAtTime(f * 1.52, t);

      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(sfxBus);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + 0.12);
      osc2.stop(t + 0.12);
    });
  }

  // 抚民赈济古琴清越泛音琶音
  function synthRelief(now) {
    const notes = [293.66, 329.63, 440.0, 587.33];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      pluckGuqinNote(freq, t, 0.11, 1.05, sfxBus);
    });
  }

  // 五声古琴丝弦泛音合成
  function pluckGuqinNote(freq, startTime, peakAmp, duration, destinationBus) {
    if (!ctx) return;
    const oscFund = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscFund.type = 'sine';
    oscHarm.type = 'triangle';
    oscFund.frequency.setValueAtTime(freq, startTime);
    oscHarm.frequency.setValueAtTime(freq * 2, startTime);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.26, startTime);
    harmGain.gain.exponentialRampToValueAtTime(0.02, startTime + duration * 0.6);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(1800, freq * 3.4), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.4), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakAmp, startTime + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    oscFund.connect(filter);
    oscHarm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(destinationBus || ambientBus);

    oscFund.start(startTime);
    oscHarm.start(startTime);
    oscFund.stop(startTime + duration + 0.05);
    oscHarm.stop(startTime + duration + 0.05);
  }

  function play(soundId) {
    if (muted) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const normalized = String(soundId || '').toLowerCase();
    const nowMs = performance.now();
    const minGap = MIN_RETRIGGER_MS[normalized] || 35;
    const prevMs = lastPlayedAt.get(normalized) || 0;
    if (nowMs - prevMs < minGap) return;
    lastPlayedAt.set(normalized, nowMs);

    const now = audioCtx.currentTime;
    try {
      switch (normalized) {
        case 'build':
          synthBuild(now);
          break;
        case 'demolish':
          synthDemolish(now);
          break;
        case 'coin':
        case 'tax':
          synthCoin(now);
          break;
        case 'gavel':
        case 'case':
          synthGavel(now);
          break;
        case 'gong':
        case 'night':
          synthGong(now);
          break;
        case 'camel_bell':
        case 'camel':
        case 'caravan':
          synthCamelBell(now);
          break;
        case 'seal':
        case 'stamp':
          synthSeal(now);
          break;
        case 'alert':
        case 'fire':
        case 'warn':
          synthAlert(now);
          break;
        case 'relief':
        case 'good':
          synthRelief(now);
          break;
        default:
          synthBuild(now);
          break;
      }
    } catch {
      // 安全降级，防止受限音频上下文抛出异常影响主循环
    }
  }

  function getWindProfile(phase, weather) {
    if (weather === WEATHER_TYPES.SANDSTORM) {
      return { freq: 470, q: 0.9, gain: 0.11 };
    }
    if (weather === WEATHER_TYPES.DRY_WIND) {
      return { freq: 340, q: 1.15, gain: 0.062 };
    }
    if (phase === DAY_PHASES.NIGHT) {
      return { freq: 215, q: 1.35, gain: 0.032 };
    }
    return { freq: 265, q: 1.2, gain: 0.038 };
  }

  function initAmbientNodes() {
    if (ambientStarted || !ctx || !windBuffer) return;
    try {
      const now = ctx.currentTime;
      const profile = getWindProfile(currentPhase, currentWeather);

      windSource = ctx.createBufferSource();
      windSource.buffer = windBuffer;
      windSource.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(profile.freq, now);
      windFilter.Q.setValueAtTime(profile.q, now);

      windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.0001, now);
      windGain.gain.setTargetAtTime(profile.gain, now + 0.05, 0.8);

      // 缓慢呼吸起伏的风声调制
      windLfo = ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.11, now);
      windLfoGain = ctx.createGain();
      windLfoGain.gain.setValueAtTime(58, now);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ambientBus);

      windSource.start(now);
      windLfo.start(now);
      ambientStarted = true;
    } catch {
      ambientStarted = false;
    }

    if (!guqinTimer && typeof window !== 'undefined') {
      guqinTimer = window.setInterval(() => {
        if (muted || !ctx || ctx.state !== 'running') return;
        // 沙暴天减少古琴泛音频率，晴昼与夜色偶发雅音
        const chance = currentWeather === WEATHER_TYPES.SANDSTORM ? 0.32 : 0.68;
        if (Math.random() > chance) return;

        const scale = PENTATONIC_SCALES[currentPhase] || PENTATONIC_SCALES[DAY_PHASES.DAY];
        let idx = Math.floor(Math.random() * scale.length);
        if (idx === lastNoteIdx) {
          idx = (idx + 2) % scale.length;
        }
        lastNoteIdx = idx;

        const now = ctx.currentTime;
        pluckGuqinNote(scale[idx], now + 0.04, 0.042, 2.7, ambientBus);

        // 偶发五度或四度轻应和音，营造丝路古琴空灵余韵
        if (Math.random() < 0.38) {
          const replyIdx = (idx + (Math.random() < 0.5 ? 2 : 3)) % scale.length;
          pluckGuqinNote(scale[replyIdx], now + 0.46, 0.028, 2.4, ambientBus);
        }
      }, 5400);
    }
  }

  function startAmbient() {
    ambientDesired = true;
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === 'running') {
      initAmbientNodes();
    }
  }

  function updateAmbient(phase, weather) {
    if (phase) currentPhase = phase;
    if (weather) currentWeather = weather;
    if (!ambientStarted || !ctx || !windFilter || !windGain) return;

    try {
      const now = ctx.currentTime;
      const profile = getWindProfile(currentPhase, currentWeather);
      windFilter.frequency.setTargetAtTime(profile.freq, now, 0.65);
      windFilter.Q.setTargetAtTime(profile.q, now, 0.65);
      windGain.gain.setTargetAtTime(profile.gain, now, 0.75);
    } catch {
      // 忽略瞬态调度异常
    }
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted,
    play,
    startAmbient,
    updateAmbient,
    get muted() {
      return muted;
    }
  };
}
