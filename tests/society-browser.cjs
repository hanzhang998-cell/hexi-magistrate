'use strict';
// PC 真按键与按钮。只读自动档核对政令，不修改时钟、家计、案卷和库银。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const gl=process.argv.includes('--webgl'),dir=process.env.SOCIAL_SHOTS;
const url=process.env.REIGN_URL||'http://127.0.0.1:8090/county/?play';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
   args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 p.setDefaultTimeout(gl?60000:14000);
 const errors=[],req=[];
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('data:'))req.push(r.url())});
 const click=sel=>p.locator(sel).filter({visible:true}).first().click();
 const r=k=>click('[data-reign="'+k+'"]'),pick=(k,v)=>click('[data-d-key="'+k+'"][data-d-value="'+v+'"]');
 const section=v=>pick('section',v),tab=v=>click('.dm-tabs [data-d-tab="'+v+'"]');
 const slot=(group='')=>p.evaluate(k=>JSON.parse(localStorage.getItem('hexi.reign.v1.'+k+'auto')),group);
 const close=async()=>{if(await p.locator('#folio').isVisible())await click('#folio .cross')};
 const open=async()=>{await p.keyboard.press('j');await p.waitForSelector('.sc-book')};
 const shot=async name=>{
   assert.deepEqual(errors,[]);
   if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,name+'.png')})}
   console.log(name);
 };
 const text=()=>p.locator('.dm-page').innerText();
 const act=async(id,group='',type='society')=>{
   await click('[data-d-act="'+id+'"]');
   assert.deepEqual((await slot(group)).journal.at(-1).slice(1),[type,id]);
 };
 const restart=async()=>{await close();await click('#file');await r('restart')};
 const trial=async id=>{await restart();await r('social');await r('social:'+id)};
 const layout=async k=>{
   const widths=await p.evaluate(()=>['#folio','.dm-tabs','.dm-page','.sc-book'].map(sel=>{
     const node=document.querySelector(sel);return node.scrollWidth-node.clientWidth;
   }));
   assert(widths.every(x=>x<=2),k+' 横向溢出 '+widths);
 };
 try{
   await p.goto(url);await p.waitForSelector('#loading',{state:'hidden'});
   assert.equal(await p.locator('#landscape').evaluate(c=>!!c.getContext('2d')),!gl);
   await shot('世情试局入口');await r('start');await open();
   assert.match(await text(),/田籍人口/);
   await section('kin');await act('kin:match:1');await act('kin:policy:study');await shot('媒合与课业');
   await section('trade');await act('trade:talk:farm');await act('trade:lease');await act('trade:rent:light');
   await pick('tradeTab','market');await act('trade:release');await shot('市粮调度');
   await pick('tradeTab','people');await p.selectOption('[data-d-select=tradeHouse]','12');
   await pick('tradeTab','book');await section('court');await pick('courtPerson','j6');
   await act('court:probe:j6');await act('court:nominate:j6');await shot('察吏荐举');
   await pick('courtTab','politics');await pick('courtTab','history');
   await section('history');await pick('kind','kin');assert.match(await text(),/成婚/);
   const official=await slot();
   await p.reload();await p.waitForSelector('#loading',{state:'hidden'});await r('load:auto');
   assert.deepEqual(await slot(),official);await open();
   await trial(0);await shot('柳湾失银');
   assert.match(await text(),/联名呈诉/);
   const id=await p.locator('[data-kin-id]').first().getAttribute('data-kin-id');
   await click('[data-kin-id]');assert.equal(await p.inputValue('[data-d-select=house]'),id);
   await click('.sc-book [data-d-tab=villages]');assert.equal(await p.inputValue('[data-d-select=house]'),id);
   await tab('society');await click('[data-case-id="2"]');
   for(const cmd of ['witness','inspect','judge','recover'])await act(cmd+':2','society.','justice');
   assert(await p.locator('[data-d-act="recover:2"]').isDisabled());
   await tab('society');assert.match(await text(),/此笔已回库/);
   await act('resolve:1:1:grain','society.');assert.equal(await p.locator('.sc-petition').count(),0);
   const played=await slot('society.');await trial('resume');assert.deepEqual(await slot('society.'),played);
   await trial(1);await section('court');await click('[data-d-step="10"]');
   if(!await p.locator('.sc-book').isVisible()){await close();await open();await section('court')}
   await pick('courtTab','history');assert.match(await text(),/公荐罗春.*荐录/);
   await trial(2);await shot('世情总览');assert.equal(await p.locator('.sc-curve circle').count(),16);
   await section('kin');await p.getByRole('button',{name:'最近承业'}).click();
   await shot('家主承业');await section('trade');await shot('乡里市情');
   if(!gl){
     for(const type of ['base','max']){
       await tab('settings');await click('[data-d-pref=type][data-d-value='+type+']');await tab('society');
       for(const [width,height] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){
         await p.setViewportSize({width,height});
         for(const name of ['pulse','kin','trade','court','history']){
           await section(name);await layout(name+' '+width+' '+type);
         }
       }
     }
     await p.setViewportSize({width:1440,height:900});await tab('settings');
     await click('[data-d-pref=type][data-d-value=base]');
   }
   await trial(3);await shot('罢市将变');await section('court');await close();await open();
   await act('resolve:1:2:hear','society.');
   const final=await slot('society.');
   await restart();await r('campaign');await r('campaign:0');await p.keyboard.press('j');
   await act('open','domains.');await shot('旧任续册');
   assert.deepEqual(await slot('society.'),final);assert.deepEqual(await slot(),official);
   if(/\.html(?:$|\?)/.test(url))assert(req.every(u=>u===req[0]),'离线包外部请求 '+req.join(','));
   assert.deepEqual(errors,[]);
   console.log(gl?'WebGL':'平面','世情试局、跨册追缴、荐举复核、分户核对、旧档续册与独立保存通过');
 }catch(e){
   console.error(errors,await p.locator('#folio').innerText().then(t=>t.slice(0,380)));
   if(dir)await p.screenshot({path:path.join(dir,'出错.png')});
   throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
