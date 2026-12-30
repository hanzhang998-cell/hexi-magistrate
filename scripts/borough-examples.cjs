// node scripts/borough-examples.cjs · 从真实地籍和任职政令生成可接手的街坊试局。
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','households','private-works','borough','reign'])
  require('../public/reign/'+name+'.js');
const terrain=require('./city-terrain.cjs')();
const dir=path.resolve(__dirname,'../docs/households/街坊存档');
const files=[];

function act(g,module,id){
  assert(g.act(module,id),[Reign.date(g.s.year,g.s.day),module,JSON.stringify(id)].join(' '));
}
function build(g,tool,...places){
  const plans=places.map(([x,z])=>g.model.plan(tool,x,z));
  for(const p of plans)assert(p.ok,[tool,p.x,p.z,p.reason].join(' '));
  act(g,'build',plans);
}
function pass(g,days){
  assert.equal(g.advance(days,false).ran,days);
  assert(!g.s.ending&&!g.s.review);
}
function upgrade(g,x,z){
  const h=ReignBorough.house(g.s,x,z),next=ReignBorough.upgrade(g.s,h);
  assert(next&&!next.reason,next?.reason);
  const level=h.level;
  act(g,'living','upgrade:'+x+':'+z);
  pass(g,next.days);
  assert.equal(ReignBorough.house(g.s,x,z).level,level+1);
  assert.equal(g.s.borough.project,null);
}
function save(g,name,trial){
  const {s,model}=g,a=s.privateWorks;
  assert(!s.ending&&!s.review&&!s.petitions.length&&!s.borough.project);
  assert.equal(s.living.people.length+s.families.length,s.homes);
  assert.equal(a.opening+a.income+a.rent+a.sales-a.spent,a.cash);
  const file=g.file(),copy=Reign.load(file,terrain.kind);
  assert.deepEqual(copy.s,s);
  assert.deepEqual(copy.model.items(),model.items());
  assert.equal(copy.file(),file);
  // 在读回的副本实际招徕、改建和试买，交给玩家的原档保留操作机会。
  const invite=ReignBorough.invite(s);
  assert(!invite.reason,invite.reason);
  act(copy,'living','invite');
  assert.equal(copy.s.homes,s.homes+invite.n);
  trial(copy);
  pass(copy,30);
  assert(copy.s.money>0&&copy.s.grain>0);
  files.push({name,file});
  console.log(name,Reign.date(s.year,s.day),s.homes+' 户',s.money+' 两',s.grain+' 石',
    '民资 '+a.cash+' 两','官租 '+s.living.publicTotal+' 两','民租 '+a.rent+' 两');
}

// 河湾西北坊。两院朝南临驿道，三段小巷直通井台，东侧路口与街对面留给民间。
const game=Reign.inaugurate('ruins','scholar',terrain.kind,{site:0,seed:1731});
const {s,model,ground}=game;
build(game,'road',[-8,-2],[-8,-3],[-8,-4]);
build(game,'well',[-8,-6]);
build(game,'house',[-10,-3],[-6,-3]);
build(game,'tree',[-12,-2],[-11,-6],[-5,-6]);
assert.equal(s.frontier.stage,0);
assert.equal(s.living.houses.length,2);
assert(s.living.houses.every(h=>h.road&&h.services&&h.ids.length&&!ReignBorough.upgrade(s,h).reason));
assert(ReignPrivate.plan(s,model,ground).ok);
assert.deepEqual(ReignCity.expansion(s).missing,[]);
save(game,'一 · 官宅初成',copy=>{
  upgrade(copy,-10,-3);
  act(copy,'city','extend1');
  upgrade(copy,-10,-3);
});

// 先修东渠。暂留东市旧摊附近的街区，民间在西北坊选宅。月底解锁，恢复商住兼顾。
for(const id of ['edit','bypass','funds','grant','seal'])act(game,'water',id);
act(game,'living','works:house');
act(game,'living','works:lock:10:-3');
pass(game,14);
act(game,'water','fair');
pass(game,16);
act(game,'living','works:unlock:10:-3');
act(game,'living','works:balanced');
act(game,'city','extend1');
upgrade(game,-10,-3);
upgrade(game,-6,-3);
upgrade(game,-10,-3);
act(game,'case','probe');
act(game,'case','judge');
act(game,'living','invite');
pass(game,78-s.day);
act(game,'case','house');
pass(game,113-s.day);
act(game,'case','report');
pass(game,12);
assert(!s.reply&&!s.cut&&!s.frontier.stage);
assert.deepEqual(s.living.houses.map(h=>h.level),[3,2,1]);
assert.deepEqual(s.privateWorks.lots.map(l=>[l.tool,l.x,l.z]),[['house',-3,-5],['shop',-7,3]]);
assert(s.living.publicTotal>0&&s.privateWorks.rent>0&&s.privateWorks.income>0);
for(const ring of ['inner','outer'])assert.deepEqual(ReignFrontier.quote(s,model,ring).missing,[]);
save(game,'二 · 街坊渐盛',copy=>{
  for(const l of s.privateWorks.lots)act(copy,'living','buy:'+l.x+':'+l.z);
  assert.equal(copy.s.privateWorks.lots.length,0);
  assert.equal(copy.s.privateWorks.sales,s.privateWorks.lots.reduce((n,l)=>n+ReignBorough.price(l),0));
  upgrade(copy,-6,-3);
});

// 上一版的河湾新城已有七年政令。七月初一才立籍，往年没有租账，原有街道和产业不动。
const source=fs.readFileSync(path.resolve(__dirname,'../docs/frontier/城防存档/四 · 河湾新城.json'),'utf8');
const old=Reign.load(source,terrain.kind);
assert.equal(old.file(),source);
assert(!old.s.living);
assert.deepEqual([old.s.year,old.s.day],[7,181]);
act(old,'living','register');
act(old,'living','invite');
upgrade(old,-13,12);
upgrade(old,-13,12);
upgrade(old,-9,12);
upgrade(old,-17,8);
upgrade(old,-7,3);
pass(old,1);
assert.equal(old.s.day,211);
assert(old.s.living.publicTotal>0&&old.s.borough.monthIn>0);
save(old,'三 · 河湾旧城立籍',copy=>{
  assert(copy.quote([copy.model.plan('shop',-19,16,2)]));
  assert(copy.quote([copy.model.plan('house',7,7,2)]));
  act(copy,'living','settle:-13:12');
  upgrade(copy,-7,3);
});

fs.mkdirSync(dir,{recursive:true});
for(const {name,file} of files){
  const target=path.join(dir,name+'.json');
  if(!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==file)fs.writeFileSync(target,file);
}
const samples=files.map(({name,file})=>({title:name.split(' · ')[1],game:JSON.parse(file)}));
fs.writeFileSync(path.resolve(__dirname,'../public/reign/borough-samples.js'),
  '// 由 scripts/borough-examples.cjs 生成，与随包街坊存档相同。\nconst ReignBoroughSamples='+JSON.stringify(samples)+';\n');
