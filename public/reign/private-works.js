// 民间合资另立账簿。预勘只读地籍，月末再查一遍并按普通营造规则落地。
(function(root){
  'use strict';
  const policies={balanced:'兼顾',house:'民居优先',shop:'商铺优先',stop:'停建'};
  const directions=[[0,1],[1,0],[0,-1],[-1,0]];
  const workplaces=new Set(['shop','stall','workshop','mill','guild','bazaar','post','depot','inn',
    'school','academy','well','clinic','farm','field','store','granary','yamen','camp','customs']);
  const suppliers=new Set(['stall','bazaar','post','depot','farm','store','granary','customs','gate']);
  const dwellings=new Set(['house','hut','tent','inn']);
  const walkable=k=>k==='road'||k==='bridge'||k==='gate';
  const noop=()=>{};
  const locked=(p,r)=>Math.abs(p.x-r.x)*2<p.w+r.w&&Math.abs(p.z-r.z)*2<p.d+r.d;

  function init(s){
    if(s.privateWorks)return;
    const opening=62+Math.floor(s.homes/10);
    s.privateWorks={policy:'balanced',opening,cash:opening,income:0,rent:0,sales:0,spent:0,
      lots:[],zones:[],last:'',lastTurn:0};
  }

  // 本月新增的是本地工商业余利。租银和收购款已各入现金一次，不再作本月余利。
  function demand(s,model){
    const l=s.living,m=s.market;
    const tenants=l.people.filter(p=>ReignHomes.affords(s,p,.32));
    const waiting=tenants.filter(p=>p.address==='waiting').length;
    const rooms=l.houses.reduce((n,h)=>n+h.capacity,0);
    const vacant=l.houses.reduce((n,h)=>n+(h.capacity-h.ids.length),0);
    // 老坊按约十二户有一户愿迁往新宅估算，待安置户则逐户计算。
    const house=Math.max(waiting-vacant,waiting+Math.ceil((tenants.length-waiting)/12)-rooms);
    const incoming=m.caravans.reduce((n,c)=>n+(c.rerouted||c.public?0:c.grain),0);
    const supply=m.open?Math.max(0,Math.floor(m.stock+incoming)):0;
    const shops=model.items().filter(p=>p.tool==='shop').length;
    const shop=supply?Math.min(Math.ceil(s.homes/155),Math.ceil(supply/90))-shops:0;
    const savings=tenants.reduce((n,p)=>n+Math.min(p.income,3),0);
    const income=Math.floor(savings/50)+Math.min(6,Math.floor(supply/70));
    return {house,shop,waiting,supply,income,tenants:tenants.length};
  }

  // 从工地和货源沿路反查步程。贴着街道的后墙不算通路，断头路也不穿墙计距。
  function streets(model,ground,area){
    const stride=2*area.x+3,grid=new Array(stride*(2*area.z+3));
    const key=(x,z)=>(z+area.z+1)*stride+x+area.x+1;
    const steps=[1,-1,stride,-stride],roads=[],links=[];
    for(let z=-area.z;z<=area.z;z++)for(let x=-area.x;x<=area.x;x++){
      const i=key(x,z),k=model.at(x,z)?.tool||ground(x,z);
      grid[i]=k;
      if(walkable(k))links.push(i);
      if(k==='road')roads.push({x,z,i});
    }
    function stepsTo(set){
      const dist=new Int16Array(grid.length).fill(-1),queue=[];
      for(const i of links)if(set.has(grid[i])||steps.some(d=>set.has(grid[i+d]))){
        dist[i]=0;queue.push(i);
      }
      for(let j=0;j<queue.length;j++){
        const i=queue[j];
        for(const d of steps)if(dist[i+d]===-1&&walkable(grid[i+d])){
          dist[i+d]=dist[i]+1;queue.push(i+d);
        }
      }
      return dist;
    }
    function nearby(x,z){
      let streets=0,people=0,shops=0;
      for(let v=Math.max(-area.z,z-5);v<=Math.min(area.z,z+5);v++)
        for(let u=Math.max(-area.x,x-5);u<=Math.min(area.x,x+5);u++){
          const k=grid[key(u,v)];
          if(walkable(k))streets++;
          if(dwellings.has(k))people++;
          if(k==='shop'||k==='stall'||k==='bazaar')shops++;
        }
      // 以占地面积估算街区人流与同行密度，临近路口的地价、铺租也较高。
      const flow=Math.ceil(streets/5+people/4),rivals=Math.ceil(shops/15);
      const land=3+Math.min(16,Math.floor(flow/2)+rivals+Math.max(0,6-Math.floor((Math.abs(x)+Math.abs(z))/4)));
      return {flow,rivals,land};
    }
    const clear=(x,z)=>grid[key(x,z)]==null;
    return {roads,jobs:stepsTo(workplaces),goods:stepsTo(suppliers),nearby,clear};
  }

  function plan(s,model,ground){
    const a=s.privateWorks;
    const empty={ok:false,reason:'',tool:null,x:null,z:null,w:0,d:0,rotation:0,owner:'',
      cost:0,base:0,land:0,why:'',income:0};
    const fail=reason=>({...empty,reason});
    if(!a||!s.living)return fail('尚未立籍');
    const q=demand(s,model);
    empty.income=q.income;
    if(a.policy==='stop')return fail('已令民间停建');
    if(q.house<=0&&q.shop<=0)return fail((q.tenants?'现有住房足用':'暂无能承担新宅租金的住户')+
      '，'+(!s.market.open?'市集未开':!q.supply?'商铺无货可进':'商铺已足'));

    const area=ReignCity.level(s),map=streets(model,ground,area);
    let best=null,rank=-1,score=-Infinity,reserved=false,protectedLand=false,isolated=false;
    for(const road of map.roads)for(const [rotation,[dx,dz]] of directions.entries()){
      // 两种建筑均进深三格，门前正中一格须落在道路上。
      const x=road.x-dx*2,z=road.z-dz*2;
      if(Math.abs(x)>=area.x||Math.abs(z)>=area.z||!map.clear(x,z)||!map.clear(x+dx,z+dz))continue;
      for(const tool of ['house','shop']){
        if(q[tool]<=0)continue;
        const p=model.plan(tool,x,z,rotation);
        if(!p.ok||Math.abs(x)+(p.w-1)/2>area.x||Math.abs(z)+(p.d-1)/2>area.z)continue;
        if(s.frontier&&(ReignFrontier.touches(p,'inner')||ReignFrontier.touches(p,'outer'))){
          reserved=true;continue;
        }
        if(a.zones.some(r=>locked(p,r))){protectedLand=true;continue}
        if(s.tenure&&!ReignTenure.allowPrivate(s,p)){protectedLand=true;continue}
        const home=tool==='house',jobs=map.jobs[road.i],goods=map.goods[road.i];
        if(home&&jobs<0){isolated=true;continue}
        const {land,flow,rivals}=map.nearby(x,z);
        const base=Reign.costs[tool],cost=base+land;
        const rent=Math.ceil(land/4);
        const need=home?Math.ceil(q.house/8)+Math.min(3,q.waiting):q.shop;
        const fit=home?12-Math.min(20,jobs)-land/2:
          flow-rivals*3-rent+(goods<0?-6:Math.max(0,8-goods));
        // 只在能付清的方案里落实优先令。全都缺钱时，保留下一处拟址与缺额。
        const lack=cost-a.cash-q.income,priority=(lack<=0?2:0)+(a.policy===tool?1:0);
        const value=need*6+fit;
        if(priority<rank||priority===rank&&value<=score)continue;
        rank=priority;score=value;
        const owner=(x<0?'西':'东')+(z<0?'北':'南')+(home?'坊合资社':'街商号');
        const why=home?'月租 0.32 两，估有 '+q.house+' 户愿迁，沿街到做工处 '+(jobs+1)+' 格':
          '客流评分 '+flow+'，同行约 '+rivals+' 家，预估铺租每月 '+rent+' 两，'+
          (goods<0?'靠市集转货':'距货源 '+(goods+1)+' 格');
        best={...p,ok:lack<=0,reason:lack>0?'民资尚缺 '+lack+' 两':'',owner,base,land,cost,why,income:q.income};
      }
    }
    return best||fail(protectedLand?'临街空地已被锁定，可解锁或另辟街道':reserved?'临街空地需预留城防，可另辟街道':
      isolated?'街道未通往谋生处，请先接通街巷':'城界内缺少临街空地，可铺路或扩城');
  }

  function month(s,model,ground,log=noop){
    const a=s.privateWorks;
    if(!a||!s.living||s.ending||s.review||s.day%30||a.lastTurn>=s.turn)return null;
    const p=plan(s,model,ground);
    a.lastTurn=s.turn;
    a.income+=p.income;a.cash+=p.income;
    if(!p.ok||!model.apply(p)){
      a.last=p.reason||'落笔时地籍已变，本月暂缓';
      return null;
    }
    const {tool,x,z,w,d,rotation,owner,cost,land,why}=p;
    const lot={tool,x,z,w,d,rotation,owner,cost,land,why,turn:s.turn,year:s.year,day:s.day};
    a.lots.push(lot);
    if(s.tenure)ReignTenure.registerPrivate(s,lot);
    a.cash-=cost;a.spent+=cost;
    a.last=owner+'自筹 '+cost+' 两，建成'+CountyBuild.tools[tool].name+'（'+x+'，'+z+'）';
    log('民间营造 · '+a.last+'。');
    return lot;
  }

  function act(s,model,ground,id,log=noop){
    const a=s.privateWorks;
    if(!a||!s.living||s.ending||s.review||typeof id!=='string')return false;
    if(Object.hasOwn(policies,id)){
      if(a.policy===id)return false;
      a.policy=id;log('民间营造 · '+policies[id]+'。');
      return true;
    }
    const m=/^(lock|unlock):(-?\d+):(-?\d+)$/.exec(id);
    if(!m)return false;
    const x=+m[2],z=+m[3],lock=m[1]==='lock';
    const hx=ground?.bounds?.halfX??ground?.bounds?.x??68,hz=ground?.bounds?.halfZ??ground?.bounds?.z??55;
    if(Math.abs(x)>hx||Math.abs(z)>hz)return false;
    const index=a.zones.findIndex(r=>r.x===x&&r.z===z);
    if(lock===(index>=0))return false;
    if(lock)a.zones.push({x,z,w:7,d:7});else a.zones.splice(index,1);
    log('民间营造 · '+(lock?'锁定':'解锁')+'（'+x+'，'+z+'）周围七格见方街区。');
    return true;
  }
  root.ReignPrivate={init,plan,month,act};
})(globalThis);
