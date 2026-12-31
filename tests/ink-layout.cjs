'use strict';
// 新图号与旧 V3 并行。额外带 --stress 扫描更多种子。
const assert = require('node:assert/strict');
require('../public/county/county-map.js');
require('../public/county/build.js');
require('../public/reign/city-plan.js');
const { CountyMap: map, CountyBuild, ReignPlan } = globalThis;
const dirs = [[0,1],[1,0],[0,-1],[-1,0]];
const key = (x,z) => x * 1000 + z;
const seeds = [1731,551,999999];
if (process.argv.includes('--stress')) {
  seeds.push(1,42,53,2737,20250, ...Array.from({length:20},(_,i)=>14731*(i+1)));
}
const old = {biome:'valley',size:'compact',seed:551,walled:true};
for (const ink of [false,'true',1]) assert.deepEqual(map.normalizeConfig({...old,ink}),old);
const legacy = map.generate(old);
assert.equal(legacy.gates,undefined);
assert.equal(JSON.stringify(map.generate({...old,ink:false})),JSON.stringify(legacy));
assert(legacy.marks.filter(m=>m.kind==='gate').every(m=>!m.x || !m.z));
const cfg = {...old,ink:true};
const sample = map.generate(cfg);
assert.deepEqual(map.normalizeConfig(cfg),cfg);
assert.equal(JSON.stringify(sample),JSON.stringify(map.generate(JSON.parse(JSON.stringify(sample.config)))));
const cleared = sample.marks.filter(m=>m.id).slice(0,9).map(m=>m.id);
assert.deepEqual(map.generate(cfg,cleared).marks,sample.marks.filter(m=>!cleared.includes(m.id)));

// 真正走过城门。只允许穿过中间三格，不可穿越门墩。
function walk(layout){
  const queue=[[0,0]], seen=new Set([0]);
  for(const [x,z] of queue) for(const [dx,dz] of dirs){
    const u=x+dx,v=z+dz,k=key(u,v),m=layout.at(u,v);
    if(seen.has(k) || !m || !['road','bridge','gate'].includes(m.kind))continue;
    if(m.kind==='gate' && (m.w>m.d ? Math.abs(m.x-u) : Math.abs(m.z-v))>1)continue;
    seen.add(k);
    queue.push([u,v]);
  }
  return seen;
}

// 跨桥时水从桥下过，只有地籍中真有支渠才算有水。
function irrigation(layout){
  // 河口与支渠都可能有桥。at 仅返回桥面，连通性应取下层水系的实际占地。
  const river=new Set();
  for(const m of layout.marks)if(m.kind==='river'){
    for(let x=m.x-(m.w-1)/2;x<=m.x+(m.w-1)/2;x++)
      for(let z=m.z-(m.d-1)/2;z<=m.z+(m.d-1)/2;z++)river.add(key(x,z));
  }
  const canals=layout.marks.filter(m=>m.kind==='canal');
  const open=new Set(canals.map(m=>key(m.x,m.z))), watered=new Set(),q=[];
  for(const {x,z} of canals){
    if(dirs.some(([u,v])=>river.has(key(x+u,z+v)))){
      q.push([x,z]);
      open.delete(key(x,z));
    }
  }
  for(const [x,z] of q) for(const [dx,dz] of dirs){
    const u=x+dx,v=z+dz;
    if(open.delete(key(u,v)))q.push([u,v]);
    const m=layout.at(u,v);
    if(m?.kind==='field')watered.add(m.fieldId);
  }
  return watered.size;
}

const crossing=map.generate({biome:'frontier',size:'vast',seed:117848,walled:false,ink:true});
assert.equal(crossing.at(-50,-45).kind,'bridge');
assert.equal(irrigation(crossing),17,'桥下引水应计入');
const dry={...crossing,marks:crossing.marks.filter(m=>m.kind!=='river'||m.x!==-50||m.z!==-45)};
assert.equal(irrigation(dry),14,'删除河口水格后，不能只凭桥面连通东渠南支');

function fortify(l,tag){
  const ground=Object.assign((x,z)=>l.at(x,z)?.kind || null,{
    isV3:true,bounds:l.bounds,marks:l.marks,tierAt:l.tierAt,slopeOk:l.slopeOk
  });
  const model=CountyBuild.create(ground);
  const rx=l.gates.east.x,rz=l.gates.south.z;
  const gates=Object.values(l.gates);
  assert.equal(l.marks.filter(m=>m.kind==='gate').length,l.config.walled?4:0,tag);
  if(!l.config.walled){
    for(const {x,z} of gates){
      const rot=Math.abs(x)===rx ? (x>0?1:3) : (z>0?0:2);
      assert(model.apply(model.plan('gate',x,z,rot)),tag+' 门楼不可建 '+x+','+z);
    }
    for(let i=-rx;i<=rx;i++)for(let j=-rz;j<=rz;j++){
      if((Math.abs(i)===rx||Math.abs(j)===rz)&&!model.at(i,j))
        assert(model.apply(model.plan('wall',i,j)),tag+' 墙段不可建 '+i+','+j);
    }
  }
  const enc=ReignPlan.analyzeEnclosure(model.items(),ground,l.bounds);
  assert(enc.closed&&enc.gates===4,tag+' 城郭未闭合或缺门');
  for(const [name,tool] of [['plot','bazaar'],['plain','court']]){
    const [,cx,cz]=l.sights[name];
    const plot=model.plan(tool,cx,cz);
    assert(plot.ok,tag+' '+name+' '+plot.reason);
    for(const [,x,z,w,d] of l.estates){
      assert(Math.abs(cx-x)>=(w+plot.w)/2 || Math.abs(cz-z)>=(d+plot.d)/2,tag+' 空地落入田契');
    }
    assert(model.apply(plot),tag+' 无法落笔 '+name);
  }
}

const seenForms=new Set();
let total=0;
for(const {id:biome} of map.biomes)for(const size of Object.keys(map.sizes))for(const walled of [true,false]){
  const streets=new Set(),routes=new Set();
  for(const seed of seeds){
    const l=map.generate({ink:true,biome,size,seed,walled});
    const tag=[biome,size,walled,seed].join('/');
    const {north,south,east,west}=l.gates;
    seenForms.add(l.formName);
    if(seed===999999){
      const next=map.nextInkSeed(l.config);
      assert(next>=1 && next<seed,tag+' 换街形未循环到新图号');
      assert.notEqual(map.generate({...l.config,seed:next}).formName,l.formName,tag+' 换街形无效');
    }
    assert(north.x*south.x<0&&east.z*west.z<0,tag+' 对向城门未错开');
    assert(Math.min(...[l.exits.north.x,l.exits.south.x,l.exits.east.z,l.exits.west.z].map(Math.abs))>=8,tag+' 官道仍以县境中点出城');
    const seen=walk(l);
    assert(map.checkConnectivity(l),tag+' 驿道不通');
    assert.equal(l.at(0,0)?.kind,'road',tag+' 城心不可达');
    assert.equal(l.at(...l.sights.market.slice(1,3))?.label,'东市',tag+' 东市与镜头不符');
    assert(l.sights.market[1]>0,tag+' 东市未在城东');
    assert.equal(l.at(...l.sights.court.slice(1,3))?.kind,'yamen',tag);
    assert.equal(l.sights.gate[1],south.x,tag);
    assert(Math.abs(l.sights.gate[2]-south.z)<1,tag);
    assert.equal(l.fields.length,17,tag);
    assert.equal(l.villages.length,3,tag);
    assert.equal(l.estates.length,24,tag);
    assert.equal(irrigation(l),17,tag+' 渠水未达全部农田');
    for(const f of l.fords)assert.equal(l.at(f.x,f.z)?.kind,'river',tag);
    const buildings=l.marks.filter(m=>m.frontage);
    assert(buildings.length>=15,tag+' 街坊过疏');
    for(const label of ['南关茶铺','行旅客舍']){
      assert(buildings.some(m=>m.label===label&&Math.abs(m.x-south.x)===3&&m.z-south.z===4),tag+' 城门外缺'+label);
    }
    const inner=[],outer=[];
    for(const m of l.marks){
      if(m.kind==='road'||m.kind==='bridge'||m.kind==='gate')assert(seen.has(key(m.x,m.z)),tag+' 断路 '+m.label);
      if(m.kind==='road'){
        const list=Math.abs(m.x)<=east.x&&Math.abs(m.z)<=south.z?inner:outer;
        list.push(key(m.x,m.z));
      }
      if(m.frontage){
        const [dx,dz]=dirs[m.rotation];
        const door=l.at(m.x+2*dx,m.z+2*dz);
        assert.equal(door?.kind,'road',tag+' 门前无路 '+m.label);
      }
      if(m.kind==='river'||m.kind==='canal')continue;
      for(let x=m.x-(m.w-1)/2;x<=m.x+(m.w-1)/2;x++)for(let z=m.z-(m.d-1)/2;z<=m.z+(m.d-1)/2;z++){
        assert.equal(l.at(x,z),m,tag+' 地籍重叠 '+m.label+' '+x+','+z);
        if(m.frontage)assert(l.tierAt(x,z)>0&&l.tierAt(x,z)<4,tag+' 临街宅落在河道或险崖上');
      }
    }
    streets.add(inner.sort().join(','));
    routes.add(outer.sort().join(','));
    fortify(l,tag);
    total++;
  }
  assert(streets.size>=2&&routes.size>=3,biome+' '+size+' 不同图号路网雷同');
}
assert(seenForms.size>=10);
console.log('墨绘新图通过 '+total+' 张，覆盖 '+seenForms.size+' 种街形。城门实际通行、街坊、灌田、营建、可筑城与旧图兼容均通过。');

// 通过玩家实际下令路径计银、动工、竣工和读档，不只验布局本身。
const {start,load}=require('../scripts/domain-engine.cjs');
let finished=0;
for(const {id:biome} of map.biomes)for(const size of Object.keys(map.sizes)){
  if(!process.argv.includes('--stress') && (biome!=='foothill'||size!=='compact'))continue;
  const selection={mapVersion:3,ink:true,biome,size,walled:false,seed:1731};
  const g=start('new','scholar',selection);
  const {s,model,ground}=g;
  const q=ReignPlan.quoteAutoWall(s,model,ground,1);
  assert(q.ok && q.gates.length===4 && q.powerGain>0,biome+' '+size+' 自动筑城报价不可执行');
  const before=s.money;
  assert(g.act('plan','autoWall:1'));
  assert.equal(s.money,before-q.cost);
  const days=s.plan.project.finish-s.turn+1;
  assert.equal(g.advance(days,false).ran,days);
  assert.equal(s.plan.project,null);
  assert(s.plan.enclosure.closed && s.plan.enclosure.gates===4 && ReignPlan.defenseBonus(s)>0);
  if(!finished){
    const replay=load(g.file());
    assert.equal(replay.s.map.ink,true);
    assert.equal(replay.s.money,s.money);
    assert.equal(replay.s.plan.enclosure.gates,4);
    assert.deepEqual(replay.model.items(),model.items());
    assert.deepEqual(replay.s.mapLayout.gates,s.mapLayout.gates);
    // 预留墙线上另有建筑时，不得扣款后留下敞开的墙。
    const trial=CountyBuild.create(ground), spot=q.walls[0];
    assert(trial.apply(trial.plan('tree',spot.x,spot.z)));
    const state={mapLayout:s.mapLayout,money:10000};
    ReignPlan.init(state,s.mapLayout.bounds);
    assert.equal(ReignPlan.act(state,'autoWall:1',trial,ground,()=>{}),false);
    assert.equal(state.money,10000);
    assert.equal(trial.items().length,1);
  }
  finished++;
}
console.log('依势筑城通过 '+finished+' 局，四门闭合，库银及存读档与实地相符，受阻不扣款。');
