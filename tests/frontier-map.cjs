'use strict';

const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
const {marks,index,walls,rings,sites}=globalThis.FrontierMap;
const state=(seed,site)=>({seed,site,stage:0,ring:null,cleared:[]});
const footprint=(p,visit)=>{
  const x=p.x-(p.w-1)/2,z=p.z-(p.d-1)/2;
  assert(Number.isInteger(x)&&Number.isInteger(z)&&p.w>0&&p.d>0);
  assert(x>=-24&&x+p.w<=25&&z>=-20&&z+p.d<=21);
  for(let j=z;j<z+p.d;j++)for(let i=x;i<x+p.w;i++)visit(i,j);
};
assert.deepEqual(rings,{inner:{x:13,z:11},outer:{x:23,z:19}});
assert.equal(sites.length,3);
assert(sites.every(s=>s.name&&s.desc));
assert.deepEqual(walls(null,0),[]);

// 两种城线从木栅升至砖墙，周长按格心计数，横竖墙在转角不得重收一次。
for(const [ring,{x,z}] of Object.entries(rings)){
  assert.deepEqual(walls(ring,0),[]);
  for(const stage of [1,2,3]){
    const boundary=walls(ring,stage);
    const at=index(boundary);
    assert.equal(boundary.filter(p=>p.kind==='gate').length,4);
    let total=0;
    for(const p of boundary){
      assert(p.front&&p.label&&p.stage===stage);
      assert(p.w===1||p.d===1);
      footprint(p,(i,j)=>{
        assert.equal(at(i,j),p);
        assert(Math.abs(i)===x&&Math.abs(j)<=z||Math.abs(j)===z&&Math.abs(i)<=x);
        total++;
      });
    }
    assert.equal(total,4*(x+z));
    const map=marks({...state(1731,0),ring,stage});
    assert.deepEqual(map.filter(p=>p.kind==='wall'||p.kind==='gate'),boundary);
    for(const check of [index(map),index([...map].reverse())]){
      for(const [i,j,rotation] of [[0,z,0],[x,0,1],[0,-z,2],[-x,0,3]]){
        const gate=check(i,j);
        assert.equal(gate.kind,'gate');
        assert.deepEqual([gate.rotation,gate.w,gate.d],[rotation,j?5:1,j?1:5]);
        for(let offset=-2;offset<=2;offset++)
          assert.equal(check(i+(j?offset:0),j+(i?offset:0)),gate);
      }
    }
  }
}

// 清理按编号精确移去旧址，不重抽其它地物。换防线也不改变聚落本身。
for(let site=0;site<3;site++){
  const f=Object.freeze({...state(1731,site),cleared:Object.freeze([])});
  const initial=marks(f);
  const at=index(initial);
  assert.deepEqual(marks(f),initial);
  for(const point of [[-25,0],[0,21],[25,0],[0,-21],[.5,0]])assert.equal(at(...point),undefined);
  for(const ring of Object.keys(rings))assert.deepEqual(marks({...f,ring,stage:2}),initial.concat(walls(ring,2)));
  for(const p of initial.filter(item=>item.id)){
    const remaining=marks({...f,cleared:[p.id]});
    assert.deepEqual(remaining,initial.filter(item=>item!==p));
    const after=index(remaining);
    const tool=p.kind==='ruin'?'house':'road';
    assert(!CountyBuild.create((x,z)=>at(x,z)?.kind).plan(tool,p.x,p.z).ok);
    assert(CountyBuild.create((x,z)=>after(x,z)?.kind).plan(tool,p.x,p.z).ok);
  }
  assert.deepEqual(marks({...f,cleared:initial.map(p=>p.id).filter(Boolean).reverse()}),initial.filter(p=>!p.id));
  const adjacent=index(marks({...f,seed:1732}));
  let difference=0;
  for(let j=-20;j<=20;j++)for(let i=-24;i<=24;i++)if(at(i,j)?.kind!==adjacent(i,j)?.kind)difference++;
  assert(difference>=100,'相邻图号的聚落布局应显著不同');
}

// 常规回归抽样，另可执行 node tests/frontier-map.cjs --all 穷举三类地貌的 29,997 张图。
const all=process.argv.includes('--all');
const seeds=all?Array.from({length:9999},(_,i)=>i+1):[1,2,1731,1732,9999,...Array.from({length:80},(_,i)=>83*i+29)];
for(const [site,{name}] of sites.entries()){
  let minFree=Infinity,maxFree=0;
  for(const seed of seeds){
    const map=marks(state(seed,site)),at=index(map);
    const ids=new Set(),numbers={};
    let free=49*41;
    for(const p of map){
      assert(p.front&&p.label&&Number.isInteger(p.x)&&Number.isInteger(p.z));
      numbers[p.kind]=(numbers[p.kind]||0)+1;
      if(['tree','rock','ruin'].includes(p.kind)){
        assert(Number.isSafeInteger(p.id)&&p.id>0&&!ids.has(p.id));
        ids.add(p.id);
      }else assert.equal(p.id,undefined);
      if(['yamen','hut','well','stall','tent'].includes(p.kind)){
        assert([0,2].includes(p.rotation));
        assert.equal(at(p.x,p.z+(p.rotation===0?2:-2))?.kind,'road','门前须有路');
      }
      footprint(p,(x,z)=>{
        assert.equal(at(x,z),p,'地块重叠');
        if(Math.abs(x)===13||Math.abs(x)===23||Math.abs(z)===11||Math.abs(z)===19){
          assert(p.kind==='road'&&(Math.abs(x)<=1||Math.abs(z)<=1),'防线遇到固定物');
        }
        free--;
      });
    }
    assert.equal(numbers.yamen,1);
    assert.equal(numbers.well,1);
    assert.equal(numbers.stall,1);
    assert(numbers.hut>=3&&numbers.tent>=1&&numbers.ruin>=3&&numbers.tree&&numbers.rock);
    if(site===0)assert(numbers.pond>=2);
    if(site===1)assert(numbers.tree>=30);
    if(site===2)assert(numbers.rock>=24&&!numbers.pond);
    const place=CountyBuild.create((x,z)=>at(x,z)?.kind);
    const quarters=[[-1,-1],[1,-1],[-1,1],[1,1]];
    assert(quarters.some(([x,z])=>place.plan('shop',x*7,z*6).ok),'内寨应可落下5×3商铺');
    assert(quarters.some(([x,z])=>place.plan('fort',x*18,z*6).ok),'外郭应可落下9×7军堡');
    assert(free>49*41*.65);
    minFree=Math.min(minFree,free);maxFree=Math.max(maxFree,free);
  }
  console.log(name+' · '+seeds.length+' 张，城垣修建前空地 '+minFree+' 至 '+maxFree+' 格。');
}
console.log('通过初勘复现、清障重建、两圈三阶段城墙与四门、临街朝向和连续可建空地检查。');
