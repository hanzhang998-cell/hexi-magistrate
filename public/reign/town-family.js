// 城镇分业。户号只定位家庭，手办标记和再择业的期限跟随家谱内的个人。
(function(root){
  'use strict';
  const town=s=>s.society?.town;
  const period=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const aims={balance:'量入为出',work:'优先谋生',study:'优先求学'};
  const keep=(s,h,m,reason)=>{
    m.hold=reason;
    const text=m.name+(reason?' · '+reason+'，暂缓本人自择。':'恢复自择。');
    SocietyTownKin.record(s,h,text);
    return '第 '+h.id+' 户 · '+text;
  };
  function act(s,id){
    const t=town(s);
    if(!t||s.review||s.ending)return false;
    if(id==='family'&&!t.family){
      t.family={opened:period(s),last:0};
      return '城镇分业 · '+s.living.people.length+' 户按人签工、入学，原有家银与课业照旧';
    }
    if(!t.family)return false;
    const match=/^(aim|keep|free):([1-9]\d*):([1-9]\d*|balance|work|study)$/.exec(id);
    if(!match||match[0]!==id)return false;
    const [,op,key,value]=match,h=t.rows[key];
    if(!h)return false;
    if(op==='aim'){
      if(!Object.hasOwn(aims,value)||(h.aim||'balance')===value)return false;
      h.aim=value;
      const text='家议改为'+aims[value]+'，下月按家计与个人意愿核议。';
      SocietyTownKin.record(s,h,text);
      return '第 '+key+' 户 · '+text;
    }
    const m=h.people[Number(value)-1];
    if(!m||m.died||period(s)-m.born<84||!!m.hold===(op==='keep'))return false;
    return keep(s,h,m,op==='keep'?'亲自安排':'');
  }
  function manual(s,type,id){
    const [op,key]=id.split(':');
    const title=({quit:'解约',hire:'签约',find:'求工',train:'转业',enroll:'报名',leave:'退学'})[op];
    if(!title||!key)return false;
    const h=town(s).rows[key.split('.')[0]];
    if(!h)return false;
    const mid=key.includes('.')?Number(key.split('.')[1]):type==='employment'?h.head:h.pupil;
    const m=h.people[mid-1];
    return m&&!m.died&&keep(s,h,m,'手办 · '+title);
  }

  const cents=n=>Math.round(n*100);
  // 给户籍和地图详情使用。一个家庭可在多个工场或学校登记，不用主学号代替全家。
  function profile(s,id){
    if(!town(s)?.family)return null;
    const p=s.living.people.find(v=>v.id===id);
    if(!p)return null;
    const workers=ReignEmployment.members(s,p),children=ReignEducation.members(s,p);
    return {jobs:workers.filter(v=>ReignEmployment.job(s,v)).length,pupils:children.filter(c=>c.school).length,
      workers:workers.map(w=>({id:w.id,mid:w.mid,name:w.name,job:w.job,site:ReignEmployment.job(s,w)?.name||'',studying:w.studying})),
      children:children.map(c=>({id:c.id,mid:c.mid,name:c.name,school:s.education.schools.find(v=>v.key===c.school)?.name||'',qualification:c.qualification}))};
  }
  // 先扣已承诺的开支。报价只读，实际扣费、拨款、工资仍由原有三册各自结算一次。
  function budget(s,p){
    const J=ReignEmployment,E=ReignEducation;
    const home=s.living.houses.find(v=>p.address===v.x+','+v.z);
    const adults=J.members(s,p),students=E.members(s,p).filter(c=>c.school);
    const income=adults.reduce((sum,w)=>sum+J.wage(s,w),0);
    const rent=cents(home?.rent||0),expense=ReignHomes.expense(s,p);
    const tuition=students.reduce((sum,c)=>{
      const q=E.quote(s,c.id,c.school);
      return sum+(!q.reason?q.cost:0);
    },0);
    return {adults,students,income,rent,expense,tuition,spare:income-rent-expense-tuition};
  }
  function changed(s,f,mid,kind,title,text){
    const m=f.h.people[mid-1],work=kind!=='craft'&&kind!=='book';
    if(work)m.nextWork=period(s)+(kind==='train'?6:3);
    const line=m.name+' · '+title+'。'+text;
    f.moves.push({kind,mid,line});
    SocietyTownKin.record(s,f.h,line);
  }
  function assess(s,h,p,styles,a){
    const b=budget(s,p),c=h.choice,n=period(s),head=h.people[h.head-1];
    const cash=cents(p.money),margin=styles[head.trait].reserve+Math.ceil(b.rent/2)+(s.market.unfed?25:0);
    const aim=h.aim||'balance',needed=cash<margin||b.spare<0;
    Object.assign(c,{kind:'',action:'维持生计',work:'',study:'',year:s.year,day:s.day});
    c.reason=aims[aim]+' · '+head.trait+'，月工钱 '+b.income+' 分，日用与房租 '+(b.rent+b.expense)+
      ' 分，课费 '+b.tuition+' 分，留银 '+margin+' 分。';
    const f={h,p,c,b,cash,margin,needed,aim,moves:[],labor:[],scholars:[]};
    for(const worker of b.adults){
      const m=h.people[worker.mid-1],w=s.employment.workers[worker.id];
      if(m.hold||worker.studying||!w||m.nextWork>n||w.trained===n||w.rest>=n)continue;
      const pay=ReignEmployment.detail(s,worker),site=ReignEmployment.job(s,worker);
      // 复用雇契的选岗与双方换岗核验。每名工人有自己的选择和冷却期。
      f.labor.push({family:f,h,p:worker,w,site,style:styles[m.trait],needed,skill:pay.skill,
        canMove:true,gain:pay.bonus+pay.skill-pay.travel,c:{action:'维持生计'}});
    }
    for(const pupil of ReignEducation.members(s,p)){
      const m=h.people[pupil.mid-1],age=ReignEducation.age(s,pupil);
      if(age<7||age>23||pupil.qualification||pupil.declined||pupil.school||m.hold)continue;
      const worker=f.labor.find(r=>r.p.mid===m.id);
      if(age>=18&&(!worker||worker.site))continue;
      const progress=pupil.progress.book+pupil.progress.craft;
      const priority=pupil.talent+(progress?36:0)+(m.trait==='好学'?13:0)+(aim==='study'?44:aim==='work'?-12:0)
        +(a.policy==='study'?age:0)+(s.education.policy==='aid'&&cash<150?12:0);
      f.scholars.push({f,pupil,m,age,priority});
    }
    c.work=needed?'先补家用，留意增收的差事。':f.labor.length?'暂未找到更合算的岗位。':'暂无可调动的家人。';
    c.study=f.scholars.length?'等候合适的学额。':b.students.length?'照常修课。':'暂无待选学童。';
    return f;
  }
  // 先比较意愿，再逐人核对当下的学额和全家已经承诺的课费。允许手足同月报名。
  function schools(s,homes,limit,policy){
    const E=ReignEducation,places=s.education.schools.filter(a=>a.active&&!a.auto&&a.ids.length<a.capacity);
    if(!places.length)return;
    const candidates=homes.flatMap(f=>f.scholars).sort((a,b)=>b.priority-a.priority);
    let probes=0;
    for(const {f,pupil,m,age} of candidates){
      if(f.moves.some(a=>a.mid===m.id))continue;
      let best;
      for(const place of places){
        const course=E.courses[place.kind];
        if(place.ids.length>=place.capacity||age<course.min||age>course.max)continue;
        const q=E.quote(s,pupil.id,place.key);
        probes++;
        const gap=Math.max(0,q.expense+q.reserved+q.cost-q.wage);
        if(q.reason||cents(f.p.money)-gap*q.months<f.margin){
          f.c.study=m.name+' · '+(q.reason||'留足家用后，难以负担余下 '+q.months+' 个月的课费')+'。';
        }else{
          const craft=q.track==='craft',prefer=craft?policy==='work'||f.aim==='work'||m.trait==='勤俭':
            policy==='study'||f.aim==='study'||m.trait==='好学';
          const score=(prefer?27:0)+q.progress*5+course.quality-q.months*3-q.cost/3-q.distance;
          if(!best||score>best.score)best={place,q,score};
        }
        if(probes>=96)break;
      }
      if(best&&E.act(s,null,null,'enroll:'+pupil.id+':'+best.place.key)){
        const {q,place}=best;
        changed(s,f,m.id,q.track,q.track==='book'?'入学':'拜师',place.name+'，通学 '+q.distance+' 步，月扣 '+q.cost+
          ' 分，另为同户预留 '+q.reserved+' 分，尚需 '+q.months+' 个月。');
        s.society.town.choices.last[q.track]++;
        if(!--limit)return;
      }
      if(probes>=96||!places.some(p=>p.ids.length<p.capacity))break;
    }
  }
  function train(s,workers,max){
    const last=town(s).choices.last;
    for(const r of workers){
      const f=r.family;
      if(!r.site||r.skill||f.moves.some(v=>v.mid===r.p.mid))continue;
      const b=budget(s,f.p);
      if(cents(f.p.money)-30+3*Math.min(0,b.spare+12)<f.margin){
        f.c.work='转业需 30 分，先留足三个月的家用缺口。';continue;
      }
      const job=r.site.jobs[(f.h.id+r.p.mid)%r.site.jobs.length];
      if(!ReignEmployment.act(s,null,null,'train:'+r.p.id+':'+job))continue;
      changed(s,f,r.p.mid,'train','改学'+job,'支银 30 分，下月本行多得 12 分。');
      last.train++;last.cost+=30;
      if(!--max)return;
    }
  }
  function month(s,{styles,openings,exchanges,limits}){
    const t=town(s),a=t.choices,n=period(s),people=s.living.people,homes=[];
    t.family.last=n;
    for(let i=0;i<people.length;i++){
      const p=people[(i+(n-1)*29)%people.length],h=t.rows[p.id],c=h.choice;
      if(c.hold)continue;
      const successor=h.inheritance.at(-1)?.turn===s.turn;
      if(a.policy==='pause'||successor){
        Object.assign(c,{kind:'',action:'暂缓自主',work:'',study:'',year:s.year,day:s.day,
          reason:successor?'刚承家业，本月先清点家银与各人原契。':'全城暂缓自主，照常结算旧契与在读课业。'});
        continue;
      }
      homes.push(assess(s,h,p,styles,a));
    }
    if(!homes.length)return;
    const rank=r=>Number(r.needed)*8+(r.family.aim==='work'?5:r.family.aim==='study'?-3:0)+
      Number(r.p.id!==r.h.id)+Number(!r.site);
    const workers=homes.flatMap(f=>f.labor).sort((x,y)=>rank(y)-rank(x));
    if(a.policy==='study')schools(s,homes,limits.study,a.policy);
    const available=workers.filter(r=>!r.family.moves.some(v=>v.mid===r.p.mid));
    openings(s,available,limits.hire);
    exchanges(s,available,limits.swap);
    if(a.policy==='work')train(s,available,limits.train);
    if(a.policy!=='study')schools(s,homes,limits.study,a.policy);
    if(a.policy!=='work')train(s,available,limits.train);
    for(const f of homes)if(f.moves.length){
      const {c,moves}=f;
      c.kind=moves[0].kind;c.action=moves.length+' 项新安排';
      const study=v=>v.kind==='book'||v.kind==='craft';
      const text=list=>list.map(v=>v.line).join(' ');
      c.study=text(moves.filter(study))||c.study;
      c.work=text(moves.filter(v=>!study(v)))||c.work;
    }
  }
  root.TownFamily={act,aims,manual,month,changed,budget,profile};
})(globalThis);
