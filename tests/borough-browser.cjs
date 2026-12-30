'use strict';
// PC 实际点击。npm start 后指定 REIGN_URL，或以本机服务加载单文件版。
// 可选 --webgl 与 BOROUGH_SHOTS=截图目录。
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const url=process.env.REIGN_URL||'http://127.0.0.1:8090/county/?play';
const gl=process.argv.includes('--webgl'),shots=process.env.BOROUGH_SHOTS;
const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
(async()=>{
  const browser=await chromium.launch({executablePath,args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
  const errors=[];
  p.setDefaultTimeout(gl?80000:15000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const click=sel=>p.locator(sel).first().click(),close=()=>click('#folio .cross');
  const bh=id=>click('[data-bh="'+id+'"]'),action=id=>click('[data-reign="'+id+'"]');
  const file=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hexi.reign.v1.auto')));
  const stat=n=>p.locator('#stores strong').nth(n).innerText();
  const folio=()=>p.innerText('#folio');
  const hotkey=async()=>{await p.keyboard.press('h');await p.waitForSelector('#folio[open]')};
  const ready=async()=>{
    await p.waitForSelector('#loading',{state:'hidden'});
    assert.equal(await p.locator('#landscape').evaluate(el=>!!el.getContext('2d')),!gl);
  };
  async function shot(name,settle=false){
    if(settle){
      await p.waitForTimeout(gl?2100:950);
      await p.waitForFunction(()=>document.querySelector('#landscape').width>1000);
    }
    if(shots)await p.screenshot({path:path.join(shots,name+'.png')});
    console.log(name);
  }
  async function place(x,z){
    const pt=await p.evaluate(([x,z])=>{
      const v=countyView();
      Object.assign(v.view,{x:0,z:1,size:29,a:.29,p:.83});
      return v.screen(x,z);
    },[x,z]);
    await p.mouse.click(...pt);
    await action('approve');
  }
  try{
    await p.goto(url);await ready();await shot('赴任');
    await action('pioneer');await click('#settle');await shot('荒村',true);
    assert.deepEqual((await file()).journal[0],[0,'living','register']);
    await click('#desks [data-reign=water]');await action('act:water:edit');await action('act:water:bypass');await close();
    await hotkey();await bh('tab:works');await shot('民间选址');
    await p.locator('#bhMap').click({position:{x:110,y:92}});
    await click('#bhProtect button');assert.match(await folio(),/解除保留/);
    await click('[data-bh^="works:unlock:"]');
    await bh('works:stop');assert.match(await folio(),/停建/);await bh('works:balanced');
    await bh('tab:homes');await bh('build');await place(-9,7);await place(-6,3);
    await action('done');assert.equal(await stat(0),'490');
    await action('housing');await shot('林荫民居');
    await bh('settle:-9:7');assert.match(await folio(),/3 \/ 10/);
    const before=await stat(3);
    await click('.bh-tenants button');await shot('居民小传');
    await bh('relocate');assert.match(await folio(),/指名迁居/);assert.equal(await stat(3),before);
    await bh('tab:homes');await bh('home:-9:7');
    await bh('upgrade:-9:7');await shot('核准改建');await bh('back');assert.equal(await stat(0),'490');
    await bh('upgrade:-9:7');await bh('confirm:upgrade:-9:7');assert.equal(await stat(0),'442');
    assert.match(await folio(),/还需 5 日/);
    const pending=await file();await p.reload();await ready();await action('load:auto');
    assert.deepEqual(await file(),pending);
    await hotkey();await bh('advance');assert.equal((await file()).ticks,5);
    await hotkey();assert.match(await folio(),/合院/);await shot('合院落成');
    await bh('visit:-9:7');await shot('合院实景',true);
    await p.mouse.click(720,450);assert.match(await folio(),/合院/);
    await bh('tab:migration');await bh('rent:low');await bh('invite');await bh('confirm:invite');
    assert.equal(await stat(0),'430');assert.equal(await stat(3),'392');
    assert(await p.isDisabled('[data-bh=invite]'));await shot('迁徙簿');
    await bh('wait');
    for(let i=0;i<6&&(await file()).ticks<30;i++){
      if(await p.locator('#folio').isVisible())await close();
      await action('next');
    }
    assert.equal((await file()).ticks,30);
    if(await p.locator('#folio').isVisible())await close();
    await hotkey();await bh('tab:works');await shot('民间营造');
    await click('[data-bh^="lot:"]');assert.match(await folio(),/民间房契/);
    const paid=Number(await stat(0));
    await click('[data-bh^="buy:"]');await shot('收购用印');
    await click('[data-bh^="confirm:buy:"]');assert(Number(await stat(0))<paid);
    assert.equal(await p.locator('[data-bh^="lot:"]').count(),0);await close();
    const legacy=path.resolve(__dirname,'../docs/frontier/城防存档/四 · 河湾新城.json');
    await p.setInputFiles('#readReign',legacy);
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('hexi.reign.v1.auto')).ticks===2340);
    const old=JSON.parse(fs.readFileSync(legacy));
    await hotkey();assert.deepEqual(await file(),old);await bh('register');await shot('旧城立籍');
    assert.deepEqual((await file()).journal.slice(0,-1),old.journal);
    await bh('tab:people');await p.fill('#bhQuery','141');
    assert.match(await folio(),/第 141 户/);await close();
    const official=await file();
    const sample=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hexi.reign.v1.borough.auto')));
    const restart=async()=>{await click('#file');await action('restart')};
    await restart();await action('neighborhood');await shot('街坊试局');
    await action('quarter:1');await shot('街坊渐盛',true);
    const streets=await sample();
    assert.deepEqual(streets,JSON.parse(fs.readFileSync(path.resolve(__dirname,'../docs/households/街坊存档/二 · 街坊渐盛.json'))));
    await hotkey();await shot('楼院与住户');assert.match(await folio(),/楼院/);
    await bh('tab:works');await shot('民间房契');
    assert.match(await folio(),/本月预计 · 民资尚缺 41 两/);
    assert.match(await folio(),/上月结算 · 民资尚缺 54 两/);
    if(!gl){
      for(const [width,height] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){
        await p.setViewportSize({width,height});
        for(const tab of ['homes','people','migration','works']){
          await bh('tab:'+tab);
          const excess=await p.locator('#folio').evaluate(el=>el.scrollWidth-el.clientWidth);
          assert.ok(excess<=1,width+' 像素下 '+tab+' 横向超出 '+excess);
        }
      }
      await p.setViewportSize({width:1440,height:900});
    }
    await bh('lot:-7:3');await bh('buy:-7:3');await bh('confirm:buy:-7:3');await close();
    const purchased=await sample();assert.equal(purchased.journal.at(-1)[2],'buy:-7:3');
    await restart();await action('neighborhood');await action('quarter:resume');
    assert.deepEqual(await sample(),purchased);assert.deepEqual(await file(),official);
    await restart();await action('neighborhood');await action('quarter:2');
    await shot('七年新城',true);assert.equal((await sample()).ticks,2370);
    await hotkey();assert.match(await folio(),/20 座/);await close();
    await restart();await action('neighborhood');await action('quarter:0');
    await shot('官宅初成',true);assert.equal(await stat(0),'448');
    await hotkey();await bh('upgrade:-10:-3');await bh('confirm:upgrade:-10:-3');await bh('advance');
    assert.equal((await sample()).ticks,5);assert.deepEqual(await file(),official);
    console.log('三份街坊试局、收购和独立存档续玩通过');
    assert.deepEqual(errors,[]);
    console.log((gl?'WebGL':'平面')+' · 户籍、指名迁居、林荫改建、招徕、民资、保留地、旧城立籍通过。');
  }catch(e){
    console.error(e.message.slice(0,420),e.stack?.split('\n').slice(-4),errors.slice(0,2));
    if(shots)await p.screenshot({path:path.join(shots,'问题现场.png')}).catch(()=>{});
    process.exitCode=1;
  }finally{await browser.close()}
})();
