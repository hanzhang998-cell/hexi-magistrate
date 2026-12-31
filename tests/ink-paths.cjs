'use strict';
const assert=require('node:assert/strict');
require('../public/county/county-map.js');
require('../public/county/ink-paths.js');
const {CountyMap,InkPaths}=globalThis;
let count=0;
for (const {id:biome} of CountyMap.biomes) for(const walled of [true,false]){
  const layout=CountyMap.generate({biome,seed:walled?1731:551,size:'standard',walled,ink:true});
  const entities={walkers:Object.values(layout.exits).map(e=>({homeX:e.x,homeZ:e.z,workX:0,workZ:0})),
    caravans:[{source:'market',progress:0},{source:'industry',route:1,progress:1}]};
  const routed=InkPaths.route(layout,[],entities);
  assert(!entities.walkers[0].path);
  for(const actor of [...routed.walkers,...routed.caravans]){
    assert(actor.path.length>20,biome);
    for(const [i,p] of actor.path.entries()){
      const mark=layout.at(p.x,p.z);
      assert(['road','bridge','gate'].includes(mark?.kind),biome);
      if(mark.kind==='gate')assert(mark.w>mark.d?p.x===mark.x:p.z===mark.z);
      if(i>0){
        const prev=actor.path[i-1];
        assert.equal(Math.abs(prev.x-p.x)+Math.abs(prev.z-p.z),1);
      }
      count++;
    }
    for(const t of [0,1,5,110.38,3240]){
      const step=InkPaths.sample(actor,2,t,!!actor.source);
      assert(Number.isFinite(step.x+step.y+step.z+step.yaw));
    }
  }
  for(const w of routed.walkers){
    assert.equal(w.path[0].x,w.homeX);assert.equal(w.path[0].z,w.homeZ);
  }
}
console.log('四关、城门与商路通过，实查',count,'个步点。');
const march=CountyMap.generate({biome:'foothill',size:'standard',seed:1731,ink:true,walled:true});
const [publicTrade,grain]=InkPaths.route(march,[],{walkers:[],caravans:[
  {source:'industry',route:0,isPublic:true},{source:'market',isPublic:true}
]}).caravans;
for(const [p,side] of [[publicTrade.path.at(-1),'west'],[grain.path[0],'south']]){
  assert.equal(p.x,march.exits[side].x);assert.equal(p.z,march.exits[side].z);
}
