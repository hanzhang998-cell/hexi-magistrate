// 城镇住户另立一册。田户仍取田籍，县内迁居只改住址，绝不改全县户口。
(function(root){
  'use strict';
  const noop=()=>{};
  const key=h=>h.x+','+h.z;
  const fen=n=>Math.round(100*n);
  const monthKey=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const rents={low:12,normal:25,high:48};
  const policies={low:'减租',normal:'常租',high:'增租'};
  const trades={
    木匠:['workshop','mill'],织工:['workshop','guild'],水夫:['canal','river','well'],
    脚夫:['post','depot','inn'],行商:['shop','stall','bazaar'],塾师:['school','academy'],
    药工:['clinic','farm','field'],窑户:['workshop','store','granary']
  };
  const jobs=Object.keys(trades);
  const farmers=s=>s.families.length;
  const base=s=>s.market.housing+(s.city?.extraHomes||0);
  const capacity=s=>base(s)+s.living.houses.reduce((n,h)=>n+h.capacity,0);
  const price=(l,h)=>((h.private?32:rents[l.policy])+8*(h.level-1))/100;

  // 以户号编名字、职业和通常工钱。旧号不重用，来户在入籍当天带有各自的积蓄。
  function register(id){
    const name='周马曹安董赵孙许宋林高郭张方韩薛陆柳柴梁'[id%20]+
      '成福永清金茂瑞德安兴吉秀文玉景春长廷守海'[Math.floor(id/20)%20]+
      '山兰明荣松云生顺娥和昌良阿芳泉德堂春华宁'[Math.floor(id/400+id*7)%20];
    const wage=145+(id*53%158);
    return {id,name,job:jobs[id%jobs.length],wage,income:wage/100,money:(50+id*79%450)/100,
      address:'outside',reason:'',history:[]};
  }
  function expense(s){
    const dues={light:23,normal:32,heavy:43};
    return Math.round((s.price??1.64)*48)+(dues[s.tax]??32)+37;
  }
  function affords(s,p,rent){
    // 出租前核验日常口粮、赋税和余钱。积蓄最多替两个月的缺口兜底。
    const spare=fen(p.income)-expense(s);
    return spare+Math.min(12,Math.floor(fen(p.money)/2))>=fen(rent);
  }
  function context(s){
    const l=s.living;
    return {s,l,homes:new Map(l.houses.map(h=>[key(h),h])),people:new Map(l.people.map(p=>[p.id,p]))};
  }
  function remove(list,id){
    const n=list.indexOf(id);
    if(n>=0)list.splice(n,1);
  }
  function move(ctx,p,to,reason){
    const {s,l,homes}=ctx,from=p.address;
    if(from===to)return;
    const row={year:s.year,day:s.day,from,to,reason,id:p.id,name:p.name};
    if(from==='old')l.old--;
    else if(from==='waiting')remove(l.waiting,p.id);
    else if(homes.has(from)){
      const h=homes.get(from);
      remove(h.ids,p.id);
      h.last=row;
    }
    if(to==='old')l.old++;
    else if(to==='waiting')l.waiting.push(p.id);
    else if(to!=='outside')homes.get(to).ids.push(p.id);
    p.address=to;
    p.reason=reason;
    p.history.push(row);
    l.moves.push(row);
    if(l.moves.length>80)l.moves.shift();
  }

  // 从院墙四边沿街和空地步行。遇河渠、围墙或别家院落止步，不隔墙计算工场和服务。
  function surroundings(h,model,ground){
    const nearby=new Set(),seen=new Set(),queue=[];
    h.road=false;
    function step(dx,dz,d){
      if(Math.abs(dx)<=1&&Math.abs(dz)<=1)return;
      const k=dx*20+dz;
      if(seen.has(k))return;
      seen.add(k);
      const x=h.x+dx,z=h.z+dz;
      const kind=model.at?.(x,z)?.tool||ground(x,z);
      const street=kind==='road'||kind==='bridge'||kind==='gate';
      if(kind)nearby.add(kind);
      if(street&&d===1)h.road=true;
      if(d<5&&(!kind||street))queue.push([dx,dz,d+1]);
    }
    for(let i=-1;i<=1;i++){
      step(i,2,1);step(i,-2,1);step(2,i,1);step(-2,i,1);
    }
    for(const [x,z,d] of queue){
      step(x-1,z,d);step(x+1,z,d);step(x,z-1,d);step(x,z+1,d);
    }
    h.jobs=jobs.filter(job=>trades[job].some(kind=>nearby.has(kind)));
    h.services=['clinic','school','well'].filter(k=>nearby.has(k)).length;
  }
  function fit(h,p){
    // 同工种会优先靠近活计。原坊里的亲友分布在四隅，远迁也要权衡脚程。
    const dx=(p.id%5-2)*7,dz=(Math.floor(p.id/5)%5-2)*6;
    const walk=Math.abs(dx-h.x)+Math.abs(dz-h.z);
    return 37+(h.jobs.includes(p.job)?32:0)+(h.road?16:0)+(h.shade?6:0)+
      h.services*4+h.level*3-fen(h.rent)-Math.floor(walk/3)-h.ids.length;
  }
  function best(l,s,p){
    let target=null,score=-Infinity;
    for(const h of l.houses){
      if(h.ids.length>=h.capacity||key(h)===p.address||!affords(s,p,h.rent))continue;
      const value=fit(h,p);
      if(value>score){score=value;target=h}
    }
    return target;
  }
  function tenant(s,h,voluntary){
    const l=s.living;
    let choice=null,score=voluntary?0:-Infinity;
    for(const p of l.people){
      if((p.address!=='old'&&p.address!=='waiting')||!affords(s,p,h.rent))continue;
      const value=fit(h,p)+(p.address==='waiting'?500:0);
      if(value>score){choice=p;score=value}
    }
    return choice;
  }
  function admit(ctx,h,limit){
    for(let i=0;i<limit&&h.ids.length<h.capacity;i++){
      const p=tenant(ctx.s,h,true);
      if(!p)break;
      move(ctx,p,key(h),p.address==='waiting'?'迁入空宅':h.jobs.includes(p.job)?'就近做工':'择邻入住');
    }
  }
  function rehouse(ctx,p,reason){
    const {s,l}=ctx;
    const h=best(l,s,p);
    move(ctx,p,h?key(h):l.old<l.base?'old':'waiting',reason);
  }
  // 住满一季，才考虑为生计换宅。每月只办一笔自迁，避免新街开张后整坊对调。
  function relocate(ctx){
    const {s,l,homes}=ctx;
    if(!l.houses.some(h=>h.ids.length<h.capacity))return;
    for(const p of l.people){
      const old=homes.get(p.address);
      if(!old||monthKey(s)-monthKey(p.history.at(-1))<3)continue;
      const h=best(l,s,p);
      if(!h||fit(h,p)-fit(old,p)<22)continue;
      const closer=h.jobs.includes(p.job)&&!old.jobs.includes(p.job);
      if(!closer&&h.rent>=old.rent)continue;
      move(ctx,p,key(h),closer?'改迁工场附近':'改租低价宅');
      break;
    }
  }
  function resettle(ctx){
    for(const id of [...ctx.l.waiting])rehouse(ctx,ctx.people.get(id),'空位安置');
  }
  function init(s,model,ground){
    if(s.living)return;
    const count=farmers(s);
    s.living={people:[],houses:[],waiting:[],moves:[],old:count,base:base(s),nextId:count+1,
      policy:'normal',publicRent:0,privateRent:0,publicTotal:0,privateTotal:0,publicFen:0,privateFen:0,lastMonth:0};
    const l=s.living;
    for(let i=count;i<s.homes;i++){
      const p=register(l.nextId++);
      p.address=l.old<l.base?'old':'waiting';
      if(p.address==='old')l.old++;else l.waiting.push(p.id);
      p.reason='到任立籍';
      l.people.push(p);
    }
    sync(s,model,ground);
  }
  function sync(s,model,ground=()=>null,log=noop,cause=''){
    if(!s.living)return init(s,model,ground);
    const ctx=context(s),{l,homes,people}=ctx;
    const marks=s.frontier?FrontierMap.marks(s.frontier):null;
    const lots=new Map((s.privateWorks?.lots||[]).filter(p=>p.tool==='house').map(p=>[key(p),p]));
    const fresh=[],current=[];
    l.base=base(s);
    for(const item of model.items()){
      if(item.tool!=='house')continue;
      const addr=key(item),lot=lots.get(addr);
      let h=homes.get(addr);
      if(!h){
        h={x:item.x,z:item.z,level:1,ids:[],last:null,paid:0};
        fresh.push(h);
        homes.set(addr,h);
      }
      h.private=!!lot;
      h.owner=lot?.owner||'县衙';
      h.shade=!!marks&&ReignFrontier.nearby(marks,item);
      h.capacity=[0,8,12,18][h.level]+(h.shade?2:0);
      h.rent=price(l,h);
      surroundings(h,model,ground);
      current.push(h);
    }
    l.houses=current;

    // 人口从上游增减。先注销外迁户，空出的床位再给拆迁、失去林荫或新来的住户。
    const delta=s.homes-farmers(s)-l.people.length;
    if(delta<0){
      const priority=p=>p.address==='waiting'?0:p.address==='old'?1:2;
      const leaving=l.people.slice().sort((a,b)=>priority(a)-priority(b)||a.money-b.money||b.id-a.id);
      for(const p of leaving.slice(0,-delta)){
        move(ctx,p,'outside',cause||'举家迁出');
        people.delete(p.id);
      }
      l.people=l.people.filter(p=>people.has(p.id));
    }
    const retained=new Set(current);
    let displaced=0;
    for(const h of homes.values()){
      const kept=retained.has(h);
      const excess=h.ids.slice(kept?h.capacity:0);
      for(const id of excess){
        rehouse(ctx,people.get(id),kept?'宅院减容':'原宅拆迁');
        displaced++;
      }
    }
    for(let i=0;i<delta;i++){
      const p=register(l.nextId++);
      l.people.push(p);
      people.set(p.id,p);
      const h=best(l,s,p);
      const address=h&&(l.old>=l.base||fit(h,p)>0)?key(h):l.old<l.base?'old':'waiting';
      move(ctx,p,address,cause||'外乡迁入');
    }
    if(l.old>l.base){
      for(const p of l.people){
        if(l.old<=l.base)break;
        if(p.address==='old')rehouse(ctx,p,'老坊满员');
      }
    }
    resettle(ctx);
    // 只在新宅竣工时引入首批住户。重复对账、改租或手动迁出都不会自动补满。
    for(const h of fresh)admit(ctx,h,2);
    if(fresh.length&&l.old<l.base)resettle(ctx);
    if(displaced)log('宅院变更，另行安置 '+displaced+' 户。当前待安置 '+l.waiting.length+' 户。');
  }

  function deposit(s,kind,amount){
    const l=s.living,total=l[kind+'Fen']+amount;
    const whole=Math.floor(total/100);
    l[kind+'Fen']=total%100;
    l[kind+'Rent']=whole;
    l[kind+'Total']+=whole;
    if(!whole)return;
    if(kind==='public'){
      s.money+=whole;
      s.finance.revenue+=whole;
      s.finance.monthRevenue+=whole;
      s.finance.rentRevenue=(s.finance.rentRevenue||0)+whole;
    }else{
      s.privateWorks.cash+=whole;
      s.privateWorks.rent+=whole;
    }
  }
  function month(s,model,ground,log=noop){
    if(s.day%30!==0||s.ending||s.living.lastMonth>=monthKey(s))return false;
    const ctx=context(s),{l,homes}=ctx;
    l.lastMonth=monthKey(s);
    for(const h of l.houses)h.paid=0;
    let official=0,privatePay=0;
    const costs=expense(s);
    for(const p of l.people){
      const h=homes.get(p.address);
      const wages=s.employment?ReignEmployment.wage(s,p)-ReignEducation.deduction(s,p):
        p.wage+(h?.jobs.includes(p.job)?14:0)-(s.order<40?30:0);
      p.income=wages/100;
      let cash=Math.max(0,fen(p.money)+wages-costs);
      if(h){
        const due=fen(h.rent);
        if(cash>=due){
          cash-=due;
          h.paid=(fen(h.paid)+due)/100;
          if(h.private)privatePay+=due;else official+=due;
        }else{
          p.money=cash/100;
          rehouse(ctx,p,'无力续租');
        }
      }
      p.money=cash/100;
    }
    deposit(s,'public',official);
    deposit(s,'private',privatePay);
    // 结租之后再签下月新约。高租少有人应租，低租可加快安置。
    resettle(ctx);
    relocate(ctx);
    for(const h of l.houses)admit(ctx,h,h.rent<=.20?3:h.rent>=.48?1:2);
    if(l.old<l.base)resettle(ctx);
    if(l.houses.length)log('月末收租，官宅入库 '+l.publicRent+' 两，民宅归业主 '+l.privateRent+' 两。待安置 '+l.waiting.length+' 户。');
    return true;
  }

  // 预览和落笔共用同一次规则判定。命令只保存住户号和地籍格心，不接受外部传入租价。
  function order(s,id){
    if(!s.living||s.review||s.ending||typeof id!=='string')return {error:'当前不能办理'};
    const l=s.living,[verb,a]=id.split(':');
    if(verb==='rent'&&Object.hasOwn(rents,a)&&id==='rent:'+a)
      return l.policy===a?{error:'已按此例收租'}:{title:policies[a],policy:a};
    const person=l.people.find(p=>String(p.id)===a);
    if(verb==='return'&&person&&id==='return:'+a){
      if(person.address==='old')return {error:'已居老坊'};
      if(l.old>=l.base)return {error:'老坊已满'};
      return {title:'迁回老坊',person,to:'old'};
    }
    const settle=verb==='settle';
    const h=l.houses.find(item=>id===(settle?'settle:':'move:'+a+':')+item.x+':'+item.z);
    if(!h||(!settle&&(verb!=='move'||!person)))return {error:'请核对户号与宅址'};
    if(h.ids.length>=h.capacity)return {error:'此宅已满'};
    const p=settle?tenant(s,h,false):person;
    if(!p)return {error:'暂无能承担此租的待安置户或老坊住户'};
    if(p.address===key(h))return {error:'已住在此宅'};
    if(!affords(s,p,h.rent))return {error:'此户难以支付月租'};
    return {title:settle?'安置入住':'指名迁居',person:p,to:key(h)};
  }
  const reason=(s,id)=>order(s,id).error||'';
  function act(s,model,ground,id,log=noop){
    const q=order(s,id);
    if(q.error)return false;
    if(q.policy){
      s.living.policy=q.policy;
      for(const h of s.living.houses)h.rent=price(s.living,h);
      log('官宅改行'+q.title+'，下次结租生效。');
    }else{
      move(context(s),q.person,q.to,q.title);
      log(q.person.name+'户 · '+q.title+'。');
    }
    return q.title;
  }
  root.ReignHomes={init,sync,month,act,reason,capacity,affords,expense};
})(globalThis);
