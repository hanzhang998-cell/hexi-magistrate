'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('hexiFiles',{
  read:key=>ipcRenderer.sendSync('slot-read',key),
  write:(key,raw)=>ipcRenderer.sendSync('slot-write',key,raw),
  recovered:()=>ipcRenderer.sendSync('slot-recovered'),
  folder:()=>ipcRenderer.send('show-saves')
});
