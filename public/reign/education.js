// 城镇户籍的一名子弟随本户进退。户号也是学籍号，不另立人口、钱袋或住址。
(function(root){
  'use strict';
  const policies={normal:'自费',free:'免学费',aid:'助学'};
  // 学费和误工均用整分。读书与手艺各修十二课，转同类学堂保留已修课数。
  const courses={
    basic:{name:'老坊蒙塾',capacity:6,min:7,max:19,fee:16,lost:18,lessons:2,quality:0},
    school:{name:'乡学',capacity:12,min:8,max:21,fee:21,lost:22,lessons:3,quality:6},
    academy:{name:'州学',capacity:16,min:14,max:23,fee:28,lost:28,lessons:4,quality:12},
    workshop:{name:'工坊',capacity:4,min:12,max:22,fee:9,lost:13,lessons:4,quality:0,craft:true},
    guild:{name:'行会馆',capacity:6,min:12,max:22,fee:11,lost:15,lessons:4,quality:6,craft:true}
  };
  const total=12;
  const monthKey=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const child=(s,p)=>s.education?.children[p?.id??p];
  function age(s,p){
    const c=child(s,p),h=s.society?.town?.rows[c?.id];
    // 新谱记出生月，元月出生的旧课籍仍按原年份计龄。
    return h?Math.floor((monthKey(s)-h.people[h.pupil-1].born)/12):s.year-c?.birth;
  }
  const school=(s,key)=>s.education.schools.find(v=>v.key===key);
  const noop=()=>{};
  function bonus(s,p){
    const c=child(s,p),h=s.society?.town?.rows[c?.id];
    if(!h)return c?.qualification&&monthKey(s)>c.completed?c.raise:0;
    // 工契按户计，每月只采用一名在籍学成人的最高增收。新一代报名不清除旧人的资格。
    const now=monthKey(s);
    let raise=0;
    for(const m of h.people)if(!m.died&&m.qualification&&now>m.completed)raise=Math.max(raise,m.raise);
    return raise;
  }
  function deduction(s,p){
    const c=child(s,p);
    return c?.charged===monthKey(s)?c.cost:0;
  }
  function note(s,c,text){
    c.history.push({year:s.year,day:s.day,text});
    if(c.history.length>48)c.history.shift();
  }
  function register(s,p){
    const id=p.id,name=p.name[0]+'知怀清和景仲嘉小'[id%8]+'安平秋明远兰山禾玉石苇云泉'[Math.floor(id/8)%13];
    return {id,name,birth:s.year-8-id*7%10,talent:(id*13+20)%28,school:'',progress:{book:0,craft:0},
      marks:{book:0,craft:0},qualification:'',score:null,completed:0,raise:0,charged:0,cost:0,
      pause:'',fee:0,lost:0,aid:0,history:[]};
  }
  function init(s,model,ground){
    if(!s.living||s.education)return;
    s.education={children:{},schools:[],policy:'normal',lastMonth:0,spent:0,aid:0,reserve:0,
      graduates:0,last:null};
    sync(s,model,ground);
  }
  function sync(s,model,ground){
    const e=s.education;
    if(!e)return;
    // 官学名额按现有地籍顺序分配，不把新建但未获运维款的设施算进本期学额。
    const active=ReignEconomy.operations(s).byKind,people=new Map(s.living.people.map(p=>[p.id,p]));
    const schools=[{key:'basic',kind:'basic',name:courses.basic.name,x:null,z:null,
      capacity:courses.basic.capacity,active:true,ids:[]}];
    for(const {tool:kind,x,z,w,d} of model.items()){
      if(!Object.hasOwn(courses,kind)||kind==='basic')continue;
      const {name,capacity}=courses[kind];
      const open=active[kind]>0;
      if(open)active[kind]--;
      schools.push({key:kind+'@'+x+','+z,kind,name,x,z,w,d,capacity,active:open,ids:[]});
    }
    for(const p of people.values())e.children[p.id]??=register(s,p);
    for(const id of Object.keys(e.children))if(!people.has(+id))delete e.children[id];
    for(const old of e.schools){
      const next=schools.find(v=>v.key===old.key);
      if(next&&old.auto)next.auto=true;
      for(const id of old.ids){
        const c=e.children[id];
        if(!c)continue;
        if(next)next.ids.push(id);
        else{
          c.school='';c.pause='';
          note(s,c,old.name+'已拆，离校保留课业。');
        }
      }
    }
    e.schools=schools;
    if(s.society?.town){
      root.SocietyTownKin.sync(s);
      if(s.society.town.choices)root.SocietyTownChoices?.sync(s);
    }
  }

  // 每户仅有一个当前课籍。旧生仍在修课时不能被顶替，死亡或转代后旧课业留人、不留名额。
  function successor(s,p,next){
    const h=s.society?.town?.rows[p.id],e=s.education,c=child(s,p);
    if(!h||!c||!next||h.people[next.id-1]!==next||next.died||next.id===h.pupil)return false;
    const former=h.people[h.pupil-1];
    if(c.school&&!former.died)return false;
    if(c.school){
      const place=school(s,c.school);
      if(place)place.ids=place.ids.filter(id=>id!==p.id);
    }
    former.study={progress:c.progress,marks:c.marks,graduated:c.graduated||null,history:c.history};
    const fresh=register(s,p);
    fresh.name=next.name;fresh.birth=Math.ceil(next.born/12);
    fresh.talent=(fresh.talent+next.id*7)%28;
    h.pupil=next.id;e.children[p.id]=fresh;
    note(s,fresh,'沿用户号，按'+next.name+'另立课籍。');
    return true;
  }

  function quote(s,p,key){
    const e=s.education,c=child(s,p),place=e&&school(s,key);
    if(!c||!place)return {reason:'请核对学堂和户号'};
    p=s.living.people.find(v=>v.id===c.id);
    if(!p)return {reason:'此户已迁出'};
    const course=courses[place.kind],track=course.craft?'craft':'book',years=age(s,p);
    // 蒙塾借本坊屋舍分班授课，没有固定新校址。其余用与求职相同的步行路线。
    const distance=place.kind==='basic'?0:ReignEmployment.distance(s,p,place.x,place.z,place.w,place.d);
    const fee=course.fee,lost=course.lost+(years>=14?8:0)+Math.max(0,Math.ceil(distance/4));
    const aid=e.policy==='normal'?0:fee+(e.policy==='aid'?Math.floor(lost/2):0);
    const cost=fee+lost-aid,wage=ReignEmployment.wage(s,p);
    const home=s.living.houses.find(h=>p.address===h.x+','+h.z);
    const expense=ReignHomes.expense(s)+Math.round((home?.rent||0)*100);
    const available=Math.round(p.money*100)+wage-expense;
    const attending=c.school===key;
    const reason=c.qualification?'本户子弟已学成':
      c.school&&!attending?'请先从原学堂退学':
      !place.active?'尚未获拨运维款':
      !attending&&(years<course.min||years>course.max)?'限 '+course.min+' 至 '+course.max+' 岁报名':
      !attending&&place.ids.length>=place.capacity?'学额已满':
      distance<0?'通学路不通或超过 48 步':
      s.money*100+e.reserve<aid?'库银不足，助学款待拨':
      available<cost||wage<cost?'扣除日用与房租后，家计不足':'';
    return {reason,attending,course,track,distance,fee,lost,cost,aid,wage,expense,available,
      progress:c.progress[track],months:Math.ceil((total-c.progress[track])/course.lessons)};
  }
  function release(c,place){
    place.ids.splice(place.ids.indexOf(c.id),1);
    c.school='';c.pause='';
  }
  function act(s,model,ground,id,log=noop){
    const e=s.education;
    if(!e||s.review||s.ending||typeof id!=='string')return false;
    const [verb,arg,key]=id.split(':');
    if(verb==='delegate'&&id==='delegate:'+arg){
      const place=school(s,arg);
      if(!place||!place.active&&!place.auto)return false;
      place.auto=!place.auto;
      const title=place.auto?'委托招生':'暂停委招';
      log(place.name+' · '+title+'。'+(place.auto?'每月末优先招收薄产户，至多两人。':'已有学生继续修业。'));
      return title;
    }
    if(verb==='policy'&&id==='policy:'+arg&&Object.hasOwn(policies,arg)&&e.policy!==arg){
      e.policy=arg;
      log('办学 · 改行'+policies[arg]+'，下次月末结算。');
      return '办学 · '+policies[arg];
    }
    const c=Object.hasOwn(e.children,arg)&&e.children[arg];
    if(!c)return false;
    const place=school(s,verb==='leave'?c.school:key);
    if(!place)return false;
    let title;
    if(!c.school&&id==='enroll:'+c.id+':'+place.key&&!quote(s,c.id,place.key).reason){
      place.ids.push(c.id);
      c.school=place.key;
      delete c.declined;
      title='报名';
    }else if(id==='leave:'+c.id){
      release(c,place);
      c.declined=true;
      title='退学';
    }else return false;
    note(s,c,place.name+' · '+title+(title==='退学'?'，保留已修课业。':'，月末开课。'));
    log('教育 · 第 '+c.id+' 户子弟'+c.name+'在'+place.name+'办理'+title+'。');
    return '教育 · '+title;
  }
  function complete(s,c,place,track,log){
    c.score=Math.min(100,61+c.talent+Math.round(c.marks[track]/total));
    const craft=track==='craft',appointed=!craft&&age(s,c)>=15&&c.score>=85;
    c.qualification=craft?'工匠':appointed?'入仕':age(s,c)>=15?'文书':'识字';
    c.raise=craft?34:appointed?48:22;
    c.completed=monthKey(s);
    c.graduated={key:place.key,name:place.name,year:s.year,day:s.day};
    const h=s.society?.town?.rows[c.id];
    if(h)root.SocietyTownKin.learn(h,c);
    s.education.graduates++;
    release(c,place);
    const result=place.name+(craft?'出师':'结业考试')+' '+c.score+' 分，'+c.qualification+
      '。下月起每月增收 '+(c.raise/100).toFixed(2)+' 两。';
    note(s,c,result);
    log('学成 · 第 '+c.id+' 户子弟'+c.name+'，'+result);
  }
  function admit(s,place,log){
    if(!place.auto||!place.active||place.ids.length>=place.capacity)return;
    // 优先让积蓄最少且付得起本期课业的家庭入学，主动退学后只接受手动报名。
    const candidates=s.living.people.filter(p=>{
      const c=child(s,p);
      return !c.school&&!c.qualification&&!c.declined;
    }).sort((a,b)=>a.money-b.money||a.id-b.id);
    let n=0;
    for(const p of candidates){
      if(quote(s,p,place.key).reason)continue;
      const c=child(s,p);
      place.ids.push(c.id);c.school=place.key;
      note(s,c,place.name+' · 委托招生入学。');
      log(place.name+'委招 · 第 '+p.id+' 户子弟'+c.name+'入学。');
      if(++n===2||place.ids.length===place.capacity)break;
    }
  }
  function month(s,model,ground,log=noop){
    const e=s.education,n=monthKey(s);
    if(!e||s.review||s.ending||s.day%30||e.lastMonth>=n)return false;
    e.lastMonth=n;
    sync(s,model,ground);
    const last=e.last={studied:0,paused:0,aid:0,spent:0,fees:0,lost:0,completed:0};
    for(const place of e.schools)admit(s,place,log);
    for(const place of e.schools)for(const id of [...place.ids]){
      const c=e.children[id],q=quote(s,id,place.key);
      if(q.reason){
        if(c.pause!==q.reason)note(s,c,place.name+'停课 · '+q.reason+'，保留学额，免收本月费用。');
        c.pause=q.reason;
        last.paused++;
        continue;
      }
      // 县库整两拨付，专账按分支付。余分只抵后续开支，不在退学时返给家庭。
      const draw=Math.ceil(Math.max(0,q.aid-e.reserve)/100);
      e.reserve+=draw*100-q.aid;
      s.money-=draw;s.finance.expense+=draw;s.finance.monthExpense+=draw;
      e.spent+=draw;e.aid+=q.aid;
      last.spent+=draw;last.aid+=q.aid;last.fees+=q.fee;last.lost+=q.lost;last.studied++;
      c.charged=n;c.pause='';c.cost=q.cost;c.fee=q.fee;c.lost=q.lost;c.aid=q.aid;
      const count=Math.min(q.course.lessons,total-q.progress);
      c.progress[q.track]+=count;
      c.marks[q.track]+=count*(q.course.quality-Math.floor(q.distance/8));
      note(s,c,place.name+' · 已修 '+c.progress[q.track]+'/'+total+' 课，学费 '+q.fee+' 分、误工 '+q.lost+
        ' 分，官助 '+q.aid+' 分，实扣 '+q.cost+' 分。');
      if(c.progress[q.track]===total){
        complete(s,c,place,q.track,log);
        last.completed++;
      }
    }
    if(last.studied||last.paused)log('教育月报 · 到学 '+last.studied+' 人，停课 '+last.paused+
      ' 人，学成 '+last.completed+' 人。库拨 '+last.spent+' 两，助学实付 '+last.aid+' 分。');
    return true;
  }
  root.ReignEducation={courses,policies,total,init,sync,month,act,child,age,quote,bonus,deduction,successor};
})(globalThis);
