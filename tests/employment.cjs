'use strict';

const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['frontier','economy','households','employment','education'])require('../public/reign/'+name+'.js');
const E=ReignEmployment;

function fixture(n,ground=()=>null,initial=[]){
  const model=CountyBuild.create(ground);
  const s={turn:1,day:1,year:1,money:700,homes:120+n,order:70,buildings:{},fields:{willow:0,bridge:0,other:38}};
  ReignEconomy.init(s);
  s.price=1;
  for(const coords of initial)assert(model.apply(model.plan(...coords)));
  ReignHomes.init(s,model,ground);
  E.init(s,model,ground);
  ReignEducation.init(s,model,ground);
  const e=s.employment,people=s.living.people;
  const site=(x,z)=>e.sites.find(h=>h.x===x&&h.z===z);
  function check(){
    assert.equal(Object.keys(e.workers).length,s.living.people.length);
    const ids=e.sites.flatMap(h=>h.ids);
    assert.equal(ids.length,e.employed);
    assert.equal(new Set(ids).size,e.employed);
    assert.equal(e.slots,e.sites.reduce((a,h)=>a+(h.open?h.capacity:0),0));
    for(const h of e.sites){
      assert(h.ids.length<=(h.open?h.capacity:0));
      for(const id of h.ids){
        const p=s.living.people.find(v=>v.id===id);
        assert.equal(E.job(s,p),h);
        assert(e.workers[id].distance>=0&&e.workers[id].distance<=E.limit);
      }
    }
    for(const p of s.living.people){
      assert.equal(!!E.job(s,p),ids.includes(p.id));
      assert(Number.isInteger(E.wage(s,p))&&E.wage(s,p)>0);
    }
  }
  function sync(){
    ReignHomes.sync(s,model,ground);
    E.sync(s,model,ground);
    ReignEducation.sync(s,model,ground);
    check();
  }
  function build(...coords){
    assert(model.apply(model.plan(...coords)),coords.join(' '));
    sync();
  }
  function act(cmd){
    assert(E.act(s,model,ground,cmd),cmd);
    check();
  }
  function deny(cmd){
    const before=JSON.stringify(s);
    assert.equal(E.act(s,model,ground,cmd),false);
    assert.equal(JSON.stringify(s),before);
  }
  function month(m){
    s.day=(m-1)%12*30+30;s.year=Math.ceil(m/12);s.turn=m*30;
    assert(E.month(s,model,ground));
    const before=JSON.stringify(e);
    assert.equal(E.month(s,model,ground),false);
    assert.equal(JSON.stringify(e),before);
    ReignEducation.month(s,model,ground);
    ReignHomes.month(s,model,ground);
    sync();
  }
  check();
  return {s,e,model,ground,people,site,act,deny,sync,build,month};
}

// 新宅到东市隔河。架桥才可应募，铺路节省步程，撤桥即解约。
{
  const t=fixture(1,x=>x===4?'river':null,[['house',0,0],['shop',10,0]]);
  const {s,e,people:[p]}=t;
  assert.equal(p.address,'0,0');
  assert.equal(E.distance(s,p,10,0,5,3),-1);
  assert.equal(E.wage(s,p),p.wage-10);
  t.deny('hire:121:10:0');
  t.build('bridge',4,0);
  t.act('find:121');
  assert.equal(e.workers[121].distance,11);
  assert.equal(E.job(s,p).tool,'shop');
  const old=E.wage(s,p);
  for(const x of [2,3,5,6,7])t.build('road',x,0);
  assert.equal(e.workers[121].distance,6);
  assert.equal(E.distance(s,p,10,0,5,3),6);
  assert.equal(E.wage(s,p),old+3);
  const cash=p.money;
  t.act('train:121:药工');
  assert.equal(p.money,(Math.round(cash*100)-30)/100);
  assert.equal(E.wage(s,p),old+3-12);
  t.deny('train:121:织工');
  s.order=39;
  assert.equal(E.wage(s,p),old+3-12-30);
  const wage=E.wage(s,p);
  t.month(1);
  assert.equal(p.income,wage/100);
  t.build('erase',4,0);
  assert.equal(e.employed,0);
  assert.equal(e.workers[121].reason,'路断或过远');
  assert.equal(t.site(10,0).ids.length,0);
  t.deny('quit:121');
}

// 人口迁入、搬家和迁出后的岗位与户号都须重查。
{
  const t=fixture(1,()=>null,[['house',0,0],['shop',10,0]]);
  const {s,e,model,ground,people:[p]}=t;
  assert.equal(E.job(s,p).key,'10,0');
  t.build('house',-30,0);
  assert(ReignHomes.act(s,model,ground,'move:121:-30:0'));
  t.sync();
  assert.equal(E.job(s,p),null);
  assert.equal(E.distance(s,p,10,0,5,3),-1);
  t.build('farm',-36,0);
  t.act('hire:121:-36:0');
  assert.equal(E.job(s,p).tool,'farm');
  t.build('erase',-36,0);
  assert.equal(e.workers[121].reason,'原工场拆除');
  s.homes--;t.sync();
  assert.equal(e.workers[121],undefined);
  s.homes++;t.sync();
  assert(e.workers[122]);
  t.deny('find:121');
}

// 开市和经费约束岗位。只有最先建成且拨到运维款的工坊可以雇工。
{
  const t=fixture(40);
  t.build('workshop',3,0);
  t.build('workshop',-3,0);
  assert.equal(t.e.slots,0);
  t.s.market.services={byKind:{workshop:1}};
  t.sync();
  assert(t.site(3,0).open&&!t.site(-3,0).open);
  t.act('hire:121:3:0');
  t.s.market.services.byKind.workshop=0;
  t.sync();
  assert.equal(t.e.workers[121].reason,'停运解约');
  t.build('shop',3,5);
  t.act('find:121');
  t.s.market.open=false;
  t.sync();
  assert.equal(t.e.employed,0);
  assert(!t.site(3,5).open);
  t.deny('hire:121:3:5');
}

// 政策改变录用次序。近邻看脚程，薄产看现银，专长看本行与学成。
function hiring(policy){
  const t=fixture(40);
  t.build('shop',0,0);
  if(policy!=='near')t.act('policy:'+policy);
  t.month(1);
  const ids=t.site(0,0).ids;
  assert.equal(ids.length,5);
  t.deny('find:'+ids[0]);
  const id=t.people.find(p=>!ids.includes(p.id)).id;
  t.deny('hire:'+id+':0:0');
  return {t,ids};
}
const near=hiring('near'),poor=hiring('poor'),skill=hiring('skill');
assert.notDeepEqual(near.ids,poor.ids);
assert.notDeepEqual(near.ids,skill.ids);
assert(skill.ids.every(id=>skill.t.site(0,0).jobs.includes(skill.t.people.find(p=>p.id===id).job)));
assert.deepEqual(poor.ids,[...poor.t.people].sort((a,b)=>((a.id*79)%450)-((b.id*79)%450)).slice(0,5).map(p=>p.id).sort((a,b)=>a-b));
{
  const {t,ids}=near;
  const id=ids[0];
  t.act('quit:'+id);
  for(const cmd of ['hire:'+id+':0:0:0','hire:'+id+':00:0','find:120','train:'+id+':县令','policy:__proto__','policy:near',null])t.deny(cmd);
  t.act('find:'+id);
  t.build('shop',10,0);
  t.act('hire:'+id+':10:0');
  assert(!t.site(0,0).ids.includes(id));
  assert(t.site(10,0).ids.includes(id));
  t.s.review={stage:'draft'};
  t.deny('quit:'+id);
  t.deny('policy:poor');
}

// 学成按次月加薪，与治安、散工和误工分别核算。
{
  const t=fixture(1),p=t.people[0];
  const {s,model,ground}=t;
  assert(ReignEducation.act(s,model,ground,'enroll:121:basic'));
  for(let i=1;i<=6;i++)t.month(i);
  const c=ReignEducation.child(s,p);
  assert(c.qualification&&c.raise>0);
  assert.equal(E.detail(s,p).education,0);
  assert.equal(p.income,(E.wage(s,p)-c.cost)/100);
  t.month(7);
  assert.equal(E.detail(s,p).education,c.raise);
  assert.equal(p.income,(p.wage-10+c.raise)/100);
}

// 以真实地籍验证城市与开荒的原生岗位，重复同步不会叠加雇约，逐月重跑结果相同。
const terrain=require('../scripts/city-terrain.cjs')();
function replay(ground){
  const t=fixture(269,ground),{s,e}=t;
  assert(e.employed>0&&e.employed<e.slots);
  const before=JSON.stringify(e);
  t.sync();
  assert.equal(JSON.stringify(e),before);
  for(const h of e.sites)assert.equal(ground(h.x,h.z),h.tool);
  const p=t.people.find(v=>!E.job(s,v)&&E.offers(s,v).length);
  t.act('find:'+p.id);
  t.act('quit:'+p.id);
  t.month(1);
  assert.equal(E.job(s,p),null);
  for(let i=2;i<=15;i++)t.month(i);
  return JSON.stringify([s.living,s.employment]);
}
const river=()=>ReignFrontier.ground(ReignFrontier.init('ruins',{site:0,seed:1731}),terrain.kind);
assert.equal(replay(terrain.kind),replay(terrain.kind));
assert.equal(replay(river()),replay(river()));
console.log('就业通过。核对真实场所、岗位上限、择业与解约、桥路通勤、改行、月薪、停运和跨年回放。');
