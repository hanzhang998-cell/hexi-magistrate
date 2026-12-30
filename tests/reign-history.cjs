'use strict';

const assert=require('node:assert/strict');
require('../public/county/build.js');
for(const name of ['water','economy','career','affairs','city','reign','history'])require('../public/reign/'+name+'.js');
const {Reign:R,ReignHistory:H}=globalThis;
// 原生水面依靠外部地籍，读档漏传地籍就无法恢复第一年的河桥。
const terrain=(x,z)=>x===36 && z===-34?'river':null;
const act=(g,key,id)=>assert(g.act(key,id),key+' '+JSON.stringify(id));
const place=(g,tool,x,z)=>act(g,'build',[g.model.plan(tool,x,z,0)]);
const snapshot=g=>({file:g.file(),state:structuredClone(g.s),map:structuredClone(g.model.items())});
function check(g,year,expected) {
  const before=snapshot(g);
  const copy=H.at(g,year,terrain);
  assert(copy);
  assert.notEqual(copy,g);
  assert.notEqual(copy.s.families,g.s.families);
  assert.notEqual(copy.model,g.model);
  assert.deepEqual(snapshot(copy),expected,'回放与原年末不一致，第 '+year+' 年');
  // 副本继续操作也不改变当前任职档或当前地图。
  copy.s.families[0].grain+=111;
  copy.s.money=0;
  assert(copy.model.restore([]));
  assert.deepEqual(snapshot(g),before);
  assert.deepEqual(snapshot(H.at(g,year,terrain)),expected);
}

const town=R.start('town','scholar',terrain);
const years=[snapshot(town)];
act(town,'office','civil');
place(town,'bridge',36,-34);
for(let i=0;i<2;i++)place(town,'house',-40+i*4,10);
for(let i=0;i<3;i++)place(town,'farm',-46+i*6,16);
for(let i=0;i<6;i++)place(town,'wall',-41+i,14);
for(let i=0;i<6;i++)place(town,'road',-41+i,12);
check(town,0,years[0]);
for(const year of [-1,'1',.5,1,4,NaN,null])assert.equal(H.at(town,year,terrain),null);
for(let year=1;year<=4;year++){
  const s=town.s;
  if(s.water.status==='draft')act(town,'water','seal');
  town.advance(112,false);
  act(town,'case',s.rank?'divide':'report');
  town.advance(360,false);
  assert.equal(s.review.stage,'draft');
  assert.equal(H.at(town,year,terrain),null);
  act(town,'career',year===2?'bribe':'confirm');
  assert.equal(s.rank,year);
  years[year]=snapshot(town);
  check(town,year,years[year]);
  if(year===4)break;
  act(town,'career','next');
  if(year===1)place(town,'erase',36,-34);
  else place(town,'house',2+year*5,16);
  const [last,next,first]=JSON.parse(town.file()).journal.slice(-3);
  assert.equal(last[0],next[0]);
  assert.equal(first[0],next[0]);
  assert.equal(next[2],'next');
  assert.equal(first[1],'build');
  check(town,year,years[year]);
}
assert.equal(town.s.review.stage,'invite');
assert.equal(H.at(town,1,terrain).s.buildings.bridge,1);
assert.equal(H.at(town,2,terrain).s.buildings.bridge,0);

// 两个选择共用同一份接诏前的存档。回放只保留当前分支的答复，不能串入次年行动。
const capital=R.load(town.file(),terrain);
act(capital,'career','capital');
assert.equal(capital.s.ending,'capital');
const final=snapshot(capital);
check(capital,4,final);
act(town,'career','stay');
years[4]=snapshot(town);
act(town,'career','next');
place(town,'shop',22,37);
town.advance(40,false);
const reloaded=R.load(town.file(),terrain);
for(let i=0;i<=4;i++)check(reloaded,i,years[i]);
assert.equal(H.at(reloaded,5,terrain),null);
assert.equal(H.at(reloaded,4,terrain).s.review.reply,'请留获准');
assert.equal(H.at(capital,4,terrain).s.career.years.at(-1).reply,'接诏入京');
check(capital,2,years[2]);

// 大灾剧本从二年开局，上一年失考只是背景，不能凭空补造一年的地图。
const dry=R.start('drought','noble',terrain),arrival=snapshot(dry);
dry.advance(360,false);
act(dry,'career','confirm');
const second=snapshot(dry);
act(dry,'career','next');
act(dry,'office','invest');
dry.advance(360,false);
act(dry,'career','confirm');
assert.equal(dry.s.review.stage,'dismissed');
check(dry,3,snapshot(dry));
act(dry,'career','leave');
const dismissed=R.load(dry.file(),terrain);
assert.equal(dismissed.s.ending,'dismissed');
check(dismissed,0,arrival);
assert.equal(H.at(dismissed,1,terrain),null);
check(dismissed,2,second);
check(dismissed,3,snapshot(dry));
console.log('通过到任和各年末地图、田册、财政、同刻换年、请留、入京、撤职与回看副本隔离测试。');
