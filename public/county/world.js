'use strict';

// 地标依次记录名称、地面坐标、视野高度、方位和俯角。
const sights = {
  gate: ['南门长街', 0, 19.5, 17, .54, .61],
  city: ['河西县城', 0, 0, 55, .18, .87],
  court: ['河西县衙', -8,-9,16,.35,.74],
  market: ['东市', 4,8,15,-.57,.63],
  temple: ['慈恩寺', 15,-11,21,.55,.67],
  inn: ['通远客栈', -5,11,13,-.53,.58],
  garrison: ['西营', -18,-11,18,.2,.77],
  stores: ['常平仓', 19,-4,15,-.44,.69],
  east: ['东津桥',36,0,22,-.62,.65],
  mill: ['河畔水磨',44,14,18,-.65,.6],
  village: ['桥头村',49,-12,25,-.52,.75],
  west: ['榆泉村',-43,-28,28,.46,.7],
  south: ['柳湾村',17,47,26,-.39,.7],
  plot: ['城东新坊',16,11,18,.22,.87],
  field: ['南郊空地',14,33,21,-.2,.87],
  ford: ['北河滩',36,-34,17,0,.98],
  plain: ['西郊空地',-37,11,22,-.4,.81],
  steppe: ['西南牧场',-41,32,20,-.45,.63],
  grove: ['胡杨林',-19,36,22,.51,.71],
  all: ['河西全境',0,7,106,0,1.08]
};
const oldSights={...sights};

// 近赏镜头另存转轴高度。拖动转向时以檐柱、门洞等为中心，减少高楼出画。
const architectureViews = [
  ['河西南门', -2.38,15.57,10.3,.48,.585,3.5],
  ['河西县衙', -8.46,-14.5,7.3,.21,.479,1.6],
  ['东市铺面', 6.43,6.61,7.15,-1.14,.54,1.8],
  ['通远客栈', -6.98,9.17,7.65,1.17,.51,1.93],
  ['慈恩寺塔', 13.17,-15.95,12.3,.36,.625,4.4],
  ['南关茶楼', 7.3,21.65,8.1,-1.03,.49,1.75],
  ['榆泉村舍', -46.92,-31.92,7.84,.37,.44,1.25],
  ['祁连水磨', 44.69,12.72,7.64,-1.08,.55,1.15]
];

function countyTerrain() {
  const marks = [], cells = new Map();
  const precedence = {road:1,tree:2,river:5,canal:5,wall:6,gate:7,bridge:8};
  const key = (x,z) => z*1000+x;
  const original = (x,z) => cells.get(key(x,z));
  let openLand,edges,oldTown,lookup,signature='';
  // 只有聚落开局沿用老城郊野。新县图的空格也属于新县，不能透出旧地籍。
  const at = (x,z) => lookup?lookup(x,z):original(x,z);
  function mark(kind,x,z,w,d,label) {
    if (Math.abs(x)-w/2>75 || Math.abs(z)-d/2>62) return;
    const place = {kind, x,z,w,d,label};
    marks.push(place);
    // 河水按格心取样，街沿与桥栏计入边界，细小建筑按覆盖范围占地。
    const pad = kind==='river' ? 0 : ['road','bridge'].includes(kind) ? .08 : .31;
    for(let j=Math.ceil(z-d/2-pad); j<z+d/2+pad; j++) {
      for(let i=Math.ceil(x-w/2-pad); i<x+w/2+pad; i++) {
        const prev = at(i,j);
        if (!prev || (precedence[kind]||4) >= (precedence[prev.kind]||4)) cells.set(key(i,j),place);
      }
    }
  }
  // 郊野只登记一次。地图切换保留田号、河道和外村的原对象引用。
  function captureLand(){openLand=new Map(cells);edges=marks.slice()}
  const kind=(x,z)=>at(x,z)?.kind||null;
  kind.original=(x,z)=>original(x,z)?.kind||null;
  kind.wild=(x,z)=>openLand?.get(key(x,z))?.kind||null;
  const classicBounds={halfX:68,halfZ:55,x:68,z:55,w:137,d:111};
  const terrain={marks,mark,at,kind,captureLand,revision:0,frontier:null,countyMap:null,baseCountyMap:null,isV3:false,bounds:classicBounds,parts:[],views:architectureViews};
  function syncKindMeta(layout){
    kind.isV3=!!layout;
    kind.bounds=layout?layout.bounds:classicBounds;
    kind.mapLayout=layout||null;
    kind.heightAt=layout?layout.heightAt:undefined;
    kind.tierAt=layout?layout.tierAt:undefined;
    kind.slopeOk=layout?layout.slopeOk:undefined;
  }
  syncKindMeta(null);
  terrain.setCountyMap=(layoutOrConfig,cleared=[])=>{
    oldTown??=marks.slice();
    if(!layoutOrConfig){
      if(!terrain.countyMap&&!terrain.frontier)return false;
      signature='';
      terrain.countyMap=terrain.baseCountyMap=null;terrain.frontier=null;terrain.isV3=false;
      terrain.bounds=classicBounds;terrain.parts=[];lookup=null;
      syncKindMeta(null);
      marks.splice(0,marks.length,...oldTown);
      Object.assign(sights,oldSights);
      terrain.views=architectureViews;
      terrain.revision++;
      return true;
    }
    const supplied=typeof layoutOrConfig.at==='function'?layoutOrConfig:null;
    const cfg=supplied?supplied.config:CountyMap.normalizeConfig(layoutOrConfig);
    const removed=new Set([...(supplied?.cleared||[]),...cleared].filter(n=>Number.isSafeInteger(n)&&n>0));
    const ids=[...removed].sort((a,b)=>a-b);
    const next=['v3',cfg.biome,cfg.size,cfg.seed,cfg.walled?1:0,cfg.ink===true?1:0,...ids].join('/');
    if(next===signature&&terrain.countyMap)return false;
    // 任职重放共享初始底图。遮住已清除的地物，保留原图供实录回看。
    const base=supplied&&!supplied.cleared?.length?supplied:CountyMap.generate(cfg);
    let layout=base;
    if(ids.length){
      const visible=base.marks.filter(m=>!removed.has(m.id));
      const at=(x,z)=>{
        const mark=base.at(x,z);
        return mark&&removed.has(mark.id)?undefined:mark;
      };
      layout={...base,cleared:ids,marks:visible,at,index:custom=>base.index(custom||visible)};
    }
    signature=next;
    terrain.frontier=null;
    terrain.baseCountyMap=base;
    terrain.countyMap=layout;
    terrain.isV3=true;
    terrain.bounds={...layout.bounds,x:layout.bounds.halfX,z:layout.bounds.halfZ};
    terrain.parts=layout.marks;
    lookup=(x,z)=>layout.at(x,z);
    syncKindMeta(layout);
    marks.splice(0,marks.length,...layout.marks);
    Object.assign(sights,oldSights,layout.sights);
    terrain.views=layout.views||architectureViews;
    terrain.revision++;
    return true;
  };
  terrain.setFrontier=f=>{
    const next=f?[f.site,f.seed,f.ring,f.stage,...f.cleared].join('/'):'';
    terrain.frontier=f||null;
    if(next===signature&&!terrain.isV3)return false;
    oldTown??=marks.slice();
    terrain.countyMap=terrain.baseCountyMap=null;terrain.isV3=false;terrain.bounds=classicBounds;
    syncKindMeta(null);
    signature=next;
    terrain.revision++;
    const list=terrain.parts=f?FrontierMap.marks(f):[];
    const settlement=f&&FrontierMap.index(list);
    lookup=f?(x,z)=>settlement(x,z)||openLand.get(key(x,z)):null;
    marks.splice(0,marks.length,...(f?edges.concat(list):oldTown));
    Object.assign(sights,oldSights);
    terrain.views=architectureViews;
    if(f){
      const landmark=(kind,size,fallback)=> {
        const m=list.find(p=>p.kind===kind);
        return m?[m.label,m.x,m.z,size,m.rotation===2?3.43:.29,.76]:fallback;
      };
      const south=f.stage?FrontierMap.rings[f.ring].z:6;
      const village=FrontierMap.sites[f.site].name+(f.stage?ReignFrontier.levels[f.stage]:'聚落');
      Object.assign(sights,{
        gate:[f.stage?'南门':'南侧村口',0,south,16,.38,.71],
        city:[village,0,0,53,.14,.94],
        court:landmark('yamen',13),market:landmark('stall',12),temple:landmark('well',11),
        inn:landmark('hut',12),garrison:landmark('tent',13),
        stores:landmark('ruin',11,['物料场',8,7,14,.25,.84]),
        plot:['聚落东郊',17,7,18,.22,.87]
      });
      terrain.views=[sights.gate,sights.court,sights.market,sights.garrison,sights.inn,sights.temple,...architectureViews.slice(-3)];
    }
    return true;
  };
  return terrain;
}

function countyView(getBounds) {
  const clamp = (n,l,h) => Math.max(l,Math.min(n,h));
  const [name,x,z,size,a,p] = sights.gate;
  const view = {name,x,z,size,a,p};
  let destination,pivot=0;
  function limit() {
    const b = getBounds?.();
    const x = b ? (b.halfX ?? b.x ?? 68) : 68;
    const z = b ? (b.halfZ ?? b.z ?? 55) : 55;
    return { x, z, maxSize: Math.max(106, Math.ceil(Math.max(x * 2, z * 2) * 0.92)) };
  }
  function scale() {
    const maxS = limit().maxSize;
    const wide=clamp((view.size-60)/(maxS-60),0,1);
    const free=innerHeight-Math.min(212,innerHeight*.35)*wide;
    return Math.min(free,innerWidth*(.98-.31*wide))/view.size;
  }
  function point(u,v) {
    const t=scale(), dx=(u-innerWidth/2)/t, dz=(v-innerHeight/2)/t/Math.sin(view.p);
    const c=Math.cos(view.a),s=Math.sin(view.a);
    return {x:view.x+c*dx+s*dz,z:view.z+c*dz-s*dx};
  }
  function screen(x,z,y=0) {
    const t=scale(), c=Math.cos(view.a),s=Math.sin(view.a);
    const dx=x-view.x,dz=z-view.z;
    return [innerWidth/2+t*(dx*c-dz*s),innerHeight/2+t*((dx*s+dz*c)*Math.sin(view.p)-y*Math.cos(view.p))];
  }
  function move(dx,dz) {
    const {x,z}=limit();
    destination=null;
    view.x=clamp(view.x+dx,-x,x);
    view.z=clamp(view.z+dz,-z,z);
  }
  function pan(dx,dy) {
    const pos=point(innerWidth/2-dx,innerHeight/2-dy);
    move(pos.x-view.x,pos.z-view.z);
  }
  function adjust(mult,angle,tilt=0,u=innerWidth/2,v=innerHeight/2) {
    const before=point(u,v);
    const offset=pivot/Math.tan(view.p),a=view.a;
    view.size=clamp(view.size*mult,5.6,limit().maxSize);
    view.a+=angle;
    view.p=clamp(view.p+tilt,.37,1.36);
    const after=point(u,v);
    const next=pivot/Math.tan(view.p);
    move(before.x-after.x+offset*Math.sin(a)-next*Math.sin(view.a),
      before.z-after.z+offset*Math.cos(a)-next*Math.cos(view.a));
  }
  function go([label,x,z,size,a=view.a,p=view.p,height=0]) {
    pivot=height;
    const start={...view};
    const angle=a-view.a;
    const next={x,z,size,a:view.a+Math.atan2(Math.sin(angle),Math.cos(angle)),p};
    destination={start,next,time:performance.now()};
    view.name=label;
  }
  function advance(now) {
    if(!destination)return;
    const {start,next,time}=destination;
    const q=clamp((now-time)/580,0,1), f=q*q*(3-2*q);
    for(const k in next)view[k]=start[k]+f*(next[k]-start[k]);
    if(q===1)destination=null;
  }
  function stop(){destination=null}
  return {view,scale,point,screen,move,pan,adjust,go,advance,stop, travelling:()=>!!destination};
}

// 一次拖动按一个动作记账，保存的是营造结果，不重复执行笔画。
function countyWorks(terrain) {
  const model=CountyBuild.create(terrain.kind);
  const back=[], forward=[];
  const storageKey='hexi.county.v1';
  let warning='', paused=false, zones={};
  function restore(data) {
    let cfg;
    if(data?.version===3){
      try {cfg=CountyMap.savedConfig(data.map)} catch {return false}
    }
    const prev=terrain.countyMap;
    try {
      if(data?.version===1)terrain.setCountyMap?.(null);
      else if(cfg)terrain.setCountyMap(cfg);
      else return false;
      if(!model.restore(data.buildings))throw Error('地籍不符');
      zones=data.version===3&&data.zones&&typeof data.zones==='object'?{...data.zones}:{};
      return true;
    } catch {
      terrain.setCountyMap?.(prev);
      return false;
    }
  }
  function read(text){try{return restore(JSON.parse(text))}catch{return false}}
  try {
    const stored=localStorage.getItem(storageKey);
    if(stored && !read(stored)){warning='原有图册无法读取，已暂停自动保存';paused=true}
  } catch {warning='当前无法自动保存，请导出图册'}
  // 导入可跨图，撤销和重做也须成套切换图号、地籍、划区及自建物。
  function snapshot(){
    if(terrain.isV3&&terrain.countyMap){
      return {version:3,map:terrain.countyMap.config,zones,buildings:model.items()};
    }
    return {version:1,buildings:model.items()};
  }
  function file(){return JSON.stringify(snapshot())}
  function save() {
    if(paused)return false;
    try {localStorage.setItem(storageKey,file());warning='';return true}
    catch {warning='自动保存失败，请导出图册';return false}
  }
  function remember(list,before) {
    list.push(before);
    if(list.length>60)list.shift();
    save();
  }
  function record(before) {forward.length=0;remember(back,before)}
  function commit(plans) {
    const before=snapshot();
    let count=0;
    for(const plan of plans) if(plan.ok && model.apply(plan))count++;
    if(count)record(before);
    return count;
  }
  function history(redo) {
    const from=redo?forward:back;
    if(!from.length)return false;
    const before=snapshot();
    if(!restore(from.at(-1)))return false;
    from.pop();
    remember(redo?back:forward,before);
    return true;
  }
  function load(text){
    const before=snapshot();
    if(!read(text))return false;
    paused=false;
    record(before);
    return true;
  }
  function clearHistory(){back.length=0;forward.length=0}
  return {model,back,forward,commit,history,load,file,save,clearHistory,zones:()=>zones,setZones:z=>{const before=snapshot();zones={...z};record(before)},warning:()=>warning};
}

function countyStroke(model,tool,rotation,start,end) {
  if(!tool)return [];
  const linear=['road','canal','bridge','wall','tree','erase'].includes(tool);
  const {x,z}=linear && start ? start : end;
  const dx=end.x-x,dz=end.z-z;
  const result=[], seen=new Set();
  // 四邻接的连续笔画，横纵交替经过拐角，避免斜向渠道断开。
  const steps=Math.abs(dx)+Math.abs(dz);
  if(steps>400)return [];
  for(let i=0;i<=steps;i++){
    const a=steps?Math.round(i*Math.abs(dx)/steps):0;
    const b=i-a;
    const r=tool==='bridge' && steps ? (Math.abs(dx)>Math.abs(dz)?1:0) : rotation;
    const p=model.plan(tool,x+a*Math.sign(dx),z+b*Math.sign(dz),r);
    const id=p.x+','+p.z;
    if(!seen.has(id)){result.push(p);seen.add(id)}
  }
  return result;
}
