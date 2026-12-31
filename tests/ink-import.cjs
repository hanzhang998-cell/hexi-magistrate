'use strict';

// 默认临时启动本地静态服务。也可设置 REIGN_URL 指向已有服务，加 --webgl 验证立体模式。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const http=require('node:http');
const {start}=require('../scripts/domain-engine.cjs');
require('../public/county/ink-paths.js');
const gl=process.argv.includes('--webgl');
const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
const docs=path.resolve(__dirname,'../docs');
const dir=path.join(docs,'map/县域存档');
const slot='hexi.reign.v1.auto';
function serve(req,res){
  const file=new URL(req.url,'http://localhost').pathname.replace(/^\/county\/$/,'/county/index.html');
  if(!/^\/(county|reign|demo)\/[\w.-]+\.(css|html|js)$/.test(file)){
    res.writeHead(404);res.end();return;
  }
  const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css'};
  fs.readFile(path.join(__dirname,'../public',file),(err,body)=>{
    res.writeHead(err?404:200,{'Content-Type':mime[path.extname(file)]+'; charset=utf-8'});
    res.end(body);
  });
}

(async()=>{
  const browser=await chromium.launch({executablePath,
    args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const server=http.createServer(serve);
  try{
    let url=process.env.REIGN_URL;
    if(!url){
      await new Promise((done,reject)=>server.on('error',reject).listen(0,'127.0.0.1',done));
      url='http://127.0.0.1:'+server.address().port+'/county/?play';
    }
    const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.stack||e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
    const click=q=>page.locator(q).first().click();
    const saved=()=>page.evaluate(key=>localStorage.getItem(key),slot);
    const stable=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const read=async(name,raw)=>{
      await page.setInputFiles('#readReign',{name,mimeType:'application/json',buffer:Buffer.from(raw)});
      await page.waitForFunction(({key,text})=>localStorage.getItem(key)===text||
        document.querySelector('#folio[open]')?.innerText.includes('无法读入'),{key:slot,text:raw},{timeout:180000});
      assert.equal(await saved(),raw,name+' 重放与自动存档应逐字一致');
      assert(await page.locator('#arrival').isHidden());
      await stable();
      assert.deepEqual(errors,[]);
      console.log(name,JSON.parse(raw).ticks+' 天，自动存档一致');
    };
    const readFile=file=>read(path.basename(file),fs.readFileSync(file,'utf8').trim());
    page.setDefaultTimeout(gl?90000:30000);
    await page.goto(url);
    await page.waitForSelector('#loading',{state:'hidden'});
    assert.equal(await page.locator('#landscape').evaluate(c=>!!c.getContext('2d')), !gl);
    assert.equal(await page.locator('#arrival .begin .primary').getAttribute('data-reign'),'county');
    assert.equal(await page.locator('[data-reign="start"]').innerText(),'经典赴任');
    await click('[data-reign="county"]');
    await click('[data-biome="foothill"]');await click('[data-size="standard"]');await click('[data-walled="1"]');
    await page.fill('#mapSeed','1731');await click('#settle');
    await page.locator('#arrival').waitFor({state:'hidden'});
    const opening=await saved(),cfg=JSON.parse(opening).map;
    assert.deepEqual(cfg,{biome:'foothill',size:'standard',seed:1731,walled:true,ink:true});
    const gate=await page.evaluate(()=>sights.gate);
    assert.notEqual(gate[1],0,'新图南门按布局定位');
    console.log('全县新图，山麓 1731，开局镜头地标 '+gate[0]);
    await page.reload();
    await page.waitForSelector('#loading',{state:'hidden'});
    assert.equal(await page.locator('#arrival .begin .primary').getAttribute('data-reign'),'load:auto');
    await click('[data-reign="load:auto"]');
    await page.locator('#arrival').waitFor({state:'hidden'});
    assert.equal(await saved(),opening);

    // 同号原版地图上，给两名非户主成员签工，送次学童入塾；不借助页面注入替换程序。
    const g=start('town','scholar',{mapVersion:3,biome:'foothill',size:'standard',seed:1731,walled:true});
    for(const id of ['open','town:found','town:family','town:policy:pause'])assert(g.act('society',id));
    for(const id of ['121.2','121.3'])assert(g.act('employment','find:'+id));
    assert(g.act('education','enroll:121.5:basic'));
    g.advance(30,false);
    await read('马家工学.json',g.file());
    assert.equal(await page.evaluate(()=>sights.gate[1]),0,'同种子旧图须恢复原南门');
    const routed=InkPaths.route(g.s.mapLayout,g.model.items(),ReignGrowth.bindEntities(g.s,g.model,g.ground));
    const walker=routed.walkers[0];
    assert.equal(walker.personId,121);
    const {x,z}=InkPaths.sample(walker,0,0);
    await click('#location');await click('[data-go="city"]');await stable();
    const point=await page.evaluate(({x,z,y})=>{
      const c=countyView();
      c.go(sights.city);c.advance(Infinity);
      return c.screen(x,z,y);
    },{x,z,y:gl?g.s.mapLayout.heightAt(x,z)+.49:0});
    for(const [action,q] of [['job','[data-job="worker:121.2"]'],['school','[data-edu="pick:121.5"]']]){
      await page.mouse.click(...point);
      await stable();
      const ctx=page.locator('#info.ctx-mode .ml-ctx[data-ctx-kind="person"]');
      assert(await ctx.isVisible(),JSON.stringify({point,x,z,errors,info:await page.locator('#info').textContent()}));
      const text=await ctx.innerText();
      assert(text.includes(walker.name)&&text.includes('2 人签工')&&text.includes('1 人在读'),text);
      await ctx.locator('[data-ctx-id="'+action+'"]').click();
      assert.equal(await page.locator('#folio '+q).first().getAttribute('aria-pressed'),'true','名册直达本人');
      await page.keyboard.press('Escape');
      await page.locator('#folio').waitFor({state:'hidden'});
    }
    console.log('实地点选第 121 户，直达第 2 人的雇契和第 5 人的学籍。');
    await read('同号新图.json',opening);
    assert.deepEqual(await page.evaluate(()=>sights.gate),gate);
    const files=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort();
    assert.equal(files.length,6);
    for(const name of files)await readFile(path.join(dir,name));
    await readFile(path.join(docs,'frontier/城防存档/一 · 内寨木栅竣工.json'));
    await readFile(path.join(docs,'simulation/城镇存档/4 · 同窗共读.json'));
    await read('重返新图.json',opening);

    // 自由营造复用一张地籍。跨布局导入后，应能撤销/重做，并从浏览器重新载入。
    const free=new URL(url);free.searchParams.delete('play');
    await page.goto(free.href);
    await page.waitForSelector('#loading',{state:'hidden'});
    const works=()=>page.evaluate(()=>localStorage.getItem('hexi.county.v1'));
    await click('#file');
    await page.selectOption('#cmBiome','foothill');
    await page.fill('#cmSeed','2468');await click('#cmGenerate');
    const empty=await works();
    assert.equal(JSON.parse(empty).map.ink,true);
    const sample=path.join(docs,'map/丝路山麓-营造图.json');
    const oldWorks=fs.readFileSync(sample,'utf8').trim();
    await page.setInputFiles('#upload',sample);
    await page.waitForFunction(text=>localStorage.getItem('hexi.county.v1')===text,oldWorks);
    await click('#undo');assert.equal(await works(),empty);
    await click('#redo');assert.equal(await works(),oldWorks);
    await page.reload();await page.waitForSelector('#loading',{state:'hidden'});await click('#file');
    assert.match(await page.locator('#folio').innerText(),/121\s*处自建/);
    assert.equal(await saved(),opening,'自由营造不能写入任职档');
    assert.deepEqual(errors,[]);
    console.log(gl?'WebGL':'平面','六份县域档、新旧跨图切换与 121 处自由营造回读通过，零页面及控制台错误。');
  }finally{if(server.listening)server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
