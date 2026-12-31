'use strict';
// 页签和选中行只留在本地视图中。政令和时钟走与地图相同的入口。
function domainsDesk({game,modal,folio,pause,endBuild,fly,change,advance,show,dispatch}){
  const {names,ids,unit,difficulty,locked}=ReignDomains;
  const pages={overview:'总览',...names,report:'月报',guide:'指引',settings:'设置'};
  const seals=['户','水','市','法','州','兵'];
  let tab='overview',views={},current,receipt='';
  const esc=text=>String(text??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
  const button=(attr,label,disabled=false,title='',cl='')=>'<button '+attr+' class="'+cl+'" title="'+esc(title)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
  const jump=(to,label)=>button('data-d-tab="'+to+'"',label);
  const link=(to,label)=>button('data-d-link="'+to+'"',label);
  const ui={esc,jump,
    act:(id,label,disabled,title)=>button('data-d-act="'+esc(id)+'"',label,disabled,title),
    pick:(key,value,label,active,title)=>button('data-d-key="'+esc(key)+'" data-d-value="'+esc(value)+'"',label,false,title,active?'selected':''),
    locate:(x,z,label='实地察看')=>button('data-d-go="'+Number(x)+','+Number(z)+'"',label)};
  const orders={all:ids,land:['villages','watershed','industry','justice','regions','border'],
    office:['justice','industry','regions','villages','watershed','border'],guard:['border','regions','industry','watershed','villages','justice']};
  const seasons=['春耕','夏汛','秋获','冬藏'];
  function pulse(s){
    const prev=s.domains.reports.at(-1);
    const data={homes:['户口',s.homes],jobs:['在岗',s.employment.employed],water:['得水',s.irrigated],trust:['民心',s.trust],guard:['守备',s.defense],school:['学成',s.education.graduates]};
    return '<div class="dm-pulse">'+Object.entries(data).map(([k,[name,val]])=>{
      const delta=val-prev?.[k];
      return '<span>'+name+'<strong>'+val+'</strong><small>'+(!prev?'本月':delta?'较月末 '+(delta>0?'+':'')+delta:'与月末持平')+'</small></span>';
    }).join('')+'</div>';
  }
  function overview(s){
    const d=s.domains,season=Math.floor((s.day-1)/90),w=ReignDomains.warning(s);
    const urgent=locked(s)?'军阵正在等候号令':w?w[1]+' · '+(w[0]-s.day)+' 日后':s.petitions.length?'有待批公文，请至书案':s.water.status==='draft'?'春耕待水，东渠尚未动工':s.log.at(-1)?.text;
    return '<div class="dm-landscape">'+ReignSeason.scroll(season)+'<div><small>'+difficulty[d.mode].name+'　·　'+ReignCareer.titles[s.rank]+'</small><h3>河西'+seasons[season]+'</h3><p>'+esc(urgent)+'</p></div></div>'+
      '<div class="dm-row dm-order"><strong>呈报次序</strong>'+Object.entries({all:'常例',land:'营建',office:'政务',guard:'边防'}).map(([id,label])=>button('data-d-focus="'+id+'"',label,d.focus===id,'',d.focus===id?'selected':'')).join('')+
      '<span class="dm-fill"></span>'+link('desk','批阅书案')+link('civic','查民生册')+'</div>'+
      '<div class="dm-grid dm-depts">'+orders[d.focus].map(id=>'<button data-d-tab="'+id+'"><i>'+seals[ids.indexOf(id)]+'</i><span><strong>'+names[id]+'</strong><small>'+esc(unit(id).summary(s))+'</small></span><em>›</em></button>').join('')+'</div>'+pulse(s);
  }
  function reports(s){
    const d=s.domains,list=d.reports.slice().reverse(),v=views.report;
    const table=(heads,rows)=>'<table><thead><tr>'+heads.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    const rows=d.events.slice().reverse();
    const value=(n,i)=>{const diff=n-d.start[i];return (diff>0?'+':'')+diff};
    return '<div class="dm-row">'+ui.pick('mode','monthly','月末存量',v.mode!=='orders')+ui.pick('mode','orders','经办簿',v.mode==='orders')+link('ledger','公私账簿')+link('record','任职实录')+'</div>'+
      '<p>自开册起净变动　库银 <b>'+value(s.money,0)+'</b> 两　官粮 <b>'+value(s.grain,1)+'</b> 石　私银 <b>'+value(s.privateMoney,2)+'</b> 两</p>'+
      (v.mode==='orders'?rows.length?table(['日期','分册','经办事项'],rows.map(a=>[Reign.date(a.y,a.t),names[a.k],a.label])):'<p>六曹经办簿尚无政令。</p>':
        list.length?table(['年月','库银','官粮','私银','户数','在岗','学成','民心','守备','灌户'],list.map(a=>[a.year+'年'+a.month+'月',a.money,a.grain,a.private,a.homes,a.jobs,a.school,a.trust,a.guard,a.water])):'<p>推进到月末后会在此留存全县近两年的月报。</p>');
  }
  function guide(s){
    const steps=[
      ['查田与地契','按住 Alt 单击地图查看权属和地价。打开民生册，可按沿线补偿额改拟工程。',link('civic','查地籍')+link('go:mill','往渠首'),s.tenure.history.length>0],
      ['筹钱修渠','在水利页比较改线、经办人和预算。库银够用就盖印，资金紧张时可请拨或分期。',link('water','开水案'),!!s.water.start||!!s.water.totalPaid],
      ['放水回访','点「下一事」到渠首完工，选择分水办法。再查村落和田籍，查看受益的农户。',link('fields','打开田籍')+jump('watershed','查水土'),s.water.status==='settled'],
      ['安顿一户','安排一户田家的副劳力做工或送孩子上学。沿田修渠或改种前先留足口粮。',jump('villages','看田户'),!!s.domains.acts.villages],
      ['兴一业','调粮、磨面、制作面食，等完工再把货交给商队。官粮和运费会入账。',jump('industry','看工场'),!!s.domains.acts.industry],
      ['听讼与授权','查人事、拟令或处理案卷。原先的县衙急案仍需到书案批阅，留意日期。',jump('justice','入公堂')+link('desk','查急报'),!!s.domains.acts.justice],
      ['巡边与交涉','向邻县派人或调粮。亲自指挥时须下完军令或交由将领，才能继续行时。',jump('regions','巡州郡')+jump('border','点军'),!!s.domains.acts.regions||!!s.domains.acts.border],
      ['年终具结','六月底查看预评，补齐失分项。十二月底审核考绩，连续三年失考将被撤职。',link('career','看年考'),s.career.years.length>0]];
    return '<p>按 <b>G</b> 随时回到六曹。下列事项可以任选，第一年建议先办东渠。进度按本局实绩标记。</p><div class="dm-grid">'+steps.map(([title,text,ops,done],i)=>'<div class="dm-card"><h4>'+(done?'✓ ':i+1+'　')+title+'</h4><p>'+text+'</p><div class="dm-row">'+ops+'</div></div>').join('')+'</div>';
  }
  function options(){
    const prefs=ReignSeason.prefs;
    const setting=(k,title,hint,values)=>'<div class="dm-card"><h4>'+title+'</h4><p>'+hint+'</p><div class="dm-row">'+Object.entries(values).map(([v,name])=>button('data-d-pref="'+k+'" data-d-value="'+v+'"',name,false,'',prefs[k]===v?'selected':'')).join('')+'</div></div>';
    return '<div class="dm-grid">'+setting('type','册页字号','调整公文与六曹簿正文大小。',{base:'标准',large:'大字',max:'特大'})+
      setting('motion','动态效果','静景会停下行人、落雪、沙尘和飞行动画。',{on:'随四时',off:'静景'})+
      setting('sound','操作音效','翻卷、盖印和时令变化各有不同声响。',{off:'关闭',soft:'轻声',on:'正常'})+
      setting('scene','四季设色','保留地物和运货标记，可选择全年使用原色。',{on:'春夏秋冬',off:'原色'})+
      '</div><p>拖动画面平移，右键旋转，滚轮缩放。G 六曹　L 民生　H 户籍　F 城防　M 舆图　空格暂停　Esc 合卷。</p><p>书册里可导入、导出存档。难度在赴任前选择，影响钱粮、应灾消耗和预警提前量。</p>'+link('archive','存档与备份');
  }
  function open(to=tab,keep=false){
    const g=game();
    if(!g)return;
    const {s,model,ground}=g;
    if(current!==s){current=s;views={};receipt='';if(!Object.hasOwn(pages,to))to='overview'}
    if(!keep)receipt='';
    if(s.review||s.ending)return show('career');
    if(!s.domains){
      pause();endBuild();
      modal('六曹会办','<p>从今日登记田户家计、渠网、商路、司法人事、州郡和边军。沿用现有钱粮、建筑和旧账。此前未立籍立契的城镇会一同登记。</p><p>启用后请使用全程版或兼容版本继续。可先导出旧档。</p><footer>'+link('export','导出旧档')+button('data-d-enable','启用六曹',false,'','action primary')+'</footer>');return;
    }
    const command=locked(s);
    tab=command?'border':Object.hasOwn(pages,to)?to:'overview';
    const old=keep?folio.querySelector('.dm-page')?.scrollTop:0;
    const focus=keep?document.activeElement:null;
    pause();endBuild();
    views[tab]??={};
    const html=tab==='overview'?overview(s):tab==='report'?reports(s):tab==='guide'?guide(s):tab==='settings'?options():unit(tab).render(s,views[tab],ui,model,ground);
    const head='<div class="dm-head"><strong>六曹会办</strong><span>'+Reign.date(s.year,s.day)+'</span><span>库银 <b>'+s.money+'</b> 两</span><span>官粮 <b>'+s.grain+'</b> 石</span><span class="dm-fill"></span>'+
      (command?'<b>军阵待令</b>':[1,10,30].map(n=>button('data-d-step="'+n+'"',n===1?'过一日':'推进 '+n+' 天',false,'遇急事停下',n===30?'dm-red':'')).join(''))+'</div>';
    const nav='<div class="dm-tabs">'+Object.entries(pages).map(([k,title])=>button('data-d-tab="'+k+'"',title,command&&k!=='border','',tab===k?'selected':'')).join('')+'</div>';
    const note=receipt||s.log.at(-1)?.text||'';
    modal('六曹会办',head+nav+'<div class="dm-page" tabindex="0">'+html+'</div><div class="dm-foot"><span role="status" title="'+esc(note)+'">'+esc(note)+'</span>'+link(command?'archive':'log',command?'留档':'县志 ›')+'</div>',true);
    folio.classList.add('domains');
    const page=folio.querySelector('.dm-page');
    page.scrollTop=old||0;
    if(focus&&focus.tagName!=='BODY'){
      const src=focus.outerHTML;
      Array.from(folio.querySelectorAll('button,select,input')).find(el=>!el.disabled&&el.outerHTML===src)?.focus({preventScroll:true});
    }
  }
  function issue(module,id){
    const s=game().s,last=s.log.at(-1);
    const ok=change(module,id);
    receipt=!ok?'未能执行。请核对职权、钱粮和当前日期。':last!==s.log.at(-1)?s.log.at(-1).text:'已办理。';
    if(ok)ReignSeason.tone('seal');
    open(tab,true);
  }
  folio.addEventListener('change',e=>{
    const k=e.target.dataset.dSelect;
    if(k&&folio.classList.contains('domains')){views[tab][k]=e.target.value;open(tab,true)}
  });
  folio.addEventListener('click',e=>{
    const el=e.target.closest('button');
    if(!el||el.disabled)return;
    const v=el.dataset;
    if('dEnable'in v){tab='overview';issue('domains','open:normal');return}
    if(v.dLink){dispatch(v.dLink);return}
    if(!folio.classList.contains('domains'))return;
    if(v.dTab)open(v.dTab);
    else if(v.dFocus)issue('domains','focus:'+v.dFocus);
    else if(v.dAct)issue(tab,v.dAct);
    else if(v.dGo)fly(['实地察看',...v.dGo.split(',').map(Number),15,.28,.9]);
    else if(v.dKey){views[tab][v.dKey]=v.dValue;receipt='';open(tab,true)}
    else if(v.dPref){ReignSeason.set(v.dPref,v.dValue);open(tab,true)}
    else if(v.dStep){
      const s=game().s,turn=s.turn,prev=s.log.at(-1);
      folio.close();advance(Number(v.dStep));
      if(!folio.open&&!s.review&&!s.ending){
        receipt='已过 '+(s.turn-turn)+' 天。'+(prev!==s.log.at(-1)?s.log.at(-1).text:'');
        open(tab,true);
      }
    }
  });
  return {open,reset:()=>{tab='overview';views={};receipt=''}};
}
