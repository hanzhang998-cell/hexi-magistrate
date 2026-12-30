'use strict';

const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const mod of ['water','economy','career','affairs','city','frontier','households','private-works','borough','reign'])
  require('../public/reign/'+mod+'.js');
const terrain=require('../scripts/city-terrain.cjs')();
const {Reign:R,ReignPrivate:P,ReignFrontier:F}=globalThis;
const start=(scenario='ruins',site=0,seed=1731)=>R.inaugurate(scenario,'scholar',terrain.kind,
  F.starts(scenario)?{site,seed}:null);
const pair=p=>p.x+':'+p.z;
const preview=g=>P.plan(g.s,g.model,g.ground);
const act=(g,id)=>g.act('living','works:'+id);
const month=g=>P.month(g.s,g.model,g.ground);
const state=g=>JSON.stringify([g.s,g.model.items(),g.file()]);
const replay=g=>assert.equal(state(R.load(g.file(),terrain.kind)),state(g),'重演地籍及两本账簿');
const balance=a=>{
  assert.equal(a.cash,a.opening+a.income+a.rent+a.sales-a.spent);
  assert(Number.isSafeInteger(a.cash)&&a.cash>=0);
};
const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
function check(g,p){
  const {x,z,w,d,tool,rotation}=p;
  const [u,v]=dirs[rotation],area=ReignCity.level(g.s);
  const at=(x,z)=>g.model.at(x,z)?.tool||g.ground(x,z);
  assert.equal(at(x+u*2,z+v*2),'road','正门临街');
  assert(Math.abs(x)+(w-1)/2<=area.x&&Math.abs(z)+(d-1)/2<=area.z);
  if(g.s.frontier)for(const ring of ['inner','outer'])assert(!F.touches(p,ring));
  assert.equal(p.cost,R.costs[tool]+p.land);
  assert(p.why&&p.owner&&p.land>0);
  for(let i=x-(w-1)/2;i<=x+(w-1)/2;i++)for(let j=z-(d-1)/2;j<=z+(d-1)/2;j++){
    assert.equal(g.ground(i,j),null);
    assert.equal(g.model.at(i,j).tool,tool);
    assert(!g.s.privateWorks.zones.some(r=>Math.abs(i-r.x)<=3&&Math.abs(j-r.z)<=3));
  }
}

// 真实县境、全部剧本与每种任地。预览无副作用，不能在非月末或旧档中擅自动土。
for(const story of Object.keys(R.stories))for(const site of F.starts(story)?FrontierMap.sites.keys():[0]){
  const g=start(story,site),a=g.s.privateWorks,before=state(g);
  assert.equal(a.policy,'balanced');
  assert(preview(g).ok);
  P.init(g.s);
  assert.equal(month(g),null);
  assert.equal(state(g),before);
  g.advance(29,false);
  assert.equal(a.lots.length,0);
  g.advance(1,false);
  assert.equal(a.lots.length,1,story+' 首月应有建设');
  check(g,a.lots[0]);balance(a);
  assert.equal(a.lastTurn,30);
  assert.equal(g.s.buildings[a.lots[0].tool],1);
}
{
  const g=R.start('town','scholar',terrain.kind);
  g.advance(60,false);
  assert(!g.s.privateWorks&&!preview(g).ok&&!act(g,'house'));
  assert.equal(g.model.items().length,0);
  assert(g.act('living','register'));
  assert.equal(g.s.privateWorks.lots.length,0);
  g.advance(30,false);
  assert.equal(g.s.privateWorks.lots.length,1);
  replay(g);
}

// 房租与收购款实时入账。民营报价不能重复预计这两项，也不能动用官银或官员私银。
{
  const g=start(),{s}=g,a=s.privateWorks;
  assert(act(g,'house'));
  assert.equal(preview(g).tool,'house');
  g.advance(30,false);
  const l=a.lots[0],h=s.living.houses[0];
  assert.equal(l.tool,'house');assert(h.ids.length&&h.private&&h.owner===l.owner);
  assert.equal(h.rent,.32);
  assert(!g.act('build',[g.model.plan('erase',l.x,l.z)]));
  assert(act(g,'stop'));
  const cash=a.cash;
  g.advance(60,false);
  assert(a.rent>0&&a.cash>cash&&a.lots.length===1);
  assert.match(a.last,/停建/);
  assert(g.act('living','buy:'+pair(l)));
  assert.equal(a.sales,ReignBorough.price(l));
  assert(!h.private&&a.lots.length===0);
  balance(a);
  assert(act(g,'shop'));
  const p=preview(g);
  assert.equal(p.tool,'shop');
  assert(p.ok&&p.why.includes('铺租'));
  replay(g);
  s.day=s.turn=120;
  const prior=[s.money,s.grain,s.privateMoney,s.homes,JSON.stringify(s.living),JSON.stringify(s.ledger)];
  const startCash=a.cash,next=month(g);
  assert.equal(pair(next),pair(p));
  assert.equal(a.cash,startCash+p.income-p.cost);
  assert.deepEqual([s.money,s.grain,s.privateMoney,s.homes,JSON.stringify(s.living),JSON.stringify(s.ledger)],prior);
  balance(a);
  const before=state(g);
  assert.equal(month(g),null);
  assert.equal(state(g),before);
}

// 隔离一块仅容指定朝向的地块，连同城界、城防线、保护区都按完整占地检查。
function isolated(rotation=0,x=0,z=0){
  const g=start(),[u,v]=dirs[rotation];
  const ground=(a,b)=>{
    const i=(a-x)*v-(b-z)*u,j=(a-x)*u+(b-z)*v;
    if(j===2&&i===0)return 'road';
    if(j===3&&i===0)return 'workshop';
    return Math.abs(i)<=2&&Math.abs(j)<=1?null:'rock';
  };
  return {...g,model:CountyBuild.create(ground),ground};
}
for(const [r] of dirs.entries()){
  const g=isolated(r);
  assert(act(g,'shop'));
  const p=preview(g);
  assert.equal(p.rotation,r);
  assert.equal(p.tool,'shop');
  assert.equal(p.w,r%2===0?5:3);
  assert.equal(p.d,r%2===0?3:5);
  g.s.turn=g.s.day=30;
  check(g,month(g));
}
{
  const g=isolated();
  assert(act(g,'lock:4:0')); // 地块中心未锁定，边缘与七格街区相交。
  assert.match(preview(g).reason,/锁定/);
  const before=state(g);
  for(const id of ['lock:4:0','lock:69:0','lock:0:-56','unlock:0:0','lock:1.2:3','balanced','__proto__'])
    assert(!act(g,id));
  assert.equal(state(g),before);
  assert(act(g,'unlock:4:0'));
  assert(preview(g).ok);
  for(const [x,z] of [[12,0],[0,10],[22,0],[0,-18]]){
    const w=isolated(0,x,z);
    assert.match(preview(w).reason,/城防/);
    w.s.frontier.project={ring:Math.abs(x)+Math.abs(z)<15?'inner':'outer'};
    assert(!preview(w).ok);
  }
  assert(!preview(isolated(0,24,0)).ok);
  assert(!preview(isolated(0,0,-20)).ok);
}

// 工地需沿路可达。闭市、缺货、灾价与过量空房都应影响选择。
{
  const g=isolated(),m=g.s.market;
  m.open=false;
  assert.equal(preview(g).tool,'house');
  const disconnected=(x,z)=>g.ground(x,z)==='workshop'?'rock':g.ground(x,z);
  assert.match(preview({...g,ground:disconnected}).reason,/街道/);
  g.s.price=99;
  assert.match(preview(g).reason,/租金/);
  m.open=true;m.stock=0;
  m.caravans=[{grain:50,public:true},{grain:80,rerouted:true}];
  assert.match(preview(g).reason,/无货/);
  m.caravans.push({grain:50});
  assert.equal(preview(g).tool,'shop');
  g.s.price=1.64;m.open=false;
  g.s.living.houses=[{capacity:40,ids:[]}];
  assert.match(preview(g).reason,/住房足用/);
}
{
  // 隔河相望的工坊起初不算可达。官建桥面进入同一张路网，拆去又须另寻住处。
  const g=start();
  g.s.market.open=false;
  g.ground=(x,z)=>x===0&&z===2?'road':x===0&&z===4?'workshop':
    Math.abs(x)<=1&&Math.abs(z)<=1?null:'river';
  g.model=CountyBuild.create(g.ground);
  assert(!preview(g).ok);
  assert(g.model.apply(g.model.plan('bridge',0,3)));
  assert.equal(preview(g).tool,'house');
  assert(g.model.apply(g.model.plan('erase',0,3)));
  assert(!preview(g).ok);
}
{
  // 东西两间等大铺面。先核对驿站带来的供货优势，再单独调换同行所在的街区。
  const g=start();
  assert(act(g,'shop'));
  let post=8,rival=0;
  g.ground=(x,z)=>{
    if(z===2&&Math.abs(x)===8)return 'road';
    if(z===3&&Math.abs(x)===8&&(post===0||x===post))return 'post';
    if(z===4&&x===rival)return 'shop';
    return Math.abs(Math.abs(x)-8)<=2&&Math.abs(z)<=1?null:'rock';
  };
  g.model=CountyBuild.create(g.ground);
  assert.equal(preview(g).x,8);
  post=-8;assert.equal(preview(g).x,-8);
  post=0;rival=8;assert.equal(preview(g).x,-8);
  rival=-8;assert.equal(preview(g).x,8);
}

// 资金不足或落笔被拒，仅当月余利入账。即使租银和售款累计很大也不能把旧账再花一次。
{
  const g=isolated(),a=g.s.privateWorks;
  a.rent=80;a.sales=95;a.spent=a.cash+a.rent+a.sales;a.cash=0;
  const q=preview(g);
  assert(!q.ok&&q.cost>q.income);
  assert.match(q.reason,/尚缺/);
  g.s.day=g.s.turn=30;
  assert.equal(month(g),null);
  assert.equal(a.cash,q.income);
  balance(a);
  g.s.day=g.s.turn=60;
  a.cash+=105;a.sales+=105;
  const p=preview(g),cash=a.cash;
  assert(p.ok);
  g.model.apply=()=>false;
  assert.equal(month(g),null);
  assert.equal(a.cash,cash+p.income);
  assert.equal(a.lots.length,0);
  balance(a);
}

// 保护区、停建、恢复与跨季再建均经玩家政令执行，读档后相同日期的地籍和收支完全一致。
for(const story of ['town','ruins']){
  const g=start(story),a=g.s.privateWorks,q=preview(g);
  assert(act(g,'lock:'+pair(q)));
  g.advance(90,false);
  for(const p of a.lots)check(g,p);
  assert(act(g,'unlock:'+pair(q)));
  assert(act(g,'stop'));g.advance(30,false);
  assert(act(g,'balanced'));g.advance(240,false);
  assert(a.lots.length>1);
  for(const p of a.lots)check(g,p);
  balance(a);replay(g);
}
console.log('民间营造通过 · 七剧本及三任地、四朝向、供需与通路、城防及保护区、独立账簿、整年读档');
