'use strict';
// 所有选择从同一正式开局发令，接续月末后用存档独立重放。
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const newGame=()=>{
  const g=start();
  for(const op of ['open','town:found','town:family'])assert(g.act('society',op));
  return g;
};
const vote=(g,...ops)=>ops.forEach(op=>assert(g.act('society','town:'+op),op));
const month=g=>{
  assert.equal(g.advance(30,false).ran,30);
  assert.deepEqual(load(g.file()).s,g.s);
  const t=g.s.society.town;
  assert.equal(t.choices.lastMonth,t.family.last);
  return t.choices.last;
};
const home=g=>g.s.society.town.rows[121];
{
  const g=newGame(),s=g.s;
  const a=home(g),initial=g.file();
  for(const id of ['aim:121:pause','aim:121:__proto__','keep:121:00','keep:121:100','keep:121:2:3','free:121:5','aim:121:balance']){
    assert.equal(g.act('society','town:'+id),false,id);
    assert.equal(g.file(),initial);
  }
  vote(g,'aim:121:work','policy:work');
  const r=month(g);
  assert(r.hire>0&&r.train>0);
  assert.equal(r.cost,r.train*30);
  assert.match(a.choice.work,/改学/);
  assert(a.people.some(m=>m.nextWork>1));
  assert.equal(ReignEducation.members(s,121).filter(c=>c.school).length,0);
  for(const spot of s.employment.sites)for(const id of spot.ids){
    const w=s.employment.workers[id],m=s.society.town.rows[w.house].people[w.mid-1];
    assert(!m.died&&!ReignEducation.away(s,w.house,w.mid));
  }
}
{
  const g=newGame(),s=g.s;
  vote(g,'aim:121:study','policy:study','keep:121:5');
  month(g);
  assert(s.education.children[121].school);
  assert(!s.education.children['121.5'].school);
  assert.match(home(g).choice.study,/马怀秋/);
  // 暂缓整户不清除个人安排，已在读者仍照常上课。
  vote(g,'hold:121');month(g);
  assert.equal(s.education.children[121].progress.book,2);
  vote(g,'release:121');assert(home(g).people[4].hold);
  vote(g,'free:121:5');assert(!home(g).people[4].hold);
  assert.deepEqual(load(g.file()).s,s);
}
{
  const g=newGame(),s=g.s;
  vote(g,'policy:pause','aim:121:study');
  assert.deepEqual(month(g),{hire:0,swap:0,train:0,book:0,craft:0,cost:0});
  assert.match(home(g).choice.reason,/暂缓/);
  vote(g,'policy:study');
  const result=month(g);
  assert(result.book&&s.education.children[121].school&&s.education.children['121.5'].school);
  const b=TownFamily.budget(s,s.living.people[0]);
  const roll=TownFamily.profile(s,121);
  assert.equal(roll.pupils,2);
  assert.equal(roll.children.find(v=>v.id==='121.5').school,'老坊蒙塾');
  assert.equal(roll.jobs,roll.workers.filter(w=>w.site).length);
  assert.equal(b.tuition,76);
  assert.equal(b.income-b.expense-b.rent-b.tuition,b.spare);
  assert(b.students.every(c=>!c.charged));
  assert.match(home(g).choice.study,/同户预留/);
}
console.log('家庭议事通过 · 个人暂缓、整户恢复、全城暂停、谋生优先、手足同月入学、修课预留和重放');
