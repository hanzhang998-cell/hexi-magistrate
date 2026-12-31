// 军册按户号点名，军需独立于县库。下令时封存战场和补给，三个阵次各占一个县历日。
(function(root){
  'use strict';
  const noop=()=>{};
  const mark=n=>Math.min(100,Math.max(0,n));
  const days=(s,t)=>Math.max(0,t-s.turn);
  const orders={front:'正面推进',flank:'轻骑绕袭',hold:'拒马固守'};
  const modes={manual:'亲自指挥',quick:'快速结算',auto:'将领自主'};
  const terrain=['河谷','沙原','隘口'];
  const plan=['front','flank','hold'];
  const commanding=s=>s.border?.battle?.phase==='command';
  const corps=s=>s.living?.people||[];
  const food=b=>Math.ceil((b.roster.length+b.wounded.length)/3);
  const salary=b=>Math.ceil((b.roster.length+b.wounded.length)/2);
  const region=s=>root.ReignRegions.county(s,'yumen');
  const clock=s=>s.border.truce>s.turn;
  const elevated=s=>root.ReignRegions.authority(s)>=4;
  function note(s,text,log){
    const a=s.border.events;
    a.push({at:s.turn,text});
    if(a.length>80)a.shift();
    log('边报 · '+text);
  }
  function census(s,n){
    const b=s.border;
    // 阵亡士兵保留原名册。遗属受恤后须等十八年，方可由下一代重新应募。
    const barred=b.fallen.filter(v=>!v.paid||s.turn-v.at<18*360);
    const served=new Set([...b.roster,...b.wounded,...b.prisoners,...barred].map(v=>v.id));
    if(b.coach)served.add(b.coach.id);
    return corps(s).filter(p=>!served.has(p.id)&&p.address!=='waiting').slice(0,n)
      .map(({id,name})=>({id,name,joined:s.turn}));
  }
  // 饷银和抚恤归入原户家计，已迁户寄原籍，均从军库或县库先扣再付。
  function pay(s,people,coins){
    if(!people.length||!coins)return;
    const b=s.border,amount=coins*100;
    const homes=new Map(corps(s).map(p=>[p.id,p]));
    people.forEach((v,i)=>{
      const fen=Math.floor(amount/people.length)+(i<amount%people.length?1:0);
      const p=homes.get(v.id);
      if(p)p.money=(Math.round(p.money*100)+fen)/100;
      else b.sent+=fen;
    });
  }
  function dispatch(s,source,text,delay,truth=false){
    const b=s.border;
    b.news.push({front:b.front.id,at:s.turn,due:s.turn+delay,source,text,truth});
    if(b.news.length>40)b.news.shift();
  }
  function encounter(s){
    const b=s.border,i=++b.serial,war=s.regions.court.war;
    const strength=24+(7*i+3*s.year)%11+(war?5:0)+(s.scenario==='border'?4:0);
    const type=(i-1)%3;
    b.front={id:i,at:s.turn,until:s.turn+42,type,strength,enemy:'西陲游骑',scouted:false,checked:false};
    dispatch(s,'凉州邸报',terrain[type]+'外见马迹，或有游骑 '+(strength+7)+' 名。',0);
    dispatch(s,'商旅见闻','驼行只见 '+(strength-6)+' 骑过烽堠。',1);
  }
  function init(s,model,ground,log=noop){
    if(s.border)return;
    const b=s.border={last:0,days:0,year:s.year,roster:[],wounded:[],prisoners:[],fallen:[],sent:0,
      cash:60,grain:72,gear:24,horses:4,morale:65,merit:0,trained:0,recruited:0,paid:0,pensions:0,
      battles:0,wins:0,serial:0,front:null,next:0,battle:null,news:[],events:[],records:[],
      truce:0,permit:0,petition:0,retireAt:0,trainAt:0,helper:0,coach:null,
      parties:{
        tribe:{name:'赤河部',leader:'阿塔',want:'牧草和河水',pact:'旧有饮马约',trust:38,at:0},
        prefect:{name:'凉州',leader:'柳使君',want:'边仓口粮',pact:'两地共防',trust:52,at:0},
        guild:{name:'西行驼社',leader:'曹行首',want:'商路护送',pact:'春秋互市',trust:45,at:0}
      }};
    b.roster=census(s,18);
    encounter(s);
    note(s,'西营点卯 '+b.roster.length+' 户，河谷有警，可遣斥候查证。',log);
  }
  function departure(s){
    const b=s.border,f=b.front;
    const supply=Math.ceil(b.roster.length/2),gear=Math.ceil(b.roster.length/5);
    if(!f||b.battle||clock(s)||s.day>358||b.roster.length<8||b.grain<supply||b.gear<gear)return;
    const service=root.ReignEconomy.operations(s).byKind;
    // 城防与烽燧只取出发时实际在用的设施。旅途中启停、用饷不回改已封存的阵表。
    const guard=Math.floor(s.defense/15)+Math.min(5,(s.frontier?.stage||0)+2*(service.fort||0)+(service.watch||0));
    const scout=f.checked?4:f.scouted&&s.turn>=f.arrival?2:0;
    return {id:f.id,start:s.turn,type:f.type,foe:f.strength,grain:supply,gear,troops:b.roster.length,
      guard,morale:b.morale,level:b.trained+(b.coach?2:0),horses:b.horses,ally:b.helper,scout,
      orders:[],rounds:[],phase:'command',points:0};
  }
  function recommend(q,i){
    const order=plan[(q.type+i)%3];
    return order==='flank'&&q.horses<4?'hold':order;
  }
  function command(s,id,profile){
    const b=s.border;
    if(!b.battle){
      b.battle=profile;
      profile.mode=id;
      b.grain-=profile.grain;b.gear-=profile.gear;b.helper=0;
    }
    const q=b.battle;
    if(Object.hasOwn(orders,id))q.orders.push(id);
    if(id==='quick'||id==='auto'){
      while(q.orders.length<3){
        const i=q.orders.length;
        q.orders.push(id==='quick'?plan[i]:recommend(q,i));
      }
    }
    if(q.orders.length===3)q.phase='march';
  }
  function round(s,log){
    const b=s.border,q=b.battle;
    const i=q.rounds.length,order=q.orders[i],best=plan[(q.type+i)%3];
    const skill=(best===order?5:order==='hold'?0:-3)+(order==='flank'?(q.horses>=4?2:-6):0);
    const points=q.troops+q.guard+q.scout+q.level+q.ally+Math.floor((q.morale-50)/7)+skill-q.foe;
    q.points+=points;
    q.rounds.push({turn:s.turn,order,points});
    if(i!==2)return;
    const victory=q.points>=0,injury=Math.min(q.troops,Math.max(2,4-Math.floor(q.points/15)));
    const dead=Math.min(injury,Math.max(1,Math.floor(injury/3)));
    const captured=victory?0:Math.min(injury-dead,Math.ceil(injury/4));
    const wounded=injury-dead-captured;
    const lost=b.roster.splice(0,injury);
    b.fallen.push(...lost.slice(0,dead).map(p=>({...p,at:s.turn,paid:false})));
    b.prisoners.push(...lost.slice(dead,dead+captured));
    b.wounded.push(...lost.slice(dead+captured).map(p=>({...p,due:s.turn+21})));
    const mounts=q.orders.includes('flank')&&q.horses>0?1:0;
    b.horses-=mounts;
    b.records.push({...q,phase:'done',finish:s.turn,victory,dead,captured,wounded,mounts,
      losses:lost.map(p=>({id:p.id,name:p.name}))});
    if(b.records.length>80)b.records.shift();
    b.battles++;
    if(victory)b.wins++;
    b.morale=mark(b.morale+(victory?5:-6));b.merit+=victory?3:0;
    s.defense=mark(s.defense+(victory?5:-4));s.trust=mark(s.trust-(victory?0:2));
    const ally=region(s);
    ally.guard=mark(ally.guard+(victory?3:-5));
    b.next=s.turn+75;b.front=b.battle=null;
    note(s,terrain[q.type]+(victory?'击退游骑':'失守')+'。阵亡 '+dead+'，伤 '+wounded+'，被俘 '+captured+
      '。玉门守备随之'+(victory?'提高。':'降低。'),log);
    s.domains.alert=s.turn;
  }
  function month(s,log){
    const b=s.border,amount=salary(b),ration=food(b);
    const wage=Math.min(amount,b.cash),fed=Math.min(ration,b.grain);
    pay(s,b.roster.concat(b.wounded),wage);
    b.cash-=wage;b.grain-=fed;b.paid+=wage;
    const short=wage<amount||fed<ration;
    b.morale=mark(b.morale+(short?-6:b.morale<70?2:0));
    if(short){
      if(!b.shortage){
        s.domains.alert=s.turn;
        note(s,'西营饷粮不足。军心每月下滑，补足饷粮后可整训。',log);
      }
    }
    b.shortage=short;
  }
  function daily(s,model,ground,log=noop){
    const b=s.border;
    if(!b||b.last>=s.turn||s.review||s.ending||commanding(s))return;
    b.last=s.turn;b.days++;
    if(b.coach&&b.coach.until<=s.turn+1)b.coach=null;
    if(b.petition&&b.petition<=s.turn+1){
      b.permit=s.turn+61;b.petition=0;
      note(s,'朝廷准予议和，六十日内可用印一次。',log);
    }
    if(b.wounded.length&&!b.battle){
      const back=b.wounded.filter(v=>v.due<=s.turn+1);
      for(const p of back){delete p.due;b.roster.push(p)}
      if(back.length){
        b.wounded=b.wounded.filter(v=>v.due);
        note(s,'医帐复点，'+back.length+' 名伤兵归队。',log);
      }
    }
    if(b.battle)round(s,log);
    else if(b.front&&b.front.until<=s.turn+1){
      b.next=s.turn+70;b.front=null;
      if(!clock(s)){
        const c=region(s);
        c.guard=mark(c.guard-2);
        note(s,'西营未出，玉门自行防守，守备减 2。',log);
      }
    }else if(!b.front&&b.next<=s.turn+1&&!clock(s)){
      encounter(s);
      note(s,terrain[b.front.type]+'再报马踪，四十二日内可出兵。',log);
    }
    if(s.day%30===0)month(s,log);
  }
  function newYear(s){
    if(s.border&&s.border.year<s.year)s.border.year=s.year;
  }
  function quote(s,id){
    const b=s.border,f=b?.front;
    if(!b||s.review||s.ending||typeof id!=='string')return;
    if(commanding(s)){
      if(Object.hasOwn(orders,id)||id==='quick'||id==='auto')return [orders[id]||modes[id],()=>command(s,id)];
      return;
    }
    if(b.battle)return;
    if(Object.hasOwn(modes,id)){
      const q=departure(s);
      if(!q)return;
      return [modes[id]+' · '+terrain[q.type]+'，拨粮 '+q.grain+' 石、军械 '+q.gear+' 具',()=>command(s,id,q)];
    }
    const c=region(s),{tribe,prefect,guild}=b.parties;
    const canOffer=tribe.at<=s.turn;
    const pact=(p,improve,t=30)=>{p.trust=mark(p.trust+improve);p.at=s.turn+t};
    if(id==='recruit'&&s.money>=12&&s.grain>=4&&b.roster.length+b.wounded.length+b.prisoners.length<=44){
      const fresh=census(s,4);
      if(fresh.length<4)return;
      return ['募兵四户，发安家银',()=>{
        s.money-=12;s.grain-=4;b.grain+=4;
        pay(s,fresh,12);
        b.roster.push(...fresh);b.recruited+=4;
      }];
    }
    if(id==='retire'&&b.roster.length>=8&&b.retireAt<=s.turn)
      return ['四户解甲还乡',()=>{b.roster.splice(-4);b.retireAt=s.turn+30}];
    if(id==='coach'&&!b.coach&&b.roster.length>=9&&b.roster[0].joined<=s.turn-90&&b.cash>=8)
      return ['老兵解甲，转任乡勇教头一年',()=>{
        b.coach={...b.roster.shift(),until:s.turn+360};
        b.cash-=8;pay(s,[b.coach],8);
      }];
    if(id==='supply'&&s.money>=42&&s.grain>=30&&b.cash<=160&&b.grain<=180)
      return ['补饷银 36 两、口粮 30 石，置械 8 具',()=>{
        s.money-=42;s.grain-=30;b.cash+=36;b.grain+=30;b.gear+=8;
      }];
    if(id==='ration'&&b.grain<=180&&s.market.open&&s.money>=54)
      return ['官银 54 两另购军粮 30 石',()=>{s.money-=54;b.grain+=30}];
    if(id==='wages'&&b.cash<=160&&s.money>=36)
      return ['单补军饷 36 两',()=>{s.money-=36;b.cash+=36}];
    if(id==='forge'&&b.gear<=16&&s.money>=9)
      return ['整修军械八具',()=>{s.money-=9;b.gear+=8}];
    if(id==='mounts'&&s.industry?.stock.horse>=4&&b.horses<=20)
      return ['调军马四匹',()=>{if(!root.ReignIndustry.mounts(s,4))return false;b.horses+=4}];
    if(id==='train'&&b.grain>=6&&b.cash>=4&&b.trained<5&&b.trainAt<=s.turn)
      return ['操练营伍',()=>{
        b.grain-=6;b.cash-=4;b.morale=mark(b.morale+8);b.trained++;b.trainAt=s.turn+30;
      }];
    if(id==='pension'){
      const bereaved=b.fallen.filter(x=>!x.paid),sum=bereaved.length*4;
      if(!sum||s.money<sum)return;
      return ['抚恤 '+bereaved.length+' 户，合银 '+sum+' 两',()=>{
        s.money-=sum;pay(s,bereaved,sum);
        for(const p of bereaved)p.paid=true;
        b.pensions+=sum;b.morale=mark(b.morale+2);
      }];
    }
    if(id==='ransom'&&b.prisoners.length&&s.money>=6){
      const n=Math.min(b.prisoners.length,Math.floor(s.money/6));
      return ['赎回被俘军户 '+n+' 人',()=>{
        s.money-=6*n;b.roster.push(...b.prisoners.splice(0,n));
        tribe.trust=mark(tribe.trust+2);
      }];
    }
    if(id==='scout'&&f&&!f.scouted&&s.money>=4&&b.grain>=2)
      return ['斥候出营，两日递信',()=>{
        s.money-=4;b.grain-=2;f.scouted=true;f.arrival=s.turn+2;
        dispatch(s,'斥候驿使','初探 '+(f.strength+1)+' 骑，警戒森严。',2);
        dispatch(s,'守烽人私信','循蹄印约 '+(f.strength-1)+' 骑。',2);
      }];
    if(id==='verify'&&f?.scouted&&f.arrival<=s.turn&&!f.checked&&s.money>=3)
      return ['合验驿信',()=>{
        s.money-=3;f.checked=true;
        dispatch(s,'军府验报','实有 '+f.strength+' 骑，营地在'+terrain[f.type]+'。',0,true);
      }];
    if(id==='pasture'&&canOffer&&s.grain>=15&&b.horses<=20)
      return ['借牧场，以粮易马',()=>{s.grain-=15;b.horses+=4;pact(tribe,5)}];
    if(id==='water'&&canOffer&&s.irrigated>=38&&s.grain>=6)
      return ['让水饮马，拨粮补田户',()=>{
        s.grain-=6;s.trust=mark(s.trust-1);pact(tribe,14);
      }];
    if(id==='trade'&&s.market.open&&s.grain>=16&&prefect.at<=s.turn&&c.money>=24)
      return ['凉州互市，借道玉门换银',()=>{
        s.grain-=16;s.money+=24;c.money-=24;c.grain+=16;
        pact(prefect,8);
      }];
    if(id==='assist'&&!b.helper&&prefect.at<=s.turn&&c.reserve>=10&&s.grain>=8&&
      (prefect.trust>=60||root.ReignRegions.authority(s)>=2))
      return ['调玉门六骑协防一战',()=>{
        b.helper=6;c.reserve-=6;s.grain-=8;c.grain+=8;pact(prefect,-6,60);
      }];
    if(id==='escort'&&guild.at<=s.turn&&s.market.open&&s.market.guardUntil<=s.turn&&b.grain>=10&&b.roster.length>=12)
      return ['护送驼社三十日',()=>{
        b.grain-=10;s.market.guardUntil=s.turn+30;pact(guild,6);
      }];
    if(id==='permit'&&!b.petition&&!clock(s)&&b.permit<=s.turn&&!elevated(s)&&s.money>=4)
      return ['递交议和奏疏',()=>{s.money-=4;b.petition=s.turn+5}];
    if((id==='truce'||id==='secret')&&!clock(s)&&s.money>=18&&tribe.trust>=38){
      const allowed=elevated(s)||b.permit>s.turn;
      if((id==='truce')!==allowed)return;
      return [allowed?'奉准停战':'越权缔约',log=>{
        s.money-=18;b.permit=0;b.petition=0;
        const duration=tribe.trust>=50?120:90;
        b.truce=s.turn+duration;b.next=b.truce;b.front=null;
        tribe.trust=mark(tribe.trust+3);
        if(!allowed)root.ReignRegions.violation(s,'越权缔约案',log);
      }];
    }
  }
  function act(s,id,model,ground,log=noop){
    const a=quote(s,id);
    if(!a||a[1](log)===false)return false;
    note(s,a[0]+(commanding(s)?'。请续下军令。':beyond(s)?'。推进三日结算。':'。'),log);
    return a[0];
  }
  const beyond=s=>s.border.battle?.phase==='march';
  function summary(s){
    const b=s.border;
    return '西营 '+b.roster.length+' 人 · '+(commanding(s)?'军阵待令':b.battle?'交战中':clock(s)?'停战余 '+days(s,b.truce)+' 日':
      b.front?terrain[b.front.type]+'有警':'休整')+' · '+b.wins+' 胜 '+(b.battles-b.wins)+' 负';
  }

  function formation(q,shown){
    const map=['M0 11Q90 90 190 55T460 116','M0 93Q120 4 225 85T460 69','M0 34L170 73L290 46L460 87'];
    return '<div class="bd-map"><svg viewBox="0 0 460 140" preserveAspectRatio="none" aria-hidden="true">'+
      '<path fill="none" stroke="'+['#88a7a2','#dabc79','#9c8d67'][q.type]+'" stroke-width="14" d="'+map[q.type]+'"/>'+
      '<path fill="none" stroke="#856544" stroke-width="2" stroke-dasharray="5 4" d="M23 106L213 84L416 41"/>'+
      '</svg><b>'+terrain[q.type]+'　游骑 '+(shown?q.foe:'待查')+'</b><span>西营 '+q.troops+' · 援骑 '+q.ally+'</span>'+
      '<div>'+plan.map((_,i)=>'<strong class="'+(q.rounds[i]?q.rounds[i].points>=0?'won':'lost':'')+'">'+
        '第'+['一','二','三'][i]+'阵<br>'+(orders[q.orders[i]]||'待下令')+'</strong>').join('')+'</div></div>';
  }
  function render(s,view,ui){
    // 大灾之年从第二年开局，任职天数仍从一开始。按本局岁首偏移还原每张传令日期。
    const epoch=s.year-Math.floor((s.turn-1)/360);
    const date=t=>Reign.date(epoch+Math.floor((t-1)/360),1+(t-1)%360);
    const b=s.border,f=b.front,active=b.battle,q=active||departure(s);
    const act=(id,text)=>ui.act(id,text,!quote(s,id));
    const troops=['roster','wounded','prisoners','fallen'],names=['在营','养伤','被俘','阵亡'];
    const sections={camp:'西营点兵',pact:'交涉与谍报',roll:'军籍与抚恤',records:'历次军报'};
    const tab=commanding(s)?'camp':view.borderTab||'camp';
    const title='<div class="dm-row">'+(commanding(s)?'<b class="dm-warn">经营暂停 · 请下完三阵军令，或交由将领接手</b>':
      Object.entries(sections).map(([k,v])=>ui.pick('borderTab',k,v,k===tab)).join(''))+'</div>';
    const start=title+'<p>'+summary(s)+'　军心 '+b.morale+'　军功 '+b.merit+'　军马 '+b.horses+' 匹　伤 '+b.wounded.length+
      ' · 俘 '+b.prisoners.length+' · 待恤 '+b.fallen.filter(p=>!p.paid).length+'</p><div class="dm-grid"><div class="dm-card">';
    const cut='</div><div class="dm-card">',end='</div></div>';
    const history='<h3>西营军报</h3>'+b.events.slice(-15).reverse().map(e=>'<p class="dm-note">'+date(e.at)+'　'+ui.esc(e.text)+'</p>').join('');
    const recover='<div class="dm-row">'+act('pension','发抚恤 · 每户 4 两')+act('ransom','赎俘 · 每人 6 两')+'</div>';
    if(tab==='roll'){
      const k=troops.includes(view.roll)?view.roll:'roster';
      return start+'<h3>军户名册</h3><div class="dm-row">'+troops.map((v,i)=>ui.pick('roll',v,names[i]+' '+b[v].length,v===k)).join('')+
        '</div><table><tr><th>原户</th><th>从军日</th><th>军状</th></tr>'+b[k].slice().reverse().map(v=>'<tr><td>'+
        v.id+' · '+ui.esc(v.name)+'</td><td>'+date(v.joined)+'</td><td>'+(k==='wounded'?days(s,v.due)+' 日复归':
          k==='fallen'?date(v.at)+(v.paid?' 已恤':' 待恤'):k==='prisoners'?'待赎':'服役')+'</td></tr>').join('')+
        '</table>'+cut+'<h3>饷粮与遗属</h3><p>每户一丁。累计发饷 '+b.paid+' 两，给恤 '+b.pensions+' 两。迁往外县的军属已寄银 '+
        (b.sent/100).toFixed(2)+' 两。</p>'+recover+'<p>阵亡者永除军籍，原户领恤且满十八年后，子弟可再应募。伤兵休养二十日，伤中照发军饷。</p>'+
        '<div class="dm-row">'+act('retire','解甲四户 · 每月一次')+act('coach','老兵改任教头 · 营银 8 两')+'</div>'+
        '<p class="dm-note">'+(b.coach?'乡勇教头 '+ui.esc(b.coach.name)+' 尚余 '+days(s,b.coach.until)+' 日。':
          '服役九十日可解甲转任教头，营中须留八人。')+'任期一年，战势加 2。安家银、营饷、抚恤归入原户积蓄。</p>'+end;
    }
    if(tab==='records'){
      const rec=b.records.find(v=>v.id===+view.fight)||b.records.at(-1);
      return start+'<h3>战后查验</h3>'+(!rec?'<p>西营尚未出战。</p>':'<select data-d-select="fight">'+b.records.slice().reverse().map(v=>
        '<option value="'+v.id+'" '+(v===rec?'selected':'')+'>'+date(v.start)+'　'+terrain[v.type]+(v.victory?'胜':'负')+'</option>').join('')+
        '</select>'+formation(rec,true)+'<p>'+modes[rec.mode]+' · '+date(rec.start)+' 至 '+date(rec.finish)+
        '　耗粮 '+rec.grain+' 石、军械 '+rec.gear+' 具、军马 '+rec.mounts+' 匹。</p>'+
        '<p>三阵战势 '+rec.rounds.map(v=>v.points).join('、')+'，合计 '+rec.points+'。阵亡 '+rec.dead+'，被俘 '+rec.captured+'，负伤 '+rec.wounded+'。</p>'+
        '<p class="dm-note">伤亡与失踪军户　'+rec.losses.map(v=>ui.esc(v.name)).join('、')+'</p>'+recover)+cut+history+end;
    }
    if(tab==='pact'){
      const c=region(s),{tribe}=b.parties;
      const p=(v,buttons)=>'<h4>'+v.name+' · '+v.leader+'　信任 '+v.trust+'</h4><p class="dm-note">'+v.pact+'，需'+v.want+'。'+
        (v.at>s.turn?'再议尚需 '+days(s,v.at)+' 日。':'')+'</p><div class="dm-row">'+buttons+'</div>';
      return start+p(tribe,act('pasture','借牧场 · 15 石换 4 马')+act('water','让水 · 6 石、民心 −1'))+
        p(b.parties.prefect,act('trade','互市 · 16 石换 24 两')+act('assist','邀六骑 · 8 石'))+
        '<p class="dm-note">互市经玉门仓交割。信任 60 或知府以上可调玉门一队，现有 '+c.reserve+' 骑。</p>'+
        p(b.parties.guild,act('escort','护商三十日 · 军粮 10 石'))+
        '<h4>赤河休兵</h4><div class="dm-row">'+act('permit','请旨 · 4 两')+act('truce','奉准停战 · 18 两')+act('secret','越权缔约 · 18 两')+'</div>'+
        '<p class="dm-note">'+(b.petition?'待旨 '+days(s,b.petition)+' 日。':b.permit>s.turn?'准印余 '+days(s,b.permit)+' 日。':'')+
        '经略使可自行议和，余者请旨五日获准。信任 50 可停战一百二十日，通常九十日。</p>'+
        '<p class="dm-warn">越权缔约十五日后追责，罚私银，停办外任四十五日，本年考评扣 4 分。</p>'+
        cut+'<h3>军情互证</h3><div class="dm-row">'+act('scout','派斥候 · 4 两、军粮 2 石')+act('verify','互验 · 3 两')+'</div>'+
        '<p class="dm-note">传闻并列。斥候两日回信后方能互验，合验可知确数并提高战势。</p>'+
        b.news.filter(n=>n.due<=s.turn).slice(-10).reverse().map(n=>'<h4>'+n.source+' · 第 '+n.front+' 报</h4><p>'+n.text+
          '</p><p class="dm-note">'+date(n.at)+' 事发　'+date(n.due)+' 抵达</p>').join('')+end;
    }
    const at=commanding(s);
    const prep='<h3>军储</h3><p>营银 '+b.cash+' 两 · 军粮 '+b.grain+' 石 · 军械 '+b.gear+' 具 · 操练 '+b.trained+' 级</p>'+
      '<p class="dm-note">本月需饷 '+salary(b)+' 两、军粮 '+food(b)+' 石。饷粮不足扣军心，筹备只动县库一次。</p>'+
      '<div class="dm-row">'+act('recruit','募四户 · 12 两 4 石')+act('supply','补军需 · 42 两 30 石')+
      act('train','操练 · 营银 4 军粮 6')+act('mounts','调军马 4 匹')+ui.jump('industry','前往养马')+
      act('ration','购军粮 30 石 · 54 两')+act('wages','补饷 36 两')+act('forge','修军械 8 具 · 9 两')+'</div>'+
      (b.roster.length+b.wounded.length+b.prisoners.length>44?'<p class="dm-warn">军册上限 48 人，含伤兵及俘虏。请先赎人或解甲。</p>':'')+
      '<p class="dm-note">补给得营银 36 两、军粮 30 石和军械 8 具。每月可练一次，最高五级。产业仓有马 '+(s.industry?.stock.horse||0)+' 匹。</p>';
    const snapshot=q?formation(q,f.checked)+'<p class="dm-note">'+(active?'已拨':'需拨')+'军粮 '+q.grain+' 石、军械 '+q.gear+
      ' 具。城防助势 '+q.guard+'，侦知助势 '+q.scout+'。</p>':
      '<p>'+(clock(s)?'两地休兵，尚余 '+days(s,b.truce)+' 日。':!f?'玉门休整，约 '+days(s,b.next)+' 日后再报。':
      s.day>358?'岁末封营，请于新年发兵。':'兵员需八人，军粮每两人一石、军械每五人一具。可募兵补给。')+'</p>';
    const controls=at?'<h4>第 '+(q.orders.length+1)+' 阵 · 将领建议'+orders[recommend(q,q.orders.length)]+'</h4><div class="dm-row">'+
      Object.keys(orders).map(k=>act(k,orders[k])).join('')+act('quick','余阵快结')+act('auto','托付将领')+'</div>':
      active?'<p class="dm-warn">军令已定，推进 '+(3-q.rounds.length)+' 日见分晓。三州同历登账。</p>':
      '<div class="dm-row">'+Object.keys(modes).map(k=>act(k,modes[k])).join('')+'</div>';
    const last=b.records.at(-1);
    return start+'<h3>'+(f?terrain[f.type]+' · '+(active?'出师':'警期尚余 '+days(s,f.until)+' 日'):'玉门关')+'</h3>'+
      snapshot+controls+'<p class="dm-note">三阵各用一日，战势之和不低于零即胜。快结依次推进、绕袭、固守，将领依地形和马匹调阵。绕袭最好有四匹马。</p>'+
      (at?'':f?'<div class="dm-row">'+act('scout','派斥候 · 4 两 2 石')+act('verify','互验 · 3 两')+'</div>':'')+
      cut+(at?'<h3>用兵要诀</h3><p>河谷利正攻，沙原宜绕袭，隘口设拒马。每阵敌势轮替，次阵按河谷、沙原、隘口的次序推一位。</p>'+
      '<p>每阵以兵力、援骑、军心、城防、侦报和训练抗敌。得地利加 5，失势进攻减 3，缺马绕袭再减 6。三令落定后方能推进县历。</p>':
      prep+(last?'<h4>上战 · '+terrain[last.type]+(last.victory?'胜':'负')+'</h4><p>亡 '+last.dead+'　伤 '+last.wounded+'　俘 '+last.captured+'</p>'+recover:
      '<p class="dm-note">初到边关可先遣斥候，两日后互验。放弃应战由玉门自守，守备减 2。</p>'))+end;
  }
  root.ReignBorder={init,daily,newYear,act,render,commanding,summary};
})(globalThis);
