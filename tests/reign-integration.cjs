'use strict';

// 由整局入口驱动各模块。读档从空白世界回放，除降职移交的预置案卷外均只做玩家操作。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
require('../public/county/build.js');
for (const name of ['water','economy','career','affairs','reign']) require('../public/reign/'+name+'.js');
const {Reign:R,ReignWater:W,ReignCareer:C}=globalThis;

// 地物与游戏共用县城、郊外几何的占地登记，验证真实河道和空地。
const context=vm.createContext({});
context.window=context;
for (const name of ['demo/three.min','county/land','county/town','county/world']) {
  const filename=require.resolve('../public/'+name+'.js');
  vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
}
const terrain=context.countyTerrain();
const scene=new context.THREE.Scene();
context.makeCountyLand(context.THREE,scene,terrain.mark);
context.makeCountyTown(context.THREE,scene,terrain.mark);
const start=(story='town',origin='scholar')=>R.start(story,origin,terrain.kind);
const load=text=>R.load(text,terrain.kind);
function same(a,b) {
  assert.deepEqual(a.s,b.s);
  assert.deepEqual(a.model.items(),b.model.items());
  assert.equal(a.file(),b.file());
}
function roundtrip(g) {
  const restored=load(g.file());
  same(g,restored);
  return restored;
}
function act(g,subject,id) {
  assert(g.act(subject,id),[subject,JSON.stringify(id),g.s.year,g.s.day].join(' '));
}
function denied(g,subject,id) {
  const snapshot=()=>JSON.stringify([g.file(),g.model.items(),g.s]);
  const before=snapshot();
  assert.equal(g.act(subject,id),false);
  assert.equal(snapshot(),before);
}
const build=(g,tool,x,z,rotation=0)=>act(g,'build',[g.model.plan(tool,x,z,rotation)]);
function checkAccounts(g,opening) {
  const balances=g.s.ledger.reduce((a,row)=>a.map((v,i)=>v+row.delta[i]),opening);
  assert.deepEqual(balances,[g.s.money,g.s.grain,g.s.privateMoney]);
}

// 七剧本和四出身都从一件东渠案起步。跨月回放，自动停顿与快进结算一致。
assert.equal(Object.keys(R.stories).length,7);
assert.equal(Object.keys(R.origins).length,4);
for(const story of Object.keys(R.stories)) for(const origin of Object.keys(R.origins)) {
  const g=start(story,origin),s=g.s;
  const opening=[s.money,s.grain,s.privateMoney];
  assert.equal(s.water.status,'draft');
  assert.equal(s.petitions.length,0);
  assert.equal(s.families.length,120);
  assert.equal(s.fails,story==='drought'?1:0);
  const slow=roundtrip(g);
  assert.equal(g.advance(40,false).ran,40);
  for(let i=0;i<40;i++)assert.equal(slow.advance().ran,1);
  same(g,slow);
  checkAccounts(g,opening);
  const restored=roundtrip(g);
  g.advance(80,false);
  while(restored.s.day<121)restored.advance(121-restored.s.day,true);
  same(g,restored);
}
assert.throws(()=>start('unknown'));
assert.throws(()=>start('town','unknown'));

// 按真实占地计价。重叠的一笔作废，改动已提交的规划不能改写历史。
const city=start(),map=city.model,initial=city.s.money;
const roads=[0,1,2,3,4].map(i=>map.plan('road',-40+i,11));
const price=city.quote(roads).money;
denied(city,'build',[roads[0],roads[0]]);
denied(city,'build',[map.plan('road',0,20)]);
act(city,'build',roads);
assert.equal(city.s.money,initial-price);
roads[0].x=55;
roads.length=0;
build(city,'gate',-38,11);
assert.equal(city.s.buildings.road,0);
build(city,'erase',-40,11);
assert.equal(city.s.buildings.road,5);
build(city,'shop',16,11,1);
build(city,'canal',-43,11);
build(city,'bridge',-43,11);
for(let x=34;x<=38;x++)build(city,'bridge',x,-34,1);
assert.equal(city.s.buildings.bridge,6);
const restoredMap=roundtrip(city);
build(restoredMap,'erase',-43,11);
assert.equal(restoredMap.model.at(-43,11).tool,'canal');
roundtrip(restoredMap);
const file=JSON.parse(city.file());
for (const bad of [{version:'other'},{ticks:-1},{ticks:.5},{journal:[[-1,'water','seal']]},
  {journal:[[0,'build',[{tool:'house',x:0,z:20}]]]},{journal:[[0,'case','divide']]},
  {journal:[[0,'water','seal'],[0,'water','seal']]},{journal:[[0,'career','next']]}])
  assert.throws(()=>load(JSON.stringify({...file,...bad})));
roundtrip(city);

// 官运只在抵县后入库，停市只影响商队。
const transport=start();
act(transport,'economy','buy');
act(transport,'economy','close');
const priorGrain=transport.s.grain;
transport.advance(11,false);
assert(transport.s.market.diverted>0);
assert.equal(transport.s.grain,priorGrain);
const incoming=roundtrip(transport);
incoming.advance();
assert.equal(incoming.s.grain,priorGrain+60);
incoming.advance(2,false);
assert.equal(incoming.s.grain,priorGrain+60);
roundtrip(incoming);

// 同一大灾开局分送三名经办人。商会公助、私礼、州拨、工料、稽核分别入账。
const dry=start('drought','noble'),opened=[dry.s.money,dry.s.grain,dry.s.privateMoney];
act(dry,'water','funds');
act(dry,'water','guild');
assert.equal(dry.s.privateMoney,opened[2]);
const sponsored=dry.s.money;
act(dry,'water','gift');
assert.equal(dry.s.money,sponsored);
assert.equal(dry.s.privateMoney,opened[2]+60);
act(dry,'water','grant');
dry.advance(5,false);
assert.equal(dry.s.water.grants,0);
const beforeGrant=roundtrip(dry);
beforeGrant.advance();
assert(beforeGrant.s.water.grants>0);
denied(beforeGrant,'water','grant');
checkAccounts(beforeGrant,opened);
for(const agent of ['honest','self','corrupt']) {
  const g=roundtrip(beforeGrant),{s}=g;
  act(g,'water','edit');
  act(g,'water','bypass');
  if(agent!=='honest')act(g,'water',agent);
  const q=W.quote(s);
  act(g,'water','seal');
  denied(g,'water','seal');
  g.advance(q.days,false);
  assert.equal(s.water.status,'divide');
  act(g,'water','fair');
  act(g,'water','audit');
  if(agent==='corrupt') {
    assert(s.water.missing>0);
    const before=s.irrigated;
    act(g,'water','recover');denied(g,'water','recover');
    act(g,'water','patch');denied(g,'water','patch');
    assert(s.irrigated>before);
  } else assert.equal(s.water.missing,0);
  assert.equal(s.irrigated,q.irrigated);
  assert.equal(s.families.filter(f=>f.water).length,q.irrigated);
  checkAccounts(g,opened);
  roundtrip(g);
  act(g,'office','civil');
  g.advance(113-s.day,false);
  act(g,'case','report');
  g.advance(360,false);
  assert.equal(s.review.stage,'draft');
  assert.equal(s.fails,1);
  act(g,'career','confirm');
  assert.equal(s.fails,0);
  assert.equal(s.career.years[0].city.agent,s.water.agentName);
  roundtrip(g);
}

// 自主建设、谨慎委托的一整局。县令上报，升州后直接调度，州拨和旧案不因升职再结算。
const good=start();
act(good,'office','civil');
for(let i=0;i<2;i++)build(good,'house',-40+i*4,10);
for(let i=0;i<3;i++)build(good,'farm',-46+i*6,16);
for(let i=0;i<6;i++)build(good,'wall',-41+i,14);
for(let i=0;i<6;i++)build(good,'road',-41+i,12);
act(good,'water','funds');
act(good,'water','grant');
const civil=(g)=>{
  const s=g.s,rank=s.rank;
  // 越权、重复以及次年的再次授权，都走整局命令校验。
  for (const [id,required] of [['relay',2],['inspect',3],['deploy',4]]) {
    if (rank<required) { denied(g,'office',id);continue; }
    const {money,grain,privateMoney,order,merit,influence,defense}=s;
    act(g,'office',id);
    if(id==='relay'){
      assert.equal(s.money,money-100);
      assert.equal(s.grain,grain-30);
      assert.equal(s.order,Math.min(100,order+6));
      assert(s.market.guardUntil>=s.turn+120);
    }else if(id==='inspect'){
      assert.equal(s.privateMoney,privateMoney-20);
      assert.equal(s.merit,Math.min(100,merit+8));
      assert.equal(s.influence,Math.min(20,influence+2));
    }else {
      assert.equal(s.grain,grain-100);
      assert.equal(s.defense,Math.min(100,defense+15));
    }
    denied(g,'office',id);
  }
  if(s.water.status==='draft')act(g,'water','seal');
  g.advance(112,false);
  assert.equal(s.petitions[0]?.kind,'cut');
  assert(s.cut>0);
  if(rank===0){
    denied(g,'case','divide');
    act(g,'case','report');
    g.advance(11,false);
    assert(s.reply && s.cut);
    g.advance();
    assert.equal(s.reply,0);
  }else{
    denied(g,'case','report');
    act(g,'case','divide');
  }
  assert.equal(s.cut,0);
  g.advance(480,false);
  assert.equal(s.day,360);
  assert.equal(s.review.stage,'draft');
  assert.equal(g.advance(1).ran,0);
  denied(g,'office','self');
  denied(g,'build',[g.model.plan('tree',-45,14)]);
  denied(g,'career','next');
  assert(s.career.term.mid);
  act(g,'career','confirm');
  denied(g,'career','confirm');
  assert.equal(s.officer,'civil');
  assert.equal(s.rank,Math.min(4,rank+1));
  assert.equal(s.career.years.length,s.year);
  assert.equal(s.output,s.families.reduce((sum,f)=>sum+f.harvest,0));
};
for(let year=1;year<=4;year++){
  civil(good);
  const n=good.s.water.grants;
  assert(n>0);
  if(year===4)break;
  assert.equal(good.s.review.stage,'settled');
  act(good,'career','next');
  const {s}=good;
  assert.equal(s.day,1);
  assert.equal(s.turn,year*360+1);
  assert.equal(s.output,0);
  assert.equal(s.water.grants,n);
  assert.equal(s.water.history.length,1);
  assert.equal(s.water.history[0].year,1);
  assert.equal(s.officer,'civil');
  roundtrip(good);
}
assert.equal(good.s.review.stage,'invite');
assert(good.s.homes>=C.capital.homes&&good.s.output>=C.capital.output);
const capital=roundtrip(good);
act(capital,'career','capital');
assert.equal(capital.s.ending,'capital');
assert.equal(capital.advance().ran,0);
denied(capital,'career','next');
assert.deepEqual(C.record(roundtrip(capital).s),C.record(capital.s));
act(good,'career','stay');
for(let i=1;i<=3;i++) {
  act(good,'career','next');
  civil(good);
  assert.equal(good.s.review.stage,i===3?'invite':'settled');
}
roundtrip(good);
const chronicle=C.record(good.s).join('');
for(const word of ['合修驿道','巡核属县','调集边军','历年俸银 '+good.s.salaryTotal])assert(chronicle.includes(word));

// 大灾时搁置所有请愿，含前一年失考在内恰好三次才撤职。
const poor=start('drought');
poor.advance(360,false);
assert.equal(poor.s.fails,1);
const failed=roundtrip(poor);
act(failed,'career','confirm');
assert.equal(failed.s.fails,2);
act(failed,'career','next');
failed.advance(360,false);
act(failed,'career','confirm');
assert.equal(failed.s.review.stage,'dismissed');
assert.equal(failed.s.fails,3);
denied(failed,'career','next');
act(failed,'career','leave');
assert.equal(roundtrip(failed).s.ending,'dismissed');

// 预置上一年失考的知州，模拟截水案获准展限至下一年。降职后旧案移交，仍保留回音。
const handover=start('drought');
handover.s.rank=1;
handover.advance(112,false);
assert.equal(handover.s.petitions[0].kind,'cut');
handover.s.petitions[0].deadline+=360;
handover.advance(360,false);
act(handover,'career','confirm');
assert.equal(handover.s.rank,0);
assert(!handover.s.petitions.some(c=>c.kind==='cut'));
assert(handover.s.reply>handover.s.turn);
act(handover,'career','next');
assert(handover.s.reply>0);
denied(handover,'case','divide');
handover.advance(12,false);
assert.equal(handover.s.reply,0);
assert.equal(handover.s.cut,0);

console.log('通过七剧本与四出身、快进与重放、实际地图营造、官运、三位水案经办、跨年升降职与移交、请留三年再邀及入京与撤职两结局。');
