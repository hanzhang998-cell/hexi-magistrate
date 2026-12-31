// 在 Chromium 的页面进程内统计实际绘制。测试探针只观察原生调用，不改变相机、时间或政令。
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const gl=process.argv.includes('--webgl'),baseline=process.argv.includes('--baseline');
const url=process.env.REIGN_URL||'http://127.0.0.1:8094/county/?play';
const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
const directory=process.env.PERF_SHOTS;
function observe(){
  const metrics=window.pcPerf={};
  metrics.reset=()=>Object.assign(metrics,{frames:0,draws:0,submits:0,triangles:0,points:0,overlay:0,callback:0,interval:[],begin:performance.now(),last:0});
  metrics.reset();
  const request=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>fn.name!=='frame'?request(fn):request(t=>{
    const begin=performance.now(),n=metrics.draws;
    fn(t);
    metrics.frames++;metrics.callback+=performance.now()-begin;
    if(metrics.draws!==n){
      if(metrics.last)metrics.interval.push(begin-metrics.last);
      metrics.last=begin;
    }
  });
  function wrap(obj,name,read){
    const original=obj[name];
    obj[name]=function(...args){
      read.call(this,...args);
      return original.apply(this,args);
    };
  }
  wrap(CanvasRenderingContext2D.prototype,'setTransform',function(){
    if(this.canvas.id==='landscape'||this.canvas.id==='sheet')metrics.draws++;
    if(this.canvas.id==='overlay')metrics.overlay++;
  });
  if(!window.WebGL2RenderingContext)return;
  for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    wrap(WebGL2RenderingContext.prototype,key,function(...args){
      metrics.submits++;
      const count=args[key.startsWith('drawElements')?1:2]*(key.endsWith('Instanced')?args.at(-1):1);
      if(args[0]===4)metrics.triangles+=count/3;
      if(args[0]===0)metrics.points+=count;
      // 末道纸纹后期在屏幕帧缓冲绘制一张两三角形的全屏面。
      if(key==='drawElements'&&args[1]===6)metrics.draws++;
    });
  }
}
(async()=>{
  const b=await chromium.launch({executablePath,args:gl?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--disable-webgl']});
  try{
    const p=await b.newPage({viewport:{width:1280,height:720},locale:'zh-CN'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    p.setDefaultTimeout(gl?60000:18000);
    await p.addInitScript(observe);
    if(baseline&&process.env.PERF_BASE)await p.route(/\/(app|graphics|atlas|illustration|season)\.js$/,route=>
      route.fulfill({contentType:'application/javascript',path:process.env.PERF_BASE+'/'+route.request().url().split('/').at(-1)}));
    const cd=await p.context().newCDPSession(p);
    await cd.send('Performance.enable');
    const cpu=async()=>Object.fromEntries((await cd.send('Performance.getMetrics')).metrics.map(v=>[v.name,v.value]));
    const click=sel=>p.locator(sel).filter({visible:true}).first().click();
    const sleep=t=>p.waitForTimeout(t);
    const shot=async name=>{if(directory){
      fs.mkdirSync(directory,{recursive:true});
      await p.screenshot({path:directory+'/'+(gl?'gl':'flat')+'-'+name+'.png'});
    }};
    let before;
    async function begin(){before=await cpu();await p.evaluate(()=>{pcPerf.reset()})}
    async function end(stage){
      const data=await p.evaluate(()=>{
        const m=pcPerf,t=m.interval.slice().sort((a,b)=>a-b);
        const n=Math.max(1,m.draws);
        return {ms:Math.round(performance.now()-m.begin),frames:m.frames,views:m.draws,overlay:m.overlay,
          median:t.length?Math.round(t[Math.floor(t.length/2)]):null,
          callbackMs:+m.callback.toFixed(1),tris:Math.round(m.triangles/n),points:Math.round(m.points/n),submits:Math.round(m.submits/n)};
      });
      const after=await cpu();
      data.taskMs=Math.round(1000*(after.TaskDuration-before.TaskDuration));
      data.heapMB=Math.round(after.JSHeapUsedSize/1048576);
      console.log(stage,JSON.stringify(data));
      return data;
    }
    const present=async()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    async function sample(stage,ms,animated=false){
      await present();
      await begin();await sleep(ms);
      if(animated)await p.waitForFunction(()=>pcPerf.draws>0,null,{polling:100});
      return end(stage);
    }
    async function fly(key){
      await p.keyboard.press('m');
      await click('[data-go="'+key+'"]');
      await sleep(gl?1850:1150);
    }
    const start=performance.now();
    await p.goto(url);
    await p.waitForSelector('#loading',{state:'hidden'});
    const backend=await p.evaluate(()=>{
      const c=document.querySelector('#landscape'),ctx=c.getContext('webgl2');
      if(!ctx)return 'Canvas2D';
      const ext=ctx.getExtension('WEBGL_debug_renderer_info');
      return ext?ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL2';
    });
    assert.equal(backend==='Canvas2D',!gl);
    console.log(b.version(),backend,'启动',Math.round(performance.now()-start));
    await click('[data-reign=start]');
    await sleep(gl?1650:650);
    const idle=await sample('南门空闲',2250,gl);
    await shot('gate');
    await begin();await p.keyboard.down('e');await sleep(1350);
    await p.waitForFunction(()=>pcPerf.overlay>0,null,{polling:100});
    await p.keyboard.up('e');await sleep(gl?750:380);await present();
    const turn=await end('按键转向');
    assert(turn.views>0&&turn.overlay>0);
    await fly('mill');
    await shot('mill');
    const river=await sample('河畔水磨',2250,true);
    assert(river.views>0,'水磨没有动景');
    await fly('all');
    await sample('全境舆图',2250,true);
    await shot('overview');
    await p.keyboard.press('g');
    await click('.dm-tabs [data-d-tab="settings"]');
    await sleep(500);
    const modal=await sample('翻阅六曹',1200);
    await click('[data-d-pref="motion"][data-d-value="off"]');
    await click('#folio .cross');
    await sleep(700);
    const still=await sample('静景',1500);
    assert.equal(still.views,0);
    await fly('gate');
    await shot('still');
    if(gl){
      for(let i=0;i<2;i++){
        await click('#help');await click('#renderMode');await sleep(820);
        assert.equal(await p.locator('#sheet').isVisible(),!i);
        await shot(i?'resume':'fallback');
      }
    }
    await begin();await p.mouse.move(612,315);await p.mouse.wheel(0,200);await sleep(gl?900:400);await present();
    const wheel=await end('静景滚轮');
    assert(wheel.views>0&&wheel.overlay>0);
    if(!gl&&!baseline){
      const angle=()=>p.locator('#needle').evaluate(el=>parseFloat(el.style.transform.slice(7)));
      let last=await angle();
      for(const key of ['e','q']){
        for(let n=1;n<=8;n++){
          await p.keyboard.press(key);await sleep(140);
          await present();
          const next=await angle();
          assert(key==='e'?next>last:next<last,key+' 第 '+n+' 次短按未转向');
          last=next;
        }
        console.log('静景短按 '+key.toUpperCase()+' 8/8');
      }
    }
    assert.deepEqual(errors,[]);
    if(!baseline){
      assert(modal.frames<=2&&still.frames<=2,'静景或书册开启时仍有逐帧刷新');
      if(!gl)assert(idle.frames<=2,'静态平面南门无需持续刷新');
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
