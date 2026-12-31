'use strict';
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const E=ReignEducation,J=ReignEmployment;
const who=(s,id=121)=>s.living.people.find(p=>p.id===id);
const row=(s,id=121)=>s.society.town.rows[id];
const edu=(g,id)=>assert(g.act('education',id),id);
const town=(g,id)=>assert(g.act('society','town:'+id),id);
const tick=(g,n)=>assert.equal(g.advance(n,false).ran,n);
function fresh(old=false){
  const g=start();
  assert(g.act('society','open'));
  town(g,old?'open':'found');
  if(!old)town(g,'family');
  town(g,'policy:pause');
  return g;
}
function reject(g,id){
  const before=JSON.stringify([g.file(),g.s]);
  assert.equal(g.act('education',id),false,id);
  assert.equal(before===JSON.stringify([g.file(),g.s]),true,'拒绝时不可占名额、收费或改写家谱');
}
function check(s){
  const ids=new Set();
  for(const site of s.education.schools){
    assert(site.ids.length<=site.capacity);
    for(const id of site.ids){
      assert(!ids.has(id));ids.add(id);
      const c=E.child(s,id);assert(c);
      assert.equal(c.id,id);assert.equal(c.school,site.key);
      assert(!s.employment.workers[c.mid===row(s,c.house).head?c.house:c.house+'.'+c.mid]?.site);
    }
  }
  let count=0;
  for(const p of s.living.people){
    const h=row(s,p.id),all=E.members(s,p);
    assert.equal(all[0].mid,h.pupil);
    assert.deepEqual(all.map(c=>c.id),E.members(s,p.id).map(c=>c.id));
    for(const c of all){
      count++;
      assert.equal(c.house,p.id);assert.equal(E.member(s,p,c.mid),c);
      assert.equal(c.id,c.mid===h.pupil?p.id:p.id+'.'+c.mid);
      assert(!h.people[c.mid-1].died);
      assert.equal(ids.has(c.id),!!c.school);
    }
  }
  assert.equal(count,Object.keys(s.education.children).length);
}
function replay(g){
  const c=load(g.file()).s;
  for(const key of ['education','employment','living','ledger','society'])assert.deepEqual(c[key],g.s[key]);
}
{
  const g=fresh(true),s=g.s;
  edu(g,'enroll:121:basic');tick(g,30);
  const c=E.child(s,121),saved=structuredClone(c),pop=s.society.town.population;
  assert.equal(E.members(s,121).length,1);assert(!c.mid&&!c.house);
  town(g,'family');
  assert.equal(s.society.town.population,pop);
  assert.equal(E.member(s,121,row(s).pupil),c);
  for(const [key,value] of Object.entries(saved))assert.deepEqual(c[key],value);
  assert.deepEqual(s.education.schools[0].ids,[121]);check(s);replay(g);
}
{
  const g=fresh(),s=g.s,h=row(s),p=who(s),e=s.education,main=E.child(s,p),second=E.member(s,121,5);
  assert.equal(second.id,'121.5');assert.equal(second.house,121);assert.equal(E.age(s,second),12);
  assert.equal(main.mid,h.pupil);
  for(const id of ['enroll:121.50:basic','enroll:121.05:basic','leave:121.5','enroll:121.5:basic:'])reject(g,id);
  edu(g,'enroll:121:basic');
  const q=E.quote(s,second.id,'basic');assert.equal(q.reserved,42);assert.equal(q.cost,34);
  edu(g,'enroll:121.5:basic');reject(g,'enroll:121.5:basic');
  assert.deepEqual(e.schools[0].ids,[121,'121.5']);check(s);
  const fee=e.spent;
  assert.equal(E.deduction(s,p),0);assert.equal(e.spent,fee);
  edu(g,'leave:121.5');
  assert.equal(second.school,'');assert.equal(main.school,'basic');assert.deepEqual(e.schools[0].ids,[121]);
  edu(g,'enroll:121.5:basic');
  tick(g,30);
  assert.equal(main.progress.book,2);assert.equal(second.progress.book,2);
  assert.equal(e.last.fees,32);assert.equal(e.last.lost,44);
  assert.equal(Math.round(p.income*100),J.wage(s,p)-76);
  tick(g,150);
  assert.equal(e.graduates,2);
  for(const c of [main,second]){
    const m=h.people[c.mid-1];
    assert(c.qualification);assert.equal(c.qualification,m.qualification);
    assert.equal(c.completed,6);assert.equal(c.completed,m.completed);assert.equal(c.raise,m.raise);
    assert(!c.school);assert.equal(E.bonus(s,c),0);
    reject(g,'enroll:'+c.id+':basic');
  }
  assert.equal(J.detail(s,p).education,0);
  check(s);replay(g);
}
{
  // 家里只够一个自费名额，改行助学才够第二人。校方先有名额，月末才收一次钱。
  const g=fresh(),s=g.s,p=who(s),e=s.education;
  p.money=0;p.wage+=ReignHomes.expense(s)+50-J.wage(s,p);
  edu(g,'enroll:121:basic');
  const q=E.quote(s,'121.5','basic');
  assert.equal(q.available,8);assert.match(q.reason,/同户课费/);reject(g,'enroll:121.5:basic');
  edu(g,'policy:aid');edu(g,'enroll:121.5:basic');
  assert.equal(e.spent,0);assert.equal(e.aid,0);
  const cash=s.money;
  s.day=s.turn=30;
  assert(E.month(s,g.model,g.ground));
  assert.equal(e.last.studied,2);assert.equal(e.last.aid,54);assert.equal(E.deduction(s,p),22);
  assert.equal(e.reserve,46);assert.equal(cash-s.money,1);
  assert.equal(E.month(s,g.model,g.ground),false);assert.equal(E.deduction(s,p),22);
  edu(g,'policy:normal');s.turn=s.day=60;
  assert(E.month(s,g.model,g.ground));
  assert.equal(e.last.studied,1);assert.equal(e.last.paused,1);
  assert.equal(E.deduction(s,p),42);assert.equal(E.child(s,'121.5').progress.book,2);
  assert.equal(E.child(s,'121.5').charged,1);check(s);
}
{
  const g=fresh(),s=g.s;
  const site='workshop@14,8',id='173.3';
  town(g,'hold:173');
  assert(g.act('build',[g.model.plan('workshop',14,8)]));
  reject(g,'enroll:'+id+':'+site);tick(g,30);
  const p=who(s,173),h=row(s,173),c=E.child(s,id);
  const workshop=s.employment.sites.find(v=>v.key==='14,8');
  if(workshop.capacity===workshop.ids.length)assert(g.act('employment','quit:'+workshop.ids[0]));
  assert(g.act('employment','hire:'+id+':14:8'));
  assert.match(E.quote(s,id,site).reason,/解约/);reject(g,'enroll:'+id+':'+site);
  assert(g.act('employment','quit:'+id));
  const before=J.wage(s,p),wage=J.wage(s,J.person(s,id)),q=E.quote(s,c,site);
  assert(wage>0);assert.equal(q.forgone,wage);assert.equal(q.wage,before-wage);
  assert.equal(q.lost,Math.ceil(q.distance/4));assert.equal(q.reason,'');
  edu(g,'enroll:'+id+':'+site);
  assert(E.away(s,173,3));assert.equal(J.wage(s,p),q.wage);assert.equal(J.wage(s,J.person(s,id)),0);
  assert.equal(g.act('employment','find:'+id),false);
  tick(g,90);
  assert.equal(c.qualification,'工匠');assert.equal(h.people[2].qualification,'工匠');
  assert.equal(c.completed,4);assert(!E.away(s,p,3));
  assert.equal(J.detail(s,J.person(s,id)).education,34);assert.equal(J.detail(s,p).education,0);
  assert.equal(E.bonus(s,c),34);check(s);replay(g);
}
{
  // 已报名后家银紧缩，按先后收取。第一人修得起，两人的报价不能相互预扣而同时显示停课。
  const g=fresh(),s=g.s;
  edu(g,'enroll:382:basic');edu(g,'enroll:382.4:basic');
  assert(g.act('employment','train:382.2:木匠'));
  assert.equal(E.quote(s,382,'basic').reason,'');
  assert.match(E.quote(s,'382.4','basic').reason,/同户课费/);
  assert.equal(TownFamily.budget(s,who(s,382)).tuition,34);
  tick(g,30);
  assert.equal(E.child(s,382).progress.book,2);
  assert.equal(E.child(s,'382.4').progress.book,0);
  check(s);
}
{
  // 委招也须逐人询价；手办保留的个人、暂缓户、主动退学者都不能自动补录。
  const g=fresh(),s=g.s,p=who(s);
  const roster=()=>s.education.schools[0].ids;
  for(const h of Object.values(s.society.town.rows))h.choice.hold=h.id!==121;
  town(g,'keep:121:5');edu(g,'delegate:basic');
  s.turn=s.day=30;assert(E.month(s,g.model,g.ground));
  assert.deepEqual(roster(),[121]);
  edu(g,'leave:121');town(g,'free:121:4');town(g,'free:121:5');
  s.turn=s.day=60;assert(E.month(s,g.model,g.ground));
  assert.deepEqual(roster(),['121.5']);assert(E.child(s,p).declined);
  edu(g,'leave:121.5');town(g,'free:121:5');
  town(g,'hold:121');
  s.turn=s.day=90;assert(E.month(s,g.model,g.ground));
  assert.deepEqual(roster(),[]);check(s);
}
{
  const g=fresh(),s=g.s,p=who(s);
  for(const h of Object.values(s.society.town.rows))h.choice.hold=h.id!==121;
  p.money=0;p.wage+=ReignHomes.expense(s)+50-J.wage(s,p);
  edu(g,'delegate:basic');
  s.turn=s.day=30;assert(E.month(s,g.model,g.ground));
  assert.deepEqual(s.education.schools[0].ids,[121]);
  assert.equal(E.deduction(s,p),42);check(s);
}
{
  // 连续两次同步不重立学号。主学童故去时，接用数字入口的学生保留自身的进度和学额。
  const g=fresh(),s=g.s,h=row(s),p=who(s),sync=()=>E.sync(s,g.model,g.ground);
  edu(g,'enroll:121:basic');tick(g,30);edu(g,'enroll:121.5:basic');tick(g,30);
  const a=E.child(s,p),b=E.member(s,p,5),m=h.people[a.mid-1];
  assert.equal(a.progress.book,4);assert.equal(b.progress.book,2);
  m.died=3;sync();sync();
  assert.equal(m.study.progress.book,4);assert.equal(h.pupil,5);assert.equal(E.child(s,121),b);
  assert.equal(b.id,121);assert.equal(b.progress.book,2);assert.equal(E.child(s,'121.5'),undefined);
  assert.deepEqual(s.education.schools[0].ids,[121]);
  check(s);
  s.living.people=s.living.people.filter(person=>person!==p);sync();
  assert(!row(s));assert(!E.child(s,'121.3'));assert(!E.child(s,121));
  assert.equal(s.education.schools[0].ids.length,0);check(s);
}
{
  // 成员 10 号与 1 号按整数成员号区分，绝不将 121.10 作为小数解析。
  const g=fresh(),s=g.s,h=row(s);
  while(h.people.length<10){
    const id=h.people.length+1;
    h.people.push({...h.people[4],name:'同户第'+id+'人',id,born:id===10?1-7*12:0});
  }
  E.sync(s,g.model,g.ground);
  assert.equal(E.member(s,121,10).id,'121.10');assert.equal(E.member(s,121,6),undefined);
  reject(g,'enroll:121.1:basic');edu(g,'enroll:121.10:basic');
  assert.deepEqual(s.education.schools[0].ids,['121.10']);check(s);
}
console.log('家庭课籍通过 · 原课籍续读、手足同时求学、共享学额及预算、奖补实付、个人增收、成年停工、委招、点分学号、故去迁出与存读重演。');
