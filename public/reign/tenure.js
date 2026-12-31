// 地契随政令重演。底图与营造模型留在局内，账簿只记确权、变更和领款。
(function(root){
  'use strict';
  const kinds={public:'官田',family:'民田',trade:'商地',estate:'庄田',army:'军田',temple:'寺田',wild:'荒地'};
  const methods={fair:'按价补偿',talk:'协商',swap:'换地',force:'强征',agent:'委托'};
  const institutions={public:'县衙',trade:'河西商会',estate:'安家庄',army:'西营屯所',temple:'慈恩寺',wild:'未授荒地'};
  const prices={public:2,family:3,trade:5,estate:4,army:5,temple:4,wild:1};
  const classicBounds={x:68,z:55};
  const bindings=new WeakMap();
  const boundsOf=s=>{const b=s?.map?.bounds||s?.mapLayout?.bounds;return b?{x:b.halfX??b.x??68,z:b.halfZ??b.z??55}:classicBounds};
  const key=(x,z,b=classicBounds)=>(z+b.z)*(b.x*2+1)+x+b.x;
  const inside=(x,z,b=classicBounds)=>Number.isInteger(x)&&Number.isInteger(z)&&Math.abs(x)<=b.x&&Math.abs(z)<=b.z;
  const stamp=s=>({year:s.year,day:s.day,turn:s.turn});
  const noop=()=>{};
  const title=(kind,p)=>({kind,owner:p?.name||institutions[kind],id:p?.id||0});
  const county=title('public'),wild=title('wild');
  const common=k=>k==='public'||k==='wild';
  const line=(x,z,w,d)=>Math.abs(x)<=w&&Math.abs(z)<=d&&(Math.abs(x)===w||Math.abs(z)===d);
  const defense=(s,x,z)=>s.frontier&&(line(x,z,13,11)||line(x,z,23,19));
  const held=(s,x,z)=>s.privateWorks.zones.some(r=>2*Math.abs(x-r.x)<r.w&&2*Math.abs(z-r.z)<r.d);

  // 既有田号与田籍、巡田地图同序。各田按格分到该田的实名农户，不把农户列为宅院租户。
  const fields=[[9,43],[50,47],[56,47],[63,47],[54,9],[62,9],[54,18],[62,18],
    [9,-40],[16,-40],[24,-40],[9,-33],[16,-33],[24,-33],[47,27],[55,27],[62,27]];
  const fieldsOf=s=>s?.mapLayout?.fields?s.mapLayout.fields.slice().sort((a,b)=>(a.fieldId||0)-(b.fieldId||0)).map(f=>[f.x,f.z]):fields;
  function farmer(b,x,z){
    let index=0,min=Infinity;
    b.fields.forEach(([u,v],i)=>{
      const dist=(u-x)**2+(v-z)**2;
      if(dist<min){min=dist;index=i}
    });
    const family=b.farms[index];
    return family[key(x,z,b.bounds)%family.length];
  }
  // 已划定的田契以连片田界为准。中央道路、城防、南门和开荒起步空地不预设私人权利。
  const estates=[
    ['family',-9,-8,5,3],['trade',-17,-4,5,3],['army',-16,16,5,5],
    ['temple',15,-8,5,5],['estate',8,15,7,5],['family',18,14,5,3],
    ['family',-31,-16,7,5],['trade',-37,6,7,5],['estate',-44,17,9,7],
    ['army',-32,18,7,5],['temple',-34,-10,7,5],['family',-52,-13,9,7],
    ['trade',28,10,5,7],['family',20,30,9,7],['estate',9,34,9,7],
    ['temple',-13,32,9,7],['family',-27,31,9,7],['army',-20,-33,9,7],
    ['estate',-9,-41,9,7],['trade',-8,-28,7,7],['family',48,-29,9,7],
    ['trade',51,5,7,5],['temple',44,36,9,7],['family',-32,45,9,7]
  ];
  function footprint(p,bounds=classicBounds){
    const {x,z,tool,rotation=0}=p||{};
    if(!inside(x,z,bounds)||!Number.isInteger(rotation)||rotation<0||rotation>3)return null;
    let w=p.w??1,d=p.d??1;
    if(tool!==undefined){
      if(!Object.hasOwn(CountyBuild.tools,tool)||tool==='erase')return null;
      const t=CountyBuild.tools[tool];
      [w,d]=rotation%2?[t.d,t.w]:[t.w,t.d];
    }
    if(!Number.isInteger(w)||!Number.isInteger(d)||w<1||d<1||w%2!==1||d%2!==1)return null;
    const a=(w-1)/2,b=(d-1)/2;
    if(!inside(x-a,z-b,bounds)||!inside(x+a,z+b,bounds))return null;
    const cells=[];
    for(let v=z-b;v<=z+b;v++)for(let u=x-a;u<=x+a;u++)cells.push({x:u,z:v});
    return cells;
  }
  function init(s,model,ground){
    if(!s.living||!s.privateWorks||s.tenure)return false;
    const bounds=boundsOf(s),fieldList=fieldsOf(s),estateList=s?.mapLayout?.estates||estates;
    const farms=fieldList.map((_,i)=>s.families.filter(p=>p.field===i+1));
    const blocks=new Map();
    for(const [kind,x,z,w,d] of estateList){
      const pts=footprint({x,z,w,d},bounds);
      if(!pts)continue;
      const owner=title(kind,kind==='family'?farmer({farms,fields:fieldList,bounds},x,z):null);
      for(const p of pts)blocks.set(key(p.x,p.z,bounds),owner);
    }
    const old=s.living.people.filter(p=>p.address==='old').map(({id,name})=>({id,name}));
    bindings.set(s,{model,ground,blocks,farms,fields:fieldList,bounds,old:old.length?old:s.families,houses:new Map()});
    s.tenure={plots:{},history:[],receipts:[],accounts:{},paid:0,fees:0,company:0};
    // 立籍前已落笔的营造物不得追征，拆去建筑也保留原有官地。旧民契单独登记。
    for(const p of model.items())for(const c of footprint(p,bounds)||[])s.tenure.plots[key(c.x,c.z,bounds)]=county;
    for(const lot of s.privateWorks.lots)registerPrivate(s,lot,true);
    return true;
  }
  // 原图只给出建筑类别。用连片院落最西北格定旧契，不因从哪一格开始查而换户主。
  function originalHouse(b,x,z,g){
    const k=key(x,z,b.bounds);
    if(b.houses.has(k))return b.houses.get(k);
    const seen=new Set([k]),queue=[[x,z]];
    let first=k;
    for(const [u,v] of queue)for(const [i,j] of [[u-1,v],[u+1,v],[u,v-1],[u,v+1]]){
      const next=key(i,j,b.bounds);
      if(!inside(i,j,b.bounds)||seen.has(next)||b.ground(i,j)!==g)continue;
      seen.add(next);queue.push([i,j]);first=Math.min(first,next);
    }
    const owner=title('family',b.old[first%b.old.length]);
    for(const n of seen)b.houses.set(n,owner);
    return owner;
  }
  function origin(s,b,x,z,g){
    const k=key(x,z,b.bounds),plot=s.tenure.plots[k];
    if(plot)return plot;
    if(g==='field')return title('family',farmer(b,x,z));
    if(g==='camp')return title('army');
    if(g==='temple')return title('temple');
    if(g==='shop'||g==='stall'||g==='inn'||g==='mill')return title('trade');
    if(g==='hut'||g==='tent'||g==='house')return originalHouse(b,x,z,g);
    if(g==='pasture')return title('estate');
    if(g&&!['rock','tree','ruin'].includes(g)||defense(s,x,z))return county;
    return b.blocks.get(k)||(Math.abs(x)<=24&&Math.abs(z)<=20?county:wild);
  }
  function price(s,kind,x,z){
    if(s.map&&s.growth&&root.ReignGrowth){
      const b=bindings.get(s);
      if(b){
        const field=ReignGrowth.evaluateGrid(s,b.model,b.ground,b.bounds);
        const lv=field.landValue(x,z);
        return Math.max(1,prices[kind]+Math.min(6,Math.floor((lv||0)/3)));
      }
    }
    const city=ReignCity.level(s);
    const local=Math.abs(x)<=city.x&&Math.abs(z)<=city.z;
    const street=Math.abs(x)<=4||Math.abs(z)<=4;
    return prices[kind]+(local?1:0)+(street?1:0)+(local&&s.homes>=480?1:0);
  }
  // 原签名保留在过契记录中。迁出后由县衙按迁出时的姓名代管。
  function townOwner(s,id){
    const t=s.society?.town;
    return t&&(t.rows[id]||t.archive[id]);
  }
  function holder(s,id,registered){
    if(id&&s.society?.kin?.rows[id-1])return s.families[id-1].name;
    const h=townOwner(s,id);
    return h?(h.people?h.people[h.head-1].name:h.name):registered;
  }
  function cell(s,x,z){
    const b=bindings.get(s);
    if(!b||!inside(x,z,b.bounds))return null;
    const ground=b.ground(x,z),tool=b.model.at(x,z)?.tool||null;
    const p=origin(s,b,x,z,ground),{kind}=p;
    const ring=s.frontier?.project?.ring;
    const building=ring&&(ring==='inner'?line(x,z,13,11):line(x,z,23,19));
    const reason=p.private?'民产须先议价收购':tool?'已有营造物':ground?'原有地物不可直接征占':
      building?'城防施工中':kind==='army'&&s.rank<1?'征用军田须知州职权':'';
    return {x,z,kind,name:kinds[kind],owner:holder(s,p.id,p.owner),id:p.id,price:price(s,kind,x,z),
      free:common(kind)&&!reason,blocked:!!reason,reason,ground,tool,private:!!p.private,company:p.company||''};
  }
  function history(s,x,z){
    const deeds=s.tenure?.history.filter(r=>r.x===x&&r.z===z)||[];
    const k=s.society?.kin;
    if(!k?.successions&&!s.society?.town?.successions)return deeds;
    // 只在该户持有本格的日期段内插入交割。月末承业晚于同日落笔，不把旧业追到征地以后。
    const list=[],initial=deeds[0]||cell(s,x,z);
    // 大灾之年的首日是二年正月初一，政令仍从第 1 日编号。
    const offset=s.turn-((s.year-1)*360+s.day);
    let id=initial?.id,kind=initial?.before||initial?.kind,since=0;
    function append(until){
      const h=k.rows[id-1]||townOwner(s,id);
      if(!h)return;
      for(const item of h.inheritance){
        const turn=item.n*30+offset;
        if(turn<since||turn>=until)continue;
        list.push({year:Math.ceil(item.n/12),day:((item.n-1)%12+1)*30,turn,x,z,
          action:'承业',method:'inherit',from:item.fromName??h.people[item.from-1].name,to:item.toName??h.people[item.to-1].name,
          before:kind,after:kind,id,toId:id,amount:0,company:0});
      }
    }
    for(const deed of deeds){
      append(deed.turn);list.push(deed);
      id=deed.toId;kind=deed.after;since=deed.turn;
    }
    append(Infinity);return list;
  }
  function transfer(s,c,next,action,method,amount=0,extra={}){
    s.tenure.plots[key(c.x,c.z,boundsOf(s))]=next;
    s.tenure.history.push({...stamp(s),x:c.x,z:c.z,action,method,from:c.owner,to:next.owner,
      before:c.kind,after:next.kind,id:c.id,toId:next.id,amount,company:0,...extra});
  }
  function received(s,id,owner){
    const byName=!id||owner!==undefined&&(s.society?.kin?.rows[id-1]||townOwner(s,id));
    return s.tenure?.receipts.reduce((n,r)=>n+(r.id===id&&(!byName||r.owner===owner)?r.amount:0),0)||0;
  }
  function pay(s,owner,id,amount,action,company=false){
    if(!amount)return;
    const t=s.tenure;
    const farm=id&&s.families.find(p=>p.id===id);
    const p=farm||(id&&s.living.people.find(p=>p.id===id));
    const channel=company?'民资账':farm?'田户现银':p?'住户现银':id?'迁出代管':'机构账';
    if(company){
      s.privateWorks.cash+=amount;s.privateWorks.sales+=amount;t.company+=amount;
    }else if(p)p.money=(Math.round(p.money*100)+amount*100)/100;
    else{
      const account=id?'户'+id:owner;
      t.accounts[account]=(t.accounts[account]||0)+amount;
    }
    t.receipts.push({...stamp(s),owner,id,amount,action,channel});
    t.paid+=amount;
  }

  // 先圈出整批施工范围，再就近拨出一格未授土地。每格只许拨给一户。
  function replacement(s,p,taken){
    const bounds=boundsOf(s);
    for(let r=1;r<=16;r++)for(let dz=-r;dz<=r;dz++){
      const dx=r-Math.abs(dz);
      for(const x of dx?[p.x-dx,p.x+dx]:[p.x]){
        const z=p.z+dz,k=key(x,z,bounds);
        if(!inside(x,z,bounds)||taken.has(k)||defense(s,x,z)||held(s,x,z)||s.tenure.plots[k])continue;
        const q=cell(s,x,z);
        if(q.free){
          taken.add(k);
          return q;
        }
      }
    }
    return null;
  }
  function quote(s,plans,method='fair'){
    const q={ok:false,reason:'',method,cost:0,fee:0,compensation:0,count:0,owners:[],changes:[],
      trust:0,order:0,affordable:true};
    const fail=reason=>({...q,reason});
    if(!s.tenure)return {...q,ok:true};
    const b=bindings.get(s);
    if(!b||s.ending||s.review)return fail('当前不能征地');
    if(!Object.hasOwn(methods,method)||typeof method!=='string')return fail('请核对征地方式');
    if(!Array.isArray(plans)||!plans.length)return fail('未选地');
    const area=new Map(),owners=new Map();
    for(const p of plans){
      const points=footprint(p,b.bounds);
      if(!points)return fail('地界或朝向无效');
      if(p.tool){
        const test=b.model.plan(p.tool,p.x,p.z,p.rotation);
        if(!test.ok)return fail(test.reason);
      }
      for(const {x,z} of points){
        const k=key(x,z,b.bounds);
        if(area.has(k))continue;
        const c=cell(s,x,z);
        // 建桥只占河渠上空，城门可以压在既有官道或墙上。常规营造已复核覆盖规则。
        if(c.blocked&&!(p.tool==='bridge'||p.tool==='gate'&&['road','wall'].includes(c.tool)))return fail(c.reason);
        area.set(k,c);
      }
    }
    const taken=new Set(area.keys());
    for(const c of area.values()){
      if(common(c.kind))continue;
      const {kind,owner,id}=c;
      if(kind==='army'&&method!=='fair'&&method!=='agent')return fail('军田只准按价补偿或委托');
      let amount=c.price,swap;
      if(method==='talk'){
        if(s.trust<55||s.order<40)return fail('协商须民心 55、治安 40');
        amount--;
      }else if(method==='agent'&&kind!=='army'){
        if(kind==='family'||kind==='trade')amount--;
      }else if(method==='force')amount=0;
      else if(method==='swap'){
        const v=replacement(s,c,taken);
        if(!v)return fail('十六格内可换空地不足，请改线或另议');
        swap={x:v.x,z:v.z};
        amount=1+Math.max(0,c.price-price(s,kind,v.x,v.z));
      }
      const ownerKey=id||owner;
      if(!owners.has(ownerKey))owners.set(ownerKey,{kind,name:c.name,owner,id,cells:0,amount:0});
      const row=owners.get(ownerKey);
      row.cells++;row.amount+=amount;
      q.changes.push({...c,amount,swap});
      q.compensation+=amount;
    }
    q.owners=Array.from(owners.values());
    q.count=q.changes.length;
    if(q.count){
      if(method==='agent')q.fee=2+q.owners.length;
      if(method==='force'){
        q.trust=-Math.min(20,2+q.owners.length+Math.ceil(q.count/3));
        q.order=-Math.min(12,1+q.owners.length);
      }
    }else if(!plans.some(p=>p.tool))return fail('所选空地无需征收');
    q.cost=q.compensation+q.fee;
    q.affordable=s.money>=q.cost;
    q.ok=true;
    return q;
  }
  function apply(s,plans,method='fair',log=noop){
    if(!s.tenure)return true;
    const q=quote(s,plans,method);
    if(!q.ok||!q.affordable)return false;
    const bounds=boundsOf(s),label=methods[method];
    s.money-=q.cost;
    for(const p of q.changes){
      transfer(s,p,county,'征地',method,p.amount,p.swap?{swap:p.swap}:{});
      if(p.swap){
        const c=cell(s,p.swap.x,p.swap.z);
        transfer(s,c,{kind:p.kind,owner:p.owner,id:p.id},'拨地',method,0,{swap:{x:p.x,z:p.z}});
      }
    }
    for(const p of plans)if(p.tool){
      for(const {x,z} of footprint(p,bounds)){
        if(s.tenure.plots[key(x,z,bounds)])continue;
        transfer(s,cell(s,x,z),county,'官府营造',method);
      }
    }
    for(const p of q.owners)pay(s,p.owner,p.id,p.amount,label);
    if(q.fee){pay(s,'县衙工房',0,q.fee,'委托工费');s.tenure.fees+=q.fee}
    s.trust=Math.max(0,s.trust+q.trust);s.order=Math.max(0,s.order+q.order);
    if(q.count)log(label+' · 征地 '+q.count+' 格，涉及 '+q.owners.length+' 家，支银 '+q.cost+' 两。');
    return true;
  }

  function allowPrivate(s,p){
    if(!s.tenure)return true;
    const bounds=boundsOf(s),points=footprint(p,bounds);
    return !!points&&points.every(({x,z})=>!defense(s,x,z)&&!held(s,x,z)&&
      !s.tenure.plots[key(x,z,bounds)]&&cell(s,x,z)?.free);
  }
  function registerPrivate(s,lot,legacy=false){
    if(!s.tenure)return true;
    const b=bindings.get(s),points=b&&footprint(lot,b.bounds);
    if(!b||!points||!['house','shop'].includes(lot.tool)||!s.privateWorks.lots.includes(lot))return false;
    const shop=lot.tool==='shop';
    const item=b.model.at(lot.x,lot.z);
    if(item?.tool!==lot.tool||item.x!==lot.x||item.z!==lot.z||item.rotation!==lot.rotation)return false;
    const before=points.map(p=>cell(s,p.x,p.z));
    if(before.some(c=>c.private||!legacy&&!common(c.kind)))return false;
    const people=s.living.people.filter(p=>p.job===(shop?'行商':'木匠'));
    const pool=people.length?people:s.living.people.length?s.living.people:s.families;
    const p=pool[(key(lot.x,lot.z,b.bounds)+lot.turn)%pool.length];
    lot.holder=p.name;lot.holderId=p.id;
    const next={...title(shop?'trade':'family',p),private:true,company:lot.owner};
    for(const c of before)transfer(s,c,next,legacy?'旧契登记':'民间营造','register');
    return true;
  }
  function split(s,lot,cost){
    const id=lot.holderId||0,amount=id?Math.floor(cost*3/10):0;
    return {owner:holder(s,id,lot.holder||lot.owner),id,amount,company:cost-amount};
  }
  function buy(s,lot,cost,log=noop){
    if(!s.tenure||s.review||s.ending||!s.privateWorks.lots.includes(lot)||
       !Number.isSafeInteger(cost)||cost!==ReignBorough.price(lot)||s.money<cost)return false;
    const points=footprint(lot,boundsOf(s)).map(p=>cell(s,p.x,p.z));
    if(!points.every(p=>p.private&&p.id===lot.holderId&&p.company===lot.owner))return false;
    const q=split(s,lot,cost);
    s.money-=cost;
    pay(s,q.owner,q.id,q.amount,'收购补偿');
    pay(s,lot.owner,0,q.company,'合资结款',true);
    // 整契只结一次。余数按地籍顺序分摊到各格，合计须与实付一致。
    const share=(n,i)=>Math.floor(n/points.length)+Number(i<n%points.length);
    points.forEach((p,i)=>transfer(s,p,county,'收购','buy',share(q.amount,i),{company:share(q.company,i)}));
    log('收购分账 · '+q.owner+'领 '+q.amount+' 两，'+lot.owner+'入民资 '+q.company+' 两。');
    return true;
  }
  root.ReignTenure={kinds,methods,init,cell,history,received,quote,apply,allowPrivate,registerPrivate,split,buy};
})(globalThis);
