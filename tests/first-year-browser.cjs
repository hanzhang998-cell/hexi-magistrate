'use strict';
// 只读屏幕文字，使用真实控件。全程不访问游戏对象、存储、测试存档或脚本时钟。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const url=process.env.REIGN_URL||'http://127.0.0.1:8093/county/?play';
const gl=process.argv.includes('--webgl'),shots=process.env.FIRST_YEAR_SHOTS;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  const p=await browser.newPage({viewport:{width:1366,height:768},locale:'zh-CN'});
  p.setDefaultTimeout(gl?65000:23000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))});
  const folio=p.locator('#folio');
  const read=sel=>p.locator(sel).innerText();
  const shot=async name=>{
    if(!shots)return;
    fs.mkdirSync(shots,{recursive:true});
    await p.screenshot({path:path.join(shots,name+'.png')});
  };
  let clicks=0,keys=0;
  async function hit(name){
    const scope=await folio.isVisible()?folio:p;
    await scope.getByRole('button',{name}).first().click();
    clicks++;
  }
  async function press(key){await p.keyboard.press(key);keys++}
  async function close(){await press('Escape');await folio.waitFor({state:'hidden'})}
  const advance=()=>hit('下一事');
  const checkGuide=async()=>{
    assert.match(await read('.dm-today'),/今日案头/);
    assert.match(await read('.dm-page > .dm-guide'),/十二月三十日/);
    assert(await p.locator('.dm-page').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  };
  try{
    const load=Date.now();
    await p.goto(url);await p.waitForSelector('#loading',{state:'hidden'});
    const start=Date.now();
    assert.equal(await p.locator('#landscape').evaluate(c=>!!c.getContext('2d')),!gl,'渲染模式不符');
    await hit('执印赴任');
    assert(!await folio.isVisible(),'初任不得强弹指引');
    assert.match(await read('#brief'),/春耕缺水/);
    await shot('初任案头');
    await hit('首年指引');await checkGuide();await shot('首年指引');
    // 从卷首按 Tab 到案头主按钮，再按回车。
    const open=folio.getByRole('button',{name:'开水案'});
    for(let i=0;i<24&&!await open.evaluate(e=>e.matches(':focus'));i++)await press('Tab');
    assert(await open.evaluate(e=>e.matches(':focus')),'案头须支持键盘');
    await press('Enter');
    assert.match(await read('#folio h2'),/东渠/);
    await hit('盖印开工');
    assert.match(await read('#brief'),/施工中/);
    await press('g');await checkGuide();
    assert.match(await read('.dm-today'),/下一事/);
    await advance();await hit('上下游轮灌');
    assert.match(await read('#brief'),/东渠已分水/);
    await advance();
    assert.match(await read('#brief'),/首份月报/);
    await hit('开卷');
    assert.equal(await read('.dm-tabs .selected'),'月报');
    assert.match(await read('.dm-page table'),/1年1月/);
    await hit('市易调粮');assert.match(await read('#folio h2'),/市易/);
    await close();
    const cases={
      东市争契:['调取税契','按原契退租'],城东安家:['拨宅安置'],上游截水:['汲井救田'],
      商路新约:['设驿护商'],驼铃夜警:['固守城门'],秋赋催征:['足额解送'],冬营缺衣:['拨饷制衣']
    };
    const seen=new Set();
    let clinics=0;
    for(let i=0;i<56;i++){
      await advance();
      if(await folio.isVisible()){
        const title=await read('#folio h2');
        if(title.includes('岁末初评'))break;
        assert(Object.hasOwn(cases,title),'未识别的待办 '+title);
        if(title==='东市争契'){
          await close();await hit('首年指引');
          assert.match(await read('.dm-today'),/东市争契/);
          await hit('批公文');
        }
        for(const name of cases[title])await hit(name);
        seen.add(title);
        continue;
      }
      const title=await read('#brief h2'),detail=await read('#brief p');
      if(/风沙将至|东岸汛期|夏疫预警|早霜将至/.test(title)){
        assert(!detail.includes('修堤'));
        if(title!=='东岸汛期')assert(!detail.includes('加堤'));
        const remaining=detail.match(/还有 \d+ 日/);
        if((await read('#toast')).includes(title)){
          assert(remaining&&(await read('#toast')).includes(remaining[0]),'预报余期互相矛盾');
        }
        if(title==='夏疫预警')assert.match(detail,/巡诊/);
        seen.add(title);
      }
      if(title.includes('水退待归')){
        assert.match(detail,/共需银 32 两、种粮 16 石/);
        await hit('开卷');await hit('退水返村');
        assert.match(await read('.dm-foot'),/安置返村 8 户/);
        await close();seen.add('返村');
      }
      if(title.includes('告病')){
        await hit('开卷');
        const clinic=folio.getByRole('button',{name:/巡诊 \d+ 户/});
        while(clinics<6&&await clinic.isEnabled()){
          await clinic.click();clicks++;clinics++;
          assert.match(await read('.dm-foot'),/巡诊 \d+ 户/);
          if((await read('.dm-page')).includes('告病 0 户'))break;
          assert(await clinic.isDisabled());
          assert.match(await read('#brief'),/再过 3 日/);
          for(let j=0;j<3;j++)await hit('过一日');
        }
        assert.match(await read('.dm-page'),/告病 0 户/);
        await close();
      }
      if(title==='年中巡察'){
        await hit('查看考册');
        assert.match(await read('#folio'),/年中巡察.*朝廷预评/);
        await close();seen.add(title);
      }
    }
    for(const label of [...Object.keys(cases),'风沙将至','东岸汛期','夏疫预警','早霜将至','返村','年中巡察'])assert(seen.has(label),'漏办 '+label);
    assert(clinics>0);
    assert.match(await read('#folio'),/1年12月30日/);
    await hit('照案定考');
    const score=await read('#folio h2');
    assert.match(score,/正式考绩 \d+ 分/);
    const duration=Date.now()-start;
    console.log(gl?'立体':'平面',{loadMs:start-load,firstYearMs:duration,clicks,keys,clinics,score});
    await shot('首次年考');
    await p.reload();await p.waitForSelector('#loading',{state:'hidden'});
    await hit('继续任职');
    assert.equal(await read('#folio h2'),score);
    await hit('开启下一年');
    assert.match(await read('#timebar'),/2年1月1日/);
    assert(!await p.locator('#brief .dm-guide-link').isVisible());
    await press('g');await hit('指引');await checkGuide();
    assert.deepEqual(errors,[]);
    console.log('默认任地，实点办案、返村、巡诊、年考、刷新续任通过');
  }catch(e){
    console.error(e,errors,await read('#brief').catch(()=>''),await folio.innerText().then(t=>t.slice(-230)));
    await shot('试玩出错');process.exitCode=1;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
