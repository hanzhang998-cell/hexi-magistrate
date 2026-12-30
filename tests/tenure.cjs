'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','households','private-works',
  'borough','tenure','employment','education','civic','reign','history'])require('../public/reign/'+name+'.js');
const terrain=require('../scripts/city-terrain.cjs')();
const {Reign:R,ReignTenure:T}=globalThis;
const site={seed:1731,site:0};
const start=(story='ruins')=>R.govern(story,'scholar',terrain.kind,ReignFrontier.starts(story)?site:null);
const act=(g,subject,id)=>assert(g.act(subject,id),[subject,JSON.stringify(id)].join(' '));
const build=(g,tool,x,z,rotation=0,method='fair')=>act(g,'build',[{tool,x,z,rotation,method}]);
const state=g=>JSON.stringify([g.file(),g.model.items(),g.s]);
const money=p=>Math.round(p.money*100);
function denied(g,subject,id){
  const before=state(g);
  assert(!g.act(subject,id));
  assert.equal(state(g),before,'驳回不得变更官私账、地契或记录');
}
function same(g){
  const copy=R.load(g.file(),terrain.kind);
  assert.equal(state(copy),state(g));
  assert.equal(g.s.tenure.paid,g.s.tenure.receipts.reduce((n,r)=>n+r.amount,0));
  for(const h of g.s.tenure.history)assert.deepEqual(T.cell(copy.s,h.x,h.z),T.cell(g.s,h.x,h.z));
}

// 七类确权、原有地物和边界。开荒两圈预留，不能交换或民建。大部分可用空地免征。
{
  const g=start(),{s}=g;
  const counts=new Set(),before=state(g);
  let vacant=0,free=0;
  for(let z=-55;z<=55;z++)for(let x=-68;x<=68;x++){
    const c=T.cell(s,x,z);
    assert.equal(c.name,T.kinds[c.kind]);
    assert(c.owner&&c.price>0);
    counts.add(c.kind);
    if(c.ground){
      assert(c.blocked);
      if(c.ground==='hut'&&g.ground(x+1,z)==='hut')assert.equal(c.id,T.cell(s,x+1,z).id);
    }else{
      vacant++;
      if(c.free)free++;
      for(const ring of ['inner','outer'])if(ReignFrontier.touches({x,z,w:1,d:1},ring)){
        assert(c.free);assert(!T.allowPrivate(s,{x,z}));
      }
    }
  }
  assert.equal(counts.size,7);assert(free>vacant*.75);
  for(const [x,z] of [[69,0],[0,-56],[.5,0]])assert.equal(T.cell(s,x,z),null);
  assert.equal(state(g),before);
  for(const id of ['fair:0:0:1','fair:68:55:3','talk:-9:-8:4','swap:-16:16:1',
    'force:-16:16:1','fair:-16:16:1','agent:-16:16:1','invalid:-9:-8:1'])denied(g,'land',id);
  assert(!T.allowPrivate(s,{tool:'house',x:-7,z:-8}));
  assert(T.allowPrivate(s,{tool:'house',x:-9,z:7}));
}
// 商铺业主已迁出。沿用办契时的户号，县衙代管其补款，不能付给现租户或全额计入民资。
{
  const g=start('new'),{s}=g;
  act(g,'economy','heavy');
  g.advance(30,false);
  act(g,'economy','close');
  g.advance(90,false);
  const lot=s.privateWorks.lots.find(l=>!s.living.people.some(p=>p.id===l.holderId));
  assert(lot,'重现互市暂停后持契人外迁');
  const q=T.split(s,lot,ReignBorough.price(lot));
  act(g,'living','buy:'+lot.x+':'+lot.z);
  assert.equal(s.tenure.accounts['户'+lot.holderId],q.amount);
  assert.equal(s.tenure.receipts.find(r=>r.id===lot.holderId).channel,'迁出代管');
  assert.equal(s.privateWorks.sales,q.company);
  same(g);
}

// 同一户九格田用五种办法分别经办。预演不花钱，重复收地不能多发。换地避让已锁街坊。
for(const method of Object.keys(T.methods)){
  const g=start(),{s}=g,c=T.cell(s,-9,-8);
  const holder=s.families.find(p=>p.id===c.id);
  assert.equal(holder.name,c.owner);
  if(method==='swap')act(g,'living','works:lock:-6:-5');
  const plans=ReignCivic.parcel(-9,-8,3);
  const before=state(g),q=T.quote(s,plans,method),funds=s.money,pocket=money(holder);
  const trust=s.trust,order=s.order;
  assert(q.ok&&q.affordable);assert.equal(q.count,9);assert.equal(q.owners.length,1);
  assert.equal(T.quote(s,[...plans,...plans],method).cost,q.cost);
  assert.equal(state(g),before);
  if(method==='fair')assert.equal(q.cost,36);
  if(method==='talk')assert.equal(q.cost,27);
  if(method==='agent'){assert.equal(q.fee,3);assert.equal(q.cost,30)}
  if(method==='force')assert(!q.cost&&q.trust<0&&q.order<0);
  act(g,'land',method+':-9:-8:3');
  assert.equal(s.money,funds-q.cost);
  assert.equal(s.trust,trust+q.trust);
  assert.equal(s.order,order+q.order);
  assert.equal(money(holder),pocket+q.compensation*100);
  assert.equal(T.received(s,holder.id),q.compensation);
  assert.equal(s.tenure.paid,q.cost);
  const swaps=new Set();
  for(const c of q.changes){
    assert.equal(T.cell(s,c.x,c.z).kind,'public');
    const records=T.history(s,c.x,c.z);
    assert.equal(records.length,1);assert.equal(records[0].method,method);
    if(method==='swap'){
      const {x,z}=c.swap,v=T.cell(s,x,z);
      swaps.add(x+','+z);
      assert.equal(v.id,holder.id);
      assert(!v.ground&&!v.tool&&!v.free);
      assert(Math.abs(x+6)>3||Math.abs(z+5)>3);
      for(const ring of ['inner','outer'])assert(!ReignFrontier.touches({x,z,w:1,d:1},ring));
      assert.deepEqual(T.history(s,x,z)[0].swap,{x:c.x,z:c.z});
    }
  }
  if(method==='swap')assert.equal(swaps.size,9);
  denied(g,'land',method+':-9:-8:3');
  build(g,'house',-9,-8);
  assert.equal(s.tenure.paid,q.cost);
  same(g);
}

// 横竖两种铺面占田数不同。模仿玩家连铺，重叠、军田和余额不足时整批驳回。
{
  const g=start(),{s}=g;
  const plan={tool:'shop',x:-9,z:-8,rotation:1,method:'talk'};
  const q=g.quote([plan]);
  assert.equal(q.land.count,9);
  assert.equal(g.quote([{...plan,rotation:0}]).land.count,15);
  denied(g,'build',[plan,plan]);
  denied(g,'build',[plan,{...plan,x:-16,z:16}]);
  const roads=[{tool:'road',x:-9,z:-8,rotation:0}];
  for(let x=-68;x<=68&&roads.length<160;x++)for(let z=-55;z<=55&&roads.length<160;z++){
    if(x!==-9&&T.cell(s,x,z).free)roads.push({tool:'road',x,z,rotation:0});
  }
  assert(g.quote(roads).money>s.money);
  denied(g,'build',roads);
  const cash=s.money;
  act(g,'build',[plan]);
  assert.equal(s.money,cash-q.money);
  assert.equal(s.tenure.paid,q.land.cost);
  assert.equal(q.money,Reign.costs.shop+q.land.cost);
  build(g,'erase',-9,-8);
  assert(T.cell(s,-9,-8).free);
  build(g,'house',30,18);
  build(g,'erase',30,18);
  assert.equal(T.cell(s,30,18).kind,'public','荒地官建拆除后保留官契');
  build(g,'bridge',5,-45);
  assert.equal(s.tenure.paid,q.land.cost);
  same(g);
}
{
  const g=start('town'),s=g.s;
  const plans=[[-37,6],[-34,-10],[-44,17]].map(([x,z])=>({x,z,tool:'road',rotation:0,method:'agent'}));
  const q=g.quote(plans).land;
  assert(q.ok&&q.owners.length===3);
  act(g,'build',plans);
  for(const o of q.owners)assert.equal(s.tenure.accounts[o.owner],o.amount);
  assert.equal(s.tenure.accounts['县衙工房'],q.fee);
  build(g,'road',30,18);
  build(g,'gate',30,18);
  assert.equal(s.tenure.paid,q.cost);
  same(g);
}
{
  const g=R.load(fs.readFileSync(path.resolve(__dirname,'../docs/city/示例存档/二 · 知州分水.json'),'utf8'),terrain.kind);
  act(g,'civic','open');
  assert.equal(g.s.rank,1);
  denied(g,'land','force:-20:-33:1');
  act(g,'land','fair:-20:-33:1');
  assert.equal(g.s.tenure.receipts.at(-1).owner,'西营屯所');
  same(g);
}

// 旧契只在立契日登记，立契之前不追补。新民宅与老商铺的收购价各只支付一次。
for(const legacy of [false,true]){
  const g=legacy?R.inaugurate('ruins','scholar',terrain.kind,site):start();
  const {s}=g,a=s.privateWorks;
  if(legacy){
    assert(!s.tenure);build(g,'house',-9,-8);
    act(g,'living','works:shop');
  }else act(g,'living','works:house');
  assert.equal(g.advance(30,false).ran,30);
  if(legacy){
    assert(!s.tenure&&!a.lots[0].holder);
    const cash=s.money;
    act(g,'civic','open');
    assert.equal(s.money,cash);
    assert.equal(T.cell(s,-9,-8).kind,'public');
  }
  const lot=a.lots[0],{x,z}=lot,holder=s.living.people.find(p=>p.id===lot.holderId);
  const cost=ReignBorough.price(lot),q=T.split(s,lot,cost);
  assert.equal(holder.name,lot.holder);
  assert.equal(T.cell(s,x,z).id,holder.id);
  assert.equal(q.amount+q.company,cost);
  denied(g,'land','force:'+x+':'+z+':1');
  denied(g,'build',[{tool:'erase',x,z,rotation:0}]);
  const cash=a.cash,funds=s.money,pocket=money(holder);
  act(g,'living','buy:'+x+':'+z);
  assert.equal(s.money,funds-cost);
  assert.equal(a.cash,cash+q.company);
  assert.equal(a.sales,q.company);
  assert.equal(money(holder),pocket+q.amount*100);
  assert.equal(T.received(s,holder.id),q.amount);
  assert.equal(s.tenure.paid,cost);
  assert.equal(T.cell(s,x,z).kind,'public');
  assert.equal(T.history(s,x,z).at(-1).action,'收购');
  assert.equal(s.tenure.history.reduce((n,c)=>n+c.amount+c.company,0),cost);
  denied(g,'living','buy:'+x+':'+z);
  same(g);
}
console.log('地契通过 · 七种权属、逐格与批量征地、五种处置、换地避让、军田职权、旧契登记、民产收购分账及重演');
