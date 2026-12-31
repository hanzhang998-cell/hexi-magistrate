'use strict';

// 与页面相同，任职模型外另有一张显示地籍，必须能接收完整重放的建设结果。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {start,load,terrain}=require('../scripts/domain-engine.cjs');
require('../public/county/map-layers.js');
const layers=countyMapLayers;
const cfg={biome:'foothill',size:'standard',seed:1731,walled:true};
const old=start('town','scholar',{mapVersion:3,...cfg});
const fresh=start('town','scholar',{mapVersion:3,...cfg,ink:true});
const display=CountyBuild.create(terrain.kind);

function compare(g){
  const {s,ground}=g;
  if(s.map)terrain.setCountyMap(s.mapLayout,s.plan.cleared);
  else terrain.setFrontier(s.frontier);
  const {x,z}=terrain.bounds;
  for(let i=-x;i<=x;i++)for(let j=-z;j<=z;j++){
    if(ground(i,j)!==terrain.kind(i,j))assert.fail('显示地籍与营造不一致 '+i+','+j);
  }
  assert(display.restore(g.model.items()),'读档恢复自建物');
  assert.deepEqual(display.items(),g.model.items());
}

compare(old);
const getWater=()=>layers.compute('water',null,display,terrain.kind,terrain.bounds);
const oldWater=getWater();
const before=terrain.revision;
assert.equal(terrain.setCountyMap(old.s.mapLayout),false);
compare(fresh);
assert.notEqual(getWater(),oldWater,'同图号两代底图不能共用图层缓存');
assert.equal(terrain.revision,before+1);
assert.equal(terrain.countyMap.config.ink,true);
assert.notEqual(terrain.setCountyMap(cfg),false,'同种子不同布局必须刷新');
assert.equal(terrain.countyMap.config.ink,undefined);
compare(fresh);
const {s}=fresh,layout=s.mapLayout;
const [a,b]=layout.marks.filter(m=>m.id&&m.kind==='tree'&&layout.at(m.x,m.z)===m);
assert(fresh.act('plan','clear:'+a.id));
compare(fresh);
assert.equal(terrain.at(a.x,a.z),undefined);
assert.equal(layout.at(a.x,a.z).id,a.id,'不能污染历史底图');
assert.equal(terrain.baseCountyMap.at(a.x,a.z).id,a.id,'实景切回早年须能重绘已清障地物');
assert(!terrain.parts.some(m=>m.id===a.id));
assert(!terrain.countyMap.index()(a.x,a.z));
assert(terrain.setCountyMap(layout,[b.id]),'清除数量相同，地物编号不同');
assert.equal(terrain.at(a.x,a.z).id,a.id);
assert.equal(terrain.kind(b.x,b.z),null);
assert(fresh.act('plan','clear:'+b.id));
assert(fresh.act('build',[{tool:'road',x:a.x,z:a.z,rotation:0}]),'清树后在原地铺路');
compare(fresh);
assert.equal(terrain.setCountyMap(layout,[b.id,a.id,a.id]),false,'同一清障集合不重复换图');
const raw=fresh.file(),again=load(raw);
assert.equal(JSON.parse(raw).map.ink,true);
assert.equal(again.file(),raw);
compare(again);
assert.equal(display.at(a.x,a.z).tool,'road','清障后营造须能在显示图重放');
compare(old);
compare(start('ruins','scholar',{site:0,seed:1731}));
compare(start());
assert.equal(terrain.kind(0,20),'gate');
assert.equal(terrain.baseCountyMap,null);
console.log('任职显示地籍逐格一致，覆盖经典、聚落、两代同号县图、清障与读档。');

// 自由营造的导入本身也是一次可撤销操作，不能遗留另一张图上的划区或建筑。
const localStorage={getItem(){return this.last},setItem(k,v){this.last=v}};
const context=vm.createContext({CountyBuild,CountyMap,localStorage});
vm.runInContext(fs.readFileSync(require.resolve('../public/county/world.js'),'utf8'),context);
const work=context.countyWorks(terrain);
assert(work.commit([work.model.plan('house',16,11)]));
const classic=work.file();
const template=map=>JSON.stringify({version:3,map,zones:{'8,7':'residential'},buildings:[]});
const common=template(cfg),ink=template({...cfg,ink:true});
assert(work.load(common));assert.equal(work.file(),common);
assert(work.load(ink));assert.equal(work.file(),ink);
const invalid=[{tool:'house',x:1000,z:1000,rotation:0}];
for(const sample of [
  {version:1,buildings:invalid},
  {version:3,map:cfg,buildings:invalid},
  {version:3,map:{...cfg,seed:0},buildings:[]}
]){
  assert.equal(work.load(JSON.stringify(sample)),false);
  assert.equal(work.file(),ink);assert.equal(terrain.kind.mapLayout.config.ink,true);
  assert.equal(localStorage.last,ink);
}
work.setZones({'3,4':'industry'});
assert.equal(work.zones()['3,4'],'industry');
for(const [redo,saved] of [[false,ink],[false,common],[false,classic],[true,common],[true,ink]]){
  assert(work.history(redo));
  assert.equal(work.file(),saved);
  assert.equal(localStorage.last,saved);
}
assert(work.load(classic));assert.equal(terrain.isV3,false);
assert(work.history(false));assert.equal(work.file(),ink);
assert.equal(context.countyWorks(terrain).file(),ink);
const silk=fs.readFileSync(require.resolve('../docs/map/丝路山麓-营造图.json'),'utf8').trim();
assert(work.load(silk));assert.equal(work.model.items().length,121);
assert.equal(work.file(),silk);
assert(work.history(false));assert.equal(work.file(),ink);
console.log('自由营造读档、撤销、重做、划区、错误图册回退及刷新通过。');

// 使用真实工契和课籍。户主本人接散活，另两人签雇，先送次子女再送主学童。
const state=old.s;
for(const id of ['open','town:found','town:family','town:policy:pause'])assert(old.act('society',id));
const layer=key=>layers.compute(key,state,old.model,old.ground,state.map.bounds);
const person=mid=>layers.buildContext({kind:'person',person:{id:121,mid}},state,old.model,old.ground);
const jobLayer=layer('employment'),schoolLayer=layer('education');
assert.equal(layer('employment'),jobLayer);
assert(old.act('employment','find:121.2'));
assert(old.act('employment','find:121.3'));
assert(old.act('education','enroll:121.5:basic'));
assert.equal(state.day,1);
assert.notEqual(layer('employment').summary,jobLayer.summary);
assert.notEqual(layer('education').summary,schoolLayer.summary);
assert.equal(layer('education'),layer('education'));
old.advance(30,false);
const p=state.living.people.find(v=>v.id===121);
const adults=ReignEmployment.members(state,p);
const card=person();
const rows=Object.fromEntries(card.rows);
const cash=n=>(n/100).toFixed(2)+' 两';
assert.equal(rows['家银 / 月入'],cash(p.money*100)+' / '+cash(p.income*100));
assert.equal(rows['全户工钱'],cash(ReignEmployment.wage(state,p))+' · 2 人签工');
for(const a of adults){
  const place=ReignEmployment.job(state,a)?.name||'散工';
  assert.equal(rows[a.name],place+' · '+cash(ReignEmployment.wage(state,a)));
}
assert.equal(card.actions.find(v=>v.id==='job').cmd,'assign:121.2');
const worker=layers.buildContext({kind:'person',person:{id:'121.3'}},state,old.model,old.ground);
assert.equal(worker.actions.find(v=>v.id==='job').cmd,'assign:121.3');
assert.equal(card.actions.find(v=>v.id==='school').cmd,'enroll:121.5');
assert.match(rows['子弟学业'],/^1 人在读/);
assert(old.act('education','enroll:121:basic'));
const two=person(5);
assert.equal(two.actions.find(v=>v.id==='school').cmd,'enroll:121.5');
assert.match(Object.fromEntries(two.rows)['子弟学业'],/^2 人在读/);
for(const c of ReignEducation.members(state,p).filter(c=>c.school)){
  assert(layers.renderContextHtml(two).includes(c.name));
}
const farm=layers.buildContext({kind:'person',person:{id:1}},state,old.model,old.ground);
assert(farm.actions.some(a=>a.nav==='domains:villages'));
assert(!farm.actions.some(a=>a.nav==='education'||a.nav==='employment'));
console.log('同日签工、报名即时刷新，卷签分户分人显示工钱与学籍，直达个人工学名册。');

for(const family of fresh.s.families){
  const ctx=layers.buildContext({kind:'person',person:{id:family.id}},fresh.s,fresh.model,fresh.ground);
  const relief=ctx.actions.find(a=>a.id==='relief');
  assert.equal(relief.cmd,fresh.s.villages.rows[family.id-1].sick?'clinic':'aid:'+family.area);
}
