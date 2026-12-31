// 旧任按户立契；分工开册后按成年成员立契。步行图由地籍重建，同住者共用通勤路径。
(function(root){
  'use strict';
  const jobs=['木匠','织工','水夫','脚夫','行商','塾师','药工','窑户'];
  const policies={near:'就近优先',poor:'薄产优先',skill:'专长优先'};
  // 名称、岗位数、每月岗位津贴（分）、本行工种。其他工种也能做帮工。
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
  const family=s=>s.society?.town?.family;
  const household=(s,id)=>s.living.people.find(v=>v.id===id);
  const personal=(s,p)=>s.society.town.rows[p.house]?.people[p.mid-1];
  // 工号只用于工作簿。户主沿用数值户号，其他人用点分的字符串，不能按小数比较。
  const keyOf=(h,m)=>m.id===h.head?h.id:h.id+'.'+m.id;
  function compare(a,b){
    if(typeof a==='number'&&typeof b==='number')return a-b;
    const [x,i=0]=String(a).split('.'),[y,j=0]=String(b).split('.');
    return x-y||i-j;
  }
  function members(s,p){
    if(typeof p==='number')p=household(s,p);
    if(!p)return [];
    if(!family(s))return [p];
    if(p.house)p=household(s,p.house);
    if(!p)return [];
    const h=s.society.town.rows[p.id];
    if(!h)return s.living.people.includes(p)?[p]:[]; // 迁入当天，户籍可能先于家谱建立。
    const n=period(s),adults=h.people.filter(m=>!m.died&&n-m.born>=216);
    const head=adults.findIndex(m=>m.id===h.head);
    if(head>0)adults.unshift(adults.splice(head,1)[0]);
    // 散工按户接活。成年家人各分十四分，其余归户主，不能开一次谱就多领几份全额工钱。
    const share=Math.min(14,Math.floor((p.wage-40)/adults.length));
    return adults.map(m=>{
      const id=keyOf(h,m),primary=id===p.id,w=s.employment.workers[id];
      const job=primary?p.job:w?.job||jobs[(p.id+m.id*3)%jobs.length];
      const studying=!!root.ReignEducation.away(s,p,m.id);
      const wage=primary?p.wage-(adults.length-1)*share:share+10;
      return {...p,id,house:p.id,mid:m.id,name:m.name,job,wage,studying};
    });
  }
  function person(s,id){
    if(!Number.isInteger(id)&&typeof id!=='string')return;
    const value=String(id),p=household(s,Number(value.split('.')[0]));
    if(!p)return;
    return members(s,p).find(v=>String(v.id)===value);
  }
  function qualification(s,p){
    if(!s.education||!root.ReignEducation)return 0;
    return root.ReignEducation.bonus(s,p);
  }
  function home(p){
    const id=p.house??p.id;
    if(p.address==='old'||p.address==='waiting')return {x:(id%5-2)*7,z:(Math.floor(id/5)%5-2)*6};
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
    const w=s.employment.workers[p.id];
    if(p.mid&&w?.mid!==p.mid)return null;
    const key=w?.site;
    return key?(cache.get(s)?.byKey.get(key)||s.employment.sites.find(h=>h.key===key)):null;
  }
  function detail(s,p){
    if(family(s)&&!p.mid)p=members(s,p)[0];
    const w=p&&s.employment.workers[p.id];
    if(!p||p.mid&&(w?.mid!==p.mid||personal(s,p)?.died||root.ReignEducation.away(s,p.house,p.mid)))
      return {base:0,bonus:0,skill:0,travel:0,education:0,order:0,total:0};
    const h=job(s,p);
    const base=p.wage,bonus=h?h.bonus:-10,skill=h?.jobs.includes(w?.job||p.job)?12:0;
    const travel=h?Math.ceil(w.distance/2):0,education=qualification(s,p);
    const order=s.order<40&&(!p.mid||p.id===p.house)?30:0;
    return {base,bonus,skill,travel,education,order,total:base+bonus+skill+education-travel-order};
  }
  // 原住户对象供月末结薪与学费核价；带 mid 的工人只报本人的工资。
  function wage(s,p){
    if(!family(s)||p.mid)return detail(s,p).total;
    return members(s,p).reduce((n,a)=>n+detail(s,a).total,0);
  }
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
    h.ids.sort(compare);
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
    const previous=e.workers,individual=family(s);
    // 旧工人按真实成员搬移。若同户长辈故去，新户主只接回自己的工契和转业记录。
    e.workers={};
    e.employed=0;
    for(const resident of s.living.people)for(const p of members(s,resident)){
      let old=previous[p.id];
      if(p.mid){
        const primary=previous[p.house];
        if(primary?.mid===p.mid)old=primary;
        else if(old?.mid&&old.mid!==p.mid)old=previous[p.house+'.'+p.mid];
        if(old?.job)p.job=old.job;
        if(p.id===p.house)resident.job=p.job;
      }
      const w=e.workers[p.id]=old||{site:null,distance:0,reason:'街坊散工',rest:0,trained:0};
      if(p.mid){w.mid=p.mid;w.house=p.house;w.job=p.job}
      if(!w.site)continue;
      const h=job(s,p);
      const d=h?.open?commute(s,p,h):-1;
      if(p.studying||!h||!h.open||d<0||h.ids.length>=h.capacity){
        w.reason=p.studying?'入学停工':!h?'原工场拆除':!h.open?'停运解约':d<0?'路断或过远':'岗位缩减';
        w.site=null;w.distance=0;
        note(s,p,w.reason);
      }else{
        h.ids.push(p.id);w.distance=d;e.employed++;
      }
    }
    if(individual)for(const h of e.sites)h.ids.sort(compare);
  }
  function recruit(s,initial){
    const e=s.employment,individual=family(s);
    // 例行招工仍从户主中选人。给其他家人自行求工和亲签雇契留出岗额。
    const people=individual?s.living.people.map(p=>members(s,p)[0]).filter(p=>{
      const h=s.society.town.rows[p.house];
      return p.mid&&!p.studying&&!h.choice?.hold&&!personal(s,p).hold;
    }):s.living.people;
    let count=0;
    for(const h of e.sites){
      if(!h.open||h.capacity===h.ids.length)continue;
      const quota=initial?Math.ceil(h.capacity*.65):individual?Math.floor(h.capacity*.8):h.capacity;
      const need=quota-h.ids.length;
      if(need<=0)continue;
      const offers=[];
      for(const p of people){
        const w=e.workers[p.id];
        if(w.site||w.rest>=period(s))continue;
        // 亲办解约后若仍由玩家安排，不让下个月的例行招工立即把人招回。
        if(w.reason==='解除雇契'&&s.society?.town?.rows[p.id]?.choice?.hold)continue;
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
    if(family(s)){
      const adults=s.living.people.flatMap(p=>members(s,p)),studying=adults.filter(p=>p.studying).length;
      log('月末招工 · '+n+' 人签约，在岗 '+e.employed+' 人，散工 '+(adults.length-e.employed-studying)+' 人，就学停工 '+studying+' 人。');
    }else log('月末招工 · '+n+' 户签约，在岗 '+e.employed+' 户，散工 '+(s.living.people.length-e.employed)+' 户。');
    return true;
  }
  function offers(s,p){
    if(family(s)){
      if(!p.mid)p=members(s,p)[0];
      if(!p?.mid||s.employment.workers[p.id]?.mid!==p.mid||personal(s,p)?.died||root.ReignEducation.away(s,p.house,p.mid))return [];
    }
    const options=[];
    for(const h of s.employment.sites){
      if(!h.open||h.ids.length>=h.capacity||job(s,p)===h)continue;
      const d=commute(s,p,h);
      if(d<0)continue;
      const gain=h.bonus+(h.jobs.includes(s.employment.workers[p.id].job||p.job)?12:0)-Math.ceil(d/2);
      options.push({h,d,gain});
    }
    return options.sort((a,b)=>b.gain-a.gain||a.d-b.d);
  }
  function action(s,id){
    if(!s.employment||s.review||s.ending||typeof id!=='string')return null;
    const e=s.employment,[verb,value,arg]=id.split(':');
    if(verb==='policy'&&Object.hasOwn(policies,value)&&id==='policy:'+value&&value!==e.policy)
      return {title:policies[value],policy:value};
    const p=person(s,value);
    if(!p||p.studying)return null;
    const w=e.workers[p.id];
    if(!w||p.mid&&w.mid!==p.mid)return null;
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
      const owner=p.mid?household(s,p.house):p;
      p.job=q.trade;
      if(p.mid){
        e.workers[p.id].job=q.trade;
        if(p.id===p.house)owner.job=q.trade;
      }
      owner.money=(Math.round(owner.money*100)-30)/100;
      e.workers[p.id].trained=period(s);
      note(s,p,'转学'+q.trade+'，家中支银 0.30 两');
    }else if(q.site)hire(s,p,q.site,title);
    else {
      leave(s,p,title);
      e.workers[p.id].rest=period(s);
    }
    log((p?p.name+(p.mid?' · ':'户 · '):'招工 · ')+title+(q.trade?'为'+q.trade+'，家中支银 0.30 两':q.site?' · '+q.site.name:'')+'。');
    return title;
  }
  root.ReignEmployment={init,sync,month,act,action,offers,job,wage,detail,home,distance,policies,jobs,limit,
    members,person,commute};
})(globalThis);
