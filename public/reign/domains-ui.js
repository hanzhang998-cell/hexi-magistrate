'use strict';
// 页签和选中行只留在本地视图中。政令和时钟走与地图相同的入口。
function domainsDesk({game,modal,folio,pause,endBuild,fly,change,advance,show,dispatch,task,notice}){
  const {names,ids,unit,difficulty,locked}=ReignDomains;
  const pages={overview:'总览',...names,society:'世情',report:'月报',guide:'指引',settings:'设置'};
  const seals=['户','水','市','法','州','兵'];
  let tab='overview',views={},current,receipt='';
  const esc=text=>String(text??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[k]);
  const button=(attr,label,disabled=false,title='',cl='')=>'<button '+attr+' class="'+cl+'" title="'+esc(title)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
  const jump=(to,label,house)=>button('data-d-tab="'+to+'"'+(house?' data-house="'+Number(house)+'"':''),label);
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
    const d=s.domains,season=Math.floor((s.day-1)/90);
    const [id,title,desc]=task();
    const urgent=id==='log'?desc:id==='desk'?title+' · 请至书案':title+' · '+desc;
    return '<div class="dm-landscape">'+ReignSeason.scroll(season)+'<div><small>'+difficulty[d.mode].name+'　·　'+ReignCareer.titles[s.rank]+'</small><h3>河西'+seasons[season]+'</h3><p>'+esc(urgent)+'</p></div></div>'+
      '<div class="dm-row dm-order"><strong>呈报次序</strong>'+Object.entries({all:'常例',land:'营建',office:'政务',guard:'边防'}).map(([id,label])=>button('data-d-focus="'+id+'"',label,d.focus===id,'',d.focus===id?'selected':'')).join('')+
      '<span class="dm-fill"></span>'+jump('society',s.society?.crisis?'世情 · '+ReignSociety.stage(s):'世情簿')+link('desk','批阅书案')+link('civic','查民生册')+'</div>'+
      '<div class="dm-grid dm-depts">'+orders[d.focus].map(id=>'<button data-d-tab="'+id+'"><i>'+seals[ids.indexOf(id)]+'</i><span><strong>'+names[id]+'</strong><small>'+esc(unit(id).summary(s))+'</small></span><em>›</em></button>').join('')+'</div>'+pulse(s);
  }
  function reports(s){
    const d=s.domains,list=d.reports.slice().reverse(),v=views.report;
    const table=(heads,rows)=>'<table><thead><tr>'+heads.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    const rows=d.events.slice().reverse();
    const value=(n,i)=>{const diff=n-d.start[i];return (diff>0?'+':'')+diff};
    return '<div class="dm-row">'+ui.pick('mode','monthly','月末存量',v.mode!=='orders')+ui.pick('mode','orders','经办簿',v.mode==='orders')+link('ledger','公私账簿')+link('record','任职实录')+link('economy','市易调粮')+'</div>'+
      '<p>自开册起净变动　库银 <b>'+value(s.money,0)+'</b> 两　官粮 <b>'+value(s.grain,1)+'</b> 石　私银 <b>'+value(s.privateMoney,2)+'</b> 两</p>'+
      (v.mode==='orders'?rows.length?table(['日期','分册','经办事项'],rows.map(a=>[Reign.date(a.y,a.t),a.k==='society'?'世情':names[a.k],a.label])):'<p>六曹经办簿尚无政令。</p>':
        list.length?table(['年月','库银','官粮','私银','户数','在岗','学成','民心','守备','灌户'],list.map(a=>[a.year+'年'+a.month+'月',a.money,a.grain,a.private,a.homes,a.jobs,a.school,a.trust,a.guard,a.water])):'<p>推进到月末后会在此留存全县近两年的月报。</p>');
  }
  function guide(s){
    const [id,title,desc]=task(),w=s.water,mid=s.career.term.mid;
    const action={water:'开水案',desk:'批公文',career:'看考册',fields:'查田籍','domains:report':'查月报','domains:watershed':'查水土',log:'翻阅县志'}[id]||'开卷';
    const water={
      draft:'先看工期与钱粮，再选「盖印开工」。银两不足可改拟分期，或转去筹款。',
      building:'回地图点「下一事」。遇别的急报会先停，办完接着推进。分期修渠还需续拨尾款。',
      balance:'半程已通，需续拨 '+w.balance+' 两。查尾款和筹款办法，再等工竣。',
      divide:'工程已完。比较分水方案，磨坊多缴税，沿渠农户就少得水。',
      settled:'今日 '+s.irrigated+' 户得水。查田籍看各户口粮，查水土看闸令、汲井和支渠。'
    }[w.status];
    const panel=(title,status,text,buttons)=>'<section class="dm-card"><h4>'+title+'<small>'+esc(status)+'</small></h4><p>'+text+'</p><div class="dm-row">'+buttons+'</div></section>';
    const urgent=s.petitions.length||['draft','divide','balance'].includes(w.status);
    return '<div class="dm-today"><div><h3>今日案头　'+esc(title)+'</h3><p>'+esc(desc)+'</p></div><div class="dm-row">'+
      button('data-d-link="'+id+'"',action,false,'','dm-red')+(urgent?'':link('next','下一事 ›'))+'</div></div>'+
      '<p class="dm-guide-keys"><b>Esc</b> 合卷回地图　<b>G</b> 重开六曹　<b>空格</b> 行时或暂停　<b>下一事</b> 快进，遇公文、预警或要事停下。</p>'+
      '<div class="dm-grid dm-guide">'+
      panel('修东渠',{draft:'待拟令',building:'施工中',balance:'待续款',divide:'待分水',settled:'已分水'}[w.status],water,link('water','水利')+link('go:mill','往渠首')+link('fields','田籍'))+
      panel('阅公文',s.petitions.length?'待批 '+s.petitions.length+' 件':'已结 '+s.handled+' 件','急报标明期限。合卷后可从「书案」回到原案。若想让属官代办新案，到官署委派。',link('desk','书案')+link('office','官署'))+
      panel('看钱粮',s.domains.reports.length?'已存月报 '+s.domains.reports.length+' 份':'月末出报','每月三十日结账，余银和存粮看月报。缺粮可去市易调运。汛前加堤、疫时巡诊都在水土灾荒。',jump('report','月报')+link('economy','市易')+jump('watershed','水土灾荒'))+
      panel('迎年考',mid?'年中预评 '+mid.court+' 分':'六月底预评','十二月三十日评定，朝廷考绩满 60 分及格。先看仕途中的考目和短板，连续三年失考将被撤职。',link('career','仕途')+link('archive','留存进度'))+
      '</div><details class="dm-extra"><summary>县务有暇，可选办田契、家计、商路、司法、交涉和边防</summary><div class="dm-grid dm-guide">'+
      panel('田契与家计','地图上按住 Alt 单击查契','查权属、地价和补偿。到城乡家计安排田户副业或送孩子上学。',link('civic','查地籍')+jump('villages','看田户'))+
      panel('产业与司法','分曹办理','调粮、磨面，等货齐再交商队。公堂可查证审案，县衙急报仍归书案。',jump('industry','看工场')+jump('justice','入公堂'))+
      panel('州郡与边防','亲临军阵时暂停县务','向邻县派人、调粮。亲自指挥时须下完军令或交由将领，才能继续行时。',jump('regions','巡州郡')+jump('border','点军'))+
      '</div></details>';
  }
  function options(){
    const prefs=ReignSeason.prefs;
    const setting=(k,title,hint,values)=>'<div class="dm-card"><h4>'+title+'</h4><p>'+hint+'</p><div class="dm-row">'+Object.entries(values).map(([v,name])=>button('data-d-pref="'+k+'" data-d-value="'+v+'"',name,false,'',prefs[k]===v?'selected':'')).join('')+'</div></div>';
    return '<div class="dm-grid">'+setting('type','册页字号','调整公文与六曹簿正文大小。',{base:'标准',large:'大字',max:'特大'})+
      setting('motion','动态效果','静景会停下行人、落雪、沙尘和飞行动画。',{on:'随四时',off:'静景'})+
      setting('sound','操作音效','翻卷、盖印和时令变化各有不同声响。',{off:'关闭',soft:'轻声',on:'正常'})+
      setting('scene','四季设色','保留地物和运货标记，可选择全年使用原色。',{on:'春夏秋冬',off:'原色'})+
      '</div><p>拖动画面平移，右键旋转，滚轮缩放。G 六曹　J 世情　L 民生　H 户籍　F 城防　M 舆图　空格暂停　Esc 合卷。</p><p>书册里可导入、导出存档。难度在赴任前选择，影响钱粮、应灾消耗和预警提前量。</p>'+link('archive','存档与备份');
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
    if(tab==='report'&&!keep)views.report.mode='monthly';
    const html=tab==='overview'?overview(s):tab==='report'?reports(s):tab==='guide'?guide(s):tab==='settings'?options():tab==='society'?societyPage(s,views.society,ui):unit(tab).render(s,views[tab],ui,model,ground);
    const head='<div class="dm-head"><strong>六曹会办</strong><span>'+Reign.date(s.year,s.day)+'</span><span>库银 <b>'+s.money+'</b> 两</span><span>官粮 <b>'+s.grain+'</b> 石</span><span class="dm-fill"></span>'+
      (command?'<b>军阵待令</b>':[1,10,30].map(n=>button('data-d-step="'+n+'"',n===1?'过一日':'推进 '+n+' 天',false,'遇急事停下',n===30?'dm-red':'')).join(''))+'</div>';
    const nav='<div class="dm-tabs">'+Object.entries(pages).map(([k,title])=>button('data-d-tab="'+k+'"',title,command&&k!=='border','',tab===k?'selected':'')).join('')+'</div>';
    const note=receipt||notice();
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
    if(ok&&module==='society'&&id==='open')views.society={};
    open(tab,true);
  }
  folio.addEventListener('change',e=>{
    const k=e.target.dataset.dSelect;
    if(k&&folio.classList.contains('domains')){(tab==='society'?societyView(views[tab]):views[tab])[k]=e.target.value;open(tab,true)}
  });
  folio.addEventListener('click',e=>{
    const el=e.target.closest('button');
    if(!el||el.disabled)return;
    const v=el.dataset;
    if('dEnable'in v){tab='overview';issue('domains','open:normal');return}
    if(v.dLink){dispatch(v.dLink);return}
    if(!folio.classList.contains('domains'))return;
    if(v.dTab){
      if(v.dTab==='justice'&&v.caseId)views.justice={tab:'cases',case:v.caseId};
      if(v.dTab==='society'&&v.kinId)views.society={section:'kin',kin:{house:v.kinId}};
      if(v.dTab==='villages'&&v.house)views.villages={house:v.house};
      if(v.dTab==='society'&&!v.kinId)return society();
      open(v.dTab);
    }
    else if(v.dFocus)issue('domains','focus:'+v.dFocus);
    else if(v.dAct)issue(tab,v.dAct);
    else if(v.dGo)fly(['实地察看',...v.dGo.split(',').map(Number),15,.28,.9]);
    else if(v.dKey){
      const view=tab==='society'&&v.dKey!=='section'?societyView(views[tab]):views[tab];
      view[v.dKey]=v.dValue;receipt='';open(tab,v.dKey!=='section');
    }
    else if(v.dPref){ReignSeason.set(v.dPref,v.dValue);open(tab,true)}
    else if(v.dStep){
      const s=game().s,turn=s.turn,prev=s.log.at(-1);
      folio.close();advance(Number(v.dStep));
      if(!folio.open&&!s.review&&!s.ending){
        const days=s.turn-turn;
        receipt='已过 '+days+' 天'+(days<Number(v.dStep)?'，遇事暂停。':'。')+(prev!==s.log.at(-1)?notice():'');
        open(tab,true);
      }
    }
  });
  function society(){
    if(game()?.s.society?.crisis&&views.society)views.society.section='pulse';
    open('society');
  }
  function town(id){
    if(current!==game().s){current=game().s;views={}}
    views.society={section:'town',town:{house:id}};
    open('society');
  }
  function villages(id){
    if(current!==game().s){current=game().s;views={}}
    views.villages={house:id};
    open('villages');
  }
  return {open,society,town,villages,reset:()=>{tab='overview';views={};receipt=''}};
}
