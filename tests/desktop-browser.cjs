// 对独立打包的 Electron 进程操作。专用空用户目录，模拟断网退出、更新、写盘损坏后再开。
'use strict';
const {_electron}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'hexi-launch-'));
const exe=path.resolve(process.env.HEXI_EXE||'dist/hexi-linux-x64/HexiMagistrate');
const errors=[],net=[];
let app,p,folder;
async function boot(binary){
  const at=Date.now();
  app=await _electron.launch({executablePath:binary,env:{...process.env,HOME:root,XDG_CONFIG_HOME:root,XDG_CACHE_HOME:path.join(root,'cache')},args:['--disable-gpu','--disable-background-networking'],timeout:30000});
  app.context().on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});
  await app.context().setOffline(true);
  folder=await app.evaluate(({app})=>app.getPath('userData'));
  assert(folder.startsWith(root));
  p=await app.firstWindow();
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.waitForSelector('#loading',{state:'hidden'});
  await p.waitForSelector('#arrival [data-reign=start]');
  assert(await p.evaluate(()=>!!window.hexiFiles&&!window.require));
  console.log('启动至可玩',Date.now()-at,'ms');
}
(async()=>{
  const btn=id=>p.click('[data-reign="'+id+'"]');
  const tab=id=>p.click('.dm-tabs [data-d-tab="'+id+'"]');
  const money=()=>p.locator('#stores strong').first().innerText();
  try{
    await boot(exe);
    await btn('start');
    assert.equal(await money(),'1280');
    await p.keyboard.press('g');await tab('industry');
    await p.click('[data-d-act="order:wheat"]');
    assert.equal(await money(),'1279');
    const file=path.join(folder,'saves/hexi.reign.v1.auto.json');
    assert.equal(JSON.parse(fs.readFileSync(file)).journal.at(-1)[2],'order:wheat');
    await app.close();app=null;
    await boot(process.env.HEXI_UPDATE_EXE||exe);await btn('load:auto');
    assert.equal(await money(),'1279');
    await p.keyboard.press('g');await p.click('[data-d-step="1"]');
    assert.equal(JSON.parse(fs.readFileSync(file)).ticks,1);
    // 在独立测试窗口模拟渲染进程故障。保留真实的重载与读档，只代替测试员选择「重新打开」。
    const restored=await app.evaluate(async({dialog,BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0],page=win.webContents;
      dialog.showMessageBoxSync=()=>0;
      const loaded=new Promise((resolve,reject)=>{
        const t=setTimeout(()=>reject(Error('桌面画面未能自动恢复')),30000);
        page.once('did-finish-load',()=>{clearTimeout(t);resolve()});
      });
      page.forcefullyCrashRenderer();
      await loaded;
      // 崩溃前的 Playwright Page 不可复用，改在恢复后的窗口点击续玩并读取 HUD。
      return page.executeJavaScript(`document.querySelector('[data-reign="load:auto"]').click();
        document.getElementById('stores').querySelector('strong').textContent`);
    });
    assert.equal(restored,'1279');
    assert.equal(JSON.parse(fs.readFileSync(file)).ticks,1);
    console.log('模拟渲染进程意外退出，重新载入并从最近完整日期继续通过。');
    await app.close();app=null;
    assert.equal(JSON.parse(fs.readFileSync(file+'.bak')).ticks,0);
    fs.writeFileSync(file,'{"ticks":');
    await boot(exe);
    assert.match(await p.innerText('#arrival small'),/恢复/);
    await btn('load:auto');assert.equal(await money(),'1279');
    assert.equal(JSON.parse(fs.readFileSync(file)).ticks,0);
    await p.keyboard.press('g');await tab('guide');
    if(process.env.DESKTOP_SHOT)await p.screenshot({path:process.env.DESKTOP_SHOT});
    assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
    console.log('独立 Linux 客户端，空用户目录、离线、落盘、重启续玩、截断后恢复通过。');
  }finally{
    if(app)await app.close();
    fs.rmSync(root,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e,errors);process.exitCode=1});
