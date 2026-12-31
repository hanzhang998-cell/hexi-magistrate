'use strict';
// 学籍页只保留查阅位置。名额、通学路与费用一律从当下的户籍、雇契和学校重新取数。
function educationDesk(api){
  const E=ReignEducation;
  const silver=fen=>(fen/100).toFixed(2)+' 两';
  const loc=v=>(v.x<0?'西':'东')+Math.abs(v.x)+' · '+(v.z<0?'北':'南')+Math.abs(v.z);
  const label=v=>v.name+(v.kind==='basic'?'':'　'+loc(v));
  const schoolOf=(e,key)=>e.schools.find(v=>v.key===key);
  const btn=(cmd,text,style='',off=false)=>'<button type="button" class="bh-btn '+style+'" data-edu="'+cmd+'"'+
    (off?' disabled':'')+'>'+text+'</button>';
  const section=(title,body)=>'<section class="bh-section"><h3>'+title+'</h3>'+body+'</section>';
  const line=content=>'<div class="bh-line">'+content+'</div>';
  const note=(text,warn=false)=>'<p class="'+(warn?'bh-warn':'bh-note')+'">'+text+'</p>';
  const groups={all:'全册',current:'在读',done:'学成',class:'本堂'};
  let selected=null,key='basic',group='all',query='',error='',cursor=null;

  function list(s,rows){
    const e=s.education,enrolled=e.schools.reduce((n,v)=>n+v.ids.length,0);
    const capacity=e.schools.reduce((n,v)=>n+(v.active?v.capacity:0),0);
    const filters=Object.entries(groups).map(([id,title])=>btn('view:'+id,title,group===id?'bh-on':'')).join('');
    const people=rows.map(p=>{
      const c=E.child(s,p),place=schoolOf(e,c.school);
      const status=c.qualification?c.qualification+' · '+c.score+' 分':place?(c.pause?'停课 · ':'')+place.name:'未报名';
      return '<button class="bh-option" data-edu="pick:'+p.id+'" aria-pressed="'+(p.id===selected)+'">'+
        '<strong>'+c.name+'　'+E.age(s,c)+' 岁</strong><span>'+p.name+'户 · '+(c.house?'学号 ':'')+p.id+'</span>'+
        '<em>'+status+'</em></button>';
    }).join('');
    return section('子弟名册　<small>在籍 '+enrolled+' 人 · 开办学额 '+capacity+'</small>',
      '<div class="bh-find"><input data-edu="search" placeholder="查户号、户主或子弟姓名" aria-label="查找子弟">'+
      btn('clear','清空')+'</div>'+line(filters)+'<div class="bh-list edu-pupils">'+
      (people||note(group==='class'?'本堂暂无学生。切回全册选择一户报名。':'暂无相符的子弟。'))+'</div>');
  }
  function policy(e){
    const switches=Object.entries(E.policies).map(([id,name])=>
      btn('policy:'+id,name,e.policy===id?'bh-on':'',e.policy===id)).join('');
    return section('办学政策　<small>全县月末执行</small>',line(switches)+
      note('免学费仍有误工。助学另补一半误工，余分留在专账。')+
      '<div class="edu-book"><span>累计库拨 <b>'+e.spent+' 两</b></span><span>实付 <b>'+
      silver(e.aid)+'</b></span><span>结余 <b>'+silver(e.reserve)+'</b></span></div>');
  }
  function picker(s,place){
    const e=s.education;
    const options=e.schools.map(v=>'<option value="'+v.key+'"'+(v===place?' selected':'')+'>'+
      label(v)+'　'+(v.active?'在读 '+v.ids.length+' / '+v.capacity:'待拨款')+'</option>').join('');
    const course=E.courses[place.kind];
    return '<div class="bh-line edu-schools"><select data-edu="school" aria-label="选择学堂">'+options+'</select>'+
      btn('delegate:'+place.key,place.auto?'暂停委招':'委托招生',place.auto?'bh-on':'',!place.active&&!place.auto)+
      (place.kind==='basic'?'':btn('visit','实地察看'))+'</div>'+
      (place.auto?note('本堂每月末择收至多两人，家资少者优先。主动退学者须自行报名。'):'')+
      note((course.craft?'拜师学艺':'读书应试')+' · '+course.min+' 至 '+course.max+' 岁可报名，每月修 '+course.lessons+
        ' 课。'+(place.kind==='basic'?'借本坊屋舍授课。':'按就业步行路线通学。')+
        (place.active?'':'运维款未拨，暂停招生。'),!place.active);
  }
  function history(c){
    if(!c.history.length)return '';
    const rows=c.history.slice().reverse().map(a=>'<p>'+Reign.date(a.year,a.day)+'　'+a.text+'</p>');
    return '<details class="edu-history"><summary>学籍履历 · '+c.history.length+' 笔</summary>'+
      '<div class="bh-list">'+rows.join('')+'</div></details>';
  }
  function card(s,p,place){
    const c=E.child(s,p),here=schoolOf(s.education,c.school);
    const house=c.house??p.id,family=!!c.house,adult=family&&E.age(s,c)>=18;
    const links=btn('person:'+house,'查户籍')+btn('employment:'+p.id,adult?'看本人就业':family?'看户主就业':'看就业')+
      (s.society?'<button class="bh-btn" data-reign="town:'+house+'">城镇家谱</button>':'');
    const siblings=family?E.members(s,house):[];
    const select=siblings.length>1?'<label>同户 <select data-edu="family" aria-label="同户子弟">'+
      siblings.map(a=>'<option value="'+a.id+'"'+(a===c?' selected':'')+'>'+a.name+' · '+E.age(s,a)+' 岁'+
        (a.school?' · 在读':a.qualification?' · '+a.qualification:'')+'</option>').join('')+'</select></label>':'';
    const heading='<div class="edu-identity"><b>'+p.name+'户'+(family?'':' · '+p.job)+'</b><span>家存 '+p.money.toFixed(2)+
      ' 两</span>'+select+links+'</div>';
    if(c.qualification){
      const pay=(s.year-1)*12+Math.ceil(s.day/30)>c.completed?'每月已增收':'下月起增收';
      const from=c.graduated;
      return heading+'<div class="edu-result"><strong>'+c.qualification+'</strong><span>'+
        (from?Reign.date(from.year,from.day)+'　'+from.name+'<br>':'')+c.score+
        ' 分　'+(family?(adult?pay:'成年做工时本人加薪')+' '+silver(c.raise):
          s.society?.town?'本人学成加薪 '+silver(c.raise)+'，本月全户取最高 '+silver(E.bonus(s,p)):pay+' '+silver(c.raise))+'</span></div>'+history(c);
    }
    const q=E.quote(s,p,place.key);
    const steps=place.kind==='basic'?'本坊':q.distance<0?'未通':q.distance+' 步';
    const means=q.available<0?'缺 '+silver(-q.available):'余 '+silver(q.available);
    const progress='<div class="edu-progress"><span>'+steps+'</span><progress value="'+q.progress+'" max="'+E.total+'"></progress>'+
      '<span>'+q.progress+'/'+E.total+' 课 · 还需 '+q.months+' 月</span></div>';
    const costs='<div class="edu-cost">'+[['学费',q.fee],[adult?'路费':'误工',q.lost],['官助',q.aid],['每月实扣',q.cost]]
      .map(([title,value])=>'<div>'+title+'<b>'+silver(value)+'</b></div>').join('')+'</div>';
    const budget=family?note((adult?'入学停工'+(q.forgone?'，月少挣 '+silver(q.forgone):'')+'。':'')+
      '全家月入 '+silver(q.wage)+(q.attending?'，同户先扣课费 ':'，同户另留课费 ')+silver(q.reserved)+'。计入积蓄、扣除日用和房租后'+means+'。'):'';
    const state=q.reason?note((q.attending?'将停课 · ':'')+q.reason,true):family?'':note('月入 '+silver(q.wage)+
      '，计入积蓄、扣除日用和房租后'+means+'。'+(q.attending?'月末上课结算。':''));
    const actions=here?(here===place?'':btn('origin','回到'+here.name))+btn('leave:'+p.id,'退学 · 保留课业'):
      btn('enroll:'+p.id+':'+place.key,q.course.craft?'报名学徒':'报名就读','bh-primary',!!q.reason);
    return heading+progress+costs+budget+state+line(actions)+history(c);
  }
  function render(id){
    const {s}=api.game(),e=s.education;
    if(!e)return note('立契后可为本县城镇住户的子弟择校。');
    const family=!!s.society?.town?.family;
    if(family&&id?.house)id=E.member(s,id.house,id.mid)?.id??id.house;
    if(Number.isInteger(id)||family&&typeof id==='string'&&E.child(s,id)){
      id=E.child(s,id)?.id??id;
      selected=id;query='';group='all';error='';
      key=E.child(s,id)?.school||E.child(s,id)?.graduated?.key||'basic';
    }else if(id?.key&&schoolOf(e,id.key)){
      key=id.key;selected=null;query=error='';group='class';
    }
    let place=schoolOf(e,key)||e.schools[0];
    key=place.key;
    const pupils=family?s.living.people.flatMap(p=>E.members(s,p).map(c=>({id:c.id,name:p.name,job:p.job,money:p.money}))):s.living.people;
    const rows=pupils.filter(p=>{
      const c=E.child(s,p);
      if(group==='current'&&!c.school||group==='done'&&!c.qualification||group==='class'&&c.school!==key)return false;
      return !query||[p.name,p.job,c.name,String(p.id)].some(t=>t.includes(query));
    });
    const p=rows.find(p=>p.id===selected)||rows[0];
    if(selected!==p?.id&&p&&group!=='class'){
      const child=E.child(s,p);
      place=schoolOf(e,child.school||child.graduated?.key)||place;
      key=place.key;
    }
    selected=p?.id;
    const title=p?E.child(s,p).name+' · '+E.age(s,p)+' 岁 <em class="bh-stamp">第 '+(E.child(s,p).house??p.id)+' 户</em>':'学堂名录';
    const guide='<details class="edu-history"><summary>读书、拜师与出路</summary>'+
      note((family?'同户子弟分别占用学额，共用家银。成年者入学先解约，在读停散工，只收学费、路费。委招避开暂缓或已退学者。':'每户登记一名子弟。')+
        '营造乡学、州学、工坊和行会馆，拨足运维款后可增学额。通学超过 48 步、家计不足或停运时暂缓课业，当月不收费。拆除后保留已修课数。')+
      note('读书与手艺各修 12 课，同类可转学。学徒出师成为工匠，月增收 0.34 两。读书结业按资质、学堂和通学路考试，满 15 岁且 85 分可入仕，月增收 0.48 两，其余月增收 0.22 两。'+
        (family?'每人只能学成一次。学成次月起，本人年满十八做工时领加薪。':s.society?.town?'每名子弟只能学成一次。全户取在世者中最高一份加薪，学成次月起生效。':'每户只能学成一次。'))+'</details>';
    return '<div class="bh-grid edu-desk"><div>'+list(s,rows)+policy(e)+'</div><div>'+
      section('择校与学额',picker(s,place))+section(title,(p?card(s,p,place):note('请从名册选择一户。'))+
      (error?note(error,true):'')+guide)+'</div></div>';
  }
  function bind(root){
    const input=root.querySelector('[data-edu="search"]');
    if(!input)return;
    input.value=query;
    if(cursor!=null){
      input.focus({preventScroll:true});
      input.setSelectionRange(cursor,cursor);
      cursor=null;
    }
    input.oninput=event=>{
      if(event.isComposing)return;
      query=input.value;error='';
      cursor=input.selectionStart;
      api.refresh();
    };
    const select=root.querySelector('[data-edu="school"]');
    select.onchange=()=>{key=select.value;error='';api.refresh()};
    const family=root.querySelector('[data-edu="family"]');
    if(family)family.onchange=()=>{
      const c=E.child(api.game().s,family.value);
      selected=c.id;key=c.school||c.graduated?.key||key;
      query=error='';group='all';api.refresh();
    };
    const list=root.querySelector('.edu-pupils'),current=list.querySelector('[aria-pressed=true]');
    if(current)list.scrollTop=current.offsetTop-list.offsetTop;
    for(const button of root.querySelectorAll('button[data-edu]'))button.onclick=()=>{
      const {s}=api.game(),e=s.education;
      const cmd=button.dataset.edu,[verb,arg]=cmd.split(':');
      error='';
      if(verb==='person')return api.person(+arg);
      if(verb==='employment'){
        const c=E.child(s,arg);
        return api.employment(c.house&&E.age(s,c)>=18?{house:c.house,mid:c.mid}:c.house??c.id);
      }
      if(verb==='visit'){
        const v=schoolOf(e,key);
        if(v&&v.kind!=='basic')return api.visit(v.x,v.z,v.name);
      }else if(verb==='clear'){query='';group='all'}
      else if(verb==='view'){group=arg;query=''}
      else if(verb==='origin')key=E.child(s,selected)?.school||'basic';
      else if(verb==='pick'){
        selected=E.child(s,arg).id;
        key=E.child(s,selected)?.school||E.child(s,selected)?.graduated?.key||key;
      }else{
        if(verb==='leave')group='all';
        if(api.change(cmd))return;
        error='未能办理，请核对学额、家计与学籍。';
      }
      api.refresh();
    };
  }
  return {render,bind};
}
