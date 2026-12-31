// 县内政令、经办与复核。公文保留经办时的身份、经费与证据，后任不能覆盖原判。
(function(root){
  'use strict';
  const noop=()=>{};
  const people=[
    ['何崇','朝廷派遣','边军旧吏，熟军律','署任',84,82,1],
    ['孟云生','科举','明经及第，长于账簿','荐任',87,76,0],
    ['陈碧','举荐','行会举荐，惯办赈济','荐任',78,57,0],
    ['秦岳','访贤','西市牙人出身，家中负债','直聘',83,29,0],
    ['谢文','私聘','旧东家为粮商，善辞令','私聘',72,41,0],
    ['田牧','军中提拔','戍卒出身，勇于任事','直聘',74,80,0],
    ['罗春','官学','乡学助教，熟悉村籍','直聘',67,88,0],
    ['张梁','自荐','游历商道，与驼行相熟','直聘',54,48,0],
    ['卫棠','家族推荐','同乡亲眷，熟悉庄产','私聘',62,62,0]
  ];
  const areas={market:'东市',village:'柳湾',pass:'关驿'};
  const policies={
    patrol:['巡街盘查','治安','order',2],
    relief:['散粟安民','民心','trust',2],
    muster:['巡边整备','边防','defense',2]
  };
  const modes={self:['亲办',0,0],cautious:['谨慎',4,1],normal:['常规',6,2],trust:['放权',8,2],full:['托管',12,3],custom:['自订',6,1]};
  const powers=['不授权','查验','代决','便宜行事'];
  const tiers=['县内','跨县','重大会审'];
  const seals={draft:'拟稿',live:'施行',paused:'暂停',closed:'期满',void:'废止'};
  const verdicts={open:'待查',assigned:'交办',innocent:'驳回',guilty:'坐实',referred:'上呈',sealed:'结卷'};
  const leads={
    theft:['库银失窃','交接时库银短少，押运脚夫被指监守自盗。','夜值见脚夫折返库门，手提裹布。','封识与脚夫家中起获的银锭相符。',true],
    lease:['东市重租','店户持半契报称牙人擅改租银。','铺保称新价已议定。','官存旧契墨迹早于增租，补写笔迹不合。',true],
    loss:['工役短发','领工报称批银足数，坊民却未领足工钱。','经办家人作保，称点验无误。','库单、领讫和工名册查出短款。',true],
    private:['家行承运','驼队领有家帖，疑有低价私购。','同行指称货价远低于官定底价。','官定底价与出栈单相符，无短价。',false],
    debt:['私借暗庄','商帮放贷簿中有私署家印。','账房称只是短期周转。','暗庄立据收存，借贷确属实情。',true],
    dark:['夹带私货','驿卒报关单与家行脚程不合。','脚夫供称走了私道。','驿簿中无验关记录，家行却有发票。',true],
    levy:['州县征解','邻县解银凭照印色有异，州仓请核对。','邻县典吏称已补盖旧印。','对验正副符节相合，银数无差。',false],
    force:['强征申辩','失地户递状，疑有县役冒领征地补偿。','里正称征地册上已见发款印。','征地令明示无偿，查无冒领；民怨仍待另议。',false],
    capital:['关粮重案','两州关粮转运卷有重复用印，须知府会审。','押队军士称补票无货。','转运与入仓日簿同一车次重复申领。',true]
  };
  const stamp=s=>({year:s.year,day:s.day,turn:s.turn});
  const clerk=(j,index=j.clerk)=>index<0?'县令':people[index][0];
  const title=c=>leads[c.kind][0];
  const mood=(s,key,n)=>{s[key]=Math.max(0,Math.min(100,s[key]+n))};
  const trace=(s,c,text)=>c.history.push({...stamp(s),text});
  const district=(j,c)=>c.kind==='loss'?j.orders[c.clue.order-1].area:c.kind==='theft'?c.clue.area:'market';
  const open=c=>c.status==='open';
  const ruled=c=>c.status==='guilty'||c.status==='innocent';
  function file(s,kind,rank=0,clue={}){
    const j=s.justice;
    const c={id:j.cases.length+1,kind,rank,clue,received:s.turn,status:'open',witness:false,
      inspected:false,appeal:0,verdicts:[],history:[],collected:0,pressure:false,overdue:false};
    trace(s,c,'立案 · '+leads[kind][1]);
    j.cases.push(c);
    return c;
  }
  function init(s){
    if(!s.domains||s.justice)return;
    s.justice={last:0,clerk:-1,mode:'self',scope:'all',budget:0,power:0,urgent:false,report:5,
      orders:[],cases:[],records:[],balance:0,paid:0,recovered:0,defaulted:0,notices:0,
      seen:0,deed:s.tenure?.history.length||0,receipts:[],nominations:[],
      roster:people.map(()=>({visits:0,experience:0,loyalty:0,fired:false})),factions:{merchants:50,elders:50,garrison:50}};
    file(s,'lease');
  }
  function record(s,subject,officer,decision,cost=0,grain=0){
    const j=s.justice;
    if(!s.domains||!j)return;
    j.records.unshift({...stamp(s),subject,officer,decision,cost,grain});
    if(j.records.length>100)j.records.pop();
  }
  function pay(s,amount,personal=false){
    if(personal)s.privateMoney-=amount;
    else{s.money-=amount;s.justice.balance-=amount}
  }
  function sync(s,model,ground,log=noop){
    const j=s.justice;
    if(!s.domains||!j)return;
    const list=s.industry?.conflicts||[];
    while(j.seen<list.length){
      const p=list[j.seen++];
      const kind=p.title==='私借暗庄'?'debt':p.side==='dark'?'dark':'private';
      if(!j.cases.some(c=>c.kind===kind&&(open(c)||c.status==='assigned'))){
        file(s,kind,0,{source:p.title,bill:j.seen});
        log('监察来文 · '+leads[kind][0]+'，可调出栈记录。');
      }
    }
    const land=s.tenure?.history||[];
    if(land.length>j.deed){
      if(land.slice(j.deed).some(h=>h.method==='force')&&!j.cases.some(c=>c.kind==='force'&&open(c)))file(s,'force');
      j.deed=land.length;
    }
    if(j.clerk>=0&&people[j.clerk][6]>s.rank){
      record(s,'交卸',clerk(j),'随降职卸任');j.clerk=-1;delegate(j,'self');
    }
  }
  function delegate(j,mode,terms){
    const [,budget,power]=modes[mode];
    Object.assign(j,{mode,budget,power,scope:'all',urgent:mode==='full',report:mode==='cautious'?5:10},terms);
  }
  function available(s,n){
    const j=s.justice,p=people[n],v=j.roster[n];
    return !p||v.fired?'已免职':p[6]>s.rank?'须知州以上':j.clerk===n?'已在任':j.clerk>=0?'先交卸现任':
      ['荐任','署任'].includes(p[3])&&!j.nominations.some(t=>t.n===n&&t.due<=s.turn)?'须请命候批':
      (p[3]==='私聘'?s.privateMoney:s.money)<8?'聘银不足':'';
  }
  function appoint(s,cmd,n){
    const j=s.justice,p=people[n],v=j.roster[n];
    if(!p||p[6]>s.rank||v.fired)return false;
    if(cmd==='visit'){
      if(v.visits>=2||s.privateMoney<3)return false;
      pay(s,3,true);v.visits++;return '访察 · '+p[0];
    }
    if(cmd==='recommend'){
      if(!['荐任','署任'].includes(p[3])||j.nominations.some(t=>t.n===n)||s.money<3)return false;
      pay(s,3);j.nominations.push({n,due:s.turn+5});return '呈荐 · '+p[0];
    }
    if(available(s,n))return false;
    pay(s,8,p[3]==='私聘');j.clerk=n;
    record(s,'聘任',p[0],p[1]+' · '+p[3],p[3]==='私聘'?0:8);
    return '聘任 · '+p[0];
  }
  const current=j=>j.orders.at(-1);
  function revise(s,d,terms,text){
    Object.assign(d,terms);
    d.history.push({...stamp(s),text,area:d.area,rate:d.rate,duration:d.duration,officer:d.officer});
    return text;
  }
  function edit(s,id){
    const j=s.justice,d=current(j);
    const [cmd,key,area,rate,duration]=id.split(':');
    if(/^(draft|write):(patrol|relief|muster)$/.test(id)){
      if(d&&!['closed','void'].includes(d.status)||cmd==='write'&&(j.clerk<0||s.money<2))return false;
      if(cmd==='write')pay(s,2);
      const p={id:j.orders.length+1,key,area:key==='relief'?'village':key==='muster'?'pass':'market',
        duration:30,rate:cmd==='write'?Math.max(4,j.budget):6,status:'draft',spent:0,grain:0,
        elapsed:0,officer:-1,debated:false,history:[],reports:[],costs:[]};
      j.orders.push(p);
      return revise(s,p,{},(cmd==='write'?clerk(j):'县令')+'拟令 · '+policies[key][0]);
    }
    if(!d||['void','closed'].includes(d.status))return false;
    if(/^amend:(patrol|relief|muster):(market|pass|village):(4|6|8|12):(15|30|60)$/.test(id)&&
      ['draft','paused'].includes(d.status)&&+duration>d.elapsed&&key===d.key){
      if(d.area===area&&d.rate===+rate&&d.duration===+duration)return false;
      return revise(s,d,{area,rate:+rate,duration:+duration,debated:false},'修订条款');
    }
    if(id==='discuss'&&['draft','paused'].includes(d.status)&&!d.debated)
      return revise(s,d,{debated:true},'议政 · '+areas[d.area]+'听取各方陈情');
    if(id==='seal'&&d.status==='draft'){
      if(d.rate>s.money||d.key==='relief'&&s.grain<6)return false;
      return revise(s,d,{status:'live',start:s.turn,officer:j.mode==='self'?-1:j.clerk},'盖印施行');
    }
    if(id==='pause'&&d.status==='live')return revise(s,d,{status:'paused'},'暂停执行');
    if(id==='resume'&&d.status==='paused')return revise(s,d,{status:'live'},'恢复执行');
    if(id==='repeal')return revise(s,d,{status:'void'},'废止政令');
    return false;
  }
  function execute(s,log){
    const j=s.justice,d=current(j);
    if(!d||d.status!=='live')return;
    if(d.elapsed%5===0){
      const n=j.mode==='self'?-1:j.clerk,person=people[n],self=n<0;
      const emergency=j.urgent&&(s.order<40||s.defense<40||s.trust<40);
      const stop=!self&&d.rate>j.budget?'超出授权预算':!self&&j.scope!=='all'&&j.scope!==d.area?'辖区不符':
        !self&&j.power<2&&!emergency?'未授执行权':s.money<d.rate?'库银不足':d.key==='relief'&&s.grain<6?'官粮不足':'';
      if(stop){
        revise(s,d,{status:'paused'},'停办 · '+stop);
        record(s,'退回',clerk(j,n),stop);log('退回政令 · '+stop+'。修订后再行。');return;
      }
      const cost=d.rate,food=d.key==='relief'?6:0;
      pay(s,cost);s.grain-=food;d.spent+=cost;d.grain+=food;j.paid+=cost;
      if(d.officer!==n)revise(s,d,{officer:n},'改派 · '+clerk(j,n));
      const v=j.roster[n];
      if(v)v.experience++;
      // 只有实拨后才可能截留。扣款由经办留存，复核前公开报表只显示拨付数。
      const leak=!self&&person[5]+v.loyalty<45&&j.power===3?Math.floor(cost/3):0;
      const [,target,key]=policies[d.key],before=s[key],eff=cost-leak;
      const power=Math.floor(eff/4)+Number(d.debated)+Number(!self&&person[4]>=80);
      mood(s,key,power);
      const local={market:'merchants',village:'elders',pass:'garrison'}[d.area];
      j.factions[local]=Math.min(100,j.factions[local]+power);
      const report={...stamp(s),n,cost,food,reported:cost,missing:leak,area:d.area,before,after:s[key]};
      d.costs.push(report);
      if(leak&&!j.cases.some(c=>c.kind==='loss'&&c.clue.order===d.id&&c.clue.n===n&&!c.inspected&&(open(c)||c.status==='assigned'))){
        file(s,'loss',0,{order:d.id,n,first:d.costs.length});
        log('匿名状 · '+areas[d.area]+'领工称工钱未足。');
      }
      if(d.elapsed%j.report===0){
        const receipt={...stamp(s),key:d.key,target,n,before,after:s[key],cost,food};
        d.reports.push(receipt);j.receipts.push(receipt);
        record(s,policies[d.key][0],clerk(j,n),areas[d.area]+' · '+target+' '+before+' → '+s[key],cost,food);
      }
    }
    if(++d.elapsed>=d.duration)revise(s,d,{status:'closed'},'期满结报');
  }
  function inspect(s,c){
    if(c.inspected)return;
    c.inspected=true;
    if(c.kind==='theft')c.amount=c.clue.silver;
    if(c.kind==='loss'){
      const d=s.justice.orders[c.clue.order-1];
      c.amount=0;
      for(const r of d.costs.slice(c.clue.first-1)){
        if(r.n!==c.clue.n||r.evidence)continue;
        r.evidence=c.id;c.amount+=r.missing;
      }
    }
    trace(s,c,'物证 · '+leads[c.kind][3]+(c.amount?' 共缺 '+c.amount+' 两。':''));
  }
  function rule(s,c,guilty,actor){
    const prev=c.verdicts.at(-1);
    const changed=prev&&guilty!==prev.guilty;
    const right=guilty===leads[c.kind][4];
    c.status=guilty?'guilty':'innocent';
    c.verdicts.push({...stamp(s),actor,guilty,witness:c.witness,inspected:c.inspected});
    const label=(changed?'改判':'判决')+' · '+actor+' · '+verdicts[c.status];
    trace(s,c,label);
    record(s,title(c),actor,label);
    mood(s,'trust',right?changed?3:1:-2);
    if(c.pressure&&!guilty)s.justice.factions.merchants=Math.min(100,s.justice.factions.merchants+4);
    return label;
  }
  function hear(s,cmd,c){
    if(!c)return false;
    const j=s.justice,access=s.rank>=c.rank;
    if(cmd==='refer'&&!c.confirmed&&(open(c)||ruled(c))){
      c.status='referred';c.until=s.turn+6;
      trace(s,c,'随卷移交上司 · 六日后复文');
      return '上呈 · '+title(c);
    }
    if(!access)return false;
    if(cmd==='inspect'&&!c.inspected&&(open(c)||ruled(c))&&s.money>=6){
      pay(s,6);inspect(s,c);return '勘验物证 · '+title(c);
    }
    if(cmd==='reopen'&&ruled(c)&&c.inspected&&!c.appeal&&c.verdicts.at(-1).guilty!==leads[c.kind][4]){
      c.appeal++;c.status='open';trace(s,c,'证据有异，准予复核');return '提审重判';
    }
    if(cmd==='recover'&&c.status==='guilty'&&c.inspected&&c.amount>c.collected){
      const n=c.amount-c.collected;
      s.money+=n;j.balance+=n;j.recovered+=n;c.collected+=n;
      trace(s,c,'追回原款 '+n+' 两入库');return '追缴 '+n+' 两';
    }
    if(cmd==='impeach'&&c.status==='guilty'&&c.inspected&&c.kind==='loss'&&!c.punished){
      const n=c.clue.n;
      c.punished=true;j.roster[n].fired=true;
      if(j.clerk===n){j.clerk=-1;delegate(j,'self')}
      trace(s,c,'免职上报 · '+clerk(j,n));return '追责免职 · '+clerk(j,n);
    }
    if(cmd==='rebuke'&&c.status==='guilty'&&c.inspected&&c.kind==='loss'&&!c.punished){
      c.punished=true;
      j.roster[c.clue.n].loyalty+=20;
      trace(s,c,'当堂训诫，经办具结');return '训诫 · '+clerk(j,c.clue.n);
    }
    if(!open(c))return false;
    if(cmd==='witness'&&!c.witness&&s.money>=2){
      pay(s,2);c.witness=true;trace(s,c,'证词 · '+leads[c.kind][2]);return '传证 · '+title(c);
    }
    if(cmd==='assign'&&j.clerk>=0&&j.power>=2&&s.money>=4&&j.budget>=4&&j.mode!=='self'&&!c.rank&&
      (j.scope==='all'||j.scope===district(j,c))){
      c.agent=j.clerk;c.status='assigned';c.until=s.turn+3;
      trace(s,c,'交办 · '+clerk(j,c.agent)+'，三日内回禀');return '交办 · '+title(c);
    }
    if(cmd==='favor'&&!c.pressure&&!c.appeal){
      c.pressure=true;j.factions.merchants=Math.min(100,j.factions.merchants+2);
      mood(s,'trust',-2);trace(s,c,'接受商帮请托，主张驳回');return '商帮请托';
    }
    if((cmd==='judge'||cmd==='reject')&&(c.inspected||c.witness)){
      if(c.appeal&&(cmd==='judge')!==leads[c.kind][4])return false;
      return rule(s,c,cmd==='judge','县令亲断');
    }
    return false;
  }
  function daily(s,model,ground,log=noop){
    const j=s.justice;
    if(!s.domains||!j||s.review||s.ending||j.last>=s.turn)return;
    j.last=s.turn;
    sync(s,model,ground,log);
    execute(s,log);
    if(s.day===112)file(s,'levy',1);
    if(s.day===254&&s.rank>=1)file(s,'capital',2);
    for(const c of j.cases){
      if(c.status==='assigned'&&s.turn+1>=c.until){
        if(j.clerk!==c.agent||j.power<2||j.scope!=='all'&&j.scope!==district(j,c)||s.rank<c.rank||s.money<4||j.budget<4){
          c.status='open';trace(s,c,'退卷 · 经办交卸、权限变化或经费不足');continue;
        }
        pay(s,4);
        const loyal=people[c.agent][5]+j.roster[c.agent].loyalty>=55;
        c.witness=true;
        trace(s,c,'经办传证 · '+leads[c.kind][2]);
        if(loyal)inspect(s,c);
        const verdict=loyal||c.appeal?leads[c.kind][4]:!c.pressure&&['private','dark','force'].includes(c.kind);
        log(title(c)+' · '+rule(s,c,verdict,clerk(j,c.agent)));
      }
      if(c.status==='referred'&&s.turn+1>=c.until){
        inspect(s,c);log(title(c)+' · '+rule(s,c,leads[c.kind][4],'上司复核'));c.confirmed=true;
      }
      if(open(c)&&!c.overdue&&s.turn-c.received>=20){
        c.overdue=true;mood(s,'order',-1);j.notices++;
        trace(s,c,'悬案逾二十日，坊民催审');log(title(c)+' · 坊民催审，治安减 1。');
      }
    }
  }
  function act(s,id,model,ground,log=noop){
    const j=s.justice;
    if(!s.domains||!j||s.review||s.ending||typeof id!=='string')return false;
    const [verb,a,b,c,d,e]=id.split(':');
    let label=false;
    if(/^(visit|hire|recommend):[0-8]$/.test(id))label=appoint(s,verb,+a);
    else if(id==='dismiss'&&j.clerk>=0){
      label='交卸 · '+clerk(j);record(s,'交卸',clerk(j),'解除差事');j.clerk=-1;delegate(j,'self');
    }else if(id==='delegate:'+a&&Object.hasOwn(modes,a)&&a!=='custom'&&j.mode!==a&&j.clerk>=0){
      delegate(j,a);label='授权 · '+modes[a][0];
    }else if(/^custom:(4|6|8|12):(all|market|village|pass):[123]:(yes|no):(5|10|15)$/.test(id)&&j.clerk>=0){
      delegate(j,'custom',{budget:+a,scope:b,power:+c,urgent:d==='yes',report:+e});label='自订授权';
    }else if(/^(witness|inspect|judge|reject|reopen|recover|impeach|rebuke|refer|assign|favor):[1-9]\d*$/.test(id)){
      label=hear(s,verb,j.cases[+a-1]);
    }else label=edit(s,id);
    if(label){
      if(['delegate','custom'].includes(verb))record(s,'授权',clerk(j),modes[j.mode][0]+' · 每笔 '+j.budget+' 两');
      log('官署 · '+label+'。');
    }
    return label;
  }
  function summary(s){
    const j=s.justice;
    return clerk(j)+' · '+modes[j.mode][0]+' · 待查 '+j.cases.filter(open).length+' 案';
  }
  const row=body=>'<div class="dm-row">'+body+'</div>';
  const card=(title,body)=>'<div class="dm-card"><h3>'+title+'</h3>'+body+'</div>';
  const pair=(left,right)=>'<div class="dm-grid">'+left+right+'</div>';
  const note=body=>'<p class="dm-note">'+body+'</p>';
  const date=r=>r.year+'年'+Math.ceil(r.day/30)+'月'+((r.day-1)%30+1)+'日';
  const select=(key,a,choice)=>'<select aria-label="'+key+'" data-d-select="'+key+'">'+Object.entries(a).map(([k,t])=>'<option value="'+k+'" '+(String(choice)===k?'selected':'')+'>'+t+'</option>').join('')+'</select>';
  const quote=(view,key,list,defaultValue)=>Object.hasOwn(list,view[key])?view[key]:defaultValue;
  const amounts={4:'4 两',6:'6 两',8:'8 两',12:'12 两'};
  function officers(s,v,ui){
    const j=s.justice;
    const catalog=people.map(([name,way,desc,path,ability,integrity,rank],n)=>{
      const r=j.roster[n],pr=j.nominations.find(x=>x.n===n),reason=available(s,n);
      const known=r.visits+r.experience;
      return '<tr><td>'+name+' · '+way+note(desc)+'</td><td>'+(known?'才干 '+ability:'履历待访')+
        note(known>=2?'口碑 '+(integrity+r.loyalty<45?'贪利':integrity>=70?'刚直':'圆融'):'品行待察')+
        '</td><td>'+row(ui.act('visit:'+n,'走访',rank>s.rank||r.visits>=2||r.fired||s.privateMoney<3,'动私银 3 两')+
        (['荐任','署任'].includes(path)&&!pr?ui.act('recommend:'+n,'请命',rank>s.rank||s.money<3||r.fired,'支银 3 两，五日候批'):
        ui.act('hire:'+n,path,!!reason,reason||'聘银 8 两')))+
        (reason?note(pr?.due>s.turn?'还需 '+(pr.due-s.turn)+' 日':reason):'')+'</td></tr>';
    }).join('');
    const scope={all:'全县',...areas},power={1:'仅查验',2:'代决',3:'便宜行事'},urgent={yes:'遇急可代决',no:'急务仍呈报'},freq={5:'五日',10:'十日',15:'十五日'};
    const terms=[['budget',amounts,6],['area',scope,'all'],['power',power,2],['urgent',urgent,'no'],['report',freq,5]];
    const picks=terms.map(([key,list,def])=>quote(v,key,list,def));
    return pair(card('选用属吏',note('直聘、荐任、署任支库银 8 两，私聘支家银。走访每次 3 两，第二次可察品行。')+
      '<table>'+catalog+'</table>'),card('经办 · '+clerk(j),
      '<p>'+modes[j.mode][0]+' · '+(j.scope==='all'?'全县':areas[j.scope])+'　每笔 '+j.budget+' 两　'+powers[j.power]+'</p>'+
      row(ui.act('dismiss','交卸经办',j.clerk<0)+Object.keys(modes).filter(k=>k!=='custom').map(k=>ui.act('delegate:'+k,modes[k][0],j.mode===k||j.clerk<0,
        k==='self'?'县令自行办理':powers[modes[k][2]]+' · 限银 '+modes[k][1])).join(''))+
      note('仅约束本册新政令与交办案。书案急报由原官署职责处置，结果汇入经办簿。')+
      '<h4>自订职权</h4>'+row(terms.map(([k,l],n)=>select(k,l,picks[n])).join(''))+
      note('紧急指民心、治安或守备低于 40。紧急代决仍受预算和辖区限制。汇报周期不改变拨款周期。')+
      ui.act('custom:'+picks.join(':'),'签发授权',j.clerk<0)));
  }
  function edicts(s,v,ui){
    const j=s.justice,d=current(j),finished=!d||['closed','void'].includes(d.status);
    const drafts=Object.entries(policies).map(([key,[label,target]])=>row(ui.act('draft:'+key,label, !finished)+
      ui.act('write:'+key,'委拟 · 2 两',!finished||j.clerk<0||s.money<2)+target+'每期预计 +1 至 +5')).join('');
    const guide=card('拟订县令',drafts+note('同时施行一令。每五日自县库拨付一次，散粟另拨官粮 6 石。先议政可加强执行。')+
      note('东市、柳湾、关驿分别关联商帮、乡老和军户，拨付后按实效变化。'));
    if(!d)return guide;
    const area=quote(v,'district',areas,d.area),rate=quote(v,'rate',amounts,d.rate);
    const days={15:'十五日',30:'三十日',60:'六十日'},duration=quote(v,'days',days,d.duration);
    const open=['draft','paused'].includes(d.status);
    const last=d.history.at(-1);
    return pair(guide,card(policies[d.key][0]+' · '+seals[d.status],
      '<p>'+areas[d.area]+' · 期银 '+d.rate+' 两 · 已行 '+d.elapsed+' / '+d.duration+' 日</p>'+
      '<p>实拨 '+d.spent+' 两、'+d.grain+' 石 · '+last.text+'</p>'+
      (open?row(select('district',areas,area)+select('rate',amounts,rate)+select('days',days,duration)+
        ui.act(['amend',d.key,area,rate,duration].join(':'),'修订',+duration<=d.elapsed))+
        note('拟定总银 '+Math.ceil(duration/5)*rate+' 两。修订后须重新议政。'):'')+
      row(ui.act('discuss','议政',!open||d.debated)+ui.act('seal','盖印',d.status!=='draft')+
        ui.act(d.status==='paused'?'resume':'pause',d.status==='paused'?'续行':'暂停',finished||d.status==='draft')+
        ui.act('repeal','废止',finished))))+
      card('修订记录',d.history.slice(-10).reverse().map(h=>'<p>'+date(h)+' · '+h.text+'　'+areas[h.area]+'　'+h.rate+' 两 / 五日　期限 '+h.duration+' 日</p>').join(''));
  }
  function cases(s,v,ui){
    const j=s.justice,c=j.cases[Number(v.case)-1]||j.cases.at(-1);
    const list=j.cases.slice().reverse().map(r=>ui.pick('case',r.id,'第 '+r.id+' 案 · '+title(r)+' · '+verdicts[r.status],r===c)).join('');
    const cmd=(key,label,blocked=false)=>ui.act(key+':'+c.id,label,blocked);
    const access=s.rank>=c.rank,pending=open(c),ruledHere=ruled(c);
    let actions='';
    if(access){
      if(pending||ruledHere)actions+=cmd('inspect','勘验 · 6 两',c.inspected||s.money<6);
      if(pending){
        actions+=cmd('witness','传证 · 2 两',c.witness||s.money<2)+cmd('assign','交办 · 三日',j.clerk<0||j.power<2||c.rank>0||s.money<4||j.scope!=='all'&&j.scope!==district(j,c))+
          cmd('favor','受请托',c.pressure||!!c.appeal)+cmd('judge','判坐实',!c.witness&&!c.inspected)+cmd('reject','驳回',!c.witness&&!c.inspected);
      }
      if(ruledHere&&c.inspected&&!c.appeal&&c.verdicts.at(-1).guilty!==leads[c.kind][4])
        actions+=cmd('reopen','凭物证复核');
      if(c.status==='guilty'&&c.inspected&&c.kind==='theft')actions+=cmd('recover','追缴入库',c.amount<=c.collected);
      if(c.status==='guilty'&&c.inspected&&c.kind==='loss')actions+=cmd('recover','追缴入库',c.amount<=c.collected)+
        cmd('rebuke','训诫',c.punished)+cmd('impeach','免职上报',c.punished);
    }
    if(!c.confirmed&&(pending||ruledHere))actions+=cmd('refer','上呈 · 六日');
    return pair(card('案卷 · '+j.cases.length+' 宗',row(list)+note('悬案二十日催审。证词可能不实，原判可凭新物证复核。交办需代决权和每案四两预算。')),
      card('第 '+c.id+' 案 · '+title(c)+' · '+tiers[c.rank],
        (access?'':'<p class="dm-warn">超出本职，须上呈。</p>')+
        (c.clue.source?note('来文 · '+ui.esc(c.clue.source)):'')+
        (c.clue.order?note('第 '+c.clue.order+' 令 · 经办 '+clerk(j,c.clue.n)):'')+
        c.history.map(h=>'<p>'+date(h)+'　'+h.text+'</p>').join('')+
        row(actions)+(c.status==='assigned'||c.status==='referred'?note('还需 '+(c.until-s.turn)+' 日回禀。'):'')+
        (c.kind==='dark'||c.kind==='private'?ui.jump('industry','查驼商分账'):'')));
  }
  function records(s){
    const j=s.justice;
    const compare=[0,90,360].map((back,index)=>{
      const list=j.receipts.filter(r=>r.turn<=s.turn-back&&r.turn>s.turn-back-30);
      return '<p>'+['近三十日','上季同期','去年同期'][index]+'　'+(list.length?
        list.length+' 次呈报，治安 '+list.filter(r=>r.key==='patrol').reduce((n,r)=>n+r.after-r.before,0)+'，民心 '+
        list.filter(r=>r.key==='relief').reduce((n,r)=>n+r.after-r.before,0)+'，守备 '+list.filter(r=>r.key==='muster').reduce((n,r)=>n+r.after-r.before,0):'无呈报')+'</p>';
    }).join('');
    return pair(card('地方往还','<p>商帮 '+j.factions.merchants+'　乡老 '+j.factions.elders+'　军户 '+j.factions.garrison+'</p>'+
      note('拨款和请托影响各方关系。原有书案只在下列经办簿留档。')),
      card('执行回报 · 拨付 '+j.paid+' 两 · 追回 '+j.recovered+' 两',compare+
        note('呈报为当次处置前后的变化，未包含同期商路、灾情和其他政令的影响。')))+
      card('经办簿 · 近百件',j.records.map(r=>'<p>'+date(r)+'　'+r.subject+' · '+r.officer+' · '+r.decision+
        (r.cost||r.grain?'　'+r.cost+' 两 / '+r.grain+' 石':'')+'</p>').join('')||note('尚无经办记录。'));
  }
  function render(s,v,ui){
    const tabs={staff:'人事',edict:'拟令',cases:'审案',records:'经办簿'};
    const tab=quote(v,'tab',tabs,'staff');
    return row(Object.entries(tabs).map(([k,label])=>ui.pick('tab',k,label,k===tab)).join('')+summary(s))+
      ({staff:officers,edict:edicts,cases,records})[tab](s,v,ui);
  }
  function theft(s,silver,origin){
    // 暂无对应辖区的村坊，只能由全县授权者接办。
    const place=origin.name,area=origin.key==='willow'?'village':'all';
    const c=file(s,'theft',0,{silver,place,area});
    trace(s,c,place+'转运短银 '+silver+' 两。交办范围为'+(areas[area]||'全县')+'。须勘验并定案才能追缴。');
    s.justice.balance-=silver;
    return c.id;
  }
  root.ReignJustice={theft,personnel:people.map(([name,source,bio,path,,,rank])=>({name,source,bio,path,rank})),init,daily,sync,act,render,summary,record};
})(globalThis);
