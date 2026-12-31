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
const W=ReignWatershed;
const order=(g,id)=>act(g,'watershed',id);
function verify(s){
  const w=s.watershed;
  assert(s.irrigated>=0&&s.irrigated<=120);
  assert.equal(s.irrigated,w.intake+w.branch+w.pumped);
  assert.equal(s.irrigated,s.families.filter(f=>f.water).length);
  assert.equal(s.irrigated,ReignEconomy.register(s).reduce((n,p)=>n+p.water,0));
  for(const [area,n] of Object.entries(s.fields))assert.equal(n,s.families.filter(f=>f.area===area&&f.water).length);
  assert.equal(w.dispatched,w.arrived+(w.delivery?.ids.length||0));
  assert.equal(w.sick,s.villages.rows.filter(r=>r.sick).length);
  assert.equal(w.sheltered,s.villages.rows.filter(r=>r.displaced).length);
  assert.equal(s.output,s.families.reduce((n,f)=>n+f.harvest,0));
  assert(s.money>=0&&s.grain>=0&&w.groundwater>=0);
}

// 实际沿祁连河东岸画九格渠到柳湾第二田。孤渠、断口、桥下通水与闸令分别核对。
{
  const g=start(),s=g.s,w=s.watershed;
  const canal=Array.from({length:9},(_,i)=>g.model.plan('canal',38+i,45));
  assert.equal(g.ground(37,45),'river');assert.equal(g.ground(47,45),'field');
  const cash=s.money;
  act(g,'build',canal.slice(1));
  assert.equal(w.network.connected,0);assert.equal(s.irrigated,38);
  act(g,'build',[canal[0]]);
  assert.equal(s.money,cash-54);
  assert.deepEqual(w.network.fields,[2]);assert.equal(w.network.connected,9);
  assert.equal(s.irrigated,40);assert.equal(ReignEconomy.register(s)[1].water,2);
  build(g,'bridge',43,45);assert.equal(w.branch,2);
  order(g,'gate:willow:off');assert.equal(s.irrigated,38);
  denied(g,'watershed','gate:willow:off');
  order(g,'gate:willow:on');assert.equal(s.irrigated,40);
  build(g,'erase',43,45);assert.equal(s.irrigated,40);
  build(g,'erase',43,45);assert.equal(s.irrigated,38);
  assert.equal(w.network.connected,5);
  build(g,'canal',43,45);assert.equal(s.irrigated,40);
  order(g,'draw:1');assert.equal(w.pumped,2);
  assert.equal(w.groundwater,32);assert.equal(s.irrigated,42);
  denied(g,'watershed','draw:3');
  verify(s);
  skip(g,9);assert.equal(w.pumped,0);assert.equal(s.irrigated,40);
  order(g,'priority:5');assert.equal(ReignEconomy.register(s)[4].water,5);
  order(g,'priority:5');assert.equal(ReignEconomy.register(s)[4].water,0);
  verify(s);same(g);
}

// 预拨救济、在途读档、签收和秋粮归还不能重复记粮。
{
  const g=start(),s=g.s,w=s.watershed,grain=s.grain;
  order(g,'loan:bridge');
  const list=w.delivery.ids;
  assert.equal(grain-s.grain,list.length);
  denied(g,'watershed','aid:willow');
  skip(g,3);assert.equal(w.arrived,0);
  const copy=same(g);
  skip(g,2);skip(copy,2);
  assert.deepEqual(copy.s,s);
  assert.equal(w.arrived,list.length);
  for(const id of list)assert.equal(s.villages.rows[id-1].debt,1);
  order(g,'bank');
  skip(g,146);
  assert.equal(w.paidBack+list.reduce((n,id)=>n+s.villages.rows[id-1].debt,0),list.length);
  assert(w.paidBack>0);
  verify(s);same(g);
}

// 对照春旱、播种和整盐。逐日与快进的收成、账目和库存一致。
{
  const a=start('drought'),b=start('drought'),c=start('drought');
  assert.equal(a.s.year,2);assert.equal(a.s.watershed.weather,'dry');
  assert.equal(a.s.irrigated,30);
  for(const g of [a,b]){
    order(g,'crop:1:millet');order(g,'dredge:1');
    denied(g,'watershed','crop:1:bean');denied(g,'watershed','dredge:1');
  }
  skip(a,150);for(let i=0;i<150;i++)skip(b,1);skip(c,150);
  assert.deepEqual(a.s,b.s);
  assert(a.s.families[0].harvest>c.s.families[0].harvest);
  assert(a.s.watershed.fields[0].salt<c.s.watershed.fields[0].salt);
  order(a,'crop:1:bean');
  skip(a,120);
  assert(a.s.watershed.fields[0].soil>=90);
  verify(a.s);same(a);
}

// 早报与疏堤、退水返耕、医馆容量和未安置户困境，使用同一日期与地势。
{
  const exposed=start(),levee=start(),treated=start();
  order(levee,'bank');
  build(treated,'clinic',-29,10);
  for(const g of [exposed,levee,treated])skip(g,123);
  const a=exposed.s.watershed,b=levee.s.watershed,c=treated.s.watershed;
  assert.equal(a.weather,'flood');assert.equal(a.flood,8);
  assert.equal(b.flood,0);assert.equal(a.sheltered,8);
  denied(exposed,'watershed','return');
  for(const g of [exposed,levee,treated])skip(g,27);
  assert(levee.s.output>exposed.s.output);
  order(treated,'return');assert.equal(c.sheltered,0);
  denied(treated,'watershed','return');
  if(a.regions.bridge.request){
    const pressure=a.regions.bridge.pressure;
    order(exposed,'hear:bridge');assert(a.regions.bridge.pressure<pressure);
    denied(exposed,'watershed','hear:bridge');
  }
  for(const g of [exposed,treated])skip(g,21);
  assert.equal(a.weather,'plague');assert(a.sick>c.sick);
  order(treated,'clinic');assert.equal(c.health.treated,6);assert.equal(c.sick,0);
  denied(treated,'watershed','clinic');
  skip(exposed,22);skip(treated,22);
  assert.equal(a.health.lost,1);assert.equal(c.health.lost,0);
  order(exposed,'kin');denied(exposed,'watershed','kin');
  order(exposed,'return');
  verify(exposed.s);verify(treated.s);same(exposed);
}

// 料票调查不能把旱情、关闸误判成侵吞。旧水案追缴仍走同一笔款。
for(const corrupt of [false,true]){
  const g=start(),s=g.s;
  if(corrupt)for(const id of ['edit','corrupt','back'])act(g,'water',id);
  act(g,'water','seal');skip(g,20);
  order(g,'gate:willow:off');
  assert(!s.water.audit);
  order(g,'inspect:1');
  assert(s.water.audit);assert.equal(s.water.missing>0,corrupt);
  denied(g,'watershed','inspect:1');
  if(corrupt){
    const cash=s.money;
    act(g,'water','recover');
    assert.equal(s.money,cash+s.water.missing);
    denied(g,'water','recover');
    act(g,'water','patch');
  }
  verify(s);same(g);
}
{
  const g=start();
  skip(g,250);
  assert.equal(g.s.watershed.weather,'frost');
  skip(g,110);
  act(g,'career','confirm');
  if(g.s.review.stage==='invite')act(g,'career','stay');
  const prior=g.file();
  act(g,'career','next');
  assert.equal(g.s.watershed.weather,'dry');
  assert.equal(g.s.year,2);
  assert.equal(g.s.watershed.year,2);
  assert.equal(ReignHistory.at(g,1,terrain.kind).file(),prior);
  verify(g.s);same(g);
}
console.log('水土灾荒通过 · 真实渠段、桥下过水、分闸、旱涝疫病、盐碱轮作、救济赈贷、核查追缴与读档');
