'use strict';
const fs=require('node:fs'),path=require('node:path');
const pattern=/^hexi\.reign\.v1\.(?:(?:borough|city|civic|domains)\.)?(?:auto|[123]|month[01]|year|invite)$/;
function valid(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>16*1024*1024)return false;
  try{
    const o=JSON.parse(raw);
    return ['hexi-reign-1','hexi-reign-2'].includes(o?.version)&&typeof o.scenario==='string'&&typeof o.origin==='string'&&
      Array.isArray(o.journal)&&Number.isSafeInteger(o.ticks)&&o.ticks>=0&&
      o.journal.every(([day,m])=>Number.isSafeInteger(day)&&day>=0&&day<=o.ticks&&typeof m==='string');
  }catch{return false}
}
function storage(dir){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  let recovered=false;
  const name=k=>typeof k==='string'&&pattern.test(k)?path.join(dir,k+'.json'):null;
  const load=file=>{
    try{
      const raw=fs.readFileSync(file,'utf8');return valid(raw)?raw:null;
    }catch{return null}
  };
  function publish(file,raw){
    const staging=file+'.part';
    const fd=fs.openSync(staging,'w',0o600);
    try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
    fs.renameSync(staging,file);
  }
  function write(k,raw){
    const dest=name(k);
    if(!dest||!valid(raw))return false;
    const prev=load(dest);
    if(prev===raw)return true;
    if(prev)publish(dest+'.bak',prev);
    publish(dest,raw);return true;
  }
  function read(k){
    const dest=name(k);
    if(!dest)return null;
    const current=load(dest);
    if(current)return current;
    const copy=load(dest+'.part')||load(dest+'.bak');
    if(copy){recovered=true;publish(dest,copy)}
    return copy;
  }
  return {write,read,recovered:()=>recovered};
}
module.exports={storage,valid};
