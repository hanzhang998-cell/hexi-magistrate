'use strict';

const assert = require('node:assert/strict');
require('../public/reign/water.js');
const water = globalThis.ReignWater;

function start(extra={}) {
  const s={money:1280, privateMoney:100, grain:860, trust:68, day:1, year:1,
    turn:1, scenario:'town', drought:false, ending:'', log:[], ...extra};
  water.init(s);
  return s;
}
const drought = () => start({scenario:'drought',year:2,drought:true,money:840,grain:480});
function sameOnFailure(s,id) {
  const before=structuredClone(s);
  assert.equal(water.act(s,id,m=>s.log.push(m)),false,id);
  assert.deepEqual(s,before,id);
}
function choose(s,...ids) {
  for(const id of ids){
    const option=water.options(s).find(o=>o.id===id);
    assert(option && !option.disabled,id+' 当前不可执行');
    assert.equal(water.act(s,id,m=>s.log.push(m)),true,id);
  }
}
function check(s) {
  const f=s.fields;
  assert.equal(s.irrigated,f.willow+f.bridge+f.other);
  for(const [k,n] of [['willow',24],['bridge',18],['other',78]]){
    assert(Number.isInteger(f[k])&&f[k]>=0&&f[k]<=n,k);
  }
  assert(s.money>=0&&s.grain>=0&&s.privateMoney>=0);
}
function run(s,days) {
  for(let i=0;i<days;i++){
    water.daily(s,m=>s.log.push(m));
    const fixed=JSON.stringify(s);
    water.daily(s,m=>s.log.push(m));
    assert.equal(JSON.stringify(s),fixed,'同日重复结算');
    s.day++;s.turn++;
    check(s);
  }
}
function balance(s,money=1280,grain=860,privateMoney=100) {
  const w=s.water;
  assert.equal(s.money,money+w.revenue+w.grants+w.sponsorship+w.recoveredTotal+w.donations-w.totalPaid);
  assert.equal(s.grain,grain-w.grainSpent);
  assert.equal(s.privateMoney,privateMoney+w.gifts-w.donations);
}

// 每种经办、选线与分水组合都从空白状态运行。读档只使用实际可持久化的数据。
for(const [agent,base] of [['self',98],['honest',92],['corrupt',97]]){
  for(const route of ['original','bypass'])for(const policy of ['fair','mills']){
    const s=start();
    assert.deepEqual(s.fields,{willow:0,bridge:0,other:38});
    const before=structuredClone(s);
    water.summary(s);water.details(s);water.quote(s,agent,route);water.options(s);
    assert.deepEqual(s,before,'报价不得改账');
    assert.equal(water.options(s).length,3);
    choose(s,'edit');
    if(agent!=='honest')choose(s,agent);
    if(route==='bypass')choose(s,route);
    const q=water.quote(s);
    assert.equal(q.irrigated,Math.round(1.2*Math.min(100,base+(route==='bypass'?4:0))));
    assert.equal(q.borrowed,route==='bypass'?0:6);
    balance(s);
    choose(s,'seal');
    assert.equal(s.water.finish,q.finish);
    assert.deepEqual([s.money,s.grain],[1280-q.money,860-q.grain]);
    for(const id of ['seal','honest','guild','gift','phase','donate','rotate','pay','audit','recover','fair'])sameOnFailure(s,id);
    run(s,q.days-1);
    assert.equal(s.water.status,'building');
    const restored=JSON.parse(JSON.stringify(s));
    for(const state of [s,restored]){
      run(state,1);
      assert.equal(state.water.status,'divide');
      assert.equal(state.water.lastWork,state.turn-1);
      assert.equal(state.water.borrowed,0);
      assert.equal(state.water.revenue,0);
      const expected=water.forecast(state,policy);
      choose(state,policy);
      assert.equal(state.water.status,'settled');
      assert.deepEqual(state.fields,expected.fields);
      const flow=Math.min(100,base+(route==='bypass'?4:0))-(agent==='corrupt'?16:0)-(policy==='mills'?24:0);
      assert.equal(state.irrigated,Math.round(flow*1.2));
      if(route==='original')assert.equal(state.fields.willow,24);
      else assert.equal(state.fields.bridge,18);
      sameOnFailure(state,policy);
      sameOnFailure(state,policy==='fair'?'mills':'fair');
      run(state,30);
      assert.equal(state.water.revenue,(policy==='fair'?1:4)*30);
      choose(state,policy==='fair'?'mills':'fair');
      assert.equal(state.water.cases,1);
      balance(state);
    }
    assert.deepEqual(s,restored);
  }
}
console.log('通过亲办、县丞与工房的两线两策共 12 组报价、逐日施工、完工、分水及读档检查。');

for(const guild of ['guild','declineguild'])for(const gift of ['gift','declinegift']){
  const s=drought();
  sameOnFailure(s,'seal');
  choose(s,'funds',guild,gift);
  assert.equal(s.money,guild==='guild'?1050:840);
  assert.equal(s.privateMoney,gift==='gift'?160:100);
  assert.equal(s.trust,68);
  for(const id of ['guild','declineguild','gift','declinegift'])sameOnFailure(s,id);
  if(guild!=='guild')choose(s,'donate');
  choose(s,'seal');
  assert.equal(s.water.paid,916);
  balance(s,840,480);
}
for(const extra of [{money:155},{grain:31},{privateMoney:0,grain:0}]){
  const s=start(extra);
  sameOnFailure(s,'seal');
  if(!s.privateMoney){sameOnFailure(s,'donate');sameOnFailure(s,'rotate');}
}
{
  const s=start({money:156,grain:32});
  choose(s,'seal');
  assert.equal(s.money+s.grain,0);
}
{
  const s=drought();
  choose(s,'funds','grant','declineguild','declinegift','rotate');
  sameOnFailure(s,'grant');
  sameOnFailure(s,'rotate');
  assert.equal(s.irrigated,59);
  run(s,5);
  sameOnFailure(s,'seal');
  run(s,1);
  assert.equal(s.water.grants,180);
  assert.equal(s.money,1020);
  sameOnFailure(s,'grant');
  choose(s,'seal');
  run(s,18);
  assert.equal(s.water.status,'settled');
  assert.equal(s.water.revenue,0);
  run(s,1);
  assert.equal(s.water.revenue,1);
  balance(s,840,480);
}
{
  const s=drought();
  choose(s,'edit','phase','seal');
  assert.equal(s.water.paid,458);
  run(s,8);
  assert.equal(s.water.status,'balance');
  const partial=s.irrigated;
  run(s,12);
  sameOnFailure(s,'pay');
  assert.equal(s.irrigated,partial);
  choose(s,'funds','donate');
  sameOnFailure(s,'donate');
  choose(s,'pay');
  sameOnFailure(s,'pay');
  assert.equal(s.water.finish,s.turn+7);
  run(s,7);
  choose(s,'fair');
  assert.equal(s.water.paid,916);
  balance(s,840,480);
}
console.log('通过四种公助与私礼组合、足额和缺款、州拨到账、临时轮灌、分期停工及尾款守恒检查。');

{
  const s=start();
  choose(s,'edit','corrupt','bypass','seal');
  run(s,12);
  choose(s,'fair');
  const observed=s.irrigated;
  assert.equal(s.water.missing,0);
  assert(!water.details(s).join('').includes('55 两'));
  sameOnFailure(s,'recover');
  choose(s,'audit');
  assert.equal(s.water.missing,55);
  sameOnFailure(s,'audit');
  choose(s,'recover');
  sameOnFailure(s,'recover');
  assert.equal(s.irrigated,observed,'追回银两不能自动补渠');
  const previous=s.money;
  choose(s,'patch');
  assert.equal(s.money,previous-55);
  sameOnFailure(s,'patch');
  assert.equal(s.irrigated,120);
  balance(s);
  for(const count of [26,26,121,0,119,20,0]){
    s.cut=count;
    water.refresh(s);
    assert.equal(s.irrigated,Math.max(0,120-count));
    check(s);
  }
  s.cut=120;
  run(s,3);
  assert.equal(s.water.revenue,0);
  s.cut=0;
  water.refresh(s);
  run(s,3);
  assert.equal(s.water.revenue,3);
}
{
  const s=start();
  run(s,19);
  assert.equal(s.water.start,20);
  assert.equal(s.water.status,'building');
  run(s,18);
  assert.equal(s.water.status,'settled');
  choose(s,'audit');
  sameOnFailure(s,'recover');
  s.day=1;s.year=2;s.turn=361;s.drought=true;
  water.newYear(s);
  assert.equal(s.water.status,'draft');
  assert.equal(s.water.history.length,1);
  assert.equal(s.irrigated,68);
  assert.equal(water.quote(s).money,94);
  choose(s,'seal');
  const started=structuredClone(s);
  water.newYear(s);
  assert.deepEqual(started,s);
  s.day=1;s.year=3;s.turn=721;s.drought=false;
  water.newYear(s);
  run(s,11);
  choose(s,'fair');
  assert.equal(s.water.cases,2);
  assert.equal(s.water.totalPaid,250);
  balance(s);
}
console.log('通过隐瞒料款、查账追缴、补渠、上游截水恢复、旧例代办、旱年复修及跨年委托检查。');
