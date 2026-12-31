'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {storage}=require('../desktop/files.cjs');
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hexi-test-'));
try{
  const slot='hexi.reign.v1.auto',target=path.join(dir,slot+'.json'),a=storage(dir);
  const source=fs.readdirSync('docs/civic/民生存档').map(file=>fs.readFileSync('docs/civic/民生存档/'+file,'utf8'));
  assert(!a.write('../auto',source[0]));
  assert(!a.write(slot,'{'));
  for(const raw of source)assert(a.write(slot,raw));
  assert.equal(storage(dir).read(slot),source[2]);
  fs.writeFileSync(target,'{"incomplete":');
  const b=storage(dir);
  assert.equal(b.read(slot),source[1]);assert(b.recovered());
  assert.equal(fs.readFileSync(target,'utf8'),source[1]);
  fs.writeFileSync(target+'.part',source[0]);
  assert.equal(storage(dir).read(slot),source[1]);
  fs.writeFileSync(target,'');
  assert.equal(storage(dir).read(slot),source[0]);
  console.log('独立桌面存档目录、跨启动读写、截断恢复、临时文件及越界槽位校验通过。');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
