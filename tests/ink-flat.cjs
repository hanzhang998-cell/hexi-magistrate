'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {start,terrain}=require('../scripts/domain-engine.cjs');
require('../public/county/ink-paths.js');
require('../public/county/map-layers.js');
require('../public/county/county-art.js');

// 仅读取画布收到的绘制命令。保留实际县图、行人路径、镜头投影、缓存和命中检测。
const heads=[];
let calls=0;
function canvas(){
  const count=()=>{calls++};
  const tint=()=>({addColorStop:count});
  const ctx={
    createLinearGradient:tint,createRadialGradient:tint,createPattern:()=>null,
    getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0}),
    ellipse(x,y){calls++;if(this.fillStyle==='#d2a179')heads.push([x,y])}
  };
  for(const name of ['fill','stroke','save','restore','beginPath','closePath','moveTo','lineTo','arc','arcTo',
    'rect','quadraticCurveTo','bezierCurveTo','fillRect','strokeRect','clearRect','clip','translate','scale',
    'rotate','transform','setTransform','resetTransform','drawImage','fillText','strokeText','setLineDash'])ctx[name]=count;
  return {width:1440,height:900,getContext:()=>ctx};
}
const context=vm.createContext({innerWidth:1440,innerHeight:900,devicePixelRatio:1,
  document:{createElement:canvas},performance:{now:()=>0},CountyMap,InkPaths,countyVariantArt});
for(const file of ['world','illustration']){
  const filename=require.resolve('../public/county/'+file+'.js');
  vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
}
const game=start('town','scholar',{mapVersion:3,biome:'foothill',size:'standard',seed:1731,walled:true,ink:true});
const {s,model,ground}=game;
terrain.setCountyMap(s.mapLayout);
const entities=InkPaths.route(s.mapLayout,model.items(),ReignGrowth.bindEntities(s,model,ground));
const cam=context.countyView(()=>terrain.bounds);
cam.go(s.mapLayout.sights.gate);cam.advance(Infinity);
const paper=context.countyIllustration(canvas(),terrain,cam);
const draw=seconds=>{
  calls=0;heads.length=0;
  paper.draw(seconds,false,null,'spring');
  return heads.slice();
};
paper.sync([],{entities:{walkers:entities.walkers,caravans:[]}});
const first=draw(1);
assert(first.length>0&&paper.animated,'晴日静止镜头须持续显示移动行人');
const second=draw(2);
assert(second.length>0);
assert.notDeepEqual(first,second,'行人不能被烘入静止的纸面图层');
assert.notDeepEqual(draw(3),second);
const step=InkPaths.sample(entities.walkers[0],0,3);
assert.equal(paper.pickEntity(step.x,step.z,.001).entity.personId,entities.walkers[0].personId);
assert(draw(0).length>0);
assert.equal(paper.animated,false,'静景模式仍须显示行人，但不请求持续刷新');
draw(0);assert.equal(calls,0,'相同静景重复调用应跳过重绘');
assert(draw(4).length>0&&paper.animated,'恢复动态模式后继续行走');
paper.sync([],{entities:{walkers:[],caravans:[]}});
draw(5);assert.equal(paper.animated,false,'无行人、水面或商队时仍能休眠');

const farm=id=>countyMapLayers.buildContext({kind:'person',person:entities.walkers.find(w=>w.personId===id)},s,model,ground);
for(const id of [46,98]){
  const ctx=farm(id),rows=Object.fromEntries(ctx.rows);
  assert.equal(rows['住址'],s.villages.homes[s.villages.rows[id-1].home].name);
  assert.equal(rows['做工处'],'田间农事');
  assert.equal(ctx.actions.find(v=>v.id==='relief').cmd,'aid:other','赈济按实际灌区，住址仍按村籍');
}
assert(game.act('villages','hire:46'));
assert.equal(game.advance(10,false).ran,10);
const f=s.families[45],rows=Object.fromEntries(farm(46).rows);
assert(f.income>0);
assert.equal(rows['家银 / 年入'],f.money.toFixed(2)+' 两 / '+f.income.toFixed(2)+' 两');
assert.match(rows['做工处'],/县市短工/);
console.log('平面南门行人连续三帧位置、命中与静景休眠通过。村户卷签按村籍显示住址，按户账列年入，按灌区赈济。');
