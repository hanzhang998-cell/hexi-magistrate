'use strict';
// 默认核对旧版县域地图。--ink 对相同的初始家庭运行新街巷规则。
const path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(__dirname,'..'));
const {start,load}=require(path.join(dir,'scripts/domain-engine.cjs'));
const {valid}=require(path.join(dir,'desktop/files.cjs'));
if(!globalThis.CountyMap){
  console.log('当前树未引入全县新图。请将独立试合并目录作为参数传入。');
  process.exitCode=2;
}else{
  let runs=0;
  for(const biome of ['oasis','gobi','foothill','valley','frontier','steppe']){
    for(const size of ['compact','standard','vast']){
      for(const walled of [true,false]){
        const g=start('town','scholar',{mapVersion:3,biome,size,walled,seed:2515,...(process.argv.includes('--ink')?{ink:true}:{})}),s=g.s;
        assert.equal(s.map.biome,biome);assert.equal(s.map.size,size);assert.equal(s.map.walled,walled);
        for(const id of ['open','town:found','town:family','town:match:121','town:policy:study'])assert(g.act('society',id),id);
        assert(g.act('education','enroll:121:basic'));
        assert(g.act('education','enroll:121.5:basic'));
        assert.equal(g.advance(60,false).ran,60);
        assert.equal(Object.keys(s.society.town.rows).length,s.living.people.length);
        assert.equal(s.society.town.choices.lastMonth,2);
        assert.equal(s.education.children['121.5'].progress.book,4);
        assert.equal(s.education.children[121].progress.book,4);
        assert.equal(s.employment.workers['121.2'].mid,2);
        const save=g.file();
        assert(valid(save));
        assert.deepEqual(load(save).s,s);
        runs++;
      }
    }
  }
  console.log(runs,'组全县新图立谱、婚配、自择、两次月结与读档逐项一致。');
}
