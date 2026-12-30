'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// 使用网页实际加载的本地脚本，只有时钟与浏览器存储由测试控制。
const storage = new Map();
const context = vm.createContext({
  performance: { now: () => 0 },
  localStorage: { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) }
});
context.window = context;
for (const file of ['demo/three.min','county/land','county/town','county/build','county/world']) {
  const filename = require.resolve('../public/' + file + '.js');
  vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
}
const { THREE:T, countyTerrain, countyView, countyWorks, countyStroke } = context;
const sights = vm.runInContext('sights',context);
const viewsOfBuildings = vm.runInContext('architectureViews',context);
const terrain = countyTerrain();
const scene = new T.Scene();
context.makeCountyLand(T,scene,terrain.mark);
context.makeCountyTown(T,scene,terrain.mark);
const works = countyWorks(terrain);
const { model, commit, history, file } = works;
const stroke = (tool,x,z,endX,endZ,rot=0) => countyStroke(model,tool,rot,{x,z},{x:endX,z:endZ});

// 单一瓦面坐标覆盖全部屋顶，非瓦件可以为零。负行坐标表示夯土。
let tiled=0,plaster=false;
scene.traverse(node=>{
  const uv=node.geometry?.attributes?.course;
  if(!uv)return;
  assert.equal(uv.count,node.geometry.attributes.position.count);
  assert.equal(uv.itemSize,2);
  assert(uv.array.every(Number.isFinite));
  let roof=false;
  for(let i=0;i<uv.count;i++){
    if(uv.getY(i)>0)roof=true;
    if(uv.getY(i)<0)plaster=true;
  }
  if(roof)tiled++;
});
assert(tiled>=2&&plaster,'县城和郊外均应有铺瓦面，且城墙有夯土纹理');

// 关键地标的真实占地，包括城门覆盖主街、东津桥覆盖河道。
for (const [x,z] of [[0,20],[0,-20],[24,0],[-24,0]]) assert.equal(terrain.kind(x,z),'gate');
const kinds = {court:'yamen',market:'shop',temple:'temple',inn:'inn',stores:'store',
  east:'bridge',mill:'mill',ford:'river'};
for (const [id,kind] of Object.entries(kinds)) {
  const [,x,z] = sights[id];
  assert.equal(terrain.kind(x,z),kind);
  assert(!model.plan('road',x,z).ok);
  assert(!model.plan('erase',x,z).ok);
}
for (const id of ['plot','field','plain']) {
  const [name,x,z] = sights[id];
  for (const tool of ['house','shop','farm','gate']) {
    assert(model.plan(tool,x,z).ok,name+' 应能建造 '+tool);
  }
}
assert(!model.plan("wall",2,9).ok,"东市摊位边界");
assert(!model.plan("bridge",36,2).ok,"东津桥栏杆边界");
const [,fx,fz] = sights.ford;
const crossing = stroke('bridge',fx-7,fz,fx+7,fz);
const spans = crossing.filter(p=>p.ok);
assert.equal(spans.length,5);
assert(spans.every((p,i)=>p.x===fx+i-2 && p.rotation===1 && terrain.kind(p.x,p.z)==='river'));
assert.equal(commit(crossing),5);
assert.equal(works.back.length,1);
const savedBridge = file();
assert(history(false));
assert.equal(model.items().length,0);
assert(history(true));
assert.equal(file(),savedBridge);
assert.equal(countyWorks(terrain).file(),savedBridge);

// 斜线需四向相邻，反向也不能跳格。整笔只入历史一次，建筑按松手位置落一座。
const [,px,pz] = sights.plain;
for (const dx of [-5,5]) for (const dz of [-3,3]) {
  const line=stroke('canal',px,pz,px+dx,pz+dz);
  assert.equal(line.length,9);
  assert(line.every(p=>p.ok));
  for (let i=1;i<line.length;i++) {
    assert.equal(Math.abs(line[i].x-line[i-1].x)+Math.abs(line[i].z-line[i-1].z),1);
  }
  assert.equal(commit(line),9);
  assert(history(false));
  assert.equal(file(),savedBridge);
}
const shop=stroke('shop',px-4,pz-4,px,pz,1);
assert.equal(commit(shop),1);
assert.equal(model.at(px,pz).rotation,1);
assert(!history(true)); // 新笔画清除重做
const savedShop = file();
assert.equal(commit(stroke('erase',px,pz-2,px,pz+2)),1);
assert.equal(file(),savedBridge);
assert(history(false));
assert.equal(file(),savedShop);

// 失效的文件既不能改地物也不能改撤销记录；有效导入可以整笔撤回。
const undoCount = works.back.length;
for (const invalid of ['{','{}','{"version":2,"buildings":[]}',
  '{"version":1,"buildings":[{"tool":"road","x":24,"z":0,"rotation":0}]}']) {
  assert(!works.load(invalid));
  assert.equal(file(),savedShop);
  assert.equal(works.back.length,undoCount);
}
assert(works.load(savedBridge));
assert.equal(file(),savedBridge);
assert(history(false));
assert.equal(file(),savedShop);
const key = storage.keys().next().value;
storage.set(key,'未读完的旧图册');
const recovery = countyWorks(terrain);
assert(recovery.warning());
assert.equal(recovery.commit([recovery.model.plan('road',px,pz)]),1);
assert.equal(storage.get(key),'未读完的旧图册');
assert(recovery.load(savedShop));
assert.equal(storage.get(key),savedShop);
assert.equal(recovery.warning(),'');
context.localStorage.setItem = () => { throw new Error('存储不可用'); };
assert(recovery.history(false));
assert(recovery.warning());
assert.equal(JSON.parse(recovery.file()).buildings.length,1);

// 舆图投影同时比对 Three 正交相机与反算落点，避免正反公式同错仍然通过。
const close = (a,b) => assert(Math.abs(a-b)<1e-7,a+' 与 '+b+' 不符');
assert.equal(viewsOfBuildings.length,8);
context.innerWidth=1366;
context.innerHeight=768;
for(const view of viewsOfBuildings){
  const cam=countyView();
  cam.go(view);cam.advance(1000);
  const [,x,z,,a,p,h]=view;
  const pivot=[x+Math.sin(a)*h/Math.tan(p),z+Math.cos(a)*h/Math.tan(p),h];
  for(const yaw of [-.87,Math.PI/2,.31,Math.PI]){
    cam.adjust(1,yaw,.06);
    const [u,v]=cam.screen(...pivot);
    close(u,683);close(v,384);
  }
}
console.log('通过城郊屋瓦、夯土材质坐标和 8 个建筑近赏旋转中心检查。');
let views = 0;
for (const [width,height] of [[1440,900],[390,844],[844,390]]) {
  context.innerWidth=width;
  context.innerHeight=height;
  const cam = countyView();
  for (const sight of Object.values(sights)) {
    cam.go(sight);
    assert(cam.travelling());
    cam.advance(1000);
    assert(!cam.travelling());
    const {x,z,a,p} = cam.view;
    close(x,sight[1]);
    close(z,sight[2]);
    const w=width/(2*cam.scale()), h=height/(2*cam.scale());
    const lens=new T.OrthographicCamera(-w,w,h,-h,.1,800);
    lens.position.set(x+360*Math.sin(a)*Math.cos(p),360*Math.sin(p),z+360*Math.cos(a)*Math.cos(p));
    lens.lookAt(x,0,z);
    lens.updateMatrixWorld();
    for (const [dx,dz,y] of [[0,0,0],[2,-1,0],[-3,4,2]]) {
      const [u,v]=cam.screen(x+dx,z+dz,y);
      const ndc=new T.Vector3(x+dx,y,z+dz).project(lens);
      close(u,(1+ndc.x)*width/2);
      close(v,(1-ndc.y)*height/2);
      if (!y) {
        const point=cam.point(u,v);
        close(point.x,x+dx);
        close(point.z,z+dz);
      }
    }
    views++;
  }
  const u=width*.58, v=height*.46, target=cam.point(u,v);
  cam.adjust(.43,1.8,-.32,u,v);
  close(cam.point(u,v).x,target.x);
  close(cam.point(u,v).z,target.z);
  cam.pan(25,-14);
  const moved=cam.screen(target.x,target.z);
  close(moved[0],u+25);
  close(moved[1],v-14);
}
console.log('通过实际地块、三处空地、五段连桥、四向描线、撤销重做、存取容错与 '+views+' 组相机投影测试。');

// 确保随附的新坊、田庄和跨河长桥一直可以导入并保留全部工具类型。
const sample=fs.readFileSync(require.resolve('../public/county/新坊与南郊-营造图.json'),'utf8');
assert(works.load(sample));
assert.equal(file(),sample);
assert.equal(new Set(model.items().map(m=>m.tool)).size,9);
assert.equal(model.at(21,11).under[0].tool,'canal');
assert.equal(model.at(9,32).tool,'gate');
assert.equal(model.at(36,-34).tool,'bridge');
console.log('通过新坊与南郊示例图册的九类营造物完整读回检查。');
