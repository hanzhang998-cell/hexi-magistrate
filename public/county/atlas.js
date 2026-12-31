'use strict';

// 舆图与营造笔刷共用主镜头投影，地图的北方始终朝上。
function countyAtlas(terrain,cam,mini,overlay,fly,software=false) {
  const base=document.createElement('canvas');
  const W=base.width=1200,H=base.height=880;
  const bOf=()=>{
    const b=terrain.bounds;
    return {x:b?.halfX??b?.x??68,z:b?.halfZ??b?.z??55};
  };
  const scaleOf=()=>{
    if(!terrain.isV3)return {kx:8,kz:8,sx:150,sz:110};
    const b=bOf();
    const kx=W/(b.x*2+12),kz=H/(b.z*2+12);
    const k=Math.min(kx,kz);
    return {kx:k,kz:k,sx:W/k,sz:H/k};
  };
  const px=x=>W/2+x*scaleOf().kx, pz=z=>H/2+z*scaleOf().kz;
  const ctx=base.getContext('2d');
  const tones={
    road:'#e8d1a5',gate:'#9a4429',wall:'#544632',field:'#b6af68',pasture:'#b9b479',
    canal:'#57877a',river:'#609891',bridge:'#7b5734',tree:'#7d844b',rock:'#b59a77',
    pond:'#699a99',hut:'#a58251',ruin:'#ae8569',tent:'#eff3dc',stall:'#b3553d',
    beacon:'#9c5138',hill:'#9c8870',cliff:'#85725e'
  };
  const rank=k=>['pasture','field','road','river','canal','bridge','tree','rock','hill','cliff','beacon','wall','gate'].indexOf(k);
  function sync(items) {
    const marks=[...terrain.marks].sort((a,b)=>(rank(a.kind)<0?6:rank(a.kind))-(rank(b.kind)<0?6:rank(b.kind)));
    const layout=terrain.isV3?terrain.countyMap:null;
    const {kx,kz}=scaleOf();
    ctx.fillStyle=layout?.biome?.palette?.base||'#dcc59a';ctx.fillRect(0,0,W,H);
    if(layout){
      const b=bOf(),step=2;
      for(let z=-b.z;z<=b.z;z+=step)for(let x=-b.x;x<=b.x;x+=step){
        const t=layout.tierAt(x,z);
        if(t===1)ctx.fillStyle=layout.biome.palette.low+'88';
        else if(t===3)ctx.fillStyle=layout.biome.palette.high+'88';
        else if(t>=4)ctx.fillStyle=layout.biome.palette.cliff+'c8';
        else continue;
        ctx.fillRect(px(x-step/2),pz(z-step/2),step*kx+.6,step*kz+.6);
      }
    }else{
      // 地形晕染、山势和农田纹理。
      for(let i=0;i<130;i++){
        const x=i*193%W,z=i*373%H;
        ctx.fillStyle=i%3?'#ffefbd33':'#89744111';
        ctx.beginPath();ctx.ellipse(x,z,87,34,-.3,0,Math.PI*2);ctx.fill();
      }
      for(let i=0;i<72;i++){
        const x=i*79%W,z=(i%3?0:H-10)+Math.sin(i*19)*42;
        ctx.strokeStyle='#8a705855';ctx.lineWidth=3;
        ctx.beginPath();ctx.moveTo(x-26,z+35);ctx.quadraticCurveTo(x,z-24,x+23,z+35);ctx.stroke();
      }
    }
    for(const {kind,x,z,w,d} of marks) {
      ctx.fillStyle=tones[kind]||'#856b4f';
      if(kind==='tree') {
        ctx.beginPath();ctx.arc(px(x),pz(z),Math.max(3,kx*.75),0,Math.PI*2);ctx.fill();
      } else {
        ctx.fillRect(px(x-w/2),pz(z-d/2),w*kx+.6,d*kz+.6);
        if(kind==='road'||kind==='field') {
          ctx.strokeStyle=kind==='road'?'#b89b70':'#938545';ctx.lineWidth=1.8;
          ctx.strokeRect(px(x-w/2),pz(z-d/2),w*kx,d*kz);
        }
      }
    }
    ctx.fillStyle='#b53c27';
    for(const {x,z,w,d} of items)ctx.fillRect(px(x-w/2),pz(z-d/2),w*kx,d*kz);
  }

  let layerData=null;
  function setLayer(data){layerData=data||null}
  function drawMap(canvas,full=false) {
    const g=canvas.getContext('2d');
    g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    g.drawImage(base,0,0);
    if(layerData&&layerData.layerId&&globalThis.countyMapLayers?.drawMini){
      const b=bOf(),sc=scaleOf();
      const minX=Math.floor(-b.x),maxX=Math.floor(b.x);
      const minZ=Math.floor(-b.z),maxZ=Math.floor(b.z);
      const bw=maxX-minX+1,bh=maxZ-minZ+1;
      g.save();
      g.translate(px(minX-.5),pz(minZ-.5));
      globalThis.countyMapLayers.drawMini(g,{minX,maxX,minZ,maxZ},bw*sc.kx,bh*sc.kz,layerData);
      g.restore();
    }
    const {x,z}=cam.view;
    g.fillStyle='#fffae930';g.lineWidth=full?4:9;g.strokeStyle='#aa3e26';g.beginPath();
    for(const [u,v] of [[0,0],[innerWidth,0],[innerWidth,innerHeight],[0,innerHeight]]){
      const pos=cam.point(u,v);g.lineTo(px(pos.x),pz(pos.z));
    }
    g.closePath();g.fill();g.stroke();
    if(full) {
      g.textAlign='center';g.textBaseline='middle';g.font='bold 30px serif';
      for(const k of ['city','village','south','west','ford','mill','plot','steppe','plain','field']){
        const [name,x,z]=sights[k];
        g.strokeStyle='#ffebc5';g.fillStyle='#402f22';g.lineWidth=7;
        g.strokeText(name,px(x),pz(z));g.fillText(name,px(x),pz(z));
      }
      g.font='bold 30px serif';g.fillText('北 ↑',W-62,55);
    }
    g.fillStyle='#9e3123';g.strokeStyle='#ffeccc';g.lineWidth=5;
    g.beginPath();g.arc(px(x),pz(z),full?11:17,0,Math.PI*2);g.fill();g.stroke();
  }
  function jump(e) {
    const r=e.target.getBoundingClientRect(),b=bOf(),sc=scaleOf();
    const x=Math.max(-b.x,Math.min(b.x,((e.clientX-r.x)/r.width-.5)*sc.sx));
    const z=Math.max(-b.z,Math.min(b.z,((e.clientY-r.y)/r.height-.5)*sc.sz));
    fly(['',x,z,Math.min(cam.view.size,26)]);
  }
  mini.onclick=jump;
  function full(canvas){drawMap(canvas,true);canvas.onclick=jump}
  // 软件 WebGL 下让批注留在 CPU 位图上，避免与长耗时的地图渲染共用合成缓冲。
  const g=overlay.getContext('2d',software?{willReadFrequently:true}:undefined);
  let fresh=false;
  function resetOverlay(){fresh=true}
  function line(x1,z1,x2,z2){g.moveTo(...cam.screen(x1,z1));g.lineTo(...cam.screen(x2,z2))}
  function rect(x,z,w,d) {
    g.beginPath();
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])g.lineTo(...cam.screen(x+i*w/2,z+j*d/2));
    g.closePath();g.fill();g.stroke();
  }
  function draw(tool,plans) {
    const ratio=Math.min(2,devicePixelRatio||1);
    if(fresh||overlay.width!==Math.round(innerWidth*ratio)||overlay.height!==Math.round(innerHeight*ratio)){
      fresh=false;
      overlay.width=Math.round(innerWidth*ratio);overlay.height=Math.round(innerHeight*ratio);
    }
    g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,innerWidth,innerHeight);
    if(layerData&&layerData.layerId&&globalThis.countyMapLayers?.drawOverlay){
      globalThis.countyMapLayers.drawOverlay(g,cam,layerData,{width:innerWidth,height:innerHeight,alpha:0.42});
    }
    if(tool) {
      if(cam.scale()>10){
        const b=bOf();
        g.beginPath();
        for(let x=-b.x-.5;x<=b.x+.5;x++)line(x,-b.z-.5,x,b.z+.5);
        for(let z=-b.z-.5;z<=b.z+.5;z++)line(-b.x-.5,z,b.x+.5,z);
        g.lineWidth=1;g.strokeStyle='#4432193b';g.stroke();
      }
      g.lineWidth=1.7;
      for(const p of plans) {
        const good=p.ok&&tool!=='erase';
        g.strokeStyle=good?'#19584a':'#97261a';
        g.fillStyle=good?'#82e6b76b':'#e2492c65';
        rect(p.x,p.z,p.w,p.d);
      }
    }else if(cam.view.size>=34){
      const names=cam.view.size>=75?['city','village','south','west','steppe','mill','ford']:
        ['court','gate','market','temple','garrison','village','south','west','east','steppe','grove','ford'];
      const placed=[];
      g.textAlign='center';g.textBaseline='middle';g.font='bold 14px serif';
      for(const k of names){
        const [name,x,z]=sights[k],[u,v]=cam.screen(x,z,1.8);
        if(u<48||u>innerWidth-48||v<98||v>innerHeight-155||placed.some(([a,b])=>Math.abs(a-u)<91&&Math.abs(b-v)<40))continue;
        placed.push([u,v]);
        const w=g.measureText(name).width/2+11;
        g.fillStyle='#fff2d4e8';g.strokeStyle='#795e40';g.lineWidth=1;
        g.fillRect(u-w,v-13,w*2,26);g.strokeRect(u-w,v-13,w*2,26);
        g.fillStyle='#352d22';g.fillText(name,u,v+1);
        g.fillStyle='#a63825';g.fillRect(u-2,v+14,4,5);
      }
    }
    drawMap(mini);
  }
  return {sync,draw,full,resetOverlay,setLayer,bounds:bOf,scale:scaleOf};
}

function countyDistrict(view,terrain){
  if(view.size>78)return terrain?.isV3?terrain.countyMap.biome.name+'全境':'河西全境';
  if(view.size>36&&Math.hypot(view.x,view.z)<15)return sights.city[0];
  let caption='',best=8;
  for(const [k,[name,x,z]] of Object.entries(sights)){
    if(k==='all'||k==='city')continue;
    const dist=Math.hypot(view.x-x,view.z-z);
    if(dist<best){caption=name;best=dist}
  }
  if(caption)return caption;
  if(Math.abs(view.x)<25&&Math.abs(view.z)<21)return sights.city[0];
  if(terrain?.isV3&&terrain.countyMap){
    const rx=terrain.countyMap.riverX(view.z);
    if(Math.abs(view.x-rx)<5)return '祁连河';
  }else if(Math.abs(view.x-36)<5)return '祁连河';
  if(Math.abs(view.x)>Math.abs(view.z))return view.x>0?'东郊':'西郊';
  return view.z>0?'南郊':'北郊';
}
