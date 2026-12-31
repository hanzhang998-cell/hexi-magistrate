'use strict';
// REIGN_URL 可以指向打包后的单文件。测试只用按钮、键盘、上传和存档读取，快进不改游戏数据。
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const gl=process.argv.includes('--webgl'),dir=process.env.DOMAIN_SHOTS;
const url=process.env.REIGN_URL||'http://127.0.0.1:8090/county/?play';
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
  const errors=[],network=[];
  p.setDefaultTimeout(gl?65000:26000);
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(!r.url().startsWith('data:'))network.push(r.url())});
  const click=sel=>p.locator(sel).filter({visible:true}).first().click();
  const r=v=>click('[data-reign="'+v+'"]'),tab=k=>click('.dm-tabs [data-d-tab="'+k+'"]');
  const pick=(k,v)=>click('[data-d-key="'+k+'"][data-d-value="'+v+'"]');
  const slot=(key='')=>p.evaluate(k=>JSON.parse(localStorage.getItem('hexi.reign.v1.'+k+'auto')),key);
  const shot=async(name,still=false)=>{
    if(still){
      // 软件渲染慢时，镜头移动的前一帧可能仍在合成。等连续四次刷新后再取景。
      await p.waitForTimeout(gl?3500:880);
      await p.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
      if(['秋审旧案','岁暮长街','汛期东岸'].includes(name)){
        const ink=await p.locator('#overlay').evaluate(c=>{
          const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let n=0;
          for(let i=3;i<pixels.length;i+=4)if(pixels[i])n++;
          return n;
        });
        assert(name==='汛期东岸'?ink>10000:ink===0,name+' 图层异常 '+ink);
      }
    }
    if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,name+'.png')})}
    console.log(name);
  };
  const act=async(id,key='')=>{
    await click('[data-d-act="'+id+'"]');
    assert.equal((await slot(key)).journal.at(-1)[2],id);
  };
  const open=async()=>{await p.keyboard.press('g');await p.waitForSelector('.dm-page')};
  const step=n=>click('[data-d-step="'+n+'"]');
  const close=()=>click('#folio .cross');
  const restart=async()=>{if(await p.locator('#folio[open]').count())await close();await click('#file');await r('restart')};
  const sample=async id=>{await restart();await r('campaign');await r('campaign:'+id)};
  async function chart(){
    const el=p.locator('.dm-card svg[role=img]');
    assert(await el.evaluate(svg=>{
      const {width,height}=svg.getBoundingClientRect(),box=svg.viewBox.baseVal;
      return width>300&&Math.abs(height-width*box.height/box.width)<1&&
        getComputedStyle(svg.querySelector('text')).stroke==='none';
    }),'农时或田渠图被按钮图标样式覆盖');
  }
  async function layout(k){
    const diff=await p.evaluate(()=>['#folio','.dm-tabs','.dm-page'].map(s=>{const el=document.querySelector(s);return el.scrollWidth-el.clientWidth}));
    assert(diff.every(t=>t<=2),k+' 溢出 '+diff);
  }
  try{
    await p.goto(url);await p.waitForSelector('#loading',{state:'hidden'});
    assert.equal(await p.locator('#landscape').evaluate(c=>!!c.getContext('2d')),!gl);
    await shot('执印赴任');
    await p.selectOption('#difficulty','gentle');await r('start');
    assert.deepEqual((await slot()).journal.slice(-4),[[0,'domains','open:gentle'],[0,'society','open'],[0,'society','town:found'],[0,'society','town:family']]);
    assert.equal(await p.locator('#stores strong').first().innerText(),'1580');
    await shot('春日街巷',true);await open();await shot('六曹会办');
    await tab('villages');await act('study:1:willow');await act('hire:1');await chart();await shot('城乡家计');
    await tab('watershed');await act('crop:1:millet');await act('gate:willow:off');await act('gate:willow:on');await chart();await shot('灌区与农时');
    await p.locator('.dm-card svg[role=img]').scrollIntoViewIfNeeded();await shot('支渠勘验');
    await tab('industry');await act('order:wheat');await shot('产业工场');
    await tab('justice');await act('hire:3');await act('delegate:full');
    await pick('tab','edict');await act('draft:patrol');await act('discuss');await act('seal');await step(10);
    await pick('tab','cases');await act('inspect:2');await act('judge:2');await act('recover:2');await shot('查案追赃');
    await tab('regions');await act('report:linze');await act('aid:linze');await shot('河西州郡');
    await tab('border');await act('manual');await act('front');await shot('亲临军阵');
    assert.equal(await p.locator('[data-d-step]').count(),0);
    const locked=await slot();
    await p.reload();await p.waitForSelector('#loading',{state:'hidden'});await r('load:auto');
    assert.deepEqual(await slot(),locked);
    await act('flank');await act('hold');
    for(let i=0;i<3;i++)await step(1);
    assert.equal((await slot()).ticks,13);
    await pick('borderTab','records');await shot('战后军报');
    await tab('settings');
    for(const [k,v] of [['motion','off'],['type','large'],['sound','soft']])await click('[data-d-pref="'+k+'"][data-d-value="'+v+'"]');
    await shot('字号与静景');
    if(!gl){
      for(const [width,height] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){
        await p.setViewportSize({width,height});
        for(const k of ['overview','villages','watershed','industry','justice','regions','border','society','report','guide','settings']){
          await tab(k);await layout(k+' '+width);
        }
      }
      await p.setViewportSize({width:1440,height:900});
    }
    await click('[data-d-pref=type][data-d-value=base]');
    await click('[data-d-pref=motion][data-d-value=on]');
    const official=await slot();
    await sample(0);await open();await tab('industry');await pick('tab','trade');await shot('驼队行商');
    await sample(1);await open();await tab('border');await act('verify','domains.');await act('quick','domains.');
    await sample(2);await shot('汛期东岸',true);await open();await tab('watershed');await act('aid:bridge','domains.');
    await sample(3);await open();await tab('watershed');await act('clinic','domains.');await shot('夏日巡诊');
    const saved=await slot('domains.');
    await sample('resume');assert.deepEqual(await slot('domains.'),saved);assert.deepEqual(await slot(),official);
    await sample(4);await shot('秋审旧案',true);await open();await tab('justice');await pick('tab','cases');
    await pick('case','1');await act('witness:1','domains.');
    await sample(5);await shot('岁暮长街',true);await open();await tab('report');await shot('冬日月报');
    await step(10);assert(await p.locator('[data-reign="act:career:confirm"]').isVisible());
    await r('act:career:confirm');await r('act:career:next');await open();await tab('regions');await shot('新岁巡县');
    await pick('regionTab','fund');
    await act('reserve:600','domains.');await act('fund:both','domains.');
    await layout('余银支用');await shot('余银支用');
    await close();
    const old=path.resolve(__dirname,'../docs/civic/民生存档/一 · 西坊议地.json');
    await p.setInputFiles('#readReign',old);
    const base=JSON.parse(fs.readFileSync(old));
    await p.waitForFunction(t=>JSON.parse(localStorage.getItem('hexi.reign.v1.domains.auto')).ticks===t,base.ticks);
    await p.keyboard.press('g');await click('[data-d-enable]');
    const newer=await slot('domains.');
    assert.deepEqual(newer.journal.slice(0,-1),base.journal);
    assert.equal(newer.journal.at(-1)[1],'domains');
    assert.deepEqual(await slot(),official);
    if(url.endsWith('.html'))assert(!network.some(x=>decodeURI(x)!==decodeURI(url)));
    assert.deepEqual(errors,[]);
    console.log(gl?'立体':'平面','六曹政令、裁案、军阵续玩、六试局、旧档接续与独立保存通过');
  }catch(e){
    console.error(e,errors,await p.locator('#folio').innerText().then(t=>t.slice(-170)));
    if(dir)await shot('出错现场');
    process.exitCode=1;
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
