'use strict';
// 三份实地档和主线时序。特意在月中、月末、立契前后各取一个截面。
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const key of ['water','economy','career','affairs','city','frontier','households','private-works',
  'borough','tenure','employment','education','civic','reign','history'])require('../public/reign/'+key+'.js');
const terrain=require('../scripts/city-terrain.cjs')();
const source=fs.readFileSync(require.resolve('../public/reign/civic-samples.js'),'utf8');
const samples=JSON.parse(vm.runInNewContext(source+'\nJSON.stringify(ReignCivicSamples)'));
const load=file=>Reign.load(file,terrain.kind);
const read=(dir,name)=>fs.readFileSync(path.resolve(__dirname,'../docs',dir,name+'.json'),'utf8');
const take=n=>load(JSON.stringify(samples[n].game));
function act(g,module,id){
  assert(g.act(module,id),module+' '+JSON.stringify(id));
}
function denied(g,module,id){
  const before=JSON.stringify([g.file(),g.s,g.model.items()]);
  assert(!g.act(module,id));
  assert.equal(JSON.stringify([g.file(),g.s,g.model.items()]),before);
}
function match(g){
  const copy=load(g.file());
  assert.deepEqual(copy.s,g.s);
  assert.deepEqual(copy.model.items(),g.model.items());
  assert.equal(copy.file(),g.file());
  const {s}=g;
  assert.equal(s.living.people.length,Object.keys(s.employment.workers).length);
  assert.equal(s.living.people.length,Object.keys(s.education.children).length);
  for(const p of s.living.people){
    assert(s.employment.workers[p.id]);
    assert.equal(ReignEducation.child(s,p).id,p.id);
    assert(Number.isFinite(p.income)&&p.money>=0);
  }
}
assert.equal(samples.length,3);
for(const [i,entry] of samples.entries()){
  const g=take(i);
  assert.equal(g.file(),read('civic/民生存档','一二三'[i]+' · '+entry.title));
  assert.equal(g.advance(30,false).ran,30);match(g);
}
// 城建试局没有户籍，街坊试局已有户籍。立契的首个时间点都不应改写此前的账本。
for(const old of [read('city/示例存档','一 · 县令扩城'),read('households/街坊存档','二 · 街坊渐盛')]){
  const g=load(old),{s}=g;
  assert.equal(g.file(),old);
  const before=JSON.stringify([s.money,s.grain,s.ledger,s.homes,g.model.items()]);
  denied(g,'land','swap:-9:-8:1');
  act(g,'civic','open');
  assert.equal(JSON.stringify([s.money,s.grain,s.ledger,s.homes,g.model.items()]),before);
  denied(g,'civic','open');
  match(g);
}
// 主簿在第 77 日自行办结，新增的四户当天就应可查学籍、就业，不能拖到下一次月结。
{
  const g=Reign.govern('town','scholar',terrain.kind);
  act(g,'office','civil');
  g.advance(76,false);
  const n=g.s.homes;
  g.advance(1,false);
  assert.equal(g.s.homes,n+4);
  match(g);
}
// 真实换地、原址邻格建宅、委招和免学费。同一种办法重放时仍逐张地契核价。
{
  const g=take(0),s=g.s,f=s.families[69],cash=Math.round(f.money*100);
  act(g,'land','swap:-9:-8:1');
  assert.equal(s.money,314);
  const item={...g.model.plan('house',-11,-8),method:'talk'};
  const q=g.quote([item]);
  assert.equal(q.land.count,6);assert.equal(q.money,63);
  denied(g,'build',[item,item]);
  act(g,'build',q.items);
  assert.equal(s.money,251);
  assert.equal(Math.round(f.money*100),cash+1900);
  assert.equal(s.tenure.paid,19);
  act(g,'employment','find:121');
  act(g,'education','policy:free');
  act(g,'education','enroll:121:basic');
  act(g,'education','delegate:basic');
  assert(g.s.education.schools[0].auto);
  assert.equal(g.advance(26).ran,26);
  const e=s.education;
  assert.equal(e.last.studied,3);
  assert.equal(e.reserve,52);
  assert.equal(e.children[121].progress.book,2);
  assert.equal(e.children[121].cost,26);
  assert.equal(e.spent*100,e.reserve+e.aid);
  const id=e.schools[0].ids.at(-1);
  act(g,'education','leave:'+id);
  g.advance(30,false);
  assert.equal(e.children[id].school,'');
  assert.equal(e.schools[0].ids.length,4);
  act(g,'education','delegate:basic');
  g.advance(30,false);
  assert.equal(e.schools[0].ids.length,4);match(g);
}
// 补助只发给拆除当日的租户，原址每户一次。产权转让和安置不混账。
{
  const g=take(0),{s}=g;
  const h=ReignBorough.house(s,-10,-3),ids=h.ids.slice();
  const people=ids.map(id=>s.living.people.find(p=>p.id===id)),before=people.map(p=>Math.round(p.money*100));
  const erase=g.model.plan('erase',h.x,h.z),q=g.quote([erase]),cash=s.money;
  assert.equal(q.money,2*ids.length);
  act(g,'build',q.items);
  assert.equal(s.money,cash-2*ids.length);
  assert.equal(s.civic.paid,2*ids.length);
  assert.equal(s.tenure.paid,0);
  assert.deepEqual(people.map(p=>Math.round(p.money*100)),before.map(n=>n+200));
  assert(people.every(p=>p.address!=='-10,-3'));
  denied(g,'build',q.items);match(g);
}
{
  const g=take(1);
  assert.equal(g.advance(4).ran,4);
  assert.deepEqual([201,404,407].map(id=>g.s.education.children[id].qualification),['工匠','文书','入仕']);
  const {s}=take(2),p=s.living.people.find(v=>v.id===121);
  assert.equal(s.education.children[121].score,94);
  assert.equal(ReignEmployment.detail(s,p).education,48);
  assert.equal(ReignEmployment.job(s,p).tool,'academy');
}
console.log('民生整局通过 · 旧档立契、三份试局、主簿月中安置、补款、委招、退学、安置支银、出师与入仕增收');
