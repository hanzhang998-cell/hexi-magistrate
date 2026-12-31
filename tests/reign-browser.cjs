'use strict';
// 可选端到端验收，启动 npm start 后配置 REIGN_URL。导航、建造、年度与结局均点击实际按钮。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.REIGN_URL||'http://127.0.0.1:8090/county/?play';
const shotDir=process.env.REIGN_SHOTS;
const gl=process.argv.includes('--webgl');
const executablePath=process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
const errors=[];
const sel=id=>'[data-reign="'+id+'"]';

async function run(browser){
  const p=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true,locale:'zh-CN'});
  p.setDefaultTimeout(gl?60000:12000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const click=(id,parent='')=>p.locator(parent+' '+sel(id)).filter({visible:true}).first().click();
  const close=()=>p.click('#folio .cross');
  const shot=async name=>{
    if(!shotDir)return;
    await p.waitForTimeout(gl?2100:250);
    await p.screenshot({path:shotDir+'/'+name+'.png'});
  };
  const open=async()=>{
    await p.waitForSelector('#loading',{state:'hidden'});
    await p.waitForSelector('#arrival',{state:'visible'});
    assert.equal(await p.locator('#landscape').evaluate(c=>!!c.getContext('2d')),!gl);
  };
  const stats=()=>p.locator('#stores strong').allTextContents();
  await p.goto(url);await open();await shot('赴任');
  await click('start');await p.waitForTimeout(900);await shot('南门县务');
  assert.deepEqual((await stats()).slice(0,4),['1280','860','74','436']);
  await click('desk','#desks');await shot('东渠呈案');
  await click('act:water:seal');assert.equal((await stats())[0],'1124');
  await click('next');await click('act:water:fair');
  await click('fields','#desks');await click('field:5');await click('visit:5');
  await p.waitForTimeout(1050);await shot('桥头巡田');
  await p.mouse.click(683,384);assert.match(await p.innerText('#folio h2'),/桥头村第1田/);
  await close();await click('next');await click('next');
  await shot('公堂审契');await click('act:case:probe');await click('act:case:judge');
  await click('office','#desks');await click('act:office:civil');
  await click('build','#desks');await p.click('#location');await p.click('[data-go=plain]');
  await p.waitForTimeout(1350);
  await click('done');
  await p.mouse.click(683,384);await p.click('#inspectAction');
  assert(await p.locator('#palette').isVisible());
  assert.equal(await p.getAttribute('[data-tool="house"]','aria-pressed'),'true');
  async function place(tool,x,z,n=1,refusal=''){
    await p.click('[data-tool="'+tool+'"]');
    const [a,b]=await p.evaluate(([x,z,n])=>{
      const view=countyView(),[,cx,cz,size,angle,pitch]=sights.plain;
      Object.assign(view.view,{x:cx,z:cz,size,a:angle,p:pitch});
      return [view.screen(x,z),view.screen(x+n-1,z)];
    },[x,z,n]);
    await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...b);await p.mouse.up();
    if(refusal){
      assert((await p.innerText('#folio')).includes(refusal));
      assert.equal(await p.locator('#folio [data-reign=approve]').count(),0);
      await click('close','#folio');
      return;
    }
    await click('approve');
  }
  await place('house',-40,10);await place('house',-36,10);
  await place('farm',-46,16);await place('farm',-40,16);
  // 旧路线的第三块田跨入军田。县令通过改线保留原有三田、两宅和十二段路墙。
  const treasury=await stats();
  await place('farm',-34,16,1,'征用军田须知州职权');
  assert.deepEqual(await stats(),treasury);
  await place('farm',-46,10);
  await place('wall',-41,14,6);await place('road',-41,12,6);
  await click('done');await shot('西郊新坊');
  const before=await stats();
  await p.click('#file');await click('save:1');
  const download=p.waitForEvent('download');await click('export');
  const file=await (await download).path();
  await close();
  const stamp=await p.innerText('#timebar strong');
  await click('next');
  // 新的节候预警可能早于下一份需要开卷的公文。
  assert.notEqual(await p.innerText('#timebar strong'),stamp);
  if(await p.locator('#folio[open]').count())await close();
  await p.click('#file');await click('load:1');
  assert.deepEqual(await stats(),before);
  await p.reload();await open();await click('load:auto');
  assert.deepEqual(await stats(),before);
  await p.click('#file');await p.setInputFiles('#readReign',file);
  await p.waitForSelector('#folio',{state:'hidden'});assert.deepEqual(await stats(),before);
  assert.equal(await p.evaluate(()=>localStorage.getItem('hexi.county.v1')),null);
  console.log('通过东渠轮灌、点田、公堂取证、委任、实际落笔、存取及导入，未写自由营造图册。');
  if(!gl){
    async function annual(year,poor=false){
      // 六曹运行后节候预警、灾情与军报会独立暂停。
      for(let i=0;i<58;i++){
        if(await p.locator('dialog[open]').count()){
          const actions=await p.locator('#folio button[data-reign]:enabled').evaluateAll(els=>els.map(el=>el.dataset.reign));
          if(actions.includes('act:career:confirm')){
            if(year===1)await shot('岁末年考');
            await click('act:career:confirm');
            console.log(year+'年',await p.locator('#folio h2').innerText(),(await p.locator('#folio p').first().innerText()).slice(0,66));
            return;
          }
          const pick=['act:water:fair','act:case:report','act:case:divide'].find(x=>actions.includes(x));
          if(!poor&&pick)await click(pick);else await close();
        }
        await click('next','#timebar');
      }
      throw Error('未能推进至岁末');
    }
    for(let year=1;year<=4;year++){
      if(year>1){
        await click('act:career:next');
        if(year===2){await click('water','#desks');await click('act:water:seal')}
      }
      // 入夏先加堤，河谷有警时补给出战。忽视汛灾和兵饷会逐年损失民心与守备。
      await p.keyboard.press('g');
      if(year!==2){
        await p.click('.dm-tabs [data-d-tab=watershed]');
        await p.click('[data-d-act=bank]');
      }
      await p.click('.dm-tabs [data-d-tab=border]');
      if(await p.locator('[data-d-act=quick]:enabled').count()){
        await p.click('[data-d-act=supply]');
        await p.click('[data-d-act=quick]');
      }
      await close();
      await annual(year);
    }
    await shot('入京诏书');
    await click('act:career:capital');
    assert.match(await p.innerText('#folio h2'),/奉诏入京/);
    await shot('任职实录');
    const old=await p.evaluate(()=>localStorage.getItem('hexi.reign.v1.auto'));
    await click('recall','#folio');
    assert.match(await p.innerText('#rewind'),/第 4 年末/);
    for(let i=0;i<4;i++)await click('past');
    assert.match(await p.innerText('#rewind'),/自建 0 处/);
    await click('later');assert.match(await p.innerText('#rewind'),/自建 17 处/);
    await click('present');assert.equal(await p.evaluate(()=>localStorage.getItem('hexi.reign.v1.auto')),old);
    await p.click('#file');await p.click('#folio summary');
    for(const slot of ['month0','month1','year','invite'])assert(await p.locator(sel('load:'+slot)).isVisible());
    await click('load:invite');assert.match(await p.innerText('#folio h2'),/入京诏书/);
    await click('act:career:stay');await click('act:career:next');
    assert.match(await p.innerText('#timebar'),/5年1月1日/);
    await p.click('#file');await click('restart');
    await p.selectOption('#story','drought');
    await click('start');await annual(2,true);await click('act:career:next');
    await annual(3,true);await click('act:career:leave');
    assert.match(await p.innerText('#folio h2'),/撤职离任/);
    console.log('通过逐年升迁、接诏、另赴新任与三次失考撤职。');
  }
  assert.deepEqual(errors,[]);
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath,args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1});
