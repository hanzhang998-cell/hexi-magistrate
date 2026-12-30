// 使用真实地籍和正常政令生成可继续游玩的任职档。执行 node scripts/city-examples.cjs。
'use strict';

const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
require('../public/county/build.js');
for(const name of ['water','economy','career','affairs','city','reign'])require('../public/reign/'+name+'.js');
const terrain=require('./city-terrain.cjs')();
const game=Reign.start('town','scholar',terrain.kind),{s}=game;
const dir=path.resolve(__dirname,'../docs/city/示例存档');
const files=[];
const act=(module,id)=>assert(game.act(module,id),[Reign.date(s.year,s.day),module,JSON.stringify(id),s.money].join(' '));

function build(tool,x,z,rotation=0){
  const p=game.model.plan(tool,x,z,rotation);
  const reason=ReignCity.reason(s,game.model,p);
  assert(!reason,tool+' ('+x+','+z+') '+reason);
  act('build',[p]);
}
function line(tool,n,x,z,dx,dz){
  const plans=Array.from({length:n},(_,i)=>game.model.plan(tool,x+i*dx,z+i*dz,0));
  act('build',plans);
}
function write(name,verify){
  assert(!s.review&&!s.ending);
  const file=game.file();
  const restored=Reign.load(file,terrain.kind);
  assert.deepEqual(restored.s,s);
  assert.deepEqual(restored.model.items(),game.model.items());
  assert.equal(restored.file(),file);
  verify(restored);
  assert.equal(restored.advance(1,false).ran,1);
  const report=ReignEconomy.operations(s);
  console.log(name,Reign.date(s.year,s.day),ReignCareer.titles[s.rank],ReignCity.level(s).name,
    s.money+' 两',s.grain+' 石',s.homes+' 户',report.summary);
  files.push({name,title:name.split(' · ')[1],file});
}
function spring(){
  if(s.water.status!=='draft')return;
  if(s.water.page!=='funds')act('water','funds');
  act('water','grant');
  act('water','seal');
  game.advance(ReignWater.quote(s).days,false);
  act('water','fair');
}
function reachCut(){
  game.advance(113-s.day,false);
  assert.equal(s.petitions[0].kind,'cut');
}
function finish(afterCase){
  act('case',s.rank?'divide':'report');
  if(afterCase)afterCase();
  game.advance(360,false);
  act('career','confirm');
  if(s.year===4)assert.equal(s.review.stage,'invite');
  if(s.review.stage==='invite')act('career','stay');
  act('career','next');
}

// 西门外先设井台、医馆与乡学，在西郊空地铺十字街。首份档案停在首次具备扩城条件的月初。
act('office','civil');
act('water','funds');
act('water','guild');
act('water','declinegift');
spring();
line('road',16,-32,3,0,1);
line('road',19,-51,9,1,0);
line('road',6,-31,9,1,0);
line('wall',6,-55,14,1,0);
line('farm',3,-56,17,6,0);
build('house',-51,11);
build('house',-30,22);
build('school',-29,6);
build('well',-34,17);
build('clinic',-34,11);
while(ReignCity.expansion(s).missing.length){
  assert(s.day<112,'上游截水前尚未获得扩城资格');
  game.advance(1,false);
}
write('一 · 县令扩城',g=>{
  assert.equal(g.s.rank,0);
  assert(g.act('city','extend2'));
  assert.equal(g.s.city.tier,2);
});
act('city','extend2');
build('workshop',-29,11,2);
build('watch',-29,17);
build('granary',-39,17,2);
reachCut();
finish();

// 升任后的同一件截水案。此时尚未动用州权，可亲自裁决并规划驿站、行会馆与州学。
spring();
reachCut();
write('二 · 知州分水',g=>{
  assert.equal(g.s.rank,1);
  assert(g.act('case','divide'));
  assert.equal(g.s.cut,0);
  for(const id of ['post','academy','guild'])assert.deepEqual(ReignCity.limits(g.s,id),[]);
});
act('city','extend3');
build('post',-46,12,2);
build('guild',-43,6);
build('academy',-36,6);
line('road',20,-52,15,1,0);
line('road',6,-31,15,1,0);
line('road',5,-36,10,0,1);
line('road',4,-36,16,0,1);
finish();

// 西郊商街向北接入官街。府衙和巡察院面向同一条横街，路西留给转运与军堡。
spring();
reachCut();
build('bazaar',-40,12,2);
build('court',-38,-12);
build('depot',-48,-14);
line('road',18,-34,-20,0,1);
line('road',7,-41,-8,1,0);
line('road',8,-33,-8,1,0);
finish();

spring();
reachCut();
finish(()=>{
  game.advance(95,false);
  act('city','extend4');
  build('inspect',-30,-12);
});

// 奉诏请留后再建互市关和都护军堡。第五年留在年中巡察，供玩家亲自接续。
spring();
reachCut();
act('case','divide');
build('customs',-38,-5);
build('fort',-49,-7);
game.advance(181-s.day,false);
for(const [x,z] of [[-47,8],[-46,8],[-40,4],[-40,7],[-35,14],[-34,19],[-38,19],[-41,19],[-46,19],[-49,4]]){
  build('tree',x,z);
}
write('三 · 经略使都会',g=>{
  assert.equal(g.s.rank,4);
  assert.equal(g.s.city.tier,4);
  assert.equal(g.s.career.years.at(-1).reply,'请留获准');
  const report=ReignEconomy.operations(g.s);
  for(const id of Object.keys(ReignEconomy.facilities)){
    assert.equal(g.s.buildings[id],1,id);
    assert.equal(report.byKind[id],1,id);
  }
  assert.equal(report.active,15);
  assert(g.act('office','deploy'));
});

// 三份全部复验通过后才写出，避免把无法重放的档案交给玩家。
fs.mkdirSync(dir,{recursive:true});
for(const {name,file} of files)fs.writeFileSync(path.join(dir,name+'.json'),file);
// 同一片西郊的自由营造图只含玩家地物，不含官职、钱粮或任职日志。
fs.writeFileSync(path.resolve(dir,'../西郊新城-营造图.json'),JSON.stringify({version:1,buildings:game.model.items()}));
const samples=files.map(({title,file})=>({title,game:JSON.parse(file)}));
fs.writeFileSync(path.resolve(__dirname,'../public/reign/city-samples.js'),
  '// 由 node scripts/city-examples.cjs 生成，与示例存档共用同一份操作记录。\n'+
  'globalThis.ReignCitySamples='+JSON.stringify(samples)+';\n');
