'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context=vm.createContext({innerWidth:640,innerHeight:480,devicePixelRatio:1});
for(const file of ['demo/three.min','county/world','county/illustration'])
  vm.runInContext(fs.readFileSync(require.resolve('../public/'+file+'.js'),'utf8'),context);
const T=context.THREE;
require('../public/county/build.js');
require('../public/reign/borough.js');

// 用正式地籍和户籍的装饰接口，不能把住户或产权状态写入自由营造的图册。
const land=()=>null,group=new T.Group(),engine=CountyBuild.renderer(T,group,land);
const visible=()=>group.children.filter(m=>m.visible);
function record(tool,turn,x=16,z=11){
  const model=CountyBuild.create(land);
  assert(model.apply(model.plan(tool,x,z,turn)));
  return model.items()[0];
}
function decorate(item,level,n,privateLot){
  const {x,z,tool}=item;
  const houses=tool==='house'?[{x,z,level,ids:Array.from({length:n},(_,i)=>i+1),private:privateLot}]:[];
  const lots=privateLot?[{x,z,tool}]:[];
  return Object.freeze(ReignBorough.decorate({living:{houses},privateWorks:{lots}},[item])[0]);
}
function checkSurfaces(mesh){
  const {position,color,course,normal}=mesh.geometry.attributes;
  for(const attr of [position,color,course,normal]){
    assert.equal(attr.count,position.count);
    assert(attr.array.every(Number.isFinite));
  }
  assert.equal(course.itemSize,2);
  let tiles=0;
  for(let i=0;i<position.count;i+=3){
    assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'退化三角形');
    const tile=course.getY(i)>0;
    if(tile)tiles++;
    for(let j=i;j<i+3;j++){
      if(tile)assert(course.getY(j)>=1&&course.getX(j)>=0);
      else assert(course.getY(j)===0&&course.getX(j)===0);
    }
  }
  assert(tiles>0,'屋面没有接入瓦纹');
}
function inspect(item){
  engine.sync([item]);
  const meshes=visible();
  assert.equal(meshes.length,1);
  const mesh=meshes[0],matrix=new T.Matrix4();
  assert(mesh.isInstancedMesh&&mesh.count===1);
  mesh.getMatrixAt(0,matrix);
  const {x,z,w,d,rotation}=item;
  const expected=new T.Matrix4().makeRotationY(rotation*Math.PI/2).setPosition(x,0,z);
  matrix.elements.forEach((e,i)=>assert(Math.abs(e-expected.elements[i])<1e-5));
  mesh.geometry.computeBoundingBox();
  const {min,max}=mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
  assert(min.y>=-1e-5&&max.y>0);
  assert(min.x>=x-w/2-1e-5&&max.x<=x+w/2+1e-5,'东西越界');
  assert(min.z>=z-d/2-1e-5&&max.z<=z+d/2+1e-5,'南北越界');
  if(!rotation)checkSurfaces(mesh);
  if(item.level){
    const ray=(u,y,v,dy,dz)=>{
      const eye=new T.Vector3(u,y,v).applyMatrix4(matrix);
      const dir=new T.Vector3(0,dy,dz).transformDirection(matrix);
      return new T.Raycaster(eye,dir).intersectObject(mesh)[0]?.distance??Infinity;
    };
    const height=(u,v)=>6-ray(u,6,v,-1,0);
    if(item.level===1)assert(height(0,.55)>1.4&&max.y<2.6,'灰瓦房屋面');
    else{
      assert(height(0,.55)<.31,'天井被屋顶盖住');
      if(item.level===2){
        assert(height(0,-.75)>2.4&&max.y<3,'合院正房');
        for(const k of [-1,1])assert(height(k*.94,.527)>1.48,'合院缺少厢房');
      }else assert(height(0,-.41)>4,'楼院缺少上层');
      assert.equal(ray(0,.694,1.51,0,-1)<.31,item.occupied===0,'开门与落锁不符');
    }
  }
  return mesh.geometry;
}

const examples=[];
for(const tool of ['house','shop'])for(let turn=0;turn<4;turn++){
  const base=record(tool,turn),snapshot=structuredClone(base);
  const [plain]=ReignBorough.decorate(null,[base]);
  assert.equal(plain,base);
  const legacy=inspect(plain);
  if(!turn)examples.push(base);
  for(const level of tool==='house'?[1,2,3]:[1])for(const n of tool==='house'?[0,4]:[0]){
    for(const owned of [false,true]){
      if(tool==='shop'&&!owned)continue;
      const upgraded=decorate(base,level,n,owned);
      const geo=inspect(upgraded);
      assert.notEqual(geo,legacy);
      if(!turn)examples.push(upgraded);
    }
  }
  assert.equal(inspect(base),legacy,'回到自由营造后模型未还原');
  assert.deepEqual(base,snapshot);
}

// 户数、朝向和位置不应各生一批。连续换图不能让旧屋残留或重复分配。
const pairs=examples.flatMap((item,i)=>{
  const first={...item,x:-52+7*i,z:11};
  const second={...first,z:18,rotation:2};
  if(second.occupied)second.occupied++;
  return [first,second];
});
engine.sync(pairs);
const batches=visible();
assert.equal(batches.length,examples.length);
assert(batches.every(m=>m.count===2&&m.material===batches[0].material));
for(let i=0;i<8;i++){
  engine.sync([]);
  assert.equal(visible().length,0);
  engine.sync(pairs);
  assert.equal(group.children.length,batches.length);
  visible().forEach((mesh,j)=>assert.equal(mesh,batches[j]));
}

// 无 WebGL 时记录实际 Canvas2D 绘制指令，同机位下换房、换产权应立即重画。
let trace=[];
const ctx={createPattern:()=>null,createLinearGradient:()=>({addColorStop(){}})};
for(const name of ['beginPath','closePath','lineTo','moveTo','fill','stroke','ellipse','fillRect',
  'fillText','save','restore','clip','transform','setTransform']){
  ctx[name]=(...args)=>{
    assert(!args.some(v=>typeof v==='number'&&!Number.isFinite(v)),'投影坐标无效');
    trace.push(name,args);
    if(name==='stroke')trace.push(ctx.strokeStyle,ctx.lineWidth);
    if(name.startsWith('fill'))trace.push(ctx.fillStyle);
  };
}
const canvas={getContext:()=>ctx};
context.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
const cam=context.countyView(),paper=context.countyIllustration(canvas,context.countyTerrain(),cam);
Object.assign(cam.view,{x:16,z:9.4,a:.28,p:.62,size:7});
function strokes(item,moving=false){
  trace=[];
  paper.sync([item]);
  paper.draw(0,moving);
  assert(trace.includes('stroke'));
  return JSON.stringify(trace);
}
const frames=examples.map(item=>strokes(item));
assert.equal(new Set(frames).size,examples.length,'舆图混用了不同宅院或产权的笔触');
examples.forEach((item,i)=>assert.equal(strokes(item)===frames[i],true,'切换后舆图出现残留'));
for(let turn=0;turn<4;turn++)for(const level of [1,2,3]){
  const home=decorate(record('house',turn),level,4,true);
  assert(strokes(home)===strokes({...home,occupied:7}));
  strokes(home,true);
}
console.log('通过三级民居与民营商铺四向地界、瓦纹、天井与门锁射线、旧图册隔离、实例合批及纸本舆图重绘检查。');
