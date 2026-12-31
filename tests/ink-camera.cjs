'use strict';

// 实际打开自由营造。只在测试页面记录相机引用，导入、撤销和重做仍使用页面控件。
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');

(async()=>{
  const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser=await chromium.launch({executablePath,args:['--disable-webgl']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800},locale:'zh-CN'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const name=new URL(route.request().url()).pathname;
      if(!/^\/(county|reign|demo)\/[\w.-]+\.(html|js|css)$/.test(name))return route.fulfill({status:404});
      const file=path.join(__dirname,'../public',name);
      const probe="'use strict';const createView=countyView;countyView=(...args)=>(window.testView=createView(...args));\n";
      if(name==='/county/app.js')return route.fulfill({contentType:'text/javascript',body:probe+fs.readFileSync(file,'utf8')});
      return route.fulfill({path:file});
    });
    await page.goto('http://county.test/county/index.html');
    await page.waitForSelector('#loading',{state:'hidden'});
    const load=async (size,zones={})=>{
      const map={size,biome:'foothill',seed:1731,walled:false,ink:true};
      const json=JSON.stringify({version:3,map,buildings:[],zones});
      await page.setInputFiles('#upload',{name:size+'.json',mimeType:'application/json',buffer:Buffer.from(json)});
      await page.waitForFunction(({size,zones})=>{
        const data=JSON.parse(localStorage.getItem('hexi.county.v1'));
        return data?.map?.size===size&&JSON.stringify(data.zones)===JSON.stringify(zones);
      },{size,zones});
    };
    const view=()=>page.evaluate(()=>window.testView.view);
    const edge=()=>page.evaluate(()=>{
      window.testView.adjust(.01,0);
      window.testView.move(200,200);
    });
    await load('compact');
    await load('vast');
    await edge();
    const large=await view();
    assert.deepEqual([large.x,large.z,large.size],[84,68,5.6]);
    await page.click('#undo');
    const small=await view();
    assert.deepEqual([small.x,small.z,small.size],[56,45,5.6],'撤销须将大图边缘镜头移入小图');
    await page.keyboard.press('Control+y');
    await edge();
    assert.deepEqual(await view(),large,'重做应恢复大图边界');
    await load('compact');
    await page.keyboard.press('Control+z');
    await edge();
    await page.click('#redo');
    assert.deepEqual(await view(),small,'重做也要限制小图镜头');
    await load('compact',{'22,22':'house'});
    await page.evaluate(()=>{
      window.testView.go(['查看街坊',1,2,13]);
      document.querySelector('#undo').click();
      window.testView.advance(Infinity);
    });
    const same=await view();
    assert.deepEqual([same.x,same.z,same.size],[1,2,13],'同图撤销不能打断正在进行的镜头移动');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('hexi.county.v1')).zones),{});
    assert.deepEqual(errors,[]);
    console.log('自由营造跨图撤销、重做回到小图边界，同图撤销保留视角。');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
