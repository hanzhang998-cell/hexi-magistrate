'use strict';
// 真正点击界面，自动档只读核对。测试页可指向源码或离线包解压后的单文件。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const gl=process.argv.includes('--webgl'),dir=process.env.TOWN_SHOTS;
const url=process.env.REIGN_URL||'http://127.0.0.1:8123/county/?play';
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
  p.setDefaultTimeout(gl?65000:25000);
  const errors=[],req=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))});
  p.on('request',r=>{if(!r.url().startsWith('data:'))req.push(r.url())});
  const click=q=>p.locator(q).filter({visible:true}).first().click();
  const r=id=>click('[data-reign="'+id+'"]'),link=id=>click('[data-d-link="'+id+'"]');
  const pick=(k,v)=>click('[data-d-key="'+k+'"][data-d-value="'+v+'"]'),town=()=>pick('section','town');
  const slot=(k='')=>p.evaluate(key=>JSON.parse(localStorage.getItem('hexi.reign.v1.'+key+'auto')),k);
  const close=async()=>{if(await p.locator('#folio').isVisible())await click('#folio .cross')};
  const start=async()=>{await p.goto(url);await p.waitForSelector('#loading',{state:'hidden'})};
  const trial=async id=>{await close();await click('#file');await r('restart');await r('social');await r('social:'+id)};
  const read=()=>p.locator('#folio').innerText();
  const select=v=>p.selectOption('[data-d-select=filter]',v);
  const house=()=>p.inputValue('[data-d-select=house]');
  const act=async (id,group='society.')=>{
    await click('[data-d-act="town:'+id+'"]');
    assert.deepEqual((await slot(group)).journal.at(-1).slice(1),['society','town:'+id]);
  };
  const shot=async name=>{
    if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,name+'.png')})}
    assert.deepEqual(errors,[]);console.log(name);
  };
  async function layout(name){
    const out=await p.evaluate(()=>[...document.querySelectorAll('#folio,.dm-page,.tw-tree,.tw-grid,.tw-grid .dm-card,.tw-pulse,.sc-nav')]
      .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth-e.clientWidth]));
    assert.deepEqual(out,[],name+' '+JSON.stringify(out));
  }
  try{
    await start();await r('start');
    const official=await slot();assert.deepEqual(official.journal.at(-1),[0,'society','town:family']);
    await p.keyboard.press('j');await town();assert.equal(await house(),'121');
    await trial('town0');assert.equal(await house(),'121');
    assert.match(await read(),/马怀秋/);await shot('老坊迎亲');
    await act('match:121');assert.match(await read(),/成婚/);
    await act('policy:study');await act('hold:121');await act('release:121');
    await link('pupil:121');await click('[data-edu="enroll:121:basic"]');
    await r('town:121');assert.match(await read(),/手办 · 报名/);
    await link('worker:121');await r('town:121');await link('household:121');await r('town:121');
    assert.equal(await house(),'121');
    await select('hold');assert.equal(await house(),'121');await select('all');
    await shot('手办课业');await act('release:121');
    await click('[data-d-step="30"]');
    assert((await slot('society.')).ticks>0);
    const save=await slot('society.');await trial('resume');
    assert.deepEqual(await slot('society.'),save);
    await trial('town1');assert.equal(await house(),'122');
    assert.match(await read(),/曹瑞泉.*曹清川/);await shot('曹家接业');
    await select('recent');assert(await house());await shot('自主谋生');
    await select('study');assert(await house());await shot('街坊工学');
    await select('heir');assert.match(await read(),/承银/);
    await select('all');await pick('section','history');await pick('kind','town');assert.match(await read(),/坊里月录/);
    await pick('section','pulse');assert.match(await read(),/全县在籍/);
    if(!gl){
      const tab=k=>click('.dm-tabs [data-d-tab="'+k+'"]');
      for(const size of ['base','max']){
        await tab('settings');await click('[data-d-pref="type"][data-d-value="'+size+'"]');
        await tab('society');await town();
        for(const [width,height] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){
          await p.setViewportSize({width,height});await layout(size+' '+width);
        }
      }
    }
    await trial(2);await town();await act('open');assert.match(await read(),/城镇在籍/);
    assert.deepEqual(await slot(),official);
    assert.deepEqual(errors,[]);
    if(url.endsWith('.html'))assert(req.every(u=>u===req[0]),JSON.stringify(req));
    console.log(gl?'WebGL':'平面','婚书、手办保护、三册互查、承业、筛选与旧任补谱通过');
  }catch(e){
    console.error(errors,await p.locator('#folio').textContent({timeout:1200}).then(t=>t.slice(0,440)).catch(()=>'无页面'));
    if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,'错误.png')}).catch(()=>{})}
    throw e;
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
