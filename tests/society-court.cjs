'use strict';
// 实际任职引擎，政令与月底均走统一入口。换任从旧版四阶官职存档中途开册。
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {start,load}=require('../scripts/domain-engine.cjs');
const C=SocietyCourt;
const tick=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const order=(g,id)=>assert(g.act('society','court:'+id),id);
const justice=(g,id)=>assert(g.act('justice',id),id);
const ui={act:(id,label,blocked)=>'<button id="'+id+'" '+(blocked?'disabled':'')+'>'+label+'</button>',
  pick:(k,v,label)=>'<button id="'+k+'.'+v+'">'+label+'</button>',esc:v=>v,jump:(k,label)=>label};
function deny(g,...ids){
  const before=JSON.stringify(g.s),file=g.file();
  for(const id of ids){
    assert.equal(g.act('society','court:'+id),false,id);
    assert.equal(JSON.stringify(g.s),before,'拒绝后状态有变 · '+id);
    assert.equal(g.file(),file,'拒绝后政令有变 · '+id);
  }
}
function opened(){
  const g=start();
  assert(g.act('society','open'));
  return g;
}
function replay(g){
  const c=load(g.file());
  assert.deepEqual(c.s,g.s);
  assert.equal(c.file(),g.file());
  return c;
}

{
  const g=start(),s=g.s;
  deny(g,'meet:j6');
  assert.equal(C.risk(s),0);
  assert.equal(C.render(s,{},ui),'');
  assert.equal(s.society,undefined);
  assert(g.act('society','open'));
  const before=JSON.stringify(s);
  C.init(s);C.month(s);
  assert.equal(C.risk(s),0);
  assert.equal(C.act(s,null),false);
  for(const t of ['people','politics','history','__proto__']){
    const html=C.render(s,{courtTab:t},ui);
    assert.doesNotMatch(html,/NaN|undefined|\[object Object\]/);
    if(t==='people'){
      for(const p of ReignJustice.personnel)assert(html.includes(p.name));
      for(const c of s.regions.counties)assert(html.includes(c.officer.name));
      assert.match(html,/probe:j6/);
    }
    if(t==='politics')assert(html.includes(ReignCareer.inspectors[s.career.term.inspector].name));
  }
  assert.equal(before,JSON.stringify(s));
  deny(g,'','__proto__:j1','constructor:j1','probe:j9','probe:j01','probe:j0','probe:r0-0','meet:r6-0',
    'nominate:j6','patron:j6','disclose:j6','withdraw','release:j6','side:guard:1','side:__proto__','hire:j6:0');
  const money=s.money,personal=s.privateMoney,expense=s.finance.expense,pending=s.finance.pending;
  order(g,'probe:j6');order(g,'nominate:j6');
  deny(g,'probe:j6','nominate:j6','nominate:j7','patron:j7');
  assert.equal(s.money,money-8);assert.equal(s.privateMoney,personal-3);
  assert.equal(s.finance.expense,expense+8);assert.equal(s.finance.pending,pending+8);
  assert.equal(s.justice.roster[6].visits,1);
  assert.equal(s.society.court.pending.due,30);
  tick(g,29);
  const copy=replay(g),control=load(g.file()),influence=s.influence;
  order(control,'withdraw');deny(control,'nominate:j6','withdraw');
  assert.equal(control.s.money,s.money); // 撤疏不退支银，也不重开年度名额
  for(const a of [g,copy,control])tick(a,1);
  assert.deepEqual(copy.s,s);
  assert.equal(s.society.court.pending,null);assert.equal(s.society.court.ties.j6.accepted,s.year);
  assert.equal(s.influence,influence+1);assert.equal(s.regions.service,1);
  assert.equal(s.justice.factions.elders,52);assert.equal(control.s.regions.service,0);
  const score=ReignCareer.score(s),base=ReignCareer.score(control.s);
  assert.equal(score.local,base.local);assert.equal(score.court,base.court+1);
  assert.match(C.render(s,{courtTab:'history',courtLog:'j6'},ui),/公荐罗春 · 实核 61 分/);
  replay(g);
}
{
  const g=opened(),s=g.s,j=s.justice;
  deny(g,'hire:j1','request:j6','request:j0');
  order(g,'request:j1');deny(g,'request:j1','hire:j1');
  tick(g,5);order(g,'hire:j1');assert.equal(j.clerk,1);
  deny(g,'hire:j6','limit:j1','release:j6');
  order(g,'release:j1');order(g,'hire:j8');justice(g,'delegate:full');
  assert.equal(C.risk(s),60);
  assert.equal(ReignSociety.assess(s).reasons.find(v=>v.name==='吏治').value,10);
  const publicCopy=load(g.file()),cost=publicCopy.s.money;
  order(publicCopy,'disclose:j8');deny(publicCopy,'disclose:j8');
  assert.equal(C.risk(publicCopy.s),0);assert.equal(publicCopy.s.money,cost-6);
  tick(g,25);tick(publicCopy,25);
  assert.equal(s.society.court.warning,s.year);
  assert.equal(s.trust,publicCopy.s.trust-2);assert.equal(s.merit,publicCopy.s.merit-4);
  tick(g,30);assert.equal(s.society.court.events.filter(e=>e.text.includes('御史申诫')).length,1);
  order(g,'limit:j8');assert.equal(j.power,1);assert.equal(C.risk(s),36);
  order(g,'release:j8');assert.equal(j.clerk,-1);assert.equal(C.risk(s),0);
  replay(g);
}
{
  // 先联署，后调任截留公帑。联署人被免职时，申请人不能沿用其签押。
  const g=opened(),s=g.s;
  order(g,'side:silk');assert.equal(s.regions.side,'silk');
  deny(g,'side:guard');assert(!g.act('regions','side:water'));
  order(g,'meet:j3');deny(g,'meet:j3','cool:j3');
  order(g,'probe:j7');order(g,'nominate:j7');
  assert.equal(s.society.court.pending.witness,'j3');
  const clear=load(g.file());tick(clear,30);
  assert.equal(clear.s.society.court.ties.j7.accepted,s.year);
  assert.deepEqual(clear.s.society.court.ties.j7.witness,{key:'j3',name:'秦岳'});
  assert.match(C.render(clear.s,{courtPerson:'j3'},ui),/曾联署举荐张梁/);
  order(g,'hire:j3');
  for(const id of ['delegate:full','draft:patrol','seal'])justice(g,id);
  tick(g,1);
  const q=s.justice.cases.find(c=>c.kind==='loss');
  assert(q);assert.equal(C.risk(s),64);
  justice(g,'assign:'+q.id);assert.equal(C.risk(s),94);
  order(g,'limit:j3');tick(g,3);
  assert.equal(q.status,'open');
  for(const v of ['inspect','judge','impeach'])justice(g,v+':'+q.id);
  deny(g,'hire:j3','probe:j3','meet:j3','disclose:j3');
  assert.equal(s.justice.roster[3].fired,true);
  tick(g,26);assert.equal(s.society.court.ties.j7.accepted,undefined);
  assert.match(s.society.court.events[0].text,/秦岳已撤署/);
  replay(g);
}
{
  const g=opened(),s=g.s,privateMoney=s.privateMoney;
  order(g,'meet:j6');order(g,'patron:j6');
  assert.equal(C.risk(s),18);
  assert.equal(s.privateMoney,privateMoney-22);
  const local=s.influence;tick(g,30);
  assert.equal(s.influence,local+2);assert.equal(s.regions.service,0);
  assert.equal(s.regions.pending.length,1);
  assert.match(s.regions.pending[0].title,/私荐罗春/);
  tick(g,14);assert.equal(s.regions.penalty,0);
  const before=s.privateMoney;tick(g,1);
  assert.equal(s.privateMoney,before-15);assert.equal(s.regions.penalty,4);
  assert.equal(s.regions.suspended-s.turn,45);
  deny(g,'side:guard');tick(g,44);deny(g,'cool:j6');tick(g,1);
  order(g,'cool:j6');deny(g,'meet:j6');replay(g);
}
{
  // 载入四阶任职的旧档，先开六曹，再开世情。旧任的荐疏不得错误发给新任。
  const raw=readFileSync(join(__dirname,'../docs/city/示例存档/三 · 经略使都会.json'),'utf8');
  const g=load(raw),s=g.s;
  assert.equal(s.society,undefined);
  assert(g.act('domains','open:normal')&&g.act('society','open'));
  const kept=load(g.file()),c=kept.s.regions.counties[2],skill=c.officer.skill;
  order(kept,'probe:r2-0');order(kept,'nominate:r2-0');tick(kept,30);
  assert.equal(c.officer.skill,skill+2);
  order(g,'probe:r0-0');order(g,'nominate:r0-0');
  assert(g.act('regions','audit:linze'));tick(g,3);
  assert.equal(s.regions.counties[0].succession,1);
  deny(g,'probe:r0-0','meet:r0-0');
  order(g,'probe:r0-1');tick(g,27);
  const b=s.society.court;
  assert.equal(b.ties['r0-0'],undefined);assert.equal(b.ties['r0-1'].accepted,undefined);
  assert.match(b.events[0].text,/已离任/);assert.match(b.events[1].text,/苏怀恕交印/);
  replay(g);
}
{
  const g=opened(),s=g.s;
  tick(g,350);justice(g,'visit:6');order(g,'probe:j6');
  const oneDayLate=load(g.file());tick(oneDayLate,1);deny(oneDayLate,'nominate:j6');
  order(g,'nominate:j6');
  assert.equal(s.society.court.pending.due,360);
  tick(oneDayLate,9);
  tick(g,10);assert(s.review);deny(g,'withdraw','side:guard','meet:j6');
  assert.equal(s.society.court.pending,null);
  assert.equal(s.society.court.ties.j6.accepted,1);
  assert.equal(s.review.court,oneDayLate.s.review.court+1);
  assert.equal(s.regions.years.at(-1).service,s.regions.service);
  assert.equal(s.regions.service,oneDayLate.s.regions.service+1);
  assert(g.act('career','confirm')&&g.act('career','next'));
  const old=JSON.stringify([s.career.years[0],s.regions.years[0]]);
  deny(g,'nominate:j6','patron:j6');
  order(g,'probe:j7');order(g,'nominate:j7');
  tick(g,30);assert.equal(JSON.stringify([s.career.years[0],s.regions.years[0]]),old);
  replay(g);
}
console.log('官场通过 · 实名履历、权限、请命聘任、撤署、亲疏与回避、私荐追责、换任、岁末封册和读档重演。');
