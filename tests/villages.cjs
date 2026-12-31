'use strict';
// 在任职入口签发政令。地图、田籍、民间营造及其他各曹均走真实日历。
const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const id of ['water','economy','career','affairs','city','frontier','households','private-works','borough',
  'tenure','employment','education','civic','villages','watershed','industry','justice','regions','border','domains','reign','history'])
  require('../public/reign/'+id+'.js');
const terrain=require('../scripts/city-terrain.cjs')();
const R=Reign;
const start=(scenario='town')=>R.campaign(scenario,'scholar',terrain.kind,
  ReignFrontier.starts(scenario)?{site:0,seed:1731}:null);
const act=(g,module,id)=>assert(g.act(module,id),[g.s.turn,module,JSON.stringify(id)].join(' '));
const build=(g,t,x,z)=>act(g,'build',[g.model.plan(t,x,z)]);
const skip=(g,n)=>assert.equal(g.advance(n,false).ran,n);
function same(g){
  const copy=R.load(g.file(),terrain.kind);
  assert.deepEqual(copy.s,g.s);
  assert.deepEqual(copy.model.items(),g.model.items());
  assert.equal(copy.file(),g.file());
  return copy;
}
function denied(g,subject,id){
  const snapshot=()=>JSON.stringify([g.file(),g.s,g.model.items()]);
  const before=snapshot();
  assert(!g.act(subject,id),id);assert.equal(snapshot(),before);
}
const V=ReignVillages;
const issue=(g,id)=>act(g,'villages',id);
function verify(s){
  const v=s.villages,ids=new Set(s.living.people.map(p=>p.id));
  assert.equal(v.rows.length,120);
  assert.equal(ReignEconomy.register(s).length,17);
  for(const f of s.families){
    const r=v.rows[f.id-1];
    assert(r.address&&r.child&&r.helper&&r.id===f.id&&!ids.has(r.id));
    ids.add(r.id);
    assert(f.money>=0&&f.grain>=0&&r.extra>=0);
  }
  assert.equal(ids.size,s.homes);
  assert.equal(v.spent*100,v.aid+v.reserve);
}

// 老档立契前后都不会重算既有收成、住户或旧财产。
{
  const g=R.govern('town','scholar',terrain.kind);
  skip(g,150);assert(!g.s.villages);
  const book=JSON.stringify(g.s.families);
  act(g,'domains','open:normal');
  assert.equal(JSON.stringify(g.s.families),book);
  verify(g.s);same(g);
}
{
  const g=start(),s=g.s,f=s.families[0],r=s.villages.rows[0],count=s.homes;
  verify(s);
  assert.equal(g.ground(r.address.x,r.address.z),'house');
  issue(g,'study:1');issue(g,'hire:1');issue(g,'leave:1');
  for(const id of ['hire:1','study:1','study:999','move:1:no','move:01:city','reclaim:1','leave:1:oops'])
    denied(g,'villages',id);
  skip(g,30);
  assert(r.studied&&r.tuition&&r.wage&&r.leave);
  const personal=[f.grain,f.money,r.studied,r.school,r.work,s.homes];
  issue(g,'move:1:city');
  assert(r.fallow&&V.factor(s,f)===0);
  assert.deepEqual([f.grain,f.money,r.studied,r.school,r.work,s.homes],personal);
  assert(V.lesson(s,r,r.school).lost>6);
  denied(g,'villages','reclaim:1');
  issue(g,'move:1:willow');issue(g,'reclaim:1');
  assert(V.factor(s,f)>0&&r.history.length>=5);
  assert.equal(s.homes,personal[5]);assert(s.homes>=count-5);
  skip(g,150);assert(r.learned);assert.equal(r.studied,12);
  verify(s);same(g);
}
{
  const g=start('ruins'),s=g.s;
  const before=s.homes;
  denied(g,'villages','plant');
  build(g,'farm',-40,10);build(g,'road',-40,12);
  issue(g,'plant');issue(g,'move:2:camp');
  assert.equal(s.villages.rows[1].home,'camp');
  build(g,'erase',-40,10);
  assert(!s.villages.homes.camp);
  assert.equal(s.villages.rows[1].home,'willow');
  assert.equal(s.homes,before);
  issue(g,'reclaim:2');same(g);
}

// 同一田契按价征地会减田，换地则保留等面积。钱只由原地契模块支付一次。
{
  const g=start(),s=g.s;
  const c=ReignTenure.cell(s,-31,-16),f=s.families[c.id-1],r=s.villages.rows[c.id-1];
  const area=r.extra,price=f.money;
  act(g,'land','swap:-31:-16:1');
  assert.equal(r.extra,area);
  act(g,'land','fair:-31:-15:1');
  assert.equal(r.extra,area-1);
  assert(V.factor(s,f)<1);
  assert.equal(Math.round((f.money-price)*100),100*ReignTenure.received(s,f.id));
  same(g);
}

// 西郊乡学通学路线在铺路后缩短，政策减免只核销夜课实付学费。
{
  const g=start(),s=g.s;
  build(g,'school',-29,10);
  const {id}=s.villages.schools[0],r=s.villages.rows[42];
  assert(V.lesson(s,r,id).reason);
  skip(g,30);
  const first=V.lesson(s,r,id);
  assert(!first.reason);
  const road=[3,4,5,6,7].map(z=>g.model.plan('road',-29,z));
  act(g,'build',road);
  assert(V.lesson(s,r,id).length<first.length);
  act(g,'education','policy:free');
  issue(g,'study:43:'+id);
  issue(g,'hire:43');issue(g,'migration');
  skip(g,30);
  assert.equal(r.studied,2);
  assert.equal(s.villages.aid,12);
  skip(g,30);
  assert.equal(r.home,'city');
  assert.equal(r.school,id);
  assert(r.work);
  const old=start();
  issue(old,'hire:43');issue(old,'migration');skip(old,90);
  assert.equal(old.s.villages.rows[42].home,'spring');
  verify(s);same(g);
}
// 农忙前两家完全相同，准假后按日计产，停发当旬短工工资。
{
  const g=start();
  issue(g,'hire:1');skip(g,120);
  const working=same(g);
  issue(g,'leave:1');
  skip(g,20);skip(working,20);
  assert(g.s.families[0].growth>working.s.families[0].growth);
  assert.equal(g.s.villages.rows[0].wage,0);
  assert(working.s.villages.rows[0].wage>0);
}
{
  const g=start(),s=g.s;
  issue(g,'hire:1');issue(g,'migration');
  skip(g,90);
  assert.equal(s.villages.rows[0].home,'city');
  assert.equal(s.villages.moves,1);
  verify(s);same(g);
}
console.log('城乡家计通过 · 120 户、17 田、实名三人分工、换地与附田、跨村求学、迁居复耕、新屯撤并及整局重演');
