'use strict';
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const B=ReignBorder;
const give=(g,...ids)=>{for(const id of ids)assert(g.act('border',id),id)};
const tick=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const deny=(g,id,module='border')=>{
  const frozen=JSON.stringify([g.s,g.file()]);
  assert.equal(g.act(module,id),false,module+' '+id);
  assert.equal(JSON.stringify([g.s,g.file()]),frozen);
};
function stable(g){
  const copy=load(g.file());
  assert.equal(copy.file(),g.file());
  assert.deepEqual(copy.s,g.s);
  return copy;
}
function check(s){
  const b=s.border;
  const all=[...b.roster,...b.wounded,...b.prisoners,...b.fallen];
  assert.equal(new Set(all.map(p=>p.id)).size,all.length);
  for(const k of ['cash','grain','gear','horses','battles','wins','morale','pensions'])
    assert(Number.isSafeInteger(b[k])&&b[k]>=0,k);
  assert.equal(s.living.people.length+s.families.length,s.homes);
}
{
  const g=start(),s=g.s,b=s.border;
  const homes=s.homes,initial=b.roster.length;
  const family=s.living.people.find(p=>p.id===b.roster[initial-1].id+1),before=family.money;
  give(g,'recruit','supply','scout');
  assert.equal(b.roster.length,initial+4);assert.equal(s.homes,homes);check(s);
  assert.equal(Math.round(family.money*100),Math.round(before*100)+300);
  deny(g,'scout');deny(g,'verify');
  tick(g,1);deny(g,'verify');tick(g,1);give(g,'verify');deny(g,'verify');
  assert.equal(b.news.filter(n=>n.due<=s.turn).length,5);
  const stores=[b.grain,b.gear],clock=s.turn,days=s.regions.days;
  const quick=stable(g);
  const auto=stable(g);
  give(g,'manual');
  assert(B.commanding(s));
  const q=b.battle;
  assert.equal(b.grain,stores[0]-q.grain);assert.equal(b.gear,stores[1]-q.gear);
  assert.equal(g.advance(30,false).ran,0);
  for(const id of ['manual','recruit','supply','secret','escort','ransom','scout','__proto__'])deny(g,id);
  deny(g,'report:linze','regions');deny(g,'guard','economy');deny(g,'order:hay','industry');
  give(g,'front');stable(g);
  assert.equal(g.advance(3,false).ran,0);assert.equal(s.turn,clock);
  give(g,'flank','hold');
  assert(!B.commanding(s));deny(g,'quick');
  give(quick,'quick');give(auto,'auto');
  tick(g,2);assert.equal(b.battles,0);assert.equal(b.roster.length,q.troops);stable(g);
  tick(g,1);tick(quick,3);tick(auto,3);
  assert.equal(s.turn,clock+3);assert.equal(s.regions.days,days+3);
  assert.equal(b.battles,1);assert.equal(b.wins,1);check(s);
  const rec=b.records[0];
  assert.equal(rec.finish-rec.start+1,3);
  assert.equal(b.roster.length,q.troops-rec.dead-rec.wounded-rec.captured);
  for(const twin of [quick,auto]){
    const k=twin.s.border;
    assert.deepEqual({...k.records[0],mode:null},{...rec,mode:null});
    for(const name of ['roster','cash','grain','gear','horses','fallen','prisoners','wounded','merit'])
      assert.deepEqual(k[name],b[name]);
    assert.deepEqual(twin.s.regions,s.regions);
  }
  assert.equal(b.grain,stores[0]-q.grain);assert.equal(b.gear,stores[1]-q.gear);
  deny(g,'manual');deny(g,'quick');deny(g,'auto');
  const kin=s.living.people.find(p=>p.id===b.fallen[0].id),silver=kin.money,publicMoney=s.money;
  give(g,'pension');deny(g,'pension');
  assert.equal(s.money,publicMoney-4*rec.dead);assert.equal(Math.round(kin.money*100),Math.round(silver*100)+400);
  tick(g,19);assert.equal(b.wounded.length,rec.wounded);
  tick(g,1);assert.equal(b.wounded.length,0);
  tick(g,5);assert.equal(b.battles,1);assert.equal(b.paid,Math.ceil(b.roster.length/2));
  stable(g);
}
{
  const g=start('border'),s=g.s,b=s.border;
  give(g,'manual','hold','quick');
  assert.equal(g.advance(30,true).ran,3);assert.equal(b.battles,1);
  assert.equal(b.wins,0);
  assert(b.prisoners.length>0);check(s);
  const costs=6*b.prisoners.length,initial=s.money;
  give(g,'ransom');assert.equal(s.money,initial-costs);assert.equal(b.prisoners.length,0);
  deny(g,'ransom');give(g,'pension');deny(g,'pension');
  stable(g);
  tick(g,76);assert(b.front);
  give(g,'auto');tick(g,3);assert.equal(b.battles,2);
  assert.notDeepEqual(b.records[1].orders,b.records[0].orders);
  assert.equal(b.records[1].type,1);check(s);stable(g);
}
{
  const g=start(),s=g.s,b=s.border;
  deny(g,'assist');deny(g,'mounts');
  const c=ReignRegions.county(s,'yumen'),silver=c.money,local=c.grain,reserve=c.reserve;
  give(g,'trade','water','escort');
  assert.equal(c.money,silver-24);assert.equal(c.grain,local+16);
  assert.equal(s.market.guardUntil,s.turn+30);
  for(const id of ['assist','trade','pasture','escort','water'])deny(g,id);
  assert(g.act('industry','order:hay'));tick(g,3);
  assert(g.act('industry','order:horse'));tick(g,8);
  assert.equal(s.industry.stock.horse,4);
  give(g,'mounts');deny(g,'mounts');
  assert.equal(b.horses,8);assert.equal(s.industry.stock.horse,0);assert.equal(s.industry.arms,4);
  tick(g,19);give(g,'assist','pasture');
  assert.equal(c.reserve,reserve-6);assert.equal(b.horses,12);
  give(g,'quick');assert.equal(b.battle.ally,6);assert.equal(b.helper,0);
  tick(g,3);stable(g);
}
{
  const g=start(),s=g.s,b=s.border;
  deny(g,'truce');give(g,'permit');deny(g,'permit');tick(g,4);deny(g,'truce');tick(g,1);
  give(g,'truce');deny(g,'truce');deny(g,'secret');deny(g,'quick');
  assert.equal(b.truce,s.turn+90);assert.equal(s.regions.pending.length,0);
  tick(g,90);assert.equal(s.regions.censure,0);
  stable(g);
}
{
  const g=start(),s=g.s;
  give(g,'secret');deny(g,'secret');assert.equal(s.regions.pending.length,1);
  tick(g,14);assert.equal(s.regions.censure,0);tick(g,1);
  assert.equal(s.regions.censure,1);assert.equal(s.regions.penalty,4);
  assert.equal(s.regions.suspended,s.turn+45);
  tick(g,45);assert.equal(ReignRegions.authority(s),s.rank);
  stable(g);
}
{
  const g=start(),s=g.s,b=s.border;
  s.money=0;s.grain=0;b.grain=0;
  for(const id of ['manual','quick','auto','recruit','supply','scout','permit','train'])deny(g,id);
  b.grain=30;s.day=359;
  deny(g,'manual');
}
{
  const g=start('drought'),s=g.s,b=s.border;
  const ui={act:()=>'',pick:()=>'',jump:()=>'',esc:v=>v};
  give(g,'scout');tick(g,2);give(g,'verify');
  const text=B.render(s,{borderTab:'pact'},ui);
  assert(text.includes('2年1月1日 事发　2年1月3日 抵达'));
  give(g,'quick');tick(g,3);
  assert(B.render(s,{borderTab:'records'},ui).includes('2年1月3日 至 2年1月5日'));
  if(b.prisoners.length)give(g,'ransom');
  give(g,'pension');tick(g,85);give(g,'coach');
  assert(b.coach);deny(g,'coach');
  stable(g);
}
{
  // 军需失衡仍可单补军饷、购军粮、修械。军册占满而银不足时先赎回一户。
  const g=start(),s=g.s,b=s.border;
  b.cash=180;b.grain=0;b.gear=0;s.grain=0;
  deny(g,'supply');deny(g,'quick');give(g,'ration','forge','quick');tick(g,3);
  assert(b.prisoners.length>=2);s.money=6;
  const count=b.prisoners.length;
  give(g,'ransom');assert.equal(b.prisoners.length,count-1);assert.equal(s.money,0);
  b.cash=0;s.money=36;give(g,'wages');assert.equal(b.cash,36);
}
console.log('边防军政通过军户饷银、给恤赎俘、三种指挥共用三日、锁阵读档、军马调拨、护商及越权追责。');
