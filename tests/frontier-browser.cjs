// 可选 PC 回归。REIGN_URL 指向任职源码或打包文件，FRONTIER_SHOTS 可选。
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const gl=process.argv.includes('--webgl');
const shots=process.env.FRONTIER_SHOTS;
const url=process.env.REIGN_URL||'http://127.0.0.1:8090/county/?play';
const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
(async()=>{
  const b=await chromium.launch({executablePath,args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
  p.setDefaultTimeout(gl?85000:14000);
  const errors=[];
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.on('pageerror',e=>errors.push(e.message));
  const click=q=>p.locator(q).first().click();
  const action=id=>click('[data-reign="'+id+'"]');
  const close=()=>click('#folio .cross');
  const file=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hexi.reign.v1.auto')));
  const silver=()=>p.locator('#stores strong').first().innerText();
  const move=async k=>{await click('#location');await click('[data-go='+k+']');await p.waitForTimeout(800)};
  const ready=async()=>{
    await p.waitForSelector('#loading',{state:'hidden'});
    assert.equal(await p.locator('#landscape').evaluate(c=>!!c.getContext('2d')),!gl);
  };
  async function shot(name,settle=false){
    if(settle&&(shots||gl&&name==='无墙开局')){
      await p.waitForTimeout(2200);
      await p.waitForFunction(()=>document.querySelector('#landscape').width>1000);
    }
    if(!shots)return;
    await p.screenshot({path:path.join(shots,name+'.png')});
    console.log(name);
  }
  async function order(){
    await click('#wallOrder');await click('#sealWall');
    await p.waitForSelector('#folio',{state:'hidden'});
  }
  async function nextUntil(stage){
    for(let i=0;i<6;i++){
      if((await p.innerText('#fortify strong'))===stage)return;
      if(await p.locator('#folio').isVisible())await close();
      await action('next');
    }
    assert.fail('未按预期竣工 '+stage);
  }
  const mode=async()=>p.keyboard.press('f');
  const onChart=async(x,z,shift=false)=>{
    const bounds=await p.locator('#surveyMap').boundingBox();
    if(shift)await p.keyboard.down('Shift');
    await p.mouse.click(bounds.x+bounds.width*(.5+x/55),bounds.y+bounds.height*(.5+z/44));
    if(shift)await p.keyboard.up('Shift');
  };
  try{
    await p.goto(url);await ready();await shot('赴任');
    await action('pioneer');await shot('勘图');
    // 跨 GPU 与软件栅格化时，抗锯齿和 PNG 编码可不同。仅对画面容许少量色差，
    // 地籍坐标、开局参数、存档的复现仍须完全相等。
    const chart=()=>p.locator('#surveyMap').evaluate(c=>{
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      window.firstChart??=pixels;
      let diff=0;
      for(let i=0;i<pixels.length;i++)diff+=Math.abs(pixels[i]-window.firstChart[i]);
      return diff/pixels.length;
    });
    await chart();
    for(const i of [1,2,0]){
      await click('[data-site="'+i+'"]');
      assert.equal(await p.getAttribute('[data-site][aria-pressed="true"]','data-site'),String(i));
      const delta=await chart();
      assert(i===0?delta<0.5:delta>2,'地势 '+i+' 与首图平均色差 '+delta);
    }
    await click('#reroll');assert.notEqual(await p.inputValue('#mapSeed'),'1731');
    assert((await chart())>1);
    await p.fill('#mapSeed','10000');await click('#settle');
    assert(await p.locator('#mapSeed:invalid').isVisible());assert.equal(await file(),null);
    await p.fill('#mapSeed','1731');await p.keyboard.press('Enter');
    assert((await chart())<0.5);
    await click('#settle');assert.equal((await file()).version,'hexi-reign-2');
    const initial=await file();
    assert.equal(initial.site,0);assert.equal(initial.seed,1731);
    await shot('无墙开局',true);
    assert.match(await p.innerText('#fortify'),/无城垣/);
    if(gl){
      await p.mouse.click(1097,280);
      assert.match(await p.innerText('#folio'),/东10\s+北8/);
      await click('#skipClear');
    }else{
      await click('#file');await action('save:1');
      assert.match(await p.innerText('#folio'),/河湾 1731/);await close();
      await mode();await click('[data-ring=outer]');await close();
      await click('#file');await action('load:1');
      await mode();assert.equal(await p.getAttribute('[data-ring=inner]','aria-pressed'),'true');await close();
    }
    await click('#desks [data-reign=water]');await action('act:water:edit');await action('act:water:bypass');await close();
    await mode();await shot('城防勘界');
    await click('[data-ring=outer]');assert.match(await p.innerText('.survey-notes'),/102 两/);
    await click('[data-ring=inner]');await onChart(8,7,true);
    const second=await p.evaluate(()=>FrontierMap.marks({site:0,seed:1731,stage:0,ring:null,cleared:[]}).filter(m=>m.kind==='ruin')[1]);
    await onChart(second.x,second.z,true);await shot('选取残垣');
    await click('#collectLots');await click('#skipClear');assert.equal(await silver(),'580');
    await onChart(8,7,true);await onChart(second.x,second.z,true);
    await click('#collectLots');await click('#approveClear');
    assert.equal(await silver(),'570');assert.match(await p.innerText('.survey-notes'),/42 两/);
    await click('#wallOrder');await click('#reconsider');assert.equal(await silver(),'570');
    await order();assert.equal(await silver(),'528');await shot('施工线',true);
    const pending=await file();await p.reload();await ready();await action('load:auto');
    assert.deepEqual(await file(),pending);await mode();await click('#workUntil');
    assert.match(await p.innerText('#fortify'),/木栅寨/);assert.equal((await file()).ticks,5);
    await move('gate');await shot('木栅寨门',true);
    await mode();assert.match(await p.innerText('.survey-missing'),/石路/);await close();
    console.log('勘图、选区收料、暂缓、锁价开工、刷新、木栅竣工通过');
    await click('#desks [data-reign=build]');await move('city');await click('[data-tool=road]');
    const [a,b]=await p.evaluate(()=>{
      const v=countyView(),[,x,z,size,a,p]=sights.city;
      Object.assign(v.view,{x,z,size,a,p});
      return [v.screen(-9,-9),v.screen(-7,-9)];
    });
    await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...b);await p.mouse.up();
    // 河湾 1731 号的三格路均在安玉义名下。工料 12 两，另付田户每格 4 两。
    assert.match(await p.innerText('.cv-assess'),/12 \/ 12 两/);
    assert.match(await p.innerText('.cv-assess'),/安玉义.*民田 3 格/);
    assert.equal(await silver(),'528');
    await action('approve');
    assert.equal(await silver(),'504');
    await click('#browse');await click('[data-group=民生]');await click('[data-design=well]');await click('#cbAuto');
    await click('#takePlot');await action('approve');assert.equal(await silver(),'480');
    await click('#bounds');await click('#cbExtend');await click('#cbSeal');await close();assert.equal(await silver(),'370');
    await mode();await order();await nextUntil('夯土城');
    await move('gate');await shot('夯土城门',true);
    await mode();await order();await nextUntil('包砖城');
    assert.equal((await file()).ticks,31);
    await move('gate');await shot('包砖城门',true);
    await mode();assert.match(await p.innerText('.survey-notes'),/四门已固/);await close();
    console.log('手铺三路、选井、扩城、夯土和包砖竣工通过');
    const saves=path.resolve(__dirname,'../docs/frontier/城防存档');
    for(const [i,name] of ['一 · 内寨木栅竣工','二 · 外郭夯土竣工','三 · 外郭包砖竣工','四 · 河湾新城'].entries()){
      const save=path.join(saves,name+'.json');
      const source=JSON.parse(fs.readFileSync(save));
      await p.setInputFiles('#readReign',save);
      await p.waitForFunction(ticks=>JSON.parse(localStorage.getItem('hexi.reign.v1.auto')).ticks===ticks,source.ticks);
      assert.equal(await p.innerText('#fortify strong'),['木栅寨','夯土城','包砖城','包砖城'][i]);
      assert.deepEqual(await file(),source);
      if(i===2)await shot('外郭全景',true);
      if(i===3)await shot('河湾新城',true);
    }
    await p.setInputFiles('#readReign',path.resolve(__dirname,'../docs/reign/示例存档/一 · 分水前夕.json'));
    await p.waitForSelector('#fortify',{state:'hidden'});assert.equal((await file()).version,'hexi-reign-1');
    await move('gate');assert.equal(await p.innerText('#district'),'南门长街');
    assert.deepEqual(errors,[]);
    console.log('四份新档与旧城互换通过，'+(gl?'WebGL':'平面')+' PC 城防验收无页面错误');
  }catch(e){
    console.error(e,errors);await shot('问题现场').catch(()=>{});process.exitCode=1;
  }finally{await b.close()}
})()
