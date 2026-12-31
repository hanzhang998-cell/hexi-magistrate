'use strict';
// 仅在另行试合并 M5 地图的本地页面运行。首日签约、报名，在不推进时间时读取实际图层人数。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--disable-webgl']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});p.setDefaultTimeout(40000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))});
 const click=async q=>p.locator(q).filter({visible:true}).first().click();
 const action=(k,v)=>click('[data-'+k+'="'+v+'"]'),read=async()=>p.locator('.ml-summary').textContent();
 const open=async()=>{await p.keyboard.press('j');await click('[data-d-key=section][data-d-value=town]')};
 const focus=async name=>{
   if(!await p.locator('.ml-drawer').isVisible())await click('.ml-toggle');
   await action('layer',name);
   await p.waitForFunction(k=>document.querySelector('.ml-summary').textContent.includes(k),name==='education'?'在读':'在岗');
   return await read();
 };
 const change=async(layer,link,key,command)=>{
  const before=await focus(layer);console.log('原',before);
  await open();await action('d-link',link);await action(key,command);
  await p.keyboard.press('Escape');
  if(!await p.locator('.ml-drawer').isVisible())await click('.ml-toggle');
  await p.waitForFunction(prev=>document.querySelector('.ml-summary').textContent!==prev,before,{timeout:10000});
  const after=await read();console.log('新',after);
  assert.equal(+after.match(/在[读岗]\s*(\d+)/)[1],1 + +before.match(/在[读岗]\s*(\d+)/)[1]);
 };
 try{
  await p.goto(process.env.REIGN_URL||'http://127.0.0.1:8126/county/?play');await p.waitForSelector('#loading',{state:'hidden'});
  await action('reign','county');await p.fill('#mapSeed','2515');await action('walled','1');await click('#settle');
  await change('employment','worker:121.2','job','find:121.2');
  await change('education','pupil:121.5','edu','enroll:121.5:basic');
  await open();assert.match(await p.locator('.tw-ledger').innerText(),/1 人在读/);assert.deepEqual(errors,[]);
  console.log('M5 家族与图层同日更新通过。');
 }catch(e){console.log(errors,(await read().catch(()=>'')));throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
