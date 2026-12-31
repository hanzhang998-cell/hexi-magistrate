// 族谱只追踪田籍的直系承户人和婚入者。户号、口分田、欠粮及银粮均留在原家账。
(function(root){
  'use strict';
  const policies={balanced:'因户自择',study:'劝学',jobs:'劝工',farm:'劝农',manual:'暂缓自择'};
  const traits=['勤俭','顾家','好学','进取'];
  const monthNo=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const date=n=>Math.ceil(n/12)+'年'+((n-1)%12+1)+'月';
  const age=(p,n)=>Math.floor(((p.died||n)-p.born)/12);
  const person=(h,id)=>h.people[id-1];
  const surname='周孙郑赵冯陈蒋韩杨潘张许陶任姜贾';
  const first='怀承景知文守敬长绍思元宗秉成启维';
  const last=['明安山松岳远平正德和川宁昌宽义礼','莲兰春英梅秀月华宁荷菊玉秋真杏青'];
  const money=n=>n.toFixed(2);
  function member(h,born,sex,gen,parent,name){
    const id=h.people.length+1,seed=h.id*29+gen*17+id*7;
    if(!name){
      let family=parent?person(h,parent).name[0]:surname[seed%16];
      if(!parent&&family===h.people[0].name[0])family=surname[(seed+1)%16];
      name=family+first[(gen+Math.floor(seed/16))%16]+last[sex][seed%16];
    }
    const p={id,name,sex,gen,born,parent,mate:0,child:0,wed:0,died:0,course:0,
      trait:traits[(seed+Math.floor(seed/11))%traits.length],
      end:born+(66+seed%12)*12+(seed*5+Math.floor(seed/12))%12};
    h.people.push(p);return p;
  }
  function record(h,n,text){
    h.events.unshift(date(n)+'　'+text);
    if(h.events.length>18)h.events.pop();
  }
  function couple(h,p,n,initial=false){
    const q=member(h,p.born+12*((h.id+p.gen)%3-1),1-p.sex,p.gen,0);
    p.mate=q.id;q.mate=p.id;
    p.wed=q.wed=n;
    if(!initial)record(h,n,p.name+'与邻县'+q.name+'成婚，同籍共财。');
    return q;
  }
  function newborn(h,p,n,name){
    const q=person(h,p.mate);
    const c=member(h,n,(h.id+p.gen+Math.floor(h.id/3))%2,p.gen+1,p.id,name);
    p.child=q.child=c.id;return c;
  }
  function snapshot(h,r){
    h.contract=[r.work,r.leave,r.care].join('/');
    h.classroom=r.school;
    person(h,h.pupil).course=r.studied;
  }
  function init(s){
    if(!s.society||!s.villages||s.society.kin)return;
    const n=monthNo(s);
    const k=s.society.kin={policy:'balanced',last:n-1,opened:n,rows:[],population:0,
      births:0,marriages:0,deaths:0,successions:0,ceremony:0,decisions:0};
    for(const f of s.families){
      const r=s.villages.rows[f.id-1];
      const h={id:f.id,head:1,helper:2,pupil:3,people:[],events:[],inheritance:[],hold:0,
        hired:false,reason:'按原簿立谱，月末再看家计。'};
      const years=32+(f.id*13+1)%36;
      const p=member(h,n-years*12-f.id%12,0,1,0,f.name);
      const q=member(h,p.born+24,1,1,0,r.helper);
      p.mate=2;q.mate=1;
      const c=newborn(h,p,p.born+12*(23+f.id%3),r.child);
      // 旧册子弟若已成家，补记配偶及幼辈，不视为本月新增，旧课业和姓名不动。
      const wed=c.born+(22+f.id%2)*12;
      if(wed<n){
        couple(h,c,wed,true);
        if(wed+11<n)newborn(h,c,wed+11);
      }
      if(r.lost){q.died=-1;q.cause='疫殁';h.helper=0}
      snapshot(h,r);
      k.population+=h.people.filter(m=>!m.died).length;
      k.rows.push(h);
    }
    k.initial=k.population;
  }

  // 民间成婚只合籍，不碰官银。家资不足者到二十六岁可免礼从简。
  function proposal(h,r,f,n){
    const p=h.people.find(m=>!m.died&&!(r.lost&&m.id===h.helper)&&m.parent&&!m.mate&&age(m,n)>=20);
    if(!p)return null;
    const years=age(p,n),cost=years>=26||f.hungry?0:30;
    const reason=r.displaced||r.sick?'避灾养病，暂缓成婚':
      Math.round(f.money*100)<cost?'家银不足三钱':'';
    return {p,cost,reason,due:years>=21+(h.id+p.gen)%3};
  }
  function marry(k,h,f,o,n){
    couple(h,o.p,n);
    f.money=(Math.round(f.money*100)-o.cost)/100;
    k.ceremony+=o.cost;k.marriages++;k.population++;
    h.events[0]+=o.cost?'家银支礼三钱。':'免礼从简。';
    return h.events[0].split('　')[1];
  }
  function loss(k,h,p,n,cause){
    p.died=n;p.cause=cause;k.deaths++;k.population--;
    record(h,n,p.name+' '+age(p,n)+' 岁'+cause+'。');
  }
  function inherit(k,h,r,f,n,account){
    const old=person(h,h.head);
    if(!old.died)return;
    // 择本户在籍的成年子女。银粮只列交割清单，原账与田号不转抄、不增发。
    let next=person(h,old.child);
    if(!next||next.died||age(next,n)<18){
      next=h.people.find(p=>!p.died&&age(p,n)>=18&&p.parent)||
        h.people.find(p=>!p.died&&age(p,n)>=18);
    }
    if(!next){
      // 若连遭丧事而只余幼户，由族亲入籍代管。不得凭空另开家账。
      next=member(h,n-32*12,0,old.gen+1,old.id);
      k.population++;k.guardians=(k.guardians||0)+1;
      record(h,n,'无成年承户人，族亲'+next.name+'入籍代管。');
    }
    h.head=next.id;f.name=next.name;k.successions++;
    h.inheritance.push({n,from:old.id,to:next.id,money:f.money,grain:f.grain,field:f.field,extra:r.extra,
      leased:!!account?.lease,silverDebt:(account?.debt||0)/100,debt:r.debt});
    record(h,n,next.name+'承'+old.name+'家业，田号、学业及债契随户。');
  }
  function roles(h,r,n){
    const head=person(h,h.head),e=person(h,h.pupil);
    if(e.died||h.pupil===h.head&&!r.school){
      const next=h.people.find(p=>!p.died&&p.parent&&p.gen>head.gen&&age(p,n)>=6);
      if(next||e.died){
        const p=next||head;
        h.pupil=p.id;r.child=p.name;r.school='';r.studied=p.course;r.learned=p.course>=12;
        record(h,n,'改由'+p.name+'承接课籍，已修课业按人保存。');
      }
    }
    // 水土册用 lost/placed 结算一次抚恤。待领期间保留故者原名，不能签约或出工。
    const old=person(h,h.helper);
    if(old&&!old.died&&old!==head&&!(h.helper===h.pupil&&r.work&&r.school))return;
    r.work=r.leave=r.care=h.hired=false;r.wage=0;h.helper=0;
    if(r.lost&&!r.placed)return;
    const helpers=h.people.filter(p=>!p.died&&p!==head&&age(p,n)>=18);
    const next=helpers.find(p=>p.id===head.mate)||helpers.find(p=>p.id!==h.pupil)||helpers[0];
    if(next){
      h.helper=next.id;r.helper=next.name;
      if(r.lost){r.lost=false;r.placed=false}
      record(h,n,'由'+next.name+'接手副劳，旧雇契止。');
    }else r.helper='暂无副劳';
  }
  function lifecycle(k,h,r,f,n,account){
    // 疫殁可能发生在本月任何一天。水土册已停工，月底只补记一次。
    const helper=person(h,h.helper);
    if(r.lost&&helper&&!helper.died)loss(k,h,helper,n,'疫殁');
    for(const p of h.people){
      if(!p.died&&p.end<=n)loss(k,h,p,n,'寿终');
    }
    inherit(k,h,r,f,n,account);
    roles(h,r,n);
    const o=proposal(h,r,f,n);
    if(o?.due&&!o.reason)marry(k,h,f,o,n);
    for(const p of h.people){
      if(!p.parent||!p.mate||p.died||p.child||n-p.wed<11||person(h,p.mate).died)continue;
      if((r.sick||r.displaced)&&n-p.wed<16)continue;
      const c=newborn(h,p,n);
      record(h,n,p.name+'与'+person(h,p.mate).name+'添'+(c.sex?'女':'子')+'，名'+c.name+'。');
      k.population++;k.births++;
    }
  }


  const account=(s,f)=>s.society.trade?.accounts?.[f.id];
  const need=(s,r,f)=>f.hungry?'断粮':r.sick?'养病':r.displaced?'避灾':f.grain<.6?'口粮不足一月':
    r.debt?'赈贷待还':account(s,f)?.debt?'借银待还':f.money<1.2?'缺现银':r.fallow?'盼复耕':r.school?'供学':'储粮守田';
  function studyAt(s,r){
    return r.home==='camp'?r.native:r.home;
  }
  function decide(s,k,h,r,f,n){
    const head=person(h,h.head),labour=person(h,h.helper),child=person(h,h.pupil);
    const policy=k.policy,job=policy==='jobs',study=policy==='study',farm=policy==='farm';
    const distance=s.villages.routes[r.home].city,short=f.money<1.2||f.grain<.6||f.hungry||r.debt||account(s,f)?.debt;
    const harvest=[4,8].includes(Math.ceil(s.day/30));
    const reason=t=>{h.reason=t};
    function choose(code,text){
      const id=code+':'+h.id+(code==='study'?':'+studyAt(s,r):'');
      if(!ReignVillages.act(s,id))return false;
      if(code==='hire')h.hired=true;
      if(code==='resign')h.hired=false;
      k.decisions++;reason(text);record(h,n,text);return true;
    }
    if(h.hold>=n)return reason('已有单户安排，至'+date(h.hold)+'不另择工学。');
    if(policy==='manual')return reason('暂停自择，保留既有课籍与雇契。');
    if(r.displaced||r.sick||r.care)return reason(r.displaced?'避灾未归，不另签约。':r.sick?'家中有人告病，停工养病。':'副劳力留家照护，不另出工。');
    if(r.work&&!h.hired)return reason('尊照已签雇契，每旬按原约结薪，不另改派。');
    if(r.work){
      if(distance>140||farm&&!short||!job&&!short&&f.money>4){
        if(choose('resign',distance>140?'通路已断，解约留乡。':farm?'响应劝农，解约回田。':'家有余银，解约让工，专顾田亩。'))return;
      }
      if(harvest&&!r.leave&&!job&&(!short||labour?.trait==='顾家'||farm)){
        if(choose('leave','下月收获，留足农忙假，少领工钱保收成。'))return;
      }
      if(r.leave&&job&&short&&choose('leave','家计吃紧，农忙月也照常出工。'))return;
    }
    const wantsStudy=study||!job&&!farm&&(child.trait==='好学'||head.trait==='好学'||f.money>=3.5);
    const wantsWork=job||short||!farm&&labour?.trait==='进取'&&f.money<3.5;
    let why='';
    if(!r.work&&labour&&wantsWork&&(short||!study)&&!(r.school&&h.helper===h.pupil)){
      if(distance>140)why='县市路远难达。';
      else if(choose('hire',(short?need(s,r,f):job?'响应劝工':'愿进城谋生')+'，'+labour.name+'签短工，单程 '+distance+' 步。'))return;
      else why='县市短工已满。';
    }
    if(!r.school&&!r.learned&&wantsStudy&&age(child,n)>=6&&!(r.work&&h.helper===h.pupil)){
      const q=ReignVillages.lesson(s,r,studyAt(s,r));
      if(q.reason)why+=q.reason+'。';
      else if(f.hungry||Math.round(f.money*100)<q.cost*(study?2:4))why+='预存学费不足。';
      else if(choose('study',(study?'响应劝学':'愿供子弟成才')+'，'+child.name+'就近入塾，每月需 '+q.cost+' 分。'))return;
    }
    reason(why||(r.work?'往返 '+distance+' 步，续做短工补家用。':r.school?'留足口粮，续供'+r.child+'修课。':
      farm?'响应劝农，留乡守田。':!labour?'缺少副劳力，暂不出工。':head.trait+'，先守田业，不另添开销。'));
  }
  function month(s){
    const k=s.society?.kin,n=monthNo(s);
    if(!k||s.day%30||n<=k.last)return;
    k.last=n;
    const {births,marriages,deaths,successions,decisions}=k;
    // 轮换报名先后。沿用村落的学额、通勤和雇契，绝不在这里再结一笔工钱。
    for(let i=0;i<k.rows.length;i++){
      const index=(i+n-k.opened)%k.rows.length;
      const h=k.rows[index],r=s.villages.rows[index],f=s.families[index];
      if((h.contract!==[r.work,r.leave,r.care].join('/')||h.classroom!==r.school&&!r.learned)&&!r.lost){
        h.hired=false;h.hold=Math.max(h.hold,n+2);
      }
      person(h,h.pupil).course=r.studied;
      lifecycle(k,h,r,f,n,account(s,f));
      decide(s,k,h,r,f,n);
      snapshot(h,r);
    }
    const news=[[k.marriages-marriages,'桩婚事'],[k.births-births,'人出生'],[k.deaths-deaths,'人故去'],
      [k.successions-successions,'户承业'],[k.decisions-decisions,'户自择工学']].filter(([v])=>v).map(([v,t])=>v+' '+t);
    if(news.length&&s.society.events)root.ReignSociety?.note?.(s,'kin','乡里月录 · '+news.join('，')+'。');
  }
  function act(s,id){
    const k=s.society?.kin,n=monthNo(s);
    if(!k||s.ending||s.review||typeof id!=='string')return false;
    if(id.startsWith('policy:')){
      const policy=id.slice(7);
      if(!Object.hasOwn(policies,policy)||k.policy===policy)return false;
      k.policy=policy;return '田乡家计 · '+policies[policy];
    }
    const m=/^(match|hire|leave|resign|study|quit|care|hold|release):([1-9]\d{0,2})$/.exec(id);
    if(!m||m[0]!==id)return false;
    const a=m[1],i=Number(m[2])-1,h=k.rows[i];
    if(!h)return false;
    const r=s.villages.rows[i],f=s.families[i],prefix='第 '+h.id+' 户 · ';
    if(a==='match'){
      const o=proposal(h,r,f,n);
      if(!o||o.reason)return false;
      const label=marry(k,h,f,o,n);
      if(o.cost&&s.society.trade)root.SocietyTrade?.refresh(s);
      return prefix+label;
    }
    if(a==='hold'||a==='release'){
      if((a==='hold')===(h.hold>=n))return false;
      h.hold=a==='hold'?n+11:0;
      if(!h.hold)h.hired=r.work;
      h.reason=h.hold?'至'+date(h.hold)+'按现有分工，不另择工学。':'交回本户自择，月末按家计复核。';
      record(h,n,h.reason);return prefix+h.reason;
    }
    if(a==='study'&&age(person(h,h.pupil),n)<6)return false;
    if((a==='hire'||a==='care')&&!h.helper)return false;
    if(h.helper===h.pupil&&(a==='study'&&(r.work||r.lost)||a==='hire'&&r.school))return false;
    const target=id+(a==='study'?':'+studyAt(s,r):'');
    if(!ReignVillages.act(s,target))return false;
    h.hold=Math.max(h.hold,n+2);h.hired=false;snapshot(h,r);
    const label=r.history.at(-1).text;
    h.reason=label+'。至'+date(h.hold)+'不另改派。';
    record(h,n,h.reason);
    return prefix+label;
  }
  function summary(s){
    const k=s.society.kin;
    return '田籍 '+k.rows.length+' 户 · 在册 '+k.population+' 人 · 添丁 '+k.births+' 人 · 承业 '+k.successions+' 户次';
  }


  function render(s,v,ui){
    const k=s.society.kin,n=monthNo(s),h=k.rows[Number(v.house)-1]||k.rows[0];
    const i=h.id-1,r=s.villages.rows[i],f=s.families[i];
    const {act,pick,esc}=ui;
    const line=html=>'<div class="dm-row">'+html+'</div>';
    const note=text=>'<p class="dm-note">'+esc(text)+'</p>';
    const card=(title,body)=>'<section class="dm-card"><h3>'+esc(title)+'</h3>'+body+'</section>';
    const op=(a,text,reason='')=>act(a+':'+h.id,text,!!reason,reason);
    const go=(id,text)=>pick('house',id,text,id===h.id);
    const latest=k.rows.filter(p=>p.inheritance.length).sort((a,b)=>b.inheritance.at(-1).n-a.inheritance.at(-1).n)[0];
    const menu=k.rows.map((p,j)=>'<option value="'+p.id+'" '+(p===h?'selected':'')+'>第 '+p.id+' 户　'+esc(s.families[j].name)+' · '+
      need(s,s.villages.rows[j],s.families[j])+(p.inheritance.length?'〔承业〕':'')+'</option>').join('');
    const head=line('<select aria-label="族谱田户" data-d-select="house">'+menu+'</select>'+
      go(i||k.rows.length,'上一户')+go(h.id%k.rows.length+1,'下一户')+(latest?go(latest.id,'最近承业'):'')+
      (ui.jump?.('villages','城乡家计')||''))+
      line('<b>'+summary(s)+'</b>　成婚 '+k.marriages+' 对　故去 '+k.deaths+' 人　自主安排 '+k.decisions+' 次');
    const policy=card('乡约 · '+policies[k.policy],
      line(Object.entries(policies).map(([id,label])=>act('policy:'+id,label,id===k.policy)).join(''))+
      note('月末由各户看口粮、家银、路程与性情，决定下月工学。劝工先补家用，劝农重收成，劝学降低预留学费门槛。手定雇契仍按原约。'));
    const profile=card(f.name+'家 · '+s.villages.homes[r.home].name,
      '<p>家银 <b>'+money(f.money)+'</b> 两　存粮 <b>'+money(f.grain)+'</b> 石　赈贷 '+r.debt+' 石</p>'+
      note('第 '+f.field+' 田，附田 '+r.extra+' 格。'+(f.water?'有水。':'缺水。')+'迁居、复耕和异地求学仍从城乡家计办理。')+
      (account(s,f)?.debt?note('银债 '+money(account(s,f).debt/100)+' 两，归还明细见乡里市情。'):'')+
      '<p><b>眼下所需 · '+need(s,r,f)+'</b></p>'+note(h.reason)+
      line(h.hold>=n?op('release','交回本户自择'):op('hold','一年内维持分工')));
    const far=s.villages.routes[r.home].city>140,helper=person(h,h.helper),pupil=person(h,h.pupil);
    const q=ReignVillages.lesson(s,r,r.school||studyAt(s,r));
    const filled=s.villages.rows.filter(p=>p.work).length>=12+s.buildings.shop*2;
    const labour=card('本户工学',
      note(r.lost?'副劳力疫殁，可在水土灾荒核查抚恤。':!helper?'暂无成年副劳力。':
        r.helper+' · '+(r.care?'留家照护':r.work?'短工'+(r.leave?'，农忙返家':'，全年出工'):'务农')+'。上旬工钱 '+r.wage+' 分。')+
      (r.lost||!helper?'':line((r.work?op('resign','解除短工')+op('leave',r.leave?'全年出工':'准农忙假'):
        op('hire','签短工',r.school&&h.helper===h.pupil?'此人尚在修课':far?'路远难达':filled?'雇额已满':''))+op('care',r.care?'结束照护':'留家照护')))+
      note(r.child+' · 修课 '+r.studied+'/12。'+(r.learned?'已结业。':r.school?q.name+'，每月支 '+q.cost+' 分。':
        q.reason||'就近入塾，每月支 '+q.cost+' 分。'))+
      (r.learned?'':line(r.school?op('quit','退学保留课业'):op('study','就近报名',r.work&&h.helper===h.pupil?'此人正在出工':age(pupil,n)<6?'尚未满六岁':q.reason)))+
      note('单户改派后保留本月及其后两月的安排。雇额、课籍、旬薪、月费与城乡家计共用。'));
    function row(p){
      const parent=person(h,p.parent),mate=person(h,p.mate),dead=p.died||p===helper&&r.lost;
      const role=dead?(p.cause||'疫殁待登'):p.id===h.head?'户主':p===helper?'副劳':p===pupil?'课籍':age(p,n)<18?'幼辈':'家人';
      const years=p.died===-1?'年岁未载':(dead?'享年 ':'')+age(p,n)+' 岁';
      return '<tr><td>'+p.gen+'代 '+esc(p.name)+'<br>'+role+' · '+(p.sex?'女':'男')+'</td><td>'+
        years+'<br>'+p.trait+'</td><td>'+
        (parent?'承 '+esc(parent.name):p.gen===1?'原册':'婚入')+'<br>'+(mate?'配 '+esc(mate.name):'未婚')+'</td><td>'+
        (p.born>=k.opened?date(p.born)+'生':'立谱前生')+'<br>'+(dead?(p.died>0?date(p.died)+'殁':'已故'):
          (p===pupil?r.studied:p.course)>=12?'已结业':p===pupil&&r.school?'修课中':'在籍')+'</td></tr>';
    }
    const o=proposal(h,r,f,n);
    const genealogy=card('第 '+h.id+' 户 · 直系世次',
      (o?line(op('match','登记婚书 · '+o.p.name+(o.cost?' 支礼三钱':' 免礼'),o.reason))+note(o.reason||
        '两家已议定。自行办婚须年满二十一至二十三岁，二十六岁后可免礼。'):'')+
      '<table><thead><tr><th>姓名与分工</th><th>年岁性情</th><th>亲属</th><th>生卒课业</th></tr></thead><tbody>'+
      h.people.map(row).join('')+'</tbody></table>'+
      note('本簿按户记直接承业一支及其婚入配偶。成婚同户，添丁记人，均不另立户。家产随户号传承。'));
    const receipts=card('家产交割',h.inheritance.slice().reverse().map(x=>note(date(x.n)+'　'+person(h,x.from).name+' → '+
      person(h,x.to).name+'，银 '+money(x.money)+' 两，粮 '+money(x.grain)+' 石，第 '+x.field+' 田、附田 '+x.extra+' 格'+
      (x.leased?'（含佃田一格）':'')+'，欠粮 '+x.debt+' 石、欠银 '+money(x.silverDebt)+' 两。')).join('')||
      note('尚未交割。承业时封记原户银粮、田地与债契，不另发一笔财物。'));
    return head+'<div class="dm-grid"><div>'+profile+labour+policy+'</div><div>'+genealogy+receipts+
      card('族中近事',h.events.slice(0,6).map(note).join('')||note('沿用旧户册。'))+'</div></div>';
  }
  root.SocietyKin={init,month,act,render,summary};
})(globalThis);
