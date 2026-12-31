'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {storage,valid}=require('../desktop/files.cjs');
const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'河西 桌面存档-'));
const dir=path.join(root,'旧版 升级','saves');
const slot='hexi.reign.v1.auto',target=path.join(dir,slot+'.json');
const raw=suffix=>fs.readFileSync(target+suffix,'utf8');
const put=(suffix,value)=>fs.writeFileSync(target+suffix,value);
try{
  const a=storage(dir);
  const source=[];
  for(const project of ['city/示例存档','frontier/城防存档','households/街坊存档','civic/民生存档','domains/六曹存档','simulation/世情存档','simulation/城镇存档']){
    const d=path.resolve(__dirname,'../docs',project);
    for(const file of fs.readdirSync(d).filter(k=>k.endsWith('.json')).sort()){
      const sample=fs.readFileSync(path.join(d,file),'utf8');
      assert(valid(sample),file);
      source.push(sample);
    }
  }
  assert(source.length>=19);
  for(const prefix of ['','city.','borough.','civic.','domains.','society.']){
    for(const name of ['auto','1','2','3','month0','month1','year','invite']){
      const key='hexi.reign.v1.'+prefix+name;
      assert(a.write(key,source[0]));assert.equal(a.read(key),source[0]);
    }
  }
  for(const key of ['../auto',slot+'.bak',slot+'/../x','hexi.reign.v1.4','hexi.reign.v1..auto',null,5]){
    assert.equal(a.read(key),null);assert.equal(a.backup(key),null);
    assert(!a.write(key,source[0]));assert(!a.recover(key,source[0]));
  }
  const game=JSON.parse(source[0]);
  const malformed=[null,'{','[]',source[0]+' '.repeat(16*1024*1024)];
  for(const partial of [{ticks:-1},{version:'hexi-reign-2',seed:0},{origin:''},{journal:[null]},
    {journal:[[2,'case','probe'],[1,'case','judge']]},{journal:[[0,'industry']]},
    {journal:[[0,'build','house']]},{journal:[[0,['water'],'order']]}])
    malformed.push(JSON.stringify({...game,ticks:3,...partial}));
  for(const item of malformed){
    assert(!valid(item));assert.equal(a.write(slot,item),false);
    assert.equal(a.read(slot),source[0]);
  }
  for(const sample of source)assert(a.write(slot,sample));
  const saved=source.at(-1),prev=source.at(-2);
  assert.equal(storage(dir).read(slot),saved);
  assert.equal(a.backup(slot),prev);
  assert(a.write(slot,saved));assert.equal(a.backup(slot),prev,'读档后原样自动续存不可轮换备份');
  put('','{"incomplete":');
  const b=storage(dir);
  assert.equal(b.read(slot),prev);assert(b.recovered());assert.equal(raw(''),prev);
  put('.part',source[0]);
  assert.equal(storage(dir).read(slot),prev,'完整主档优先');
  put('','');
  assert.equal(storage(dir).read(slot),source[0]);
  assert.equal(raw(''),source[0]);
  assert(!fs.existsSync(target+'.part'));
  assert.equal(raw('.bak'),prev);
  put('','{');put('.part','{');put('.bak','{');put('.bak.part',saved);
  assert.equal(storage(dir).read(slot),saved,'最后一份完整备份临时文件可恢复');
  const rejected=JSON.stringify({...game,journal:[[0,'industry','future-action']]});
  put('',rejected);put('.bak',prev);
  assert(!a.recover(slot,saved),'内容已变化时不能用旧候选恢复');
  assert.equal(raw(''),rejected);
  assert(a.recover(slot,prev));assert.equal(raw(''),prev);assert.equal(raw('.bak'),prev);
  assert.equal(raw('.rejected'),rejected);
  // 模拟存储受阻，即便在系统管理员身份下也能重现，不依赖平台文件权限。
  put('.bak',source[0]);
  fs.mkdirSync(target+'.part');
  assert(!a.write(slot,saved));
  assert.equal(raw(''),prev);
  assert.equal(raw('.bak'),source[0],'临时文件未落盘不得覆盖可用备份');
  put('.bak',prev);put('','{');
  assert.equal(a.read(slot),prev,'无法写回仍可读取完好的备份');
  assert(!a.write(slot,prev),'损坏的主档未修复时不能误报写入成功');
  fs.rmdirSync(target+'.part');
  assert.equal(a.read(slot),prev);
  assert(a.write(slot,saved));assert.equal(raw('.bak'),prev);
  console.log('桌面存档通过。实测 '+source.length+' 份历史样档、48 个槽位、中文路径、截断、临时写入、原件保留及落盘受阻。');
}finally{fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
