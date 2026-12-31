'use strict';

// 使用与浏览器相同的 Three 和城楼生成器。按世界坐标验地籍、落地、朝向、门洞、升级及清场。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ctx=vm.createContext({});
ctx.window=ctx;
for(const file of ['demo/three.min','county/county-map','county/town','county/ink-town']){
  const filename=path.resolve(__dirname,'../public/'+file+'.js');
  vm.runInContext(fs.readFileSync(filename,'utf8'),ctx,{filename});
}
const {THREE:T,CountyMap,makeInkTown,inkTownHandles}=ctx;
const triangles=mesh=>mesh.isPoints?0:(mesh.count||1)*(mesh.geometry.index?.count||mesh.geometry.attributes.position.count)/3;
const count=g=>g.children.reduce((n,item)=>n+triangles(item),0);
const height=.875;
function build(marks,cleared=[],layout={heightAt:()=>height,config:{seed:1731}}){
  const group=new T.Group();
  const animate=makeInkTown(T,group,{...layout,marks},cleared);
  assert.equal(typeof animate,'function');
  animate(.67,34);
  group.updateMatrixWorld(true);
  return {group,animate};
}
function mark(kind,w=3,d=3,rotation=0,extra={}){
  return {kind,x:-7,z:11,w:rotation%2?d:w,d:rotation%2?w:d,rotation,...extra};
}
function bounds(m,group,overhang=0){
  const b=new T.Box3().setFromObject(group,true);
  const label=m.kind+' '+m.w+'×'+m.d+' 向'+m.rotation;
  assert(Math.abs(b.min.y-height)<.095,label+' 悬空或入土过深 '+b.min.y);
  assert(b.max.y>height+1,label+' 漏绘主体');
  for(const k of ['x','z']){
    const half=(k==='x'?m.w:m.d)/2;
    const dist=Math.max(m[k]-b.min[k],b.max[k]-m[k]);
    assert(dist<=half+overhang+.001,label+' 越界 '+k+' '+dist);
  }
  return b.max.y-height;
}
for(const kind of ['tree','canal','road','bridge','rock','field','mill','ruin','river','pond']){
  assert.equal(inkTownHandles(mark(kind)),false);
}
assert.equal(inkTownHandles(mark('gate',5,1,0,{stage:1})),false);
const main=mark('temple',3,3,0,{id:41});
assert.equal(build([main],[41]).group.children.length,0);
assert.equal(build([mark('road')]).group.children.length,0);

for(const [kind,w,label] of [
  ['house'],['hut'],['shop'],['shop',5,'东市'],['inn'],['well'],['stall'],['store'],['tent'],
  ['yamen',5,'河西县衙'],['yamen',5,'里正草堂'],['camp'],['temple']
]){
  const heights=[];
  for(const rotation of [0,1,2,3]){
    const m=mark(kind,w,3,rotation,{label});
    assert(inkTownHandles(m));
    const {group}=build([m]);
    heights.push(bounds(m,group));
  }
  assert(Math.max(...heights)-Math.min(...heights)<.001,kind+' 转向不该改变层高');
  if(kind==='temple')assert(heights[0]>6,'五层塔未完整落成');
  if(kind==='yamen')assert.equal(heights[0]>2,label==='河西县衙','县衙与里正草堂须有区别');
}

for(const rotation of [0,1,2,3]){
  for(const stage of [2,3]){
    for(const d of [1,3]){
      const m=mark('gate',5,d,rotation,{stage});
      const {group}=build([m]);
      const tower=bounds(m,group,d===1?.82:.191);
      assert(tower>5.5,'门楼无屋面');
      const turn=v=>v.applyAxisAngle(new T.Vector3(0,1,0),rotation*Math.PI/2);
      const rayAt=x=>{
        const origin=turn(new T.Vector3(x,.96,3)).add(new T.Vector3(m.x,height,m.z));
        const ray=new T.Raycaster(origin,turn(new T.Vector3(0,0,-1)),0,6);
        return ray.intersectObjects(group.children,false);
      };
      for(const x of [-1.25,0,1.25])assert.equal(rayAt(x).length,0,'门洞被堵');
      for(const x of [-2.25,2.25])assert(rayAt(x).length,'缺门墩');
    }
  }
}
for(const [w,corner] of [[1,true],[1,false],[7,false]]){
  const walls=[2,3].map(stage=>{
    const m=mark('wall',w,1,1,{stage,corner});
    const {group}=build([m]);
    const h=bounds(m,group,corner?.165:0);
    assert(corner?h>4.7:h>3,'城防高度不足');
    return count(group);
  });
  assert(walls[1]>walls[0],'包砖缺少错缝砖面');
}

const flagGate=mark('gate',5,3,0);
const flagWall=mark('wall',7,1,0,{x:flagGate.x+6});
const {group,animate}=build([flagGate,flagWall]);
const cloth=group.children.find(o=>o.geometry.attributes.position.usage===T.DynamicDrawUsage);
assert(cloth,'邻门墙缺旗');
const clothPos=cloth.geometry.attributes.position.array;
const before=clothPos.slice();
animate(2.8,57);
assert.notDeepEqual(clothPos,before);
for(let i=0;i<clothPos.length;i+=3){
  assert(Math.abs(clothPos[i]-flagWall.x)<=flagWall.w/2);
  assert(clothPos[i+1]>height+3.25);
  assert(Math.abs(clothPos[i+2]-flagWall.z)<.5);
}

const stats=[];
for(const [ink,walled] of [[false,true],[true,true],[true,false]]){
  const layout=CountyMap.generate({size:'standard',biome:'foothill',seed:1731,walled,ink});
  const serialized=JSON.stringify(layout.marks);
  const {group}=build(layout.marks,[],layout);
  assert.equal(JSON.stringify(layout.marks),serialized,'绘制不可篡改真实地籍');
  const gates=layout.marks.filter(m=>m.kind==='gate'&&inkTownHandles(m));
  assert.equal(gates.length,walled?4:0);
  assert(group.children.length<=7,'全城合批过多');
  for(const mesh of group.children){
    for(const attr of Object.values(mesh.geometry.attributes).concat(mesh.instanceMatrix||[],mesh.instanceColor||[])){
      assert(attr.array.every(Number.isFinite),'存在无效顶点、颜色或矩阵');
    }
  }
  const n=count(group);
  assert(n>0&&n<250000,'建筑面数超预算 '+n);
  stats.push({ink,walled,triangles:n,draws:group.children.length});
}
console.log('实景门楼、分级包砖、民宅与村落通过（不含浏览器匾额图集）',stats);

// 同一份地籍随聚落繁荣变换，不借机升级旧卷商号和草房。
const village=[mark('inn'),mark('house',3,3,0,{x:-11})];
function growth(ink,walled=false){
  return [0,1,2,4].map(growthStage=>count(build(village,[],{
    config:{ink,walled,seed:1731},growthStage
  }).group));
}
assert.equal(new Set(growth(false)).size,1);
const [bare,early,market,city]=growth(true);
assert.equal(bare,early);
assert(market>early&&city>=market);
assert.equal(growth(true,true)[0],market);

// 自建城门继续按阵列合批，三阶可换、四向净空，两种石券要能并行通过。
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../public/county/build.js'),'utf8'),ctx);
const publicWorks=new T.Group(),builder=ctx.CountyBuild.renderer(T,publicWorks);
let high=0;
for(const wallStage of [1,2,3]){
  const items=[0,1,2,3].map(rotation=>({
    tool:'gate',x:rotation*8,z:0,w:rotation%2?3:5,d:rotation%2?5:3,rotation,wallStage
  }));
  builder.sync(items);
  const active=publicWorks.children.filter(o=>o.visible);
  assert.equal(active.length,1);
  const mesh=active[0];
  assert(mesh.isInstancedMesh&&mesh.count===4);
  mesh.geometry.computeBoundingBox();
  const {min,max}=mesh.geometry.boundingBox;
  assert(min.x>=-2.501&&max.x<=2.501&&min.z>=-1.501&&max.z<=1.501);
  assert(max.y>high);
  high=max.y;
  const {position,normal,course}=mesh.geometry.attributes;
  for(const attr of [position,normal,course])assert(attr.array.every(Number.isFinite));
  for(let i=0;i<course.count;i+=3){
    const type=Math.sign(course.getY(i));
    for(let j=i;j<i+3;j++)assert.equal(Math.sign(course.getY(j)),type);
  }
  for(let i=0;i<mesh.count;i++){
    const matrix=new T.Matrix4();
    mesh.getMatrixAt(i,matrix);
    for(const x of (wallStage===1?[0]:[-.88,0,.88])){
      const from=new T.Vector3(x,1.18,3).applyMatrix4(matrix);
      const dir=new T.Vector3(0,0,-1).transformDirection(matrix);
      assert.equal(new T.Raycaster(from,dir,0,6).intersectObject(mesh).length,0,'自建门洞不通');
    }
  }
}
console.log('通过初村、开市、繁城与自建三阶城门四向通行检查。');
