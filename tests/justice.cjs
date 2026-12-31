'use strict';
const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const file of ['water','economy','career','affairs','city','frontier','households','private-works','borough','tenure','employment','education','civic','industry','justice','reign'])
  require('../public/reign/'+file+'.js');
const J=ReignJustice;
const ui={act:(id,label)=>label,pick:(_k,_v,label)=>label,esc:t=>t,jump:(_k,label)=>label};
function fixture(){
  const g=Reign.govern(),{s,model,ground}=g;
  s.domains={mode:'normal',alert:0};
  ReignIndustry.init(s);J.init(s);
  const j=s.justice;
  const log=text=>s.log.push({text});
  function issue(...ids){
    for(const id of ids)assert(J.act(s,id,model,ground,log),id);
  }
  function reject(...ids){
    for(const id of ids){
      const before=JSON.stringify(s);
      assert.equal(J.act(s,id,model,ground,log),false,id);
      assert.equal(JSON.stringify(s),before,'失败有副作用 '+id);
    }
  }
  function step(n){
    for(let t=0;t<n;t++){
      J.daily(s,model,ground,log);
      J.daily(s,model,ground,log);
      s.turn++;s.day=s.day%360+1;if(s.day===1)s.year++;
    }
  }
  return {g,s,j,log,issue,reject,step};
}
{
  const {s,j,issue,reject,step}=fixture();
  reject('hire:0','recommend:0','hire:1','hire:9','delegate:full','hire:__proto__','judge:1','judge:0','reopen:1');
  issue('visit:1','visit:1','recommend:1');reject('recommend:1','visit:1');step(4);reject('hire:1');
  step(1);issue('hire:1','delegate:normal','assign:1');step(2);
  assert.equal(j.cases[0].status,'assigned');step(1);
  assert.equal(j.cases[0].status,'guilty');assert(j.cases[0].inspected);
  assert.equal(j.cases[0].verdicts[0].actor,'孟云生');
  issue('dismiss','hire:4');assert.equal(s.privateMoney,56);
  reject('judge:1','recover:1');
}
{
  const {s,j,issue,reject,step}=fixture(),start=s.money;
  issue('hire:3','delegate:full','draft:patrol','discuss','seal');
  reject('draft:relief','amend:patrol:market:4:15','seal','impeach:1');
  step(10);
  const d=j.orders[0];assert.equal(j.paid,12);assert.equal(d.spent,12);assert.equal(j.cases.length,2);
  assert.equal(j.cases[1].amount,undefined);
  assert.doesNotMatch(J.render(s,{tab:'cases',case:2},ui),/共缺|侵吞|短款.*4 两/);
  issue('inspect:2','judge:2','recover:2','impeach:2');
  assert.equal(j.recovered,4);assert.equal(s.money,start+j.balance);
  reject('hire:3','recover:2','impeach:2','rebuke:2','inspect:2');
  issue('pause','amend:patrol:pass:4:15','resume');
  step(5);assert.equal(j.paid,16);assert.equal(d.status,'closed');assert.equal(j.cases.length,2);
  assert.equal(j.clerk,-1);assert.equal(j.mode,'self');
  assert(j.records.some(t=>t.officer==='秦岳'));assert(j.records.some(t=>t.officer==='县令'));
}
{
  const {s,j,issue,reject,step}=fixture();
  issue('hire:3','delegate:full','favor:1','assign:1');
  step(3);const c=j.cases[0];
  assert.equal(c.status,'innocent');assert(!c.inspected);
  reject('reopen:1');issue('inspect:1','reopen:1');reject('reject:1');
  issue('judge:1');assert.deepEqual(c.verdicts.map(v=>v.guilty),[false,true]);
  assert.equal(c.verdicts[0].actor,'秦岳');assert.equal(c.verdicts[1].actor,'县令亲断');
  assert.equal(j.factions.merchants,56);
  step(109);assert.equal(j.cases[1].rank,1);assert.equal(s.rank,0);
  reject('witness:2','inspect:2','judge:2','assign:2','favor:2');
  issue('refer:2');step(6);
  assert.equal(j.cases[1].status,'innocent');reject('refer:2');
}
{
  const {s,j,step,issue,reject}=fixture();
  issue('hire:5','custom:4:village:2:no:10','draft:relief','seal');
  const d=j.orders[0],before=s.money;
  step(1);assert.equal(d.status,'paused');assert.equal(s.money,before);assert.equal(j.paid,0);
  issue('amend:relief:market:4:15','resume');step(1);assert.equal(d.status,'paused');
  assert.equal(j.paid,0);assert.equal(s.money,before);
  issue('custom:4:all:1:no:5','resume');step(1);assert.equal(j.paid,0);
  s.order=36;
  issue('custom:4:all:1:yes:5','resume');
  const grain=s.grain;step(15);assert.equal(j.paid,12);assert.equal(s.grain,grain-18);
  issue('write:muster','repeal');reject('resume','discuss','seal');
  assert(J.render(s,{tab:'records'},ui).includes('超出授权预算'));
}
{
  const {s,j,log,issue,step}=fixture();
  issue('hire:3','delegate:full','draft:patrol','seal');
  step(1);issue('inspect:2','judge:2','recover:2');step(6);
  issue('inspect:3','judge:3','recover:3','rebuke:3');step(20);
  assert.equal(j.cases.length,3);assert.equal(j.recovered,4);assert(j.recovered<=j.paid);
  s.officer='civil';s.day=35;
  ReignAffairs.daily(s,log);
  assert(j.records.some(r=>r.officer==='主簿杜蘅'&&r.subject==='东市争契'));
}
{
  const g=Reign.govern();assert(g.act('office','civil'));g.advance(77,false);
  assert.equal(g.s.justice,undefined);
  assert.deepEqual(g.s,Reign.load(g.file()).s);
}
console.log('司法通过 · 人事、授权退回、议政修订、证词物证、复核、截留追缴、逾权移交与旧案留痕。');
