'use strict';

// 民生册的雇契页。工号只在本页流转，查户和跨到学籍时另传真实户号与成员号。
function employmentDesk(api){
  const E=ReignEmployment;
  let view='people',person,site,query='',filter='';
  const family=s=>s.society?.town?.family;
  const workerKey=id=>String(id).includes('.')?id:Number(id);
  const workers=s=>family(s)?s.living.people.flatMap(p=>E.members(s,p)):s.living.people;
  const money=n=>(n/100).toFixed(2)+' 两';
  const signed=n=>(n===0?'':n>0?'+':'−')+money(Math.abs(n));
  const loc=h=>ReignBorough.coord(h.x,h.z);
  const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
  const btn=(id,text,style='',disabled=false)=>'<button data-job="'+id+'" class="bh-btn '+style+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
  const note=text=>'<p class="bh-note">'+text+'</p>';
  const row=(name,value)=>'<div class="bh-row"><span>'+name+'</span><strong>'+value+'</strong></div>';
  const line=html=>'<div class="bh-line">'+html+'</div>';
  const section=(title,html)=>'<div class="bh-section"><h3>'+title+'</h3>'+html+'</div>';
  const option=(id,title,text,on)=>'<button class="bh-option" data-job="'+id+'" aria-pressed="'+on+'"><strong>'+title+'</strong><span>'+text+'</span></button>';
  const select=(id,title,options)=>'<select data-job="'+id+'" aria-label="'+title+'">'+options+'</select>';
  const pick=(key,title,on=false)=>'<option value="'+key+'" '+(on?'selected':'')+'>'+title+'</option>';
  const stamp=text=>'<em class="bh-stamp">'+text+'</em>';
  function directory(s,people,sites){
    const e=s.employment,all=view==='people';
    const modes=line(btn('people',family(s)?'按成员':'按住户',all?'bh-on':'')+btn('sites','按场所',all?'':'bh-on'));
    const filters=all?[['','全体'],['idle','散工'],['hired','已签约']]:[['','全部'],['vacant','招工中'],['closed','已停运']];
    if(all&&family(s))filters.push(['study','就学停工']);
    const search='<div class="bh-find"><input data-job="search" aria-label="查找住户或场所" type="search" placeholder="'+
      (all?'户号、姓名、职业':'场所名称或方位')+'" value="'+escape(query)+'">'+
      select('filter','筛选',filters.map(([k,t])=>pick(k,t,filter===k)).join(''))+'</div>';
    const entries=all?people.map(p=>{
      const h=E.job(s,p);
      return option('worker:'+p.id,p.name+'　'+p.job+'　·　第 '+(p.house||p.id)+' 户'+(p.id===p.house?'主':''),
        (p.studying?'就学停工':h?h.name+' · '+e.workers[p.id].distance+' 步':'街坊散工')+'　'+money(E.wage(s,p)),p.id===person);
    }):sites.map(h=>option('place:'+h.key,h.name+'　'+loc(h),status(h)+'　'+h.jobs.join('、'),h.key===site));
    const policy=Object.entries(E.policies).map(([k,v])=>btn('policy:'+k,v,k===e.policy?'bh-on':'',k===e.policy)).join('');
    const hint={near:'近邻先签，少走路。',poor:'先照顾家中现银较少的住户。',skill:'本行、学成与工钱高者优先。'};
    return modes+search+'<div class="bh-list job-list">'+(entries.join('')||note('无匹配结果。'))+'</div>'+
      section('月末招工令',line(policy)+note(hint[e.policy]+(family(s)?
        ' 例招户主至八成，余岗可亲签或由家人自行应募。':' 已签雇契不变。')));
  }
  function status(h){
    if(!h.open)return '停运';
    return (h.capacity===h.ids.length?'满员':'招工')+' '+h.ids.length+'/'+h.capacity;
  }
  function worker(s,p){
    if(!p)return section('查户',note('请选择另一工种或清空筛选。'));
    const e=s.employment,w=e.workers[p.id],h=E.job(s,p),d=E.detail(s,p);
    if(!w)return section('雇契待核',note('该成员尚未登记，请核对本户家谱。'));
    const house=p.house||p.id,t=s.society?.town?.rows[house];
    let kin='';
    if(p.mid){
      const resident=s.living.people.find(v=>v.id===house),members=E.members(s,resident);
      kin=line(select('member','同户成年家人',members.map(a=>pick(a.id,
        a.name+(a.id===a.house?'（户主）':'')+' · '+(a.studying?'停工':E.job(s,a)?.name||'散工')+' · '+money(E.wage(s,a)),a.id===p.id)).join(''))+
        '<strong>全家 '+money(E.wage(s,resident))+'</strong>');
    }
    const options=E.offers(s,p);
    const place=h?btn('place:'+h.key,h.name+' · '+loc(h))+btn('locate:'+h.key,'看工场 ↗'):'';
    const home=p.address.includes(',')?btn('address','看住处 ↗'):'';
    const links=line(place+home+btn('person','查住户')+btn('education',p.mid?(ReignEducation.member(s,house,p.mid)?'查本人学籍':'看同户学籍'):'去读书')+
      (s.society?'<button class="bh-btn" data-reign="town:'+house+'">城镇家谱</button>':''));
    const title=p.name+' · '+p.job+stamp('预计月入 '+money(d.total));
    if(p.studying)return section(title,kin+links)+section('就学停工',
      note('在读或本月刚结业，暂不签工、转业或领取散工钱。结业后次月恢复应募，学成加薪归本人。'));
    const details=row('通常工钱 / '+(h?'岗位津贴':'散工折减'),money(d.base)+' / '+signed(d.bonus))+
      row('本行 / 学成加薪',signed(d.skill)+' / '+signed(d.education))+
      row((h?'通勤 '+w.distance+' 步':'就地做工')+' / 治安扣减',signed(-d.travel)+' / '+signed(-d.order));
    const placement=options.length?line(select('offer','可签约的差事',options.map(({h:t,d:n,gain})=>
      pick('hire:'+p.id+':'+t.x+':'+t.z,t.name+' '+loc(t)+' · '+n+' 步 · +'+money(gain))).join(''))+
      btn('sign',h?'转签':'签约','bh-primary')):note('步行 48 步内暂无其他空岗，可另选街坊或新建商铺。');
    const trades=E.jobs.filter(t=>t!==p.job).map(t=>pick(t,t)).join('');
    const learned=w.trained===(s.year-1)*12+Math.ceil(s.day/30);
    const tools=line(select('trade','转学职业',trades)+btn('train',learned?'本月已转业':'转业 · 家中付 0.30 两','',learned||p.money<.30)+
      (h?btn('quit:'+p.id,'解除雇契'):btn('find:'+p.id,'择优找工','bh-primary',!options.length)));
    const held=p.mid&&(t.choice?.hold?'全家暂缓自择。':t.people[p.mid-1].hold?'本人暂缓自择。':'');
    return section(title,kin+details+links)+
      section('雇契与转业',note(w.reason+'。本行多得 0.12 两，通勤每两步扣 0.01 两。'+(p.mid?
        '散工钱按户分，学费另扣。':'上学开支另扣。'))+
        placement+tools+note('本户现银 '+p.money.toFixed(2)+' 两。转业每月一次。'+
          (held||(p.mid?'亲办后暂停本人自主谋生。':'解约后当月不再自动应募。'))));
  }
  function workplace(s,h,roster){
    if(!h)return section('查场所',note('没有匹配的场所。可新建商铺，或为工坊拨付运转经费。'));
    const people=new Map(roster.map(p=>[p.id,p]));
    const entries=h.ids.map(id=>{
      const p=people.get(id);
      return '<div class="job-worker">'+btn('worker:'+id,p.name+' · '+p.job+(p.mid?' · '+p.house+'户':''))+
        '<span>'+s.employment.workers[id].distance+' 步　'+money(E.wage(s,p))+'</span>'+btn('quit:'+id,'解约')+'</div>';
    });
    const available=h.open&&h.ids.length<h.capacity;
    const gain=({p,d})=>(h.jobs.includes(p.job)?12:0)-Math.ceil(d/2);
    const candidates=available?roster.filter(p=>!p.studying&&s.employment.workers[p.id]?.site===null)
      .map(p=>({p,d:E.commute(s,p,h)})).filter(v=>v.d>=0)
      .sort((a,b)=>gain(b)-gain(a)):[];
    const notice=!h.open?'场所停运。请核对市集开闭及月末拨款。':available?'附近无可应募的散工。':'此处已满，可先解除雇契。';
    const hire=candidates.length?line(select('offer','可招聘人员',candidates.map(({p,d})=>
      pick('hire:'+p.id+':'+h.x+':'+h.z,p.name+' · '+p.job+' · '+d+' 步'+(p.mid?' · 第 '+p.house+' 户':''))).join(''))+btn('sign','雇用','bh-primary')):note(notice);
    const lot=s.privateWorks?.lots.find(p=>p.x===h.x&&p.z===h.z);
    return section(h.name+' · '+loc(h)+stamp(status(h)),row('经营方',!h.built?'原有街坊':lot?.owner||'官建')+
      row('本行 / 岗位月津贴',h.jobs.join('、')+' / '+money(h.bonus))+line(btn('locate:'+h.key,'实地察看 ↗'))+hire)+
      section(family(s)?'签约工人':'在岗住户','<div class="bh-list job-roster">'+(entries.join('')||note('暂未雇工。'))+'</div>');
  }
  function render(id){
    const s=api.game().s,e=s.employment,roster=workers(s);
    if(Number.isInteger(id)||typeof id==='string'&&/^\d+(\.\d+)?$/.test(id)){
      view='people';person=workerKey(id);query=filter='';
    }
    if(id?.house){
      view='people';person=roster.find(p=>p.house===id.house&&p.mid===id.mid)?.id||id.house;query=filter='';
    }
    if(id&&Number.isInteger(id.x)&&Number.isInteger(id.z)){view='sites';site=id.x+','+id.z;query=filter=''}
    const people=roster.filter(p=>{
      const k=e.workers[p.id]?.site;
      return (!query||[p.name,p.id,p.job].some(v=>String(v).includes(query)))&&
        (view!=='people'||!filter||(filter==='idle'?!k&&!p.studying:filter==='study'?p.studying:!!k));
    });
    const sites=e.sites.filter(h=>(!query||[h.name,loc(h),h.key].some(v=>v.includes(query)))&&
      (view!=='sites'||!filter||(filter==='closed'?!h.open:h.open&&h.ids.length<h.capacity)));
    const p=people.find(v=>v.id===person)||people.find(v=>!e.workers[v.id]?.site&&E.offers(s,v).length)||people[0];
    const h=sites.find(v=>v.key===site)||sites.find(v=>v.open&&v.ids.length<v.capacity)||sites[0];
    if(view==='people')person=p?.id;else site=h?.key;
    const away=roster.filter(v=>v.studying).length;
    const totals=family(s)?'在岗 '+e.employed+' 人　散工 '+(roster.length-e.employed-away)+' 人　就学 '+away+' 人':
      '在岗 '+e.employed+' 户　散工 '+(roster.length-e.employed)+' 户';
    return '<div class="job-desk"><div class="job-summary">'+
      '<strong>'+totals+'</strong>'+
      '<span>本月空岗 '+(e.slots-e.employed)+' 个　道路每格一步，平地两步，最远 48 步</span></div>'+
      '<div class="bh-grid"><div>'+directory(s,people,sites)+'</div><div>'+
      (view==='people'?worker(s,p):workplace(s,h,roster))+'</div></div></div>';
  }
  function bind(root){
    const field=key=>root.querySelector('[data-job="'+key+'"]');
    field('filter').onchange=e=>{filter=e.target.value;api.refresh()};
    if(field('member'))field('member').onchange=e=>{person=workerKey(e.target.value);filter=query='';api.refresh()};
    field('search').oninput=e=>{
      if(e.isComposing)return;
      const n=e.target.selectionStart;
      query=e.target.value;
      api.refresh();
      const input=document.querySelector('.job-desk [data-job="search"]');
      if(input){input.focus();input.setSelectionRange(n,n)}
    };
    const selected=root.querySelector('.job-list [aria-pressed=true]');
    if(selected)selected.parentElement.scrollTop=Math.max(0,selected.offsetTop-selected.parentElement.clientHeight/2);
    for(const button of root.querySelectorAll('button[data-job]')){
      button.onclick=()=>{
        const cmd=button.dataset.job,[action,key]=cmd.split(':');
        if(['people','sites','place','worker'].includes(action)){
          view=action==='sites'||action==='place'?'sites':'people';
          if(action==='place')site=key;
          if(action==='worker')person=workerKey(key);
          filter=query='';
          api.refresh();return;
        }
        if(cmd==='address'){
          const p=E.person(api.game().s,person);
          const {x,z}=E.home(p);api.visit(x,z,p.name+'家');return;
        }
        if(action==='locate'){
          const h=api.game().s.employment.sites.find(v=>v.key===key);
          api.visit(h.x,h.z,h.name);return;
        }
        if(cmd==='person'||cmd==='education'){
          const p=E.person(api.game().s,person);
          api[cmd](cmd==='education'&&p.mid?{house:p.house,mid:p.mid}:p.house||person);return;
        }
        if(cmd==='sign'){
          const id=field('offer').value;
          filter=''; // 签满最后一席时也保留该场所，便于查验新契。
          api.change(id);return;
        }
        if(cmd==='train'){api.change('train:'+person+':'+field('trade').value);return}
        if(action==='find'||action==='quit')filter='';
        api.change(cmd);
      };
    }
  }
  return {render,bind};
}
