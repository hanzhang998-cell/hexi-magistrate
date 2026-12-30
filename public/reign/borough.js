// 县衙只管官产、招徕与改建。民资和租户选择各自结算，三方共享同一张地籍。
(function(root){
  'use strict';
  const levels=[null,{name:'灰瓦民居',capacity:8},{name:'合院',capacity:12,cost:48,days:5},
    {name:'楼院',capacity:18,cost:86,days:9}];
  const at=(items,x,z)=>items?.find(v=>v.x===x&&v.z===z);
  const house=(s,x,z)=>at(s.living?.houses,x,z);
  const lot=(s,x,z)=>at(s.privateWorks?.lots,x,z);
  const coord=(x,z)=>(x<0?'西':'东')+Math.abs(x)+' · '+(z<0?'北':'南')+Math.abs(z);
  function cannotErase(s,x,z){
    if(lot(s,x,z))return '民产受契约保护，请在户籍中先议价收购';
    const p=s.borough?.project;
    return p&&p.x===x&&p.z===z?'宅院改建中，暂不能拆除':'';
  }
  function upgrade(s,h){
    const next=levels[h.level+1];
    if(!next)return null;
    const reason=h.private?'先收购民宅再改建':s.borough.project?'工匠正在改建另一座宅院':
      !h.ids.length?'需先安置一户':h.level===2&&s.city.tier<1?'需先扩至县城':
      h.level===2&&!s.buildings.well?'需自建一口水井':s.money<next.cost?'库银不足':'';
    return {...next,reason};
  }
  const price=lot=>Math.ceil(lot.cost*1.2);
  function invite(s){
    const b=s.borough,n=Math.min(6,3+s.buildings.shop+s.buildings.workshop,
      Math.max(0,ReignEconomy.capacity(s)-s.homes));
    const reason=b.lastCall===Math.ceil(s.turn/30)?'本月已经招徕':!n?'没有空余住房':
      s.order<38||s.trust<38?'治安与民心均需达到 38':s.money<n*4||s.grain<n*2?'库银或官粮不足':'';
    return {n,silver:n*4,grain:n*2,reason};
  }
  function open(s,model,ground,log){
    if(s.living)return false;
    ReignPrivate.init(s);
    ReignHomes.init(s,model,ground);
    s.borough={project:null,lastCall:0,arrival:0,departure:0,monthIn:0,monthOut:0,
      arrived:0,left:0,lastMonth:0,revision:0};
    log('立籍 · 登记 '+s.families.length+' 户田农及 '+s.living.people.length+' 户居民。民间可自筹银两沿街营造。');
    return '立籍';
  }
  // 每笔变动分别入册，防止同日迁出和招徕相抵后丢失户主身份。
  function reconcile(s,model,ground,log,reason){
    const change=s.homes-s.families.length-s.living.people.length,b=s.borough;
    if(change>0){b.arrival+=change;b.arrived+=change}
    if(change<0){b.departure-=change;b.left-=change}
    ReignHomes.sync(s,model,ground,log,reason);
    b.revision++;
  }
  function act(s,model,ground,id,log){
    if(s.ending||s.review||typeof id!=='string')return false;
    if(id==='register')return open(s,model,ground,log);
    if(!s.living)return false;
    const b=s.borough;
    if(id==='invite'){
      const q=invite(s);
      if(q.reason)return false;
      s.homes+=q.n;s.money-=q.silver;s.grain-=q.grain;b.lastCall=Math.ceil(s.turn/30);
      reconcile(s,model,ground,log,'县衙张榜招徕');
      log('招徕 '+q.n+' 户，支银 '+q.silver+' 两、粮 '+q.grain+' 石。');
      return '张榜招徕';
    }
    if(id.startsWith('works:')){
      if(!ReignPrivate.act(s,model,ground,id.slice(6),log))return false;
      return '民间营造';
    }
    const match=/^(upgrade|buy):(-?\d+):(-?\d+)$/.exec(id);
    if(!match){
      const label=ReignHomes.act(s,model,ground,id,log);
      if(label)b.revision++;
      return label;
    }
    const x=+match[2],z=+match[3];
    if(match[1]==='buy'){
      const l=lot(s,x,z);
      if(!l||s.money<price(l))return false;
      const cost=price(l),a=s.privateWorks;
      if(s.tenure){
        if(!ReignTenure.buy(s,l,cost,log))return false;
      }else{s.money-=cost;a.cash+=cost;a.sales+=cost}
      a.lots.splice(a.lots.indexOf(l),1);
      reconcile(s,model,ground,log);
      log('收购 · '+l.owner+'的'+CountyBuild.tools[l.tool].name+'转为官产，支银 '+cost+' 两，原址保留。');
      return '收购民产';
    }
    const h=house(s,x,z),q=h&&upgrade(s,h);
    if(!q||q.reason)return false;
    s.money-=q.cost;
    b.project={x,z,level:h.level+1,finish:s.turn+q.days-1};
    log(coord(x,z)+' 改建'+q.name+'，支银 '+q.cost+' 两，工期 '+q.days+' 日。');
    return '宅院改建';
  }
  function daily(s,model,ground,log,census){
    const b=s.borough,p=b.project;
    const finished=p&&s.turn>=p.finish;
    if(finished){
      const h=house(s,p.x,p.z);
      h.level=p.level;
      b.project=null;
      reconcile(s,model,ground,log);
      log(coord(h.x,h.z)+' '+levels[h.level].name+'落成，可住 '+h.capacity+' 户。');
    }
    if(s.day%30===0&&b.lastMonth!==s.turn){
      b.lastMonth=s.turn;
      ReignHomes.month(s,model,ground,log);
      const l=ReignPrivate.month(s,model,ground,log);
      if(l){census();reconcile(s,model,ground,log)}
      b.monthIn=b.arrival;b.monthOut=b.departure;b.arrival=b.departure=0;
      b.revision++;
      log('户籍月报 · 迁入 '+b.monthIn+' 户，迁出 '+b.monthOut+' 户。'+
        (l?l.owner+'新建'+CountyBuild.tools[l.tool].name+'一座。':'')+'按 H 查阅。');
    }
    return !!finished;
  }
  function decorate(s,items){
    if(!s?.living)return items;
    return items.map(item=>{
      if(item.tool==='house'){
        const h=house(s,item.x,item.z);
        if(h)return {...item,level:h.level,occupied:h.ids.length,private:h.private};
      }else if(item.tool==='shop'&&lot(s,item.x,item.z))return {...item,private:true};
      return item;
    });
  }
  root.ReignBorough={levels,coord,house,lot,price,upgrade,cannotErase,invite,act,reconcile,daily,decorate};
})(globalThis);
