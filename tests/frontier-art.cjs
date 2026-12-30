'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../public/demo/three.min.js'),'utf8'),context);
const T=context.THREE;
require('../public/county/frontier-map.js');
require('../public/county/frontier-art.js');
const {marks,walls}=globalThis.FrontierMap;

function render(items){
  const group=new T.Group();
  const before=structuredClone(items);
  makeFrontierArt(T,group,items);
  assert.deepEqual(items,before,'绘景改动了地籍');
  group.updateMatrixWorld(true);
  assert(group.children.length<=4,'静态模型没有合批');
  assert(new Set(group.children.map(m=>m.material)).size<=2,'材质按单体重复创建');
  for(const mesh of group.children){
    assert(mesh.isMesh&&mesh.castShadow&&mesh.receiveShadow);
    if(mesh.isInstancedMesh){
      assert(mesh.instanceMatrix.array.every(Number.isFinite));
      assert(mesh.instanceColor.array.every(Number.isFinite));
      continue;
    }
    const {position,color,normal,course}=mesh.geometry.attributes;
    for(const attr of [position,color,normal,course]){
      assert.equal(attr.count,position.count);
      assert(attr.array.every(Number.isFinite),'表面存在无效坐标');
    }
    for(let i=0;i<position.count;i+=3){
      assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,'表面存在退化三角形');
      const type=Math.sign(course.getY(i));
      for(let j=i;j<i+3;j++){
        assert.equal(Math.sign(course.getY(j)),type,'单个三角形跨越屋瓦、夯土材质');
        if(!type)assert.equal(course.getX(j),0);
      }
    }
  }
  return group;
}
function single(mark){
  const g=render([mark]),bounds=new T.Box3().setFromObject(g),{min,max}=bounds;
  const {x,z,w,d,kind}=mark,e=.00001;
  assert(!bounds.isEmpty());
  assert(min.x>=x-w/2-e&&max.x<=x+w/2+e,kind+' 东西越界');
  assert(min.z>=z-d/2-e&&max.z<=z+d/2+e,kind+' 南北越界');
  assert(min.y>=-e&&max.y>0,kind+' 底面越界');
  return {g,min,max};
}
function painted(g,type){
  return g.children.some(m=>{
    const attr=m.geometry.getAttribute('course');
    if(!attr)return false;
    for(let i=0;i<attr.count;i++)if(Math.sign(attr.getY(i))===type)return true;
    return false;
  });
}
assert.equal(render([]).children.length,0);

// 由实际场地生成，不另造一组简化尺寸。每一种物件单独验占地，再整图验合批。
const checked=new Set();
for(const site of [0,1,2]){
  const f={seed:1731,site,ring:null,stage:0,cleared:[]};
  const list=marks(f);
  assert(!list.some(m=>m.kind==='wall'||m.kind==='gate'));
  for(const m of list){
    const id=[m.kind,m.rotation,m.w,m.d].join('/');
    if(checked.has(id))continue;
    checked.add(id);
    const {g}=single(m);
    assert(!painted(g,1),'旧聚落不应误用瓦片材质');
    if(['hut','yamen','ruin'].includes(m.kind))assert(painted(g,-1));
  }
  render(list);
  render(marks({...f,stage:3,ring:'outer'}));
}
// 清理和重建不应改变相邻建筑上的物件与颜色。
const base=marks({seed:1731,site:0,stage:0,cleared:[]});
const roads=render(base.filter(m=>m.kind==='road'));
for(const [x,z] of [[24.75,0],[-24.75,0],[0,20.75],[0,-20.75]]){
  const down=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0));
  assert(down.intersectObject(roads,true).length,'驿道接缝未合拢');
}
const sample=base.filter(m=>m.kind==='hut'||m.kind==='ruin'||m.kind==='stall');
const first=render(sample);
render(base.filter(m=>m.kind!=='ruin'));
const again=render(sample);
for(const [i,a] of first.children.entries()){
  const b=again.children[i];
  if(a.isInstancedMesh){
    assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array);
    assert.deepEqual(a.instanceColor.array,b.instanceColor.array);
  }else for(const attr of ['position','color','course'])
    assert.deepEqual(a.geometry.attributes[attr].array,b.geometry.attributes[attr].array);
}

for(const ring of ['inner','outer']){
  let gateHeight=0,wallHeight=0;
  for(const stage of [1,2,3]){
    const parts=walls(ring,stage);
    let highGate=0,highWall=0;
    const directions=new Set();
    for(const m of parts){
      const {g,max}=single(m);
      assert.equal(painted(g,1),stage===3&&(m.kind==='gate'||m.w>1));
      if(stage===2)assert(painted(g,-1));
      if(m.kind==='wall'){
        highWall=Math.max(highWall,max.y);
        continue;
      }
      directions.add(m.rotation);
      highGate=Math.max(highGate,max.y);
      const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),m.rotation*Math.PI/2);
      const dir=new T.Vector3(0,0,1).applyQuaternion(q);
      // 沿城门本地方向穿过整座门楼。三格通行净宽及驼队高度均不能被挂灯和门柱占用。
      for(const x of [-1.5,-.75,0,.75,1.5])for(const y of [.1,1.37,2.08]){
        const eye=new T.Vector3(x,y,-1).applyQuaternion(q).add(new T.Vector3(m.x,0,m.z));
        assert.equal(new T.Raycaster(eye,dir,0,2).intersectObject(g,true).length,0,m.label+' 门洞受阻');
      }
    }
    assert.equal(directions.size,4);
    assert(highGate>highWall&&highGate>gateHeight&&highWall>wallHeight,'城防升级轮廓没有变化');
    gateHeight=highGate;wallHeight=highWall;
  }
}
// 1440×900 开局视角。两株胡杨在同一视线上，前一株树冠投影到后一株树脚。
require('../public/county/build.js');
Object.assign(context,{innerWidth:1440,innerHeight:900,window:{addEventListener(){}}});
for(const name of ['world','graphics','controls'])
  vm.runInContext(fs.readFileSync(require.resolve('../public/county/'+name+'.js'),'utf8'),context);
const view=context.countyView(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,800);
function aim(x,z,size,a,p){
  Object.assign(view.view,{x,z,size,a,p});
  const unit=view.scale();
  camera.right=720/unit;camera.left=-camera.right;
  camera.top=450/unit;camera.bottom=-camera.top;
  camera.position.set(x+360*Math.sin(a)*Math.cos(p),360*Math.sin(p),z+360*Math.cos(a)*Math.cos(p));
  camera.lookAt(x,0,z);camera.updateMatrixWorld();camera.updateProjectionMatrix();
}
aim(0,1,29,.29,.83);
const terrain={frontier:true},works=new T.Group(),at=FrontierMap.index(base);
let scene=render(base);
const pick=(u,v)=>context.countyFrontierPick(T,terrain,camera,scene,works,u,v);
const ground=view.point(1097,280);
assert.equal(at(Math.round(ground.x),Math.round(ground.z)).id,32);
for(const [u,v,x,z] of [[1097,280,10,-8],[708,606,2,9],[821,472,4,3]]){
  const hit=pick(u,v);
  assert.equal(at(hit.x,hit.z),at(x,z),'树冠或屋顶没有选中对应的地籍');
}
terrain.frontier=null;
assert.equal(pick(1097,280),null,'旧城应沿用原来的地面选格');
terrain.frontier=true;

const canvas={addEventListener(){},setPointerCapture(){},classList:{add(){},remove(){}}};
context.document={elementFromPoint:()=>canvas};
let calls=0,seen,planned;
const ui={tool:'',model:CountyBuild.create(()=>null),check:p=>p,dirty(){},hideInfo(){},
  inspect:p=>{seen=p},build:plans=>{planned=plans[0]},pick:(x,y)=>{calls++;return pick(x,y)}};
context.countyControls(canvas,view,ui);
const pointer={button:0,pointerId:1,clientX:1097,clientY:280,preventDefault(){}};
canvas.onpointerdown(pointer);canvas.onpointerup(pointer);
assert.equal(at(seen.x,seen.z).id,34);
ui.tool='road';
canvas.onpointerdown(pointer);canvas.onpointerup(pointer);
assert.equal(calls,1,'营造落笔不应触发实景拾取');
assert.equal(at(planned.x,planned.z).id,32,'营造仍应使用地面格心');

// 清理后的原址、转向和自建楼阁遮挡均使用当前场景，不保留旧网格的命中缓存。
scene=render(base.filter(m=>m.id!==34));
const after=pick(1097,280);
assert(!after||at(after.x,after.z)?.id!==34);
aim(2,9,8,0,Math.PI/4);
scene=render([at(2,9)]);
const crown=view.screen(2,9,1.55);
assert.equal(pick(...crown).z,9);
const built=CountyBuild.renderer(T,works);
const watch=CountyBuild.create(()=>null);
assert(watch.apply(watch.plan('watch',2,11)));
built.sync(watch.items());works.updateMatrixWorld(true);
const front=pick(...crown);
assert.equal(watch.at(front.x,front.z)?.tool,'watch','应先看到遮住树冠的自建鼓楼');
built.sync([]);
assert.equal(pick(...crown).z,9);
console.log('通过开荒三地实景、地籍包络、材质合批、清理复现、内外三级城防及 24 座门楼的 360 条通行射线检查。');
console.log('通过前后树冠、屋顶与自建遮挡拾取，营造落笔和旧城仍按地面选格。');
