// 河西县城镇自然演进、地价吸引场与实体绑定。纯确定性演算，兼容可选规划分区与任意图幅。
(function(root){
  'use strict';

  const noop=()=>{};
  const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
  const walkable=k=>k==='road'||k==='bridge'||k==='gate';
  const isWater=k=>k==='river'||k==='canal'||k==='pond';
  const dwellings=new Set(['house','hut','tent','inn']);
  const workplaces=new Set([
    'shop','stall','workshop','mill','guild','bazaar','post','depot','inn',
    'school','academy','well','clinic','farm','field','store','granary',
    'yamen','camp','customs','court','inspect','fort'
  ]);
  const serviceDefs=[
    ['well',9],['clinic',12],['school',14],['academy',18],
    ['watch',14],['bazaar',16],['post',15],['guild',14]
  ];
  const serviceSet=new Set(serviceDefs.map(d=>d[0]));
  const civicKinds=new Set(['yamen','court','inspect','school','academy','clinic','watch','temple','well']);
  const shopKinds=new Set(['shop','stall','bazaar']);
  const defaultBounds={x:68,z:55};
  const routeNames=['敦煌','金城','祁连'];
  const goodNames={
    wheat:'小麦',flour:'面粉',meal:'面食',hay:'牧草',
    horse:'马匹',team:'驮队',wood:'木材',stone:'石料',brick:'建材',works:'修驿'
  };
  const defaultVillages={
    willow:{name:'柳湾村',x:17,z:47},
    bridge:{name:'桥头村',x:49,z:-12},
    spring:{name:'榆泉村',x:-43,z:-28},
    camp:{name:'新屯庄',x:30,z:30}
  };
  const fieldCoords=[
    [9,43],[50,47],[56,47],[63,47],[54,9],[62,9],[54,18],[62,18],
    [9,-40],[16,-40],[24,-40],[9,-33],[16,-33],[24,-33],[47,27],[55,27],[62,27]
  ];
  const tradeJobs={
    木匠:['workshop','mill','court','watch','camp','temple','fort'],
    织工:['workshop','guild','shop','stall','bazaar'],
    水夫:['canal','river','well','mill','post','inn','farm'],
    脚夫:['post','depot','inn','shop','store','granary','bazaar','customs','camp','yamen','watch','inspect'],
    行商:['shop','stall','bazaar','guild','customs'],
    塾师:['school','academy','yamen','court','inspect','temple'],
    药工:['clinic','farm','field','camp','temple','fort'],
    窑户:['workshop','store','granary','depot','fort']
  };
  const jobColors={
    木匠:0x9c6e44,织工:0x6f8b8e,水夫:0x4f7f94,脚夫:0x876b54,
    行商:0xb88946,塾师:0x5c6878,药工:0x6e8562,窑户:0xa45d46,田户:0x9b8654
  };
  const LANE_COST=4;
  const UPGRADE_COSTS={2:42,3:78};
  const LEVEL_NAMES={1:'灰瓦民居',2:'合院',3:'楼院'};
  const LEVEL_CAP=[0,8,12,18];
  const MAX_ROAD_DIST=60;
  const MAX_JOB_DIST=60;
  const UNREACHABLE=99;
  const MAX_WALKERS=48;
  const gridCache=new WeakMap();

  const stages=Object.freeze([
    Object.freeze({id:'hamlet',name:'荒村野聚',minScore:0,minHomes:0,desc:'土坯草舍稀疏错落，尚待通路兴水'}),
    Object.freeze({id:'settlement',name:'边塞聚落',minScore:18,minHomes:300,desc:'主巷初通，里正草堂与市集渐成气候'}),
    Object.freeze({id:'township',name:'河西邑镇',minScore:36,minHomes:360,desc:'街坊井然，商铺井台初具规模'}),
    Object.freeze({id:'county',name:'规制县城',minScore:56,minHomes:420,desc:'城郭成形，学堂医馆齐全，合院林立'}),
    Object.freeze({id:'city',name:'丝路繁城',minScore:78,minHomes:470,desc:'商旅云集，内外城廓相衔，楼院成街'}),
    Object.freeze({id:'capital',name:'河西府城',minScore:98,minHomes:520,desc:'都会气象，百工繁荣，官署学宫宏阔'})
  ]);

  function hash32(a,b=0,c=0){
    let h=(Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca6b)^Math.imul(c|0,0xc2b2ae35))>>>0;
    h=Math.imul(h^(h>>>16),0x7feb352d)>>>0;
    h=Math.imul(h^(h>>>15),0x846ca68b)>>>0;
    return (h^(h>>>16))>>>0;
  }

  function clamp(v,lo,hi){return v<lo?lo:v>hi?hi:v}

  function getBounds(s,ground,explicit){
    const src=explicit||ground?.bounds||s?.map?.bounds||s?.mapLayout?.bounds||defaultBounds;
    const rawX=Number.isFinite(src?.halfX)?src.halfX:src?.x;
    const rawZ=Number.isFinite(src?.halfZ)?src.halfZ:src?.z;
    const x=Math.max(12,Math.floor(Number.isFinite(rawX)?rawX:defaultBounds.x));
    const z=Math.max(12,Math.floor(Number.isFinite(rawZ)?rawZ:defaultBounds.z));
    return {x,z};
  }

  function clampBounds(area,bounds){
    return {x:Math.min(area.x,bounds.x),z:Math.min(area.z,bounds.z)};
  }

  function cellAt(model,ground,x,z){
    const built=model?.at?.(x,z);
    if(built)return built.tool;
    return typeof ground==='function'?(ground(x,z)||null):null;
  }

  function tierAt(ground,x,z){
    if(typeof ground?.tierAt==='function'){
      const t=ground.tierAt(x,z);
      return Number.isFinite(t)?t:1;
    }
    return 1;
  }

  function slopeAllowed(ground,p){
    if(typeof ground?.slopeOk!=='function')return true;
    const fn=ground.slopeOk;
    if(fn.length===1)return !!fn(p);
    return !!fn(p.x,p.z,p.w,p.d);
  }

  function getZoneAt(s,x,z){
    const planMod=root.ReignPlan;
    if(!planMod||typeof planMod.zoneAt!=='function')return null;
    const raw=planMod.zoneAt(s,x,z);
    if(!raw)return null;
    return typeof raw==='string'?raw:(raw.zone||raw.kind||raw.type||null);
  }

  function getZoneRev(s){
    const p=s?.plan;
    if(!p)return '0';
    const rev=p.zoneRev??p.rev??p.revision??p.version??0;
    const z=p.zones;
    let sig='0';
    if(Array.isArray(z))sig=z.length+'';
    else if(z&&typeof z.size==='number')sig='m'+z.size;
    else if(z&&typeof z==='object')sig='o'+Object.keys(z).length;
    const enc=p.enclosure;
    const encSig=enc?(typeof enc==='object'?`${enc.closed?1:0}:${enc.stage??enc.avgStage??0}:${Array.isArray(enc.rings)?enc.rings.length:0}`:String(enc)):'0';
    return `${rev}:${sig}:${encSig}`;
  }

  function getCenter(s){
    const c=s?.mapLayout?.center;
    if(c&&Number.isFinite(c.x)&&Number.isFinite(c.z))return {x:Math.round(c.x),z:Math.round(c.z)};
    return {x:0,z:0};
  }

  function lockedByZone(s,p){
    const zones=s?.privateWorks?.zones;
    if(!zones||!zones.length)return false;
    return zones.some(r=>Math.abs(p.x-r.x)*2<p.w+r.w&&Math.abs(p.z-r.z)*2<p.d+r.d);
  }

  function touchesFrontier(s,p){
    if(!s?.frontier||!root.ReignFrontier?.touches)return false;
    return ReignFrontier.touches(p,'inner')||ReignFrontier.touches(p,'outer');
  }

  function canBuildFootprint(s,model,ground,p,limitBounds){
    if(!p||!p.ok)return false;
    const hw=(p.w-1)/2,hd=(p.d-1)/2;
    if(Math.abs(p.x)+hw>limitBounds.x||Math.abs(p.z)+hd>limitBounds.z)return false;
    if(touchesFrontier(s,p))return false;
    if(lockedByZone(s,p))return false;
    if(!slopeAllowed(ground,p))return false;
    for(let z=p.z-hd;z<=p.z+hd;z++){
      for(let x=p.x-hw;x<=p.x+hw;x++){
        if(tierAt(ground,x,z)>=4)return false;
        if(getZoneAt(s,x,z)==='agricultural')return false;
      }
    }
    if(s?.tenure&&root.ReignTenure?.allowPrivate&&!ReignTenure.allowPrivate(s,p))return false;
    return true;
  }

  function init(s){
    if(!s)return null;
    if(s.growth)return s.growth;
    s.growth={
      stage:0,
      score:0,
      history:[],
      totalLots:0,
      totalLanes:0,
      totalUpgrades:0,
      totalSuburbs:0,
      lastTurn:0,
      villageHealth:{},
      lastSummary:''
    };
    return s.growth;
  }

  function enclosureStats(s){
    let closed=0,defenseStage=s?.frontier?.stage||0;
    const enc=s?.plan?.enclosure;
    if(enc){
      if(typeof enc==='number')closed=Math.max(0,Math.floor(enc));
      else if(enc===true)closed=1;
      else{
        if(Array.isArray(enc.rings))closed=enc.rings.filter(r=>r&&r.closed!==false).length;
        if(enc.inner)closed=Math.max(closed,enc.outer?2:1);
        else if(enc.outer)closed=Math.max(closed,1);
        if(!closed&&enc.closed)closed=Math.max(1,Number(enc.closed)||1);
        if(Number.isFinite(enc.stage))defenseStage=Math.max(defenseStage,enc.stage);
        else if(Number.isFinite(enc.avgStage))defenseStage=Math.max(defenseStage,Math.round(enc.avgStage));
      }
    }
    if(s?.frontier?.stage>=1){
      closed=Math.max(closed,s.frontier.ring==='outer'&&s.frontier.stage>=2?2:1);
    }
    if(closed>0&&defenseStage===0)defenseStage=Math.min(3,closed+1);
    return {closed,defenseStage};
  }

  function countOperatingFacilities(s){
    const keys=root.ReignEconomy?.facilities?Object.keys(ReignEconomy.facilities):[];
    if(!keys.length)return 0;
    const byKind=s?.market?.services?.byKind;
    let active=0;
    if(byKind){
      for(const k of keys){
        if((byKind[k]||0)>0&&(s?.buildings?.[k]||0)>0)active++;
      }
      return active;
    }
    if(!s?.market){
      for(const k of keys){
        if((s?.buildings?.[k]||0)>0)active++;
      }
    }
    return active;
  }

  function evaluateMorphology(s,model){
    const homes=s?.homes||0;
    const items=model?.items?model.items():[];
    let houses=0,shops=0,roads=0;
    if(items.length){
      for(const it of items){
        if(it.tool==='house')houses++;
        else if(it.tool==='shop')shops++;
        else if(it.tool==='road')roads++;
      }
    }else{
      houses=s?.buildings?.house||0;
      shops=s?.buildings?.shop||0;
      roads=s?.buildings?.road||0;
    }
    const livingHouses=s?.living?.houses||[];
    if(houses<livingHouses.length)houses=livingHouses.length;
    let courtyards=0,towers=0;
    const cityArea=root.ReignCity?.level?.(s)||{x:24,z:20};
    const innerX=s?.frontier?13:24;
    const innerZ=s?.frontier?11:20;
    const outerX=s?.frontier?Math.max(23,cityArea.x):cityArea.x;
    const outerZ=s?.frontier?Math.max(19,cityArea.z):cityArea.z;
    let innerHomes=s?.living?.old||0,outerHomes=0,suburbHomes=0;
    for(const h of livingHouses){
      if(h.level===2)courtyards++;
      else if(h.level===3)towers++;
      const occ=h.ids?.length||0;
      if(Math.abs(h.x)<=innerX&&Math.abs(h.z)<=innerZ)innerHomes+=occ;
      else if(Math.abs(h.x)<=outerX&&Math.abs(h.z)<=outerZ)outerHomes+=occ;
      else suburbHomes+=occ;
    }
    const facilities=countOperatingFacilities(s);
    const industryTier=s?.industry?.tier||0;
    const {closed,defenseStage}=enclosureStats(s);
    const vh=s?.growth?.villageHealth||{};
    const vhKeys=Object.keys(vh);
    const villagesActive=vhKeys.length
      ?vhKeys.filter(k=>vh[k]?.status==='兴旺'||vh[k]?.status==='平稳').length
      :(s?.villages?.homes?Object.keys(s.villages.homes).filter(k=>k!=='city').length:0);

    const popScore=Math.min(26,Math.max(0,(homes-260)*0.085));
    const houseScore=Math.min(14,houses*1.0);
    const courtyardScore=Math.min(10,courtyards*1.6);
    const towerScore=Math.min(12,towers*2.8);
    const shopScore=Math.min(9,shops*1.5);
    const roadScore=Math.min(12,roads*0.22);
    const facilityScore=Math.min(24,facilities*2.4);
    const industryScore=Math.min(12,industryTier*2.4);
    const defenseScore=Math.min(12,defenseStage*3+Math.min(2,closed)*1.5);
    const score=Math.round((popScore+houseScore+courtyardScore+towerScore+shopScore+roadScore+facilityScore+industryScore+defenseScore)*10)/10;

    let stageIdx=0;
    for(let i=1;i<stages.length;i++){
      if(score>=stages[i].minScore&&homes>=stages[i].minHomes)stageIdx=i;
    }
    const cur=stages[stageIdx];
    const next=stages[stageIdx+1]||null;
    let progress=1;
    if(next){
      const sProg=clamp((score-cur.minScore)/Math.max(1,next.minScore-cur.minScore),0,1);
      const hProg=next.minHomes<=cur.minHomes?1:clamp((homes-cur.minHomes)/Math.max(1,next.minHomes-cur.minHomes),0,1);
      progress=Math.round(Math.min(sProg,hProg)*100)/100;
    }
    return {
      stage:stageIdx,
      id:cur.id,
      name:cur.name,
      desc:cur.desc,
      score,
      next,
      progress,
      metrics:{
        homes,houses,courtyards,towers,shops,roads,facilities,
        industryTier,closed,innerHomes,outerHomes,suburbHomes,villagesActive
      }
    };
  }

  // 构建二维前缀和以便按任意半径 O(1) 查询密度。
  function buildPrefix(grid,W,H){
    const S=W+1;
    const pref=new Int32Array(S*(H+1));
    for(let j=0;j<H;j++){
      let row=0;
      const gOff=j*W,pOff=(j+1)*S,prevOff=j*S;
      for(let i=0;i<W;i++){
        row+=grid[gOff+i];
        pref[pOff+i+1]=pref[prevOff+i+1]+row;
      }
    }
    return pref;
  }

  function boxSum(pref,W,H,cx,cz,r){
    const x0=cx-r<0?0:cx-r;
    const z0=cz-r<0?0:cz-r;
    const x1=cx+r>=W?W-1:cx+r;
    const z1=cz+r>=H?H-1:cz+r;
    const S=W+1;
    return pref[(z1+1)*S+(x1+1)]-pref[z0*S+(x1+1)]-pref[(z1+1)*S+x0]+pref[z0*S+x0];
  }

  function evaluateGrid(s,model,ground,explicitBounds){
    const bounds=getBounds(s,ground,explicitBounds);
    const items=model?.items?model.items():[];
    const zoneRev=getZoneRev(s);
    const zoneAtFn=root.ReignPlan?.zoneAt||null;
    const turn=s?.turn||0;
    const boundsKey=bounds.x+','+bounds.z;
    const fKey=s?.frontier?(s.frontier.stage+':'+s.frontier.cleared.length):'';
    const cityTier=s?.city?.tier||0;

    if(s&&typeof s==='object'){
      const cached=gridCache.get(s);
      if(cached&&
        cached.turn===turn&&
        cached.zoneRev===zoneRev&&
        cached.zoneAtFn===zoneAtFn&&
        cached.zonesRef===s?.plan?.zones&&
        cached.boundsKey===boundsKey&&
        cached.ground===ground&&
        cached.fKey===fKey&&
        cached.cityTier===cityTier&&
        cached.items.length===items.length&&
        cached.items.every((p,i)=>p===items[i])){
        return cached.field;
      }
    }

    const bx=bounds.x,bz=bounds.z;
    const W=bx*2+1,H=bz*2+1,N=W*H;
    const idx=(x,z)=>(z+bz)*W+(x+bx);
    const inB=(x,z)=>x>=-bx&&x<=bx&&z>=-bz&&z<=bz;
    const cxCenter=getCenter(s);

    const tiers=new Uint8Array(N);
    const waterFlag=new Uint8Array(N);
    const riverBlock=new Uint8Array(N);
    const roadMask=new Uint8Array(N);
    const homeMask=new Uint8Array(N);
    const shopMask=new Uint8Array(N);
    const treeMask=new Uint8Array(N);
    const civicMask=new Uint8Array(N);
    const passable=new Uint8Array(N);

    const roadDist=new Int16Array(N).fill(UNREACHABLE);
    const jobDist=new Int16Array(N).fill(UNREACHABLE);
    const serviceArr=new Uint8Array(N);
    const roadQueue=new Int32Array(N);
    let rTail=0;
    const jobBuckets=Array.from({length:MAX_JOB_DIST+1},()=>[]);
    const serviceSources=Array.from({length:serviceDefs.length},()=>[]);
    const serviceIndex=new Map(serviceDefs.map(([k],i)=>[k,i]));

    for(let z=-bz;z<=bz;z++){
      const zOff=(z+bz)*W;
      for(let x=-bx;x<=bx;x++){
        const i=zOff+(x+bx);
        const t=tierAt(ground,x,z);
        tiers[i]=t>=4?4:t<=0?0:t;
        const k=cellAt(model,ground,x,z);
        const isW=walkable(k);
        const isRiv=k==='river'||k==='canal';
        const isWat=isWater(k);
        if(isWat)waterFlag[i]=1;
        if(isRiv)riverBlock[i]=1;
        if(isW){
          roadMask[i]=1;
          roadDist[i]=0;
          roadQueue[rTail++]=i;
        }
        if(dwellings.has(k))homeMask[i]=1;
        if(shopKinds.has(k))shopMask[i]=1;
        if(k==='tree')treeMask[i]=1;
        if(civicKinds.has(k))civicMask[i]=1;
        // 桥面可跨河通行，峭壁与无桥河渠阻断邻里可达性。
        passable[i]=(tiers[i]<4)&&(!isRiv||k==='bridge')?1:0;
        if(workplaces.has(k)&&tiers[i]<4){
          jobDist[i]=0;
          jobBuckets[0].push(i);
        }
        if(serviceSet.has(k)&&tiers[i]<4){
          serviceSources[serviceIndex.get(k)].push(i);
        }
      }
    }

    // 路距广度优先搜索（遇峭壁与无桥河道止步）。
    for(let head=0;head<rTail;head++){
      const i=roadQueue[head];
      const d=roadDist[i];
      if(d>=MAX_ROAD_DIST)continue;
      const gx=i%W,gz=(i-gx)/W;
      if(gx>0){
        const ni=i-1;
        if(roadDist[ni]===UNREACHABLE&&passable[ni]){roadDist[ni]=d+1;roadQueue[rTail++]=ni;}
      }
      if(gx+1<W){
        const ni=i+1;
        if(roadDist[ni]===UNREACHABLE&&passable[ni]){roadDist[ni]=d+1;roadQueue[rTail++]=ni;}
      }
      if(gz>0){
        const ni=i-W;
        if(roadDist[ni]===UNREACHABLE&&passable[ni]){roadDist[ni]=d+1;roadQueue[rTail++]=ni;}
      }
      if(gz+1<H){
        const ni=i+W;
        if(roadDist[ni]===UNREACHABLE&&passable[ni]){roadDist[ni]=d+1;roadQueue[rTail++]=ni;}
      }
    }

    // 职距分桶最短路：道路计 1 步，平地计 2 步，凸显铺路架桥价值。
    for(let d=0;d<MAX_JOB_DIST;d++){
      const bucket=jobBuckets[d];
      for(let bi=0;bi<bucket.length;bi++){
        const i=bucket[bi];
        if(jobDist[i]!==d)continue;
        const gx=i%W,gz=(i-gx)/W;
        const nbs=[];
        if(gx>0)nbs.push(i-1);
        if(gx+1<W)nbs.push(i+1);
        if(gz>0)nbs.push(i-W);
        if(gz+1<H)nbs.push(i+W);
        for(let n=0;n<nbs.length;n++){
          const ni=nbs[n];
          if(!passable[ni])continue;
          const nd=d+(roadMask[ni]?1:2);
          if(nd<=MAX_JOB_DIST&&nd<jobDist[ni]){
            jobDist[ni]=nd;
            jobBuckets[nd].push(ni);
          }
        }
      }
    }

    // 按公共设施种类各自覆盖一次，避免重复堆叠单种井台冒充综合服务。
    const svcDist=new Int16Array(N);
    const svcQueue=new Int32Array(N);
    for(let k=0;k<serviceDefs.length;k++){
      const src=serviceSources[k];
      if(!src.length)continue;
      const maxR=serviceDefs[k][1];
      svcDist.fill(-1);
      let sTail=0;
      for(let j=0;j<src.length;j++){
        const si=src[j];
        if(svcDist[si]===-1){svcDist[si]=0;svcQueue[sTail++]=si;}
      }
      for(let head=0;head<sTail;head++){
        const i=svcQueue[head];
        const d=svcDist[i];
        serviceArr[i]++;
        if(d>=maxR)continue;
        const gx=i%W,gz=(i-gx)/W;
        if(gx>0){
          const ni=i-1;
          if(svcDist[ni]===-1&&passable[ni]){svcDist[ni]=d+1;svcQueue[sTail++]=ni;}
        }
        if(gx+1<W){
          const ni=i+1;
          if(svcDist[ni]===-1&&passable[ni]){svcDist[ni]=d+1;svcQueue[sTail++]=ni;}
        }
        if(gz>0){
          const ni=i-W;
          if(svcDist[ni]===-1&&passable[ni]){svcDist[ni]=d+1;svcQueue[sTail++]=ni;}
        }
        if(gz+1<H){
          const ni=i+W;
          if(svcDist[ni]===-1&&passable[ni]){svcDist[ni]=d+1;svcQueue[sTail++]=ni;}
        }
      }
    }

    const roadPref=buildPrefix(roadMask,W,H);
    const homePref=buildPrefix(homeMask,W,H);
    const shopPref=buildPrefix(shopMask,W,H);
    const waterPref=buildPrefix(waterFlag,W,H);
    const treePref=buildPrefix(treeMask,W,H);
    const civicPref=buildPrefix(civicMask,W,H);

    const lvArr=new Uint8Array(N);
    const appealArr=new Float32Array(N);
    const shopArr=new Float32Array(N);
    const effServiceArr=new Uint8Array(N);
    const effJobArr=new Int16Array(N);

    for(let z=-bz;z<=bz;z++){
      const gz=z+bz,zOff=gz*W;
      for(let x=-bx;x<=bx;x++){
        const gx=x+bx,i=zOff+gx;
        const tier=tiers[i];
        if(tier>=4){
          lvArr[i]=0;
          appealArr[i]=0;
          shopArr[i]=0;
          effServiceArr[i]=0;
          effJobArr[i]=UNREACHABLE;
          continue;
        }
        const zone=getZoneAt(s,x,z);
        const rd=roadDist[i];
        let jd=jobDist[i];
        let sv=serviceArr[i];
        if(zone==='civic')sv=Math.min(8,sv+1);
        if(zone==='industrial'&&jd<UNREACHABLE)jd=Math.max(0,jd-3);
        effServiceArr[i]=sv;
        effJobArr[i]=jd;

        const rSum=boxSum(roadPref,W,H,gx,gz,5);
        const hSum=boxSum(homePref,W,H,gx,gz,6);
        const sSum=boxSum(shopPref,W,H,gx,gz,6);
        const wSum=boxSum(waterPref,W,H,gx,gz,6);
        const tSum=boxSum(treePref,W,H,gx,gz,4);
        const cSum=boxSum(civicPref,W,H,gx,gz,9);
        const centerWarmth=Math.max(0,0.8-(Math.abs(x-cxCenter.x)+Math.abs(z-cxCenter.z))/45);

        let lv=1.5;
        lv+=rd<=1?2.0:rd<=3?1.4:rd<=6?0.8:rd<=12?0.3:0;
        lv+=jd<=4?1.0:jd<=10?0.6:jd<=20?0.2:0;
        lv+=Math.min(3.8,sv*0.95);
        lv+=(wSum>0?0.8:0)+(tSum>=2?0.4:0);
        lv+=Math.min(1.2,hSum/16)+Math.min(1.0,sSum/10)+(cSum>0?0.6:0);
        lv+=centerWarmth;
        if(tier===2||tier===3)lv+=0.8;
        else if(tier===0)lv-=0.4;
        if(zone==='commercial')lv+=2.5;
        else if(zone==='civic')lv+=1.8;
        else if(zone==='residential')lv+=1.0;
        else if(zone==='military')lv+=0.5;
        else if(zone==='industrial')lv+=0.3;
        else if(zone==='agricultural')lv-=2.5;
        lvArr[i]=clamp(Math.round(lv),1,12);

        if(waterFlag[i]&&!roadMask[i]){
          appealArr[i]=0;
          shopArr[i]=0;
          continue;
        }

        let ap=4.0;
        ap+=rd<=2?4.0:rd<=5?2.5:rd<=10?1.0:-1.0;
        ap+=jd<UNREACHABLE?Math.max(-2,3.0-jd*0.14):-2.0;
        ap+=sv*1.4;
        ap+=(wSum>0?2.0:0)+Math.min(1.5,tSum*0.5);
        if(tier===2||tier===3)ap+=1.8;
        else if(tier===0)ap-=1.0;
        if(zone==='residential')ap+=4.0;
        else if(zone==='civic')ap+=2.0;
        else if(zone==='commercial')ap+=0.5;
        else if(zone==='military')ap-=0.5;
        else if(zone==='industrial')ap-=2.5;
        else if(zone==='agricultural')ap-=8.0;
        appealArr[i]=Math.round(clamp(ap,0,20)*10)/10;

        let sa=2.5;
        sa+=rd<=1?5.0:rd<=3?2.5:rd<=6?0.5:-2.0;
        sa+=Math.min(4.5,hSum*0.35);
        sa-=Math.min(4.0,sSum*0.4);
        sa+=sv*0.7+Math.min(2.5,rSum*0.2);
        if(tier===0)sa-=0.5;
        if(zone==='commercial')sa+=5.0;
        else if(zone==='residential'||zone==='industrial'||zone==='military'||zone==='civic')sa+=0.5;
        else if(zone==='agricultural')sa-=8.0;
        shopArr[i]=Math.round(clamp(sa,0,20)*10)/10;
      }
    }

    const field={
      bounds:{x:bx,z:bz},
      landValue:(x,z)=>inB(x,z)?lvArr[idx(x,z)]:0,
      appeal:(x,z)=>inB(x,z)?appealArr[idx(x,z)]:0,
      shopAppeal:(x,z)=>inB(x,z)?shopArr[idx(x,z)]:0,
      serviceScore:(x,z)=>inB(x,z)?effServiceArr[idx(x,z)]:0,
      roadDist:(x,z)=>inB(x,z)?roadDist[idx(x,z)]:UNREACHABLE,
      jobDist:(x,z)=>inB(x,z)?effJobArr[idx(x,z)]:UNREACHABLE,
      zoneAt:(x,z)=>inB(x,z)?getZoneAt(s,x,z):null
    };

    if(s&&typeof s==='object'){
      gridCache.set(s,{
        turn,zoneRev,zoneAtFn,zonesRef:s?.plan?.zones,
        boundsKey,ground,fKey,cityTier,items,field
      });
    }
    return field;
  }

  function computeDemand(s,model){
    const l=s.living||{people:[],houses:[]};
    const m=s.market||{open:false,stock:0,caravans:[]};
    const affords=root.ReignHomes?.affords||((_s,p,rent)=>(p.income||0)>=rent+0.5);
    const tenants=(l.people||[]).filter(p=>affords(s,p,0.32));
    const waiting=tenants.filter(p=>p.address==='waiting').length;
    const rooms=(l.houses||[]).reduce((n,h)=>n+(h.capacity||0),0);
    const vacant=(l.houses||[]).reduce((n,h)=>n+Math.max(0,(h.capacity||0)-(h.ids?.length||0)),0);
    const house=Math.max(waiting-vacant,waiting+Math.ceil((tenants.length-waiting)/10)-rooms);
    const incoming=(m.caravans||[]).reduce((n,c)=>n+(c.rerouted||c.public?0:(c.grain||0)),0);
    const supply=m.open?Math.max(0,Math.floor((m.stock||0)+incoming)):0;
    const shops=(model?.items?model.items():[]).filter(p=>p.tool==='shop').length;
    const shop=supply?Math.min(Math.ceil((s.homes||0)/130)+1,Math.ceil(supply/75))-shops:0;
    const savings=tenants.reduce((n,p)=>n+Math.min(p.income||0,3),0);
    const income=Math.floor(savings/50)+Math.min(6,Math.floor(supply/70));
    return {house,shop,waiting,supply,income,tenants:tenants.length,shops};
  }

  function updateVillageHealth(s,field){
    const g=init(s);
    const families=s.families||[];
    const rows=s.villages?.rows||[];
    const homes=s.villages?.homes||{};
    const schools=s.villages?.schools||[];
    const routes=s.villages?.routes||{};
    const hasTownSchool=(s.buildings?.school||0)>0||(s.buildings?.academy||0)>0;
    const list=['willow','bridge','spring'];
    if(homes.camp)list.push('camp');
    const health={};
    for(const id of list){
      const members=families.filter((f,idx)=>{
        const r=rows[f.id-1]||rows[idx];
        if(r?.home){
          if(r.home===id)return true;
          return r.home==='city'&&r.native===id;
        }
        return id==='spring'?f.area==='other':f.area===id;
      });
      const households=members.length;
      const watered=members.filter(f=>f.water).length;
      const waterRatio=households?Math.round((watered/households)*100)/100:0;
      let sick=0,displaced=0;
      for(const f of members){
        const r=rows[f.id-1];
        if(r?.sick)sick++;
        if(r?.displaced||r?.lost)displaced++;
      }
      const layoutVillage=Array.isArray(s?.mapLayout?.villages)?s.mapLayout.villages.find(v=>v.id===id):null;
      const meta=homes[id]||layoutVillage||defaultVillages[id];
      const vRoutes=routes[id];
      const roadDist=vRoutes?.city!==undefined?vRoutes.city:field.roadDist(meta.x,meta.z);
      const schoolAccess=vRoutes
        ?schools.some(sc=>(vRoutes[sc.id]??999)<=96)||(hasTownSchool&&(vRoutes.city??999)<=96)
        :(hasTownSchool&&roadDist<=45);
      const raw=50+waterRatio*30+(schoolAccess?12:0)
        +(roadDist<=40?10:roadDist<=80?5:roadDist<140?0:-10)
        -(sick/Math.max(1,households))*45
        -(displaced/Math.max(1,households))*60;
      const score=Math.round(clamp(raw,0,100));
      const status=score>=76?'兴旺':score>=54?'平稳':score>=34?'吃紧':'凋敝';
      health[id]={
        name:meta.name,status,score,households,waterRatio,
        schoolAccess,roadDist,sick,displaced
      };
    }
    g.villageHealth=health;
    return health;
  }

  function hasInteriorZoneDemand(s,model,ground,field,cityArea){
    for(let z=-cityArea.z;z<=cityArea.z;z+=2){
      for(let x=-cityArea.x;x<=cityArea.x;x+=2){
        const zn=getZoneAt(s,x,z);
        if(zn!=='residential'&&zn!=='commercial')continue;
        if(cellAt(model,ground,x,z)!==null||tierAt(ground,x,z)>=4)continue;
        const rd=field.roadDist(x,z);
        if(rd>=4&&rd<UNREACHABLE)return true;
      }
    }
    return false;
  }

  function findLotCandidates(s,model,ground,field,areaBounds,rem){
    const candidates=[];
    const hasWorkplaces=model.items().some(p=>workplaces.has(p.tool))||
      (()=>{
        for(let z=-areaBounds.z;z<=areaBounds.z;z+=3){
          for(let x=-areaBounds.x;x<=areaBounds.x;x+=3){
            if(workplaces.has(cellAt(model,ground,x,z)))return true;
          }
        }
        return false;
      })();

    for(let rz=-areaBounds.z;rz<=areaBounds.z;rz++){
      for(let rx=-areaBounds.x;rx<=areaBounds.x;rx++){
        if(cellAt(model,ground,rx,rz)!=='road')continue;
        for(let rotation=0;rotation<dirs.length;rotation++){
          const [dx,dz]=dirs[rotation];
          const x=rx-dx*2,z=rz-dz*2;
          if(Math.abs(x)>areaBounds.x||Math.abs(z)>areaBounds.z)continue;
          if(cellAt(model,ground,x,z)!==null||cellAt(model,ground,x+dx,z+dz)!==null)continue;
          const jd=field.jobDist(rx,rz);
          const lv=Math.max(1,field.landValue(x,z));
          const zn=getZoneAt(s,x,z);
          for(const tool of ['house','shop']){
            if(rem[tool]<=0)continue;
            const p=model.plan(tool,x,z,rotation);
            if(!canBuildFootprint(s,model,ground,p,areaBounds))continue;
            if(tool==='house'&&hasWorkplaces&&jd>=UNREACHABLE)continue;
            const base=root.Reign?.costs?.[tool]??(tool==='shop'?68:45);
            const cost=base+lv;
            const isHome=tool==='house';
            let score=isHome
              ?field.appeal(x,z)*2.2-lv*0.4+Math.max(0,12-jd)*0.5+(zn==='residential'?6:zn==='commercial'?-1:0)
              :field.shopAppeal(x,z)*2.4+(zn==='commercial'?7:zn==='residential'?-1:0);
            if(s.privateWorks.policy===tool)score+=8;
            score+=(hash32(s.turn||1,x*31+rotation,z*17)%100)/1000;
            candidates.push({p,tool,x,z,rx,rz,jd,lv,base,cost,score});
          }
        }
      }
    }
    candidates.sort((a,b)=>b.score-a.score||a.cost-b.cost||a.x-b.x||a.z-b.z);
    return candidates;
  }

  function applyPrivateLot(s,model,cand,suburb=false){
    const a=s.privateWorks;
    const {p,tool,x,z,lv,base,cost,jd}=cand;
    if(!model.apply(p))return null;
    const home=tool==='house';
    const owner=suburb
      ?(x<0?'西':x>0?'东':'')+(z<0?'北':z>0?'南':'')+'关厢商号'
      :(x<0?'西':x>0?'东':'')+(z<0?'北':z>0?'南':'')+(home?'坊合资社':'街商号');
    const why=suburb
      ?'关厢通衢，地价 '+lv+' 两，商旅辐辏'
      :home
        ?'地价 '+lv+' 两，沿街距做工处 '+(jd<UNREACHABLE?jd:'近旁')+' 格'
        :'地价 '+lv+' 两，临街客流充盈';
    const lot={
      tool,x,z,w:p.w,d:p.d,rotation:p.rotation,owner,base,land:lv,cost,why,
      turn:s.turn,year:s.year,day:s.day
    };
    if(suburb)lot.suburb=true;
    a.lots.push(lot);
    if(s.tenure&&root.ReignTenure?.registerPrivate)ReignTenure.registerPrivate(s,lot);
    a.cash-=cost;
    a.spent+=cost;
    return lot;
  }

  function extendLanes(s,model,ground,field,cityArea){
    const a=s.privateWorks;
    let added=0;
    const maxLanes=2;
    const canPlaceRoad=(x,z)=>{
      if(Math.abs(x)>cityArea.x||Math.abs(z)>cityArea.z)return null;
      if(cellAt(model,ground,x,z)!==null)return null;
      const p=model.plan('road',x,z,0);
      return canBuildFootprint(s,model,ground,p,cityArea)?p:null;
    };
    const scoreLane=(x,z,dx,dz)=>{
      const l1=cellAt(model,ground,x-dz,z+dx);
      const l2=cellAt(model,ground,x+dz,z-dx);
      if(walkable(l1)&&walkable(l2))return -999;
      let sc=0;
      if(walkable(l1)||walkable(l2))sc-=6;
      const zn=getZoneAt(s,x,z);
      if(zn==='residential'||zn==='commercial')sc+=6;
      // 鼓励向空地腹地延伸，为双侧宅铺腾出进深。
      let emptyCount=0;
      for(let d=-2;d<=2;d++)for(let o=-2;o<=2;o++){
        if(o===0&&d===0)continue;
        const tx=x+dx*d-dz*o,tz=z+dz*d+dx*o;
        if(Math.abs(tx)<=cityArea.x&&Math.abs(tz)<=cityArea.z&&cellAt(model,ground,tx,tz)===null&&tierAt(ground,tx,tz)<4){
          const tzZone=getZoneAt(s,tx,tz);
          if(tzZone!=='agricultural')emptyCount++;
        }
      }
      sc+=Math.min(18,emptyCount*1.2);
      for(let step=1;step<=4;step++){
        const tx=x+dx*step,tz=z+dz*step;
        if(Math.abs(tx)>cityArea.x||Math.abs(tz)>cityArea.z)break;
        const tzZone=getZoneAt(s,tx,tz);
        if(tzZone==='residential'||tzZone==='commercial'){sc+=3;break;}
      }
      sc+=field.appeal(x,z)*0.25;
      sc+=(hash32(s.turn||1,x*13,z*29)%100)/1000;
      return sc;
    };

    let best=null;
    for(let rz=-cityArea.z;rz<=cityArea.z;rz++){
      for(let rx=-cityArea.x;rx<=cityArea.x;rx++){
        const k=cellAt(model,ground,rx,rz);
        if(!walkable(k))continue;
        for(const [dx,dz] of dirs){
          const x=rx+dx,z=rz+dz;
          const p=canPlaceRoad(x,z);
          if(!p)continue;
          const sc=scoreLane(x,z,dx,dz);
          if(sc<=-100)continue;
          if(!best||sc>best.sc)best={p,x,z,dx,dz,sc};
        }
      }
    }
    if(best&&a.cash>=LANE_COST&&model.apply(best.p)){
      a.cash-=LANE_COST;a.spent+=LANE_COST;
      added++;
      if(added<maxLanes&&a.cash>=LANE_COST){
        const nx=best.x+best.dx,nz=best.z+best.dz;
        const p2=canPlaceRoad(nx,nz);
        if(p2&&scoreLane(nx,nz,best.dx,best.dz)>-50&&model.apply(p2)){
          a.cash-=LANE_COST;a.spent+=LANE_COST;
          added++;
        }
      }
    }
    return added;
  }

  function upgradeCourtyards(s,model,field,morphStage,demandHouse){
    const a=s.privateWorks;
    const houses=s.living?.houses||[];
    if(!houses.length)return [];
    const hasWell=(s.buildings?.well||0)>0||model.items().some(p=>p.tool==='well');
    const maxUp=demandHouse>=12&&a.cash>=160?2:1;
    const upgraded=[];
    const lotByKey=new Map(a.lots.map(l=>[l.x+','+l.z,l]));
    const proj=s.borough?.project;

    for(let n=0;n<maxUp;n++){
      let best=null;
      for(const h of houses){
        if(!h.private||!h.ids?.length)continue;
        if(proj&&proj.x===h.x&&proj.z===h.z)continue;
        const lot=lotByKey.get(h.x+','+h.z);
        if(!lot)continue;
        const nextLevel=h.level+1;
        if(nextLevel>3)continue;
        if(nextLevel===3&&(morphStage<2||!hasWell))continue;
        const cost=UPGRADE_COSTS[nextLevel];
        if(a.cash<cost)continue;
        const lv=field.landValue(h.x,h.z);
        const sv=field.serviceScore(h.x,h.z);
        if(lv<5&&sv<1)continue;
        const zn=getZoneAt(s,h.x,h.z);
        const occRatio=h.ids.length/Math.max(1,h.capacity||LEVEL_CAP[h.level]);
        const sc=lv*2+sv*3+occRatio*6+(nextLevel===3?2:0)+(zn==='residential'?3:0)
          +(hash32(s.turn||1,h.x,h.z)%100)/1000;
        if(!best||sc>best.sc)best={h,lot,nextLevel,cost,sc};
      }
      if(!best)break;
      const {h,lot,nextLevel,cost}=best;
      h.level=nextLevel;
      h.capacity=LEVEL_CAP[nextLevel]+(h.shade?2:0);
      lot.level=nextLevel;
      lot.cost=(lot.cost||0)+cost;
      lot.upgradeCost=(lot.upgradeCost||0)+cost;
      a.cash-=cost;
      a.spent+=cost;
      upgraded.push({
        x:h.x,z:h.z,from:nextLevel-1,to:nextLevel,
        name:LEVEL_NAMES[nextLevel],cost,capacity:h.capacity
      });
    }
    return upgraded;
  }

  function expandSuburbs(s,model,ground,field,bounds,cityArea){
    const a=s.privateWorks;
    const ring=s.frontier?.stage>=1&&s.frontier?.ring&&root.FrontierMap?.rings?.[s.frontier.ring]
      ?FrontierMap.rings[s.frontier.ring]:null;
    const edgeX=ring?ring.x:cityArea.x;
    const edgeZ=ring?ring.z:cityArea.z;
    let best=null;
    for(let rz=-bounds.z;rz<=bounds.z;rz++){
      for(let rx=-bounds.x;rx<=bounds.x;rx++){
        if(cellAt(model,ground,rx,rz)!=='road')continue;
        const distOut=Math.max(Math.abs(rx)-edgeX,Math.abs(rz)-edgeZ);
        if(distOut<4||distOut>14)continue;
        for(let rotation=0;rotation<dirs.length;rotation++){
          const [dx,dz]=dirs[rotation];
          const x=rx-dx*2,z=rz-dz*2;
          if(Math.abs(x)>bounds.x||Math.abs(z)>bounds.z)continue;
          const p=model.plan('shop',x,z,rotation);
          if(!canBuildFootprint(s,model,ground,p,bounds))continue;
          const lv=Math.max(1,field.landValue(x,z));
          const base=root.Reign?.costs?.shop??68;
          const cost=base+lv;
          if(cost>a.cash)continue;
          const trunk=Math.abs(x)<=6||Math.abs(z)<=6?6:0;
          const zn=getZoneAt(s,x,z);
          const score=field.shopAppeal(x,z)*2+trunk+(zn==='commercial'?5:0)+Math.max(0,14-distOut)*0.4
            +(hash32(s.turn||1,x*7,z*19)%100)/1000;
          if(!best||score>best.score)best={p,tool:'shop',x,z,rx,rz,jd:field.jobDist(rx,rz),lv,base,cost,score};
        }
      }
    }
    if(!best)return [];
    const lot=applyPrivateLot(s,model,best,true);
    return lot?[lot]:[];
  }

  function month(s,model,ground,log=noop,census=null){
    if(!s||!s.map||!s.living||!s.privateWorks)return null;
    if(s.ending||s.review||s.day%30!==0)return null;
    const g=init(s);
    if(g.lastTurn>=s.turn)return null;

    const a=s.privateWorks;
    const bounds=getBounds(s,ground);
    const cityArea=clampBounds(root.ReignCity?.level?.(s)||{x:24,z:20},bounds);
    const morphBefore=evaluateMorphology(s,model);
    const prevStage=Math.max(0,g.stage||0);
    const q=computeDemand(s,model);

    // 若本月民间余利尚未入账，先记账并锁定本回合以防与旧流程重复计息。
    const privateRan=a.lastTurn>=s.turn;
    if(!privateRan){
      a.lastTurn=s.turn;
      a.income+=q.income;
      a.cash+=q.income;
    }

    let field=evaluateGrid(s,model,ground,bounds);
    const builtLots=[];
    let lanesAdded=0;
    let upgraded=[];
    let suburbsAdded=[];

    if(a.policy==='stop'){
      a.last='已令民间停建';
    }else{
      const rem={house:Math.max(0,q.house),shop:Math.max(0,q.shop)};
      const maxLots=privateRan?2:3;

      // 先勘查临街空地；若缺地或规划区腹地未通路，先自筹延巷。
      let candidates=findLotCandidates(s,model,ground,field,cityArea,rem);
      if(rem.house+rem.shop>0&&(candidates.length<2||hasInteriorZoneDemand(s,model,ground,field,cityArea))){
        const preLanes=extendLanes(s,model,ground,field,cityArea);
        if(preLanes>0){
          lanesAdded+=preLanes;
          field=evaluateGrid(s,model,ground,bounds);
          candidates=findLotCandidates(s,model,ground,field,cityArea,rem);
        }
      }

      // 行为一：需求与资金充盈时，单月可落成 1 至 3 处民宅或商铺。
      for(let i=0;i<maxLots&&(rem.house>0||rem.shop>0);i++){
        if(i>0){
          field=evaluateGrid(s,model,ground,bounds);
          candidates=findLotCandidates(s,model,ground,field,cityArea,rem);
        }
        const choice=candidates.find(c=>c.cost<=a.cash);
        if(!choice)break;
        const lot=applyPrivateLot(s,model,choice,false);
        if(!lot)break;
        builtLots.push(lot);
        if(lot.tool==='house')rem.house-=8;
        else rem.shop-=1;
      }

      // 行为二：若营建后临街空地告急，且仍有未竟需求，再酌情补延。
      if(lanesAdded===0&&rem.house+rem.shop>0){
        const postCheck=findLotCandidates(s,model,ground,field,cityArea,rem);
        if(postCheck.length<2){
          const postLanes=extendLanes(s,model,ground,field,cityArea);
          lanesAdded+=postLanes;
        }
      }

      if(builtLots.length||lanesAdded){
        field=evaluateGrid(s,model,ground,bounds);
      }

      // 行为三：高地价或配套完善街区内的已住私宅自主升层。
      upgraded=upgradeCourtyards(s,model,field,morphBefore.stage,q.house);
      if(upgraded.length){
        field=evaluateGrid(s,model,ground,bounds);
      }

      // 行为四：邑镇及以上且商贸旺盛时，关厢驿道旁自发成市。
      const suburbCount=a.lots.filter(l=>l.suburb).length;
      const suburbCap=Math.min(5,Math.max(1,morphBefore.stage));
      const thrivingTrade=q.supply>=360+suburbCount*160&&q.shops>=2&&suburbCount<suburbCap;
      if(a.policy!=='house'&&morphBefore.stage>=2&&(rem.shop>0||thrivingTrade)){
        suburbsAdded=expandSuburbs(s,model,ground,field,bounds,cityArea);
      }
    }

    const changed=builtLots.length||lanesAdded||upgraded.length||suburbsAdded.length;
    if(changed){
      if(typeof census==='function')census();
      if(root.ReignHomes?.sync&&s.families&&s.market&&s.living?.people&&s.living?.houses){
        ReignHomes.sync(s,model,ground,noop);
      }
      field=evaluateGrid(s,model,ground,bounds);
    }

    g.totalLots+=builtLots.length+suburbsAdded.length;
    g.totalLanes+=lanesAdded;
    g.totalUpgrades+=upgraded.length;
    g.totalSuburbs+=suburbsAdded.length;
    updateVillageHealth(s,field);

    const morphAfter=evaluateMorphology(s,model);
    const stageChanged=morphAfter.stage>prevStage;
    g.stage=morphAfter.stage;
    g.score=morphAfter.score;
    g.lastTurn=s.turn;

    const parts=[];
    if(builtLots.length)parts.push('民建 '+builtLots.length+' 座');
    if(lanesAdded)parts.push('延巷 '+lanesAdded+' 格');
    if(upgraded.length)parts.push('升层 '+upgraded.length+' 座（'+upgraded.map(u=>u.name).join('、')+'）');
    if(suburbsAdded.length)parts.push('关厢新铺 '+suburbsAdded.length+' 座');
    const summary=parts.length
      ?'本月'+parts.join('、')+'，城貌：'+morphAfter.name+'（'+morphAfter.score+'）'
      :(a.policy==='stop'?'民间停建，街坊照旧。':'本月街坊平稳，暂无新增民间营造。');
    g.lastSummary=summary;
    if(builtLots.length){
      const last=builtLots[builtLots.length-1];
      a.last=last.owner+'等本月营造 '+builtLots.length+' 座（最新于 '+last.x+'，'+last.z+'）';
    }else if(lanesAdded){
      a.last='民间自筹延巷 '+lanesAdded+' 格';
    }else if(upgraded.length){
      a.last='私宅改建'+upgraded[0].name+' '+upgraded.length+' 座';
    }else if(suburbsAdded.length){
      a.last='关厢驿道新成商铺 '+suburbsAdded.length+' 座';
    }

    g.history.push({
      turn:s.turn,year:s.year,day:s.day,
      stage:morphAfter.stage,name:morphAfter.name,score:morphAfter.score,
      builtLots:builtLots.length,lanesAdded,upgraded:upgraded.length,suburbsAdded:suburbsAdded.length
    });
    if(g.history.length>60)g.history.shift();

    if(parts.length)log('城坊演进 · '+summary+'。');
    if(stageChanged){
      log('城貌进阶 · 本县已由「'+stages[prevStage].name+'」晋为「'+morphAfter.name+'」：'+morphAfter.desc+'。');
    }
    return {
      builtLots,lanesAdded,upgraded,suburbsAdded,stageChanged,
      morphology:morphAfter,summary
    };
  }

  function pickSpread(list,count){
    if(!list||!list.length||count<=0)return [];
    if(list.length<=count)return list.slice();
    const out=[];
    const step=list.length/count;
    for(let i=0;i<count;i++)out.push(list[Math.floor(i*step)]);
    return out;
  }

  function routeEndpoints(s,bounds){
    const c=getCenter(s);
    const maxW=bounds.x===defaultBounds.x?65:Math.max(12,Math.round(bounds.x*0.94));
    const maxE=bounds.x===defaultBounds.x?65:Math.max(12,Math.round(bounds.x*0.94));
    const maxS=bounds.z===defaultBounds.z?52:Math.max(12,Math.round(bounds.z*0.94));
    const exits=s?.mapLayout?.exits||s?.mapLayout?.gates;
    const pt=(k,fx,fz)=>{
      const v=exits?.[k];
      if(Array.isArray(v)&&v.length>=2)return {x:v[0],z:v[1]};
      if(v&&Number.isFinite(v.x)&&Number.isFinite(v.z))return {x:v.x,z:v.z};
      return {x:fx,z:fz};
    };
    return {
      center:c,
      west:pt('west',-maxW,c.z),
      east:pt('east',maxE,c.z),
      south:pt('south',c.x,maxS)
    };
  }

  function bindEntities(s,model,ground){
    const bounds=getBounds(s,ground);
    const center=getCenter(s);
    const items=model?.items?model.items():[];
    const workByTool=new Map();
    for(const it of items){
      if(!workplaces.has(it.tool))continue;
      if(!workByTool.has(it.tool))workByTool.set(it.tool,[]);
      workByTool.get(it.tool).push({x:it.x,z:it.z});
    }
    const empWorkers=s?.employment?.workers||{};
    const empSites=new Map((s?.employment?.sites||[]).map(h=>[h.key,h]));

    const people=s?.living?.people||[];
    const families=s?.families||[];
    const vRows=s?.villages?.rows||[];
    const vHomes=s?.villages?.homes||{};
    const townQuota=Math.min(people.length,families.length?Math.max(32,MAX_WALKERS-Math.min(16,families.length)):MAX_WALKERS);
    const farmQuota=Math.min(families.length,MAX_WALKERS-townQuota);
    const chosenTown=pickSpread(people,townQuota);
    const chosenFarm=pickSpread(families,farmQuota);

    const walkers=[];
    for(const p of chosenTown){
      let homeX=center.x+(p.id%5-2)*5;
      let homeZ=center.z+(Math.floor(p.id/5)%5-2)*4;
      const addrMatch=typeof p.address==='string'?/^(-?\d+),(-?\d+)$/.exec(p.address):null;
      if(addrMatch){
        homeX=+addrMatch[1];
        homeZ=+addrMatch[2];
      }
      let workX=center.x+(hash32(p.id,7,3)%9-4);
      let workZ=center.z+(hash32(p.id,11,5)%7-3);
      let role=p.address==='waiting'?'待安置户':p.address==='old'?'老坊居民':'新坊住户';
      const assigned=empWorkers[p.id]?.site?empSites.get(empWorkers[p.id].site):null;
      if(assigned){
        workX=assigned.x;
        workZ=assigned.z;
        role=assigned.name+'·'+p.job;
      }else{
        const tools=tradeJobs[p.job]||[];
        let bestDist=Infinity;
        for(const t of tools){
          const list=workByTool.get(t);
          if(!list)continue;
          for(const pt of list){
            const d=Math.abs(pt.x-homeX)+Math.abs(pt.z-homeZ);
            if(d<bestDist){bestDist=d;workX=pt.x;workZ=pt.z;}
          }
        }
      }
      walkers.push({
        id:'town:'+p.id,
        personId:p.id,
        isFarmer:false,
        name:p.name,
        job:p.job,
        role,
        address:p.address,
        homeX,homeZ,workX,workZ,
        color:jobColors[p.job]||0x74816d,
        sick:false,
        displaced:p.address==='waiting',
        income:Math.round((p.income||0)*100)/100,
        money:Math.round((p.money||0)*100)/100
      });
    }

    const layoutVillages=Array.isArray(s?.mapLayout?.villages)?s.mapLayout.villages:[];
    const layoutFields=Array.isArray(s?.mapLayout?.fields)?s.mapLayout.fields:[];
    for(const f of chosenFarm){
      const r=vRows[f.id-1];
      const homeKey=r?.home||(f.area==='other'?'spring':f.area)||'willow';
      const lvMeta=layoutVillages.find(v=>v.id===homeKey);
      const vMeta=vHomes[homeKey]||lvMeta||defaultVillages[homeKey]||defaultVillages.willow;
      const hx=r?.address?.x??(vMeta.x+(hash32(f.id,2,9)%7-3));
      const hz=r?.address?.z??(vMeta.z+(hash32(f.id,4,13)%5-2));
      const lf=layoutFields.find(item=>item.fieldId===f.field);
      const fc=lf?[lf.x,lf.z]:(fieldCoords[(f.field-1+fieldCoords.length)%fieldCoords.length]||[vMeta.x,vMeta.z]);
      const displaced=!!(r?.displaced||r?.lost);
      const sick=!!(r?.sick);
      walkers.push({
        id:'farm:'+f.id,
        personId:f.id,
        isFarmer:true,
        name:f.name,
        job:'田户',
        role:displaced?'避灾田户':sick?'病休田户':vMeta.name+'农户',
        address:homeKey,
        homeX:hx,
        homeZ:hz,
        workX:displaced||sick?hx:fc[0],
        workZ:displaced||sick?hz:fc[1],
        color:displaced?0x8b6a5e:sick?0x7f796b:jobColors['田户'],
        sick,
        displaced,
        income:Math.round((f.income||0)*100)/100,
        money:Math.round((f.money||0)*100)/100
      });
    }

    const eps=routeEndpoints(s,bounds);
    const caravans=[];
    for(const c of s?.market?.caravans||[]){
      const dur=Math.max(1,c.start?c.due-c.start:12);
      const progress=Math.round(clamp(1-Math.max(0,(c.due||s.turn)-s.turn)/dur,0,1)*1000)/1000;
      const fromPt=c.public?eps.south:eps.west;
      const toPt=eps.center;
      const t=c.rerouted?1-progress:progress;
      caravans.push({
        id:'market:'+c.id,
        source:'market',
        firm:c.public?'常平官运':'西域商帮',
        good:'粮',
        qty:c.grain||0,
        route:c.public?1:0,
        routeName:c.route||(c.public?'官运粮车':'西出商道'),
        progress,
        due:c.due||s.turn,
        x:Math.round((fromPt.x+(toPt.x-fromPt.x)*t)*10)/10,
        z:Math.round((fromPt.z+(toPt.z-fromPt.z)*t)*10)/10,
        risk:c.rerouted?1:0,
        rerouted:!!c.rerouted,
        isPublic:!!c.public
      });
    }

    for(const c of s?.industry?.transit||[]){
      if(c.kind!=='ship')continue;
      const total=Math.max(1,(c.until||s.turn)-(c.from||s.turn)+1);
      const progress=Math.round(clamp((s.turn-(c.from||s.turn)+0.5)/total,0,1)*1000)/1000;
      const dest=c.route===1?eps.east:c.route===2?eps.south:eps.west;
      const src=eps.center;
      caravans.push({
        id:'industry:'+c.id,
        source:'industry',
        firm:c.actor||'商帮驼队',
        good:goodNames[c.good]||c.good||'货',
        qty:c.qty||0,
        route:c.route||0,
        routeName:routeNames[c.route]||'丝路驿道',
        progress,
        due:c.until||s.turn,
        x:Math.round((src.x+(dest.x-src.x)*progress)*10)/10,
        z:Math.round((src.z+(dest.z-src.z)*progress)*10)/10,
        risk:c.risk||0,
        rerouted:false,
        isPublic:c.mode==='ship'
      });
    }

    return {walkers,caravans};
  }

  root.ReignGrowth={stages,init,evaluateMorphology,evaluateGrid,month,bindEntities};
})(globalThis);
