// 城镇户在发薪、收租、换代后商议下月生计。只经民生册办理，不另发工资、补助或学额。
(function(root){
  'use strict';
  const policies={balance:'各家自择',work:'劝工兴业',study:'劝学育才',pause:'暂缓自主'};
  const limits={
    balance:{hire:5,swap:2,train:3,study:3},
    work:{hire:8,swap:3,train:6,study:2},
    study:{hire:3,swap:1,train:1,study:6}
  };
  // 每月可增收的最低分数、预留周转银、愿意为通勤每缩短四步让出的分数。
  const styles={
    '勤俭':{gain:6,reserve:72,near:0},'顾家':{gain:5,reserve:52,near:2},
    '好学':{gain:4,reserve:18,near:0},'进取':{gain:3,reserve:30,near:0}
  };
  const names={hire:'转签雇契',swap:'互换雇契',train:'转业学艺',book:'读书报名',craft:'入坊学徒'};
  const count=()=>({hire:0,swap:0,train:0,book:0,craft:0,cost:0});
  const town=s=>s.society?.town;
  const period=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const money=n=>Math.round(n*100);
  const place=h=>h.x===null?h.name:h.name+'（'+h.x+'，'+h.z+'）';
  const date=(s,c)=>{c.year=s.year;c.day=s.day};
  const idle='维持生计',paused='暂缓自主';
  const reason=manual=>manual?'民生册已办'+manual+'，恢复自主前不改动工学安排。':'本户暂缓自行转工和求学，原有雇契、课程照常。';
  function fresh(s,id){
    const w=s.employment.workers[id],c=s.education.children[id];
    // 旧任中已经手签的雇契、学徒和退学也应受保护，不能在补开城镇簿时丢失。
    const manual=c?.declined?'退学':c?.school&&c.history.some(e=>e.text.includes(' · 报名'))?'报名':
      ['解除雇契','签订雇契','转签雇契'].includes(w?.reason)?w.reason:w?.trained?'转业学艺':'';
    return {hold:!!manual,manual,kind:'',action:manual?paused:'待议生计',work:'',study:'',workAt:0,
      reason:manual?reason(manual):'月末按手头积蓄、工钱、房租及学额商议。',year:s.year,day:s.day};
  }
  function sync(s){
    const t=town(s);
    if(!t?.choices)return;
    for(const p of s.living.people){
      const h=t.rows[p.id];
      if(h)h.choice??=fresh(s,p.id);
    }
  }
  function init(s){
    const t=town(s);
    if(!t||t.choices)return;
    t.choices={policy:'balance',lastMonth:0,last:count(),total:count()};
    sync(s);
  }
  function detail(s,id){
    const h=town(s)?.rows[id];
    return h&&(h.choice||fresh(s,h.id));
  }
  function setHold(s,h,hold,manual=''){
    const c=h.choice??=fresh(s,h.id);
    c.hold=hold;c.manual=manual;c.kind='';c.action=hold?paused:'恢复自主';
    c.reason=hold?reason(manual):'下次月末重议，已退学子弟仍须亲办报名。';
    c.work='';c.study='';date(s,c);
    SocietyTownKin.record(s,h,c.reason);
  }
  // 只在主线成功办理个人命令后调用。促成自主行为的内部 act 不经此入口。
  function manual(s,type,id){
    if(town(s)?.family)return TownFamily.manual(s,type,id);
    const t=town(s);
    if(!t?.choices||typeof id!=='string')return false;
    const titles=type==='employment'?{quit:'解约',hire:'签约',find:'求工',train:'转业'}:
      type==='education'?{enroll:'报名',leave:'退学'}:null;
    const [op,key]=id.split(':');
    if(!titles||!Object.hasOwn(titles,op)||!/^\d+$/.test(key))return false;
    const h=t.rows[key];
    if(!h)return false;
    setHold(s,h,true,titles[op]);
    return true;
  }
  function act(s,id){
    const t=town(s),a=t?.choices;
    if(!a||s.review||s.ending||typeof id!=='string')return false;
    if(id.startsWith('policy:')){
      const key=id.slice(7);
      if(!Object.hasOwn(policies,key)||a.policy===key)return false;
      a.policy=key;
      return '城镇生计 · '+policies[key]+'，下次月末施行';
    }
    const found=/^(hold|release):([1-9]\d*)$/.exec(id);
    if(!found)return false;
    const [,op,key]=found,h=t.rows[key],hold=op==='hold';
    if(!h||!s.living.people.some(p=>p.id===+key)||hold===detail(s,key).hold)return false;
    setHold(s,h,hold);
    return '第 '+key+' 户 · '+(hold?'暂缓':'恢复')+'自主选择';
  }
  function summary(s){
    const a=town(s)?.choices;
    if(!a)return '城镇户尚未议事';
    const b=a.last;
    return policies[a.policy]+' · 签约换岗 '+(b.hire+b.swap)+' 户，转业 '+b.train+' 户，入学 '+(b.book+b.craft)+' 人';
  }

  function assess(s,h,p,rent,expense){
    const w=s.employment.workers[p.id],c=h.choice??=fresh(s,p.id),child=ReignEducation.child(s,p);
    const m=h.people[h.head-1],trait=m.trait,style=styles[trait];
    const site=ReignEmployment.job(s,p),pay=ReignEmployment.detail(s,p),cash=money(p.money);
    const spare=pay.total-rent-expense,margin=style.reserve+Math.ceil(rent/2)+(s.market.unfed?25:0);
    const needed=spare<0||cash<margin;
    const pupil=h.pupil&&h.people[h.pupil-1];
    c.kind='';c.action=idle;date(s,c);
    c.reason=trait+' · 积蓄 '+p.money+' 两，月工钱 '+pay.total+' 分，日用口粮赋税 '+expense+' 分，房租 '+rent+' 分。';
    c.work=site?site.name+'通勤 '+w.distance+' 步，'+(pay.skill?'本行有津贴。':'留意本行空缺。'):'街坊散工，未遇合适空缺。';
    c.study=child.school?'子弟已在读，'+(child.pause?'因'+child.pause+'暂歇。':'照旧修业。'):
      child.declined?'曾亲办退学，须亲办再报名。':child.qualification?'子弟已学成。':
      !pupil||pupil.died?'尚无适学子弟。':'本月暂无合适学额。';
    if(c.workAt>period(s))c.work+='新近变动，先稳住差事。';
    return {h,p,c,w,child,site,cash,spare,margin,needed,trait,style,
      gain:pay.bonus+pay.skill-pay.travel,skill:pay.skill,canStudy:pupil&&!pupil.died&&!child.school&&!child.qualification&&!child.declined,
      canMove:c.workAt<=period(s)&&w.rest<period(s)&&w.trained!==period(s)};
  }
  function record(s,r,kind,text){
    const last=town(s).choices.last;
    const title=kind==='hire'&&!r.site?'签订雇契':names[kind];
    r.c.action=title;r.c.kind=kind;
    if(kind==='book'||kind==='craft')r.c.study=text;
    else{
      r.c.work=text;r.c.workAt=period(s)+(kind==='train'?6:3);
      if(r.canStudy)r.c.study='先办差事，下月再看学额。';
    }
    last[kind]++;
    if(kind==='train')last.cost+=30;
    if(r.family)TownFamily.changed(s,r.family,r.p.mid,kind,title,text);
    else SocietyTownKin.record(s,r.h,title+'。'+text);
  }
  // 只签实际加薪的差事。顾家户将通勤看得更重，手头紧时降低转工门槛。
  function worth(r,gain,d){
    const diff=gain-r.gain;
    if(diff<2)return false;
    const steps=r.site?r.w.distance-d:0;
    return diff+Math.trunc(steps/4)*r.style.near>=(r.needed?3:r.style.gain);
  }
  function hire(s,r,h){
    return ReignEmployment.act(s,null,null,'hire:'+r.p.id+':'+h.x+':'+h.z);
  }
  function openings(s,rows,max){
    const e=s.employment;
    if(e.employed>=e.slots)return;
    let probes=0,n=0;
    for(const r of rows){
      if(!r.canMove||r.skill&&r.w.distance<12&&!r.needed)continue;
      if(++probes>32||e.employed===e.slots)break;
      let best,score=-Infinity;
      for(const offer of ReignEmployment.offers(s,r.p)){
        if(!worth(r,offer.gain,offer.d))continue;
        const utility=offer.gain-Math.floor(offer.d/4)*r.style.near;
        if(utility>score){score=utility;best=offer}
      }
      if(!best||!hire(s,r,best.h))continue;
      record(s,r,'hire','从'+(r.site?.name||'散工')+'转至'+place(best.h)+'，通勤 '+best.d+' 步，月增 '+(best.gain-r.gain)+' 分。');
      if(++n===max)break;
    }
  }

  // 满员时先试双方能否换到本行。真实距离交原雇契核验，一方路断或不划算就恢复整笔。
  function swap(s,a,b){
    const e=s.employment,A={...a.w},B={...b.w},left=a.site.ids.slice(),right=b.site.ids.slice();
    const before=e.employed,events=e.events.slice();
    let done=false;
    try{
      if(!ReignEmployment.act(s,null,null,'quit:'+a.p.id)||!hire(s,b,a.site)||!hire(s,a,b.site))return false;
      const gain=r=>{const d=ReignEmployment.detail(s,r.p);return d.bonus+d.skill-d.travel};
      const x=gain(a),y=gain(b);
      if(!worth({...a,w:A},x,a.w.distance)||!worth({...b,w:B},y,b.w.distance))return false;
      done=true;
      const text=(r,other,delta)=>'同第 '+(other.p.house||other.p.id)+' 户换至'+place(other.site)+'做'+r.p.job+'，通勤 '+r.w.distance+' 步，月增 '+delta+' 分。';
      record(s,a,'swap',text(a,b,x-a.gain));record(s,b,'swap',text(b,a,y-b.gain));
      return true;
    }finally{
      if(!done){
        Object.assign(a.w,A);Object.assign(b.w,B);
        a.site.ids=left;b.site.ids=right;e.employed=before;e.events=events;
      }
    }
  }
  function exchanges(s,rows,max){
    const options=rows.filter(r=>r.c.action===idle&&r.site&&r.canMove&&!r.skill).slice(0,44);
    const homes=options.map(r=>ReignEmployment.home(r.p)),pairs=[];
    // 直线格距只用于把可能合适的组合排在前面，最终必须同时走得通且有净增收。
    const estimate=(i,h)=>h.bonus+12-options[i].gain-
      (Math.abs(homes[i].x-h.x)+Math.abs(homes[i].z-h.z))*.65;
    for(let i=0;i<options.length;i++){
      const a=options[i];
      for(let j=i+1;j<options.length;j++){
        const b=options[j];
        if(a.site===b.site||!a.site.jobs.includes(b.p.job)||!b.site.jobs.includes(a.p.job))continue;
        pairs.push({a,b,score:Math.min(estimate(i,b.site),estimate(j,a.site))});
      }
    }
    let probes=0,n=0;
    for(const {a,b} of pairs.sort((x,y)=>y.score-x.score)){
      if(a.c.action!==idle||b.c.action!==idle)continue;
      if(++probes>6)return;
      if(swap(s,a,b)&&++n===max)return;
    }
  }
  function train(s,rows,max){
    let n=0;
    for(const r of rows){
      if(r.c.action!==idle||!r.site||r.skill||!r.canMove||r.child.school)continue;
      // 原工场本行每月多十二分，学艺一次三十分。若三个月内家计撑不住，不押上口粮。
      if(r.cash-30+3*Math.min(0,r.spare+12)<r.margin){
        r.c.work+='学艺需 30 分，先留足三个月的收支缺口。';
        continue;
      }
      const job=r.site.jobs[r.p.id%r.site.jobs.length];
      if(!ReignEmployment.act(s,null,null,'train:'+r.p.id+':'+job))continue;
      record(s,r,'train','在'+place(r.site)+'改学'+job+'，家中支银 30 分，下月本行津贴多 12 分。');
      if(++n===max)return;
    }
  }
  function study(s,rows,max,policy){
    const places=s.education.schools.filter(h=>h.active&&!h.auto&&h.ids.length<h.capacity);
    if(!places.length)return;
    // 原委招继续由教育月结办理。只为未交委招的空位核价，学额、学龄和真实通学距离以原课籍为准。
    const candidates=[],applications=[];
    for(const r of rows){
      if(!r.canStudy||r.c.action!==idle)continue;
      const years=ReignEducation.age(s,r.p);
      const fits=h=>{
        const q=ReignEducation.courses[h.kind];
        return years>=q.min&&years<=q.max;
      };
      if(!places.some(fits)){
        r.c.study='子弟 '+years+' 岁，现有余位的学堂不合年龄。';
        continue;
      }
      const child=r.child;
      const priority=child.talent+(r.trait==='好学'?13:r.trait==='进取'?5:0)+
        (child.progress.book+child.progress.craft>0?30:0)+(s.education.policy==='aid'&&r.cash<150?12:0);
      candidates.push({r,priority,fits});
    }
    candidates.sort((a,b)=>b.priority-a.priority);
    let probes=0,n=0;
    for(const {r,fits} of candidates){
      for(const h of places){
        if(h.ids.length>=h.capacity||!fits(h))continue;
        if(++probes>84)break;
        const q=ReignEducation.quote(s,r.p,h.key);
        if(q.reason){r.c.study=h.name+' · '+q.reason+'。';continue}
        const shortage=Math.max(0,q.cost-r.spare),craft=q.track==='craft';
        if(r.cash-q.months*shortage<r.margin){
          r.c.study=h.name+'每月实扣 '+q.cost+' 分，扣除租粮后难以修完 '+q.months+' 个月。';
          continue;
        }
        // 课堂与工坊有不同的误工成本和出路。工读优先手艺，已有课业优先续读。
        const preference=craft?(policy==='work'?65:policy==='study'?-18:0)+(r.trait==='勤俭'?17:0):
          (r.trait==='好学'?19:0)+Math.floor(r.child.talent/3)+q.course.quality*(policy==='study'?3:1);
        const score=preference+r.child.talent+q.progress*5-q.months*4-q.cost/3-q.distance*(r.style.near+.4);
        applications.push({r,h,q,score});
      }
      if(probes>=84)break;
    }
    for(const {r,h,q} of applications.sort((a,b)=>b.score-a.score)){
      if(r.c.action!==idle||h.ids.length>=h.capacity)continue;
      if(ReignEducation.act(s,null,null,'enroll:'+r.p.id+':'+h.key)){
        record(s,r,q.track,'子弟入'+place(h)+'，通学 '+q.distance+' 步。下月起学费 '+q.fee+' 分、误工 '+q.lost+
          ' 分、官助 '+q.aid+' 分，预计月扣 '+q.cost+' 分，尚需 '+q.months+' 个月。');
        if(++n===max)return;
      }
    }
  }
  function month(s){
    const t=town(s),a=t?.choices,n=period(s);
    if(!a||s.review||s.ending||s.day%30||a.lastMonth>=n)return false;
    a.lastMonth=n;a.last=count();
    if(t.family){
      TownFamily.month(s,{styles,openings,exchanges,limits:limits[a.policy]});
      for(const k of Object.keys(a.total))a.total[k]+=a.last[k];
      return true;
    }
    const people=s.living.people,rows=[],rents=new Map(s.living.houses.map(h=>[h.x+','+h.z,money(h.rent)]));
    const expense=ReignHomes.expense(s);
    // 每月轮换查看顺序，不让固定的前几十户长期独占空缺与学额。
    const offset=(n-1)*29;
    for(let i=0;i<people.length;i++){
      const p=people[(i+offset)%people.length],h=t.rows[p.id];
      if(!h||!s.employment.workers[p.id]||!s.education.children[p.id])continue;
      const c=h.choice??=fresh(s,p.id);
      if(c.hold)continue;
      const successor=h.inheritance.at(-1)?.turn===s.turn;
      if(a.policy==='pause'||successor){
        c.kind='';c.action=paused;c.work='';c.study='';date(s,c);
        c.reason=successor?'刚承家业，本月保留原有雇契与家银。':'全城暂缓自主，照常结算旧契与在读课业。';
        continue;
      }
      rows.push(assess(s,h,p,rents.get(p.address)||0,expense));
    }
    if(!rows.length)return true;
    const lim=limits[a.policy];
    rows.sort((x,y)=>Number(y.needed)-Number(x.needed));
    openings(s,rows,lim.hire);
    exchanges(s,rows,lim.swap);
    if(a.policy==='work')train(s,rows,lim.train);
    study(s,rows,lim.study,a.policy);
    if(a.policy!=='work')train(s,rows,lim.train);
    for(const k of Object.keys(a.total))a.total[k]+=a.last[k];
    return true;
  }
  root.SocietyTownChoices={init,sync,month,act,manual,detail,summary,policies};
})(globalThis);
