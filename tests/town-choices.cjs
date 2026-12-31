'use strict';
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const C=SocietyTownChoices,K=SocietyTownKin,J=ReignEmployment,E=ReignEducation;
const town=s=>s.society.town;
const who=(s,id)=>s.living.people.find(p=>p.id===id);
const child=(s,id)=>E.child(s,id);
const worker=(s,id)=>s.employment.workers[id];
const choice=(s,id)=>town(s).rows[id].choice;
const act=(g,id)=>assert(g.act('society','town:'+id),id);
const tick=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const money=p=>Math.round(p.money*100);
const empty={hire:0,swap:0,train:0,book:0,craft:0,cost:0};
function game(open=true){
  const g=start();
  assert(g.act('society','open'));
  if(open)act(g,'open');
  return g;
}
function deny(g,...ids){
  for(const id of ids){
    const before=JSON.stringify([g.s,g.file()]);
    assert.equal(g.act('society','town:'+id),false,id);
    assert.equal(JSON.stringify([g.s,g.file()])===before,true,'无效命令改写了账簿 '+id);
  }
}
function unique(s){
  const seen=new Set(),school=new Set();
  for(const h of s.employment.sites){
    assert(h.ids.length<=h.capacity&&(!h.ids.length||h.open));
    for(const id of h.ids){
      assert(!seen.has(id));
      assert.equal(worker(s,id).site,h.key);assert(worker(s,id).distance>=0&&worker(s,id).distance<=J.limit);
      seen.add(id);
    }
  }
  for(const h of s.education.schools){
    assert(h.ids.length<=h.capacity);
    for(const id of h.ids){
      assert(!school.has(id));assert.equal(child(s,id).school,h.key);school.add(id);
    }
  }
  assert.equal(s.employment.employed,seen.size);
  assert.equal(s.living.people.length,Object.keys(town(s).rows).length);
  for(const p of s.living.people){
    assert(p.money>=0);assert.equal(!!worker(s,p.id).site,seen.has(p.id));assert.equal(!!child(s,p.id).school,school.has(p.id));
    const c=choice(s,p.id);
    assert(c.reason&&!/undefined|NaN/.test(c.reason+c.study+c.work));
    if(c.hold)assert.equal(c.kind,'');
    if(c.kind)assert(town(s).rows[p.id].events.some(b=>b.includes(c.action)));
  }
}
function replay(g){
  const copy=load(g.file()).s;
  for(const key of ['living','employment','education','society','ledger'])assert.deepEqual(copy[key],g.s[key]);
}
function build(g){
  for(const [tool,x,z] of [['workshop',14,8],['school',14,12]])assert(g.act('build',[g.model.plan(tool,x,z)]));
}
{
  const g=game(false),s=g.s;
  assert(!town(s));assert(!C.month(s));deny(g,'hold:121');
  assert(g.act('education','enroll:121:basic'));assert(g.act('education','leave:121'));
  assert(g.act('employment','train:122:木匠'));
  const before=JSON.stringify([s.money,s.education,s.living,s.employment]);act(g,'open');
  assert.equal(JSON.stringify([s.money,s.education,s.living,s.employment])===before,true);
  assert(choice(s,121).hold&&choice(s,122).hold);
  deny(g,'open','hold:121','hold:0122','release:123','hold:0','hold:1','hold:120','hold:9999','hold:121:','policy:balance','policy:__proto__');
  act(g,'release:121');act(g,'hold:123');
  assert(g.act('living','invite'));unique(s);
  assert(choice(s,s.living.people.at(-1).id));
  tick(g,60);assert.equal(child(s,121).school,'');assert(child(s,121).declined);
  assert.equal(who(s,122).job,'木匠');assert(choice(s,123).hold);replay(g);
}
{
  const g=game(),s=g.s,a=town(s).choices;
  // 记录发薪、家事结束后的余额，避免把原体系收租或婚礼错算成自择支出。
  const real=C.month;
  let cash;
  C.month=s=>{
    cash=new Map(s.living.people.map(p=>[p.id,money(p)]));
    const school=s.education.spent,gov=s.money,aid=s.education.aid;
    const ok=real(s);
    assert.equal(s.education.spent,school);assert.equal(s.money,gov);assert.equal(s.education.aid,aid);
    for(const p of s.living.people)assert.equal(cash.get(p.id)-money(p),choice(s,p.id).kind==='train'?30:0);
    const snapshot=JSON.stringify([s.employment,s.education,town(s)]);
    assert.equal(real(s),false);
    assert.equal(JSON.stringify([s.employment,s.education,town(s)])===snapshot,true);
    return ok;
  };
  try{tick(g,30)}finally{C.month=real}
  unique(s);
  assert(a.last.hire>0&&a.last.train>0&&a.last.book>0);
  assert.equal(a.last.cost,30*a.last.train);assert.deepEqual(a.total,a.last);
  assert.equal(s.education.last.studied,0);
  const readers=s.education.schools[0].ids.slice();
  assert.equal(readers.length,a.last.book);
  for(const id of readers){
    assert.equal(choice(s,id).kind,'book');assert.equal(child(s,id).charged,0);
    assert.match(choice(s,id).study,/学费.*误工.*官助.*月扣/);
  }
  const id=readers[0];
  assert(g.act('education','leave:'+id));assert.equal(choice(s,id).kind,'');assert(choice(s,id).manual);
  const old=[196,266].map(id=>[worker(s,id).site,J.wage(s,who(s,id))]);
  tick(g,30);unique(s);
  assert.equal(child(s,id).school,'');assert.equal(child(s,id).charged,0);
  for(const id of readers.slice(1)){
    assert.equal(child(s,id).charged,2);assert.equal(child(s,id).progress.book,2);
    assert.equal(child(s,id).cost,child(s,id).fee+child(s,id).lost);
  }
  assert.equal(a.last.swap,2);
  [196,266].forEach((id,i)=>{
    assert.equal(choice(s,id).kind,'swap');
    assert.equal(worker(s,id).site,old[1-i][0]);
    assert(J.wage(s,who(s,id))>old[i][1]);
  });
  act(g,'policy:pause');tick(g,30);assert.deepEqual(a.last,empty);
  assert.equal(choice(s,196).kind,'');
  assert.equal(child(s,readers[1]).progress.book,4);
  act(g,'policy:balance');tick(g,270);unique(s);replay(g);
}
{
  const g=game(),s=g.s;build(g);act(g,'policy:work');
  assert(g.act('education','policy:aid'));
  tick(g,30);
  const a=town(s).choices,work=s.education.schools.find(v=>v.kind==='workshop');
  assert(a.last.craft>0&&work.ids.length>0);
  const id=work.ids[0];assert.equal(choice(s,id).kind,'craft');assert.equal(s.education.spent,0);
  assert.equal(child(s,id).charged,0);
  tick(g,30);assert(s.education.spent>0);assert.equal(child(s,id).progress.craft,4);
  assert.equal(child(s,id).cost,child(s,id).fee+child(s,id).lost-child(s,id).aid);
  tick(g,60);assert.equal(child(s,id).qualification,'工匠');assert(E.bonus(s,id)>0);
  unique(s);replay(g);
}
{
  const g=game(),s=g.s;build(g);act(g,'policy:study');tick(g,30);
  assert(town(s).choices.last.book>3);
  assert(s.education.schools.find(v=>v.kind==='school').ids.length>0);
  assert.equal(s.education.last.studied,0);unique(s);
}
{
  const g=game(),s=g.s;
  assert(g.act('education','delegate:basic'));
  act(g,'policy:study');tick(g,30);
  assert.equal(s.education.schools[0].ids.length,2);assert.equal(town(s).choices.last.book,0);
  assert.equal(s.education.last.studied,2);unique(s);
}
{
  // 解约后的原招工与自主求职都应让路，明确解锁后才竞争下一份雇契。
  const g=game(),s=g.s,key=worker(s,121).site;
  assert(key&&g.act('employment','quit:121'));
  assert(choice(s,121).manual&&choice(s,121).hold);
  tick(g,30);assert.equal(worker(s,121).site,null);
  tick(g,30);assert.equal(worker(s,121).site,null);
  act(g,'release:121');
  const other=s.employment.sites.find(h=>h.key===key).ids[0];
  assert(g.act('employment','quit:'+other));
  assert(J.offers(s,who(s,121)).some(v=>v.h.key===key));
  tick(g,30);assert.equal(worker(s,121).site,key);
  assert(!choice(s,121).hold&&!choice(s,121).manual);unique(s);replay(g);
}
{
  // 精确复现最后一步转签失败。两户和两个工场回到原状，试签的待业、脚程和事件一并撤销。
  const g=game(),s=g.s,t=town(s);
  act(g,'policy:pause');tick(g,60);act(g,'policy:balance');
  for(const h of Object.values(t.rows))h.choice.hold=![196,266].includes(h.id);
  for(const id of [196,266]){who(s,id).money=0;child(s,id).declined=true}
  s.turn=s.day=90;
  const before=structuredClone(s.employment),real=J.act;
  let switched=0;
  J.act=(s,m,ground,id,...args)=>{
    if(id.startsWith('hire:')&&++switched===2)return false;
    return real(s,m,ground,id,...args);
  };
  try{assert(C.month(s))}finally{J.act=real}
  assert.equal(switched,2);assert.deepEqual(s.employment,before);
  assert.deepEqual(t.choices.last,empty);unique(s);
}
{
  // 同一户、同一空位。依次改变谨慎程度、家庭租负、口粮价格和助学政策。
  const g=game(),s=g.s,t=town(s),p=who(s,121),h=t.rows[p.id];
  for(const r of Object.values(t.rows))r.choice.hold=r!==h;
  h.choice.workAt=9;p.money=.68;
  const head=h.people[h.head-1];
  const step=n=>{s.turn=s.day=30*n;assert(C.month(s))};
  head.trait='勤俭';step(1);
  assert.equal(child(s,p.id).school,'');assert.match(h.choice.study,/难以修完/);
  head.trait='顾家';p.address='-5,8';s.living.houses=[{x:-5,z:8,rent:.48}];step(2);
  assert.equal(child(s,p.id).school,'');assert.match(h.choice.reason,/房租 48 分/);
  p.address='old';s.living.houses=[];s.price=3.4;step(3);
  assert.equal(child(s,p.id).school,'');assert.match(h.choice.study,/难以修完/);
  assert(g.act('education','policy:aid'));step(4);
  assert.equal(child(s,p.id).school,'basic');assert.equal(h.choice.kind,'book');
  assert.equal(s.education.spent,0);assert.equal(p.money,.68);
}
{
  // 避免逐户穷举全县岗位和学校。百年模式沿用真实招工、开课、家计、婚育和换代，固定县外经济。
  const g=game(),s=g.s,months=process.argv.includes('--century')?1200:24;
  const offers=J.offers,quote=E.quote,startAt=performance.now();
  let highJobs=0,highLessons=0,jobCalls=0,schoolCalls=0;
  J.offers=(...a)=>{jobCalls++;return offers(...a)};
  E.quote=(...a)=>{schoolCalls++;return quote(...a)};
  try{
    for(let n=1;n<=months;n++){
      s.year=Math.floor((n-1)/12)+1;s.day=((n-1)%12+1)*30;s.turn=n*30;
      ReignCivic.month(s,g.model,g.ground,()=>{});
      ReignHomes.month(s,g.model,g.ground);K.month(s);
      jobCalls=schoolCalls=0;
      assert(C.month(s));
      highJobs=Math.max(highJobs,jobCalls);highLessons=Math.max(highLessons,schoolCalls);
      assert(jobCalls<=32&&schoolCalls<=84);
      if(!(n%12))unique(s);
    }
  }finally{J.offers=offers;E.quote=quote}
  const a=town(s).choices;
  assert.equal(a.lastMonth,months);assert.equal(a.total.train*30,a.total.cost);
  assert(a.total.book>0&&s.education.graduates>0);
  if(months===1200)assert(town(s).successions>0);
  console.log('城镇自择验证通过 · '+months+' 个月，月内最多向民生册查岗 '+highJobs+' 户、核学 '+highLessons+
    ' 次。工学与家计专项用时 '+Math.round(performance.now()-startAt)+' 毫秒。');
}
