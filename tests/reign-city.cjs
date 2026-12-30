'use strict';
// 城建的低层边界在空白地籍上逐格构造，真实地籍另用六份存档复核。
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../public/county/build.js');
for(const name of ['water','economy','career','affairs','city','reign','history','city-samples'])
  require('../public/reign/'+name+'.js');
const C=ReignCity,E=ReignEconomy;
const groups=[
  ['well','clinic','granary','workshop','school','watch'],
  ['post','guild','academy'],['bazaar','depot','court'],['inspect'],['customs','fort']
];
const byTier=[['well','clinic','granary','workshop'],['school','watch','post'],
  ['guild','academy','bazaar','depot'],['court','inspect','customs'],['fort']];
const shot=g=>JSON.stringify([g.file(),g.s,g.model.items()]);
function reject(g,subject,id){
  const before=shot(g);
  assert.equal(g.act(subject,id),false,JSON.stringify(id));
  assert.equal(shot(g),before,'拒签不得影响地籍、账目、日志或档案');
}
function act(g,subject,id){assert(g.act(subject,id),JSON.stringify(id))}
function plot(tool,x=0,z=0,rotation=0){return {tool,x,z,rotation}}
const build=(g,...plans)=>act(g,'build',plans);
assert.equal(Object.keys(CountyBuild.tools).length,25);
assert.deepEqual(Object.keys(Reign.costs).sort(),Object.keys(CountyBuild.tools).sort());
for(const obj of [C.rights,C.costs,E.facilities])assert.deepEqual(Object.keys(obj).sort(),groups.flat().sort());
assert.deepEqual(C.levels.map(C.dimensions),['49 × 41','63 × 53','83 × 67','103 × 83','125 × 101']);
for(const story of Object.keys(Reign.stories)){
  const g=Reign.start(story);
  assert.equal(g.s.city.tier,story==='new'||story==='ruins'?0:story==='trade'?2:1);
  assert.equal(g.s.city.extraHomes,0);
}
// 25 种职权和城界组合。改品阶不能开权限。伪造 ok、占地和价格无效。
for(let rank=0;rank<5;rank++)for(let tier=0;tier<5;tier++){
  const g=Reign.start();
  g.s.rank=rank;g.s.career.grade=17;g.s.city.tier=tier;
  for(const [r,tools] of groups.entries())for(const tool of tools){
    const t=byTier.findIndex(row=>row.includes(tool));
    const p={...plot(tool,C.rights[tool].zone==='frontier'?36:0),ok:true,w:1,d:1,money:0};
    const q=g.quote([p]);
    assert.equal(!!q,rank>=r&&tier>=t,[tool,rank,tier].join(' '));
    if(q)assert.equal(q.money,C.rights[tool].price);
    else reject(g,'build',[p]);
  }
}
{
  const g=Reign.start('new');
  assert(g.quote([plot('well',67,54)]));
  reject(g,'build',[plot('well',68,54)]);
  for(const side of [1,-1]){
    const p=plot('workshop',23*side);
    reject(g,'build',[{...p,w:1,d:1,ok:true}]);
    assert(g.quote([{...p,rotation:1}]));
    reject(g,'build',[plot('workshop',0,19*side,1)]);
    assert(g.quote([plot('workshop',0,19*side)]));
  }
  g.s.rank=4;g.s.city.tier=4;
  for(const x of [0,24,28,59])reject(g,'build',[plot('fort',x)]);
  for(const x of [29,58,-58])assert(g.quote([plot('fort',x)]));
  build(g,plot('fort',29));
  g.s.rank=0;
  reject(g,'build',[plot('erase',25,3)]);
  assert.equal(g.model.at(26,2).tool,'fort');
  g.s.rank=4;
  reject(g,'build',[plot('fort',40)]);
  build(g,plot('erase',25,3));
  assert.equal(g.s.buildings.fort,0);
}
{
  const g=Reign.start();
  const clinics=[plot('clinic',0),plot('clinic',4),plot('clinic',8)];
  reject(g,'build',clinics);
  reject(g,'build',[clinics[0],clinics[0]]);
  reject(g,'build',[clinics[0],plot('academy',6)]);
  reject(g,'build',[{...clinics[0],rotation:5}]);
  reject(g,'build',[{...clinics[0],x:.5}]);
  g.s.money=63;reject(g,'build',[clinics[0]]);
  g.s.money=127;reject(g,'build',clinics.slice(0,2));
  g.s.money=128;build(g,...clinics.slice(0,2));
  assert.equal(g.s.money,0);
  assert.equal(g.s.buildings.clinic,2);
  g.s.money=128;reject(g,'build',[clinics[2]]);
}
{
  const g=Reign.start('ruins');
  const capacity=E.capacity(g.s);
  build(g,plot('well'));build(g,plot('well',4));
  assert.equal(C.expansion(g.s).checks[2][1],1);
  reject(g,'city','extend1');
  build(g,...[10,11,12].map(x=>plot('road',x)));
  const prior=g.s.money;
  const hold=g.s.homes;
  g.s.homes=359;reject(g,'city','extend1');g.s.homes=hold;
  g.s.money=109;reject(g,'city','extend1');g.s.money=prior;
  reject(g,'city','extend2');
  act(g,'city','extend1');
  assert.equal(g.s.money,prior-110);
  assert.equal(g.s.ledger.at(-1).label,'扩城 · 县城');
  assert.equal(E.capacity(g.s),capacity+12);
  assert.equal(g.model.items().length,5);
  reject(g,'city','extend1');
  assert.deepEqual(shot(Reign.load(g.file())),shot(g));
  const invalid=JSON.parse(g.file());
  invalid.journal.push([0,'build',[{...plot('fort',35),ok:true}]]);
  assert.throws(()=>Reign.load(JSON.stringify(invalid)),/无法复原/);
}
const terrain=require('../scripts/city-terrain.cjs')();
const load=x=>Reign.load(JSON.stringify(x),terrain.kind);
for(const dir of ['reign','city']){
  const root=path.resolve(__dirname,'../docs',dir,'示例存档');
  const names=fs.readdirSync(root).filter(n=>n.endsWith('.json'));
  assert.equal(names.length,3);
  for(const name of names){
    const file=JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
    const g=load(file);
    assert.deepEqual(JSON.parse(g.file()),file);
    if(dir==='city'){
      const sample=ReignCitySamples.find(x=>name.endsWith(x.title+'.json'));
      assert.deepEqual(sample.game,file);
      assert(!g.s.review&&!g.s.ending);
    }else{
      assert.equal(g.s.city.tier,1);
      assert.equal(E.operations(g.s).total,0);
    }
  }
}
const [county,state,city]=ReignCitySamples.map(x=>load(x.game));
const free=CountyBuild.create(terrain.kind);
const book=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../docs/city/西郊新城-营造图.json'),'utf8'));
assert.equal(book.version,1);
assert(free.restore(book.buildings));
assert.deepEqual(free.items(),city.model.items());
assert.equal(county.s.rank,0);
assert.deepEqual(C.expansion(county.s).missing,[]);
const saved=county.file();
act(county,'city','extend2');
assert.equal(shot(Reign.load(county.file(),terrain.kind)),shot(county));
reject(county,'city','extend2');
assert.equal(state.s.rank,1);
assert.equal(city.s.rank,4);
assert.equal(city.s.city.tier,4);
assert.equal(C.expansion(city.s),null);
assert.equal(E.operations(city.s).active,15);
assert.equal(E.operations(city.s).paid,55);
assert.equal(city.s.city.extraHomes,98);
const before=shot(city);
for(const row of city.s.career.years){
  const old=ReignHistory.at(city,row.year,terrain.kind);
  assert(old.s.city.tier<=city.s.city.tier);
  assert.equal(shot(Reign.load(old.file(),terrain.kind)),shot(old));
}
assert.equal(shot(city),before);
assert.equal(ReignHistory.at(city,0,terrain.kind).s.city.tier,1);
for(const lock of ['review','ending']){
  const g=Reign.load(saved,terrain.kind);
  g.s[lock]=true;
  reject(g,'city','extend2');
  reject(g,'build',[plot('well',16,11)]);
}
console.log('城建通过 · 375 组职权/规模/建筑组合、旋转城界、旧墙外沿、拆除、定额、支银、六份实地档与历年回放');
