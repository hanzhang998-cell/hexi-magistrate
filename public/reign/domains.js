// 六册共用任职时钟。旧档只有在登记政令出现之后才开始推演新事务。
(function(root){
  'use strict';
  const names={villages:'城乡家计',watershed:'水土灾荒',industry:'产业丝路',justice:'官署司法',regions:'州郡朝局',border:'边防军政'};
  const ids=Object.keys(names);
  const difficulty={
    gentle:{name:'宽裕',money:300,grain:160,warning:20,loss:0},
    normal:{name:'常制',money:0,grain:0,warning:12,loss:4},
    hard:{name:'艰困',money:-180,grain:-110,warning:5,loss:10}
  };
  const unit=id=>root['Reign'+id[0].toUpperCase()+id.slice(1)];
  const locked=s=>!!(s.domains&&root.ReignBorder?.commanding?.(s));
  function open(s,id,model,ground,log){
    const mode=id.split(':')[1];
    if(s.domains||id!=='open:'+mode||!Object.hasOwn(difficulty,mode)||ids.some(k=>!unit(k)))return false;
    if(mode!=='normal'&&(s.turn!==1||!s.tenure||s.tenure.history.length||s.money+difficulty[mode].money<0||s.grain+difficulty[mode].grain<0))return false;
    if(!s.tenure&&!ReignCivic.action(s,model,ground,'civic','open',log))return false;
    const d=difficulty[mode];
    s.domains={mode,opened:s.turn,alert:0,events:[],reports:[],acts:{},focus:'all',
      start:[s.money,s.grain,s.privateMoney],weather:'clear',loss:0};
    s.money+=d.money;s.grain+=d.grain;
    for(const k of ids)unit(k).init(s,model,ground,log);
    log('开六曹簿 · '+d.name+'。各地从今日起同日登账，往年账簿照旧。');
    return '开六曹簿 · '+d.name;
  }
  function action(s,subject,id,model,ground,log){
    if(typeof id!=='string'||id.length>320||s.review||s.ending)return false;
    if(subject==='domains'){
      if(!s.domains)return open(s,id,model,ground,log);
      const match=/^focus:(all|land|office|guard)$/.exec(id);
      if(!match||s.domains.focus===match[1])return false;
      s.domains.focus=match[1];return '呈报次序';
    }
    if(!s.domains||!Object.hasOwn(names,subject))return false;
    const label=unit(subject).act(s,id,model,ground,log);
    if(label){
      const d=s.domains;
      d.acts[subject]=(d.acts[subject]||0)+1;
      d.events.push({y:s.year,t:s.day,k:subject,label});
      if(d.events.length>80)d.events.shift();
    }
    return label;
  }
  function update(s,model,ground,log,hook){
    for(const id of ids)unit(id)[hook]?.(s,model,ground,log);
  }
  function warning(s){
    const lead=difficulty[s.domains.mode].warning;
    return [[64,'风沙将至'],[123,s.drought?'旱后巡田':'东岸汛期'],[171,'夏疫预警'],[250,'早霜将至']].find(([n])=>s.day<=n&&s.day>=n-lead);
  }
  function daily(s,model,ground,log,settle){
    const d=s.domains,w=warning(s),level=difficulty[d.mode];
    if(w&&w[0]-s.day===level.warning){
      d.alert=s.turn;
      log('节候预报 · '+w[1]+'，尚有 '+level.warning+' 日。可查水土与医粮储备。');
    }
    for(const id of ids){
      const b=[s.money,s.grain,s.privateMoney];
      unit(id).daily?.(s,model,ground,log);
      settle(b,names[id]);
    }
    const weather=s.watershed.weather;
    if(weather!==d.weather){
      d.weather=weather;
      if(['flood','plague','frost','dry','sand'].includes(weather)&&level.loss){
        const cost=Math.min(s.grain,level.loss);
        s.grain-=cost;d.loss+=cost;
        if(cost)log('节候应急 · 拨出防灾口粮 '+cost+' 石。');
      }
    }
  }
  function report(s){
    const d=s.domains;
    if(s.day%30)return;
    d.reports.push({year:s.year,month:s.day/30,money:s.money,grain:s.grain,private:s.privateMoney,homes:s.homes,
      jobs:s.employment.employed,school:s.education.graduates,trust:s.trust,guard:s.defense,water:s.irrigated});
    if(d.reports.length>24)d.reports.shift();
  }
  root.ReignDomains={ids,names,difficulty,unit,locked,action,warning,daily,report,
    sync:(...args)=>update(...args,'sync'),newYear:(...args)=>update(...args,'newYear')};
})(globalThis);
