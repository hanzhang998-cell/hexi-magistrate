// 立契的日期写进政令。过往没有启用时，民产、工钱和租约仍按旧制结算。
(function(root){
  'use strict';
  function sync(s,model,ground){
    // 迁入当日先按原户籍登记成员，再逐人核对雇契。
    if(s.society?.town?.family){
      ReignEducation.sync(s,model,ground);
      ReignEmployment.sync(s,model,ground);
      return;
    }
    ReignEmployment.sync(s,model,ground);
    ReignEducation.sync(s,model,ground);
  }
  function open(s,model,ground,log){
    if(s.tenure||s.ending||s.review)return false;
    if(!s.living)ReignBorough.act(s,model,ground,'register',log);
    ReignTenure.init(s,model,ground);
    ReignEmployment.init(s,model,ground);
    ReignEducation.init(s,model,ground);
    s.civic={opened:s.turn,relief:[],paid:0};
    sync(s,model,ground);
    log('立契 · 登记现有地业、差事与适学子弟。今后营造按占地核价，工钱与学费按月结算。');
    return '立契';
  }
  function month(s,model,ground,log){
    // 经济模块已决定本月运行的设施和迁入迁出，学费先入账，随后再由住户支付租金。
    if(s.society?.town?.family)ReignEducation.sync(s,model,ground);
    ReignEmployment.month(s,model,ground,log);
    ReignEducation.month(s,model,ground,log);
  }
  function parcel(x,z,size,bounds){
    if(!Number.isInteger(x)||!Number.isInteger(z)||![1,3,5].includes(size))return null;
    const r=(size-1)/2,hx=bounds?.halfX??bounds?.x??68,hz=bounds?.halfZ??bounds?.z??55;
    if(Math.abs(x)+r>hx||Math.abs(z)+r>hz)return null;
    const cells=[];
    for(let i=z-r;i<=z+r;i++)for(let j=x-r;j<=x+r;j++)cells.push({x:j,z:i});
    return cells;
  }
  function action(s,model,ground,subject,id,log){
    if(typeof id!=='string'||id.length>100||s.review||s.ending)return false;
    if(subject==='civic')return id==='open'&&open(s,model,ground,log);
    if(!s.tenure)return false;
    if(subject==='employment')return ReignEmployment.act(s,model,ground,id,log);
    if(subject==='education')return ReignEducation.act(s,model,ground,id,log);
    const found=/^(fair|talk|swap|force|agent):(-?\d+):(-?\d+):([135])$/.exec(id);
    if(subject!=='land'||!found)return false;
    const [,method,x,z,n]=found,plans=parcel(+x,+z,+n,s.map?.bounds);
    if(!plans)return false;
    const q=ReignTenure.quote(s,plans,method);
    if(!q.ok||q.cost>s.money||!q.changes.length)return false;
    return ReignTenure.apply(s,plans,method,log)&&'征地 · '+ReignTenure.methods[method];
  }
  // 拆屋补助归原住户。产权收购与安置是两笔款，拆空宅不再发钱。
  function tenants(s,items){
    const ids=new Set();
    for(const p of items)for(const id of ReignBorough.house(s,p.x,p.z)?.ids||[])ids.add(id);
    return s.living.people.filter(p=>ids.has(p.id));
  }
  function quote(s,items,method){
    if(items[0].tool==='erase'){
      const residents=tenants(s,items);
      return {ok:true,cost:residents.length*2,relocate:residents.map(p=>p.id),changes:[],owners:[]};
    }
    return ReignTenure.quote(s,items,method);
  }
  function pay(s,items,land,log){
    if(!land.ok||s.money<land.cost)return false;
    if(land.relocate){
      if(!land.relocate.length)return true;
      const people=tenants(s,items);
      s.money-=land.cost;
      for(const p of people){
        p.money=(Math.round(p.money*100)+200)/100;
        s.civic.relief.push({year:s.year,day:s.day,id:p.id,name:p.name,at:p.address,amount:2});
      }
      s.civic.paid+=land.cost;
      log('拆迁安置 · '+people.length+' 户各领 2 两，共支 '+land.cost+' 两。');
      return true;
    }
    return ReignTenure.apply(s,items,land.method,log);
  }
  root.ReignCivic={action,sync,month,parcel,quote,pay};
})(globalThis);
