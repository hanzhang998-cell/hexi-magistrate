// 人事簿只记往来。任免、经办、县令更替和朝考仍分别以司法、州郡、年考三册为准。
(function(root){
  'use strict';
  const parties={
    water:{name:'河工派',local:'elders',group:'乡老',goal:'灌溉',need:90,unit:'户'},
    silk:{name:'通商派',local:'merchants',group:'商帮',goal:'商粮到市',need:700,unit:'石'},
    guard:{name:'边臣派',local:'garrison',group:'军户',goal:'边防',need:65,unit:''}
  };
  const factions=Object.keys(parties);
  const localSides=['guard','water','silk','silk','silk','guard','water','silk','water'];
  const bases=[0,2,1,0,1,2];
  const clamp=(n,max=100)=>Math.max(0,Math.min(max,n));
  const stamp=s=>Reign.date(s.year,s.day);
  const seat=c=>'r'+c.index+'-'+c.succession;
  const court=s=>s.society?.court;
  const signed=n=>n>0?'+'+n:String(n);
  const suspended=s=>s.regions.suspended>s.turn;
  const goal=(s,k)=>k==='water'?s.irrigated:k==='silk'?s.market.arrivals:s.defense;
  function init(s){
    if(!s.society||court(s)||!s.justice||!s.regions)return;
    s.society.court={last:0,yearFiled:0,warning:0,ties:{},pending:null,events:[],
      seats:s.regions.counties.map(c=>({key:seat(c),name:c.officer.name}))};
  }
  function record(s,text,key='',announce=false){
    const a=court(s).events;
    a.unshift({date:stamp(s),key,text});
    if(a.length>80)a.pop();
    if(announce&&s.society.events)root.ReignSociety?.note(s,'court',text);
    return text;
  }
  function spend(s,n){
    s.money-=n;s.finance.expense+=n;s.finance.pending+=n;
  }
  function change(s,key,delta){
    const a=court(s).ties;
    const t=a[key]??={};
    if(delta)t.regard=Math.min(48,Math.max(-40,(t.regard||0)+delta));
    return t;
  }
  // 每任县令独立识别。退休、巡察换人或考评去职后，旧人不能替新人担保。
  function network(s){
    const j=s.justice,r=s.regions,b=court(s);
    const all=ReignJustice.personnel.map((p,i)=>({
      ...p,i,key:'j'+i,side:localSides[i],office:j.clerk===i?'现任经办':j.roster[i].fired?'已免职':p.source,
      active:j.clerk===i,staff:j.roster[i]
    }));
    for(const c of r.counties)all.push({key:seat(c),name:c.officer.name,office:c.name+'县令',
      side:factions[(bases[c.index]+c.succession)%3],rank:c.rank,county:c});
    for(const p of all){
      const t=p.tie=b.ties[p.key]||{},c=p.county,v=p.staff;
      p.local=parties[p.side];
      p.favor=j.factions[p.local.local];
      p.probed=t.probe===s.year;
      p.known=p.probed||!!(v&&(v.visits||v.experience));
      p.access=!v?.fired&&s.rank>=p.rank;
      p.cases=c?[]:j.cases.filter(q=>q.kind==='loss'&&q.clue.n===p.i&&!q.punished);
      const work=c?Math.min(8,c.handled*2):Math.min(12,v.visits*2+v.experience+v.loyalty);
      p.relation=clamp(40+(t.regard||0)+work+Math.trunc((p.favor-50)/5)+
        (r.side===p.side?6:0)+(p.i===8?12:0)-Math.min(24,p.cases.length*12));
      p.conflicts=[];
      const add=(label,weight)=>p.conflicts.push({label,weight});
      if(p.i===8)add('同乡亲眷',22);
      if(p.path==='私聘')add('私聘入署',14);
      if(p.relation>=68)add('私交过密',20);
      if(t.patron)add('曾托门路',14);
      if(p.side==='silk'&&j.cases.some(q=>q.pressure&&!q.confirmed&&
        ['open','assigned','innocent','referred'].includes(q.status)))add('商帮请托未清',18);
      p.disclosed=t.disclosed===s.year;
      p.soft=p.disclosed?0:p.conflicts.reduce((n,u)=>n+u.weight,0);
      p.hard=!!p.cases.length;
    }
    for(const p of all){
      if(!p.tie.witness)continue;
      const witness=all.find(t=>t.key===p.tie.witness.key);
      if(!witness||!witness.hard&&!witness.staff?.fired)continue;
      p.conflicts.push({label:'联署人'+witness.name+'涉案',weight:12});
      if(!p.disclosed)p.soft+=12;
    }
    return all;
  }
  function exposure(s,a){
    const j=s.justice,b=court(s),p=a.find(t=>t.active),parts=[];
    const add=(label,n)=>{if(n)parts.push({label,n})};
    if(p){
      add(p.name+'任用牵连',p.soft);
      if(p.soft||p.hard)add('有执行权',j.power===3?24:j.power===2?18:0);
      if(p.hard)add('短发案未追责',40);
    }
    if(j.cases.some(q=>q.kind==='loss'&&q.status==='assigned'&&q.clue.n===q.agent))add('自审其案',30);
    if(b.pending?.private)add('私荐待核',18);
    if(s.regions.pending.length)add('御史覆核中',15);
    if(suspended(s))add('停职',15);
    return {parts,value:clamp(parts.reduce((n,u)=>n+u.n,0))};
  }
  function risk(s){return court(s)?exposure(s,network(s)).value:0}
  // 同派另有一位相熟而无牵连者方可联署。上疏与复核都核验，换任或涉案即失效。
  function peer(a,p){
    return a.find(q=>q!==p&&q.side===p.side&&q.access&&!q.hard&&!q.soft&&q.relation>=60);
  }
  function appraisal(s,a,p,witness){
    const other=peer(witness===undefined?a:a.filter(t=>t.key===witness),p);
    const c=p.county,v=p.staff;
    const record=c?Math.floor((c.officer.skill+c.guard+c.trust)/3)-60:
      Math.min(14,v.experience*2+v.visits*2+v.loyalty);
    const factors=[
      ['起评',46],['本年考察',p.probed?10:0],['政声',record],
      [p.local.group,Math.trunc((p.favor-50)/5)],['当值',s.regions.court.party===p.side?3:0],
      [other?other.name+'联署':'无联署',other?6:0]
    ];
    return {other,factors,score:clamp(factors.reduce((n,pair)=>n+pair[1],0))};
  }
  function embargo(s,p,privateRoute){
    if(suspended(s))return '停职期间不得荐举';
    if(!p||!p.access)return '已离任或超出职权';
    if(p.tie.accepted)return '此人已获荐录';
    if(p.hard)return '短发案待追责';
    if(!privateRoute){
      if(p.soft)return '先陈明牵连';
      if(!p.known)return '先考察或共事';
    }else{
      if(p.relation<58)return '亲近须达 58';
      if(s.regions.side!==p.side&&s.regions.court.party!==p.side)return '须同派附议或该派当值';
    }
    return '';
  }
  function barred(s,p,privateRoute){
    if(court(s).yearFiled===s.year)return '本年已用荐额';
    if(s.day>351)return '年内不足十日';
    return embargo(s,p,privateRoute)||(privateRoute?s.privateMoney<16?'私银不足':'':s.money<8?'库银不足':'');
  }
  function file(s,a,p,privateRoute){
    const b=court(s);
    if(barred(s,p,privateRoute))return false;
    const witness=appraisal(s,a,p).other;
    if(privateRoute)s.privateMoney-=16;
    else spend(s,8);
    b.yearFiled=s.year;
    b.pending={name:p.name,key:p.key,private:privateRoute,due:30*Math.ceil((s.day+9)/30),
      witness:witness?.key||'',cosigner:witness?.name||''};
    return record(s,(privateRoute?'私托同党':'具疏荐贤')+' · '+p.name+
      (witness?'，'+witness.name+'联署':'')+'，'+b.pending.due/30+'月末复核',p.key);
  }
  function conclude(s,a){
    const b=court(s),q=b.pending;
    b.pending=null;
    const p=a.find(t=>t.key===q.key),who=(q.private?'私荐':'公荐')+q.name;
    const notify=text=>record(s,who+' · '+text,q.key,true);
    const block=embargo(s,p,q.private);
    if(block)return notify('退回，'+block);
    const {score,other}=appraisal(s,a,p,q.witness);
    const memo=(q.cosigner&&!other?q.cosigner+'已撤署，':'')+'实核 '+score+' 分';
    const hazard=q.private&&(p.soft||score<60);
    if(score+(q.private?12:0)<60){
      change(s,p.key,-6);
      return notify(memo+'，未获录用');
    }
    const t=change(s,p.key,8);
    t.accepted=s.year;
    if(q.private)t.patron=true;
    if(other){
      t.witness={key:other.key,name:other.name};
      change(s,other.key,4);
      record(s,other.name+'联署荐'+p.name+'，获录',other.key);
    }
    const before=s.influence,verdict=ReignRegions.influence(s).verdict;
    s.influence=clamp(s.influence+(q.private?2:1),20);
    if(!q.private){
      s.regions.service++;
      // 州郡在月结前已写年报。只补本日尚未定考的最后一笔，不能改动前任或往年。
      const closing=s.regions.years.at(-1);
      if(s.day===360&&closing?.year===s.year)closing.service=s.regions.service;
    }
    if(p.county)p.county.officer.skill=clamp(p.county.officer.skill+2);
    else s.justice.factions[p.local.local]=clamp(p.favor+2);
    if(hazard){
      ReignRegions.violation(s,'私荐'+p.name+'徇情案');
      // 今日州郡已结，十五日覆核从明日起算。
      if(s.regions.last===s.turn)s.regions.pending.at(-1).due++;
    }
    notify(memo+'，荐录。人脉 '+signed(s.influence-before)+'，朝评修正 '+
      signed(ReignRegions.influence(s).verdict-verdict)+(hazard?'。御史十五日后追责':''));
  }
  function month(s){
    const b=court(s);
    if(!b||s.review||s.ending||s.day%30||b.last>=s.turn)return;
    b.last=s.turn;
    for(const c of s.regions.counties){
      const old=b.seats[c.index],key=seat(c);
      if(old.key===key)continue;
      record(s,c.name+'换任 · '+old.name+'交印，'+c.officer.name+'接任',key);
      delete b.ties[old.key];
      b.seats[c.index]={key,name:c.officer.name};
    }
    const a=network(s);
    if(b.pending&&b.pending.due<=s.day)conclude(s,a);
    const value=risk(s);
    if(value>=55&&b.warning!==s.year){
      b.warning=s.year;
      const trust=s.trust,merit=s.merit;
      s.trust=clamp(trust-2);s.merit=clamp(merit-4);
      record(s,'吏治风险 '+value+'，御史申诫。民心 '+signed(s.trust-trust)+'，朝廷任务 '+
        signed(s.merit-merit)+'。本年不再申诫。','',true);
    }
    if(s.day%90===0){
      for(const t of Object.values(b.ties))if(t.regard)t.regard-=Math.sign(t.regard)*Math.min(2,Math.abs(t.regard));
    }
  }
  // 动作和按钮共用当下报价。聘任、请命、交卸、收权和附议复用原册的校验与账本。
  function actions(s,a,p){
    const t=p.tie,j=s.justice,n=p.i,v=p.staff;
    const commands={};
    const add=(verb,label,reason,run)=>{commands[verb]={label,reason,run}};
    const justice=id=>ReignJustice.act(s,id);
    const locked=(!p.access?'已离任或超出职权':p.county&&suspended(s)?'外任暂停':'');
    const wait=t.until>s.turn?'还须等 '+(t.until-s.turn)+' 日':'';
    add('probe','考察 · 私银 3',locked||(p.probed?'本年已察':s.privateMoney<3?'私银不足':''),()=>{
      if(v&&v.visits<2){
        if(!justice('visit:'+n))return false;
      }else s.privateMoney-=3;
      change(s,p.key,4).probe=s.year;
      return '访察'+p.name+'，本年实核加 10 分';
    });
    add('meet','叙旧 · 私银 6',locked||wait||(s.privateMoney<6?'私银不足':t.regard>=48?'往来已密':''),()=>{
      s.privateMoney-=6;
      change(s,p.key,18).until=s.turn+90;
      return '与'+p.name+'叙旧';
    });
    add('cool','谢绝往来',locked||wait||(p.relation<40?'已经疏远':''),()=>{
      change(s,p.key,-20).until=s.turn+90;
      return '谢绝'+p.name+'来帖';
    });
    if(p.conflicts.length)add('disclose','陈明牵连 · 库银 6',locked||(p.disclosed?'本年已报':s.money<6?'库银不足':''),()=>{
      spend(s,6);change(s,p.key).disclosed=s.year;
      return p.name+'具结回避，本年公示关系';
    });
    if(v&&p.active){
      add('limit','收回代决权',j.power<2?'未授代决权':'',()=>justice('delegate:cautious'));
      add('release','交卸经办','',()=>justice('dismiss'));
    }else if(v){
      const req=['荐任','署任'].includes(p.path),order=j.nominations.find(q=>q.n===n);
      if(req&&!order)add('request','请命 · 库银 3',locked||(s.money<3?'库银不足':''),()=>justice('recommend:'+n));
      else add('hire',p.path+' · '+(p.path==='私聘'?'私':'库')+'银 8',locked||(j.clerk>=0?'先交卸现任':
        order?.due>s.turn?'请命还须 '+(order.due-s.turn)+' 日':(p.path==='私聘'?s.privateMoney:s.money)<8?'聘银不足':''),()=>justice('hire:'+n));
    }
    add('nominate','公荐 · 库银 8',barred(s,p,false),()=>file(s,a,p,false));
    add('patron','私荐 · 私银 16',barred(s,p,true),()=>file(s,a,p,true));
    return commands;
  }
  function act(s,id){
    const b=court(s);
    if(!b||s.review||s.ending||typeof id!=='string'||ReignDomains.locked(s))return false;
    if(id==='withdraw'&&b.pending){
      const q=b.pending;b.pending=null;
      return record(s,'撤回'+q.name+'荐疏，本年名额与支银不退',q.key);
    }
    if(/^side:(water|guard|silk)$/.test(id))return ReignRegions.act(s,id);
    const [verb,key]=id.split(':');
    if(id!==verb+':'+key)return false;
    const a=network(s),p=a.find(t=>t.key===key);
    if(!p)return false;
    const menu=actions(s,a,p);
    if(!Object.hasOwn(menu,verb)||menu[verb].reason)return false;
    const result=menu[verb].run();
    if(!result||verb==='nominate'||verb==='patron')return result;
    return record(s,result,p.key);
  }
  function summary(s){
    const b=court(s);
    if(!b)return '未立人事簿';
    return parties[s.regions.court.party].name+'当值 · 吏治风险 '+risk(s)+' · '+
      (b.pending?b.pending.name+'候批':b.yearFiled===s.year?'本年已荐':s.day>351?'本年截疏':suspended(s)?'停办外任':'可荐一人');
  }

  const row=body=>'<div class="dm-row">'+body+'</div>';
  const card=(title,body)=>'<section class="dm-card"><h3>'+title+'</h3>'+body+'</section>';
  const grid=(...cards)=>'<div class="dm-grid">'+cards.join('')+'</div>';
  const note=text=>'<p class="dm-note">'+text+'</p>';
  const warn=text=>'<p class="dm-warn">'+text+'</p>';
  const line=text=>'<p>'+text+'</p>';
  function risks(s,a,ui,shown){
    const b=court(s),x=exposure(s,a),active=a.find(t=>t.active);
    const text=x.parts.map(r=>r.label+' '+signed(r.n)).join(' · ')||'未见任用牵连';
    return card('吏治风险　'+x.value+' / 100',
      (x.value>=55?warn:line)(text)+
      (active&&shown!==active?row('现任 · '+active.name+
        (s.justice.power>=2?ui.act('limit:'+active.key,'收回代决权'):'')+ui.act('release:'+active.key,'交卸')):'')+
      note('月末达 55，民心减 2、朝廷任务减 4，每年一次。'+(b.warning===s.year?'本年已受申诫。':'')+
        '任用前可陈明牵连，效至年末。短发案须在官署司法追责，交卸不会销案。'));
  }
  function pending(s,a,ui){
    const q=court(s).pending;
    if(!q)return '';
    const p=a.find(t=>t.key===q.key),reason=embargo(s,p,q.private);
    const assessment=p?appraisal(s,a,p,q.witness):null;
    return row('<strong>'+q.name+' · '+(q.private?'私荐':'公荐')+'　'+q.due/30+'月末复核</strong>'+
      (reason?'<span class="dm-warn">'+reason+'</span>':'实核 '+assessment.score+
        (q.cosigner?' · '+q.cosigner+(assessment.other?'联署':'撤署'):'')+
        (q.private&&(p.soft||assessment.score<60)?' · 若荐成将追责':''))+
      ui.act('withdraw','撤疏',false,'不退支银及本年荐额'));
  }
  function profile(s,a,p,ui){
    const c=p.county,v=p.staff,j=s.justice,menu=actions(s,a,p);
    const button=id=>{
      if(!menu[id])return '';
      const {label,reason}=menu[id];
      return ui.act(id+':'+p.key,label,!!reason,reason||label);
    };
    const details=c?
      line(c.state+' · '+c.name+'，'+c.officer.age+' 岁，在任 '+c.officer.years+' 年。'+
        '民心 '+c.trust+'，守备 '+c.guard+'。')+
      note((p.probed?'才干 '+c.officer.skill+'。':'考察后可见才干。')+'社仓案'+
        ({done:'办结',local:'自结',sent:'在查',open:'待办'})[c.case.status]+'。'+
        '须'+ReignCareer.titles[c.rank]+'以上兼管。'):
      line(p.source+' · '+p.bio)+note('走访 '+v.visits+' 次　经办 '+v.experience+' 笔　'+
        (v.fired?'追责免职':p.active?'现任经办 · '+['未授权','查验','代决','便宜行事'][j.power]:p.path+'入署')+
        (v.loyalty?'　训诫后忠诚 +'+v.loyalty:''));
    const reasons=[menu.nominate.reason,menu.patron.reason];
    const res=appraisal(s,a,p);
    const links=p.conflicts.map(t=>t.label+' '+signed(t.weight)).join('、');
    const allies=a.filter(t=>t.tie.witness?.key===p.key).map(t=>t.name);
    const relations=[p.tie.witness?p.tie.witness.name+'曾为其联署':'',allies.length?'曾联署举荐'+allies.join('、'):''].filter(Boolean);
    const filing=p.soft||res.score<60;
    return card(p.name+'　'+p.office+' · 亲近 '+p.relation,
      details+
      line(p.local.name+'　'+p.local.group+'声望 '+p.favor+
        (p.tie.accepted?'　第 '+p.tie.accepted+' 年荐录':''))+
      (relations.length?note(relations.join('。')):'')+
      (links?(p.disclosed?note(links+' · 本年已公示'):warn('牵连 · '+links)):'')+
      (p.hard?warn('短发案待追责 · '+p.cases.map(q=>'第'+q.id+'案').join('、')):'')+
      row(['probe','meet','cool','disclose'].map(button).join(''))+
      row(['request','hire','limit','release'].map(button).join('')+(ui.jump?.(c?'regions':'justice',c?'查属县':'查官署')||''))+
      note('叙旧至多增亲近 18，谢帖至多减 20，两者相隔九十日。每季淡去 2 点。达 60 可为同派联署，达 68 须陈明私交。')+
      '<h4>荐举实核　'+res.score+' 分 · 60 分可录</h4>'+
      note(res.factors.map(([label,n])=>label+' '+signed(n)).join(' · '))+
      row(button('nominate')+button('patron'))+
      (reasons[0]&&reasons[0]===reasons[1]?note(reasons[0]):note(reasons.map((t,i)=>t?(i?'私荐':'公荐')+'须知 · '+t:'').filter(Boolean).join('。')))+
      (filing&&!reasons[1]?warn('此时私荐若获录，十五日后追责。'):''));
  }
  function networkPage(s,a,v,ui){
    const p=a.find(t=>t.key===v.courtPerson)||a.find(t=>t.active)||a[6];
    const groups=factions.map(key=>{
      const party=parties[key],persons=a.filter(t=>t.side===key);
      const buttons=persons.map(t=>ui.pick('courtPerson',t.key,
        t.name+' '+t.relation+(t.active?' · 任':t.staff?.fired?' · 免':t.county?' · '+t.county.name:''),
        p===t,t.office+' · '+(t.access?'可往来':'不在职权内'))).join('');
      return '<h4>'+party.name+'　'+party.group+' '+s.justice.factions[party.local]+
        (key===s.regions.court.party?' · 当值':'')+(key===s.regions.side?' · 附议':'')+'</h4>'+row(buttons);
    }).join('');
    return grid(card('属吏与同僚',note('点姓名查履历。数字为与你的亲近，随共事、附议、地方声望和案情变化。')+groups),
      profile(s,a,p,ui),risks(s,a,ui,p),card('荐举章程',note('请命候批五日后可聘用。另有朝廷荐额每年一人，每人仅可获荐录一次。十日后逢月末实核，十二月廿一日截止。')+
        note('实核满 60 荐录。公荐增人脉 1、督办 1。私荐另加 12 分，录用增人脉 2。若实核不足或隐瞒牵连，御史将扣朝评 4 分、罚私银至多 15 两、停外任 45 日。')+
        note('荐成后属县县令才干增 2，县署人选所系地方声望增 2。联署人须兼管或可聘且无未清牵连，若换任或涉案即撤署。')));
  }
  function politics(s,a,ui){
    const r=s.regions,c=s.career,t=c.term,inspector=ReignCareer.inspectors[t.inspector];
    const q=ReignRegions.influence(s),score=ReignCareer.score(s);
    const threshold=t.cutoff-Math.min(2,Math.floor(s.influence/6))-q.competition;
    const sides=factions.map(k=>{
      const h=parties[k],n=goal(s,k),joined=k===r.side;
      return '<tr><td>'+h.name+(k===r.court.party?' · 当值':'')+'</td><td>'+r.court.factions[k]+'</td><td>'+
        h.goal+' '+Math.round(n*100)/100+'/'+h.need+h.unit+(n>=h.need?' ✓':'')+'</td><td>'+
        ui.act('side:'+k,joined?'已附议':'附议',!!r.side||suspended(s)||s.day>180)+'</td></tr>';
    }).join('');
    return grid('<div>'+card('朝局 · 景河第 '+r.court.reign+' 朝',
      line('上命信任 '+r.court.approval+'　'+(suspended(s)?'停办外任 '+(r.suspended-s.turn)+' 日':'在职'))+
      '<table><tr><th>派议</th><th>势</th><th>年终要目</th><th>奏议</th></tr>'+sides+'</table>'+
      note('上半年可附议一派，与州郡朝局共用一次机会。同派亲近加 6。岁末履约加朝评 2 分，失约扣 2 分。当值派另影响竞争 1 分。')+
      r.pending.map(f=>warn(f.title+' · '+(f.due-s.turn)+' 日后御史覆核')).join(''))+
      risks(s,a,ui)+'</div>',
    card('仕途 · '+ReignCareer.grades[c.grade]+ReignCareer.titles[s.rank],
      line('地方实绩 '+score.local+'　朝评 '+score.court+'　人脉 '+s.influence)+
      line('考官 · '+inspector.name+'，'+inspector.hint+'。')+
      line('本年督办 '+r.service+' 件，追责扣 '+r.penalty+' 分。州郡合计调考 '+signed(q.verdict)+' 分。')+
      note('督办每件加朝评 1 分，含公荐最多 2 分。人脉每 6 点降竞争线 1 分，最多 2 分。年末可耗人脉 3 请人举荐，加朝评 5 分。')+
      line(s.rank===4?'已任经略使，入京仍须满足户口、实收与年考条件。':
        t.vacancy?'下一职 · '+ReignCareer.titles[s.rank+1]+'，竞争须 '+threshold+' 分。':'本年暂无空缺。')+
      '<h4>往年考册</h4>'+
      (c.years.slice(-5).reverse().map(y=>note(y.year+' 年　地方 '+y.local+'　朝评 '+y.court+
        ' · '+y.action+'。'+y.result+'。')).join('')||note('首次年考尚未结案。'))));
  }
  function history(s,a,v,ui){
    const who=a.find(p=>p.key===v.courtLog);
    const list=court(s).events.filter(e=>!who||e.key===who.key);
    const records=s.justice.records.filter(e=>!who||e.officer===who.name);
    const filter='<select data-d-select="courtLog" aria-label="往来人物"><option value="">全部人物</option>'+
      a.map(p=>'<option value="'+p.key+'"'+(who===p?' selected':'')+'>'+p.name+' · '+p.office+'</option>').join('')+'</select>';
    return row(filter+'人事录收最近八十条。离任旧人可在全部人物中查阅。')+
      grid(card('往来与荐录',list.map(e=>note(e.date+'　'+ui.esc(e.text))).join('')||note('暂无往来。')),
        card('官署经办簿',records.map(e=>note(Reign.date(e.year,e.day)+'　'+ui.esc(e.officer+' · '+e.subject+' · '+e.decision))).join('')||note('暂无经办。')));
  }
  function render(s,v,ui){
    if(!court(s))return '';
    const tabs={people:'官员关系',politics:'朝局仕途',history:'人事履历'};
    const tab=Object.hasOwn(tabs,v.courtTab)?v.courtTab:'people';
    const a=network(s);
    return row(Object.entries(tabs).map(([k,label])=>ui.pick('courtTab',k,label,k===tab)).join('')+summary(s))+
      pending(s,a,ui)+(tab==='politics'?politics(s,a,ui):tab==='history'?history(s,a,v,ui):networkPage(s,a,v,ui));
  }
  root.SocietyCourt={init,month,act,render,summary,risk};
})(globalThis);
