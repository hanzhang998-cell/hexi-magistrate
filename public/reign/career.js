'use strict';

// 年考案卷随本局存档。官职决定权限，品阶只记叙功，两者分别变动。
(function (root) {
  const titles = ['县令','知州','知府','河西道观察使','河西经略使'];
  const powers = ['本县赈济、修缮和审案','跨县分水','合修驿道，出兵护商',
    '巡核属县，向朝廷奏报','调集边军，增援关防'];
  const grades = [...'九八七六五四三二一'].flatMap(n=>['从'+n+'品','正'+n+'品']);
  const capital = {rank:4, homes:472, output:2950};
  const categories = ['财政','经济','民生','户口','治安','边防','朝廷任务'];
  const advice = ['留足银粮，量入为出','修渠分水或增辟农田','赈济缺粮户、减轻税负','增建民居、安顿来户',
    '加强巡防，及时审结争讼','补充军需、整修城防','查阅书案，按期办结上命'];
  const inspectors = [
    {name:'严御史',hint:'直言敢谏，曾上疏弹劾行贿者',result:'检举私请，没收礼银',bonus:-12},
    {name:'梁给事',hint:'素有收受节礼的风声',result:'收下私礼，擅加考分',bonus:9},
    {name:'杜主事',hint:'谨守旧例，不喜应酬',result:'原封退回',bonus:0}
  ];
  const round = Math.round;
  const noop = ()=>{};
  const points = value=>Math.max(0,Math.min(100,round(value)));
  const annual = s=>s.career.years.at(-1);
  const graded = s=>annual(s)?.year===s.year;
  const regional = s=>s.domains&&s.regions?root.ReignRegions.influence(s):{verdict:0,competition:0,produce:0};

  function begin(s) {
    const border = s.scenario==='border' || s.rank===4;
    const tenure = s.year-s.career.since;
    const rival = (s.year+s.rank)%3;
    s.career.term = {
      year:s.year, rank:s.rank, days:0, lastDay:0, drought:false, mid:null,
      totals:{money:0,grain:0,trust:0,homes:0,order:0,defense:0},
      weights:border?[15,15,15,10,10,20,15]:[15,20,20,10,10,10,15],
      target:2050, people:Math.min(472,Math.max(380,s.career.first.homes)),
      // 每五年轮值封缺，正常年份公布同场人选的分数线，久任稍有优先。
      vacancy:s.year%5!==0, cutoff:74+2*s.rank+rival-Math.min(3,tenure),
      inspector:(s.year-1)%inspectors.length
    };
  }
  function portrait(s) {
    const w=s.water||{};
    return {
      homes:s.homes, money:s.money, grain:s.grain, privateMoney:s.privateMoney,
      rank:s.rank, tax:s.tax, trust:s.trust, order:s.order, defense:s.defense,
      output:s.output||0, irrigated:s.irrigated, buildings:{...s.buildings},
      agent:w.status==='draft'?'':w.agentName||'', cases:w.cases||0, gifts:w.gifts||0, donations:w.donations||0,
      salary:s.salaryTotal||0, dividends:s.dividendTotal||0, shares:s.fund||0,
      measures:[s.relay===s.year?'合修驿道':'',s.inspect===s.year?'巡核属县':'',
        s.deploy===s.year?'调集边军':''].filter(Boolean),
      arrivals:s.market?.arrivals||0, diverted:s.market?.diverted||0,
      families:[0,24,42].map(i=>s.families?.[i]).filter(Boolean).map(f=>({
        name:f.name, water:f.water, grain:f.grain, harvest:f.harvest, hungry:f.hungry
      }))
    };
  }
  function init(s) {
    if (s.career) return;
    s.review=null;
    s.career={first:portrait(s),since:s.year,grade:5+s.rank*2,years:[],inviteFrom:0,petition:false};
    begin(s);
  }
  function newYear(s,log=noop) {
    if (s.review || s.ending || s.year<=s.career.term.year) return;
    begin(s);
    log('新岁考目已到。'+goals(s));
  }

  // 财政和民生等取实历日均值，不能用最后一日的突击拨款改写全年。
  // 夏收折全年四成二。未到夏收时，沿用常年收成估计，仅用于提示。
  function score(s) {
    const archived=s.review||(graded(s)?annual(s):null);
    if (archived) return {local:archived.local,court:archived.court,marks:[...archived.marks]};
    const t=s.career.term;
    const mean=k=>t.days?t.totals[k]/t.days:s[k];
    const observed=t.lastDay||s.day-1;
    const season=observed>=270?1:observed>=150?.42:0;
    const harvest=season?(s.output||0)/season:t.target;
    const finance=55*points(mean('money')/15)/100+45*points(mean('grain')/8.5)/100;
    const marks=[finance,80*harvest/t.target,mean('trust'),80*mean('homes')/t.people,
      mean('order'),mean('defense'),s.merit].map(points);
    const weighted=marks.map((v,i)=>v*t.weights[i]);
    const local=round(weighted.slice(0,6).reduce((a,b)=>a+b,0)/(100-t.weights[6]));
    const court=points(weighted.reduce((a,b)=>a+b,0)/100+regional(s).verdict);
    return {local,court,marks};
  }
  function daily(s,log=noop) {
    const t=s.career.term;
    if (s.review || s.ending || graded(s) || t.year!==s.year || t.lastDay>=s.day) return;
    t.days++;
    t.lastDay=s.day;
    t.drought ||= s.drought;
    // 银粮按日封顶，月底临时借入巨款也只能补当日的缺口。
    for (const key of Object.keys(t.totals)) {
      const value=key==='money'?Math.min(1500,s.money):key==='grain'?Math.min(850,s.grain):s[key];
      t.totals[key]+=value;
    }
    if (s.day===180) {
      t.mid=score(s);
      log('年中巡察，地方 '+t.mid.local+' 分，朝廷预评 '+t.mid.court+' 分。'+
        (t.mid.court<60?'恐有失考之虞。':'')+suggest(t.mid));
    }
    if (s.day!==360) return;
    const draft=score(s);
    const disaster=t.drought && draft.marks[1]<80;
    // 复核补偿经核实的灾损，或补录上命考项未能反映的地方政绩。
    const relief=disaster?Math.min(7,Math.ceil((80-draft.marks[1])/5)):0;
    const evidence=Math.min(5,Math.max(0,Math.floor((draft.local-draft.marks[6])/5)));
    s.review={year:s.year,stage:'draft',...draft,base:draft.court,appeal:Math.max(relief,evidence),
      reason:relief>evidence?'报旱情，请减本年收成考额':'对照民册与户簿，补陈治绩'};
    log('岁末述职，初拟 '+draft.court+' 分。请核对考册，再决定是否申诉。');
  }

  function promotion(s) {
    const t=s.career.term;
    return t.cutoff-Math.min(2,Math.floor(s.influence/6))-regional(s).competition;
  }
  function qualifies(s) {
    return s.rank>=capital.rank && s.homes>=capital.homes && s.output+regional(s).produce>=capital.output;
  }
  function canPetition(s) {
    return s.year<s.career.inviteFrom && !s.career.petition;
  }
  function options(s) {
    const r=s.review;
    if (s.ending) return [];
    const seek={id:'petition',title:'上书求调',desc:'请留期内主动求调。按本年考绩、官职、户口与粮产核准。'};
    if (!r) return !graded(s) && canPetition(s)?[seek]:[];
    if (r.stage==='draft') return [
      {id:'confirm',title:'照案定考',desc:'依初拟 '+r.court+' 分具结。定考后不能再申诉。'},
      {id:'appeal',title:'据实申诉',desc:r.reason+'，复核后 '+points(r.base+r.appeal)+' 分。',
        disabled:r.appeal?'':'暂无灾损或漏记政绩可复核'},
      {id:'endorse',title:'请人举荐',desc:'耗人脉 3，举荐后 '+points(r.base+5)+' 分。',disabled:s.influence>=3?'':'人脉不足 3'},
      {id:'bribe',title:'私送节礼',desc:'动用私银 40 两。可能加 9 分、退礼或被检举扣 12 分。',
        disabled:s.privateMoney>=40?'':'私银不足 40 两'}
    ];
    if (r.stage==='dismissed') return [{id:'leave',title:'交印离任',desc:'连续三年失考，封存任职实录。'}];
    if (r.stage==='invite') return [
      {id:'capital',title:'接诏入京',desc:'即刻离任，翻阅《河西任职实录》。'},
      {id:'stay',title:'上疏请留',desc:'继续治理，三年后符合条件可再邀。其间可上书求调。'},
      {id:'nominate',title:'举荐他人',desc:'让贤并请留，三年后再议。'},
      {id:'defer',title:'暂缓赴任',desc:'保留至下一次年考，届时复核资格。'}
    ];
    if (r.stage!=='settled') return [];
    const next={id:'next',title:'开启下一年',desc:'保存本年定考，沿用现有授权与工程。'};
    return r.qualified && !r.reply && canPetition(s)?[seek,next]:[next];
  }

  function settle(s,id,log) {
    const r=s.review, c=s.career, t=c.term, officer=inspectors[t.inspector];
    const cutoff=promotion(s);
    let bonus=0, action='照案具结';
    if (id==='appeal') { bonus=r.appeal; action=r.reason; }
    if (id==='endorse') { s.influence-=3; bonus=5; action='获举荐，耗人脉 3'; }
    if (id==='bribe') {
      bonus=officer.bonus;
      if (bonus) s.privateMoney-=40;
      action=officer.name+officer.result+(bonus?'，私银支出 40 两':'，私银未支');
    }
    r.action=action;
    r.choice=id;
    r.court=points(r.base+bonus);
    r.passed=r.court>=60;
    r.beforeRank=s.rank;
    r.stage='settled';
    s.fails=r.passed?0:s.fails+1;
    if (s.fails>=3) {
      r.stage='dismissed';
      r.result='连续三年失考，奉命撤职';
    } else if (s.fails) {
      if (s.fails===2 && s.rank>0) s.rank--;
      r.result=s.fails===1?'申诫，限来年整改':'留任察看，再失考即撤职';
      if (s.rank<r.beforeRank) r.result='降任'+titles[s.rank]+'，原职越权事项移交。'+r.result;
      c.grade=Math.max(0,c.grade-1);
    } else {
      r.result='年考合格，续任'+titles[s.rank];
      if (s.rank<4 && t.vacancy && r.court>=cutoff) {
        s.rank++;
        r.result='擢升'+titles[s.rank]+'，可办'+powers[s.rank];
      } else if (s.rank<4) {
        r.result+=t.vacancy?'。本年升任须 '+cutoff+' 分':'。本年无缺';
      }
      c.grade=Math.min(17,Math.max(c.grade+(r.court>=80?1:0),5+s.rank*2));
      if (qualifies(s)) {
        r.qualified=true;
        if (s.year>=c.inviteFrom || c.petition) r.stage='invite';
      }
    }
    if (s.rank!==r.beforeRank) c.since=s.year+1;
    c.petition=false;
    r.rank=s.rank;
    r.fails=s.fails;
    if(s.domains&&s.regions)r.region={...regional(s),report:root.ReignRegions.summary(s),
      battles:s.border?.battles||0,fallen:s.border?.fallen.length||0};
    c.years.push({...r,grade:c.grade,mid:t.mid,weights:t.weights,city:portrait(s)});
    log(action+'。正式考绩 '+r.court+' 分，'+r.result+'。'+(r.stage==='invite'?'朝廷已发入京诏书。':''));
  }

  function act(s,id,log=noop) {
    const r=s.review,c=s.career;
    if (r && (r.year!==s.year || s.day!==360 || graded(s)!==(r.stage!=='draft'))) return false;
    if (!options(s).some(o=>o.id===id && !o.disabled)) return false;
    if (id==='petition') {
      if (r) r.stage='invite';
      else c.petition=true;
      log(r?'求调获准，朝廷送来入京诏书。':'已递求调疏，岁末按本年实绩复核。');
    } else if (r.stage==='draft') {
      settle(s,id,log);
    } else if (id==='next') {
      s.review=null;
    } else if (id==='capital' || id==='leave') {
      s.ending=id==='capital'?'capital':'dismissed';
      annual(s).reply=id==='capital'?'接诏入京':'交印离任';
      log(annual(s).reply+'，任职实录已封存。');
      s.review=null;
    } else {
      c.inviteFrom=s.year+(id==='defer'?1:3);
      r.reply={stay:'请留获准',nominate:'荐贤请留',defer:'暂缓赴任'}[id];
      annual(s).reply=r.reply;
      r.stage='settled';
      log(r.reply+'。第 '+c.inviteFrom+' 年再核入京资格。');
    }
    return true;
  }

  function goals(s) {
    const t=s.career.term;
    return categories.map((k,i)=>k+t.weights[i]+'%').join('、')+'。满 60 分及格。';
  }
  function suggest(a) {
    const i=a.marks.indexOf(Math.min(...a.marks));
    return a.marks[i]>=90?'七项均优。':categories[i]+' '+a.marks[i]+' 分，宜'+advice[i]+'。';
  }
  function summary(s) {
    const r=s.review;
    if (s.ending) return s.ending==='capital'?'奉诏入京':'撤职离任';
    if (r?.stage==='invite') return '入京诏书已至';
    if (r?.stage==='dismissed') return '三次失考，交印离任';
    if (r) return (r.stage==='draft'?'岁末初评':'正式考绩')+' '+r.court+' 分';
    return titles[s.rank]+' · '+(s.fails?'连失 '+s.fails+' 考':'第 '+s.year+' 年');
  }
  function details(s) {
    const c=s.career,t=c.term,r=s.review;
    const a=r||score(s),lines=[];
    if (r && r.stage!=='draft') {
      lines.push(r.action+'。初评 '+r.base+' 分，正式 '+r.court+' 分。'+r.result+'。');
      if (r.stage==='invite') lines.push('官职、户口与实收均已达标。诏请入京，亦可留守河西。');
      if (r.reply) lines.push(r.reply+'，第 '+c.inviteFrom+' 年再核。');
    }
    if (s.fails===2 && (!r || r.stage==='draft')) lines.push('已连续失考两次。再失考即撤职，本年及格可清零。');
    lines.push('地方实绩 '+a.local+' 分，'+(r&&r.stage!=='draft'?'朝廷考绩':'朝廷预估')+' '+a.court+' 分。'+suggest(a));
    if (r?.stage==='draft') {
      const officer=inspectors[t.inspector];
      lines.push('本年考官'+officer.name+'，'+officer.hint+'。以下四案择一即定考。');
    }
    lines.push(categories.map((k,i)=>k+' '+a.marks[i]).join(' · '));
    if (t.mid) lines.push('年中巡察，地方 '+t.mid.local+' 分，朝廷预评 '+t.mid.court+' 分。仅供参照。');
    lines.push(goals(s),'日均库银与存粮计财政。全年实收 '+t.target+' 石、日均 '+t.people+' 户各折 80 分。'+
      (t.lastDay<150?'夏收前产量暂按常年估计。':t.lastDay<270?'夏收按全年四成二折算。':''));
    lines.push(grades[c.grade]+titles[s.rank]+'。职权包括'+powers.slice(0,s.rank+1).join('、')+'。');
    if (s.rank<4 && (!r || r.stage==='draft')) lines.push('下职'+titles[s.rank+1]+'，可办'+powers[s.rank+1]+'。'+
      (t.vacancy?'本年竞争须达 '+promotion(s)+' 分。':'本年暂无空缺。'));
    const adj=regional(s);
    if(s.domains&&s.regions)lines.push('州务与追责合计 '+adj.verdict+' 分，升职竞争加成 '+adj.competition+
      ' 分。属县收成的一成折计 '+adj.produce+' 石，仅计入入京实收。');
    lines.push('入京需当年及格。'+titles[s.rank]+' / '+titles[capital.rank]+'，'+s.homes+' / '+capital.homes+' 户，实收 '+
      round((s.output||0)+adj.produce)+' / '+capital.output+' 石。');
    if (c.petition) lines.push('求调疏已递，待年末核准。');
    else if (canPetition(s) && !r?.reply) lines.push('上次请留后，第 '+c.inviteFrom+' 年可再邀。也可先上书求调。');
    return lines;
  }

  function record(s) {
    const c=s.career, first=c.first, last=portrait(s);
    const rows=[
      (s.ending==='capital'?'奉诏入京':s.ending==='dismissed'?'交印离任':'在任')+' · '+titles[first.rank]+'至'+titles[s.rank]+'，历经 '+c.years.length+' 次年考。',
      '户口 '+first.homes+' 至 '+last.homes+' 户，民心 '+first.trust+' 至 '+last.trust+'。库银 '+round(first.money)+' 至 '+round(last.money)+' 两，官粮 '+round(first.grain)+' 至 '+round(last.grain)+' 石。',
      '随身私银 '+round(first.privateMoney)+' 至 '+round(last.privateMoney)+' 两。历年俸银 '+last.salary+' 两，驼行净分红 '+last.dividends+' 两，现存股本 '+last.shares+' 两。水案收礼 '+last.gifts+' 两，捐俸 '+last.donations+' 两。',
      '水案办结 '+last.cases+' 件，灌溉 '+(last.irrigated||0)+' 户。官署办结 '+(s.handled||0)+' 案，逾期 '+(s.missed||0)+' 案。'
    ];
    for (const f of last.families) rows.push(f.name+'家，'+(f.water?'得水':'缺水')+'，本年收粮 '+round(f.harvest)+' 石，余粮 '+round(f.grain)+' 石。'+(f.hungry?'已缺粮 '+f.hungry+' 日。':''));
    for (const row of c.years) {
      const a=row.city,b=a.buildings;
      rows.push('第 '+row.year+' 年 · 地方 '+row.local+'，朝廷 '+row.court+'。'+row.action+'，'+row.result+'。'+(row.reply?row.reply+'。':''));
      if(row.region)rows.push(row.region.report+'。调考 '+row.region.verdict+' 分，属县折计 '+row.region.produce+
        ' 石。历年交战 '+row.region.battles+' 次，阵亡 '+row.region.fallen+' 人。');
      const rate={light:'轻赋',normal:'常赋',heavy:'加征'}[a.tax];
      rows.push((a.agent?'水务由'+a.agent+'经办。':'')+(a.measures.length?a.measures.join('、')+'。':'')+
        '岁末行'+rate+'，实收 '+round(a.output)+' 石，商队运入 '+round(a.arrivals)+' 石。'+a.homes+' 户，民心 '+a.trust+'，自建民宅 '+(b.house||0)+' 座、商铺 '+(b.shop||0)+' 间。');
    }
    return rows;
  }

  root.ReignCareer={inspectors:inspectors.map(({name,hint})=>({name,hint})),init,newYear,daily,score,options,act,details,summary,record,titles,powers,grades,capital};
})(globalThis);
