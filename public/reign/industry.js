// 商路驿簿。货物按批次在货栈、工序和驼队之间交接，只有外埠实销才入商埠评等。
(function(root){
  'use strict';
  // 名称、每批出货、工本、日数、原料。采办也是在途批次。
  const recipes={
    wheat:['小麦',12,1,2,{}],flour:['面粉',10,3,3,{wheat:12}],meal:['面食',10,4,3,{flour:10}],
    hay:['牧草',12,6,3,{}],horse:['马匹',4,10,8,{hay:12}],team:['驮队',1,4,3,{horse:2}],
    wood:['木材',8,4,3,{}],stone:['石料',8,6,3,{}],brick:['建材',8,7,4,{wood:8,stone:8}],
    works:['修驿',1,3,4,{brick:4}]
  };
  const routes=[
    ['敦煌',15,7,[6,16,6]],['金城',9,4,[5,12,7]],['祁连',12,6,[5,17,6]]
  ];
  const firms=['沙州驼社','金城行栈','祁连牧团','玉门胡商','陇西车马行','南山石社'];
  const goods=['meal','horse','brick'],lots=[5,2,4],reserve=[14,17,12];
  const tiers=['乡间小集','村镇市集','县城商埠','州府要市','丝路重镇','西域都会','天下商都'];
  const money={public:'官库',private:'家账'};
  const funds={public:'money',private:'privateMoney'};
  const modes={ship:'官营',family:'亲营',shadow:'暗市'};
  const currencies={copper:'铜钱',gold:'黄金',note:'银票'};
  const noop=()=>{};
  const name=k=>recipes[k][0];
  const pretty=parts=>Object.entries(parts).map(([k,n])=>name(k)+' × '+n).join('、');
  const zero=()=>Object.fromEntries(Object.keys(recipes).map(k=>[k,0]));
  const active=(s,k)=>s.market.services?.byKind?.[k]||0;
  function init(s){
    if(!s.domains||s.industry)return;
    const purse=()=>({copper:0,gold:0,note:0,agent:false,loan:null});
    s.industry={start:s.turn,last:0,serial:0,stock:zero(),made:zero(),used:zero(),sold:zero(),lost:zero(),
      transit:[],waybills:[],trades:[],firms:firms.map((name,index)=>({name,index,silver:110,trips:0,due:0})),
      tier:0,guild:0,exempt:false,paternal:false,book:{public:purse(),private:purse()},
      balance:{public:0,private:0},ledger:[],conflicts:[],defaults:0,levy:0,arrears:0,team:0,defense:0,
      grain:0,donated:0,arms:0,wages:0,materials:0,tax:[0,0,0],deferral:false,duties:0,assessed:0};
  }
  function cash(s,side,n,reason){
    const i=s.industry;
    if(!n)return;
    s[funds[side]]+=n;
    i.balance[side]+=n;
    i.ledger.unshift({turn:s.turn,side,n,reason,after:s[funds[side]]});
    if(i.ledger.length>100)i.ledger.pop();
  }
  function conflict(s,title,amount,side='private'){
    const i=s.industry;
    i.conflicts.push({turn:s.turn,title,amount,side});
    s.influence+=side==='dark'?-1:0;
  }
  function capacity(s){
    const i=s.industry;
    const pledged=i.book.public.loan?.pledge||0;
    const used=Object.values(i.stock).reduce((a,n)=>a+n,0)+i.transit.reduce((a,c)=>a+c.qty,0)+pledged;
    const storage=68+active(s,'granary')*24+active(s,'depot')*48;
    const seats=2+Math.min(4,i.team)+active(s,'post');
    return {used,storage,seats};
  }
  function order(s,k){
    const i=s.industry,[label,qty,cost,days,input]=recipes[k],cap=capacity(s);
    const time=Math.max(1,days-Number(['flour','meal','brick'].includes(k)&&active(s,'workshop')>0));
    const reason=i.transit.length>=cap.seats?'运力已满':i.transit.some(c=>c.kind==='work'&&c.good===k)?'本批待交':
      k==='team'&&i.team>=4?'驮队已足':cost>s.money?'库银不足':k==='wheat'&&s.grain<12?'官麦不足':
      Object.entries(input).some(([a,n])=>i.stock[a]<n)?'原料未齐':
      cap.used+qty-Object.values(input).reduce((a,n)=>a+n,0)>cap.storage?'货栈无位':'';
    return {label,cost,qty,time,reason,input};
  }
  function start(s,k){
    const i=s.industry,q=order(s,k);
    if(q.reason)return false;
    cash(s,'public',-q.cost,q.label+'工本');
    // 按工种从县内住户轮值雇工，工本余款支付给外地料商。只在出库时付一次。
    const trade={wheat:'脚夫',flour:'水夫',meal:'行商',hay:'脚夫',horse:'水夫',team:'脚夫',
      wood:'木匠',stone:'窑户',brick:'窑户',works:'木匠'}[k];
    const hands=s.living.people.filter(p=>p.job===trade);
    const worker=hands.length?hands[i.serial%hands.length]:null;
    const wage=worker?Math.ceil(q.cost/3):0;
    if(worker)worker.money=(Math.round(worker.money*100)+wage*100)/100;
    i.wages+=wage;i.materials+=q.cost-wage;
    if(k==='wheat'){s.grain-=12;i.grain+=12}
    for(const [a,n] of Object.entries(q.input)){i.stock[a]-=n;i.used[a]+=n}
    i.transit.push({id:++i.serial,kind:'work',good:k,qty:q.qty,from:s.turn,until:s.turn+q.time-1,
      actor:worker?worker.name+'户':'外地工匠',worker:worker?.id||0,wage,input:q.input,cost:q.cost});
    return '开工 · '+q.label;
  }
  function mounts(s,n){
    const i=s.industry;
    if(!s.domains||!i||s.review||s.ending||!Number.isInteger(n)||n<=0||i.stock.horse<n)return false;
    i.stock.horse-=n;i.used.horse+=n;i.arms+=n;
    return true;
  }
  function tariff(s,route,batch,turn){
    const base=routes[route][2],period=Math.floor((turn-1)/10);
    const price=routes[route][3][batch]+((period+3*route+batch)%5)-2;
    const safe=(s.market.guardUntil>turn?20:0)+active(s,'fort')*8;
    const risk=Math.max(0,Math.floor((142-s.order-s.defense-safe+route*5)/8));
    const freight=base-Math.min(2,s.industry.team);
    const time=routes[route][1]-active(s,'post');
    return {price,risk,time,freight,stamp:(period+1)*10};
  }
  // 同行只接一单。商帮按净利择路，空载回程、在途占资、守备与擅长的路线均影响报价。
  function offers(s,k,mode='ship'){
    const i=s.industry,b=goods.indexOf(k),affiliated=mode!=='ship';
    if(b<0||!Object.hasOwn(modes,mode))return [];
    const qty=lots[b],buy=reserve[b],list=[];
    const employed=new Set(i.transit.map(c=>c.actor));
    const runners=affiliated?[{name:mode==='family'?'家营驼行':'暗市脚行',index:0,silver:s.privateMoney}]:i.firms;
    for(const f of runners){
      if(f.withdrawn||f.due>=8||employed.has(f.name))continue;
      for(let r=0;r<routes.length;r++){
        const q=tariff(s,r,b,s.turn),dark=mode==='shadow';
        const freight=q.freight+(affiliated&&!i.paternal?2:0)+(r===f.index%3?0:2);
        const fee=dark||i.exempt?0:2+i.levy+i.tax[r];
        const capital=buy+freight+fee;
        if(f.silver<capital)continue;
        const risk=q.risk+(dark?6:0);
        const net=q.price*qty-capital-risk-Math.ceil(q.time/8);
        list.push({...q,risk,freight,fee,net,buy,route:r,qty,actor:f.name,index:f.index,defer:!affiliated&&i.deferral,mode});
      }
    }
    return list.sort((a,b)=>b.net-a.net||i.firms[a.index].trips-i.firms[b.index].trips||a.route-b.route);
  }
  function shipment(s,k,mode){
    const i=s.industry,cap=capacity(s),best=offers(s,k,mode)[0],affiliated=mode!=='ship';
    const reason=!s.market.open?'互市暂停':i.transit.length>=cap.seats?'运力已满':
      i.stock[k]<lots[goods.indexOf(k)]?'存货不足':affiliated&&!s.fund?'须先入股驼行':
      !best?'无闲置商队或垫银不足':!affiliated&&best.net<1?'净利不足，商帮改道':'';
    return {best,reason};
  }
  function depart(s,k,mode){
    const i=s.industry,{best:q,reason}=shipment(s,k,mode);
    if(reason)return false;
    const privateRun=mode!=='ship';
    if(privateRun){
      cash(s,'private',-q.freight,'雇脚 · '+q.actor);
      conflict(s,(mode==='shadow'?'暗市出关':'关联承运')+' · '+name(k),q.buy,mode==='shadow'?'dark':'private');
    }else i.firms[q.index].silver-=q.freight;
    i.stock[k]-=q.qty;
    i.transit.push({...q,id:++i.serial,kind:'ship',good:k,from:s.turn,until:s.turn+q.time-1});
    return '发货 · '+q.actor+'赴'+routes[q.route][0];
  }
  function arrive(s,c,log){
    const i=s.industry,k=c.good,qty=c.qty;
    if(c.kind==='work'){
      i.stock[k]+=qty;i.made[k]+=qty;
      if(k==='team'||k==='works'){
        i.stock[k]-=qty;i.used[k]+=qty;
        if(k==='team')i.team++;
        else{
          i.defense++;s.market.guardUntil=Math.max(s.market.guardUntil,s.turn)+24;
        }
      }
      return '交割 '+name(k)+' × '+qty;
    }
    const aff=c.mode!=='ship',f=i.firms[c.index],dark=c.mode==='shadow';
    const quote=tariff(s,c.route,goods.indexOf(k),s.turn);
    const loss=(c.id*13+c.until*3)%50<Math.min(35,quote.risk+(dark?9:0));
    const sale=quote.price*qty,profit=sale-c.freight-c.buy-c.fee;
    c.priceAtGate=quote.price;
    if(!s.market.open&&!dark||aff&&s.privateMoney+sale<c.buy+c.fee||!aff&&f.silver+sale<c.buy+c.fee){
      i.stock[k]+=qty;
      return '未成交，退回 '+name(k)+' × '+qty;
    }
    if(loss){
      i.lost[k]+=qty;
      if(dark)conflict(s,'夹带被扣 · '+name(k),0,'dark');
      return dark?'夹带被扣，整批没收':'风沙折货，整批报损';
    }
    i.sold[k]+=qty;c.sale=sale;c.profit=profit;
    cash(s,'public',c.buy,'第'+c.id+'批 · 货款');
    const duty=c.defer?0:c.fee;
    i.assessed+=c.fee;i.duties+=duty;
    cash(s,'public',duty,'第'+c.id+'批 · 关税');
    if(aff)cash(s,'private',sale-c.buy-c.fee,'第'+c.id+'批 · 家行结余');
    else {
      f.silver+=sale-c.buy-duty;f.due+=c.fee-duty;f.trips++;
      i.trades.push({turn:s.turn,actor:c.actor,route:c.route,good:k,sale});
    }
    return routes[c.route][0]+'实销 '+sale+' 两，官收 '+(c.buy+duty)+' 两，行利 '+profit+' 两'+(c.defer?'，缓税 '+c.fee+' 两':'');
  }
  function appraisal(s){
    const i=s.industry,valid=i.trades.filter(t=>s.turn-t.turn<360);
    const total=valid.reduce((sum,t)=>sum+t.sale,0),count=new Set(valid.map(t=>t.actor)).size;
    const variety=new Set(valid.map(t=>t.good)).size;
    const roads=routes.filter((_,r)=>valid.filter(t=>t.route===r).length>=2).length;
    let tier=0;
    for(const [sales,visitors,stable,types] of [[20,1,0,1],[75,2,0,1],[150,2,1,2],[260,3,2,2],[420,4,2,3],[720,5,3,3]])
      if(total>=sales&&count>=visitors&&roads>=stable&&variety>=types)tier++;
    return {tier,total,count,roads,variety};
  }
  function exchange(s,k){
    const n=Math.floor((s.turn-1)/30);
    const price={copper:10+n%3,gold:19+(n+Math.floor(s.price||1))%5,note:15+(n+s.year)%3}[k];
    return {buy:price+1,sell:price-1,unit:{copper:'万文',gold:'两',note:'张'}[k]};
  }
  function repay(s,side){
    const i=s.industry,p=i.book[side],loan=p.loan;
    if(!loan||s[funds[side]]<loan.amount)return false;
    cash(s,side,-loan.amount,'清偿'+loan.lender);
    if(side==='public')i.stock.brick+=loan.pledge;
    else p.gold+=loan.pledge;
    if(loan.expired)i.arrears-=loan.amount;
    p.loan=null;
    return '结清'+loan.lender;
  }
  function bank(s,verb,side,k){
    const i=s.industry,p=i.book[side],available=s[funds[side]];
    if(verb==='agent'){p.agent=!p.agent;return money[side]+(p.agent?'委托账房':'亲理账务')}
    if(verb==='repay')return repay(s,side);
    if(verb==='borrow'||verb==='usury'){
      const shadow=verb==='usury',personal=side==='private',pledge=shadow?0:personal?1:4;
      if(p.loan||shadow&&!personal||(personal?p.gold:i.stock.brick)<pledge||p.closed>s.turn)return false;
      if(personal)p.gold-=pledge;else i.stock.brick-=pledge;
      const loan=p.loan={amount:shadow?51:45,principal:40,due:s.turn+(shadow?30:60),
        lender:shadow?'暗庄':'河西钱庄',pledge};
      cash(s,side,loan.principal,loan.lender+'放款');
      if(shadow)conflict(s,'私借暗庄',40,'dark');
      return money[side]+'借银';
    }
    const q=exchange(s,k),buy=verb==='buy';
    if(buy?available<q.buy:p[k]<1)return false;
    p[k]+=buy?1:-1;
    cash(s,side,buy?-q.buy:q.sell,(buy?'购入':'兑回')+currencies[k]);
    return money[side]+'兑换'+currencies[k];
  }
  function due(s,side,log){
    const i=s.industry,b=i.book[side],l=b.loan;
    if(!l||s.turn+1<l.due)return;
    if(b.agent){
      for(const k of Object.keys(currencies)){
        while(b[k]&&s[funds[side]]<l.amount)bank(s,'sell',side,k);
      }
    }
    if(l.expired&&!b.agent)return;
    if(repay(s,side)){log(money[side]+'到期还清'+l.lender+'。');return}
    if(l.expired)return;
    const forfeited=side==='public'?l.pledge*2:l.pledge*18;
    const n=Math.min(s[funds[side]],l.amount-forfeited);
    cash(s,side,-n,'违约 · 扣抵现银');
    if(side==='public')i.used.brick+=l.pledge;
    l.amount=Math.max(0,l.amount-n-forfeited);l.pledge=0;l.expired=true;
    if(!l.amount)b.loan=null;
    else i.arrears+=l.amount;
    i.defaults++;b.closed=s.turn+120;
    s.domains.alert=s.turn;
    s.trust=Math.max(0,s.trust-(side==='public'?3:1));
    log(money[side]+'违约，扣银 '+n+' 两，典当折银 '+forfeited+' 两，停贷 120 日。');
  }
  function daily(s,model,ground,log=noop){
    const i=s.industry;
    if(!s.domains||!i||i.last>=s.turn||s.review||s.ending)return;
    i.last=s.turn;
    if(i.exempt&&i.exempt<=s.turn)i.exempt=false;
    const pending=[];
    for(const c of i.transit){
      if(s.turn<c.until){pending.push(c);continue}
      c.result=arrive(s,c,log);
      i.waybills.unshift(c);
      if(i.waybills.length>64)i.waybills.pop();
      log('运单 '+c.id+' · '+c.actor+' · '+c.result+'。');
    }
    i.transit=pending;
    for(const side of Object.keys(money))due(s,side,log);
    if(s.day%30===0||i.waybills[0]?.until===s.turn||i.trades.length&&s.turn-i.trades[0].turn>=360){
      i.trades=i.trades.filter(t=>s.turn-t.turn<360);
      const a=appraisal(s);
      if(a.tier!==i.tier)log('商埠重评 · '+tiers[a.tier]+'，近一年外销 '+a.total+' 两。');
      if(i.tier>a.tier)i.vacant=s.turn;
      i.tier=a.tier;
      if(i.tier>=3&&!i.guild){i.guild=s.turn;log('驼商结社，愿出资合修驿道。')}
      if(i.vacant&&s.turn-i.vacant>=60&&!i.tier){
        i.vacant=0;
        const f=i.firms.find(v=>v.trips&&!v.withdrawn);
        if(f){f.withdrawn=true;log(f.name+'货栈久空，迁出本县。再次达县城商埠时回迁。')}
      }
      if(i.tier>=2)for(const f of i.firms)f.withdrawn=false;
    }
  }
  function act(s,id,model,ground,log=noop){
    const i=s.industry;
    if(!s.domains||!i||s.review||s.ending||typeof id!=='string')return false;
    const [cmd,k,v]=id.split(':');
    let title=false;
    if(id==='order:'+k&&Object.hasOwn(recipes,k))title=start(s,k);
    else if(Object.hasOwn(modes,cmd)&&goods.includes(k)&&id===cmd+':'+k)title=depart(s,k,cmd);
    else if(/^(buy|sell):(private|public):(copper|note|gold)$/.test(id)||/^(borrow|usury|repay|agent):(private|public)$/.test(id))title=bank(s,cmd,k,v);
    else if(id==='relief'&&i.stock.meal>=5){
      i.stock.meal-=5;i.used.meal+=5;s.market.stock+=5;title='投市面食五份';
    }else if(id==='discard:'+k&&Object.hasOwn(recipes,k)&&i.stock[k]>0){
      i.used[k]+=i.stock[k];i.stock[k]=0;title='清栈 · '+name(k);
    }else if(id==='kin'&&s.fund&&!i.paternal&&s.privateMoney>=12){
      cash(s,'private',-12,'聘亲族掌柜');i.paternal=true;title='亲属掌行';
    }else if(id==='levy' &&!i.exempt){
      i.levy=i.levy?0:2;title='每批关银改为 '+(2+i.levy)+' 两';
    }else if(/^tariff:[012]$/.test(id)&&!i.exempt){
      i.tax[k]=i.tax[k]===0?1:i.tax[k]===1?-1:0;
      title=routes[k][0]+'每批征收 '+(2+i.levy+i.tax[k])+' 两';
    }else if(id==='defer'){
      i.deferral=!i.deferral;title=i.deferral?'独立客商准缓税':'次批起照常征缴';
    }else if(id==='collect'){
      let total=0;
      for(const f of i.firms){
        const payment=Math.min(f.silver,f.due);
        if(payment>0){f.silver-=payment;f.due-=payment;total+=payment}
      }
      if(!total)return false;
      i.duties+=total;
      cash(s,'public',total,'追收关银');title='清缴关银 '+total+' 两';
    }else if(id==='guild'&&i.guild&&i.tier>=3&&i.donated!==s.year&&i.stock.brick>=4){
      const rich=i.firms.filter(f=>f.silver>=20&&f.trips&&!f.withdrawn);
      if(rich.length<2)return false;
      for(const f of rich.slice(0,2))f.silver-=5;
      i.stock.brick-=4;i.used.brick+=4;
      i.donated=s.year;i.exempt=s.turn+30;
      s.market.guardUntil=Math.max(s.turn,s.market.guardUntil)+45;
      title='商帮合资修驿 · 三十日免关银';
    }
    if(title)log('产业 · '+title+'。');
    return title;
  }
  function summary(s){
    const i=s.industry;
    return tiers[i.tier]+' · 在途 '+i.transit.length+' 批 · 成马 '+i.stock.horse+' 匹';
  }
  const card=(title,body)=>'<div class="dm-card"><h3>'+title+'</h3>'+body+'</div>';
  const note=t=>'<p class="dm-note">'+t+'</p>';
  const row=t=>'<div class="dm-row">'+t+'</div>';
  const day=(s,t)=>s.year-Math.floor((s.turn-1)/360)+Math.floor((t-1)/360)+'年'+(Math.floor((t-1)%360/30)+1)+'月'+((t-1)%30+1)+'日';
  function workPage(s,ui){
    const i=s.industry,cap=capacity(s);
    const line=k=>{
      const {label,qty,cost,time,reason,input}=order(s,k);
      return '<tr><td>'+label+' · 存 '+i.stock[k]+'</td><td>'+(pretty(input)||(k==='wheat'?'官粮 12 石':'外采'))+
        '</td><td>'+cost+' 两 / '+time+' 日</td><td>'+ui.act('order:'+k,(k==='works'?'修驿':label+' × '+qty),!!reason,reason||'按批开工')+
        (reason?' <small>'+reason+'</small>':'')+'</td></tr>';
    };
    const activeLoad=i.transit.map(c=>'<p>第 '+c.id+' 批 · '+c.actor+'　'+name(c.good)+' × '+c.qty+' → '+
      (c.kind==='ship'?routes[c.route][0]:'本县')+'　'+day(s,c.until)+'交割</p>').join('');
    return card('县营货栈 '+cap.used+' / '+cap.storage+'　运力 '+i.transit.length+' / '+cap.seats,
      note('采购、加工、离县共用驮位。货物交割后可用。运转中的工坊缩短加工期，义仓和转运仓扩容。')+
      (activeLoad||note('暂无在途批次。'))+'<table><thead><tr><th>货品 / 现存</th><th>每批原料</th><th>工本 / 耗时</th><th>出货</th></tr></thead><tbody>'+
      Object.keys(recipes).map(line).join('')+'</tbody></table>'+
      note('面食可投市。马匹可供军，组队后运力永久 +1，最多加四队。修驿延长商路巡护 24 日。')+
      row(ui.act('relief','投市面食 × 5',i.stock.meal<5)+ui.jump('border','边防用马'))+
      note('货栈拥挤时可整批弃货，无法收回。')+
      row(Object.keys(recipes).filter(k=>i.stock[k]>0).map(k=>ui.act('discard:'+k,'弃'+name(k)+' × '+i.stock[k])).join('')));
  }
  function tradePage(s,view,ui){
    const i=s.industry,a=appraisal(s),k=goods.includes(view.good)?view.good:'meal';
    const options=goods.map((g,b)=>ui.pick('good',g,name(g)+' '+i.stock[g]+' / '+lots[b],k===g)).join('');
    const plan=Object.keys(modes).map(m=>{
      const {best:q,reason}=shipment(s,k,m);
      return '<p>'+ui.act(m+':'+k,modes[m]+'发货',!!reason,reason)+(q?' '+q.actor+' → '+routes[q.route][0]+'，预利 '+q.net+' 两':'')+
        (reason?' · '+reason:'')+'</p>';
    }).join('');
    const bids=offers(s,k);
    return '<div class="dm-grid">'+card('报价 · '+name(k)+'每批货款 '+reserve[goods.indexOf(k)]+' 两',
      row(options)+note('各路择净利最高的商帮，旬末换价，到站照当地行情结银。运费先由商行垫付。')+
      '<table><tr><th>商路</th><th>单价</th><th>行程</th><th>运 / 税 / 险</th><th>预利</th></tr>'+
      routes.map(([place],r)=>{
        const q=bids.find(v=>v.route===r);
        return q?'<tr><td>'+place+'</td><td>'+q.price+'</td><td>'+q.time+' 日</td><td>'+q.freight+' / '+q.fee+' / '+q.risk+'</td><td>'+q.net+'</td></tr>':'';
      }).join('')+'</table>'+note('净利已扣资金占用。守备薄弱、风沙或夹带会增大损失。停市退货不退运费。')+plan)+
      card(tiers[a.tier]+' · 七级中的第 '+(a.tier+1)+' 级',
        '<p>近一年实销 '+a.total+' 两，独立商号 '+a.count+' 家，稳定商道 '+a.roads+' 条，货类 '+a.variety+' 种。</p>'+
        note('每条商道至少两笔才算稳定。家行、暗市和关联交易均不计入。')+
        row(ui.act('levy',i.levy?'恢复常征':'每批加征 2 两',!!i.exempt)+
          ui.act('guild','合修商道',a.tier<3||i.donated===s.year||i.stock.brick<4,'达到州府要市后每年一次，支建材 4 份。'))+
        note('合修由两商帮各出 5 两，巡护 45 日，免税 30 日。'+(i.exempt?'至 '+day(s,i.exempt)+' 恢复。':''))+
        i.firms.map(f=>'<p>'+f.name+' · '+f.silver+' 两　实销 '+f.trips+' 批'+(f.due?' · 欠 '+f.due+' 两':'')+(f.withdrawn?' · 已迁出':'')+'</p>').join(''))+'</div>'+
      card('关银 · 应收 '+i.assessed+' 两，实收 '+i.duties+' 两',
        row(routes.map(([label],r)=>ui.act('tariff:'+r,label+' '+(2+i.levy+i.tax[r])+' 两',!!i.exempt,'点按轮换常例、加征、减免')).join('')+
        ui.act('defer',i.deferral?'恢复现征':'准予缓缴')+ui.act('collect','追收欠税',i.assessed===i.duties))+
        note('按商路轮换常例、加征一两或减免一两。发运时定税，欠八两停发新单，家行不得缓缴。'));
  }
  function bankPage(s,ui){
    const i=s.industry;
    return '<div class="dm-grid">'+Object.keys(money).map(side=>{
      const b=i.book[side],l=b.loan,p=side==='private';
      return card(money[side]+' · 银 '+s[funds[side]]+' 两',
        note('每月重估，买卖价有差。到期先还银，受托账房可自动兑回票金。')+
        Object.entries(currencies).map(([k,v])=>{
          const q=exchange(s,k);
          return row(v+' '+b[k]+q.unit+ui.act('buy:'+side+':'+k,'购 '+q.buy+' 两',s[funds[side]]<q.buy)+
            ui.act('sell:'+side+':'+k,'兑 '+q.sell+' 两',!b[k]));
        }).join('')+
        '<h4>借贷与抵押</h4>'+row(ui.act('agent:'+side,b.agent?'收回委托':'委托账房'))+
        (l?'<p>'+l.lender+' · '+day(s,l.due)+(l.expired?' 已逾期':' 到期')+'，应还 '+l.amount+' 两。</p>'+ui.act('repay:'+side,'立即结清',s[funds[side]]<l.amount):
          b.closed>s.turn?note('停贷至 '+day(s,b.closed)):note('押'+(p?'黄金 1 两':'建材 4 份')+'借 40 两，60 日还 45 两。逾期扣银扣押物，限贷 120 日。')+
          row(ui.act('borrow:'+side,'向钱庄借银',p?b.gold<1:i.stock.brick<4)+(p?ui.act('usury:private','暗庄借 40 · 30 日还 51'):'')))+
        (p?note('到官署入股驼行，再办家营。亲属掌行使每批运费少 2 两，暗市夹带免税，案卷可追查。')+
          ui.act('kin',i.paternal?'亲属已掌行':'聘亲属 · 12 两',i.paternal||!s.fund||s.privateMoney<12):''));
    }).join('')+'</div>';
  }
  function ledgerPage(s,ui){
    const i=s.industry;
    return card('交割底单 · 近 64 批',note('累计工本中住户实领 '+i.wages+' 两，外购用银 '+i.materials+' 两。')+(i.waybills.map(c=>'<p>第 '+c.id+' 批 · '+day(s,c.from)+' 至 '+day(s,c.until)+'　'+c.actor+' · '+name(c.good)+' × '+c.qty+'　'+c.result+(c.wage?' · 工钱 '+c.wage+' 两':'')+'</p>').join('')||note('尚无交割。')))+
      card('产业收支 · 官库净 '+i.balance.public+'　家账净 '+i.balance.private+' 两',note('仅列本署银两，俸禄、税粮与入股另见官署总账。')+
        i.ledger.map(l=>'<p>'+day(s,l.turn)+'　'+money[l.side]+' · '+l.reason+'　'+(l.n>0?'+':'')+l.n+' 两　余 '+l.after+'</p>').join(''))+
      card('关联披露 · '+i.conflicts.length+' 笔',ui.jump('justice','调阅公案')+i.conflicts.slice(-16).reverse().map(l=>'<p>'+day(s,l.turn)+' · '+l.title+'　'+l.amount+' 两</p>').join(''));
  }
  function render(s,view,ui){
    const options={work:'工造',trade:'驼商',bank:'钱庄',ledger:'交割与分账'};
    const tab=Object.hasOwn(options,view.tab)?view.tab:'work';
    return row(Object.entries(options).map(([k,title])=>ui.pick('tab',k,title,tab===k)).join('')+summary(s))+
      (tab==='work'?workPage(s,ui):tab==='trade'?tradePage(s,view,ui):tab==='bank'?bankPage(s,ui):ledgerPage(s,ui));
  }
  root.ReignIndustry={init,daily,act,render,summary,capacity,appraisal,mounts,offers,order,exchange,recipes};
})(globalThis);
