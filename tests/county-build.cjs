'use strict';

// 从试玩目录载入原版 Three r160，无须 npm 依赖或浏览器。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../public/demo/three.min.js'),'utf8'), context);
const T = context.THREE;
require('../public/county/build.js');
const { create, renderer, tools } = globalThis.CountyBuild;
const land = (x,z) => x === -6 ? 'river' : x === -7 ? 'canal' : x === 6 && z === 4 ? 'road' : null;
const county = create(land);
const { plan, apply, items, at, restore } = county;
function place(...args) {
  const p = plan(...args);
  assert(p.ok, args.join(',') + ' ' + p.reason);
  assert(apply(p));
}
function reject(...args) {
  const before = items();
  const p = plan(...args);
  assert(!p.ok && p.reason.length);
  assert(!apply(p));
  assert.deepEqual(items(), before);
}

// 整数地界、旋转后的完整占地和静态地物保护。
for (const [x,z] of [[68,55],[-68,-55]]) {
  place('tree',x,z);
  reject('tree',x,z);
  place('erase',x,z);
}
for (const [tool,x,z,r] of [
  ['road',69,55], ['wall',0,-56], ['shop',67,53], ['shop',67,54,1],
  ['house',0,.5], ['road',NaN,0], ['road',0,0,4], ['unknown',1,0],
  ['toString',1,1], ['erase',0,0], ['bridge',0,0], ['tree',-6,2],
  ['canal',-7,2], ['gate',5,4], ['house',5,3], ['erase',6,4]
]) reject(tool,x,z,r);
const pending = plan('tree',66,51);
place('shop',67,53,1);
assert(!apply(pending));
assert.equal(at(66,51),at(68,55));
assert.equal(at(65,53),null);
const erase = plan('erase',68,55);
assert.deepEqual([erase.x,erase.z,erase.w,erase.d], [67,53,3,5]);
assert(apply(erase));
assert.equal(at(66,51),null);
assert(!apply(erase));

// 原河、原渠和新渠均可架桥，拆桥保留底层；门洞只替换自建墙、路。
place('canal',-5,0);
for (const x of [-7,-6,-5]) {
  place('bridge',x,0,1);
  reject('bridge',x,0);
}
for (let x=-2;x<=2;x++) place(x ? 'wall' : 'road',x,0);
place('road',0,1);
place('house',2,2);
reject('gate',0,0);
place('erase',2,2);
const beforeGate = items();
place('gate',0,0);
assert.equal(at(-2,-1),at(2,1));
assert.equal(at(2,0).tool,'gate');
assert.equal(items().length,4);

// 导入按地块规则校验，每份不合法的图册都不得部分覆盖当前地图。
const saved = JSON.parse(JSON.stringify(items()));
const gate = saved.find(item => item.tool==='gate');
const bridge = saved.find(item => item.x===-5);
for (const bad of [
  null, {}, [null], [gate,gate], [gate,{tool:'tree',x:99,z:2,rotation:0}],
  [gate,{tool:'erase',x:0,z:0,rotation:0}], [gate,{...bridge,rotation:-1}],
  [gate,{...bridge,under:[]}], [{...gate,w:1}], [{...gate,rotation:1}],
  [{...gate,under:[{tool:'wall',x:3,z:0,rotation:0}]}],
  [{...gate,under:[{tool:'house',x:0,z:0,rotation:0}]}],
  [gate.under[0],gate], [{...bridge,under:[{...bridge.under[0],under:[gate]}]}]
]) {
  assert.equal(restore(bad),false);
  assert.deepEqual(items(),saved);
}
assert(restore([]));
assert(restore(beforeGate));
assert.deepEqual(items(),beforeGate);
assert(restore(saved));
assert.deepEqual(items(),saved);
place('erase',-2,1);
for (let x=-2;x<=2;x++) assert.equal(at(x,0).tool,x ? 'wall' : 'road');
assert.equal(at(0,1).tool,'road');
for (const x of [-7,-6,-5]) place('erase',x,0);
assert.equal(at(-5,0).tool,'canal');
assert.equal(at(-6,0),null);
reject('road',-7,0);
reject('road',-6,0);
assert(restore(saved));

// 营造总册的名称和占地是存档与选址共用的约定。四向贴边落地后从远角拆整院。
const civic = {
  well:['水井',3,3], clinic:['医馆',3,3], school:['乡学',5,5], workshop:['工坊',5,3],
  watch:['鼓楼',3,3], granary:['义仓',5,3], post:['驿站',5,5], guild:['行会馆',5,5],
  bazaar:['西域大市',7,5], academy:['州学',7,5], depot:['转运仓',7,5],
  court:['府衙',7,7], inspect:['巡察院',7,7], customs:['互市关',7,5], fort:['都护军堡',9,7]
};
assert.equal(Object.keys(tools).length,25); // 二十四式加拆除
for(const [kind,[name,width,depth]] of Object.entries(civic)){
  const type=tools[kind];
  assert.deepEqual([type.name,type.w,type.d],[name,width,depth]);
  for(let turn=0;turn<4;turn++){
    const [w,d]=turn%2?[depth,width]:[width,depth];
    const x=68-(w-1)/2, z=55-(d-1)/2;
    const m=create(land), p=m.plan(kind,x,z,turn);
    assert.deepEqual([p.w,p.d],[w,d]);
    assert(!m.plan(kind,x+1,z,turn).ok && !m.plan(kind,x,z+1,turn).ok);
    assert(!m.plan(kind,6+(w-1)/2,4+(d-1)/2,turn).ok,name+' 压到原有道路');
    assert(m.apply(p));
    const copy=JSON.parse(JSON.stringify(m.items()));
    assert(m.restore(copy));
    assert.deepEqual(m.items(),copy);
    for(let i=0;i<w;i++)for(let j=0;j<d;j++){
      assert.equal(m.at(68-i,55-j),m.at(x,z));
      assert(!m.plan('road',68-i,55-j).ok);
    }
    assert(m.apply(m.plan('tree',68-w,55)));
    assert(m.apply(m.plan('erase',68,55)));
    assert.deepEqual(m.items().map(item=>item.tool),['tree']);
    assert(m.plan(kind,x,z,turn).ok);
  }
}

// 每件自建模型在四种朝向下都须落在所占地块内。
const group = new T.Group();
const scene = renderer(T, group, land);
for (const kind of Object.keys(tools)) {
  if (kind==='erase') continue;
  for (let turn=0;turn<4;turn++) {
    const model = create(land);
    const p = model.plan(kind,kind==='bridge' ? -6 : 0,0,turn);
    assert(model.apply(p));
    scene.sync(model.items());
    const meshes = group.children.filter(m=>m.visible);
    assert.equal(meshes.length,1);
    const mesh=meshes[0], matrix = new T.Matrix4();
    mesh.getMatrixAt(0,matrix);
    mesh.geometry.computeBoundingBox();
    const {min,max}=mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
    const eps=.00001;
    assert(min.y>=-eps && max.y>0, kind + ' 底面越界');
    assert(min.x>=p.x-p.w/2-eps && max.x<=p.x+p.w/2+eps, kind+' 东西越界');
    assert(min.z>=p.z-p.d/2-eps && max.z<=p.z+p.d/2+eps, kind+' 南北越界');
    if (['gate','bridge','customs','fort'].includes(kind)) {
      // 沿实际朝向检查通道，避免添加门扇、横撑后堵住门洞或桥面。
      const far=Math.max(2,tools[kind].d/2+.1);
      const near=kind==='fort'?0:-far;
      for (const dx of [-.30,0,.30]) {
        const eye = new T.Vector3(dx,kind==='bridge' ? .5 : 1.43,near).applyMatrix4(matrix);
        const dir = new T.Vector3(0,0,1).transformDirection(matrix);
        const ray = new T.Raycaster(eye,dir,0,far-near);
        assert.equal(ray.intersectObject(mesh).length,0,kind+' 通道受阻');
      }
    }
    if(kind==='fort'){
      // 仰看门洞与俯瞰操场互为补充，防止门楼的屋顶错落在院心。
      const heightAt=z=>{
        const eye=new T.Vector3(0,6,z).applyMatrix4(matrix);
        const ray=new T.Raycaster(eye,new T.Vector3(0,-1,0));
        return ray.intersectObject(mesh)[0].point.y;
      };
      assert(heightAt(2.88)>2.2 && heightAt(0)<.2,'军堡门檐或操场位置错误');
    }
    if (turn!==0) continue;
    // 同一材质的非瓦面三角形三个顶点全部清零，避免着色时把横梁、立柱误作瓦片。
    const {course,position,normal,color}=mesh.geometry.attributes;
    for(const attr of [position,normal,color]){
      assert.equal(attr.count,position.count);
      assert(attr.array.every(Number.isFinite),kind+' 顶点属性异常');
    }
    assert.equal(course.count,position.count);
    assert.equal(course.itemSize,2);
    let tiles=0;
    for (let i=0;i<course.count;i+=3) {
      assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99,kind+' 存在退化三角形');
      const roof=course.getY(i)>0;
      for (let j=i;j<i+3;j++) {
        const u=course.getX(j),v=course.getY(j);
        if (roof) assert(Number.isFinite(u) && u>=0 && Number.isFinite(v) && v>=1);
        else assert(u===0 && v===0);
      }
      if (roof) tiles++;
    }
    assert.equal(tiles>0,!['road','canal','wall','bridge','tree','farm','bazaar'].includes(kind),kind+' 瓦面标记错误');
  }
}

// 同时建两座同式建筑，仅按种类创建批次。旋转、清图、还原都复用原几何和材质。
const paired=create(()=>null);
for(const [i,kind] of Object.keys(civic).entries()){
  for(const x of [-54,15]){
    const p=paired.plan(kind,x+(i%5)*10,Math.floor(i/5)*10,x<0?0:1);
    assert(paired.apply(p));
  }
}
const visible=()=>group.children.filter(m=>m.visible);
scene.sync(paired.items());
const mixed=visible();
assert.equal(mixed.length,Object.keys(civic).length);
assert(mixed.every(m=>m.isInstancedMesh && m.count===2 && m.material===mixed[0].material));
scene.sync([]);
assert.equal(visible().length,0);
scene.sync(paired.items());
assert.equal(visible().length,mixed.length);
assert(visible().every((mesh,i)=>mesh===mixed[i]));

// 连续画路后回退重建，不累积旧网格，扩容时释放旧实例。
const roads=create(land);
assert(roads.apply(roads.plan('road',0,0)));
scene.sync(roads.items());
const first=group.children.find(m=>m.visible);
let disposed=false;
first.addEventListener('dispose',()=>{ disposed=true; });
for (let i=1;i<=60;i++) assert(roads.apply(roads.plan('road',i,0)));
scene.sync(roads.items());
assert(disposed);
const roadMesh=group.children.find(m=>m.visible);
assert.equal(roadMesh.count,61);
const batches=group.children.length;
for(let i=0;i<30;i++) {
  scene.sync([]);
  assert(!group.children.some(m=>m.visible));
  scene.sync(roads.items());
  assert.equal(group.children.length,batches);
  assert.equal(roadMesh.count,61);
}
console.log('通过营造二十四式四向地界、占地保护、门桥关堡通行、瓦面标记、拆除、图册原子还原及实例合批测试。');
