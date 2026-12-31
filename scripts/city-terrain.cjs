'use strict';

const fs=require('node:fs');
const vm=require('node:vm');

// 与游戏开局同序登记郊野和城内占地。隔离浏览器的全局变量，不需要 WebGL 或 DOM。
module.exports=function cityTerrain(){
  const context=vm.createContext({});
  context.window=context;
  for(const name of ['demo/three.min','county/county-map','county/world','county/land','county/town','county/frontier-map','reign/frontier']){
    const filename=require.resolve('../public/'+name+'.js');
    vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
  }
  const terrain=context.countyTerrain();
  const scene=new context.THREE.Scene();
  context.makeCountyLand(context.THREE,scene,terrain.mark);
  terrain.captureLand();
  context.makeCountyTown(context.THREE,scene,terrain.mark);
  return terrain;
};
