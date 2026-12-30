// 使用正常决策生成分支试玩存档。先跑 tests/reign-integration.cjs 确认西郊地籍。
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../public/county/build.js');
for(const name of ['water','economy','career','affairs','city','reign'])require('../public/reign/'+name+'.js');
const dir=path.resolve(__dirname,'../docs/reign/示例存档');
fs.mkdirSync(dir,{recursive:true});
function write(game,name){
  const file=game.file();
  assert.deepEqual(Reign.load(file).s,game.s);
  fs.writeFileSync(path.join(dir,name+'.json'),file);
  console.log(name,Reign.date(game.s.year,game.s.day),game.s.money+' 两',game.s.homes+' 户');
}
const game=Reign.start();
const act=(key,id)=>assert(game.act(key,id),key+' '+id);
act('water','seal');
game.advance(11);
assert.equal(game.s.water.status,'divide');
write(game,'一 · 分水前夕');
act('water','fair');
game.advance(24,false);
act('case','probe');act('case','judge');act('office','civil');
for(const [tool,n,x,z,gap] of [['house',2,-40,10,4],['farm',3,-46,16,6],['wall',6,-41,14,1],['road',6,-41,12,1]]){
  act('build',Array.from({length:n},(_,i)=>game.model.plan(tool,x+i*gap,z)));
}
for(let year=1;year<=4;year++){
  if(game.s.water.status==='draft'){
    act('water','seal');game.advance(360);act('water','fair');
  }
  game.advance(113-game.s.day,false);
  if(year===1)write(game,'二 · 临泽截水');
  act('case',year===1?'report':'divide');
  game.advance(360,false);
  act('career','confirm');
  if(year<4)act('career','next');
}
assert.equal(game.s.review.stage,'invite');
write(game,'三 · 去留之间');
