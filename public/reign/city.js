// 城界是公共建设用地的边线。保留旧城墙、县境、原有村落和基础营造的范围。
(function(root){
  'use strict';
  const levels=[
    {name:'小邑',x:24,z:20,homes:0,roads:0,types:0,cost:0,housing:0},
    {name:'县城',x:31,z:26,homes:360,roads:3,types:1,cost:110,housing:12},
    {name:'繁城',x:41,z:33,homes:440,roads:6,types:2,cost:185,housing:20},
    {name:'重镇',x:51,z:41,homes:460,roads:10,types:4,cost:320,housing:30},
    {name:'都会',x:62,z:50,homes:480,roads:16,types:6,cost:520,housing:48}
  ];
  const dimensions=l=>(l.x*2+1)+' × '+(l.z*2+1);
  const rule=(rank,tier,price,zone='urban')=>({rank,tier,price,zone});
  const rights={
    well:rule(0,0,24,'county'),clinic:rule(0,0,64,'county'),granary:rule(0,0,72,'county'),
    workshop:rule(0,0,60),school:rule(0,1,96),watch:rule(0,1,76),
    post:rule(1,1,110,'county'),guild:rule(1,2,140),academy:rule(1,2,185),
    bazaar:rule(2,2,225),depot:rule(2,2,175,'county'),court:rule(2,3,320),
    inspect:rule(3,3,330),customs:rule(4,3,280,'frontier'),fort:rule(4,4,460,'frontier')
  };
  const zones={county:'全县',urban:'城界内',frontier:'城界内、旧城墙外'};
  const costs=Object.fromEntries(Object.entries(rights).map(([key,r])=>[key,r.price]));
  const tiers={new:0,ruins:0,trade:2};
  function initial(story){return tiers[story]??1}
  function init(s){s.city={tier:initial(s.scenario),extraHomes:0}}
  const level=s=>levels[s.city.tier];
  function expansion(s){
    const next=levels[s.city.tier+1];
    if(!next)return null;
    const built=Object.keys(rights).filter(k=>s.buildings[k]>0).length;
    const checks=[
      ['全县户口',s.homes,next.homes,'户'],
      ['自建石路',s.buildings.road,next.roads,'段'],
      ['公共设施',built,next.types,'种'],
      ['可用库银',s.money,next.cost,'两']
    ];
    const missing=checks.filter(([,n,m])=>n<m);
    return {next,checks,missing,id:'extend'+(s.city.tier+1)};
  }
  function expand(s,id,log){
    const plan=expansion(s);
    if(!plan||id!==plan.id||plan.missing.length||s.review||s.ending)return false;
    const {next}=plan;
    s.money-=next.cost;
    s.city.tier++;s.city.extraHomes+=next.housing;
    log('扩城 · '+next.name+'。支银 '+next.cost+' 两，城界扩至 '+dimensions(next)+' 格，增容 '+next.housing+' 户。');
    return true;
  }
  // 全幅覆盖判定，用实际旋转后的占地，杜绝只看中心格的越界落笔。
  function inside(area,p){
    return Math.abs(p.x)+(p.w-1)/2<=area.x&&Math.abs(p.z)+(p.d-1)/2<=area.z;
  }
  function inRing(ring,p){
    if(!ring?.mask||!ring.bounds)return false;
    const b=ring.bounds,W=b.maxX-b.minX+1,w=p.w||1,d=p.d||1;
    const x0=Math.round(p.x-(w-1)/2),z0=Math.round(p.z-(d-1)/2);
    for(let z=z0;z<z0+d;z++){
      if(z<b.minZ||z>b.maxZ)continue;
      const row=(z-b.minZ)*W;
      for(let x=x0;x<x0+w;x++){
        if(x>=b.minX&&x<=b.maxX&&ring.mask[row+(x-b.minX)]>0)return true;
      }
    }
    return false;
  }
  function land(s,tool,p,model){
    if(s.plan&&root.ReignPlan){
      const r=ReignPlan.urbanReason(s,p,s.map?.bounds,s.city.tier,model||null,s.mapLayout);
      if(r)return r;
      if(rights[tool]?.zone==='frontier'){
        const enc=s.plan.enclosure;
        const inner=enc?.closed?(enc.inner||enc.outer):null;
        if(inner){
          if(inRing(inner,p))return '须在城垣外、城界或已划功能坊内选址';
        }else{
          const w=p.w||1,d=p.d||1;
          if(Math.abs(p.x)-(w-1)/2<=levels[0].x&&Math.abs(p.z)-(d-1)/2<=levels[0].z)
            return '须在原小邑外、现城界内选址';
        }
      }
      return '';
    }
    const reserved=s.frontier&&ReignFrontier.land(s.frontier,p);
    if(reserved)return reserved;
    const r=rights[tool];
    if(!r||r.zone==='county')return '';
    if(!inside(level(s),p))return '需整座建在城界内，可寻址或扩城';
    if(r.zone==='frontier'&&Math.abs(p.x)-(p.w-1)/2<=levels[0].x&&Math.abs(p.z)-(p.d-1)/2<=levels[0].z)
      return s.frontier?'须在原小邑外、现城界内选址':'须在旧城墙外、现城界内选址';
    return '';
  }
  function limits(s,tool,number=1){
    const r=rights[tool],out=[];
    if(s.frontier){
      const lock=ReignFrontier.limits(s.frontier,tool);
      if(lock)out.push(lock);
    }
    if(!r)return out;
    const f=ReignEconomy.facilities[tool];
    if(s.rank<r.rank)out.push('需'+ReignCareer.titles[r.rank]+'职权');
    if(s.city.tier<r.tier)out.push('需扩至'+levels[r.tier].name);
    if(s.buildings[tool]+number>f.limit)out.push('已达定额 '+f.limit+' 座');
    if(s.money<r.price*number)out.push('库银不足');
    return out;
  }
  function reason(s,model,p){
    if(!p.ok)return p.reason;
    if(p.tool==='erase'){
      const item=model.at(p.x,p.z);
      const protect=s.living&&item&&ReignBorough.cannotErase(s,item.x,item.z);
      if(protect)return protect;
      const r=rights[item?.tool];
      return r&&s.rank<r.rank?'拆除须具'+ReignCareer.titles[r.rank]+'职权':'';
    }
    return limits(s,p.tool)[0]||land(s,p.tool,p,model);
  }
  root.ReignCity={levels,level,rights,costs,zones,dimensions,initial,init,expansion,expand,land,limits,reason};
})(globalThis);
