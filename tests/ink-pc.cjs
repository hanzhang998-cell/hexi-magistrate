// 执行前先 npm run package:reign。浏览器只从本地内嵌文件读入，不启动应用服务器。
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pageFile=path.resolve(__dirname,'../dist/河西守令.html');
const real3D=process.argv.includes('--webgl');
const slot='hexi.reign.v1.auto';
(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:real3D?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']
  });
  try{
    const errors=[],requested=[];
    const page=await browser.newPage({viewport:{width:1366,height:768},locale:'zh-CN',reducedMotion:'reduce'});
    const fromDisk=process.argv.includes('--file');
    const origin=fromDisk?require('node:url').pathToFileURL(pageFile).href:'http://127.0.0.1:31990/play';
    page.setDefaultTimeout(90000);
    await page.route('**/*',r=>{
      if(r.request().url()===origin)return fromDisk?r.continue():r.fulfill({path:pageFile,contentType:'text/html;charset=utf-8'});
      requested.push(r.request().url());return r.abort();
    });
    page.on('pageerror',e=>errors.push(e.stack));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
    const hit=q=>page.locator(q).filter({visible:true}).first().click();
    const ready=()=>page.waitForSelector('#loading',{state:'hidden'});
    const snap=async name=>{
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const buf=await page.screenshot();
      if(process.env.INK_SHOTS)fs.writeFileSync(path.join(process.env.INK_SHOTS,name+'.png'),buf);
      return buf;
    };
    const saved=()=>page.evaluate(k=>localStorage.getItem(k),slot);
    const survey=async()=>{
      const biome=await page.locator('[data-biome][aria-pressed=true]').getAttribute('data-biome');
      const form=await page.locator('#countyForm').textContent();
      const seed=Number(await page.locator('#mapSeed').inputValue());
      return {biome,form,seed};
    };
    await page.goto(origin);await ready();
    assert.equal(await page.locator('#landscape').evaluate(c=>!!c.getContext('2d')),!real3D);
    await hit('[data-reign=county]');
    for(const biome of ['valley','frontier','gobi','oasis','steppe','foothill']){
      await hit('[data-biome='+biome+']');
      await page.fill('#mapSeed','1731');await page.press('#mapSeed','Enter');
      const a=await survey();
      await hit('#newStreets');
      const b=await survey();
      assert.equal(a.biome,b.biome);assert.notEqual(a.form,b.form);assert.notEqual(a.seed,b.seed);
      assert.match(await page.locator('#countyConnect').innerText(),/贯通/);
      console.log(biome,a.form,a.seed,'→',b.form,b.seed);
    }
    await hit('#newRegion');assert.notEqual((await survey()).biome,'foothill');
    await hit('[data-biome=foothill]');await hit('[data-walled="1"]');
    await page.fill('#mapSeed','1731');await page.press('#mapSeed','Enter');
    await snap('survey');
    await hit('#settle');await page.locator('#arrival').waitFor({state:'hidden'});
    const save=await saved(),cfg=JSON.parse(save).map;
    assert.deepEqual(cfg,{biome:'foothill',size:'standard',seed:1731,walled:true,ink:true});
    await page.evaluate(()=>document.documentElement.setAttribute('data-still',''));
    await hit('#location');await hit('.spots [data-go="gate"]');
    let prior=await snap('gate');
    for(const [name,button] of [['rotate','right'],['pan','middle'],['zoom','wheel']]){
      await page.mouse.move(630,315);
      if(button==='wheel')await page.mouse.wheel(0,-400);
      else{
        await page.mouse.down({button});await page.mouse.move(751,377,{steps:3});await page.mouse.up({button});
      }
      const next=await snap(name);
      assert(!prior.equals(next),name);prior=next;
    }
    assert.equal(await saved(),save);
    await page.reload();await ready();await hit('[data-reign="load:auto"]');
    await page.locator('#arrival').waitFor({state:'hidden'});
    assert.equal(await saved(),save);
    assert.deepEqual(requested,[]);assert.deepEqual(errors,[]);
    console.log(real3D?'WebGL':'Canvas2D','离线单文件六地貌、换街形、随缘选址、相机和续玩通过。');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
