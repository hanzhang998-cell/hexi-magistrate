// 内置街坊试局、官宅改建与民产保护。只通过真实政令推进，不直接改写模拟状态。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const file of ['water','economy','career','affairs','city','frontier','households','private-works','borough','reign','history'])
  require('../public/reign/'+file+'.js');
const terrain=require('../scripts/city-terrain.cjs')();
const B=ReignBorough;
const source=fs.readFileSync(require.resolve('../public/reign/borough-samples.js'),'utf8');
const samples=JSON.parse(vm.runInNewContext(source+'\nJSON.stringify(ReignBoroughSamples)'));
const read=(dir,name)=>fs.readFileSync(path.resolve(__dirname,'../docs',dir,name+'.json'),'utf8');
const load=file=>Reign.load(file,terrain.kind);
function replay(g){
  const again=load(g.file());
  assert.deepEqual(again.s,g.s);
  assert.deepEqual(again.model.items(),g.model.items());
  assert.equal(again.file(),g.file());
  return again;
}
function denied(g,id,subject='living'){
  const before=JSON.stringify([g.file(),g.s,g.model.items()]);
  assert.equal(g.act(subject,id),false);
  assert.equal(JSON.stringify([g.file(),g.s,g.model.items()]),before);
}
const snapshot=i=>{
  const saved=read('households/街坊存档','一二三'[i]+' · '+samples[i].title);
  assert.equal(JSON.stringify(samples[i].game),saved);
  return replay(load(saved));
};
const policy=(g,id)=>assert(g.act('living',id),id);
const build=(g,tool,x,z)=>assert(g.act('build',[g.model.plan(tool,x,z)]),tool);
const g=snapshot(0);
assert.equal(g.s.money,448);
denied(g,'register');
for(const id of ['upgrade:10:-3','upgrade:-10:-3:0','buy:-10:-3','works:lock:69:0',null,{}])denied(g,id);
policy(g,'upgrade:-10:-3');
assert.equal(g.s.money,400);
denied(g,'upgrade:-6:-3');
denied(g,[g.model.plan('erase',-9,-2)],'build');
assert.equal(g.advance(4,false).ran,4);
const state=replay(g);
const capacity=ReignEconomy.capacity(state.s);
assert.equal(B.house(state.s,-10,-3).level,1);
assert.equal(state.advance(100).ran,1);
assert.equal(B.house(state.s,-10,-3).level,2);
assert.equal(ReignEconomy.capacity(state.s),capacity+4);
denied(state,'upgrade:-10:-3');
assert(state.act('city','extend1'));
policy(state,'upgrade:-10:-3');
assert.equal(state.advance(100).ran,9);
const tower=B.house(state.s,-10,-3);
assert.equal(tower.level,3);
assert.equal(tower.capacity,18);
denied(state,'upgrade:-10:-3');
const rendered=B.decorate(state.s,state.model.items()).find(i=>i.tool==='house'&&i.x===-10);
assert.equal(rendered.level,3);assert.equal(rendered.occupied,tower.ids.length);
assert.equal(state.model.at(-10,-3).level,undefined);
const before=state.s.homes;
const oldIds=tower.ids.slice();
build(state,'erase',-10,-3);
assert.equal(state.s.homes,before);
for(const id of oldIds)assert.notEqual(state.s.living.people.find(p=>p.id===id).address,'-10,-3');
build(state,'house',-10,-3);
assert.equal(B.house(state.s,-10,-3).level,1);
replay(state);

// 同坐标的楼院不能吞掉林荫增容，林荫消失后重新安置，不丢户。
const wild=Reign.inaugurate('ruins','scholar',terrain.kind,{site:0,seed:1731});
build(wild,'house',-9,7);
policy(wild,'upgrade:-9:7');wild.advance(5,false);
const shady=B.house(wild.s,-9,7);
assert.equal(shady.capacity,14);
while(shady.ids.length<14)policy(wild,'settle:-9:7');
assert(wild.act('frontier','clear:35'));
assert.equal(shady.ids.length,12);
assert.equal(shady.capacity,12);
assert.equal(wild.s.homes,389);
assert.equal(wild.s.living.old,377);
policy(wild,'invite');denied(wild,'invite');assert.equal(wild.s.homes,392);
replay(wild);

const street=snapshot(1);
const tax=street.s.finance.revenue-street.s.living.publicTotal;
assert(ReignEconomy.details(street.s).join('').includes('今岁税入'+tax+'两、官租'+street.s.living.publicTotal+'两'));
const latest=street.s.privateWorks;
assert.equal(latest.lots.length,2);
for(const v of [...latest.lots]){
  const id=v.x+':'+v.z;
  const quote=street.model.plan('erase',v.x-1,v.z);
  assert(quote.ok);
  denied(street,[quote],'build');
  denied(street,'upgrade:'+id);
  const cost=B.price(v),cash=latest.cash,remaining=street.s.money;
  const ids=B.house(street.s,v.x,v.z)?.ids.slice();
  policy(street,'buy:'+id);
  assert.equal(latest.cash,cash+cost);assert.equal(street.s.money,remaining-cost);
  denied(street,'buy:'+id);
  if(ids){
    assert.deepEqual(B.house(street.s,v.x,v.z).ids,ids);
    assert.equal(B.house(street.s,v.x,v.z).private,false);
  }
  assert(street.quote([quote]));
}
assert.equal(latest.cash,latest.opening+latest.income+latest.rent+latest.sales-latest.spent);
replay(street);

// 第七年立籍前没有新式租金、民产或改建。旧图仍按原来的政令逐条还原。
const old=read('frontier/城防存档','四 · 河湾新城'),seven=snapshot(2);
const legacy=load(old);
assert.equal(legacy.file(),old);
const oldLog=JSON.parse(old).journal;
assert.deepEqual(JSON.parse(seven.file()).journal.slice(0,oldLog.length),oldLog);
for(const year of [0,1,6]){
  const then=ReignHistory.at(seven,year,terrain.kind);
  assert.equal(then.file(),ReignHistory.at(legacy,year,terrain.kind).file());
  assert(!then.s.living);
}
assert(seven.s.living.publicTotal>0);
assert.equal(seven.s.living.houses.length,20);
console.log('街坊整局通过。逐字核对三份试局、改建锁定、林荫安置、民契收购与七年旧档立籍前后重演。');
