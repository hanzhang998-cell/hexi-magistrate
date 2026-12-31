'use strict';
// 首年走完整任职与存档。百年试算另以 1,200 个独立月结核查每代户号、谱系和人口守恒。
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const K=SocietyKin;
const kin=(g,id)=>assert(g.act('society','kin:'+id),id);
const open=g=>assert(g.act('society','open'));
const run=(g,n)=>assert.equal(g.advance(n,false).ran,n);
function deny(g,id){
  const before=JSON.stringify(g.s),file=g.file();
  assert.equal(g.act('society','kin:'+id),false,id);
  assert.equal(JSON.stringify(g.s),before,id);
  assert.equal(g.file(),file,id);
}
function replay(g){
  const saved=g.file(),copy=load(saved);
  assert.equal(copy.file(),saved);
  assert.deepEqual(copy.s.society,g.s.society);
  assert.deepEqual(copy.s.families,g.s.families);
  assert.deepEqual(copy.s.villages,g.s.villages);
  return copy;
}
function census(s){
  const k=s.society.kin;
  assert.equal(k.rows.length,120);
  let count=0;
  for(const [i,h] of k.rows.entries()){
    const r=s.villages.rows[i],f=s.families[i],member=id=>h.people[id-1];
    assert.equal(h.id,r.id);assert.equal(h.id,f.id);
    assert(!member(h.head).died);assert.equal(f.name,member(h.head).name);
    assert(!member(h.pupil).died);assert.equal(r.child,member(h.pupil).name);
    if(r.work)assert(h.helper&&!r.lost&&!member(h.helper).died);
    if(r.work&&r.school)assert.notEqual(h.helper,h.pupil);
    if(h.helper){assert(!member(h.helper).died);assert.equal(r.helper,member(h.helper).name)}
    for(const p of h.people){
      if(!p.died)count++;
      if(p.parent){
        const parent=member(p.parent);
        assert.equal(p.gen,parent.gen+1);
        assert(p.born-parent.born>=18*12);
      }
      if(p.mate)assert.equal(member(p.mate).mate,p.id);
      if(p.child)assert.equal(member(p.child).gen,p.gen+1);
    }
    assert(f.money>=0&&f.grain>=0);
  }
  assert.equal(k.population,count);
  assert.equal(count,k.initial+k.marriages+k.births+(k.guardians||0)-k.deaths);
}
function scratch(){
  const g=start();
  g.s.society={events:[]};K.init(g.s);
  return g;
}
function settle(s,m){
  s.turn=30*m;s.day=30*((m-1)%12+1);s.year=Math.ceil(m/12);
  K.month(s);
}
const assets=(f,r)=>[f.id,f.money,f.grain,f.field,r.extra,r.debt,r.home];

// 原册的姓名、工作、学费和居住地沿用。中途开册不能补收当月以前的费用。
{
  const g=start(),s=g.s,r=s.villages.rows[0],f=s.families[0];
  assert(g.act('villages','study:1'));assert(g.act('villages','hire:1'));
  assert(g.act('villages','move:1:city'));run(g,30);
  assert(r.studied&&r.school&&r.wage);
  const before=JSON.stringify([r,f,s.money,s.grain,s.homes]);
  assert(!s.society);open(g);K.init(s);
  assert.equal(JSON.stringify([r,f,s.money,s.grain,s.homes]),before);
  const h=s.society.kin.rows[0];
  assert.equal(h.people[h.pupil-1].course,r.studied);
  assert.equal(h.people[h.helper-1].name,r.helper);
  assert.equal(r.home,'city');
  run(g,30);assert(r.work&&r.school);assert.equal(s.society.months,1);
  census(s);replay(g);
}

// 姓名沿用原户。婚书只交一次礼钱，合法旧政令与新操作不能重复雇用、重复报名。
{
  const g=start(),s=g.s,r=s.villages.rows[0],f=s.families[0];
  open(g);
  const k=s.society.kin,h=k.rows[0],office=[s.money,s.privateMoney,s.grain,s.homes];
  const wealth=Math.round(f.money*100),count=k.population;
  kin(g,'match:1');
  assert.equal(Math.round(f.money*100),wealth-30);
  assert.equal(k.population,count+1);assert.equal(k.marriages,1);
  assert.deepEqual([s.money,s.privateMoney,s.grain,s.homes],office);
  kin(g,'policy:study');kin(g,'study:1');kin(g,'hire:1');
  assert(!g.act('villages','study:1'));assert(!g.act('villages','hire:1'));
  for(const id of ['match:1','hire:1','study:1','match:0','match:01','match:500','hire:1:','hire:1\n',
    'policy:study','policy:constructor','policy:','policy:job','policy:jobs:','move:1:city'])deny(g,id);
  run(g,30);assert(r.work&&r.wage&&r.school&&r.studied);
  kin(g,'leave:1');assert(r.leave);
  const copy=replay(g);
  run(copy,330);run(g,330);
  assert.equal(s.review.stage,'draft');
  assert.deepEqual(copy.s.society,s.society);
  assert(k.deaths>0&&k.births>0&&k.successions>0);
  assert(h.people[2].child);assert(r.learned);
  census(s);replay(g);
  console.log('首年',K.summary(s),'婚入',k.marriages,'故去',k.deaths,'自主工学',k.decisions);
}

// 独立核对户产交割，不受同日税费及其他月份交易影响。
{
  const g=scratch(),s=g.s,k=s.society.kin;
  assert(K.act(s,'policy:manual'));
  const h=k.rows.find(p=>p.people[0].end>0&&p.people[0].end<=12);
  assert(h);
  const f=s.families[h.id-1],r=s.villages.rows[h.id-1];
  r.debt=2;r.extra=4;
  s.society.trade={accounts:{[h.id]:{debt:125,lease:{x:-38,z:-20}}}};
  const before=assets(f,r),old=f.name;
  settle(s,h.people[0].end);
  assert.deepEqual(assets(f,r),before);
  assert.equal(h.inheritance.length,1);assert.equal(h.head,h.people[0].child);
  const x=h.inheritance[0];
  assert.deepEqual([x.money,x.grain,x.field,x.extra,x.debt],before.slice(1,6));
  assert.equal(x.silverDebt,1.25);assert(x.leased);
  assert.equal(s.society.trade.accounts[h.id].debt,125);
  assert.notEqual(f.name,old);
  const data=JSON.stringify(s);
  K.month(s);K.init(s);assert.equal(JSON.stringify(s),data);
  const ui={act:(_,t)=>t,pick:(_,v,t)=>t,esc:String};
  const html=K.render(s,{house:String(h.id)},ui);
  assert(html.includes('家产交割')&&html.includes(old)&&html.includes(f.name));
  assert.equal(JSON.stringify(s),data);
}

// 原契署旧名。交换所得的地也归新户主，旧址已归县衙，不得补记一笔承业。
for(const story of ['town','drought']){
  const g=start(story),{s}=g,T=ReignTenure,initial=s.year;
  assert(g.act('land','swap:44:-32:1'));
  const {x,z,toId:id}=s.tenure.history[1],f=s.families[id-1];
  const first=f.name,raw=JSON.stringify(s.tenure),receipt=T.received(s,id,first);
  assert.equal(id,94);assert(receipt>0);
  assert.equal(T.cell(s,x,z).owner,first);
  replay(g);open(g);run(g,360);
  assert(g.act('career','confirm'));assert(g.act('career','next'));
  run(g,59);assert.equal(f.name,first);
  run(g,1);assert.notEqual(f.name,first);
  assert.equal(T.cell(s,45,-32).owner,f.name);
  assert.equal(T.cell(s,x,z).owner,f.name);
  assert.equal(T.received(s,id,f.name),0);
  assert.equal(T.received(s,id,first),receipt);
  assert.equal(T.history(s,44,-32).length,1);
  const trace=T.history(s,x,z);
  assert.deepEqual(trace.map(z=>z.action),['拨地','承业']);
  assert.deepEqual([trace[1].year,trace[1].day,trace[1].turn,trace[1].from,trace[1].to],
    [initial+1,60,420,first,f.name]);
  assert.equal(JSON.stringify(s.tenure.history.slice(0,2)),JSON.stringify(JSON.parse(raw).history));
  const wallet=f.money,paid=s.tenure.paid;
  const q=T.quote(s,[{x,z}]);
  assert(q.ok&&q.cost>0);assert.equal(q.owners[0].owner,f.name);
  assert(g.act('land','fair:'+x+':'+z+':1'));
  assert.equal(Math.round((f.money-wallet)*100),100*q.cost);
  assert.equal(s.tenure.paid,paid+q.cost);
  assert.equal(s.tenure.receipts.at(-1).owner,f.name);
  assert.equal(T.received(s,id,f.name),q.cost);
  assert.equal(T.received(s,id),receipt+q.cost);
  assert.deepEqual(T.history(s,x,z).map(z=>z.action),['拨地','承业','征地']);
  assert.deepEqual(T.history(replay(g).s,x,z),T.history(s,x,z));
}

// 同一笔工钱仍由原村落按旬发放。劝工影响下一旬的真实所得，手动政策不新增雇契。
{
  const g=scratch(),s=g.s;
  assert(K.act(s,'policy:manual'));settle(s,1);
  assert(s.villages.rows.every(r=>!r.work&&!r.school));
  assert(K.act(s,'policy:jobs'));settle(s,2);
  const i=s.villages.rows.findIndex(r=>r.work);
  assert(i>=0);
  const r=s.villages.rows[i],f=s.families[i],h=s.society.kin.rows[i],before=f.money;
  assert(h.hired&&h.reason.includes('短工'));assert.equal(r.wage,0);
  s.day=s.turn=70;
  ReignVillages.daily(s,g.model,g.ground);ReignVillages.daily(s,g.model,g.ground);
  assert(r.wage>0);assert.equal(Math.round((f.money-before)*100),r.wage);
  assert(ReignVillages.act(s,'resign:'+r.id));
  settle(s,3);assert(!r.work&&h.hold>=3);
  assert(!K.act(s,'hold:'+r.id));assert(K.act(s,'release:'+r.id));
  assert(K.act(s,'hold:'+r.id));assert(!K.act(s,'hold:'+r.id));
  assert(K.act(s,'release:'+r.id));
}

// 水土原册已记疫亡，当月不重复发薪或拨抚恤。安置后由另一名在籍成人接替。
{
  const g=start(),s=g.s;
  s.year=100;s.turn=99*360+1;s.society={};
  s.villages.rows[0].lost=true;
  K.init(s);
  const html=K.render(s,{}, {act:(_,t)=>t,pick:(_,v,t)=>t,esc:String});
  assert(html.includes('年岁未载'));assert(!html.includes('享年 -'));
  settle(s,99*12+1);census(s);
}
{
  const g=scratch(),s=g.s,k=s.society.kin,h=k.rows[0],r=s.villages.rows[0];
  assert(K.act(s,'policy:manual'));
  assert(K.act(s,'hire:1'));const old=h.helper;
  r.lost=true;r.work=false;r.wage=12;s.watershed.health.lost++;
  settle(s,1);assert.equal(h.helper,0);assert.equal(r.wage,0);assert(!r.work);
  assert.equal(h.people[old-1].cause,'疫殁');
  assert(!K.act(s,'hire:1'));
  assert(ReignWatershed.act(s,'kin',g.model,g.ground));
  const got=s.families[0].money;
  settle(s,2);
  assert.equal(s.families[0].money,got);assert(h.helper&&h.helper!==old&&!r.lost);
  assert(!ReignWatershed.act(s,'kin',g.model,g.ground));
  assert(K.act(s,'hire:1'));
  census(s);
}
// 原村落页和新族谱页共用同一人。既签短工的学员不能同时修课，反之亦然。
{
  const g=scratch(),s=g.s,r=s.villages.rows[0],h=s.society.kin.rows[0];
  h.helper=h.pupil;r.helper=r.child;
  assert(K.act(s,'hire:1'));
  assert(!ReignVillages.act(s,'study:1'));assert(!K.act(s,'study:1'));
  assert(ReignVillages.act(s,'resign:1'));
  assert(K.act(s,'study:1'));
  assert(!ReignVillages.act(s,'hire:1'));assert(!K.act(s,'hire:1'));
  assert(K.act(s,'quit:1'));
  h.people[h.pupil-1].born=1;
  assert(!K.act(s,'study:1'));assert(!ReignVillages.act(s,'study:1'));
}
{
  const {s}=scratch();
  for(let m=1;m<=1200;m++){
    settle(s,m);census(s);
    for(const h of s.society.kin.rows)assert(h.events.length<=18);
  }
  assert(s.society.kin.successions>=360);
  console.log('百年逐月族谱',K.summary(s),'人口、姓名、课籍、工契均可核对。');
}
