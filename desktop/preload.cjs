'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('hexiFiles',{
  read:key=>ipcRenderer.sendSync('slot-read',key),
  write:(key,raw)=>ipcRenderer.sendSync('slot-write',key,raw),
  backup:key=>ipcRenderer.sendSync('slot-backup',key),
  recover:(key,raw)=>ipcRenderer.sendSync('slot-recover',key,raw),
  recovered:()=>ipcRenderer.sendSync('slot-recovered'),
  folder:()=>ipcRenderer.send('show-saves')
});
