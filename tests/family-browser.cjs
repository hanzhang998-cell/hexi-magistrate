// 实点兄弟姊妹、雇契及跨册操作。只从浏览器自动档核验指令，不修改游戏状态。
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const gl=process.argv.includes('--webgl'),shots=process.env.FAMILY_SHOTS;
  const url=process.env.REIGN_URL||'http://127.0.0.1:8123/county/?play';
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const p=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}});
  p.setDefaultTimeout(gl?65000:20000);
  const errors=[],urls=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))});
  p.on('request',r=>{if(!r.url().startsWith('data:'))urls.push(r.url())});
  const click=sel=>p.locator(sel).filter({visible:true}).first().click();
  const cmd=(k,id)=>click('[data-'+k+'="'+id+'"]');
  const r=id=>cmd('reign',id),act=id=>cmd('d-act','town:'+id),link=id=>cmd('d-link',id);
  const pick=(k,v)=>click('[data-d-key="'+k+'"][data-d-value="'+v+'"]');
  const text=()=>p.locator('#folio').innerText();
  const slot=(group='society.')=>p.evaluate(g=>JSON.parse(localStorage.getItem('hexi.reign.v1.'+g+'auto')),group);
  const last=async(sub,id)=>assert.deepEqual((await slot()).journal.at(-1).slice(1),[sub,id]);
  const trial=async key=>{
    await p.reload();await p.waitForSelector('#loading',{state:'hidden'});await r('social');await r('social:'+key);
  };
  async function shot(name){
    console.log(name);assert.deepEqual(errors,[]);
    if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,name+'.png')})}
  }
  try{
    await p.goto(url);await p.waitForSelector('#loading',{state:'hidden'});
    await r('start');const official=await slot('');
    assert.equal(official.journal.at(-1)[2],'town:family');
    await p.keyboard.press('j');await pick('section','town');assert.match(await text(),/马清荷/);
    await trial('town2');await shot('马家分业');
    await link('worker:121.2');assert.equal(await p.inputValue('[data-job=member]'),'121.2');
    await cmd('job','find:121.2');await last('employment','find:121.2');await shot('独立雇契');
    await r('town:121');await link('worker:121.3');await cmd('job','find:121.3');
    await last('employment','find:121.3');await r('town:121');
    assert.match(await text(),/3 人签工/);
    for(const id of ['121','121.5']){
      await link('pupil:'+id);await cmd('edu','enroll:'+id+':basic');
      await last('education','enroll:'+id+':basic');
      if(id==='121.5')await shot('各自学籍');
      await r('town:121');
    }
    assert.match(await text(),/2 人在读/);await act('free:121:5');await act('aim:121:study');
    await act('hold:121');await act('release:121');await act('keep:121:5');
    assert.equal(await p.locator('[data-d-act="town:free:121:2"]').count(),1);
    await pick('mode','tree');await act('match:121');await pick('mode','ledger');
    assert.match(await text(),/成婚/);
    await trial('town3');assert.match(await text(),/同户预留/);await shot('同窗共读');
    await p.selectOption('[data-d-select=filter]','siblings');assert.equal(await p.inputValue('[data-d-select=house]'),'121');
    await p.selectOption('[data-d-select=filter]','earners');assert.equal(await p.inputValue('[data-d-select=house]'),'121');
    await act('keep:121:5');await cmd('d-step','30');
    const saved=await slot();assert(saved.ticks>30);
    await trial('resume');await p.keyboard.press('j');await pick('section','town');
    assert.deepEqual(await slot(),saved);assert.equal(await p.locator('[data-d-act="town:free:121:5"]').count(),1);
    if(!gl){
      for(const type of ['base','max']){
        await cmd('d-tab','settings');await click('[data-d-pref="type"][data-d-value="'+type+'"]');
        await cmd('d-tab','society');await pick('section','town');
        for(const [width,height] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){
          await p.setViewportSize({width,height});
          const wide=await p.evaluate(()=>[...document.querySelectorAll('#folio,.dm-page,.tw-ledger,.tw-ledger .dm-card,.tw-person,.tw-accounts')]
            .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth-e.clientWidth]));
          assert.deepEqual(wide,[],type+' '+width+' '+JSON.stringify(wide));
        }
      }
    }
    await trial('town0');await act('family');await last('society','town:family');
    assert.match(await text(),/1164 人/);assert.doesNotMatch(await text(),/马清荷/);
    assert.deepEqual(await slot(''),official);assert.deepEqual(errors,[]);
    if(url.endsWith('.html'))assert(urls.every(u=>u===urls[0]));
    console.log(gl?'WebGL':'平面','个人择工、手足共读、亲办保护、家庭议事、筛选、承继家事、恢复及旧册升级通过');
  }catch(e){
    if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,'错误.png')}).catch(()=>{})}
    console.error(errors,(await text().catch(()=>'')).slice(-280));throw e;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
