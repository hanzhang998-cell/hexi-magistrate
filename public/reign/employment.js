// 一户一份主要雇契。按住址缓存短程步行图，存档重放时从地籍重建，不在存档写路径。
(function(root){
  'use strict';
  const jobs=['木匠','织工','水夫','脚夫','行商','塾师','药工','窑户'];
  const policies={near:'就近优先',poor:'薄产优先',skill:'专长优先'};
  // 名称、可雇户数、每月岗位津贴（分）、本行工种。其他工种也能做帮工。
  const places={
    shop:['商铺',5,30,'行商 织工 脚夫'],stall:['布摊',3,23,'织工 行商'],
    inn:['客栈',10,30,'脚夫 水夫'],mill:['水磨',8,34,'木匠 水夫'],
    store:['仓场',8,25,'窑户 脚夫'],temple:['寺院',5,23,'木匠 塾师 药工'],
    yamen:['衙署',8,33,'塾师 脚夫'],camp:['军营',10,32,'脚夫 木匠 药工'],
    farm:['农庄',3,22,'药工 水夫'],well:['井台',2,22,'水夫'],
    workshop:['工坊',12,40,'木匠 窑户 织工'],clinic:['医馆',5,39,'药工'],
    school:['乡学',5,38,'塾师'],watch:['鼓楼',3,28,'木匠 脚夫'],
    granary:['义仓',6,26,'窑户 脚夫'],post:['驿站',7,31,'脚夫 水夫'],
    guild:['行会馆',9,35,'行商 织工'],bazaar:['西域大市',15,39,'行商 脚夫 织工'],
    academy:['州学',8,43,'塾师'],depot:['转运仓',10,36,'窑户 脚夫'],
    court:['府衙',10,39,'塾师 木匠'],inspect:['巡察院',6,36,'塾师 脚夫'],
    customs:['互市关',9,37,'行商 脚夫'],fort:['军堡',12,38,'木匠 药工 窑户']
  };
  const noop=()=>{};
  const cache=new WeakMap();
  const limit=48;
  const makeGrid=ground=>{
    const bx=ground?.bounds?.halfX??ground?.bounds?.x??68;
    const bz=ground?.bounds?.halfZ??ground?.bounds?.z??55;
    const stride=bx*2+3,size=stride*(bz*2+3),steps=[-1,1,-stride,stride];
    const tile=(x,z)=>(z+bz+1)*stride+x+bx+1;
    const inside=(x,z)=>Math.abs(x)<=bx&&Math.abs(z)<=bz;
    return {bx,bz,stride,size,steps,tile,inside};
  };
  const at=(x,z)=>x+','+z;
  const period=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const qualification=(s,p)=>s.education&&root.ReignEducation?root.ReignEducation.bonus(s,p):0;
  function home(p){
    if(p.address==='old'||p.address==='waiting')return {x:(p.id%5-2)*7,z:(Math.floor(p.id/5)%5-2)*6};
    const [x,z]=p.address.split(',').map(Number);
    return {x,z};
  }
  function cost(kind){
    if(!kind||kind==='field'||kind==='pasture'||kind==='tree')return 2;
    return kind==='road'||kind==='bridge'||kind==='gate'?1:0;
  }
  function site(tool,x,z,built,n=1){
    const [name,seats,bonus,work]=places[tool];
    return {key:at(x,z),x,z,tool,built,name:!built&&tool==='shop'?'旧市商铺':name,
      capacity:seats*n,bonus,jobs:work.split(' '),ids:[],open:true};
  }
  function perimeter(x,z,w,d,g){
    const edge=[];
    const left=x-(w-1)/2,top=z-(d-1)/2;
    for(let i=left;i<left+w;i++)edge.push(g.tile(i,top-1),g.tile(i,top+d));
    for(let j=top;j<top+d;j++)edge.push(g.tile(left-1,j),g.tile(left+w,j));
    return edge;
  }

  // 郊野和旧城只提供格心地类。连片场所按院落登记，旧市连铺按街段合并。
  function terrain(ground,g){
    const grid=new Uint8Array(g.size),kinds=[],fixed=[],edges=new Map();
    for(let z=-g.bz;z<=g.bz;z++)for(let x=-g.bx;x<=g.bx;x++){
      const kind=ground(x,z),i=g.tile(x,z);
      grid[i]=cost(kind);
      if(Object.hasOwn(places,kind))kinds[i]=kind;
    }
    for(let i=0;i<kinds.length;i++){
      const kind=kinds[i];
      if(!kind)continue;
      const area=[i];
      kinds[i]=null;
      for(const cell of area){
        for(const d of g.steps)if(kinds[cell+d]===kind){
          kinds[cell+d]=null;
          area.push(cell+d);
        }
      }
      const middle=area[Math.floor(area.length/2)],x=middle%g.stride-(g.bx+1),z=Math.floor(middle/g.stride)-(g.bz+1);
      const n=kind==='shop'?Math.min(5,Math.ceil(area.length/24)):1;
      const h=site(kind,x,z,false,n);
      fixed.push(h);
      edges.set(h.key,[...new Set(area.flatMap(cell=>g.steps.map(d=>cell+d)))]);
    }
    return {grid,fixed,edges};
  }
  function layout(s,model,ground){
    let data=cache.get(s);
    const f=s.frontier,m=s.map;
    const stamp=(f?[f.site,f.seed,f.ring,f.stage,f.cleared.length].join('/'):'')+(m?'|v3/'+m.biome+'/'+m.size+'/'+m.seed:'');
    if(!data||data.stamp!==stamp||data.ground!==ground){
      const g=makeGrid(ground);
      data={stamp,ground,g,base:terrain(ground,g)};
      cache.set(s,data);
    }
    const items=model.items();
    if(data.items&&items.length===data.items.length&&items.every((p,i)=>p===data.items[i]))return data;
    data.items=items;
    data.paths=new Map();
    data.grid=data.base.grid.slice();
    data.edges=new Map(data.base.edges);
    data.sites=data.base.fixed.slice();
    for(const item of items){
      const {x,z,w,d,tool}=item;
      for(let j=z-(d-1)/2;j<=z+(d-1)/2;j++)
        for(let i=x-(w-1)/2;i<=x+(w-1)/2;i++)data.grid[data.g.tile(i,j)]=cost(tool);
      if(!Object.hasOwn(places,tool))continue;
      const h=site(tool,x,z,true);
      data.sites.push(h);
      data.edges.set(h.key,perimeter(x,z,w,d,data.g));
    }
    return data;
  }

  // 老坊只有分区，取最近的落脚点。新宅从四边起步，封死的院落不能隔墙应募。
  function route(data,p){
    const old=p.address==='old'||p.address==='waiting';
    const {x,z}=home(p),key=(old?'old:':'')+at(x,z);
    const memo=data.paths.get(key);
    if(memo)return memo;
    const g=data.g,times=new Uint8Array(g.size).fill(255),buckets=Array.from({length:limit+1},()=>[]);
    const add=(i,n)=>{
      if(data.grid[i]&&n<=limit&&times[i]>n){
        times[i]=n;
        buckets[n].push(i);
      }
    };
    if(old){
      for(let r=0;r<=8&&!buckets[0].length;r++){
        for(let dx=-r;dx<=r&&!buckets[0].length;dx++){
          const dz=r-Math.abs(dx);
          add(g.tile(x+dx,z+dz),0);
          if(!buckets[0].length)add(g.tile(x+dx,z-dz),0);
        }
      }
    }else{
      for(const i of perimeter(x,z,3,3,g))add(i,data.grid[i]);
    }
    for(let n=0;n<limit;n++)for(const i of buckets[n]){
      if(times[i]!==n)continue;
      for(const d of g.steps)add(i+d,n+data.grid[i+d]);
    }
    const result={times,distances:new Map()};
    data.paths.set(key,result);
    return result;
  }
  function walk(data,p,edge,k){
    const paths=route(data,p);
    if(paths.distances.has(k))return paths.distances.get(k);
    let n=255;
    for(const i of edge)if(paths.times[i]<n)n=paths.times[i];
    const distance=n===255?-1:n;
    paths.distances.set(k,distance);
    return distance;
  }
  function distance(s,p,x,z,w=1,d=1){
    const data=cache.get(s);
    if(!data||!data.g.inside(x,z))return -1;
    const k=at(x,z)+'/'+w+'/'+d;
    return walk(data,p,perimeter(x,z,w,d,data.g),k);
  }
  function commute(s,p,h){
    const data=cache.get(s);
    return walk(data,p,data.edges.get(h.key),h.key);
  }
  function note(s,p,text){
    const list=s.employment.events;
    list.push({year:s.year,day:s.day,id:p.id,name:p.name,text});
    if(list.length>60)list.shift();
  }
  function job(s,p){
    const key=s.employment.workers[p.id]?.site;
    return key?(cache.get(s)?.byKey.get(key)||s.employment.sites.find(h=>h.key===key)):null;
  }
  function detail(s,p){
    const h=job(s,p),w=s.employment.workers[p.id];
    const base=p.wage,bonus=h?h.bonus:-10,skill=h?.jobs.includes(p.job)?12:0;
    const travel=h?Math.ceil(w.distance/2):0,education=qualification(s,p),order=s.order<40?30:0;
    return {base,bonus,skill,travel,education,order,total:base+bonus+skill+education-travel-order};
  }
  const wage=(s,p)=>detail(s,p).total;
  function leave(s,p,reason){
    const e=s.employment,w=e.workers[p.id],h=job(s,p);
    if(h)h.ids=h.ids.filter(n=>n!==p.id);
    w.site=null;w.distance=0;w.reason=reason;
    e.employed--;
    note(s,p,reason);
  }
  function hire(s,p,h,reason){
    const e=s.employment,w=e.workers[p.id];
    if(w.site)leave(s,p,'转工解约');
    w.site=h.key;
    w.distance=commute(s,p,h);
    w.reason=reason;
    h.ids.push(p.id);
    h.ids.sort((a,b)=>a-b);
    e.employed++;
    note(s,p,reason+' · '+h.name+'（'+h.key+'）');
  }
  function sync(s,model,ground){
    if(!s.employment)return;
    const e=s.employment,data=layout(s,model,ground);
    const active=s.market.services?.byKind||{};
    const counts={};
    e.sites=data.sites.map(h=>{
      const managed=h.built&&Object.hasOwn(ReignEconomy.facilities,h.tool);
      const trading=['shop','bazaar','stall'].includes(h.tool);
      const n=counts[h.tool]=(counts[h.tool]||0)+(h.built?1:0);
      const open=(!managed||n<=(active[h.tool]||0))&&(!trading||s.market.open!==false);
      return {...h,open,ids:[]};
    });
    data.byKey=new Map(e.sites.map(h=>[h.key,h]));
    e.slots=e.sites.reduce((n,h)=>n+(h.open?h.capacity:0),0);
    const previous=e.workers;
    e.workers={};
    e.employed=0;
    for(const p of s.living.people){
      const w=e.workers[p.id]=previous[p.id]||{site:null,distance:0,reason:'街坊散工',rest:0,trained:0};
      if(!w.site)continue;
      const h=job(s,p);
      const d=h?.open?commute(s,p,h):-1;
      if(!h||!h.open||d<0||h.ids.length>=h.capacity){
        w.reason=!h?'原工场拆除':!h.open?'停运解约':d<0?'路断或过远':'岗位缩减';
        w.site=null;w.distance=0;
        note(s,p,w.reason);
      }else{
        h.ids.push(p.id);w.distance=d;e.employed++;
      }
    }
  }
  function recruit(s,initial){
    const e=s.employment,people=s.living.people;
    let count=0;
    for(const h of e.sites){
      if(!h.open||h.capacity===h.ids.length)continue;
      const need=(initial?Math.ceil(h.capacity*.65):h.capacity)-h.ids.length;
      const offers=[];
      for(const p of people){
        const w=e.workers[p.id];
        if(w.site||w.rest>=period(s))continue;
        const d=commute(s,p,h);
        if(d<0)continue;
        const fit=h.jobs.includes(p.job)?1:0;
        const priority=e.policy==='near'?-d*5+fit*4:e.policy==='poor'?-Math.round(p.money*100):fit*300+qualification(s,p)*2+p.wage;
        offers.push({p,d,priority});
      }
      offers.sort((a,b)=>b.priority-a.priority||a.d-b.d||a.p.id-b.p.id);
      for(const {p} of offers.slice(0,need)){
        hire(s,p,h,initial?'立契':'月末招工');
        count++;
      }
    }
    return count;
  }
  function init(s,model,ground){
    if(!s.living||s.employment)return;
    s.employment={sites:[],workers:{},policy:'near',employed:0,slots:0,lastMonth:0,events:[]};
    sync(s,model,ground);
    recruit(s,true);
  }
  function month(s,model,ground,log=noop){
    const e=s.employment;
    if(!e||s.day%30||s.review||s.ending||e.lastMonth>=period(s))return false;
    e.lastMonth=period(s);
    sync(s,model,ground);
    const n=recruit(s,false);
    log('月末招工 · '+n+' 户签约，在岗 '+e.employed+' 户，散工 '+(s.living.people.length-e.employed)+' 户。');
    return true;
  }
  function offers(s,p){
    const options=[];
    for(const h of s.employment.sites){
      if(!h.open||h.ids.length>=h.capacity||job(s,p)===h)continue;
      const d=commute(s,p,h);
      if(d<0)continue;
      const gain=h.bonus+(h.jobs.includes(p.job)?12:0)-Math.ceil(d/2);
      options.push({h,d,gain});
    }
    return options.sort((a,b)=>b.gain-a.gain||a.d-b.d);
  }
  function action(s,id){
    if(!s.employment||s.review||s.ending||typeof id!=='string')return null;
    const e=s.employment,[verb,value,arg]=id.split(':');
    if(verb==='policy'&&Object.hasOwn(policies,value)&&id==='policy:'+value&&value!==e.policy)
      return {title:policies[value],policy:value};
    const p=s.living.people.find(p=>String(p.id)===value);
    if(!p)return null;
    const w=e.workers[p.id];
    if(id==='quit:'+p.id&&w.site)return {title:'解除雇契',p};
    if(id==='train:'+p.id+':'+arg&&jobs.includes(arg)&&p.job!==arg&&w.trained!==period(s)&&p.money>=.3)
      return {title:'转业学艺',p,trade:arg};
    if(verb==='find'||verb==='hire'){
      const list=offers(s,p);
      const offer=verb==='find'&&!w.site&&id==='find:'+p.id?list[0]:
        list.find(o=>id==='hire:'+p.id+':'+o.h.x+':'+o.h.z);
      if(offer)return {title:w.site?'转签雇契':'签订雇契',p,site:offer.h};
    }
    return null;
  }
  function act(s,model,ground,id,log=noop){
    const q=action(s,id);
    if(!q)return false;
    const {p,title}=q,e=s.employment;
    if(q.policy)e.policy=q.policy;
    else if(q.trade){
      p.job=q.trade;
      p.money=(Math.round(p.money*100)-30)/100;
      e.workers[p.id].trained=period(s);
      note(s,p,'转学'+q.trade+'，家中支银 0.30 两');
    }else if(q.site)hire(s,p,q.site,title);
    else {
      leave(s,p,title);
      e.workers[p.id].rest=period(s);
    }
    log((p?p.name+'户 · ':'招工 · ')+title+(q.trade?'为'+q.trade+'，家中支银 0.30 两':q.site?' · '+q.site.name:'')+'。');
    return title;
  }
  root.ReignEmployment={init,sync,month,act,action,offers,job,wage,detail,home,distance,policies,jobs,limit};
})(globalThis);
