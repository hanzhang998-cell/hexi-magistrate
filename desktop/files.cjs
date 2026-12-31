'use strict';
const fs=require('node:fs'),path=require('node:path');
const pattern=/^hexi\.reign\.v1\.(?:(?:borough|city|civic|domains|society)\.)?(?:auto|[123]|month[01]|year|invite)$/;
const limit=16*1024*1024;
// 保留旧版命令。这里检查格式、时间顺序和长度，是否可执行须由游戏重演。
function valid(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>limit)return false;
  try{
    const o=JSON.parse(raw);
    if(!['hexi-reign-1','hexi-reign-2','hexi-reign-3'].includes(o?.version)||typeof o.scenario!=='string'||!o.scenario||
        typeof o.origin!=='string'||!o.origin||!Array.isArray(o.journal)||!Number.isSafeInteger(o.ticks)||o.ticks<0)return false;
    if(o.version==='hexi-reign-2'&&(!Number.isInteger(o.seed)||o.seed<1||o.seed>9999||
        !Number.isInteger(o.site)||o.site<0||o.site>2))return false;
    if(o.version==='hexi-reign-3'&&(!o.map||o.mapVersion!==3||
        !['oasis','gobi','foothill','valley','frontier','steppe'].includes(o.map.biome)||
        !['compact','standard','vast'].includes(o.map.size)||
        !Number.isInteger(o.map.seed)||o.map.seed<1||o.map.seed>999999||
        typeof o.map.walled!=='boolean'||(o.map.ink!==undefined&&o.map.ink!==true)))return false;
    let last=0;
    return o.journal.every(row=>{
      if(!Array.isArray(row)||row.length!==3)return false;
      const [day,subject,id]=row;
      if(!Number.isSafeInteger(day)||day<last||day>o.ticks||typeof subject!=='string'||!subject)return false;
      last=day;
      return subject==='build'?Array.isArray(id)&&id.length>0&&id.length<=401:typeof id==='string'&&id.length>0;
    });
  }catch{return false}
}
function storage(dir){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  let recovered=false;
  const name=k=>typeof k==='string'&&pattern.test(k)?path.join(dir,k+'.json'):null;
  const load=file=>{
    if(!file)return null;
    try{
      const stat=fs.lstatSync(file);
      if(!stat.isFile()||stat.size>limit)return null;
      const raw=fs.readFileSync(file,'utf8');return valid(raw)?raw:null;
    }catch{return null}
  };
  function stage(file,raw){
    const staging=file+'.part';
    // 独占新文件，避免跟随目录中残留的软链接。先冲刷临时文件，再同目录改名。
    if(fs.lstatSync(staging,{throwIfNoEntry:false})?.isFile())fs.unlinkSync(staging);
    const fd=fs.openSync(staging,'wx',0o600);
    try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
    return staging;
  }
  function publish(file,raw){
    fs.renameSync(stage(file,raw),file);
  }
  function backup(k){
    const dest=name(k);
    return dest?(load(dest+'.bak')||load(dest+'.bak.part')):null;
  }
  function read(k){
    const dest=name(k);
    if(!dest)return null;
    const current=load(dest);
    if(current)return current;
    const staged=load(dest+'.part'),copy=staged||backup(k);
    if(!copy)return null;
    recovered=true;
    // 若只剩一份完整临时文件，直接改名。禁止重开同一临时文件并截断。
    try{
      if(staged)fs.renameSync(dest+'.part',dest);
      else publish(dest,copy);
    }catch{
      // 只读目录仍允许继续游戏并导出。后续保存失败由界面提示。
    }
    return copy;
  }
  function write(k,raw){
    const dest=name(k);
    if(!dest||!valid(raw))return false;
    try{
      const prev=read(k);
      if(prev===raw)return load(dest)===raw;
      // 新卷写满后才轮换旧卷，磁盘已满或临时路径被占用时原备份不动。
      const staging=stage(dest,raw);
      if(prev)publish(dest+'.bak',prev);
      fs.renameSync(staging,dest);return true;
    }catch{return false}
  }
  function recover(k,raw){
    const dest=name(k);
    if(!dest||!valid(raw)||backup(k)!==raw)return false;
    try{
      const old=load(dest);
      if(old&&old!==raw)publish(dest+'.rejected',old);
      publish(dest,raw);
      recovered=true;
      return true;
    }catch{return false}
  }
  return {write,read,backup,recover,recovered:()=>recovered};
}
module.exports={storage,valid};
