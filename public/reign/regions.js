// 州县各有一套常驻账本。切换舆图只换查阅对象，未接管的县仍由当地长官治理。
(function(root){
  'use strict';
  const places=[
    ['linze','临泽','甘州',1,18,25,4,318],
    ['shandan','山丹','甘州',1,72,29,5,275],
    ['guzang','姑臧','凉州',2,81,56,7,451],
    ['yongchang','永昌','凉州',2,67,83,8,293],
    ['dunhuang','敦煌','沙州',3,18,60,10,367],
    ['yumen','玉门','沙州',4,33,84,9,242]
  ];
  const groups={water:'河工派',silk:'通商派',guard:'边臣派'};
  const goals={water:'灌溉达 90 户',silk:'本年商粮到市 700 石',guard:'边防达 65'};
  const seasons=['春','夏','秋','冬'];
  const noop=()=>{};
  const clamp=n=>Math.max(0,Math.min(100,n));
  const date=(s)=>Reign.date(s.year,s.day);
  const office=n=>ReignCareer.titles[n];
  const authority=s=>s.regions?.suspended>s.turn?0:s.rank;
  const controlled=(s,c)=>authority(s)>=c.rank;
  const county=(s,id)=>s.regions?.counties.find(c=>c.id===id);
  const days=(s,n)=>Math.max(0,n-s.turn);
  const fulfilled=(s,side)=>side==='water'?s.irrigated>=90:side==='silk'?(s.market?.arrivals||0)>=700:s.defense>=65;
  function note(s,text,log){
    const a=s.regions.events;
    a.push({date:date(s),text});
    if(a.length>120)a.shift();
    log('州报 · '+text);
  }
  // 姓名、初任年龄和任期可重演。继任不改变常平仓、积案、土地或已签工程。
  function officer(i,n){
    return {name:'苏潘曹齐柳翟卢萧韩董邵靳'[(i+n*5)%12]+'怀仲知景元季'[n%6]+'恕和清远德安平礼'[(i*3+n)%8],
      age:31+(i*3+n)%13,skill:49+(i*13+n*11)%43,years:0};
  }
  function docket(c,year){
    const hidden=8+(c.index*7+year*11)%14;
    c.case={year,hidden:Math.min(c.grain,hidden),status:'open',order:'',due:0,rank:0};
    c.grain-=c.case.hidden;
  }
  function init(s,model,ground,log=noop){
    if(s.regions)return;
    const counties=places.map(([id,name,state,rank,x,z,distance,homes],index)=>{
      const c={id,name,state,rank,x,z,distance,index,homes,trust:62+index,guard:51+index*4,reserve:26+index*2,
        money:296+index*37,grain:340+index*24,land:{family:72+index*4,public:24,wild:30},
        harvest:0,annual:0,road:0,canal:0,works:null,officer:officer(index,0),succession:0,score:null,
        aidAt:0,drawAt:0,reviewed:0,closed:0,handled:0,tax:0};
      docket(c,s.year);
      return c;
    });
    s.regions={counties,shipments:[],serial:0,year:s.year,last:0,days:0,events:[],years:[],position:s.rank,
      court:{reign:1,years:1,age:43,money:3500,war:false,party:'water',approval:60,tribute:0,
        factions:{water:40,silk:34,guard:26}},side:'',suspended:0,
      pending:[],censure:0,penalty:0,service:0,appeals:0};
    note(s,'三州六县户簿送到。临泽社仓短粮，'+(s.rank?'可查核属县。':'可先上报核查。'),log);
  }
  function sync(s,model,ground,log=noop){
    const r=s.regions;
    if(!r)return;
    if(r.position!==s.rank){
      r.position=s.rank;
      note(s,'接印'+office(s.rank)+'，兼管 '+r.counties.filter(c=>controlled(s,c)).length+' 县，沿用原账和工程。',log);
    }
    for(const c of r.counties){
      const q=c.case;
      if(q.status==='sent'&&authority(s)<q.rank&&!q.handed){
        q.handed=true;
        note(s,c.name+'社仓案移交上官，已拨的钱粮不再重付。',log);
      }
    }
  }

  // 自行上报与越权盟约的归责只作用于查实之年。每份旧案只收一次卷。
  function violation(s,title,log=noop,year=s.year){
    if(!s.regions)return;
    const r=s.regions;
    r.pending.push({title,year,due:s.turn+15});
    note(s,title+'已被御史登记，十五日后覆核。',log);
  }
  function discipline(s,log){
    const r=s.regions;
    if(r.suspended&&r.suspended<=s.turn){
      r.suspended=0;
      note(s,'停职期满，奉批复任，恢复原有的州县调令。',log);
    }
    for(const file of r.pending.filter(p=>p.due<=s.turn+1)){
      const pay=Math.min(15,s.privateMoney);
      s.privateMoney-=pay;
      r.censure++;r.penalty+=4;r.suspended=s.turn+46;
      note(s,'查实第 '+file.year+' 年'+file.title+'。罚私银 '+pay+' 两，本年考评扣 4 分，停办外任四十五日。',log);
      sync(s,null,null,log);
      s.domains.alert=s.turn;
    }
    if(r.pending.length)r.pending=r.pending.filter(p=>p.due>s.turn+1);
  }
  function closeCase(s,c,log){
    const q=c.case,r=s.regions;
    const method=q.order;
    const gain=method==='audit'?q.hidden:method==='report'?Math.floor(q.hidden*.7):Math.floor(q.hidden*.5);
    c.grain+=gain;c.closed++;q.recovered=gain;q.status='done';
    c.trust=clamp(c.trust+(method==='draft'?1:method==='audit'?8:4));
    if(!q.handed){
      c.handled++;s.merit=clamp(s.merit+2);r.service++;
      if(method==='audit'){
        c.officer=officer(c.index,++c.succession);
        r.court.approval=clamp(r.court.approval+3);
      }
    }
    note(s,c.name+'社仓案'+(q.handed?'由上官':'')+'办结，查实短少 '+q.hidden+' 石，追回 '+gain+' 石入当地仓。',log);
  }
  function transport(s,c,toHome,grain,money){
    const r=s.regions;
    r.shipments.push({id:++r.serial,county:c.id,toHome,grain,money,start:s.turn,
      due:s.turn+Math.max(2,c.distance-c.road)});
  }
  function deliveries(s,log){
    const r=s.regions;
    if(!r.shipments.length)return;
    r.shipments=r.shipments.filter(f=>{
      if(f.due>s.turn+1)return true;
      const c=county(s,f.county),dest=f.toHome?s:c;
      dest.money+=f.money;dest.grain+=f.grain;
      if(!f.toHome)c.trust=clamp(c.trust+3);
      note(s,'第 '+f.id+' 运 '+(f.toHome?c.name+'至河西':'河西至'+c.name)+'，入仓 '+f.grain+' 石、银 '+f.money+' 两。',log);
      return false;
    });
  }
  function finish(c){
    const w=c.works;
    if(w.type==='road')c.road++;
    if(w.type==='canal')c.canal++;
    if(w.type==='farm'){c.land.family+=5;c.land.wild-=5}
    c.works=null;
  }
  function month(s,log){
    const {counties,court}=s.regions;
    let tribute=0;
    for(const c of counties){
      const eat=Math.ceil(c.homes/14),short=c.grain<eat,war=court.war&&c.state==='沙州';
      c.grain=Math.max(0,c.grain-eat);
      const tax=Math.floor(c.homes/11)+c.road*2;
      const surplus=Math.max(0,c.grain-570);
      c.grain-=surplus;
      c.money+=tax+Math.floor(surplus/2);
      const cost=19+Math.ceil(c.reserve/12)+(war?7:0);
      const spend=Math.min(c.money,cost);
      c.money-=spend;
      const quota=Math.min(c.money,Math.floor(tax/5)+Math.max(0,c.money-900));
      c.tax+=quota;c.money-=quota;tribute+=quota;
      c.guard=clamp(c.guard+(spend<cost?-4:war?-1:c.guard<72?1:0));
      c.trust=clamp(c.trust+(short?-4:c.trust<72?1:0)-(spend<cost?1:0));
      const target=3*(c.land.public+c.land.family)+c.canal*15+c.road*9;
      c.homes=Math.max(120,c.homes+(short?-3:c.homes<target&&c.trust>=50?1:c.homes>target+80?-1:0));
      if(c.reserve<30&&c.money>160&&s.day%90===0){c.money-=6;c.reserve++}
      if(!c.works&&c.land.wild>=5&&c.money>=340&&s.day===120){
        c.money-=42;c.works={type:'farm',name:'垦荒',due:s.turn+28,by:c.officer.name};
      }
    }
    court.tribute+=tribute;
    const expense=court.war?130:64;
    court.money=Math.min(24000,Math.max(0,court.money+tribute+27-expense));
    if(s.day%90===0){
      const from=court.war;
      court.war=court.money>250&&(s.year+Math.floor(s.day/90)*2+court.reign)%7<2;
      const f=court.factions;
      for(const k of Object.keys(f)){
        const lead=court.war?'guard':court.money<1750?'silk':s.drought?'water':['water','silk','guard'][s.year%3];
        f[k]=Math.min(80,Math.max(10,f[k]+(k===lead?5:-2)+(s.regions.side===k?1:0)));
      }
      court.party=Object.keys(f).sort((a,b)=>f[b]-f[a])[0];
      if(from!==court.war)note(s,court.war?'西陲战起，沙州军费加重。':'撤戍议和，沙州转为休整。',log);
    }
  }
  function snapshot(s){
    const r=s.regions;
    return {year:s.year,rank:s.rank,grade:s.career.grade,party:r.court.party,reign:r.court.reign,
      money:r.court.money,war:r.court.war,side:r.side,penalty:r.penalty,service:r.service,
      counties:r.counties.map(c=>({name:c.name,homes:c.homes,money:c.money,grain:c.grain,output:c.annual,
        guard:c.guard,officer:c.officer.name,land:{...c.land},road:c.road,canal:c.canal,
        works:c.works?.name||'',case:c.case.status})),inTransit:r.shipments.length};
  }
  function daily(s,model,ground,log=noop){
    const r=s.regions;
    if(!r||s.review||s.ending||r.last>=s.turn)return;
    r.last=s.turn;r.days++;
    discipline(s,log);
    deliveries(s,log);
    for(const c of r.counties){
      if(c.works&&c.works.due<=s.turn+1){
        const w=c.works;
        finish(c);
        if(w.by==='本衙')note(s,c.name+w.name+'竣工，已入县籍。',log);
      }
      if(c.case.status==='sent'&&c.case.due<=s.turn+1)closeCase(s,c,log);
      else if(s.day===300&&c.case.status==='open'){
        c.case.status='local';c.closed++;c.trust=clamp(c.trust-1);
      }
      // 一日一分田功，夏秋两次收割。仓粮只能由收割、转运或追回赃粮增加。
      c.harvest+=(c.land.family+c.land.public)*(s.drought?8:12)+c.canal*105+c.officer.skill;
      if(s.day===150||s.day===270){
        const crop=Math.floor(c.harvest/1300);
        c.harvest%=1300;c.grain+=crop;c.annual+=crop;
      }
    }
    if(s.day%30===0)month(s,log);
    if(s.day===180)note(s,'年中巡察，'+groups[r.court.party]+'当值。'+
      (r.side?'所议'+goals[r.side]+(fulfilled(s,r.side)?'，目前达标。':'，仍待落实。'):'本年未就派议具结。'),log);
    if(s.day===360)r.years.push(snapshot(s));
  }
  function newYear(s,model,ground,log=noop){
    const r=s.regions;
    if(!r||r.year>=s.year)return;
    const court=r.court,past=s.career.years.at(-1);
    if(past?.year===r.year&&past.choice==='bribe'&&past.court>past.base)violation(s,'私送节礼案',log,past.year);
    r.year=s.year;r.service=r.penalty=0;r.side='';
    court.age++;court.years++;court.tribute=0;
    if(court.age>=64+court.reign%7){
      court.reign++;court.years=1;court.age=22+court.reign%9;
      court.approval=50;
      note(s,'新君继位，改元景河第 '+court.reign+' 朝，旧部仍按原印信办事。',log);
    }
    for(const c of r.counties){
      c.annual=0;c.tax=0;c.officer.age++;c.officer.years++;
      if(c.officer.age>=62)c.officer=officer(c.index,++c.succession);
      if(c.case.status!=='sent')docket(c,s.year);
    }
    sync(s,model,ground,log);
  }
  function influence(s){
    const r=s.regions;
    const pledged=r.side&&fulfilled(s,r.side);
    const verdict=(r.side?(pledged?2:-2):0)+Math.min(2,r.service)-r.penalty;
    const competition=(r.side&&r.side===r.court.party?(pledged?1:-1):0)+
      Math.min(2,Math.floor((s.border?.merit||0)/6))+(r.court.approval>=70?1:0);
    const produce=Math.floor(r.counties.reduce((n,c)=>n+(controlled(s,c)?c.annual:0),0)/10);
    return {verdict,competition,produce};
  }
  function summary(s){
    const r=s.regions;
    return '兼管 '+r.counties.filter(c=>controlled(s,c)).length+' 县 · '+groups[r.court.party]+
      (r.court.war?' · 西陲有战':' · 关外休兵');
  }

  // 预览和执行都在当下的职权、地籍与银粮上报价，操作串只接受案由和县名。
  const options={
    report:['上报社仓案',0,6],relief:['复核赈诉',1,4],joint:['两地会审',2,5],
    audit:['巡察追赃',3,3],draft:['军屯拨济',4,2]
  };
  // 余银须由知州以上亲令，未启用的任职档沿用原有收支。不得影响年中已经结过的账。
  const policies={keep:'全数留库',homes:'恤农',guard:'补饷',both:'先饷后农'};
  const floors=[600,1200,2400];
  function quoteFund(s,policy,floor){
    const available=Math.min(120,Math.floor(Math.max(0,s.money-floor)/12));
    const guard=policy==='guard'||policy==='both'?Math.min(available,Math.max(0,72-s.border.cash)):0;
    const homes=policy==='homes'||policy==='both'?Math.min(s.families.length,available-guard):0;
    return {guard,homes,total:homes+guard};
  }
  function distribute(s,log){
    const r=s.regions,b=r.fund;
    if(!b||b.policy==='keep'||authority(s)<1||s.day%30||b.last===s.turn)return;
    b.last=s.turn;
    const {guard,homes,total}=quoteFund(s,b.policy,b.floor);
    if(!total)return;
    const need=f=>Number(f.hungry>0)+Number(!!s.villages.rows[f.id-1].displaced);
    const chosen=homes?s.families.slice().sort((a,b)=>need(b)-need(a)||a.money-b.money||a.id-b.id).slice(0,homes):[];
    s.money-=total;
    s.border.cash+=guard;
    for(const f of chosen)f.money=Math.round((f.money+1)*100)/100;
    b.guard+=guard;b.homes+=homes;
    b.entries.unshift({date:date(s),guard,ids:chosen.map(f=>f.id),balance:s.money});
    if(b.entries.length>12)b.entries.pop();
    note(s,'县库余银拨 '+total+' 两，分给 '+homes+' 户，补营饷 '+guard+' 两。',log);
  }
  function fundPage(s,view,act){
    const b=s.regions.fund||{floor:1200,policy:'keep',guard:0,homes:0,entries:[]};
    const owns=authority(s)>=1;
    const choices=Object.entries(policies).map(([id,title])=>[id,title,quoteFund(s,id,b.floor)]);
    const at=Number(view.fundRow)||0,e=b.entries[at]||b.entries[0];
    return '<div class="dm-grid"><section class="dm-card"><h3>县库余银 · '+policies[b.policy]+'</h3>'+
      '<p>库银 '+s.money+' 两　西营现银 '+s.border.cash+' 两</p>'+
      (owns?'':'<p class="dm-warn">知州以上可签发。停职或降为县令时暂停拨付。</p>')+
      '<div class="dm-row">留底 '+floors.map(n=>act('reserve:'+n,(n===b.floor?'✓ ':'')+n+' 两')).join('')+'</div>'+
      '<p class="dm-note">月末办完日常收支后，超出留底的银钱取十二分之一，舍去零头，最多用 120 两。只改下一次拨付，可随时改回留库。</p>'+
      '<table><thead><tr><th>方略</th><th>今估补饷</th><th>今估恤农</th></tr></thead><tbody>'+
      choices.map(([id,name,q])=>'<tr><td>'+act('fund:'+id,(b.policy===id?'✓ ':'')+name)+'</td><td>'+q.guard+' 两</td><td>'+q.homes+' 户</td></tr>').join('')+'</tbody></table>'+
      '<p class="dm-note">营银补至 72 两为止。恤农每户一两，断粮、避灾者优先，再按家银由少到多分发。两项均直接入账。</p></section>'+
      '<section class="dm-card"><h3>实拨簿 · 最近十二笔</h3><p>累计补饷 '+b.guard+' 两，恤农 '+b.homes+' 两。</p>'+
      (e?'<select data-d-select="fundRow" aria-label="选择拨付日期">'+b.entries.map((v,i)=>
        '<option value="'+i+'" '+(v===e?'selected':'')+'>'+v.date+'　'+(v.guard+v.ids.length)+' 两</option>').join('')+'</select>'+
        '<p>补饷 '+e.guard+' 两，恤农 '+e.ids.length+' 户，拨后库银 '+e.balance+' 两。</p>'+
        '<p class="dm-note">'+e.ids.map(n=>'第'+n+'户 '+s.families[n-1].name).join('　')+'</p>':'<p>尚无拨付。核发后可查日期、去向与领款户。</p>')+'</section></div>';
  }
  function order(s,id){
    const r=s.regions;
    if(!r||s.review||s.ending||typeof id!=='string')return;
    if(id==='reinstate'){
      if(!(r.suspended>s.turn)||s.privateMoney<20||s.influence<2)return;
      return ['自陈复起',()=>{s.privateMoney-=20;s.influence-=2;r.suspended=0}];
    }
    const [verb,key]=id.split(':');
    if(!key||id!==verb+':'+key)return;
    if(verb==='fund'||verb==='reserve'){
      if(authority(s)<1)return;
      const b=r.fund||{floor:1200,policy:'keep',last:0,guard:0,homes:0,entries:[]};
      if(verb==='reserve'){
        const n=floors.find(x=>String(x)===key);
        if(!n||n===b.floor)return;
        return ['县库留底 '+n+' 两',()=>{b.floor=n;r.fund=b}];
      }
      if(!Object.hasOwn(policies,key)||b.policy===key)return;
      return ['余银 · '+policies[key],()=>{b.policy=key;r.fund=b}];
    }
    if(verb==='side'&&Object.hasOwn(groups,key)){
      if(r.side||s.day>180||r.suspended>s.turn)return;
      return ['附议'+groups[key],()=>{r.side=key}];
    }
    const c=county(s,key);
    if(!c)return;
    const title=x=>c.name+' · '+x,rank=authority(s),q=c.case;
    if(verb==='aid'){
      if(c.aidAt>s.turn||s.grain<12||s.money<6)return;
      return [title('运赈粮'),()=>{s.grain-=12;s.money-=6;c.aidAt=s.turn+30;transport(s,c,false,12,0)}];
    }
    if(verb==='report'&&q.status==='open'){
      if(s.money<3)return;
      return [title(options.report[0]),()=>{
        s.money-=3;r.appeals++;
        Object.assign(q,{order:verb,status:'sent',due:s.turn+options.report[2]});
      }];
    }
    if(!controlled(s,c))return;
    if(Object.hasOwn(options,verb)){
      const [name,need,duration]=options[verb];
      if(q.status!=='open'||rank<need)return;
      if(verb==='relief'&&c.money<12||verb==='joint'&&(c.money<14||s.money<14||c.works||c.canal>=3)||
        verb==='audit'&&s.privateMoney<10||verb==='draft'&&(c.grain<30||c.reserve<8))return;
      return [title(name),()=>{
        if(verb==='relief'){c.money-=12;c.trust=clamp(c.trust+3)}
        if(verb==='audit')s.privateMoney-=10;
        if(verb==='joint'){
          c.money-=14;s.money-=14;
          c.works={name:'复修干渠',type:'canal',by:'本衙',due:s.turn+22};
        }
        if(verb==='draft'){
          c.grain-=30;c.trust=clamp(c.trust-3);
          transport(s,c,true,30,0);
        }
        Object.assign(q,{status:'sent',order:verb,rank:Math.max(need,c.rank),due:s.turn+duration});
      }];
    }
    if(verb==='levy'||verb==='treasury'){
      const silver=verb==='treasury';
      if(c.drawAt>s.turn||silver&&(rank<2||c.money<130)||!silver&&c.grain<150)return;
      return [title(silver?'调银济县':'调粮济县'),()=>{
        if(silver)c.money-=35;else c.grain-=45;
        c.drawAt=s.turn+90;c.trust=clamp(c.trust-4);
        transport(s,c,true,silver?0:45,silver?35:0);
      }];
    }
    if(verb==='road'&&rank>=2&&c.money>=24&&s.money>=32&&!c.works&&c.road<2)
      return [title('合修驿道'),()=>{
        c.money-=24;s.money-=32;
        c.works={name:'合修驿道',type:'road',by:'本衙',due:s.turn+20};
      }];
    if(verb==='farm'&&c.money>=42&&!c.works&&c.land.wild>=5)
      return [title('垦田五顷'),()=>{
        c.money-=42;c.works={name:'垦田',type:'farm',by:'本衙',due:s.turn+28};
      }];
    if(verb==='appraise'&&s.day>=180&&c.reviewed!==s.year){
      return [title('考评县令'),()=>{
        c.reviewed=s.year;
        c.score=Math.floor((c.trust+c.guard+c.officer.skill)/3);
        if(c.score<60)c.officer=officer(c.index,++c.succession);
        else c.officer.skill=Math.min(100,c.officer.skill+2);
      }];
    }
  }
  function act(s,id,model,ground,log=noop){
    const q=order(s,id);
    if(!q)return false;
    q[1]();note(s,q[0]+'。',log);
    return q[0];
  }
  function render(s,view,ui){
    const r=s.regions,c=county(s,view.county)||r.counties[0],court=r.court;
    const act=(id,text)=>ui.act(id,text,!order(s,id));
    const action=(verb,text)=>act(verb+':'+c.id,text);
    const nav=[['map','州县舆图'],['court','朝局与巡察'],['history','历年州报'],['fund','余银支用']];
    const page=view.regionTab||'map';
    const head='<div class="dm-row">'+nav.map(([id,title])=>ui.pick('regionTab',id,title,page===id)).join('')+'</div>'+
      '<p>'+summary(s)+'　'+ReignCareer.grades[s.career.grade]+' · '+office(s.rank)+
      (r.suspended>s.turn?'　<span class="dm-warn">停办外任，距复任 '+days(s,r.suspended)+' 日</span>':'')+'</p>';
    if(page==='fund')return head+fundPage(s,view,act);
    if(page==='court'){
      const pay=influence(s);
      return head+'<div class="dm-grid"><div class="dm-card"><h3>京师 · 景河第 '+court.reign+' 朝</h3>'+
        '<p>天子 '+court.age+' 岁，御极 '+court.years+' 年。国库 '+court.money+' 两，本年州贡 '+court.tribute+' 两。</p>'+
        '<table><tr><th>派议</th><th>势</th><th>年终要目</th><th>表态</th></tr>'+
        Object.entries(groups).map(([key,name])=>'<tr><td>'+name+'</td><td>'+court.factions[key]+'</td><td>'+goals[key]+
          '</td><td>'+act('side:'+key,r.side===key?'已附议':'附议')+'</td></tr>').join('')+'</table>'+
        '<p class="dm-note">上半年可附议一次，也可不加入。年末达标加 2 分，未达扣 2 分。若为当值派系，升任竞争也随之增减。</p></div>'+
        '<div class="dm-card"><h3>巡察与考课</h3><p>本年督办 '+r.service+' 件，旧案追责扣 '+r.penalty+' 分。当前朝评修正 '+
        pay.verdict+' 分，升职竞争加成 '+pay.competition+' 分。属县产出折计 '+pay.produce+' 石。</p>'+
        '<p>上命信任 '+court.approval+'。地方实绩与朝评分册保存，翻查旧案不改往年定考。</p>'+
        r.pending.map(v=>'<p class="dm-warn">'+v.title+' · 距覆核 '+days(s,v.due)+' 日</p>').join('')+
        (r.suspended>s.turn?act('reinstate','自陈复起 · 私银 20 两、人脉 2'):'')+
        '<p class="dm-note">岁中查账，岁末定考。上任各职时仍可治理河西。兼管县随实职变动，品阶不扩大辖区。</p></div></div>';
    }
    if(page==='history'){
      const y=r.years.find(v=>v.year===+view.past)||r.years.at(-1);
      return head+'<div class="dm-grid"><div class="dm-card"><h3>年末留影</h3>'+
        (!y?'<p>本年定考前留存首份州县快照。</p>':'<select data-d-select="past">'+r.years.map(v=>
          '<option value="'+v.year+'" '+(v===y?'selected':'')+'>第 '+v.year+' 年</option>').join('')+'</select>'+
          '<p>'+ReignCareer.grades[y.grade]+office(y.rank)+' · '+groups[y.party]+'当值 · 国库 '+y.money+' 两 · 在途 '+y.inTransit+' 批</p>'+
          '<table><tr><th>县令</th><th>户</th><th>银</th><th>粮</th><th>收成</th></tr>'+y.counties.map(v=>
            '<tr><td>'+v.name+' · '+v.officer+'</td><td>'+v.homes+'</td><td>'+v.money+'</td><td>'+v.grain+
            '</td><td>'+v.output+'</td></tr>').join('')+'</table>'+
            '<h4>年末地籍与未结事项</h4>'+
            y.counties.map(v=>'<p class="dm-note">'+v.name+' · 民田 '+v.land.family+' 顷，官田 '+v.land.public+
            ' 顷，荒地 '+v.land.wild+' 顷。驿道 '+v.road+' 级、渠 '+v.canal+' 级，守备 '+v.guard+
            (v.works?'。在建'+v.works:'')+(v.case==='sent'?'。社仓案未结':'')+'。</p>').join(''))+
        '</div><div class="dm-card"><h3>近事抄</h3>'+r.events.slice(-16).reverse().map(v=>'<p class="dm-note">'+
        v.date+'　'+v.text+'</p>').join('')+'</div></div>';
    }
    const q=c.case,own=controlled(s,c),fields=c.land;
    const issue=q.status==='open'?'<p>里正报社仓短粮。上报花 3 两，六日回文。接管后可依实职直接发令。</p>'+
      '<div class="dm-row">'+action('report','上报社仓案')+
      (own?action('relief','复核赈诉 · 县银 12')+
        (authority(s)>=2?action('joint','会审修渠 · 两地各 14'):'')+
        (authority(s)>=3?action('audit','巡察追赃 · 私银 10'):'')+
        (authority(s)>=4?action('draft','军屯拨济 · 调 30 石'):''):'')+'</div>':
      '<p>'+(q.status==='sent'?(q.handed?'已移交 · ':'')+options[q.order][0]+'，尚需 '+days(s,q.due)+' 日':
        q.status==='done'?'社仓短粮 '+q.hidden+' 石，追回 '+q.recovered+' 石。':'社仓案已由当地官员结案。')+'</p>';
    return head+'<div class="dm-grid"><div class="dm-card"><h3>河西三州 · '+seasons[Math.floor((s.day-1)/90)]+'</h3>'+
      '<div class="rg-atlas"><svg viewBox="0 0 400 215" preserveAspectRatio="none" aria-hidden="true">'+
      '<path fill="#a2ad7970" d="M0 57Q78 2 144 48T315 82L400 42V0H0Z"/>'+
      '<path fill="none" stroke="#78a6a5" stroke-width="8" d="M0 62 Q81 16 180 99T400 133"/>'+
      '<path fill="none" stroke="#98663b" stroke-width="3" stroke-dasharray="6 4" d="M72 129L132 181L180 111L72 54 M180 111L288 62L324 120L268 178L180 111"/>'+
      '</svg><b>河西</b>'+r.counties.map(v=>'<span style="left:'+v.x+'%;top:'+v.z+'%">'+
      ui.pick('county',v.id,v.state+' · '+v.name,v===c)+'</span>').join('')+'</div>'+
      '<p class="dm-note">点县名查地方账，未兼管的州县仍照旧征粮、营造。河西本城始终可营造。</p>'+
      '<h4>运簿</h4>'+(r.shipments.map(f=>'<p>第 '+f.id+' 运 · '+(f.toHome?'调入':'运往')+
        county(s,f.county).name+'　'+f.grain+' 石、银 '+f.money+' 两 · '+days(s,f.due)+' 日后到</p>').join('')||
        '<p class="dm-note">当前没有在途钱粮。</p>')+'</div>'+
      '<div class="dm-card"><h3>'+c.name+' · '+c.officer.name+' '+c.officer.age+' 岁 · '+(own?'兼管':'辖外')+'</h3>'+
      '<p>'+c.homes+' 户　库银 '+c.money+' 两　仓粮 '+c.grain+' 石　民心 '+c.trust+'　守备 '+c.guard+'</p>'+
      '<p class="dm-note">民田 '+fields.family+' 顷 · 官田 '+fields.public+' 顷 · 可垦 '+fields.wild+' 顷　年收 '+c.annual+' 石</p>'+
      '<h4>社仓短粮案</h4>'+issue+'<h4>调剂与营造</h4><div class="dm-row">'+action('aid','运赈粮 · 12 石 6 两')+
      (own?action('levy','调粮 45 石')+action('farm','垦田 · 县银 42')+action('appraise','年中考评县令')+
        (authority(s)>=2?action('treasury','调银 35 两')+action('road','合修驿道 · 本县 32 两'):''):'')+'</div>'+
      '<p class="dm-note">'+(c.works?c.works.name+'还有 '+days(s,c.works.due)+' 日。':'')+
      '干渠 '+c.canal+' 级，驿道 '+c.road+' 级，单程 '+(c.distance-c.road)+' 日。'+
      (own?'调粮或调银相隔九十日，需当地存粮 150 石或银 130 两，民心降 4。合修驿道对方另出 24 两。':'')+
      (c.score!=null?'上次考评 '+c.score+' 分。':'')+'</p></div></div>';
  }
  root.ReignRegions={init,sync,daily,distribute,newYear,act,render,summary,authority,county,violation,influence};
})(globalThis);
