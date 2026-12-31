'use strict';

// 《河西守令》全县舆图改造（M1-M6）浏览器端到端回归与实机截图脚本。
// 默认以平面降级模式运行（--disable-webgl）；传入 --webgl 启用 SwiftShader WebGL 并保存 6 张 1440×900 实机展示图。
// 传入 --capture 可在当前模式下强制输出截图。脚本自带 127.0.0.1:0 临时静态服务，不依赖外部 8090 端口。

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three');
const SHOTS_DIR = path.join(ROOT, 'docs', 'map', '实机截图');

const gl = process.argv.includes('--webgl');
const capture = gl || process.argv.includes('--capture');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json'
};

const SHOT_NAMES = {
  survey: '六貌勘图预览.png',
  plan: '自由筑城与坊区.png',
  daytime: '城貌演进与驼队.png',
  night: '冬沙暮夜灯火.png',
  layers: '十层专题舆图.png',
  context: '实景直点办政.png'
};

function resolveChromePath() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

function sendSafeFile(res, baseDir, relPath) {
  const safeRel = relPath.replace(/^\/+/, '');
  const fullPath = path.resolve(baseDir, safeRel);
  if (!fullPath.startsWith(baseDir + path.sep) && fullPath !== baseDir) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  fs.stat(fullPath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let pathname = '/';
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        pathname = decodeURIComponent(reqUrl.pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad Request');
        return;
      }
      if (pathname === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (pathname.startsWith('/vendor/three/')) {
        sendSafeFile(res, THREE_DIR, pathname.slice('/vendor/three/'.length));
        return;
      }
      if (pathname === '/' || pathname === '') {
        sendSafeFile(res, PUBLIC_DIR, 'index.html');
        return;
      }
      if (pathname === '/demo' || pathname === '/county') {
        res.writeHead(302, { Location: pathname + '/' });
        res.end();
        return;
      }
      const target = ['/demo/', '/county/'].includes(pathname) ? pathname + 'index.html' : pathname;
      sendSafeFile(res, PUBLIC_DIR, target);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/county/?play` });
    });
  });
}

async function run() {
  const { server, url } = await startStaticServer();
  const executablePath = resolveChromePath();
  let browser;
  const errors = [];
  const savedShots = [];

  try {
    browser = await chromium.launch({
      executablePath,
      args: gl
        ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']
        : ['--disable-webgl']
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
    page.setDefaultTimeout(gl ? 85000 : 30000);
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text().slice(0, 300)}`);
    });
    page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));

    const clickVisible = sel => page.locator(sel).filter({ visible: true }).first().click();
    const waitFrames = async (count = 4, extraMs = gl ? 1800 : 320) => {
      if (extraMs > 0) await page.waitForTimeout(extraMs);
      await page.evaluate(async n => {
        for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
      }, count);
    };
    const saveShot = async (key, extraMs = gl ? 2600 : 400) => {
      if (!capture) return;
      fs.mkdirSync(SHOTS_DIR, { recursive: true });
      await waitFrames(5, extraMs);
      const outPath = path.join(SHOTS_DIR, SHOT_NAMES[key]);
      await page.screenshot({ path: outPath });
      const size = fs.statSync(outPath).size;
      savedShots.push({ key, name: SHOT_NAMES[key], path: outPath, size });
      console.log(`[shot] ${SHOT_NAMES[key]} (${size} bytes)`);
    };
    const readAuto = () => page.evaluate(() => JSON.parse(localStorage.getItem('hexi.reign.v1.auto') || 'null'));
    const readLiveInfo = () => page.evaluate(() => {
      const raw = localStorage.getItem('hexi.reign.v1.auto');
      if (!raw || !globalThis.Reign || !globalThis.CountyMap) return null;
      const savedSights = { ...sights };
      const tt = countyTerrain();
      const parsed = JSON.parse(raw);
      if (parsed.map) tt.setCountyMap(parsed.map, parsed.plan?.cleared || []);
      Object.assign(sights, savedSights);
      const g = globalThis.Reign.load(raw, tt.kind);
      const entities = globalThis.ReignGrowth?.bindEntities?.(g.s, g.model, g.ground) || { walkers: [], caravans: [] };
      return {
        year: g.s.year,
        day: g.s.day,
        turn: g.s.turn,
        stageName: g.s.growth?.stageName || '',
        caravans: entities.caravans,
        walkerCount: entities.walkers.length
      };
    });
    const readOverlayAlpha = async (centerOnly = true) => {
      return page.locator('#overlay').evaluate((c, onlyCenter) => {
        const ctx = c.getContext('2d');
        if (!ctx || c.width === 0 || c.height === 0) return -1;
        const x0 = onlyCenter ? Math.floor(c.width * 0.3) : 0;
        const y0 = onlyCenter ? Math.floor(c.height * 0.3) : 0;
        const w = onlyCenter ? Math.max(1, Math.floor(c.width * 0.4)) : c.width;
        const h = onlyCenter ? Math.max(1, Math.floor(c.height * 0.4)) : c.height;
        const data = ctx.getImageData(x0, y0, w, h).data;
        let nonZero = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) nonZero++;
        return nonZero;
      }, centerOnly);
    };
    const snapSceneDataUrl = async () => {
      const buf = await page.screenshot({ clip: { x: 260, y: 120, width: 780, height: 520 } });
      return `data:image/png;base64,${buf.toString('base64')}`;
    };
    const meanPixelDelta = async (urlA, urlB) => {
      return page.evaluate(async ([a, b]) => {
        const loadImg = src => new Promise((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = rej;
          img.src = src;
        });
        const [ia, ib] = await Promise.all([loadImg(a), loadImg(b)]);
        const c = document.createElement('canvas');
        c.width = ia.width;
        c.height = ia.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(ia, 0, 0);
        const da = ctx.getImageData(0, 0, c.width, c.height).data;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(ib, 0, 0);
        const db = ctx.getImageData(0, 0, c.width, c.height).data;
        let diff = 0;
        const pixels = c.width * c.height;
        for (let i = 0; i < da.length; i += 4) {
          diff += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        }
        return diff / (pixels * 3);
      }, [urlA, urlB]);
    };
    const chartDelta = async baselineTag => {
      return page.locator('#surveyMap').evaluate((c, tag) => {
        const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        window.__surveySnapshots = window.__surveySnapshots || {};
        if (!window.__surveySnapshots[tag]) {
          window.__surveySnapshots[tag] = new Uint8ClampedArray(data);
          return 0;
        }
        const prev = window.__surveySnapshots[tag];
        if (prev.length !== data.length) return 999;
        let diff = 0;
        for (let i = 0; i < data.length; i += 4) {
          diff += Math.abs(data[i] - prev[i]) + Math.abs(data[i + 1] - prev[i + 1]) + Math.abs(data[i + 2] - prev[i + 2]);
        }
        return diff / ((data.length / 4) * 3);
      }, baselineTag);
    };
    const goPlace = async key => {
      await clickVisible('#location');
      await clickVisible(`[data-go="${key}"]`);
      await waitFrames(4, gl ? 2000 : 750);
    };
    const adjustView = async (stepsZoomIn = 0, stepsPan = []) => {
      for (let i = 0; i < stepsZoomIn; i++) {
        await clickVisible('#plus');
        await page.waitForTimeout(120);
      }
      for (const [dx, dy] of stepsPan) {
        await page.mouse.move(720, 450);
        await page.mouse.down();
        await page.mouse.move(720 + dx, 450 + dy, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(180);
      }
      await waitFrames(4, gl ? 1600 : 400);
    };
    const setMotionPref = async off => {
      await page.keyboard.press('g');
      await page.waitForSelector('.dm-page');
      await clickVisible('.dm-tabs [data-d-tab="settings"]');
      await clickVisible(`[data-d-pref="motion"][data-d-value="${off ? 'off' : 'on'}"]`);
      await clickVisible('#folio .cross');
      await waitFrames(3, gl ? 900 : 250);
    };

    // 1. 打开页面，校验平面/立体渲染上下文与降级提示
    await page.goto(url);
    await page.waitForSelector('#loading', { state: 'hidden' });
    const is2D = await page.locator('#landscape').evaluate(c => !!c.getContext('2d'));
    assert.equal(is2D, !gl, gl ? 'WebGL 模式不应降级为 2D canvas' : '平面模式须使用 2D canvas');
    if (!gl) {
      await page.waitForFunction(() => {
        const toast = document.querySelector('#toast');
        return toast && !toast.hidden && toast.textContent.includes('平面舆图模式');
      }, { timeout: 6000 });
      console.log('[ok] 平面降级提示与 Canvas2D 渲染核验通过');
    } else {
      console.log('[ok] WebGL 立体渲染上下文核验通过');
    }

    // 2. M1 全县六貌勘图弹窗与实时地形预览核验
    await clickVisible('[data-reign="county"]');
    await page.waitForSelector('#surveyMap');
    assert.equal(await page.locator('[data-biome]').count(), 6, '须提供 6 种地貌');
    assert.equal(await page.locator('[data-size]').count(), 3, '须提供 3 档县境尺寸');
    assert.equal(await page.locator('[data-walled]').count(), 2, '须提供无墙/初立城郭切换');
    assert.equal(await page.locator('[data-preview]').count(), 4, '须提供 4 种舆图预览模式');

    await clickVisible('[data-biome="oasis"]');
    await clickVisible('[data-size="compact"]');
    await clickVisible('[data-walled="0"]');
    await page.fill('#mapSeed', '1731');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
    assert.equal(await chartDelta('oasis_base'), 0);

    await clickVisible('[data-biome="foothill"]');
    assert((await chartDelta('oasis_base')) > 2, '切换地貌后预览图须明显变化');

    await clickVisible('[data-size="standard"]');
    await clickVisible('[data-walled="1"]');
    await clickVisible('[data-preview="water"]');
    await page.waitForTimeout(120);
    const waterDelta = await chartDelta('water_check');
    assert.equal(waterDelta, 0);
    await clickVisible('[data-preview="elevation"]');
    assert((await chartDelta('water_check')) > 2, '切换预览图层须重绘地形图');

    await page.fill('#mapSeed', '1000000');
    await clickVisible('#settle');
    assert(await page.locator('#mapSeed:invalid').isVisible(), '超界图号须触发校验');

    await page.fill('#mapSeed', '1731');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(180);
    await saveShot('survey', gl ? 1400 : 350);

    // 3. 验证无墙新局 + F 规划弹窗 + autoWall:1 + hexi-reign-3 存档往返
    await clickVisible('[data-walled="0"]');
    await clickVisible('[data-biome="oasis"]');
    await page.fill('#mapSeed', '1735');
    await page.keyboard.press('Enter');
    await clickVisible('#settle');
    await page.waitForSelector('#folio', { state: 'hidden' });
    await waitFrames(4, gl ? 2000 : 600);

    const unwalledSave = await readAuto();
    assert.equal(unwalledSave.version, 'hexi-reign-3', '全县新局须保存为 hexi-reign-3');
    assert.equal(unwalledSave.map.walled, false, '无墙开局 walled 应为 false');
    await goPlace('gate');
    assert.equal(await readOverlayAlpha(true), 0, '静置无工具/无图层/无工程时（城门视角 size<34）#overlay 中心像素须全透明');

    await page.keyboard.press('f');
    await page.waitForSelector('[data-plan-tab="wall"]');
    assert(await page.locator('[data-plan-tab="zone"]').isVisible(), '须含六坊划区页签');
    assert(await page.locator('[data-plan-tab="clear"]').isVisible(), '须含清障收料页签');
    await clickVisible('[data-auto-stage="1"]');
    assert.match(await page.innerText('#folio'), /拟筑墙/);
    await clickVisible('#orderAutoWall');
    await clickVisible('#sealWall');
    await page.waitForSelector('#folio', { state: 'hidden' });
    await waitFrames(3, gl ? 900 : 300);

    const projectSave = await readAuto();
    assert(projectSave.version === 'hexi-reign-3' && projectSave.journal.some(r => r[1] === 'plan' && r[2] === 'autoWall:1'), 'journal 须记录 autoWall:1');
    assert.match(await page.innerText('#fortify'), /木栅|余\s*\d+\s*日/, '#fortify 须显示在建工程状态');

    // 验证 localStorage 刷新读档往返
    await page.reload();
    await page.waitForSelector('#loading', { state: 'hidden' });
    await clickVisible('[data-reign="load:auto"]');
    await waitFrames(4, gl ? 1600 : 450);
    const reloaded = await readAuto();
    assert.deepEqual(reloaded, projectSave, 'hexi-reign-3 自动档刷新往返须完全一致');

    // 同时验证经由书册 #readReign 的导入往返
    const tempSavePath = path.join(ROOT, 'tests', '.tmp-hexi-v3-check.json');
    try {
      fs.writeFileSync(tempSavePath, JSON.stringify(projectSave));
      await page.setInputFiles('#readReign', tempSavePath);
      await page.waitForFunction(expectedTicks => {
        const s = JSON.parse(localStorage.getItem('hexi.reign.v1.auto') || 'null');
        return s && s.version === 'hexi-reign-3' && s.ticks === expectedTicks;
      }, projectSave.ticks);
      assert.deepEqual(await readAuto(), projectSave, 'hexi-reign-3 文件导入往返须完全一致');
    } finally {
      if (fs.existsSync(tempSavePath)) fs.unlinkSync(tempSavePath);
    }
    console.log('[ok] M1 六貌勘图、autoWall:1 盖印、hexi-reign-3 存档与刷新往返通过');

    // 4. 开启干净的初立城郭山麓县城（无施工遮罩），用于后续展示与回归验证
    await clickVisible('#file');
    await clickVisible('[data-reign="restart"]');
    await page.waitForSelector('#arrival', { state: 'visible' });
    await clickVisible('[data-reign="county"]');
    await page.waitForSelector('#surveyMap');
    await clickVisible('[data-biome="foothill"]');
    await clickVisible('[data-size="standard"]');
    await clickVisible('[data-walled="1"]');
    await page.fill('#mapSeed', '1731');
    await page.keyboard.press('Enter');
    await clickVisible('#settle');
    await page.waitForSelector('#folio', { state: 'hidden' });
    await waitFrames(5, gl ? 2600 : 700);

    const walledSave = await readAuto();
    assert.equal(walledSave.version, 'hexi-reign-3');
    assert.equal(walledSave.map.biome, 'foothill');
    assert.equal(walledSave.map.walled, true);
    const headerText = await page.innerText('#hud header span');
    assert.match(headerText, /(边塞聚落|荒凉村落|边城小邑|兴盛邑镇|河西繁城|边塞大县|河西重镇|聚落|小邑|邑镇|繁城|大县|州城)/, `页眉须包含城貌演进标签，实际: ${headerText}`);
    await goPlace('gate');
    assert.equal(await readOverlayAlpha(true), 0, '初立城郭静置时 #overlay 中心须全透明');
    console.log(`[ok] 初立城郭山麓县城已开局（页眉: ${headerText}）`);

    // 5. M2 自由筑城与六坊划区截图（在 #surveyMap 实际拖拽划出多类坊区）
    await page.keyboard.press('f');
    await page.waitForSelector('[data-plan-tab="zone"]');
    await clickVisible('[data-plan-tab="zone"]');
    await page.waitForSelector('[data-zone="residential"]');

    const paintZoneBox = async (zoneId, fx1, fz1, fx2, fz2) => {
      await clickVisible(`[data-zone="${zoneId}"]`);
      const box = await page.locator('#surveyMap').boundingBox();
      assert(box, '#surveyMap 须可见');
      await page.mouse.move(box.x + box.width * fx1, box.y + box.height * fz1);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * fx2, box.y + box.height * fz2, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(160);
    };
    await paintZoneBox('residential', 0.41, 0.36, 0.48, 0.44);
    await paintZoneBox('commercial', 0.52, 0.52, 0.59, 0.60);
    await paintZoneBox('civic', 0.41, 0.52, 0.48, 0.59);
    await paintZoneBox('industrial', 0.52, 0.36, 0.59, 0.44);
    await paintZoneBox('military', 0.61, 0.43, 0.66, 0.55);
    await paintZoneBox('agricultural', 0.31, 0.60, 0.39, 0.72);
    const folioZoneText = await page.innerText('#folio');
    assert.match(folioZoneText, /已划总计\s*[1-9]\d*\s*格/, '六坊划区拖拽后总格数须大于 0');
    await saveShot('plan', gl ? 1100 : 300);

    await clickVisible('#folio .cross');
    await waitFrames(4, gl ? 1400 : 400);
    assert.equal(await readOverlayAlpha(true), 0, '关闭规划卷后 #overlay 中心仍须全透明');
    console.log('[ok] M2 六坊划区拖拽与静置零墨迹核验通过');

    // 6. M3/M4 白昼城貌与驼队过东津桥（先派官运粮车，再推进至第 8 日使驼队整列行过东津桥）
    await clickVisible('#desks [data-reign="economy"]');
    await page.waitForSelector('#folio[open]');
    const buyBtn = page.locator('[data-reign="act:economy:buy"]').first();
    if (await buyBtn.count() && await buyBtn.isEnabled()) {
      await buyBtn.click();
      await page.waitForTimeout(120);
    }
    if (await page.locator('#folio[open]').count()) await clickVisible('#folio .cross');

    for (let step = 0; step < 7; step++) {
      const curDay = (await readLiveInfo()).day;
      if (curDay >= 8) break;
      await page.keyboard.press('g');
      await page.waitForSelector('.dm-page');
      await clickVisible('[data-d-step="1"]');
      if (await page.locator('#folio[open]').count()) await clickVisible('#folio .cross');
      await page.waitForTimeout(120);
    }
    const dayState = await readLiveInfo();
    console.log(`[info] 推进后日期: 第 ${dayState.year} 年第 ${dayState.day} 日, 城貌: ${dayState.stageName}, 商队数: ${dayState.caravans.length}, 行人绑定: ${dayState.walkerCount}`);
    console.log('[info] 商队位置:', JSON.stringify(dayState.caravans.map(c => ({ id: c.id, x: c.x, z: c.z, p: c.progress, isPublic: c.isPublic }))));

    // 调整镜头，兼顾东津桥驼队、城墙、林木、田陌与水体（保持 size < 34，避免远景地名牌遮挡）
    await goPlace('east');
    await clickVisible('#minus');
    await page.mouse.move(720, 450);
    await page.mouse.down();
    await page.mouse.move(580, 440, { steps: 8 });
    await page.mouse.up();
    await waitFrames(5, gl ? 2600 : 750);
    // 确保无任何施工遮罩残留
    assert.equal(await readOverlayAlpha(true), 0, '白昼成景时 #overlay 中心须保持透明');
    await saveShot('daytime', gl ? 2800 : 500);

    // 7. M4 时辰光影（昼/暮/夜）与冬沙天气像素差分核验 + 暮夜灯火截图
    await goPlace('city');
    await clickVisible('#plus');
    await clickVisible('#plus');
    await waitFrames(5, gl ? 2200 : 600);
    const dayImg = await snapSceneDataUrl();

    await page.keyboard.press('v');
    await page.waitForSelector('.ml-drawer:not([hidden])');
    await clickVisible('.ml-root [data-tod="dusk"]');
    await waitFrames(6, gl ? 2600 : 700);
    const duskImg = await snapSceneDataUrl();
    const duskDiff = await meanPixelDelta(dayImg, duskImg);
    assert(duskDiff > 3, `黄昏光影与白昼像素差过小: ${duskDiff.toFixed(2)}`);

    await clickVisible('.ml-root [data-tod="night"]');
    await waitFrames(6, gl ? 2800 : 800);
    const nightImg = await snapSceneDataUrl();
    const nightDayDiff = await meanPixelDelta(dayImg, nightImg);
    const nightDuskDiff = await meanPixelDelta(duskImg, nightImg);
    assert(nightDayDiff > 8, `夜间光影与白昼像素差过小: ${nightDayDiff.toFixed(2)}`);
    assert(nightDuskDiff > 4, `夜间光影与黄昏像素差过小: ${nightDuskDiff.toFixed(2)}`);

    // 收起图层面板，于晴秋夜间取干净全城灯火图（避免边缘裁切）
    await page.evaluate(() => {
      document.documentElement.dataset.season = 'autumn';
      document.documentElement.dataset.weather = 'clear';
    });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ml-drawer', { state: 'hidden' });
    await goPlace('city');
    await clickVisible('#plus');
    await clickVisible('#plus');
    await waitFrames(6, gl ? 2800 : 700);
    await saveShot('night', gl ? 2800 : 500);

    // 校验冬沙环境变化像素差（纯视觉 dataset，不改游戏存档）
    await page.evaluate(() => {
      document.documentElement.dataset.season = 'winter';
      document.documentElement.dataset.weather = 'sand';
    });
    await waitFrames(6, gl ? 2600 : 700);
    const winterSandImg = await snapSceneDataUrl();
    const winterNightDiff = await meanPixelDelta(nightImg, winterSandImg);
    assert(winterNightDiff > 5, `冬沙环境与晴夜像素差过小: ${winterNightDiff.toFixed(2)}`);
    console.log(`[ok] 时辰与天气像素差分通过 (dusk/day=${duskDiff.toFixed(2)}, night/day=${nightDayDiff.toFixed(2)}, winterSand/night=${winterNightDiff.toFixed(2)})`);

    // 恢复晴秋白昼
    await page.evaluate(() => {
      document.documentElement.dataset.season = 'autumn';
      document.documentElement.dataset.weather = 'clear';
    });
    await page.keyboard.press('v');
    await page.waitForSelector('.ml-drawer:not([hidden])');
    await clickVisible('.ml-root [data-tod="day"]');
    await waitFrames(5, gl ? 2200 : 600);

    // 8. M5 十层专题舆图抽屉核验与截图（拉近至 size < 34 以避免地名牌干扰热力图）
    await goPlace('city');
    await clickVisible('#plus');
    await clickVisible('#plus');
    await waitFrames(4, gl ? 1600 : 450);

    const fortifyBox = await page.locator('#fortify').boundingBox();
    const drawerBox = await page.locator('.ml-drawer').boundingBox();
    assert(fortifyBox && drawerBox, '#fortify 与 .ml-drawer 须同时可见');
    const clearance = drawerBox.y - (fortifyBox.y + fortifyBox.height);
    assert(clearance >= 0, `专题图层抽屉与 #fortify 重叠，间距=${clearance.toFixed(1)}px`);
    console.log(`[ok] 专题图层抽屉与 #fortify 垂直净空 ${clearance.toFixed(1)}px`);

    for (const layerId of ['population', 'landvalue', 'water', 'military']) {
      await clickVisible(`.ml-root [data-layer="${layerId}"]`);
      await waitFrames(4, gl ? 1400 : 380);
      const metaHidden = await page.locator('.ml-meta').isHidden();
      assert(!metaHidden, `${layerId} 图层开启后图例与摘要须显示`);
      const activeName = await page.innerText('.ml-active-name');
      assert(activeName.trim().length > 0, `${layerId} 图层名称不可为空`);
      assert((await readOverlayAlpha(false)) > 1000, `${layerId} 图层开启后 #overlay 须绘制热力覆盖`);
    }

    // 切换至地价估值层并悬停城中坐标，确保 .ml-hover 与小地图热力同步且完整入镜
    await clickVisible('.ml-root [data-layer="landvalue"]');
    await waitFrames(5, gl ? 2000 : 500);
    await page.mouse.move(680, 440);
    await page.waitForTimeout(220);
    const hoverText = await page.innerText('.ml-hover');
    assert(hoverText && hoverText !== '移至图格察看详情', `悬停坐标读数未更新: ${hoverText}`);
    await page.locator('.ml-drawer').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(150);
    console.log(`[ok] 专题图层悬停读数: ${hoverText}`);
    await saveShot('layers', gl ? 2200 : 450);

    // 关闭专题图层与抽屉，复查 #overlay 归零
    await clickVisible('.ml-root [data-layer=""]');
    await page.keyboard.press('v');
    await page.waitForSelector('.ml-drawer', { state: 'hidden' });
    await waitFrames(4, gl ? 1200 : 320);
    assert.equal(await readOverlayAlpha(true), 0, '关闭专题图层后 #overlay 中心须恢复全透明');
    console.log('[ok] M5 专题图层开关、净空、热力与归零复查通过');

    // 9. M5 实景直点办政卷签核验与截图（点击真实在场居民，验证月俸以两计价且按钮可用）
    await goPlace('gate');
    await clickVisible('#plus');
    await setMotionPref(true); // 暂停人物走动以便精确点击真实居民

    const computeWalkerScreenPts = async (sightKey, zoomFactor = 0.78) => {
      return page.evaluate(({ sk, zf }) => {
        const raw = localStorage.getItem('hexi.reign.v1.auto');
        if (!raw || !globalThis.ReignGrowth || !globalThis.CountyMap || !globalThis.Reign) return [];
        const savedSights = { ...sights };
        const parsed = JSON.parse(raw);
        const tt = countyTerrain();
        if (parsed.map) tt.setCountyMap(parsed.map, parsed.plan?.cleared || []);
        const layout = tt.countyMap;
        Object.assign(sights, savedSights);
        const g = globalThis.Reign.load(raw, tt.kind);
        const b = layout.bounds;
        const entities = globalThis.ReignGrowth.bindEntities(g.s, g.model, g.ground);
        const walkers = entities.walkers || [];
        const hashIdx = n => {
          let h = Math.imul((n | 0) + 1, 2654435761) >>> 0;
          h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
          return h >>> 0;
        };
        const sight = layout.sights[sk];
        const view = { x: sight[1], z: sight[2], size: sight[3] * zf, a: sight[4], p: sight[5] };
        const maxS = Math.max(106, Math.ceil(Math.max(b.halfX * 2, b.halfZ * 2) * 0.92));
        const wide = Math.max(0, Math.min(1, (view.size - 60) / (maxS - 60)));
        const free = innerHeight - Math.min(212, innerHeight * 0.35) * wide;
        const scale = Math.min(free, innerWidth * (0.98 - 0.31 * wide)) / view.size;
        const c = Math.cos(view.a), sn = Math.sin(view.a);
        const project = (x, z, y) => {
          const dx = x - view.x, dz = z - view.z;
          return [
            innerWidth / 2 + scale * (dx * c - dz * sn),
            innerHeight / 2 + scale * ((dx * sn + dz * c) * Math.sin(view.p) - y * Math.cos(view.p))
          ];
        };
        const pts = [];
        for (let i = 0; i < walkers.length; i++) {
          const w = walkers[i];
          const hx = Number(w.homeX) || 0, hz = Number(w.homeZ) || 0;
          const wx = Number(w.workX) || hx, wz = Number(w.workZ) || hz;
          const dist = Math.hypot(wx - hx, wz - hz);
          const phase = (hashIdx(i) % 1000) / 1000;
          const u = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
          const px = dist < 0.2 ? hx : hx + (wx - hx) * u;
          const pz = dist < 0.2 ? hz : hz + (wz - hz) * u;
          const baseY = (layout.heightAt ? layout.heightAt(px, pz) : 0) + 0.04;
          const [u2, v2] = project(px, pz, baseY + 0.45);
          if (u2 > 280 && u2 < 1040 && v2 > 140 && v2 < 700) {
            pts.push({
              u: Math.round(u2),
              v: Math.round(v2),
              name: w.name,
              income: w.income,
              isFarmer: !!w.isFarmer,
              score: Math.hypot(u2 - 660, v2 - 420) + (w.isFarmer ? 260 : 0)
            });
          }
        }
        pts.sort((a, b2) => a.score - b2.score);
        return pts.slice(0, 20);
      }, { sk: sightKey, zf: zoomFactor });
    };

    const candidatePoints = await computeWalkerScreenPts('gate', 0.78);
    console.log(`[info] 城门视角可点击居民候选数: ${candidatePoints.length}`);

    let ctxOpened = false;
    let ctxText = '';
    for (const pt of candidatePoints) {
      await page.mouse.click(pt.u, pt.v);
      await page.waitForTimeout(260);
      const isPerson = await page.locator('#info.ctx-mode .ml-ctx[data-ctx-kind="person"]').count();
      if (isPerson > 0 && await page.locator('#info.ctx-mode').isVisible()) {
        ctxOpened = true;
        ctxText = await page.locator('#info.ctx-mode .ml-ctx').innerText();
        console.log(`[ok] 实景直点命中居民 ${pt.name} (${pt.u}, ${pt.v})`);
        break;
      }
    }
    if (!ctxOpened) {
      // 后备：若城门视角无居民靠近，拉至全城视角重试真实点击
      await goPlace('city');
      await clickVisible('#plus');
      await waitFrames(4, gl ? 1400 : 350);
      const cityPts = await computeWalkerScreenPts('city', 0.78);
      console.log(`[info] 全城视角可点击居民候选数: ${cityPts.length}`);
      for (const pt of cityPts) {
        await page.mouse.click(pt.u, pt.v);
        await page.waitForTimeout(260);
        if (await page.locator('#info.ctx-mode .ml-ctx[data-ctx-kind="person"]').count() > 0) {
          ctxOpened = true;
          ctxText = await page.locator('#info.ctx-mode .ml-ctx').innerText();
          console.log(`[ok] 全城视角实景直点命中居民 ${pt.name} (${pt.u}, ${pt.v})`);
          break;
        }
      }
    }
    assert(ctxOpened, '实景直点须命中真实居民并弹出 #info.ctx-mode .ml-ctx 卷签');
    assert.match(ctxText, /\d+\.\d{2}\s*两/, `居民卷签月俸须以“两”显示（两位小数），实际:\n${ctxText}`);
    assert(!/[1-9]\d{2,}\.\d{2}\s*两/.test(ctxText), `居民月俸疑为分值误显示:\n${ctxText}`);
    const enabledBtns = await page.locator('#info.ctx-mode .ml-ctx-actions button:enabled').count();
    assert(enabledBtns >= 1, '居民办政卷签须至少包含 1 个可用办政按钮');
    await saveShot('context', gl ? 1800 : 350);

    await clickVisible('#info.ctx-mode .cross');
    await page.waitForSelector('#info', { state: 'hidden' });
    await setMotionPref(false);

    // 10. 最终零错误核验
    assert.deepEqual(errors, [], `控制台或页面出现错误: ${errors.join(' | ')}`);
    console.log(`\n[PASS] ${gl ? 'WebGL 立体' : '平面降级'}模式全县舆图回归测试全部通过，零控制台/页面错误。`);
    if (savedShots.length) {
      console.log('已生成实机截图:');
      for (const shot of savedShots) {
        console.log(`  - ${shot.path} (${shot.size} bytes)`);
      }
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

run().catch(err => {
  console.error('[FAIL]', err);
  process.exitCode = 1;
});
