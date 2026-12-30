'use strict';
// PC 键鼠操作。保持标题页独立自动档，除导入旧档外全部通过界面办理。
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const url=process.env.REIGN_URL||'http://127.0.0.1:8090/county/?play';
const gl=process.argv.includes('--webgl'),shots=process.env.CIVIC_SHOTS;
const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
(async()=>{
  if(shots)fs.mkdirSync(shots,{recursive:true});
  const browser=await chromium.launch({executablePath,args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
  const errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.on('request',r=>{if(!r.url().startsWith('data:'))requests.push(r.url())});
  p.setDefaultTimeout(gl?65000:15000);
  const $=sel=>p.locator(sel).first(),click=sel=>$(sel).click(),close=()=>click('#folio .cross');
  const action=(ns,id)=>click('[data-'+ns+'="'+id+'"]');
  const r=id=>action('reign',id),c=id=>action('civic',id),ed=id=>action('edu',id);
  const open=async()=>{await p.keyboard.press('l');await p.waitForSelector('#folio[open]')};
  const read=()=>p.innerText('#folio'),fund=async()=>Number(await $('#stores strong').innerText());
  const slot=(prefix='civic.')=>p.evaluate(key=>JSON.parse(localStorage.getItem('hexi.reign.v1.'+key+'auto')),prefix);
  const last=async()=> (await slot()).journal.at(-1);
  const ready=async()=>{
    await p.waitForSelector('#loading',{state:'hidden'});
    assert.equal(await $('#landscape').evaluate(el=>!!el.getContext('2d')),!gl);
  };
  async function shot(name,settle=false){
    if(settle)await p.waitForTimeout(gl?2400:960);
    if(shots)await p.screenshot({path:path.join(shots,name+'.png')});
    console.log(name);
  }
  const restart=async()=>{await click('#file');await r('restart')};
  async function checkLayout(){
    assert(await $('#folio').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  try{
    await p.goto(url);await ready();await shot('执印赴任');
    await r('start');assert.deepEqual((await slot('')).journal.slice(0,2),[[0,'living','register'],[0,'civic','open']]);
    await r('civic');await c('tab:employment');await checkLayout();await close();
    const official=await slot('');
    await restart();await r('livelihood');await shot('民生试局');
    await r('livelihood:0');await shot('西坊议地',true);await open();
    assert.equal(await fund(),315);assert.match(await read(),/安玉义/);
    await shot('地籍图');await c('layer:price');await c('zoom:0');await shot('全县地价');
    await c('layer:title');await c('zoom:1');await c('method:talk');await c('ask');await c('back');
    assert.equal(await fund(),315);await c('method:swap');await c('ask');await shot('换地核价');
    await c('confirm');assert.equal(await fund(),314);assert.equal((await last())[2],'swap:-9:-8:1');
    await c('tab:ledger');assert.match(await read(),/田户现银/);await shot('补偿簿');
    await c('tab:land');await c('zoom:2');
    // 从当前近景中心（西 9 北 8）点到西 11 北 8，为原址旁一座 3 × 3 灰瓦民居核价。
    const rect=await $('#cv-map').boundingBox();
    await p.mouse.click(rect.x+rect.width*(.5-60/1140),rect.y+rect.height*.5);
    assert.match(await read(),/西11 · 北8/);
    await c('build:house');await r('assess:talk');assert.match(await read(),/63 两/);
    await shot('连同工料核价');await r('approve');assert.equal(await fund(),251);
    assert.equal((await last())[2][0].method,'talk');
    await open();await c('tab:employment');await shot('雇契与工钱');
    await click('button[data-job^="find:"]');assert.match((await last())[2],/^find:/);
    await click('[data-job="education"]');
    await p.fill('[data-edu="search"]','121');
    await ed('pick:121');await ed('policy:free');await ed('enroll:121:basic');await ed('delegate:basic');
    assert.match(await read(),/暂停委招/);await shot('免学费与委招');
    await ed('person:121');assert.match(await read(),/第 121 户/);await action('bh','education:121');
    await c('wait');assert.equal((await slot()).ticks,150);
    if(await $('#folio').isVisible())await close();
    await open();await c('tab:education');await shot('月末学籍');
    assert.match(await read(),/2\/12 课/);assert.match(await read(),/在籍 3 人/);
    if(!gl)for(const [width,height] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){
      await p.setViewportSize({width,height});
      for(const tab of ['ledger','land','employment','education']){await c('tab:'+tab);await checkLayout()}
    }
    await p.setViewportSize({width:1440,height:900});await close();
    const saved=await slot();
    await p.reload();await ready();await r('livelihood');await r('livelihood:resume');
    assert.deepEqual(await slot(),saved);assert.deepEqual(await slot(''),official);
    await open();await c('tab:ledger');assert.match(await read(),/协商/);await close();
    await restart();await r('livelihood');await r('livelihood:1');await shot('西坊学堂',true);
    await open();await c('tab:education');await ed('view:done');await shot('学徒出师');
    assert.match(await read(),/工匠/);await close();
    await restart();await r('livelihood');await r('livelihood:2');await shot('河湾州学',true);
    await open();await c('tab:education');await ed('view:done');await p.fill('[data-edu="search"]','121');
    await shot('州学选才');assert.match(await read(),/入仕/);assert.match(await read(),/州学/);await close();
    const file=path.resolve(__dirname,'../docs/households/街坊存档/二 · 街坊渐盛.json');
    await p.setInputFiles('#readReign',file);
    const legacy=JSON.parse(fs.readFileSync(file,'utf8'));
    await p.waitForFunction(t=>JSON.parse(localStorage.getItem('hexi.reign.v1.civic.auto')).ticks===t,legacy.ticks);
    await open();await c('close');assert.deepEqual(await slot(),legacy);
    await open();await c('enable');assert.equal((await last())[1],'civic');assert.equal(await fund(),315);
    assert.deepEqual((await slot()).journal.slice(0,-1),legacy.journal);await close();
    assert.deepEqual(await slot(''),official);
    if(url.endsWith('.html'))assert(!requests.some(x=>decodeURI(x)!==decodeURI(url)));
    assert.deepEqual(errors,[]);
    console.log((gl?'WebGL':'平面')+'通过 · 立契、换地、连同工料核价、签雇、报名、委招、跨月读档、三份试局和旧档无损启用');
  }catch(e){
    console.error(e.message.slice(0,420),e.stack?.split('\n').slice(-4),errors.slice(0,4));
    if(shots)await p.screenshot({path:path.join(shots,'问题现场.png')}).catch(()=>{});
    process.exitCode=1;
  }finally{await browser.close()}
})();
