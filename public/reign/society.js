// 世情沿用田籍、粮市与官署。存档只写开册和玩家签发的命令，自动行为由日历重演。
(function(root){
  'use strict';
  const books={kin:'家族生计',trade:'乡里市情',court:'官场往还'};
  const modules=()=>({kin:root.SocietyKin,trade:root.SocietyTrade,court:root.SocietyCourt});
  const stages=['安定','联名呈诉','聚众罢市','民变'];
  const stage=s=>stages[s.society.crisis?.level||0];
  const stamp=s=>({year:s.year,day:s.day});
  const clamp=n=>Math.max(0,Math.min(100,Math.round(n)));
  function note(s,kind,text){
    const list=s.society.events;
    list.push({...stamp(s),kind,text});
    if(list.length>144)list.shift();
  }
  function report(s,text,log,urgent=false){
    note(s,'county',text);
    log('世情 · '+text);
    if(urgent)s.domains.alert=s.turn;
  }
  function assess(s){
    const t=s.society.trade;
    const places=Object.entries(s.villages.homes).map(([key,h])=>{
      let burden=0,hungry=0,away=0;
      const ids=[];
      for(const r of s.villages.rows){
        if(r.home!==key)continue;
        const f=s.families[r.id-1];
        ids.push(f.id);
        hungry+=Number(f.hungry>0);
        away+=Number(r.displaced);
        burden+=Number(r.sick>0)+Number(r.debt>0)+2*Number(f.hungry>0)+2*Number(r.displaced);
      }
      ids.sort((a,b)=>{
        const need=id=>{
          const f=s.families[id-1],r=s.villages.rows[id-1];
          return (f.hungry?4:0)+(r.displaced?2:0)+(r.sick?1:0);
        };
        return need(b)-need(a)||s.families[a-1].grain-s.families[b-1].grain||a-b;
      });
      return {key,name:h.name,burden,hungry,away,ids};
    }).filter(p=>p.ids.length).sort((a,b)=>b.burden-a.burden);
    const worst=places[0];
    const reasons=[
      ['积怨',Math.max(0,66-s.trust)*.72],['盗患',Math.max(0,63-s.order)*.62],
      ['乡里争利',t.tension*.24],['贫富不均',Math.max(0,t.gap-35)*.26],
      ['粮贵',Math.max(0,s.price-1.8)*12],['贫困',Math.min(10,t.poor/6)],
      ['吏治',SocietyCourt.risk(s)*.16],['病灾与欠债',Math.min(19,worst.burden*1.25)],
      ['赋税',s.tax==='heavy'?15:s.tax==='light'?-5:0],
      ['未结盗案',s.justice.cases.some(c=>c.kind==='theft'&&['open','assigned','referred'].includes(c.status))?6:0]
    ].map(([name,n])=>({name,value:Math.round(n)})).sort((a,b)=>b.value-a.value);
    return {places,reasons,score:clamp(reasons.reduce((n,r)=>n+r.value,0))};
  }
  function init(s){
    const d=s.society={opened:s.turn,last:0,months:0,events:[],history:[],years:[],crisis:null,serial:0,
      calmUntil:0,pressure:0,crimes:0,crime:null,crimeAfter:0,resolved:0,riots:0};
    for(const unit of Object.values(modules()))unit.init(s);
    d.pressure=assess(s).score;
    note(s,'county','开世情簿，逐户核对田籍。自今月起合议乡情。');
    return '世情簿已开，旧账不追补';
  }
  // 押运失银计入县库，只有官署确认的物证能追回同一笔钱。
  function theft(s,origin,log){
    const d=s.society;
    if(s.turn<d.crimeAfter||s.money<1||s.order>48&&d.pressure<58)return;
    if(d.crime){
      const old=s.justice.cases[d.crime-1];
      if(!['innocent','guilty'].includes(old.status))return;
    }
    const silver=Math.min(s.money,6+Math.floor(d.pressure/5));
    s.money-=silver;
    d.crime=ReignJustice.theft(s,silver,origin);
    d.crimeAfter=s.turn+180;
    d.crimes++;
    report(s,origin.name+'转运短银 '+silver+' 两，官署已立第 '+d.crime+' 案。',log,true);
  }
  function mood(s,trust,order){
    s.trust=clamp(s.trust+trust);
    s.order=clamp(s.order+order);
  }
  // 截止日结束时才推进事态，当天仍可办理。
  function remaining(s){
    const c=s.society.crisis;
    if(!c)return '';
    return c.due<=s.turn?'今日截止':'尚有 '+(c.due-s.turn+1)+' 日';
  }
  function brief(s){
    const c=s.society.crisis;
    return c?c.place+' · '+c.reason+'。'+remaining(s)+'。':'暂无呈诉。';
  }
  function openCrisis(s,r,log){
    const d=s.society,p=r.places[0];
    const reason=r.reasons.filter(a=>a.value>0).slice(0,2).map(a=>a.name).join('、')||'积怨未消';
    d.crisis={id:++d.serial,place:p.name,home:p.key,ids:p.ids.slice(0,6),reason,
      level:1,due:s.turn+20,started:s.turn};
    report(s,p.name+'联名呈诉，事由为'+reason+'。二十日内可调解或拨粮。',log,true);
  }
  function close(s,relief){
    const d=s.society;
    d.pressure=clamp(d.pressure-relief);
    d.crisis=null;
    d.calmUntil=s.turn+60;
  }
  function deadline(s,log){
    const d=s.society,c=d.crisis;
    if(!c||s.turn<c.due)return;
    const risk=assess(s).score;
    if(risk<25){
      close(s,22);
      report(s,c.place+'民情缓和，乡老作保散去。',log);
    }else if(c.level===1){
      c.level=2;c.due=s.turn+15;
      mood(s,-1,-2);
      report(s,c.place+'诉状未决，众人相约罢市，十五日后再议。',log,true);
    }else if(c.level===2){
      if(risk<48){
        close(s,12);
        report(s,c.place+'乡约劝解，罢市平息。',log);
        return;
      }
      c.level=3;c.due=s.turn+10;d.riots++;
      mood(s,-3,-4);
      report(s,c.place+'罢市转为民变。十日内须平息，逾期有仓廪之失。',log,true);
    }else{
      const loss=Math.min(s.grain,18);
      s.grain-=loss;s.finance.grainOut+=loss;
      mood(s,-2,-3);s.merit=clamp(s.merit-4);
      close(s,10);
      report(s,c.place+'民变拖延，仓廪损粮 '+loss+' 石，考功减四，事后清场。',log,true);
    }
  }
  function choices(s){
    const c=s.society.crisis;
    if(!c)return [];
    const n=c.level,food=c.ids.length*2*n;
    const list=[
      {id:'grain',name:'开仓分粮',grain:food,hint:'每户得 '+(2*n)+' 石。民心 +3，治安 +1，平息事态。'},
      {id:'hear',name:'请乡老调解',influence:1,money:4*n,hint:n===3?'民变已起，须先护仓或拨粮。':'减乡怨，民心 +2，平息事态。',block:n===3},
      {id:'guard',name:'派役护仓',money:6*n,hint:'治安 +4，民心 −'+(2*n)+'，积怨仅略降。'},
      {id:'visit',name:'亲赴听诉',hint:'不耗钱粮。民心 +1，考功 −2，平息呈诉。',block:n!==1||s.merit<2}
    ];
    return list.map(p=>({...p,disabled:!!p.block||s.money<(p.money||0)||s.grain<(p.grain||0)||s.influence<(p.influence||0),
      command:'resolve:'+c.id+':'+n+':'+p.id}));
  }
  function resolve(s,id){
    const plan=choices(s).find(p=>!p.disabled&&p.command===id);
    if(!plan)return false;
    const d=s.society,c=d.crisis;
    let detail='';
    if(plan.money){
      s.money-=plan.money;s.finance.expense+=plan.money;s.finance.pending+=plan.money;
    }
    if(plan.id==='grain'){
      s.grain-=plan.grain;s.finance.grainOut+=plan.grain;
      for(const i of c.ids){
        const f=s.families[i-1];
        f.grain=Math.round((f.grain+2*c.level)*100)/100;
      }
      detail='，拨 '+plan.grain+' 石给田户 '+c.ids.join('、')+' 号';
      SocietyTrade.refresh(s);SocietyTrade.ease(s,'farm',14);
      mood(s,3,1);
    }else if(plan.id==='hear'){
      s.influence--;
      SocietyTrade.ease(s,'farm',8);SocietyTrade.ease(s,'gentry',6);
      mood(s,2,0);
    }else if(plan.id==='guard')mood(s,-2*c.level,4);
    else{s.merit-=2;mood(s,1,0)}
    const text=c.place+stage(s)+' · '+plan.name+detail;
    d.resolved++;
    close(s,plan.id==='guard'?6:28);
    return text;
  }
  function townAction(s,cmd){
    if(!s.society.town){
      const full=cmd==='found'&&s.turn===1;
      if((!full&&cmd!=='open')||!s.living||!s.employment||!s.education||!root.SocietyTownKin||!root.SocietyTownChoices)return false;
      SocietyTownKin.init(s,full);
      SocietyTownChoices.init(s);
      return '城镇立谱 · 登记 '+s.living.people.length+' 户，已有工契和学籍继续有效';
    }
    if(cmd==='open')return false;
    if(cmd==='family'||/^(aim|keep|free):/.test(cmd))return TownFamily.act(s,cmd);
    return cmd.startsWith('match:')?SocietyTownKin.act(s,cmd):SocietyTownChoices.act(s,cmd);
  }
  function snapshot(s){
    const d=s.society;
    const row={...stamp(s),population:d.kin.population,price:s.price,gap:d.trade.gap,
      pressure:d.pressure,trust:s.trust,order:s.order,crimes:d.crimes,riots:d.riots,resolved:d.resolved};
    if(d.town){
      row.urban=d.town.population;
      row.urbanHomes=s.living.people.length;
      row.succession=d.town.successions;
    }
    d.history.push(row);
    if(d.history.length>24)d.history.shift();
    if(s.day===360){
      d.years.push({...row});
      note(s,'county','封存本年世情，田户在册 '+row.population+' 人，民情压力 '+row.pressure+'。');
    }
  }
  function endDay(s,log,settle,model,ground){
    const d=s.society;
    if(d.last>=s.turn)return;
    d.last=s.turn;
    const balance=()=>[s.money,s.grain,s.privateMoney];
    let before=balance();
    deadline(s,log);
    settle(before,'民变善后');
    if(s.day%30)return;
    d.months++;
    for(const [key,unit] of Object.entries(modules())){
      before=balance();
      unit.month(s);
      settle(before,books[key]);
    }
    if(d.town){
      before=balance();
      SocietyTownKin.month(s);
      if(d.town.family)ReignCivic.sync(s,model,ground);
      SocietyTownChoices.month(s);
      settle(before,'城镇家计');
    }
    before=balance();
    const r=assess(s);
    d.pressure=clamp(d.pressure*.4+r.score*.6);
    theft(s,r.places[0],log);
    if(!d.crisis&&d.pressure>=36&&s.turn>=d.calmUntil)openCrisis(s,r,log);
    settle(before,'转运失银');
    snapshot(s);
  }
  function act(s,id,log){
    if(typeof id!=='string'||id.length>160||!s.domains||s.ending||s.review)return false;
    if(!s.society){
      if(id!=='open'||!Object.values(modules()).every(Boolean))return false;
      const label=init(s);
      log(label);
      return label;
    }
    const split=id.indexOf(':'),key=id.slice(0,split);
    if(split<1||!Object.hasOwn(books,key)&&key!=='resolve'&&key!=='town')return false;
    const label=key==='resolve'?resolve(s,id):key==='town'?townAction(s,id.slice(split+1)):modules()[key].act(s,id.slice(split+1));
    if(!label)return false;
    const d=s.domains;
    d.events.push({y:s.year,t:s.day,k:'society',label});
    if(d.events.length>80)d.events.shift();
    note(s,key==='resolve'?'county':key,label);
    log('世情 · '+label);
    return label;
  }
  root.ReignSociety={endDay,act,note,stage,brief,remaining,assess,choices,books};
})(globalThis);
