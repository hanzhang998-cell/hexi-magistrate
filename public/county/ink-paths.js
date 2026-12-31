// 实景中的路程独立于账本。仅在切换地图、住址、工作或地籍时重算，不把逐帧位置写入存档。
(function(root) {
  'use strict';
  const key=(x,z)=>x+z*2048;
  function network(layout,items){
    const nodes=new Map();
    function streets(m){
      const kind=m.tool||m.kind;
      if(!['road','gate','bridge'].includes(kind))return;
      // 进出城门走拱券，桥上走桥面。地籍层还会登记桥下的河与渠。
      const w=kind==='gate'&&m.w>m.d?1:m.w||1,d=kind==='gate'&&m.d>m.w?1:m.d||1;
      for(let i=0;i<w;i++)for(let j=0;j<d;j++){
        const x=Math.round(m.x+i-(w-1)/2),z=Math.round(m.z+j-(d-1)/2),k=key(x,z);
        if(!m.tool && layout.at && !['road','gate','bridge'].includes(layout.at(x,z)?.kind))continue;
        const y=kind==='bridge'?.24:0;
        nodes.set(k,{x,z,y,next:[]});
      }
    }
    layout.marks.forEach(streets);
    items.forEach(streets);
    for(const [id,n] of nodes)for(const k of [id+1,id-1,id+2048,id-2048]){
      const v=nodes.get(k);
      if(v)n.next.push(v);
    }
    // 只选可相互到达的最大街区。玩家刚铺下的孤立石板暂不吸引旅客。
    const seen=new Set();
    let main=[];
    for(const n of nodes.values()){
      if(seen.has(n))continue;
      const queue=[n];seen.add(n);
      for(let i=0;i<queue.length;i++)for(const v of queue[i].next){
        if(!seen.has(v)){queue.push(v);seen.add(v)}
      }
      if(queue.length>main.length)main=queue;
    }
    function nearest(x,z){
      let best,dist=Infinity;
      for(const v of main){
        const d=(v.x-x)**2+(v.z-z)**2;
        if(d<dist){best=v;dist=d}
      }
      return best;
    }
    function walk(a,b) {
      if(!a||!b)return [];
      const queue=[a],prev=new Map([[a,null]]);
      for(let i=0;i<queue.length && !prev.has(b);i++)for(const n of queue[i].next){
        if(!prev.has(n)){prev.set(n,queue[i]);queue.push(n)}
      }
      const path=[];
      for(let n=b;n;n=prev.get(n))path.push({x:n.x,z:n.z,y:n.y});
      return path.reverse();
    }
    return (ax,az,bx,bz)=>walk(nearest(ax,az),nearest(bx,bz));
  }

  function route(layout,items,entities){
    if(!layout||!entities)return entities;
    const find=network(layout,items);
    const market=layout.marks.find(m=>m.kind==='shop'||m.kind==='stall')||{x:0,z:0};
    const walkers=entities.walkers.map(w=>{
      const path=find(w.homeX,w.homeZ,w.workX,w.workZ);
      return {...w,path};
    });
    const caravans=entities.caravans.map(c=>{
      const outbound=c.source==='industry';
      const side=outbound?(['west','east','south'][c.route]||'west'):(c.isPublic?'south':'west');
      const gate=layout.exits?.[side]||market;
      const path=find(gate.x,gate.z,market.x,market.z);
      if(outbound!==!!c.rerouted)path.reverse();
      return {...c,path};
    });
    return {walkers,caravans};
  }
  function sample(person,i,t,freight=false){
    const path=person.path;
    if(!path?.length)return null;
    const stop=path.length-1;
    if(!stop)return {...path[0],yaw:0,dx:0,dz:1,angle:0,stride:0};
    const speed=.72+i%5*.08;
    const phase=((i+1)*.618033989%1)*stop*2;
    const s=(speed*t+phase)%(stop*2);
    const drift=t?Math.sin(t*.18+i)*1.55:0;
    const dist=freight ? Math.max(0,Math.min(stop,stop*(person.progress||0)+drift)) : stop-Math.abs(stop-s);
    const pos=Math.min(Math.floor(dist),stop-1),u=dist-pos;
    const a=path[pos],b=path[pos+1];
    const sign=freight?1:s<stop?1:-1;
    const dx=(b.x-a.x)*sign,dz=(b.z-a.z)*sign;
    const yaw=Math.atan2(dx,dz);
    const shift=freight?0:((i%7)-3)*.067;
    return {x:a.x+(b.x-a.x)*u+shift,z:a.z+(b.z-a.z)*u-shift*.74,
      y:a.y+(b.y-a.y)*u,dx,dz,yaw,angle:yaw,stride:t?Math.sin(t*speed*9+i):0};
  }
  root.InkPaths={route,sample};
})(globalThis);
