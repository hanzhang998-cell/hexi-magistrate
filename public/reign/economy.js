// 田粮、商旅与月计。农户逐家持有钱粮，其他住户按城镇合计口粮，商队在途粮独立存放。
(function (root) {
  'use strict';
  const land = [
    ['willow','柳湾村',[6,6,6,6]],
    ['bridge','桥头村',[5,5,4,4]],
    ['other','东渠沿岸',[9,9,9,9,9,9,8,8,8]]
  ];
  const taxes = {
    light:{ name:'轻赋', fee:.23, share:10 },
    normal:{ name:'常赋', fee:.32, share:15 },
    heavy:{ name:'加征', fee:.43, share:21 }
  };
  // 名录次序也是银根紧张时的拨付次序。月费预付，实际收益只计已拨且仍在地籍的座数。
  const facilities={
    well:     {upkeep:2,limit:6,effect:'未灌田每户全年增产约0.4石，随农时累计，最多6井。'},
    clinic:   {upkeep:3,limit:2,effect:'缺粮月每座可挽留1户，上限2户。'},
    school:   {upkeep:3,limit:2,effect:'安定且有空宅时每月多迁入1户，最多2户。'},
    workshop: {upkeep:4,limit:4,effect:'田籍每户每旬多领工钱0.01两，最多增加0.04两。'},
    watch:    {upkeep:2,limit:3,effect:'商队通行所需治安降低3点，最多降低9点。'},
    granary:  {upkeep:2,limit:2,effect:'市粮不足时每月拨官粮至多15石入市，两仓共30石，留足常粮22石。'},
    post:     {upkeep:3,limit:2,effect:'新发商队路程缩短1日，最多缩短2日。'},
    guild:    {upkeep:3,limit:2,effect:'农家售粮分成提高2个百分点，最多提高4个百分点。'},
    bazaar:   {upkeep:5,limit:2,effect:'开市成交额另征2%商税，每座每月最多12两，限2座。'},
    academy:  {upkeep:5,limit:1,effect:'学田减赋，农户两季实缴粮税降低2个百分点，限1座。'},
    depot:    {upkeep:3,limit:2,effect:'新调官粮提前2日抵县，最多提前4日。'},
    court:    {upkeep:5,limit:1,effect:'全县满400户时每月节省常费8两，限1座。'},
    inspect:  {upkeep:4,limit:1,effect:'商会享有优先购地权时，压低加价0.10两，农家分成恢复4个百分点，限1座。'},
    customs:  {upkeep:5,limit:1,effect:'新商队运量最多增加8石，到货每满20石征关税1两，每月最多10两，限1座。'},
    fort:     {upkeep:6,limit:1,effect:'商队通行所需边防降低10点，限1座。'}
  };
  const ids=Object.keys(facilities);
  const round = n => Math.round(n*100)/100;
  const clamp = (n,lo,hi) => Math.max(lo,Math.min(n,hi));
  const built = (s,k) => s.buildings[k] || 0;
  const capacity = s => s.living?ReignHomes.capacity(s):
    s.market.housing + built(s,'house')*8 + (s.city?.extraHomes||0) + (s.frontier?.shade||0)*2;
  const count = (s,k) => clamp(Math.floor(built(s,k)),0,facilities[k].limit);
  const running = (s,k) => s.market.services?Math.min(s.market.services.byKind[k]||0,count(s,k)):0;
  const guarded = s => s.turn < s.market.guardUntil;
  const monopoly = s => s.water?.guild==='accepted';
  const noLog = () => {};

  function operations(s) {
    const byKind={};
    let total=0,active=0,upkeep=0;
    for(const k of ids){
      const n=count(s,k);
      total+=n;
      upkeep+=n*facilities[k].upkeep;
      byKind[k]=running(s,k);
      active+=byKind[k];
    }
    const paid=s.market.services?.paid||0;
    const summary='设施运转 '+active+'/'+total+' 座，月需 '+upkeep+' 两，本期已拨 '+paid+' 两。'+
      (total>active?'尚有 '+(total-active)+' 座待月底拨款。':'');
    return {byKind,total,active,upkeep,paid,summary};
  }

  // 拆建后削减名额，不退回本期拨款。重建同类设施也须等下期重新核拨。
  function reconcile(s) {
    const current=s.market.services;
    if(current)for(const k of ids)current.byKind[k]=running(s,k);
  }

  function fundServices(s,log) {
    const current={byKind:{},paid:0,released:0,cargo:0,surcharge:0};
    let required=0;
    for(const k of ids){
      const n=count(s,k),cost=facilities[k].upkeep;
      required+=cost*n;
      current.byKind[k]=Math.min(n,Math.floor((s.money-current.paid)/cost));
      current.paid+=cost*current.byKind[k];
    }
    if(!required){
      delete s.market.services;
      return;
    }
    spend(s,current.paid);
    s.market.services=current;
    const state=operations(s);
    log('下月拨款。'+state.summary+(current.paid<required?'库银不足，按名录先后开办。':''));
  }

  function accounts() {
    return { revenue:0, expense:0, grainIn:0, grainOut:0, monthRevenue:0, monthExpense:0,
      pending:0, workdays:0, rations:0, householdFood:0, townFood:0, taxShortfall:0,
      hungryDays:0, monthPeak:0 };
  }

  function init(s) {
    if(s.market && s.families)return;
    s.tax = Object.hasOwn(taxes,s.tax) ? s.tax : 'normal';
    s.output = 0;
    s.price = s.drought ? 2.12 : 1.64;
    s.finance = accounts();
    s.families = [];
    // 有固定户号的家庭跨年沿用，分田顺序和县域地籍保持一致。
    let field=0;
    for(const [area,,counts] of land) {
      let index=0;
      for(const count of counts) {
        field++;
        for(let k=0;k<count;k++) {
          const id=s.families.length+1;
          const name='张王李马曹赵安杨高宋周陈冯郭许杜'[id%16]+
            '永文怀成玉景春定守茂明长江廷荣福'[Math.floor(id/16)]+
            '安德和民兴山丰平顺良义昌'[id%12];
          s.families.push({id,field,area,index:++index,name,water:false,
            grain:round((s.drought?.65:1)*(.48+(id*31%54)*.09)),
            money:round(.94+(id*137%420)/100),income:0,harvest:0,hungry:0,growth:0});
        }
      }
    }
    s.market={year:s.year,lastTurn:s.turn-1,stock:Math.round(s.homes*(s.drought?.49:.76)),
      open:true,housing:Math.max(460,s.homes+24),caravans:[],serial:0,guardUntil:0,
      arrivals:0,diverted:0,divertedGrain:0,dispatched:0,openingCargo:0,unfed:0,sales:0,
      lastArrival:0,peak:0,shortage:0,reliefUntil:0,buyUntil:0,tradeUntil:0,taxUntil:0};
    irrigate(s);
    dispatch(s,false);
  }

  function irrigate(s) {
    for(const f of s.families)f.water=s.domains&&s.watershed?!!s.watershed.wet[f.id]:f.index<=s.fields[f.area];
  }

  function register(s) {
    const rows=[];
    for(const [area,label,counts] of land)counts.forEach((homes,i)=>{
      rows.push({field:rows.length+1,area,label:label+'第'+(i+1)+'田',homes,
        water:0,grain:0,money:0,harvest:0,hungry:0});
    });
    for(const f of s.families) {
      const row=rows[f.field-1];
      if(s.domains&&s.watershed?f.water:f.index<=s.fields[f.area])row.water++;
      row.grain=round(row.grain+f.grain);
      row.money=round(row.money+f.money);
      row.harvest+=f.harvest;
      if(f.hungry)row.hungry++;
    }
    return rows;
  }

  // 商人按出发地的报价和县内余粮决定发货量。开市、加派护卫都不会使货物提前入库。
  const officialDays=s=>12-running(s,'depot')*2;
  function dispatch(s,official) {
    const m=s.market;
    const demand=s.homes*.69-m.stock;
    const stalls=Math.min(5,built(s,'shop'));
    const roads=Math.min(5,Math.floor(built(s,'road')/6)+built(s,'bridge'));
    const duration=official?officialDays(s):13-roads-running(s,'post');
    const grain=official?60:Math.round(clamp(57+demand*.23+stalls*3+
      (s.scenario==='trade'?11:0)+(guarded(s)?11:0)+8*running(s,'customs'),24,117));
    if(!official && (!m.open || m.stock>s.homes*1.14))return;
    m.caravans.push({id:++m.serial,grain,public:official,due:s.turn+duration-(official?1:0),
      route:official?'官运粮车':'西出商道',rerouted:false});
    m.dispatched+=grain;
  }

  function transport(s,log) {
    const m=s.market;
    for(const c of m.caravans) {
      if(!c.public && !c.rerouted) {
        const unsafe=!guarded(s)&&(s.order<45-3*running(s,'watch')||s.defense<35-10*running(s,'fort'));
        const cheap=s.price<1.06 && m.stock>s.homes*.94;
        if(!m.open||unsafe||cheap) {
          c.rerouted=true;
          c.route='改道邻州';
          m.diverted++;
          m.divertedGrain+=c.grain;
          const cause=!m.open?'互市已停':unsafe?'商路不靖':'本县粮价太低';
          log(cause+'，第'+c.id+'队携粮'+c.grain+'石改道邻州。');
        }
      }
      if(c.rerouted || c.due>s.turn)continue;
      m.arrivals+=c.grain;
      m.lastArrival=s.turn;
      if(c.public) {
        s.grain+=c.grain;
        s.finance.grainIn+=c.grain;
        log('官运粮车抵县，'+c.grain+'石已入常平仓。');
      }else{
        m.stock=round(m.stock+c.grain);
        if(running(s,'customs'))m.services.cargo+=c.grain;
        log('第'+c.id+'队到市卸粮'+c.grain+'石，市存'+Math.floor(m.stock)+'石。');
      }
    }
    m.caravans=m.caravans.filter(c=>c.due>s.turn);
    if(s.turn%15===0)dispatch(s,false);
  }

  // 两季在田期间逐日累计生长，夏收占四成二。收获前临时调闸只影响当日。
  function crops(s,log) {
    if(s.day>270)return;
    const share=s.day<=150?.42/150:.58/120;
    const farm=Math.min(20,built(s,'farm'))*.38+Math.min(5,s.frontier?.fields||0)*.12;
    const seepage=(s.domains&&s.watershed?0:Math.min(24,built(s,'canal'))*.08)+running(s,'well')*.4;
    const harvest=s.day===150||s.day===270;
    const shareDue=taxes[s.tax].share-running(s,'academy')*2;
    let gross=0,dues=0;
    for(const f of s.families) {
      const yieldRate=f.water?(s.drought?23:26.1):(s.drought?4.7:11.3);
      const land=s.domains&&s.villages?ReignVillages.factor(s,f):1;
      const weather=s.domains&&s.watershed?ReignWatershed.factor(s,f):1;
      f.growth+=(yieldRate+farm+(f.water?0:seepage))*(.92+(f.id*23%17)*.01)*share*land*weather;
      if(!harvest)continue;
      // 实收以户计，田赋按累计量取整，确保分粮、仓粮与记入年考的产出一致。
      const amount=Math.round(f.growth);
      f.growth=0;
      gross+=amount;
      const tax=Math.round(gross*shareDue/100)-dues;
      dues+=tax;
      f.harvest+=amount;
      f.grain=round(f.grain+amount-tax);
    }
    if(!harvest)return;
    s.output+=gross;
    s.grain+=dues;
    s.finance.grainIn+=dues;
    log((s.day===150?'夏收':'秋收')+gross+'石，农家留粮'+(gross-dues)+'石，田赋入仓'+dues+'石。');
  }

  const inspected=s=>monopoly(s)&&running(s,'inspect')>0;
  const sellerShare=s=>(monopoly(s)?(inspected(s)?70:66):74)+running(s,'guild')*2;
  function households(s,log) {
    const m=s.market,book=s.finance;
    const openingSales=m.sales;
    // 义仓转粮只动官仓和市存。留足本月常粮，真正卖出时才记入成交额。
    if(running(s,'granary') && m.stock<s.homes*.02){
      const release=Math.min(15*running(s,'granary')-m.services.released,Math.floor(s.grain)-22);
      if(release>0){
        spend(s,0,release);
        m.services.released+=release;
        m.stock=round(m.stock+release);
        log('义仓拨官粮'+release+'石入市，余官粮'+s.grain+'石。');
      }
    }
    if(s.water?.lastWork===s.turn)book.workdays++;
    // 每旬卖余粮、结工钱，存粮将尽时再按当日市价购粮。冬季多留来年夏收前的口粮。
    if(s.day%10===0) {
      // 工坊月费每座4两，其中3.6两在三个旬日按120户发放。
      const wage=.21+Math.min(5,built(s,'shop'))*.014+book.workdays*.014+running(s,'workshop')*.01;
      const share=sellerShare(s)/100;
      book.workdays=0;
      const reserve=s.day>=270?5.1:s.day>=150?2.56:3.2;
      for(const f of s.families) {
        const sold=Math.max(0,round(f.grain-reserve));
        const rural=s.domains&&s.villages?.rows[f.id-1];
        const earned=round((rural?.sick||rural?.displaced?0:wage)+sold*s.price*share);
        f.income=round(f.income+earned);
        f.money=round(Math.max(0,f.money+earned-.102));
        f.grain=round(f.grain-sold);
        m.stock=round(m.stock+sold);
      }
    }
    let eaten=0,hungry=0;
    // 每日轮换购粮顺序，断粮时不让固定户号优先。
    const n=s.families.length;
    for(let i=0;i<n;i++) {
      const f=s.families[(i+s.turn)%n];
      if(f.grain<.02 || (f.grain<.3 && s.day%10===0)) {
        const qty=Math.min(.64,m.stock,Math.floor(f.money*100/s.price)/100);
        if(qty>=.02){
          const paid=round(qty*s.price);
          f.money=round(f.money-paid);
          f.grain=round(f.grain+qty);
          m.stock=round(m.stock-qty);
          m.sales+=paid;
        }
      }
      const rural=s.domains&&s.villages?.rows[f.id-1];
      const need=(rural?.sick||rural?.displaced) ? .03 : .02;
      const food=Math.min(need,f.grain);
      f.grain=round(f.grain-food);
      f.hungry=food<need?f.hungry+1:0;
      if(f.hungry)hungry++;
      eaten+=food;
    }
    if(hungry>=8&&m.peak<8)log('乡里报饥，已有'+hungry+'户断粮。'+
      (m.stock<.02?'市上无粮，可派兵护商或开仓。':'农家缺钱买粮，可在市易开仓赈济。'));
    m.peak=Math.max(m.peak,hungry);
    m.shortage+=hungry;
    book.hungryDays+=hungry;
    book.householdFood=round(book.householdFood+eaten);
    const demand=round(Math.max(0,s.homes-n)*.016);
    const sold=Math.min(demand,m.stock);
    m.stock=round(m.stock-sold);
    m.sales=round(m.sales+sold*s.price);
    const markets=running(s,'bazaar');
    if(markets && m.open){
      const tax=(m.sales-openingSales)*.02*markets;
      m.services.surcharge+=Math.max(0,Math.min(tax,markets*12-m.services.surcharge));
    }
    book.townFood=round(book.townFood+sold);
    if(sold<demand)m.unfed++;
    const target=clamp(1.64+(1-m.stock/(s.homes*.68))*1.21+
      (s.drought?.22:0)+(monopoly(s)?(inspected(s)?.09:.19):0)+(m.stock<demand*6?.56:0),.93,3.89);
    const goal=s.society?SocietyTrade.price(s,target):target;
    s.price=round(.83*s.price+.17*goal);
  }

  function spend(s,money,grain=0) {
    s.money-=money;
    s.grain-=grain;
    s.finance.expense+=money;
    s.finance.pending+=money;
    s.finance.grainOut+=grain;
  }

  function monthly(s,log) {
    const m=s.market,book=s.finance,rate=taxes[s.tax];
    let dues=0,hungry=0;
    for(const f of s.families) {
      const tax=Math.min(rate.fee,f.money);
      f.money=round(f.money-tax);
      dues+=tax;
      if(f.hungry)hungry++;
    }
    const urban=Math.max(0,s.homes-s.families.length);
    const urbanTax=rate.fee*urban*(1-m.unfed/45);
    const commerce=m.open?Math.round(m.sales*.024)+3*Math.min(8,built(s,'shop')):0;
    // 只核销开市成交与抵县商粮，官运、在途与改道均不计关税。
    const marketTax=Math.floor((m.services?.surcharge||0)+1e-9);
    const duty=Math.min(10,Math.floor((m.services?.cargo||0)/20));
    const income=Math.floor(dues+urbanTax)+commerce+marketTax+duty;
    book.taxShortfall=round(book.taxShortfall+Math.max(0,s.homes*rate.fee-dues-urbanTax));
    s.money+=income;
    book.revenue+=income;
    const saving=s.homes>=400?running(s,'court')*8:0;
    const upkeep=92+Math.ceil((built(s,'road')+built(s,'canal')+built(s,'wall'))/12)-saving;
    const pay=Math.min(s.money,upkeep), rations=Math.min(s.grain,22);
    spend(s,pay,rations);
    book.rations+=rations;
    const scarce=hungry>=8||m.shortage>=180||m.unfed>=3||s.price>2.62;
    const strife=pay<upkeep||rations<22;
    const comfortable=!scarce&&!strife&&s.price<1.95&&s.order>=45;
    let mood=s.tax==='light'?1:s.tax==='heavy'?-2:0;
    if(comfortable&&s.trust<84)mood++;
    if(scarce)mood-=2+Math.ceil((hungry+m.unfed)/19);
    if(strife)mood-=3;
    s.trust=clamp(s.trust+mood,0,100);
    const patrol=!m.open&&s.order<68?1:0;
    s.order=clamp(s.order+patrol-(scarce?1:0)-(strife?2:0),0,100);
    let change=0;
    if(scarce||strife||s.trust<38||s.order<38)change=-2-Math.ceil((hungry+m.unfed)/12)+
      (scarce?running(s,'clinic'):0);
    else if(comfortable&&s.trust>=56&&s.tax!=='heavy')change=1+
      Number(m.open&&(built(s,'shop')>0||s.scenario==='trade'))+
      Number(s.irrigated>=88)+Number(s.trust>=80&&built(s,'shop')>=3)+running(s,'school');
    if(change>0)change=Math.min(change,Math.max(0,capacity(s)-s.homes));
    if(s.homes>capacity(s))change=Math.min(change,Math.max(-2,capacity(s)-s.homes));
    change=Math.max(s.families.length-s.homes,change);
    s.homes+=change;
    if(marketTax||duty||saving)log('大市商税增收'+marketTax+'两，互市关征银'+duty+'两，府衙节支'+saving+'两。');
    fundServices(s,log);
    book.monthRevenue=income;
    book.monthExpense=book.pending;
    book.pending=0;
    log('月计收税'+income+'两，支银'+book.monthExpense+'两、常粮'+rations+
      '石。'+(strife?'钱粮不足，差役欠饷。':'')+(m.peak?'单日最多'+m.peak+'户断粮，月末'+hungry+'户。':'')+
      (change>0?'迁入'+change+'户。':change<0?'迁出'+(-change)+'户。':'户数未变。'));
    book.monthPeak=m.peak;
    m.peak=0;
    m.shortage=0;
    m.unfed=0;
    m.sales=0;
  }

  function daily(s,log=noLog) {
    if(s.turn<=s.market.lastTurn)return;
    s.market.lastTurn=s.turn;
    irrigate(s);
    transport(s,log);
    crops(s,log);
    households(s,log);
    if(s.day%30===0)monthly(s,log);
  }

  function newYear(s) {
    if(s.market.year===s.year)return;
    s.output=0;
    for(const f of s.families){f.income=0;f.harvest=0}
    s.finance=accounts();
    const openingCargo=s.market.caravans.reduce((a,c)=>a+(c.rerouted?0:c.grain),0);
    Object.assign(s.market,{year:s.year,arrivals:0,diverted:0,divertedGrain:0,dispatched:0,openingCargo});
  }

  const priceOfOrder = s => Math.ceil(60*(s.price+.17));
  function options(s) {
    const m=s.market;
    const wait=until=>until>s.turn?'尚需'+(until-s.turn)+'日':'';
    const short=amount=>s.money<amount?'库银不足':'';
    const buy=priceOfOrder(s);
    const list=[
      {id:'relief',title:'开仓赈济',desc:'支银12两、粮48石。先给最缺粮的农户补足一月口粮，余粮投市。',
        disabled:wait(m.reliefUntil)||short(12)||(s.grain<48?'仓粮不足':'')},
      {id:'buy',title:'外调仓粮',desc:'付银'+buy+'两，官运60石，'+officialDays(s)+'日后入仓。调粮不受互市开闭影响。',
        disabled:wait(m.buyUntil)||short(buy)},
      {id:'guard',title:'派兵护商',desc:'支银42两，护送商队60日。防改道并增加运量，已改道者不追回。',
        disabled:wait(m.guardUntil)||short(42)||(!m.open?'须先恢复互市':'')},
      m.open?{id:'close',title:'暂停互市',desc:'来商改道，商税停征。治安低于68时每月恢复1点，30日后可再开市。',disabled:wait(m.tradeUntil)}:
        {id:'open',title:'恢复互市',desc:'恢复来商及商税，需等待下一队到货。30日后可再停市。',disabled:wait(m.tradeUntil)}
    ];
    for(const [id,r] of Object.entries(taxes)){
      const effect=id==='light'?'每月民心加1':id==='heavy'?'每月民心减2，迁入放缓':'按常例征收';
      list.push({id,title:r.name,desc:'每户月纳'+r.fee+'两，收成纳粮'+r.share+'%。'+effect+'，60日后可改。',
        disabled:s.tax===id?'现行税则':wait(m.taxUntil)});
    }
    return list;
  }

  function act(s,id,log=noLog) {
    const choice=options(s).find(x=>x.id===id);
    if(!choice||choice.disabled)return false;
    const m=s.market;
    if(id==='relief') {
      spend(s,12,48);
      m.reliefUntil=s.turn+30;
      let left=48,recipients=0;
      const need=s.families.filter(f=>f.grain<.6).sort((a,b)=>a.grain-b.grain);
      for(const f of need){
        const qty=Math.min(round(.6-f.grain),left);
        if(!qty)break;
        left=round(left-qty);
        f.grain=round(f.grain+qty);
        if(f.grain>=.02)f.hungry=0;
        recipients++;
      }
      m.stock=round(m.stock+left);
      log('赈粮48石，'+recipients+'户领粮，余'+left+'石调往市集。核销运费12两。');
    }else if(id==='buy'){
      const cost=priceOfOrder(s);
      spend(s,cost);
      dispatch(s,true);
      m.buyUntil=s.turn+30;
      log('拨银'+cost+'两调粮60石，官运在途'+officialDays(s)+'日。');
    }else if(id==='guard'){
      spend(s,42);
      m.guardUntil=s.turn+60;
      log('支银42两派兵沿商道护送60日。');
    }else if(id==='close'||id==='open'){
      m.open=id==='open';
      m.tradeUntil=s.turn+30;
      log(m.open?'恢复互市，候商队入城。':'暂停互市，暂缓征收商税。');
    }else{
      s.tax=id;
      m.taxUntil=s.turn+60;
      log('改行'+taxes[id].name+'，从下次月计及收粮时执行。');
    }
    return true;
  }

  function summary(s) {
    return taxes[s.tax].name+' · 粮价每石'+s.price.toFixed(2)+'两 · 今岁收粮'+s.output+'石';
  }

  function details(s) {
    const m=s.market,book=s.finance;
    const hungry=s.families.filter(f=>f.hungry);
    const result=[
      '全县'+s.homes+'户，可容'+capacity(s)+'户。田籍120户，'+hungry.length+'户断粮。',
      '市存'+Math.floor(m.stock)+'石。'+(m.open?'互市开放':'互市停办')+
        (guarded(s)?'，护送还余'+(m.guardUntil-s.turn)+'日':'')+'。今岁到货'+m.arrivals+'石，改道'+m.diverted+'队。',
      (s.living?'上月税租合计':'上月税入')+book.monthRevenue+'两，实支'+book.monthExpense+'两。'+
        (s.living?'今岁税入'+(book.revenue-(book.rentRevenue||0))+'两、官租'+(book.rentRevenue||0):'今岁税入'+book.revenue)+
        '两，本署支银'+book.expense+'两。',
      '本署入仓'+book.grainIn+'石，支粮'+book.grainOut+'石。五月、九月末各收一季，按生长期得水计产。',
      '上月单日最多'+book.monthPeak+'户断粮，本月至今最多'+m.peak+'户。每旬结算卖粮款与工钱。'
    ];
    if(hungry.length)result.splice(1,0,m.stock<.02?'市上无余粮可买，可护商或开仓救急。':
      '断粮户中有'+hungry.filter(f=>f.money<s.price*.02).length+'户买不起今日口粮，可开仓赈济。');
    for(const c of m.caravans)result.push('第'+c.id+'队 · '+c.route+' · '+c.grain+'石'+
      (c.rerouted?'，不在本县卸货':'，还需'+Math.max(0,c.due-s.turn+1)+'日'));
    const state=operations(s);
    if(state.total)result.push(state.summary+'月末先付常费，再按名录逐座拨下月费用。');
    if(s.frontier)result.push('林荫宅 '+s.frontier.shade+' 座，额外容纳 '+(s.frontier.shade*2)+' 户。临水田 '+s.frontier.fields+' 块，至多计 5 田，每田使田籍每户全年另增产约 0.12 石。');
    if(monopoly(s)&&!inspected(s)&&!running(s,'guild'))result.push('商会优先购地，货栈租费推高粮价，农家卖粮所得从市价的74%减至66%。');
    else if(monopoly(s)||running(s,'guild'))result.push((monopoly(s)?'商会优先购地，货栈租费推高粮价。':'')+
      '农家卖粮所得为市价的'+sellerShare(s)+'%。');
    return result;
  }

  root.ReignEconomy={init,irrigate,register,daily,newYear,options,act,summary,details,
    facilities,operations,capacity,reconcile};
})(globalThis);
