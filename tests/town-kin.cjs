'use strict';
// 实局校验开册和跨月重演，再按月独立推演百年，逐户核验代际、课籍和人口。
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const K=SocietyTownKin,E=ReignEducation,H=ReignHomes,J=ReignEmployment;
const fen=n=>Math.round(n*100);
const member=(h,id)=>h.people[id-1];
const person=(s,id)=>s.living.people.find(p=>p.id===id);
const issue=(g,id)=>assert(g.act('society','town:'+id),id);
const run=(g,n)=>assert.equal(g.advance(n,false).ran,n);
function reject(g,id){
  const before=JSON.stringify(g.s),save=g.file();
  assert.equal(g.act('society','town:'+id),false,id);
  assert.equal(JSON.stringify(g.s),before,id);
  assert.equal(g.file(),save,id);
}
function replay(g){
  const file=g.file(),copy=load(file);
  assert.equal(copy.file(),file);
  for(const field of ['living','education','employment','society','tenure'])assert.deepEqual(copy.s[field],g.s[field],field);
  return copy;
}
function census(s,full=true){
  const t=s.society.town;
  let seen=0;
  assert.equal(s.homes,s.living.people.length+s.families.length);
  assert.equal(Object.keys(t.rows).length,s.living.people.length);
  for(const p of s.living.people){
    const h=t.rows[p.id],head=member(h,h.head),pupil=member(h,h.pupil),c=E.child(s,p);
    assert.equal(h.id,p.id);
    assert(!t.archive[p.id]);
    assert(!head.died&&head.name===p.name);
    assert(!pupil.died&&pupil.name===c.name);
    assert.equal(c.qualification,pupil.qualification);
    assert.equal(E.age(s,p),Math.floor(((s.year-1)*12+Math.ceil(s.day/30)-pupil.born)/12));
    let raise=0;
    for(const m of h.people){
      if(!m.died){
        seen++;
        if(m.completed>0&&m.completed<(s.year-1)*12+Math.ceil(s.day/30))raise=Math.max(raise,m.raise);
      }
      if(!full)continue;
      if(m.parent){
        const parent=member(h,m.parent);
        assert.equal(parent.gen+1,m.gen);
        assert(m.born-parent.born>=240,'未满二十岁已有子女');
      }
      if(m.mate){
        const partner=member(h,m.mate);
        assert.equal(partner.mate,m.id);
        assert.equal(partner.wed,m.wed);
        assert(m.wed-m.born>=240,'未满二十岁成婚');
      }
    }
    assert.equal(E.bonus(s,p),raise);
  }
  assert.equal(t.population,seen);
  assert.equal(seen,t.initial+t.arrivals-t.departures+t.births+t.marriages+t.guardians-t.deaths);
  assert.equal(t.departures,Object.values(t.archive).reduce((sum,h)=>sum+h.count,0));
}
function fixture(){
  const g=start();
  g.s.society={};K.init(g.s);
  return g;
}
function calendar(s,n){
  s.year=Math.ceil(n/12);s.day=((n-1)%12+1)*30;s.turn=30*n;
}

// 旧档的在读者已交学费。中途立谱沿用原先实名、年龄、履历、住址及工契，旧档不追算。
{
  const g=start(),s=g.s;
  assert(g.act('society','open'));assert(!s.society.town);
  assert(g.act('education','enroll:121:basic'));
  run(g,30);assert.equal(E.child(s,121).progress.book,2);
  assert(!replay(g).s.society.town);
  const before=JSON.stringify([s.living,s.employment,s.education,s.money,s.grain,s.homes]);
  issue(g,'open');assert(!K.init(s));
  assert.equal(before,JSON.stringify([s.living,s.employment,s.education,s.money,s.grain,s.homes]));
  census(s);
  assert.equal(E.age(s,121),15);
  issue(g,'policy:pause');
  run(g,150);assert.equal(E.child(s,121).qualification,'入仕');
  assert.equal(E.bonus(s,121),48);
  replay(g);
}

// 马怀秋才十五岁，婚书给同户已成年的长子女。七月末核对邻户的承业与课籍。
{
  const g=start(),s=g.s;
  assert(g.act('society','open'));issue(g,'open');issue(g,'policy:pause');
  const t=s.society.town,h=t.rows[121],p=person(s,121),c=E.child(s,p),m=K.proposal(s,121);
  const balance=fen(p.money),office=[s.money,s.grain,s.homes,s.privateMoney],count=t.population;
  assert(m&&m.age>=20&&!m.reason&&m.cost===30);
  assert.notEqual(m.id,h.pupil);assert.notEqual(m.name,c.name);
  assert.equal(K.proposal(s,122),null);
  for(const id of ['open','match:122','match:0121','match:121:1','match:121\n','match:1','match:0','match:99999','match:constructor'])reject(g,id);
  issue(g,'match:121');reject(g,'match:121');
  assert.equal(fen(p.money),balance-m.cost);
  assert.equal(t.population,count+1);assert.equal(t.ceremony,30);
  assert.deepEqual([s.money,s.grain,s.homes,s.privateMoney],office);
  assert(g.act('education','enroll:121:basic'));
  run(g,180);
  const name=person(s,122).name;
  assert(g.act('education','enroll:122:basic'));
  const old=E.child(s,122),work=s.employment.workers[122],childId=t.rows[122].pupil;
  run(g,30);
  const q=person(s,122),receipt=t.rows[122].inheritance[0];
  assert.notEqual(q.name,name);
  assert.equal(receipt.turn,210);assert.equal(receipt.fromName,name);assert.equal(receipt.toName,q.name);
  assert.deepEqual([receipt.money,receipt.address,receipt.income,receipt.job,receipt.site],[q.money,q.address,q.income,q.job,work.site]);
  assert.equal(s.employment.workers[122],work);
  assert.equal(E.child(s,122),old);assert.equal(t.rows[122].pupil,childId);
  assert(old.school&&old.progress.book===2);
  const copy=replay(g);run(copy,150);run(g,150);
  const baby=h.people.find(v=>v.parent===m.id);
  assert(baby&&baby.born===12);
  assert.equal(E.child(s,121),c);assert.equal(c.qualification,'入仕');
  assert.equal(E.bonus(s,121),48);
  assert.deepEqual(copy.s.society.town,t);
  census(s);replay(g);
  console.log('首年实局',t.initial,'人开册，出生',t.births,'婚入',t.marriages,'死亡',t.deaths,'承业',t.successions);
}

// 大灾局从第二年元月起任。旧任已学成者补录原资格和原毕业月份，不再领一次增收。
{
  const g=start('drought'),s=g.s;
  assert(g.act('society','open'));
  assert(g.act('education','enroll:121:basic'));
  run(g,180);
  const c=E.child(s,121),before=J.wage(s,person(s,121));
  assert.equal(c.completed,18);assert.equal(E.bonus(s,121),48);
  issue(g,'open');issue(g,'policy:pause');
  const h=s.society.town.rows[121],m=member(h,h.pupil);
  assert.equal(m.qualification,c.qualification);assert.equal(m.completed,18);
  assert.equal(J.wage(s,person(s,121)),before);
  assert.equal(s.education.graduates,1);
  run(g,30);census(s);replay(g);
}

// 离籍时不占房、不领薪、不占学额。新户得到全新户号，重复同步不会再添人。
{
  const g=fixture(),{s,model,ground}=g,t=s.society.town,p=person(s,121);
  assert(E.act(s,model,ground,'enroll:121:basic'));
  p.money=0;assert.equal(K.act(s,'match:121'),false);
  const original=t.rows[121].people.length;
  const sync=()=>{H.sync(s,model,ground);J.sync(s,model,ground);E.sync(s,model,ground)};
  s.homes--;sync();
  assert.equal(t.departures,original);assert.equal(t.archive[121].count,original);
  assert.equal(t.archive[121].name,p.name);
  assert(!t.rows[121]&&!E.child(s,121)&&!s.employment.workers[121]);
  assert(!s.education.schools.some(c=>c.ids.includes(121)));
  assert(!s.employment.sites.some(c=>c.ids.includes(121)));
  assert.equal(K.act(s,'match:121'),false);
  const id=s.living.nextId;
  s.homes++;sync();
  assert.equal(t.arrivals,t.rows[id].people.length);assert(!t.rows[121]);
  const before=JSON.stringify(t);sync();K.sync(s);
  assert.equal(JSON.stringify(t),before);
  census(s);
}

// 两代共用一户一份工资。旧毕业者在世的增收继续领取，去世后只余下一代自己的资格。
{
  const g=fixture(),{s,model,ground}=g,t=s.society.town,p=person(s,121),h=t.rows[121],original=member(h,h.pupil);
  assert(K.act(s,'match:121'));
  assert(E.act(s,model,ground,'enroll:121:basic'));
  const ledger=()=>[s.money,s.privateMoney,s.grain,s.education.spent,s.education.graduates];
  let changed=0,current=null;
  for(let n=1;n<=1200;n++){
    calendar(s,n);
    if(n<=6||changed&&n>changed&&n<=changed+6){
      const opening=fen(p.money);
      assert(E.month(s,model,ground));
      const pay=J.wage(s,p)-E.deduction(s,p);
      assert(H.month(s,model,ground));
      assert.equal(fen(p.income),pay);
      assert.equal(fen(p.money),opening+pay-H.expense(s));
      assert.equal(E.month(s,model,ground),false);assert.equal(H.month(s,model,ground),false);
    }
    const before=ledger();
    K.month(s);K.month(s);
    assert.deepEqual(ledger(),before);
    if(n===6){assert.equal(E.bonus(s,p),0);assert.equal(original.raise,48)}
    if(n===7)assert.equal(E.bonus(s,p),48);
    if(!changed&&member(h,h.pupil)!==original){
      changed=n;current=member(h,h.pupil);
      assert(E.age(s,p)>=7);assert.equal(current.born,12);
      const fresh=E.child(s,p);
      assert.equal(fresh.name,current.name);
      assert.equal(fresh.qualification,'');assert.equal(fresh.completed,0);
      assert.equal(fresh.charged,0);assert.equal(fresh.cost,0);
      assert.deepEqual(fresh.progress,{book:0,craft:0});
      assert.equal(original.study.progress.book,12);
      assert.equal(E.bonus(s,p),48);
      assert(E.act(s,model,ground,'enroll:121:basic'));
    }
    if(changed&&n===changed+7){
      assert.equal(current.raise,22);assert.equal(E.bonus(s,p),48);
    }
    if(n===original.end)assert.equal(E.bonus(s,p),22);
    census(s,n%12===0);
  }
  assert(changed&&original.died&&current.died);
  assert.equal(E.bonus(s,p),0);assert.equal(s.education.graduates,2);
  assert(t.successions>900);
  console.log('百年逐月核对',t.population,'人在册，出生',t.births,'婚入',t.marriages,'死亡',t.deaths,'承业',t.successions);
}
