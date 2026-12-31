'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {terrain,load} = require('../scripts/domain-engine.cjs');

const original = {biome:'foothill',size:'standard',seed:1731,walled:true};
const ink = {...original,ink:true};
const reignFile = selection => Reign.start(selection?.site===0?'ruins':'town','scholar',terrain.kind,selection).file();
const fresh = reignFile({mapVersion:3,...ink});
const old = reignFile({mapVersion:3,...original});
const saved = JSON.parse(fresh);
const replace = patch => JSON.stringify({...saved,...patch});
const malformed = [
  null,undefined,{},[],'foothill',true,
  ...['biome','size','seed','walled'].map(key=>({...ink,[key]:undefined})),
  {...ink,seed:0},{...ink,seed:1000000},{...ink,size:'wide'},
  {...ink,biome:'missing'},{...ink,walled:'false'},{...ink,mapVersion:2},
  ...[false,null,1,'true','false',[],{}].map(value=>({...ink,ink:value}))
];

for(const map of malformed)assert.throws(()=>load(replace({map})),JSON.stringify(map));
for(const mapVersion of [undefined,null,'3',1,2,4])assert.throws(()=>load(replace({mapVersion})));
for(const raw of [reignFile(null),reignFile({site:0,seed:1731}),old,fresh])assert.equal(load(raw).file(),raw);
const game=load(fresh);
assert.equal(game.s.mapLayout.config.ink,true);
assert.equal(game.s.mapLayout.config.biome,'foothill');
assert.equal(game.s.mapLayout.config.walled,true);
assert.equal(load(old).s.mapLayout.config.ink,undefined);

// 失效的图册不能换图、写自动档、丢地籍，也不能进入撤销历史。
const localStorage={getItem(){return this.value},setItem(k,v){this.value=v}};
const context=vm.createContext({CountyBuild,CountyMap,localStorage});
vm.runInContext(fs.readFileSync(require.resolve('../public/county/world.js'),'utf8'),context);
const work=context.countyWorks(terrain);
const classic=work.file();
const historical=fs.readFileSync(require.resolve('../docs/map/丝路山麓-营造图.json'),'utf8').trim();
const atlas=map=>JSON.stringify({version:3,map,zones:{},buildings:[]});
for(const file of [historical,classic,atlas(original),atlas(ink)]){
  assert(work.load(file));
  assert.equal(work.file(),file);
}
const [,x,z]=terrain.countyMap.sights.plot;
assert.equal(work.commit([work.model.plan('house',x,z)]),1);
const before=work.file(),rev=terrain.revision,len=work.back.length;
for(const map of malformed){
  assert.equal(work.load(atlas(map)),false,JSON.stringify(map));
  assert.equal(terrain.revision,rev);
  assert.equal(work.file(),before);
  assert.equal(localStorage.value,before);
  assert.equal(work.back.length,len);
}
localStorage.value=atlas({...ink,ink:1});
const paused=context.countyWorks(terrain);
assert(paused.warning());
assert.equal(paused.save(),false);
assert.equal(localStorage.value,atlas({...ink,ink:1}));
console.log('任职档与自由营造各拒绝 '+malformed.length+' 种无效配置，旧档与墨绘档均可往返，错误图册不覆盖地籍及自动档。');
