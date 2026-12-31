// 原生 Electron 验收。只改动临时用户档与复制的安装目录；Windows 和 Linux 共用。
'use strict';
const {_electron}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const windows=process.platform==='win32';
const exe=path.resolve(process.env.HEXI_EXE||path.join(__dirname,'../dist',windows?'hexi-win32-x64':'hexi-linux-x64',windows?'HexiMagistrate.exe':'HexiMagistrate'));
const update=path.resolve(process.env.HEXI_UPDATE_EXE||exe);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'河西 离线-'));
const profile=path.join(root,'中文用户','HexiMagistrate');
const file=path.join(profile,'saves','hexi.reign.v1.auto.json');
const env={...process.env,HOME:root,XDG_CONFIG_HOME:root,XDG_CACHE_HOME:path.join(root,'cache')};
const args=['--user-data-dir='+profile,'--disable-gpu','--disable-background-networking'];
const errors=[],net=[];
let app,p;
function install(binary,name){
  const dir=path.dirname(binary),dest=path.join(root,name);
  assert(fs.existsSync(binary),'找不到可执行文件 '+binary);
  assert(fs.existsSync(path.join(dir,'resources','app','main.cjs')),'不是完整的河西守令桌面目录');
  fs.cpSync(dir,dest,{recursive:true});
  return path.join(dest,path.basename(binary));
}
const cleanup=dir=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:12,retryDelay:200});
const btn=id=>p.click('[data-reign="'+id+'"]');
const tab=id=>p.click('.dm-tabs [data-d-tab="'+id+'"]');
const money=()=>p.locator('#stores strong').first().innerText();
const raw=(suffix='')=>fs.readFileSync(file+suffix,'utf8');
const data=suffix=>JSON.parse(raw(suffix));
async function ready(){
  await p.waitForSelector('#loading',{state:'hidden'});
  await p.waitForSelector('#arrival [data-reign=start]');
}
async function boot(binary){
  const at=Date.now();
  app=await _electron.launch({executablePath:binary,env,args,timeout:60000});
  app.context().on('request',r=>{if(/^(https?|wss?):/.test(r.url()))net.push(r.url())});
  await app.context().setOffline(true);
  const folder=await app.evaluate(({app})=>app.getPath('userData'));
  assert.equal(path.relative(profile,folder),'','未使用临时存档目录');
  p=await app.firstWindow({timeout:45000});
  p.setDefaultTimeout(30000);
  p.on('pageerror',e=>errors.push(e.message));
  await ready();
  assert(p.url().startsWith('file:'));
  assert(await p.evaluate(()=>!!window.hexiFiles&&!window.require&&!window.process&&!navigator.onLine));
  console.log('启动至可玩',Date.now()-at,'ms');
}
async function stop(){
  // 按原生窗口关闭路径退出，核对 Electron 主进程自行结束。
  const child=app.process();
  const exit=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('关闭窗口后主进程仍未退出')),20000);
    child.once('exit',(code,signal)=>{clearTimeout(timer);resolve({code,signal})});
  });
  await app.evaluate(({BrowserWindow})=>{
    const win=BrowserWindow.getAllWindows()[0];
    setTimeout(()=>win.close(),100);
  });
  const result=await exit;app=null;
  assert.equal(result.code,0,JSON.stringify(result));
}
async function fullscreen(){
  for(const state of [true,false]){
    // CDP 键盘只发到渲染页，需由原生窗口发送 F11 才会走 before-input-event。
    await app.evaluate(({BrowserWindow})=>{
      const w=BrowserWindow.getAllWindows()[0];
      w.focus();
      for(const type of ['keyDown','keyUp'])w.webContents.sendInputEvent({type,keyCode:'F11'});
    });
    const until=Date.now()+8000;
    while(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen())!==state){
      if(Date.now()>until)throw Error('F11 未切换窗口状态。Linux 须有窗口管理器。');
      await p.waitForTimeout(100);
    }
    await p.waitForTimeout(300);
  }
}
async function crash(){
  // 等上一步点击和协议事件处理完毕，再使渲染进程退出。仅替代人工选择「重新打开」。
  await p.waitForTimeout(1200);
  const restored=await app.evaluate(async({dialog,BrowserWindow})=>{
    const page=BrowserWindow.getAllWindows()[0].webContents;
    const original=dialog.showMessageBoxSync;
    let prompt=false;
    dialog.showMessageBoxSync=()=>{prompt=true;return 0};
    try{
      const loaded=new Promise((resolve,reject)=>{
        const t=setTimeout(()=>reject(Error('桌面画面未能自动恢复')),40000);
        page.once('did-finish-load',()=>{clearTimeout(t);resolve()});
      });
      page.forcefullyCrashRenderer();
      await loaded;
      const amount=await page.executeJavaScript(`document.querySelector('[data-reign="load:auto"]').click();
        document.querySelector('#stores strong').textContent`);
      return {amount,prompt};
    }finally{dialog.showMessageBoxSync=original}
  });
  assert.deepEqual(restored,{amount:'1279',prompt:true});
}
(async()=>{
  try{
    fs.mkdirSync(profile,{recursive:true});
    const first=install(exe,'初版 河西'),next=install(update,'新版 河西');
    await boot(first);
    await p.reload();await ready();await fullscreen();
    assert(!fs.existsSync(file));
    const trial=path.join(path.dirname(file),'hexi.reign.v1.society.auto.json');
    await btn('social');await btn('social:0');
    await p.click('[data-d-act="resolve:1:1:grain"]');
    const saved=fs.readFileSync(trial,'utf8');
    assert.deepEqual(JSON.parse(saved).journal.at(-1),[30,'society','resolve:1:1:grain']);
    assert(!fs.existsSync(file),'试玩覆盖了正式档');
    await p.reload();await ready();
    await btn('social');await btn('social:resume');await p.keyboard.press('j');
    await p.waitForSelector('.sc-book');assert.equal(await p.locator('.sc-petition').count(),0);
    await p.reload();await ready();
    await btn('social');await btn('social:town0');
    await p.click('[data-d-act="town:match:121"]');
    const urban=fs.readFileSync(trial,'utf8');
    assert.deepEqual(JSON.parse(urban).journal.at(-1),[0,'society','town:match:121']);
    await p.reload();await ready();await btn('social');await btn('social:resume');await p.keyboard.press('j');
    await p.click('[data-d-key="section"][data-d-value="town"]');
    assert.match(await p.locator('.tw-grid').innerText(),/成婚/);
    await p.reload();await ready();
    await btn('social');await btn('social:town3');
    assert.match(await p.locator('.tw-ledger').innerText(),/2 人在读/);
    await p.click('[data-d-act="town:keep:121:5"]');
    const students=fs.readFileSync(trial,'utf8');
    assert.deepEqual(JSON.parse(students).journal.at(-1),[30,'society','town:keep:121:5']);
    await p.reload();await ready();await btn('social');await btn('social:resume');await p.keyboard.press('j');
    await p.click('[data-d-key="section"][data-d-value="town"]');
    await p.waitForSelector('[data-d-act="town:free:121:5"]');
    await p.reload();await ready();
    await btn('start');assert.equal(await money(),'1280');
    await p.keyboard.press('g');await tab('industry');
    await p.click('[data-d-act="order:wheat"]');assert.equal(await money(),'1279');
    if(!fs.existsSync(file)){
      console.log('主页面',p.url(),'预加载与写盘',await p.evaluate(()=>[!!window.hexiFiles,window.hexiFiles?.read('hexi.reign.v1.auto')]));
      console.log('桌面路径',await app.evaluate(({app,BrowserWindow})=>[app.getAppPath(),app.getPath('userData'),BrowserWindow.getAllWindows()[0].webContents.mainFrame.url]));
      console.log('存档目录',fs.readdirSync(path.dirname(file)));
      throw Error('首日政令未写入桌面用户档');
    }
    assert.equal(data().journal.at(-1)[2],'order:wheat');
    assert.equal(fs.readFileSync(trial,'utf8'),students);
    assert.deepEqual(data().journal[3],[0,'society','open']);
    assert.deepEqual(data().journal[4],[0,'society','town:found']);
    assert.deepEqual(data().journal[5],[0,'society','town:family']);
    console.log('柳湾分粮、城镇婚书和同窗共读跨重启、试局落盘与正式档隔离通过。');
    const original=raw();
    await stop();cleanup(path.dirname(first));
    assert.equal(raw(),original,'清理旧目录后存档发生变化');
    await boot(next);await btn('load:auto');assert.equal(await money(),'1279');
    await p.keyboard.press('g');await p.click('[data-d-step="1"]');
    assert.equal(data().ticks,1);
    await crash();assert.equal(data().ticks,1);
    console.log('全屏、关闭、迁移、移除旧安装、渲染异常后继续通过。');
    await stop();
    assert.equal(raw('.bak'),original);
    fs.writeFileSync(file,'{"ticks":');
    await boot(next);assert.match(await p.innerText('#arrival small'),/恢复/);
    await btn('load:auto');assert.equal(await money(),'1279');assert.equal(raw(),original);
    await stop();
    // 格式正确但命令无法重放，等待玩家确认，不得覆盖有效备份。
    const broken=data();
    broken.journal.push([broken.ticks,'industry','order:不存在的工序']);
    fs.writeFileSync(file,JSON.stringify(broken));
    await boot(next);await btn('load:auto');await p.waitForSelector('[data-reign="recover:auto"]');
    assert.deepEqual(data(),broken);assert.equal(raw('.bak'),original);
    await btn('recover:auto');assert.equal(await money(),'1279');
    assert.equal(raw(),original);assert.equal(raw('.bak'),original);assert.deepEqual(data('.rejected'),broken);
    await p.keyboard.press('g');await tab('guide');
    if(process.env.DESKTOP_SHOT)await p.screenshot({path:process.env.DESKTOP_SHOT});
    await stop();
    assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
    console.log(process.platform,process.arch,'中文路径、离线启动、临时用户、重启、截断及逻辑坏档恢复通过。');
  }finally{
    if(app)await app.close().catch(()=>{});
    cleanup(root);
  }
})().catch(e=>{console.error(e,errors);process.exitCode=1});
