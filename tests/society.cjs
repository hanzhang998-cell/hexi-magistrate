'use strict';
// 全局命令、跨册账本、判决与存档。每条分支从同一份可分发存档载入。
const {load,terrain}=require('../scripts/domain-engine.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
require('../public/reign/domain-samples.js');
require('../public/reign/society-samples.js');
const sample=i=>load(JSON.stringify(ReignSocietySamples[i].game));
const run=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const issue=(g,type,...ids)=>ids.forEach(id=>assert(g.act(type,id),type+' '+id));
function deny(g,type,...ids){
  const before=JSON.stringify(g.s),save=g.file();
  for(const id of ids){
    assert.equal(g.act(type,id),false,String(id));
    assert.equal(g.file(),save);
    assert(JSON.stringify(g.s)===before,'拒绝命令污染状态 '+id);
  }
}
function verify(g){
  const other=load(g.file());
  assert.equal(other.file(),g.file());
  assert.deepEqual(other.s,g.s);
}
const funds=s=>[s.money,s.grain,s.privateMoney];
function reconcile(g,fn){
  const s=g.s,prev=s.ledger.length;
  let book=funds(s);
  fn();
  for(const line of s.ledger.slice(prev))book=book.map((n,i)=>n+line.delta[i]);
  assert.deepEqual(funds(s),book);
}
assert.equal(ReignSocietySamples.length,4);
for(const [i,row] of ReignSocietySamples.entries()){
  const data=fs.readFileSync('docs/simulation/世情存档/'+(i+1)+' · '+row.title+'.json','utf8');
  assert.equal(JSON.stringify(row.game),data);
  const g=sample(i);
  assert.equal(g.file(),data);verify(g);
  assert(ReignSociety.assess(g.s).reasons.every(r=>Number.isFinite(r.value)));
}
// 月末盗案立即记损，勘验前不许追缴。驳回后只能通过复核改判，不能反复领银。
{
  const g=sample(0),s=g.s,d=s.society,c=s.justice.cases[d.crime-1];
  assert.equal(c.kind,'theft');assert.equal(c.clue.silver,14);
  assert.deepEqual(s.ledger.find(a=>a.label==='转运失银').delta,[-14,0,0]);
  assert.equal(c.clue.area,'village');
  deny(g,'society','open','toString:1','__proto__:x',null,'resolve:1:2:grain','resolve:1:1:grain:');
  deny(g,'justice','judge:2','recover:2');
  const original=s.money;
  reconcile(g,()=>{
    issue(g,'justice','witness:2','reject:2','inspect:2');
    deny(g,'justice','recover:2');
    issue(g,'justice','reopen:2','judge:2','recover:2');
    deny(g,'justice','recover:2','reopen:2');
  });
  assert.equal(s.money,original+14-6-2);assert.equal(c.collected,14);verify(g);
  deny(load(g.file()),'justice','recover:2');
}
{
  const g=sample(0);
  issue(g,'justice','hire:6','custom:6:market:2:no:10');
  deny(g,'justice','assign:2');
  issue(g,'justice','custom:6:village:2:no:10','assign:2');
  run(g,4);assert.equal(g.s.justice.cases[1].status,'guilty');verify(g);
}
for(const id of ['grain','guard','visit','hear']){
  const g=sample(0),s=g.s,d=s.society;
  assert.equal(ReignSociety.remaining(s),'尚有 20 日');
  run(g,19);assert.equal(ReignSociety.remaining(s),'今日截止');
  const participants=d.crisis.ids,stock=s.grain,cash=s.money,merit=s.merit,contacts=s.influence;
  const prev=s.families.map(f=>f.grain);
  const action='resolve:1:1:'+id;
  reconcile(g,()=>issue(g,'society',action));
  assert.equal(d.resolved,1);assert.equal(d.crisis,null);deny(g,'society',action);
  assert.equal(stock-s.grain,id==='grain'?2*participants.length:0);
  assert.equal(cash-s.money,id==='guard'?6:id==='hear'?4:0);
  assert.equal(merit-s.merit,id==='visit'?2:0);assert.equal(contacts-s.influence,id==='hear'?1:0);
  for(const f of s.families)assert.equal(Math.round(100*(f.grain-prev[f.id-1])),id==='grain'&&participants.includes(f.id)?200:0);
  run(g,25);assert(!d.crisis);assert.equal(d.riots,0);verify(g);
}
{
  const g=sample(0),s=g.s,d=s.society;
  run(g,20);assert.equal(d.crisis.level,2);assert.equal(ReignSociety.remaining(s),'尚有 15 日');
  deny(g,'society','resolve:1:1:grain','resolve:1:2:visit');
  run(g,15);assert.equal(d.crisis.level,3);assert.equal(d.riots,1);
  deny(g,'society','resolve:1:3:hear','resolve:1:2:guard');
  reconcile(g,()=>run(g,10));assert(!d.crisis);
  assert.deepEqual(s.ledger.find(a=>a.label==='民变善后').delta,[0,-18,0]);
  assert.equal(d.resolved,0);verify(g);
}
// 原版六份任职中途启用均不追溯月结。锁阵和年考期间禁止隔页签令。
for(const [i,a] of ReignDomainSamples.entries()){
  const raw=JSON.stringify(a.game),g=load(raw),s=g.s;
  assert.equal(g.file(),raw);assert(!s.society);
  const money=funds(s),families=JSON.stringify(s.families);
  issue(g,'society','open');
  assert.equal(s.society.months,0);assert.equal(JSON.stringify(s.families),families);assert.deepEqual(funds(s),money);
  assert.deepEqual(JSON.parse(g.file()).journal.slice(0,-1),a.game.journal);
  if(i===1){
    issue(g,'border','manual','front');deny(g,'society','trade:release','kin:match:1');
    issue(g,'border','flank','hold');
  }
  run(g,30-(s.day-1)%30);assert.equal(s.society.months,1);
  if(s.review){
    deny(g,'society','trade:release');
    issue(g,'career','confirm');const old=g.file();
    issue(g,'career','next');run(g,30);
    assert.equal(ReignHistory.at(g,1,terrain.kind).file(),old);
    assert.equal(s.society.months,2);assert.equal(s.society.years.length,1);
  }
  verify(g);
}
console.log('世情联调通过 · 盗案跨辖与追缴、四种平息、逾期罢市与损粮、六份旧档开册、四试局及跨年回读');
