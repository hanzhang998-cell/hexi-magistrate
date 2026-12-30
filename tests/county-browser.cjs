'use strict';

// 启动本地服务后运行 node tests/county-browser.cjs。附加 --enable-unsafe-swiftshader 验证立体模式。
// 可设置 CHROMIUM_PATH 与 COUNTY_URL。使用 Playwright 的隔离上下文，不读写玩家的图册。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const url = process.env.COUNTY_URL || 'http://127.0.0.1:8090/county/';
const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const webgl = process.argv.includes('--enable-unsafe-swiftshader');
const errors = [];

async function open(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? {width:390,height:844} : {width:1152,height:704},
    locale:'zh-CN', hasTouch:mobile, isMobile:mobile, acceptDownloads:true
  });
  page.setDefaultTimeout(webgl ? 60000 : 15000);
  page.on('pageerror',e=>errors.push(e.stack || e.message));
  page.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('#loading',{state:'hidden'});
  assert.equal(await page.locator('#landscape').evaluate(c=>!!c.getContext('2d')), !webgl, '未启用指定渲染模式');
  assert(await page.locator('#undo').isDisabled());
  return page;
}

const buildings = page => page.evaluate(()=>JSON.parse(localStorage.getItem('hexi.county.v1'))?.buildings || []);
const tool = id => '[data-tool="'+id+'"]';
const angle = page => page.locator('#needle').evaluate(n=>n.style.transform);

// 等待整段镜头动画走完。地名会在到达目标之前变化，不能只等地名。
async function arrived(page,name) {
  await page.waitForFunction(([start,name])=>performance.now()-start>620 &&
    document.querySelector('#district').textContent===name,[await page.evaluate(()=>performance.now()),name]);
}

async function desktop(browser) {
  const page = await open(browser,false);
  const click = selector => page.locator(selector).click();
  const {width,height} = page.viewportSize();
  const x = width/2, y = height/2;
  async function drag(button,from,to) {
    await page.mouse.move(from,y);
    await page.mouse.down({button});
    await page.mouse.move(to,y,{steps:3});
    await page.mouse.up({button});
  }
  async function expectCameraChange(action) {
    const before = await page.locator('#miniMap').evaluate(c=>c.toDataURL());
    await action();
    await page.waitForFunction(old=>document.querySelector('#miniMap').toDataURL()!==old,before);
  }
  await click('#help');
  assert.match(await page.locator('#folio').innerText(),/营造/);
  await click('#folio .cross');
  const initialAngle=await angle(page);
  await click('#tour');
  assert(await page.locator('#palette').isHidden());
  assert.equal(await page.locator('#gallery strong').innerText(),'河西南门');
  await click('#prevView');
  assert.equal(await page.locator('#gallery strong').innerText(),'祁连水磨');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#gallery strong').innerText(),'河西南门');
  await click('#nextView');
  await arrived(page,'河西县衙');
  await page.mouse.click(x,y);
  assert(await page.locator('#info').isHidden());
  await page.keyboard.press('Escape');
  await arrived(page,'南门长街');
  assert(await page.locator('#palette').isVisible());
  assert(Math.abs(parseFloat((await angle(page)).slice(7))-parseFloat(initialAngle.slice(7)))<1e-5);
  assert.equal((await buildings(page)).length,0);
  console.log('通过建筑近赏、首尾切换、退出后恢复原镜头和防误建检查。');
  await expectCameraChange(()=>drag('left',x,x+115));
  assert(await page.locator('#info').isHidden());
  const startAngle=await angle(page);
  await expectCameraChange(()=>drag('right',x,x+137));
  assert.notEqual(await angle(page),startAngle);
  await expectCameraChange(()=>page.mouse.wheel(0,-240));
  await expectCameraChange(()=>click('#minus'));
  await expectCameraChange(()=>click('#plus'));
  await click('#north');
  await page.waitForFunction(()=>Math.abs(parseFloat(document.querySelector('#needle').style.transform.slice(7)))<.00001);
  await click('#miniMap');
  await arrived(page,'河西县城');
  console.log('通过拖动、右键转向、滚轮、缩放按钮、归北和小地图检查。');

  await click('#plot');
  await arrived(page,'城东新坊');
  await click(tool('house'));
  await page.mouse.click(x,y);
  await page.mouse.click(x,y); // 同一格不能重复建造
  const [house] = await buildings(page);
  assert.deepEqual([house.tool,house.x,house.z],['house',16,11]);
  assert.equal((await buildings(page)).length,1);
  await click('#exit');
  await page.mouse.click(x,y);
  assert.equal(await page.locator('#info h2').innerText(),'民居');
  await click('#inspectAction');
  assert.equal((await buildings(page)).length,0);
  await click('#undo');
  assert.deepEqual(await buildings(page),[house]);
  await click('#redo');
  assert.equal((await buildings(page)).length,0);
  await page.keyboard.press('Control+z');

  await click('#atlas');
  await click('[data-go="plain"]');
  await arrived(page,'西郊空地');
  await click(tool('shop'));
  await click('#turn');
  await page.mouse.click(x,y);
  const [,shop] = await buildings(page);
  assert.deepEqual([shop.tool,shop.rotation,shop.w,shop.d,shop.x,shop.z],['shop',1,3,5,-37,11]);
  await click(tool('bridge'));
  await click('#plot');
  await arrived(page,'北河滩');
  await drag('left',x-230,x+230);
  const built=await buildings(page);
  assert.deepEqual(built.slice(2).map(b=>[b.tool,b.x,b.z,b.rotation]),[34,35,36,37,38].map(i=>['bridge',i,-34,1]));
  await click(tool('erase'));
  await drag('left',x-230,x+230);
  assert.deepEqual(await buildings(page),[house,shop]);
  await click('#undo');
  assert.deepEqual(await buildings(page),built);
  await page.keyboard.press('Escape');
  assert(await page.locator('#exit').isHidden());
  console.log('通过空地和舆图跳转、建房、察看、旋转商铺、五段连桥、拖拆和撤销重做检查。');

  await click('#file');
  const [download]=await Promise.all([page.waitForEvent('download'),click('#export')]);
  const buffer=fs.readFileSync(await download.path());
  assert.deepEqual(JSON.parse(buffer),{version:1,buildings:built});
  await click('#clear');
  await click('#confirm');
  assert.equal((await buildings(page)).length,0);
  async function upload(contents) {
    await click('#file');
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('#import')]);
    await chooser.setFiles({name:'营造图.json',mimeType:'application/json',buffer:contents});
    await page.waitForSelector('#folio',{state:'hidden'});
  }
  await upload(buffer);
  assert.deepEqual(await buildings(page),built);
  await upload(Buffer.from('{"version":1,"buildings":[null]}'));
  assert.deepEqual(await buildings(page),built);
  await page.reload();
  await page.waitForSelector('#loading',{state:'hidden'});
  await click('#file');
  assert.equal(await page.locator('#folio b').innerText(),String(built.length));
  assert.deepEqual(await buildings(page),built);
  await page.context().close();
  console.log('通过图册下载、清空、读入、无效文件保护和刷新恢复检查。');
}

async function touch(browser) {
  const page = await open(browser,true);
  const tap = selector => page.locator(selector).tap();
  await tap('#tour');
  await tap('#nextView');
  assert.equal(await page.locator('#gallery strong').innerText(),'河西县衙');
  await tap('#endTour');
  assert(await page.locator('#palette').isVisible());
  await tap('#plot');
  await arrived(page,'城东新坊');
  await tap(tool('house'));
  // 分先后抬起两指，最后一指既不能落子，也不能留下未清除的起点。
  const client=await page.context().newCDPSession(page);
  const gesture=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
  const a={id:1,x:145,y:420}, b={id:2,x:245,y:420};
  const before=await angle(page);
  await gesture('touchStart',[a]);
  await gesture('touchStart',[a,b]);
  await gesture('touchMove',[{...a,x:120,y:390},{...b,x:270,y:450}]);
  await gesture('touchEnd',[{...a,x:120,y:390}]);
  await gesture('touchEnd',[]);
  assert.equal((await buildings(page)).length,0);
  await page.waitForFunction(initial=>document.querySelector('#needle').style.transform!==initial,before);
  await page.touchscreen.tap(195,422);
  assert.equal((await buildings(page)).length,1);
  await page.context().close();
  console.log('通过触屏双指缩放转向不误建，随后单指点建一座。');
}

(async()=>{
  const browser=await chromium.launch({executablePath,args:webgl ?
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader'] : ['--disable-webgl']});
  try {
    await desktop(browser);
    await touch(browser);
    assert.deepEqual(errors,[]);
    console.log((webgl?'立体':'平面')+'浏览器验收通过。');
  } finally {
    await browser.close();
    if (errors.length) console.error(errors);
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
