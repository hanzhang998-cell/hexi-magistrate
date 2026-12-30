'use strict';

const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
require('../public/reign/frontier.js');
require('../public/reign/economy.js');
require('../public/reign/households.js');
const H=ReignHomes;
const address=h=>h.x+','+h.z;
function fixture({homes=389,base=460,frontier=false,ground=()=>null}={}){
  const s={homes,money:700,year:1,day:1,turn:1,order:70,trust:70,city:{extraHomes:0},
    privateWorks:{cash:0,rent:0,lots:[]},buildings:{},fields:{willow:0,bridge:0,other:38}};
  if(frontier){
    s.frontier=ReignFrontier.init('ruins',{site:0,seed:1731});
    ground=ReignFrontier.ground(s.frontier,ground);
  }
  ReignEconomy.init(s);
  s.market.housing=base;
  s.price=1;
  const model=CountyBuild.create(ground),messages=[],log=m=>messages.push(m);
  const fieldBook=structuredClone(s.families);
  H.init(s,model,ground);
  const l=s.living;
  function check(){
    assert.equal(l.people.length+fieldBook.length,s.homes);
    assert.deepEqual(s.families,fieldBook);
    assert.equal(l.old,fieldBook.length+l.people.filter(p=>p.address==='old').length);
    assert(l.old<=l.base);
    assert.equal(l.base,base+s.city.extraHomes);
    assert.equal(H.capacity(s),l.base+l.houses.reduce((a,h)=>a+h.capacity,0));
    const taken=new Set();
    for(const h of l.houses){
      assert(h.ids.length<=h.capacity);
      assert.equal(model.at(h.x,h.z).tool,'house');
      for(const id of h.ids){
        assert(!taken.has(id));
        taken.add(id);
        assert.equal(person(id).address,address(h));
      }
    }
    assert.equal(l.houses.length,model.items().filter(p=>p.tool==='house').length);
    for(const id of l.waiting)assert.equal(person(id).address,'waiting');
    assert.equal(l.old+l.waiting.length+taken.size,s.homes);
    assert.equal(new Set([...s.families,...l.people].map(p=>p.id)).size,s.homes);
    assert(l.people.every(p=>p.name&&p.job&&p.money>=0&&p.income>0&&p.reason));
  }
  const person=id=>l.people.find(p=>p.id===id);
  const sync=cause=>{H.sync(s,model,ground,log,cause);check()};
  const snapshot=()=>JSON.stringify({s,items:model.items(),messages});
  function act(id){
    assert.equal(H.reason(s,id),'',id);
    assert(H.act(s,model,ground,id,log));
    check();
  }
  function deny(id){
    const before=snapshot();
    assert(H.reason(s,id));
    assert.equal(H.act(s,model,ground,id,log),false);
    assert.equal(snapshot(),before,id);
  }
  function build(tool,x,z){
    assert(model.apply(model.plan(tool,x,z)),[tool,x,z].join(' '));
    sync();
    return l.houses.find(h=>h.x===x&&h.z===z);
  }
  function month(n){
    s.year=Math.ceil(n/12);
    s.day=((n-1)%12+1)*30;
    s.turn=n*30;
    assert(H.month(s,model,ground,log));
    check();
    const before=snapshot();
    assert.equal(H.month(s,model,ground,log),false);
    assert.equal(snapshot(),before);
  }
  check();
  return {s,l,model,ground,log,messages,person,sync,act,deny,build,month,snapshot};
}

// 到任时所有旧宅与村田都在原有容量中。每次对账只处理实际人口或建筑变化。
const g=fixture(),{l,s}=g;
assert.equal(l.old,389);
assert.equal(l.people[0].id,121);
assert.equal(l.houses.length,0);
const initial=g.snapshot();
H.init(s,g.model,g.ground);
g.sync();
assert(!H.month(s,g.model,g.ground,g.log));
assert.equal(g.snapshot(),initial);
g.build('road',-2,0);
g.build('shop',5,0);
const a=g.build('house',0,0),b=g.build('house',-6,0);
assert(a.road&&a.jobs.includes('行商'));
assert.equal(a.ids.length,2);
assert.equal(a.capacity,8);
assert(b.ids.length>0&&b.ids.length<8);
const same=g.snapshot();
g.sync();
assert.equal(g.snapshot(),same);

const id=a.ids[0],who=g.person(id),assets=who.money;
for(const forged of ['move:'+id+':0:0','move:1:-6:0','move:'+id+':-6:0:0','move:'+id+':-06:0',
  'move:'+id+':12:18','settle:0:0:0','settle:0:x','return:0','rent:normal','rent:__proto__',null])g.deny(forged);
g.act('move:'+id+':-6:0');
assert.equal(who.address,'-6,0');
assert.equal(who.money,assets);
assert.equal(a.last.id,id);
assert.equal(a.last.to,'-6,0');
assert.equal(a.last.reason,'指名迁居');
g.act('return:'+id);
g.deny('return:'+id);
assert.equal(who.address,'old');
for(const tenant of a.ids.slice())g.act('return:'+tenant);
assert.equal(a.ids.length,0);
const empty=g.snapshot();
g.sync();
assert.equal(g.snapshot(),empty);
assert.equal(a.last.reason,'迁回老坊');
g.act('settle:0:0');
assert.equal(a.ids.length,1);
assert(who.history.some(row=>row.from==='-6,0'&&row.to==='old'));
s.review={stage:'draft'};
g.deny('rent:high');
s.review=null;

// 真实林荫地块。失去林荫、改建、拆宅、扩城均需保住同一批住户和钱财。
const shade=fixture({homes:130,base:120,frontier:true});
assert.equal(shade.l.waiting.length,10);
const h=shade.build('house',-9,7);
assert.equal(h.capacity,10);
assert.equal(h.ids.length,10);
shade.deny('settle:-9:7');
shade.deny('return:'+h.ids[0]);
const occupants=structuredClone(shade.l.people.map(p=>[p.id,p.money]));
assert(ReignFrontier.act(shade.s,shade.model,'clear:35',shade.log));
shade.sync();
assert.equal(h.capacity,8);
assert.equal(shade.l.waiting.length,2);
assert.equal(h.last.reason,'宅院减容');
for(const [level,cap] of [[2,12],[3,18]]){
  h.level=level;
  shade.sync();
  assert.equal(h.capacity,cap);
  assert.equal(h.ids.length,10);
}
assert.equal(h.rent,.41);
shade.build('erase',-9,7);
assert.equal(shade.l.waiting.length,10);
assert.equal(shade.l.moves.at(-1).reason,'原宅拆迁');
shade.s.city.extraHomes=12;
shade.sync();
assert.equal(shade.l.waiting.length,0);
assert.equal(shade.l.old,130);
assert.deepEqual(shade.l.people.map(p=>[p.id,p.money]),occupants);

// 新来户偏好靠近谋生地的街坊。迁出后原号停用，后续迁入登记新号，不能重用积蓄。
const migrants=fixture({homes:120,base:120});
migrants.build('house',-25,0);
migrants.build('house',25,0);
migrants.build('road',23,0);
migrants.build('workshop',29,0);
migrants.s.homes++;
migrants.sync('县衙张榜招徕');
assert.equal(migrants.person(121).job,'织工');
assert.equal(migrants.person(121).address,'25,0');
assert.equal(migrants.l.moves[0].from,'outside');
assert.equal(migrants.l.moves[0].reason,'县衙张榜招徕');
migrants.s.homes--;
migrants.sync('迁往外县');
assert.equal(migrants.l.moves.at(-1).to,'outside');
assert.equal(migrants.l.houses[1].last.id,121);
migrants.s.homes++;
migrants.sync();
assert.equal(migrants.l.people[0].id,122);

// 已住满一季的织工，会在新工坊开张后迁近谋生地。当月只向原宅缴一次租金。
const worker=fixture({homes:121,base:120});
const former=worker.build('house',-25,0);
worker.build('workshop',29,0);
worker.build('road',23,0);
const closer=worker.build('house',25,0);
for(let month=1;month<4;month++)worker.month(month);
assert.equal(worker.person(121).address,'-25,0');
worker.month(4);
assert.equal(worker.person(121).address,'25,0');
assert.equal(former.last.reason,'改迁工场附近');
assert.equal(former.paid,.25);
assert.equal(closer.paid,0);
assert.equal(worker.l.publicTotal,1);

// 河对岸的工坊需有通路，未架桥前不计作近邻工作。
const bank=fixture({ground:(x,z)=>x===2?'river':x===5&&z===0?'workshop':null});
const riverside=bank.build('house',0,0);
assert(!riverside.jobs.includes('织工'));
bank.build('bridge',2,0);
assert(riverside.jobs.includes('织工'));
assert(riverside.road);

// 官民租银分别留存余分。只计收租时的在籍户，新入住者下月起租。
function rents(){
  const r=fixture();
  const {s,l}=r;
  const official=r.build('house',1,2);
  s.privateWorks.lots.push({tool:'house',x:8,z:2,owner:'曹家',cost:45});
  const privateHome=r.build('house',8,2);
  assert.deepEqual([privateHome.owner,privateHome.private,privateHome.rent],['曹家',true,.32]);
  r.act('rent:high');
  assert.equal(official.rent,.48);
  assert.equal(privateHome.rent,.32);
  r.act('rent:low');
  const start=s.money;
  r.month(1);
  assert.equal(official.paid,.24);
  assert.equal(privateHome.paid,.64);
  assert.equal(official.ids.length,5);
  assert.equal(privateHome.ids.length,4);
  assert.deepEqual([l.publicRent,l.privateRent,l.publicFen,l.privateFen],[0,0,24,64]);
  r.act('rent:normal');
  r.month(2);
  assert.equal(official.paid,1.25);
  assert.equal(privateHome.paid,1.28);
  assert.deepEqual([l.publicRent,l.privateRent,l.publicFen,l.privateFen],[1,1,49,92]);
  assert.equal(s.money,start+1);
  assert.equal(s.privateWorks.cash,1);
  const residents=privateHome.ids.slice();
  s.privateWorks.lots=[];
  r.sync();
  assert.equal(privateHome.private,false);
  assert.equal(privateHome.rent,.25);
  assert.deepEqual(privateHome.ids,residents);
  for(let month=3;month<=14;month++)r.month(month);
  assert.equal(l.privateRent,0);
  assert.equal(l.privateTotal,1);
  assert.equal(s.privateWorks.rent,1);
  assert.equal(s.money-start,l.publicTotal);
  assert.equal(s.finance.revenue,l.publicTotal);
  assert.equal(s.finance.monthRevenue,l.publicTotal);
  return r.snapshot();
}
assert.equal(rents(),rents());

// 粮荒压缩可用收入，不能从付不起租的住户透支。空宅能追溯原户与搬迁原因。
const shortage=fixture();
const hut=shortage.build('house',2,-8);
shortage.act('rent:high');
shortage.s.price=3.89;
shortage.s.order=9;
for(let n=1;n<=16;n++)shortage.month(n);
assert.equal(hut.ids.length,0);
assert.equal(hut.paid,0);
assert.equal(hut.last.reason,'无力续租');
assert.equal(hut.last.to,'old');
shortage.deny('settle:2:-8');
shortage.deny('move:'+hut.last.id+':2:-8');
console.log('住户通过。核对田户分册、户号、择宅与安置、林荫减容、改建拆迁、公私收租、跨年与确定性重放。');
