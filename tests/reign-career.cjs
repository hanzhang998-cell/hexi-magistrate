'use strict';

const assert=require('node:assert/strict');
require('../public/reign/career.js');
const C=globalThis.ReignCareer;
const clone=s=>JSON.parse(JSON.stringify(s));
const log=text=>assert(!/NaN|undefined/.test(text),text);
const rich={money:3100,grain:950,homes:472,trust:96,order:96,defense:98,merit:99,output:2950};
const poor={money:120,grain:90,homes:310,trust:20,order:20,defense:21,merit:5,output:280};
function create(props={}) {
  const s={year:1,day:1,turn:1,money:1280,privateMoney:100,grain:860,trust:68,order:70,defense:60,
    homes:436,merit:60,influence:3,tax:'normal',drought:false,buildings:{},irrigated:38,rank:0,
    fails:0,ending:'',scenario:'town',output:1900,...props};
  C.init(s);
  return s;
}
function to(s,day) {
  for (;s.day<=day;s.day++,s.turn++) C.daily(s,log);
  s.day--;s.turn--;
}
function doAct(s,id) {
  assert(C.options(s).some(o=>o.id===id&&!o.disabled),id+' 不可办理');
  assert(C.act(s,id,log));
  [C.summary(s),...C.details(s),...C.record(s)].forEach(log);
}
function reject(s,id) {
  const before=clone(s);
  assert.equal(C.act(s,id,log),false);
  assert.deepEqual(s,before);
}
function next(s) {
  doAct(s,'next');
  assert.equal(s.review,null);
  C.daily(s,log);
  assert.equal(s.review,null);
  s.year++;s.day=1;s.turn++;
  C.newYear(s,log);
}
function settle(s,id='confirm') {
  to(s,360);
  assert.equal(s.day,360);
  assert.equal(s.review.stage,'draft');
  doAct(s,id);
}

// 年中考核仅预警，年末才冻结。已经处理的日期不能再次采样、扣分或晋升。
const a=create({fails:2});
to(a,180);
assert(a.career.term.mid);
assert.equal(a.fails,2);
assert.equal(a.review,null);
reject(a,'confirm');
const mid=clone(a);
C.newYear(a,log);C.init(a);C.daily(a,log);
assert.deepEqual(a,mid);
to(a,360);
assert.equal(a.career.term.days,360);
assert.equal(a.fails,2);
assert.equal(a.career.years.length,0);
assert.equal(a.career.term.weights.reduce((x,y)=>x+y),100);
assert.equal(a.review.court,72);
assert.equal(a.review.local,74);
assert.equal(a.review.marks.length,7);
const b=clone(a);
doAct(b,'confirm');
assert.equal(b.fails,0);
assert.equal(b.career.years.length,1);
for (const id of ['confirm','appeal','bribe','petition','capital','leave']) reject(b,id);
const frozen=clone(b);
C.daily(b,log); C.newYear(b,log);
assert.deepEqual(b,frozen);
const repeated=clone(b);
repeated.review=a.review;
reject(repeated,'confirm');
next(b);
assert.equal(b.career.term.days,0);
assert.equal(b.career.term.mid,null);
assert.equal(b.career.years.length,1);

// 对比同一县情的几种述职。朝廷处置只改变考绩和有关的私人资源。
const draft=create({year:2,drought:true,fails:1,money:720,grain:500,trust:53,merit:43,output:1250});
to(draft,360);
assert.equal(draft.review.court,56);
for (const [id,court,privateMoney,influence] of [
  ['confirm',56,100,3],['appeal',63,100,3],['endorse',61,100,0],['bribe',65,60,3]
]) {
  const s=clone(draft);
  doAct(s,id);
  assert.equal(s.review.court,court);
  assert.equal(C.score(s).court,court);
  assert.equal(C.score(s).local,draft.review.local);
  assert.equal(s.fails,court>=60?0:2);
  assert.equal(s.review.local,draft.review.local);
  assert.equal(s.privateMoney,privateMoney);
  assert.equal(s.influence,influence);
  for (const k of ['money','grain','trust','order','defense','output','merit']) assert.equal(s[k],draft[k]);
  reject(s,id);
}
for(const [merit,score,fails] of [[67,59,2],[68,60,0]]) {
  const s=create({year:2,drought:true,fails:1,money:720,grain:500,trust:53,merit,output:1250});
  settle(s);
  assert.equal(s.review.court,score);
  assert.equal(s.fails,fails);
}
const broke=clone(draft);
broke.privateMoney=39;broke.influence=2;
reject(broke,'bribe'); reject(broke,'endorse'); reject(broke,'next');
for (const [year,delta,cost] of [[1,-12,40],[3,0,0]]) {
  const s=create({year,privateMoney:40});
  settle(s,'bribe');
  assert.equal(s.review.court,s.review.base+delta);
  assert.equal(s.privateMoney,40-cost);
}
const windfall=create(poor);
to(windfall,359);
windfall.money=1000000;windfall.trust=100;
to(windfall,360);
assert(windfall.review.marks[0]<20 && windfall.review.marks[2]<25);

// 连续三次失败先申诫、降职察看、撤职。第三年虽满入京三条件，也不得发诏。
const f=create({...poor,rank:1});
settle(f);assert.equal(f.rank,1);assert.equal(f.fails,1);
next(f);settle(f);assert.equal(f.rank,0);assert.equal(f.fails,2);
next(f);settle(f);
assert.equal(f.review.stage,'dismissed');
assert.equal(f.ending,'');
reject(f,'next');
doAct(f,'leave');
assert.equal(f.ending,'dismissed');
assert.equal(f.review,null);
assert.equal(f.career.years.length,3);
assert.match(C.record(f).join(''),/交印离任/);
const barred=create({...poor,rank:4,fails:2,output:3500,homes:600});
settle(barred);
assert.equal(barred.review.stage,'dismissed');
reject(barred,'capital');

// 升任不撤旧委托。封缺年只叙品阶。已定考的民户、产量和建筑不随来年改变。
const up=create({...rich,officer:'civil'});
for (let i=1;i<=4;i++) {
  settle(up);
  assert.equal(up.rank,i);assert.equal(up.officer,'civil');
  if(i<4)next(up);
}
assert.equal(up.review.stage,'invite');
const nopost=create({...rich,year:5,rank:1});
settle(nopost);
assert.equal(nopost.rank,1);
assert(nopost.career.grade>7);
for (const mod of [{homes:471},{output:2949,money:999999},{rank:2}]) {
  const s=create({...rich,rank:4,...mod});
  settle(s);
  assert.equal(s.review.stage,'settled');
  reject(s,'capital');
}
const leave=clone(up);
doAct(leave,'capital');
assert.equal(leave.ending,'capital');assert.equal(leave.review,null);
assert.deepEqual(C.options(leave),[]);
reject(leave,'capital');
assert.match(C.record(leave).join(''),/接诏入京/);

// 请留与荐贤均间隔三年。求调只提早复核，不会绕过当年资格。
for (const id of ['stay','nominate']) {
  const s=clone(up),prior=s.review.court;
  doAct(s,id);
  assert.equal(s.review.court,prior);
  reject(s,'petition');
  for(let y=1;y<=3;y++) {
    next(s);settle(s);
    assert.equal(s.review.stage,y===3?'invite':'settled');
  }
}
const request=clone(up);
doAct(request,'stay');next(request);
doAct(request,'petition');reject(request,'petition');
request.homes=470;request.buildings.house=4;
settle(request);assert.equal(request.review.stage,'settled');
assert.equal(request.career.years[3].city.homes,472);
assert.deepEqual(request.career.years[3].city.buildings,{});
next(request);request.homes=472;
doAct(request,'petition');settle(request);
assert.equal(request.review.stage,'invite');
const deferred=clone(up);
doAct(deferred,'defer');next(deferred);settle(deferred);
assert.equal(deferred.review.stage,'invite');
doAct(deferred,'defer');next(deferred);deferred.output=2900;settle(deferred);
assert.equal(deferred.review.stage,'settled');
console.log('通过七项年考、年中预警、申诉与私礼分账、按年防重、升降职、失考清零、撤职、入京、请留再邀和实录测试。');
