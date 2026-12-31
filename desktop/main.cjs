'use strict';
const {app,BrowserWindow,ipcMain,session,shell,dialog}=require('electron');
const path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
const realpath=require('node:fs').realpathSync.native;
const {storage}=require('./files.cjs');
const html=realpath(path.join(__dirname,'index.html')),url=pathToFileURL(html).href;
// 短目录名、空格与非 ASCII 字符在 Chromium 和 Node 中可能有不同的 URL 写法。
function isGamePage(source){
  if(source===url)return true;
  try{
    const file=new URL(source);
    return file.protocol==='file:'&&!file.host&&!file.search&&!file.hash&&realpath(fileURLToPath(file))===html;
  }catch{return false}
}
app.setName('河西守令');
// Windows 的已知文件夹不一定随 APPDATA 环境变量变化。允许在离线复测中显式隔离用户目录。
const override=app.commandLine.getSwitchValue('user-data-dir');
const profile=path.isAbsolute(override)?override:path.join(app.getPath('appData'),'HexiMagistrate');
app.setPath('userData',profile);
app.setPath('sessionData',profile);
let win,closing=false;
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{
    if(win&&!win.isDestroyed()&&!closing){if(win.isMinimized())win.restore();win.focus()}
  });
  app.on('before-quit',()=>{closing=true});
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(async()=>{
    const dir=path.join(app.getPath('userData'),'saves');
    const saves=storage(dir);
    const allowed=e=>win&&e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame&&isGamePage(e.senderFrame.url);
    for(const [channel,handler] of Object.entries({'slot-read':saves.read,'slot-write':saves.write,'slot-recovered':saves.recovered,
        'slot-backup':saves.backup,'slot-recover':saves.recover})){
      ipcMain.on(channel,(e,...args)=>{
        try{e.returnValue=allowed(e)?handler(...args):false}
        catch{e.returnValue=false}
      });
    }
    ipcMain.on('show-saves',e=>{if(allowed(e))shell.openPath(dir)});
    const sessionHere=session.defaultSession;
    sessionHere.setPermissionRequestHandler((_c,_p,cb)=>cb(false));
    sessionHere.setPermissionCheckHandler(()=>false);
    sessionHere.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_req,cb)=>cb({cancel:true}));
    win=new BrowserWindow({title:'河西守令',width:1440,height:900,minWidth:1000,minHeight:700,show:false,
      backgroundColor:'#eedcbc',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),
        contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,webviewTag:false,spellcheck:false}});
    win.setMenu(null);
    win.on('close',()=>{closing=true});
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',e=>e.preventDefault());
    win.webContents.on('before-input-event',(e,input)=>{
      if(input.type==='keyDown'&&input.key==='F11'){
        e.preventDefault();
        if(!input.isAutoRepeat)win.setFullScreen(!win.isFullScreen());
      }
    });
    win.webContents.on('render-process-gone',(_e,details)=>{
      if(closing||details.reason==='clean-exit'||!win||win.isDestroyed())return;
      const choice=dialog.showMessageBoxSync(win,{type:'warning',title:'河西守令',message:'画面意外关闭。可回到标题页继续最近一次存档。',buttons:['重新打开','退出']});
      if(choice===0)win.loadFile(html);else app.quit();
    });
    await win.loadFile(html);win.show();
  }).catch(err=>{dialog.showErrorBox('河西守令无法启动',err.message);app.quit()});
}
