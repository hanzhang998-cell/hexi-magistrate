'use strict';
// 可用 REIGN_URL / COUNTY_URL 覆盖地址，附加 --pc 只测桌面任职，--webgl 测立体渲染，CITY_SHOTS 保存实机截屏。
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const gl=process.argv.includes('--webgl'),shots=process.env.CITY_SHOTS;
const trialURL=process.env.REIGN_URL||'http://127.0.0.1:8090/county/?play';
const freeURL=process.env.COUNTY_URL||'http://127.0.0.1:8090/county/';
const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
const errors=[];
async function open(browser,mobile){
  const viewport=mobile?{width:390,height:844}:{width:1320,height:780};
  const p=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,locale:'zh-CN'});
  p.setDefaultTimeout(gl?90000:18000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  await p.goto(mobile?freeURL:trialURL);
  await p.waitForSelector('#loading',{state:'hidden'});
  assert.equal(await p.locator('#landscape').evaluate(c=>!!c.getContext('2d')),!gl);
  return p;
}
async function shot(page,name){
  if(!shots)return;
  await page.waitForTimeout(gl?1400:250);
  await page.screenshot({path:path.join(shots,name+'.png')});
}
const key='hexi.reign.v1.';
const read=(p,slot)=>p.evaluate(k=>localStorage.getItem(k),slot);
async function reign(b){
  const p=await open(b,false);
  const click=q=>p.locator(q).first().click();
  const doAct=id=>click('[data-reign="'+id+'"]');
  const saved=()=>read(p,key+'auto'),trial=()=>read(p,key+'city.auto');
  const close=()=>click('#folio .cross');
  const reload=async()=>{await p.reload();await p.waitForSelector('#loading',{state:'hidden'})};
  const demo=async id=>{await doAct('trials');await doAct('trial:'+id);await p.waitForSelector('#browse')};
  const silver=()=>p.locator('#stores strong').first().innerText();
  await shot(p,'赴任');
  await doAct('start');await click('#desks [data-reign=build]');
  await click('#browse');await shot(p,'营造总册');
  for(const group of ['民生','工商','军政','城建']){
    await click('[data-group="'+group+'"]');
    assert.equal(await p.locator('[data-design]').count(),6);
    assert(await p.locator('.cb-card canvas').evaluateAll(els=>els.every(el=>el.width>0&&el.toDataURL().length>1100)));
  }
  await click('[data-group=职权]');await shot(p,'县令职权');
  assert.equal(await p.locator('[data-permit].open').count(),6);
  await click('[data-permit=fort]');await shot(p,'军堡条件');
  assert.match(await p.innerText('.cb-halt'),/经略使.*都会/);
  assert.equal(await p.locator('#cbAuto').count(),0);
  await click('[data-group=民生]');await click('[data-design=clinic]');await click('#cbAuto');
  await p.waitForSelector('#takePlot');await shot(p,'寻址');
  await click('#takePlot');await doAct('close');
  assert.equal(await silver(),'1280');
  await click('#takePlot');await doAct('approve');
  assert.equal(await silver(),'1216');
  const normal=await saved();
  const clinic=JSON.parse(normal).journal.at(-1)[2][0];
  assert.deepEqual([clinic.tool,clinic.x,clinic.z],['clinic',16,11]);
  await reload();await doAct('trials');await shot(p,'城建试局');await doAct('trial:0');
  await click('#bounds');await shot(p,'县令扩城');
  assert.equal(await silver(),'821');
  const original=await trial();
  await click('#cbExtend');await click('#cbBack');
  assert.equal(await trial(),original);
  await click('#cbExtend');await click('#cbSeal');
  assert.equal(await silver(),'636');
  assert.match(await p.innerText('.cb-goals'),/繁城.*83 × 67/);
  assert.match(await p.innerText('.cb-goals'),/496 户/);
  await shot(p,'繁城');await close();
  const enlarged=await trial();
  assert.equal(JSON.parse(enlarged).journal.at(-1)[2],'extend2');
  assert.equal(await saved(),normal);
  await reload();await demo('resume');
  assert.equal(await trial(),enlarged);
  assert.match(await p.innerText('#bounds'),/繁城/);
  console.log('县令权限、二十四式、医馆核价、扩城暂缓与盖印、独立存档续玩通过');
  await reload();await demo(1);await click('#browse');await click('[data-group=职权]');
  assert.equal(await p.locator('[data-permit].open').count(),9);
  await click('[data-permit=academy]');await shot(p,'知州建学');
  await click('#cbAuto');await p.waitForSelector('#takePlot');await click('#turn');await click('#plot');
  await p.waitForTimeout(750);await click('#takePlot');await doAct('approve');
  const academy=JSON.parse(await trial()).journal.at(-1)[2][0];
  assert.deepEqual([academy.tool,academy.rotation],['academy',1]);
  assert.equal(await silver(),'1001');
  await reload();await demo(2);
  await p.waitForTimeout(2400);await shot(p,'经略使都会');
  await click('#bounds');
  assert.match(await p.innerText('.cb-goals'),/都会已成/);
  assert.match(await p.innerText('.cb-goals'),/15\/15 座，月需 55 两/);
  await click('[data-group=职权]');assert.equal(await p.locator('[data-permit].open').count(),15);
  await click('[data-permit=fort]');await shot(p,'军政');
  assert.match(await p.innerText('.cb-halt'),/定额/);
  await click('#cbFind');await p.waitForTimeout(1200);await shot(p,'都护军堡');
  await p.mouse.click(660,390);
  assert.equal(await p.innerText('#info h2'),'都护军堡');
  assert.match(await p.innerText('#info p'),/同类运转 1\/1/);
  assert.equal(await saved(),normal);
  await p.close();
  console.log('知州权限、旋转另寻、州学缴银、经略使十五设施与军堡定额定位通过');
}
async function county(b){
  const p=await open(b,true),tap=q=>p.locator(q).tap();
  const stored=async()=>JSON.parse(await read(p,'hexi.county.v1'))?.buildings||[];
  await tap('#browse');assert.equal(await p.locator('[data-group]').count(),4);
  await tap('[data-group=军政]');await tap('[data-design=fort]');await shot(p,'触屏总册');
  await tap('#cbAuto');await tap('#takePlot');
  const [fort]=await stored();
  assert.deepEqual([fort.tool,fort.x,fort.z,fort.w,fort.d],['fort',16,11,9,7]);
  await tap('#undo');assert.equal((await stored()).length,0);
  await tap('#redo');assert.deepEqual((await stored())[0],fort);
  await p.reload();await p.waitForSelector('#loading',{state:'hidden'});
  assert.deepEqual((await stored())[0],fort);
  await tap('#file');
  await p.setInputFiles('#upload',path.resolve(__dirname,'../docs/city/西郊新城-营造图.json'));
  await p.waitForSelector('#folio',{state:'hidden'});
  assert((await stored()).length>100);
  await tap('#undo');assert.deepEqual(await stored(),[fort]);
  await p.close();console.log('触屏自由营造、文字落点、军堡撤销重做及刷新恢复通过');
}
(async()=>{
  const b=await chromium.launch({executablePath,args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  try{
    await reign(b);
    if(!process.argv.includes('--pc'))await county(b);
    assert.deepEqual(errors,[]);
    console.log((gl?'WebGL':'平面')+'城建端到端通过，无页面与控制台错误');
  }
  finally{await b.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1});
