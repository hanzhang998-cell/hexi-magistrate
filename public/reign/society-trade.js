// 地方利益与粮市。官库以两记，社仓、放贷与逐户往来先在整分上结清。
// 口分田、附田、田户银粮、粮店库存都沿用原账。这里只记庄田租契和民间银债。
(function(root){
  'use strict';
  const money=n=>Math.round(n*100);
  const show=n=>(n/100).toFixed(2);
  const clamp=n=>Math.min(100,Math.max(0,Math.round(n)));
  const groupNames={
    estate:['安家庄','地主','安仲实','收足田租，保住庄田','停佃'],
    gentry:['乡贤社','乡绅','宋伯年','先恤灾户，勿强征寺田','停捐'],
    guild:['河西商会','商帮','曹敏行','互市通行，谷价随行','惜售'],
    farm:['三村乡约','田户','张秀禾','荒年缓租，保住口粮','抗租']
  };
  const ranks=['困顿','温饱','有余','富足'];
  const rates={light:['减租',2,2],usual:['常租',5,6],dear:['增租',9,12]};
  const landSide={estate:'estate',trade:'guild',temple:'gentry',family:'farm'};
  const duty={light:3,normal:5,heavy:8};
  const status=s=>s.society?.trade;
  const monthKey=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const stamp=s=>s.year+'年'+Math.ceil(s.day/30)+'月'+((s.day-1)%30+1)+'日';
  const cap=(a,n,v)=>{a.push(v);if(a.length>n)a.shift()};
  const tape=(s,text)=>cap(status(s).events,100,{date:stamp(s),text});
  const report=(s,text)=>root.ReignSociety?.note?.(s,'trade',text);
  const wallet=(f,fen)=>{f.money=(money(f.money)+fen)/100};
  const spend=(s,n)=>{s.money-=n;s.finance.expense+=n;s.finance.pending+=n};
  function entry(s,f,reason,delta){
    const t=status(s),a=t.accounts[f.id];
    wallet(f,delta);
    const text=reason+' '+(delta>0?'+':'−')+show(Math.abs(delta))+' 两';
    cap(a.book,8,{date:stamp(s),text,balance:f.money});
    tape(s,f.name+'（'+f.id+'号）'+text);
  }
  function init(s){
    if(!s.society||status(s))return;
    // 立簿登记现存商号、乡社和粮铺的经营本钱，不向官库或田户重复发钱。
    const group=(cash,trust,anger)=>({cash,trust,anger,stage:0,months:0,meet:0,complaints:0,
      taken:0,forced:0,reason:'尚无呈诉'});
    const t=s.society.trade={
      groups:{estate:group(9600,57,19),gentry:group(7800,60,14),guild:group(14000,55,22),farm:group(1200,54,26)},
      last:0,started:s.turn,atTitle:s.tenure.history.length,plots:[],accounts:{},
      reserve:48,exchange:18000,rent:'usual',rentAt:0,reliefAt:0,leaseAt:0,marketAt:0,
      grantAt:0,loanAt:0,ceiling:0,ceilingAt:0,lending:true,lendingAt:0,
      total:{rent:0,relief:0,grant:0,loan:0,repaid:0,loss:0,fees:0,sold:0,bought:0,interest:0},
      events:[],history:[],deals:[],tension:0,gap:0,poor:0,taxCarry:0
    };
    for(const f of s.families)t.accounts[f.id]={lease:null,debt:0,principal:0,due:0,missed:0,ban:0,
      lent:0,paid:0,loss:0,rent:0,aid:0,rank:-1,up:0,down:0,book:[]};
    // 只认地籍中实属安家庄的空地，人口和地契均不因查册而改动。
    for(let z=-55;z<=55;z++)for(let x=-68;x<=68;x++){
      const c=root.ReignTenure.cell(s,x,z);
      if(c?.kind==='estate'&&!c.blocked)t.plots.push({x,z});
    }
    refresh(s);
    tape(s,'立市簿。庄、社、商、乡四账共 326 两，粮铺 180 两，商仓 48 石。');
  }
  function net(s,f){
    const a=status(s).accounts[f.id],r=s.villages.rows[f.id-1];
    // 自有附田按民田基础地价每格三两折算。租田与口分田均非可变卖财物。
    const owned=Math.max(0,r.extra-Number(!!a.lease));
    const grain=money(f.grain*s.price),cash=money(f.money),liquid=cash+grain;
    const value=liquid+300*owned-a.debt-money(r.debt*s.price);
    const food=Math.ceil(s.price*(r.sick||r.displaced?90:60));
    const rank=liquid<food||value<0||f.hungry||s.turn<a.ban?0:value<600?1:value<2000?2:3;
    return {id:f.id,value,liquid,owned,rank,food};
  }
  function refresh(s){
    const t=status(s);
    if(!t)return;
    const rows=s.families.map(f=>net(s,f)).sort((a,b)=>a.value-b.value||a.id-b.id);
    let sum=0,weights=0,low=0,high=0;
    t.counts=[0,0,0,0];t.debt=0;t.leased=0;t.defaults=0;
    rows.forEach((r,i)=>{
      const a=t.accounts[r.id],v=Math.max(0,r.value);
      sum+=v;weights+=(2*i+1-rows.length)*v;
      if(i<rows.length/5)low+=v;
      if(i>=rows.length*.8)high+=v;
      t.counts[r.rank]++;t.debt+=a.debt;
      if(a.lease)t.leased++;
      if(a.ban>s.turn)t.defaults++;
      if(a.rank<0)a.rank=r.rank;
    });
    t.poor=t.counts[0];t.low=low;t.high=high;t.wealth=sum;
    t.gap=sum?clamp(100*weights/(sum*rows.length)):0;
    t.tension=Math.max(...Object.values(t.groups).map(g=>g.anger));
  }
  function change(g,anger,trust=-Math.sign(anger)){
    g.anger=clamp(g.anger+anger);g.trust=clamp(g.trust+trust);
  }
  function ease(s,group,n){
    const t=status(s);
    if(!t||!Object.hasOwn(t.groups,group)||!Number.isSafeInteger(n)||n<=0)return false;
    change(t.groups[group],-n,0);
    t.tension=Math.max(...Object.values(t.groups).map(g=>g.anger));
    return true;
  }

  // 市价钩子只调整原供求目标，日均回归仍由旧经济执行。未开市簿的旧档完全沿用原值。
  function premium(s){
    const t=status(s),g=t.groups.guild,level=s.society.crisis?.level||0;
    return {
      '赋役':s.tax==='heavy'?4:s.tax==='light'?-2:0,
      '运输':!s.market.open?12:s.market.guardUntil>s.turn?-3:s.regions?.court.war?4:0,
      '商仓':t.reserve>64?4:t.reserve<32?-3:0,
      '交涉':g.stage>=2?16:g.anger>=45?6:g.trust>=70?-3:0,
      '平粜':t.ceiling>s.turn?-14:0,
      ...(level>=3?{'民变':34}:level===2?{'聚众罢市':18}:{})
    };
  }
  function price(s,base){
    if(!status(s))return base;
    const cents=Object.values(premium(s)).reduce((a,b)=>a+b,0);
    return Math.max(.85,Math.min(4.2,base+cents/100));
  }
  function available(s){
    const t=status(s),used=new Set();
    for(const a of Object.values(t.accounts))if(a.lease)used.add(a.lease.x+','+a.lease.z);
    return t.plots.filter(({x,z})=>{
      if(used.has(x+','+z))return false;
      const c=ReignTenure.cell(s,x,z);
      return c?.kind==='estate'&&!c.blocked;
    });
  }
  function leaseNote(s,f,text){
    cap(status(s).accounts[f.id].book,8,{date:stamp(s),text,balance:f.money});
    tape(s,f.name+text);
  }
  function titles(s){
    const t=status(s),hs=s.tenure.history;
    if(t.atTitle===hs.length)return;
    const count={};
    while(t.atTitle<hs.length){
      const h=hs[t.atTitle++],side=landSide[h.before];
      // 换地保留原佃户，地租与耕地只记一份。按契据次序处理同月连续换地。
      if(h.action==='拨地'&&h.after==='estate'&&h.swap){
        t.plots.push({x:h.x,z:h.z});
        const f=s.families.find(f=>{
          const p=t.accounts[f.id].lease;
          return p&&p.x===h.swap.x&&p.z===h.swap.z;
        });
        if(f){
          Object.assign(t.accounts[f.id].lease,{x:h.x,z:h.z});
          leaseNote(s,f,'随庄契换佃（'+h.x+'，'+h.z+'），照旧纳租');
        }
      }
      if(!side||h.action!=='征地')continue;
      const q=count[side]??={taken:0,forced:0,amount:0};
      q.taken++;q.amount+=h.amount;
      if(h.method==='force')q.forced++;
    }
    for(const [side,q] of Object.entries(count)){
      const g=t.groups[side];
      g.taken+=q.taken;g.forced+=q.forced;
      const text=groupNames[side][0]+'涉及征地 '+q.taken+' 格，强征 '+q.forced+' 格，原契已付 '+q.amount+' 两';
      change(g,q.forced?Math.min(36,12+q.forced*3):-2,q.forced?-8:2);
      if(q.forced)g.reason='强征 '+q.forced+' 格，求复核补偿';
      tape(s,text);
    }
    // 已补偿的地契只核对，不再发款。易主的租田在本期收租前注销。
    for(const f of s.families){
      const a=t.accounts[f.id],p=a.lease;
      if(!p)continue;
      const c=ReignTenure.cell(s,p.x,p.z);
      if(c?.kind==='estate'&&!c.blocked)continue;
      const r=s.villages.rows[f.id-1];
      r.extra=Math.max(0,r.extra-1);a.lease=null;
      change(t.groups.farm,2);
      leaseNote(s,f,'退佃（'+p.x+'，'+p.z+'），免本期地租');
    }
  }
  // 别于外埠商队和每日零售，这一笔是本地粮铺与商会之间的实物批发。
  function lot(s,sell,n){
    const t=status(s),g=t.groups.guild;
    if(!s.market.open||g.stage>=2)return;
    const unit=Math.round(s.price*(sell?94:90)),cost=n*unit;
    if(sell?(t.reserve<n||t.exchange<cost):(s.market.stock-n<s.homes*.30||t.reserve+n>96||g.cash<cost))return;
    return {sell,n,unit,cost};
  }
  function exchange(s,q){
    const t=status(s),g=t.groups.guild,{sell,n,unit,cost}=q;
    const moved=sell?n:-n,delta=sell?cost:-cost;
    t.reserve-=moved;s.market.stock=(money(s.market.stock)+100*moved)/100;
    t.exchange-=delta;g.cash+=delta;
    // 按税档收取批发税，零头留到下批。粮铺收购不计零售成交和商队到货。
    let fee=0;
    if(sell){
      t.total.sold+=n;
      t.taxCarry+=cost*duty[s.tax];
      fee=Math.floor(t.taxCarry/10000);t.taxCarry%=10000;
      g.cash-=fee*100;s.money+=fee;s.finance.revenue+=fee;t.total.fees+=fee;
    }else t.total.bought+=n;
    const text='商会'+(sell?'出仓':'购入')+n+' 石，每石 '+show(unit)+' 两，共 '+show(cost)+' 两'+(fee?'，纳税 '+fee+' 两':'');
    cap(t.deals,24,{date:stamp(s),sell,n,unit,cost,fee,stock:s.market.stock});
    tape(s,text);
    return text;
  }
  function poorest(s){
    return s.families.map(f=>net(s,f)).sort((a,b)=>a.rank-b.rank||a.liquid-b.liquid||a.id-b.id);
  }
  function eligible(s,r){
    const t=status(s),a=t.accounts[r.id];
    return t.groups.estate.cash>=100&&t.groups.estate.stage<2&&!a.debt&&s.turn>=a.ban&&r.liquid<2*r.food;
  }
  function loan(s,id){
    const t=status(s),a=t.accounts[id],interest=rates[t.rent][2];
    const f=s.families[id-1];
    t.groups.estate.cash-=100;t.total.loan+=100;
    a.lent+=100;a.principal=100;a.debt=100+interest;a.due=s.turn+90;a.missed=0;
    entry(s,f,'庄借银，三月后应还 '+show(a.debt)+' 两',100);
  }
  function repay(s,f,amount,donor){
    const t=status(s),a=t.accounts[f.id];
    if(donor){donor.cash-=amount;tape(s,'乡贤社代 '+f.name+' 偿还庄借 '+show(amount)+' 两')}
    else entry(s,f,'偿还庄借',-amount);
    t.groups.estate.cash+=amount;t.total.repaid+=amount;
    const principal=Math.min(a.principal,amount);
    a.principal-=principal;t.total.interest+=amount-principal;
    a.debt-=amount;a.paid+=amount;
    if(!a.debt)a.due=a.missed=0;
  }
  function household(s,f){
    const t=status(s),a=t.accounts[f.id],r=net(s,f);
    // 留足一个月口粮再收租追债。既有水灾赈贷仍归原粮账，不能以银冲抵。
    let due=Math.max(0,Math.min(money(f.money),r.liquid-r.food));
    if(a.lease&&t.groups.farm.stage<2){
      const amount=Math.min(due,rates[t.rent][1]);
      if(amount){
        due-=amount;
        entry(s,f,'佃租归安家庄',-amount);
        t.groups.estate.cash+=amount;t.total.rent+=amount;a.rent+=amount;
      }
    }
    if(!a.debt||s.turn<a.due)return;
    if(due)repay(s,f,Math.min(due,a.debt));
    if(!a.debt)return;
    a.missed++;
    if(a.missed<4)return;
    const text=f.name+'连欠四月，安家庄销账 '+show(a.debt)+' 两，半年内停借';
    a.loss+=a.debt;t.total.loss+=a.debt;a.principal=a.debt=a.due=a.missed=0;a.ban=s.turn+180;
    change(t.groups.estate,2);tape(s,text);
    cap(a.book,8,{date:stamp(s),text,balance:f.money});
  }
  function relation(s,k,stress,reason){
    const t=status(s),g=t.groups[k],before=g.stage;
    const organization=k==='guild'?s.justice?.factions.merchants:k==='gentry'?s.justice?.factions.elders:50;
    const organized=organization>=70?5:0;
    // 必须经过请愿和相持才会聚争。劝解降低积怨，未改的税则和市禁下月仍会重新施压。
    change(g,stress,stress>=4?-2:stress>0?-1:g.trust<64?1:0);
    if(stress>0)g.reason=reason;
    g.months=g.anger>=40?g.months+1:0;
    g.stage=g.months>=3&&g.anger>=85-organized?3:
      g.months>=2&&g.anger>=65-organized?2:g.months?1:0;
    if(g.stage!==before){
      if(g.stage===1)g.complaints++;
      const text=groupNames[k][0]+' · '+state(k,g)+'。'+(g.stage?g.reason:'仍须留意后续负担');
      tape(s,text);report(s,text);
    }
  }
  function state(k,g){return ['平稳','请愿',groupNames[k][4],'聚争'][g.stage]}
  function month(s){
    const t=status(s),now=monthKey(s);
    if(!t||s.day%30||t.last>=now)return;
    t.last=now;
    titles(s);
    for(const f of s.families)household(s,f);
    const g=t.groups;
    let issued=0;
    if(t.lending)for(const r of poorest(s)){
      if(r.liquid>=r.food||!eligible(s,r))continue;
      loan(s,r.id);
      if(++issued>=3)break;
    }
    if(t.marketAt<=s.turn){
      const q=s.market.stock<s.homes*.22?lot(s,true,8):s.market.stock>s.homes*1.02?lot(s,false,6):null;
      if(q)exchange(s,q);
    }
    refresh(s);
    const heavy=s.tax==='heavy',light=s.tax==='light',closing=!s.market.open;
    const displaced=s.villages.rows.filter(r=>r.sick||r.displaced).length;
    relation(s,'estate',t.rent==='light'?4:g.farm.stage>=2?5:t.rent==='dear'?-3:-1,
      t.rent==='light'?'限租减息，庄上求复旧例':'佃户抗租，要求催办');
    relation(s,'guild',closing?10:t.ceiling>s.turn?6:heavy?3:-2,
      closing?'互市被禁，要求复市':t.ceiling>s.turn?'限价挤压粮商周转':'商税过重，要求减课');
    relation(s,'gentry',displaced>=5?7:t.defaults>=6?4:heavy?2:-2,
      displaced>=5?'灾户未安，乡贤要求巡诊赈济':t.defaults>=6?'村中坏账积压，要求纾困':'赋额压乡，要求缓征');
    relation(s,'farm',(heavy?6:light?-3:-2)+(t.rent==='dear'?5:t.rent==='light'?-2:0)+
      (t.poor>=24?6:t.poor>=12?3:0)+(s.price>=2.6?3:0),
      heavy?'田赋与月课过重，求减赋':t.rent==='dear'?'租息过高，要求减租':'粮价与家计承压，求助粮钱');
    t.tension=Math.max(...Object.values(g).map(v=>v.anger));
    if(Object.values(g).some(v=>v.stage===3)&&now%3===0){
      s.order=Math.max(0,s.order-2);
      s.trust=Math.max(0,s.trust-1);
      tape(s,'积怨未解，季末聚争。治安降 2，民心降 1');
    }
    let up=0,down=0;
    for(const f of s.families){
      const a=t.accounts[f.id],r=net(s,f);
      if(r.rank===a.rank)continue;
      if(r.rank>a.rank){a.up++;up++}else{a.down++;down++}
      cap(a.book,8,{date:stamp(s),text:ranks[a.rank]+' → '+ranks[r.rank],balance:f.money});
      a.rank=r.rank;
    }
    cap(t.history,24,{date:stamp(s),gap:t.gap,tension:t.tension,poor:t.poor,price:s.price,
      stock:s.market.stock,reserve:t.reserve,up,down,debt:t.debt,counts:t.counts.slice(),loans:issued});
  }

  function decision(s,id){
    const t=status(s);
    if(!t||s.ending||s.review||typeof id!=='string')return;
    const g=t.groups;
    if(id.startsWith('talk:')){
      const k=id.slice(5),party=g[k];
      if(!Object.hasOwn(g,k)||party.meet>s.turn||s.money<2||!party.anger)return;
      const label='与'+groupNames[k][0]+'议事，拨公银 2 两作会费';
      return [label,()=>{
        spend(s,2);party.cash+=200;party.meet=s.turn+60;change(party,-12,4);
        change(g[k==='farm'?'estate':'farm'],2,0);
      }];
    }
    if(id.startsWith('rent:')){
      const k=id.slice(5);
      if(!Object.hasOwn(rates,k)||k===t.rent||s.turn<t.rentAt)return;
      return ['改行'+rates[k][0]+'，旧债依原约',()=>{
        t.rent=k;t.rentAt=s.turn+90;
        change(g.estate,k==='light'?10:k==='dear'?-6:-3);
        change(g.farm,k==='dear'?10:k==='light'?-6:-3);
      }];
    }
    if(id==='lease'){
      if(s.turn<t.leaseAt||g.estate.stage>=2)return;
      const plots=available(s);
      const tenants=poorest(s).filter(r=>!t.accounts[r.id].lease&&!s.villages.rows[r.id-1].displaced)
        .slice(0,Math.min(plots.length,8,32-t.leased));
      if(!tenants.length)return;
      return ['安家庄拨 '+tenants.length+' 格给家资最少的无佃户，各佃一格',()=>{
        t.leaseAt=s.turn+90;
        tenants.forEach((r,i)=>{
          const p=plots[i],f=s.families[r.id-1],a=t.accounts[r.id];
          a.lease={...p,since:s.turn};s.villages.rows[r.id-1].extra++;
          leaseNote(s,f,'佃种安家庄（'+p.x+'，'+p.z+'）');
        });
        change(g.farm,-4,1);
      }];
    }
    if(id==='release'||id==='stock'){
      if(t.marketAt>s.turn)return;
      const sell=id==='release',q=lot(s,sell,sell?16:12);
      if(!q)return;
      return [sell?'商会平售 16 石入市':'商会按价收储 12 石',()=>{
        exchange(s,q);t.marketAt=s.turn+30;
        change(g.guild,sell?4:-4);change(g.farm,sell?-4:4);
      }];
    }
    if(id==='ceiling'&&s.market.open&&t.ceilingAt<=s.turn&&s.money>=8){
      return ['拨平粜补贴 8 两，六十日内目标价每石降 14 分',()=>{
        spend(s,8);g.guild.cash+=800;t.ceiling=s.turn+60;t.ceilingAt=s.turn+90;
        change(g.guild,6);change(g.farm,-5);
      }];
    }
    if(id==='relief'||id==='donate'){
      const county=id==='relief';
      if(t.reliefAt>s.turn||(county?s.money<6:g.gentry.cash<600||g.gentry.stage>=2))return;
      const targets=poorest(s).filter(r=>r.liquid<r.food*3||r.value<0).slice(0,6);
      if(!targets.length)return;
      const label=(county?'官库':'乡贤社')+'助银 6 两，分给 '+targets.length+' 户';
      return [label,()=>{
        t.reliefAt=s.turn+30;
        if(county)spend(s,6);else g.gentry.cash-=600;
        for(const [i,r] of targets.entries()){
          const amount=Math.floor(600/targets.length)+Number(i<600%targets.length);
          entry(s,s.families[r.id-1],county?'官助':'乡助',amount);
          t.accounts[r.id].aid+=amount;
        }
        t.total.relief+=600;change(g.farm,-7);change(g.gentry,county?-3:4);
      }];
    }
    if(id==='lending'&&s.turn>=t.lendingAt){
      return [t.lending?'暂停按月发放庄借':'恢复按月发放庄借',()=>{t.lending=!t.lending;t.lendingAt=s.turn+30}];
    }
    const match=/^(loan|redeem):(\d{1,3})$/.exec(id);
    if(!match)return;
    const [,op,raw]=match,a=t.accounts[raw],f=s.families[+raw-1];
    if(!a||!f)return;
    if(op==='loan'&&s.turn>=t.loanAt&&eligible(s,net(s,f)))
      return [f.name+'向安家庄借银 1 两',()=>{t.loanAt=s.turn+30;loan(s,f.id)}];
    if(op==='redeem'&&t.grantAt<=s.turn&&a.debt>0&&g.gentry.cash>=a.debt&&g.gentry.stage<2){
      return ['乡贤社替'+f.name+'还债 '+show(a.debt)+' 两',()=>{
        t.grantAt=s.turn+30;t.total.grant+=a.debt;
        cap(a.book,8,{date:stamp(s),text:'乡贤代偿 '+show(a.debt)+' 两',balance:f.money});
        repay(s,f,a.debt,g.gentry);change(g.farm,-3);change(g.gentry,3);
      }];
    }
  }
  function act(s,id){
    const q=decision(s,id);
    if(!q)return false;
    q[1]();tape(s,q[0]);refresh(s);
    return q[0];
  }
  function summary(s){
    const t=status(s);
    return t?'田户差距 '+t.gap+' · 困顿 '+t.poor+' 户 · 积怨 '+t.tension:'尚未开立市簿';
  }
  function render(s,v,ui){
    const t=status(s),{esc,pick}=ui;
    if(!t)return '';
    const tabs={groups:'四方议事',market:'粮市调度',people:'家资与借贷',book:'往来账'};
    const tab=Object.hasOwn(tabs,v.tradeTab)?v.tradeTab:'groups';
    const nav='<div class="dm-row">'+Object.entries(tabs).map(([k,n])=>pick('tradeTab',k,n,k===tab)).join('')+
      '<span class="dm-fill"></span><small>'+summary(s)+'</small></div>';
    const wait=until=>until>s.turn?' · 还需 '+(until-s.turn)+' 日':'';
    const btn=(id,title,why,until=0)=>ui.act(id,title,!decision(s,id),why+wait(until));
    const table=(heads,rows)=>'<table><thead><tr>'+heads.map(n=>'<th>'+n+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(cells=>'<tr>'+cells.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    const card=(name,body)=>'<section class="dm-card"><h3>'+name+'</h3>'+body+'</section>';
    const grid=(a,b)=>'<div class="dm-grid">'+a+b+'</div>';
    const row=body=>'<div class="dm-row">'+body+'</div>';
    const note=text=>'<p class="dm-note">'+text+'</p>';
    const release=()=>btn('release','出仓 16 石','商会以市价九四折卖给粮铺。须互市通行、商会未惜售、粮铺银足',t.marketAt);
    if(tab==='groups'){
      const groups=Object.entries(t.groups).map(([k,g])=>{
        const [name,role,leader,wish]=groupNames[k];
        return ['<b>'+name+'</b><br>'+role+' · '+leader,show(g.cash),g.trust+' / '+g.anger,
          '<b'+(g.stage?' class="dm-warn"':'')+'>'+state(k,g)+'</b>',
          esc(g.anger>=40&&g.reason!=='尚无呈诉'?g.reason:wish),g.taken+' / '+g.forced,
          btn('talk:'+k,'议事 2 两','积怨减 12，信任加 4。'+(k==='farm'?'庄主':'田户')+'积怨加 2。积怨清零无需再议',g.meet)];
      });
      const rent=Object.entries(rates).map(([k,[name,n,r]])=>btn('rent:'+k,name+(k===t.rent?' · 现行':''),
        '月租 '+n+' 分，新借一两三个月计息 '+r+' 分，改约须隔九十日',t.rentAt)).join('');
      return nav+card('乡约公议',table(['主事人','银两','信任 / 积怨','动向','诉求','征地 / 强征','斡旋'],groups)+
        note('积怨满 40 可请愿，持续两月升至 65 会停佃、停捐、惜售或抗租。三月升至 85 则聚争，季末治安降 2、民心降 1。声势高的商帮和乡老提早 5 点行动。月末重议。'))+
        grid(card('安家庄 · '+t.leased+' 户佃种',row(rent)+
          note('每户月租 '+rates[t.rent][1]+' 分。减租利农，增租利庄。旧借不改息。')+
          row(btn('lease','给贫户放佃','每季最多八户，全县最多三十二户。每户添一格附田，易主后月末退佃',t.leaseAt)+
            '<small>尚有 '+available(s).length+' 格庄田可佃</small>')),
        card('河西商会 · 商仓 '+t.reserve+' 石','<p>市存 '+s.market.stock+' 石 · 每石 '+s.price+' 两</p>'+
          row(release()+pick('tradeTab','market','查粮市 ›')+pick('tradeTab','people','查田户 ›'))+
          note('出仓增加市粮，商帮积怨加 4、田户减 4。收储时两方得失相反。')));
    }
    if(tab==='market'){
      const tax={light:'轻税',normal:'常税',heavy:'重税'}[s.tax];
      const parts=Object.entries(premium(s)).map(([n,a])=>n+' '+(a>0?'+':'')+a+' 分').join('　');
      const deals=t.deals.slice().reverse().map(d=>[d.date,d.sell?'出仓':'收储',d.n,show(d.unit),show(d.cost),d.fee,d.stock]);
      return nav+grid(
        card((s.market.open?'开市':'禁市')+' · 粮价 '+s.price+' 两 / 石','<p>市存 '+s.market.stock+' 石，粮铺周转银 '+show(t.exchange)+' 两</p>'+
          '<p>商仓 '+t.reserve+' / 96 石，商号现银 '+show(t.groups.guild.cash)+' 两</p>'+
          row(release()+btn('stock','收储 12 石','九折收储，须留每户三斗交易粮，银足且商会未惜售',t.marketAt))+
          note('每月一令'+wait(t.marketAt)+'。未干预时，市存低于户均 0.22 石则出仓 8 石，高于 1.02 石则收储 6 石。')),
        card('市价推移 · '+tax, '<p>'+parts+'</p>'+
          note('各项每石加减，粮价逐日向供求目标靠拢。每笔商会出仓按 '+duty[s.tax]+'% 计税，凑整入库，已收 '+t.total.fees+' 两。')+
          row(btn('ceiling','补贴平粜 8 两','官库拨给商号六十日补贴，目标价降十四分，商会积怨加 6。禁市不可办',t.ceilingAt))+
          note(t.ceiling>s.turn?'尚享 '+(t.ceiling-s.turn)+' 日补贴。':'九十日可办一次'+wait(t.ceilingAt)+'。')))+
        card('近二十四批 · 累计出仓 '+t.total.sold+' 石、收储 '+t.total.bought+' 石',
          deals.length?table(['日期','交易','石数','每石银两','货银','入税','交易后市存'],deals):note('尚无批发往来。'));
    }
    if(tab==='people'){
      const rows=poorest(s),r=rows.find(r=>String(r.id)===v.tradeHouse)||rows[0];
      const f=s.families[r.id-1],a=t.accounts[r.id],h=s.villages.rows[r.id-1],p=a.lease;
      const select='<select data-d-select="tradeHouse" aria-label="查田户">'+rows.map(q=>'<option value="'+q.id+'"'+
        (q===r?' selected':'')+'>'+q.id+' · '+esc(s.families[q.id-1].name)+' · '+ranks[q.rank]+(t.accounts[q.id].debt?' · 借':'')+
        (t.accounts[q.id].lease?' · 佃':'')+'</option>').join('')+'</select>';
      return nav+grid(
        card('查田户 · '+esc(f.name),row(select+'<button data-d-tab="society" data-kin-id="'+r.id+'">看家族 ›</button>'+
          (p&&ui.locate?ui.locate(p.x,p.z,'看佃田 ›'):''))+
          '<p>现银 '+f.money+' 两，存粮 '+f.grain+' 石，净家资 '+show(r.value)+' 两。自有附田 '+r.owned+' 格'+
          (p?'，佃田一格（'+p.x+'，'+p.z+'）':'')+'，已交租 '+show(a.rent)+' 两。</p>'+
          '<p>欠赈粮 '+h.debt+' 石，欠庄银 '+show(a.debt)+' 两'+
          (a.debt?'，'+(s.turn<a.due?'余 '+(a.due-s.turn)+' 日到期':'已欠 '+a.missed+' 月'):a.ban>s.turn?'，停借余 '+(a.ban-s.turn)+' 日':'')+'。</p>'+
          row(btn('loan:'+r.id,'庄借 1 两','银粮不足两月且无旧欠、未停借，庄上有银并允借',t.loanAt)+
            btn('redeem:'+r.id,'乡贤偿债','捐清此户欠银。乡贤社银足且未停捐方可办',t.grantAt))+
          note('庄借、代偿每月各一户。三月后连本带息收 '+show(100+rates[t.rent][2])+' 两。先留一月口粮，连欠四月销账停借半年。')),
        card('贫富差距 '+t.gap+' / 100','<p>'+ranks.map((n,i)=>n+' '+t.counts[i]+' 户').join('　')+'</p>'+
          '<p>最富两成合计 '+show(t.high)+' 两，最穷两成合计 '+show(t.low)+' 两。全县庄借未清 '+show(t.debt)+' 两。</p>'+
          note('月末按田户银粮和自有附田估值，每格三两，扣除欠粮与庄借。负值按零计算差距。数字越高，财物越集中。')+
          row(btn('relief','官助 6 两','县库拨款，最多分给六户，优先困顿户',t.reliefAt)+
            btn('donate','乡助 6 两','乡贤出资，最多分给六户，停捐时不可办',t.reliefAt)+
            btn('lending',t.lending?'暂停月借':'恢复月借','每月另向最多三户口粮不足者借银，各一两',t.lendingAt))+
          note('官助与乡助每月择一，限资不抵债或银粮不足三月的田户。'+(t.lending?'每月另放庄借，至多三户。':'月借已暂停。'))))+
        card('第 '+r.id+' 户 · 升 '+a.up+' 次、降 '+a.down+' 次',
          a.book.length?table(['日期','近八笔往来','结余银两'],a.book.slice().reverse().map(b=>[b.date,esc(b.text),b.balance])):note('此户尚无往来。'));
    }
    const h=t.history.slice().reverse(),z=t.total;
    return nav+card('近二十四个月',h.length?table(['月末','差距','困顿户','升 / 降','月借户','未还银两','市价','市粮','商仓','积怨'],
      h.map(b=>[b.date,b.gap,b.poor,b.up+' / '+b.down,b.loans,show(b.debt),b.price,b.stock,b.reserve,b.tension])):note('首月三十日记账。'))+
      card('银钱出入 · 近百笔','<p>累计收租 '+show(z.rent)+' 两，贷出 '+show(z.loan)+' 两，收回 '+show(z.repaid)+' 两（含息 '+show(z.interest)+'），销账 '+
        show(z.loss)+' 两。赈助 '+show(z.relief)+' 两，乡贤代偿 '+show(z.grant)+' 两。</p>'+
        table(['日期','事由'],t.events.slice().reverse().map(b=>[b.date,esc(b.text)])));
  }
  root.SocietyTrade={init,month,act,render,summary,price,ease,refresh};
})(globalThis);
