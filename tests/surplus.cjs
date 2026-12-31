'use strict';
// 从同一场年考开始核对政策与无拨付对照组。只用正常政令做长期试算。
const {load,start}=require('../scripts/domain-engine.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const saved=fs.readFileSync('docs/domains/六曹存档/六 · 岁暮述职.json','utf8');
const promoted=load(saved);
promoted.advance(4,false);
assert(promoted.act('career','confirm')&&promoted.act('career','next'));
const after=promoted.file();
const tick=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const issue=(g,id)=>assert(g.act('regions',id),id);
const deny=(g,id)=>{
  const before=JSON.stringify(g.s),raw=g.file();
  assert(!g.act('regions',id));assert.equal(JSON.stringify(g.s),before);assert.equal(g.file(),raw);
};
deny(start(),'fund:homes');
const control=load(after);tick(control,30);
for(const mode of ['homes','guard','both']){
  const g=load(after),s=g.s;
  for(const id of ['reserve:0','reserve:1200','reserve:0600','fund:__proto__','fund:keep','fund:homes:99'])deny(g,id);
  issue(g,'fund:'+mode);deny(g,'fund:'+mode);
  issue(g,'reserve:600');deny(g,'reserve:600');
  tick(g,29);
  assert.equal(s.regions.fund.entries.length,0);
  const copy=load(g.file());tick(g,1);tick(copy,1);assert.deepEqual(copy.s,s);
  const b=s.regions.fund,p=b.entries[0],c=control.s;
  assert.equal(p.balance,s.money);assert(p.balance>=b.floor);
  assert.equal(s.money+p.guard+p.ids.length,c.money);
  assert.equal(s.border.cash,c.border.cash+p.guard);
  assert.equal(new Set(p.ids).size,p.ids.length);
  for(const [i,f] of s.families.entries()){
    assert.equal(Math.round(f.money*100),Math.round(c.families[i].money*100)+(p.ids.includes(f.id)?100:0));
  }
  assert.equal(s.ledger.at(-1).label,'余银支用');
  assert.equal(s.domains.reports.at(-1).money,s.money);
  assert.equal(b.guard,p.guard);assert.equal(b.homes,p.ids.length);
  assert.equal(p.guard===0,mode==='homes');assert.equal(!p.ids.length,mode==='guard');
  issue(g,'reserve:2400');tick(g,30);assert.equal(b.entries.length,1);
  issue(g,'fund:keep');issue(g,'reserve:600');tick(g,30);assert(s.money>=612);assert.equal(b.entries.length,1);
  assert.deepEqual(load(g.file()).s,s);
  s.regions.suspended=s.turn+40;deny(g,'fund:homes');
  console.log(mode,p.ids.length,'户，补饷',p.guard,'两，余',p.balance,'两');
}
const g=load(after);issue(g,'fund:homes');
g.s.regions.suspended=g.s.turn+60;tick(g,30);
assert.equal(g.s.regions.fund.entries.length,0);
console.log('余银留底、逐户守恒、停职、停拨、月末及重放通过。');
