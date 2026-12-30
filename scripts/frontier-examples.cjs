// node scripts/frontier-examples.cjs · 用同一局真实政令留下三次城防竣工和七年河湾新城的任职档。
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','reign'])require('../public/reign/'+name+'.js');

const terrain=require('./city-terrain.cjs')();
const game=Reign.start('ruins','scholar',terrain.kind,{site:0,seed:1731});
const {s,model}=game;
const files=[];
const act=(module,id)=>assert(game.act(module,id),[Reign.date(s.year,s.day),module,JSON.stringify(id)].join(' '));

function finish(name,ring,stage,days,cost){
  const q=ReignFrontier.quote(s,model,ring);
  assert.deepEqual(q.missing,[]);
  assert.deepEqual([q.stage,q.days,q.cost],[stage,days,cost]);
  act('frontier',q.id);
  assert.equal(game.advance(days,false).ran,days);
  assert.deepEqual([s.frontier.ring,s.frontier.stage,s.frontier.project],[ring,stage,null]);
  save(name);
}
function save(name){
  assert(!s.review&&!s.ending);
  const file=game.file(),copy=Reign.load(file,terrain.kind);
  assert.deepEqual(copy.s,s);
  assert.deepEqual(copy.model.items(),model.items());
  assert.equal(copy.file(),file);
  assert.equal(copy.advance(1,false).ran,1);
  files.push({name,file});
  console.log(name,Reign.date(s.year,s.day),s.money+' 两',s.grain+' 石','守备 +'+ReignFrontier.bonus(s.frontier));
}

// 将东渠改拟为绕行，待城防稳固后再决定如何筹银。只动用县库和本地旧料。
act('water','edit');
act('water','bypass');
const land=FrontierMap.marks(s.frontier);
for(const [kind,count] of [['ruin',5],['rock',7],['tree',3]]){
  const sites=land.filter(p=>p.kind===kind).slice(0,count);
  assert.equal(sites.length,count);
  for(const site of sites)act('frontier','clear:'+site.id);
}
assert.deepEqual([s.money,s.frontier.wood,s.frontier.stone],[532,27,48]);
finish('一 · 内寨木栅竣工','inner',1,5,36);

// 先修通西北坊的三段石路。迁防后设井扩城，购入尚缺的十六份石料。
act('build',[-9,-8,-7].map(x=>model.plan('road',x,-9)));
finish('二 · 外郭夯土竣工','outer',2,15,110);
act('build',[model.plan('well',-4,-5)]);
act('city','extend1');
finish('三 · 外郭包砖竣工','outer',3,24,230);

function place(tool,...lots){
  const plans=lots.map(([x,z,r])=>model.plan(tool,x,z,r));
  for(const p of plans)assert(p.ok,[tool,p.x,p.z,p.reason].join(' '));
  act('build',plans);
}
function line(tool,x,z,dx,dz,n){
  place(tool,...Array.from({length:n},(_,i)=>[x+dx*i,z+dz*i]));
}
const row=(z,left,right)=>line('road',left,z,1,0,right-left+1);
const column=(x,top,bottom)=>line('road',x,top,0,1,bottom-top+1);

function spring(){
  if(s.water.status==='draft'){
    act('water','funds');
    if(s.water.guild==='open'){
      act('water','guild');
      act('water','declinegift');
      act('water','donate');
    }
    act('water','grant');
    if(!ReignWater.quote(s).affordable)game.advance(6,false);
    act('water','seal');
    game.advance(ReignWater.quote(s).days,false);
    act('water','fair');
  }
  game.advance(113-s.day,false);
  act('case',s.rank?'divide':'report');
}
function finishYear(){
  game.advance(360,false);
  act('career','confirm');
  if(s.review.stage==='invite')act('career','stay');
  act('career','next');
}

// 首年先审断东市争契，委托主簿办理常务，亲办修渠及跨县分水。以后每年在春汛后营造。
act('case','probe');
act('case','judge');
act('office','civil');
spring();
finishYear();

// 二年开八铺，南坊横街留出一块完整商铺用地。
spring();
place('shop',[-20,3,2],[14,-3],[20,-3],[5,15,2],[11,15,2],[-5,16,2],[-12,16,2],[27,4,2]);
act('frontier','clear:25');
row(14,-22,-2);
finishYear();

// 三年铺南坊里巷，宅门朝街。野塘两岸留水田，北街开乡学。
spring();
row(6,-22,-7);
column(-15,2,5);
column(-15,7,13);
column(-15,15,17);
place('house',[-7,3,2],[-9,8,2],[-13,8,2],[-17,8,2],[-21,8,2],[-9,12],[-13,12],[-17,12],[-21,12],[-4,12]);
place('farm',[12,8,1],[18,10],[19,-9,1],[14,-9,1]);
place('school',[5,-15]);
act('city','extend2');
finishYear();

// 四年把第一条石路接入西市和府衙。南北两巷与驿道相接。
spring();
row(-9,-22,-10);
row(-9,-6,-2);
for(const x of [-16,-6]){
  column(x,-17,-10);
  column(x,-8,-2);
}
place('academy',[-19,-14,1]);
place('guild',[-19,-5,1]);
place('bazaar',[-11,-5]);
act('city','extend3');
place('court',[-11,-14]);
finishYear();

// 五年扩为都会，修通东市，建鼓楼、义仓和北门外的粮田。
spring();
act('city','extend4');
row(-12,2,22);
column(12,-11,-6);
row(-5,12,22);
row(13,2,22);
column(9,6,12);
column(8,14,17);
place('house',[11,-15],[5,11],[16,3,2]);
place('watch',[-4,-15],[20,3,2]);
place('granary',[18,15,2],[-19,-25]);
place('farm',[6,-25],[12,-25],[18,-25],[-7,-25],[-13,-25]);
finishYear();

// 六年接通北渠，东津设驿，西关外设关卡与转运仓。
spring();
for(const x of [9,15,21])line('canal',x,-27,0,1,4);
line('canal',4,-23,1,0,18);
row(-21,3,24);
row(-21,-22,-3);
place('clinic',[27,-4]);
place('post',[32,6,2]);
place('workshop',[27,9]);
place('house',[27,13,2],[33,13,2]);
column(30,9,13);
row(11,25,29);
row(11,31,34);
place('customs',[-29,5,2]);
place('depot',[-37,5,2]);
column(-33,3,14);
row(8,-40,-34);
row(8,-32,-25);
place('house',[-39,10,2],[-35,10,2],[-31,10,2],[-27,10,2]);
finishYear();

// 七年整顿西营与巡察院，城中沿街补植胡杨。
spring();
place('fort',[-35,-7]);
place('inspect',[-29,-14,2]);
row(-18,-39,-25);
column(-40,-18,-3);
column(-25,-17,-3);
place('house',[-36,-15,2]);
place('tree',[-40,13],[-37,13],[-34,13],[-31,13],[-28,13],[-36,-13],[-39,-13],[-34,-13],[-28,-10],[-26,-10]);
place('tree',[-22,-10],[-18,-10],[-14,-10],[-8,-10],[-3,-10],[-3,-8],[-8,-2],[-14,-2],[-18,-2],[-21,-2],
               [-22,-18],[-18,-18],[-14,-18],[-8,-18],[3,-18],[7,-18],[9,-14],[13,-13],
               [-14,3],[-20,5],[-12,5],[-10,5],[-6,5],[-21,10],[-17,10],[-13,10],[-9,10],
               [-18,18],[-20,18],[-13,18],[-9,18],[-6,18],[-3,18],[8,18],[14,17],[21,17],
               [14,14],[21,14],[15,12],[21,12],[8,9],[18,-6],[20,-6],[10,-2],[11,-2],
               [-21,-22],[-17,-22],[-13,-22],[-9,-22],[-5,-22],[4,-22],[8,-22],[12,-22],[16,-22],[20,-22]);

game.advance(181-s.day,false);

assert.deepEqual([s.year,s.day,s.rank,s.city.tier],[7,181,4,4]);
const report=ReignEconomy.operations(s);
assert.equal(report.active,report.total);
for(const key of Object.keys(ReignEconomy.facilities))assert(report.byKind[key]>0,key);
assert(game.quote([model.plan('shop',-19,16,2)]));
assert(game.quote([model.plan('house',7,7,2)]));
save('四 · 河湾新城');
console.log(s.homes+' 户',s.buildings.house+' 宅',s.buildings.shop+' 铺',s.buildings.farm+' 田',report.summary);

const dir=path.resolve(__dirname,'../docs/frontier/城防存档');
fs.mkdirSync(dir,{recursive:true});
for(const {name,file} of files){
  const filename=path.join(dir,name+'.json');
  if(fs.existsSync(filename)&&fs.readFileSync(filename,'utf8')===file)continue;
  fs.writeFileSync(filename,file);
}
