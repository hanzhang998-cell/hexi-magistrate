'use strict';
// 子页的选项互相隔离，浏览、切页和筛选不写入存档。
function societyView(v){
  return v[v.section||'pulse']??={};
}
function societyPage(s,v,ui){
  const d=s.society,{esc,pick,act}=ui,R=ReignSociety;
  if(!d)return '<section class="dm-today"><div><h3>世情簿 · 续录旧任</h3><p>依今日田户和官署立册。每月三十日结算家计、乡约与仕途，之前的月份维持旧账。开启后须用世情版或兼容版本读档。</p></div><div class="dm-row"><button data-d-link="export">先导出旧档</button>'+act('open','开世情簿')+'</div></section>';
  const books={kin:'田户家族',town:'城镇家谱',trade:R.books.trade,court:R.books.court};
  const sections={pulse:'民情总览',...books,history:'县史'};
  const tab=v.section||'pulse',sub=societyView(v);
  const nav='<div class="sc-nav">'+Object.entries(sections).map(([id,name])=>pick('section',id,name+(id==='pulse'&&d.crisis?' · 急':''),id===tab)).join('')+
    '<span class="dm-fill"></span><small>开册 '+d.months+' 个月　·　每月三十日合账</small></div>';
  const modules={kin:SocietyKin,town:{render:townPage,summary:()=>d.town?
    s.living.people.length+' 户 · '+d.town.population+' 人 · 承业 '+d.town.successions+' 户次':'沿用原住户与学籍，今日开册'},trade:SocietyTrade,court:SocietyCourt};
  const mod=modules[tab];
  const child={...ui,jump:(to,label)=>ui.jump(to,label,tab==='kin'&&to==='villages'?sub.house:0),act:(id,...args)=>act(tab+':'+id,...args)};
  function history(){
    const names={county:'县事',...books};
    const rows=d.events.slice().reverse().filter(e=>!sub.kind||sub.kind==='all'||e.kind===sub.kind);
    return '<section class="dm-card"><h3>历年封册</h3>'+
      (d.years.length?'<table><thead><tr><th>年末</th><th>田籍人口</th><th>城镇人口</th><th>粮价</th><th>贫富差距</th><th>民心</th><th>治安</th><th>压力</th><th>盗案 / 民变 / 办结</th></tr></thead><tbody>'+
      d.years.slice().reverse().map(y=>'<tr>'+[y.year+' 年',y.population+' 人',y.urban==null?'未立谱':y.urban+' 人',y.price+' 两',y.gap,y.trust,y.order,y.pressure,y.crimes+' / '+y.riots+' / '+y.resolved].map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
      '<p class="dm-note">案数、民变与办结呈诉均自开册累计。年末封存后不随新任命改动。</p>':'<p>本年十二月三十日封册，保存田籍人口、粮价、差距和民情。往日纪事见下方。</p>')+'</section>'+
      '<div class="dm-row"><b>近 144 条纪事</b>'+Object.entries({all:'全部',...names}).map(([k,n])=>pick('kind',k,n,(sub.kind||'all')===k)).join('')+'</div>'+
      (rows.map(e=>'<div class="sc-event"><time>'+Reign.date(e.year,e.day)+'</time><b>'+names[e.kind]+'</b><span>'+esc(e.text)+'</span></div>').join('')||'<p>本栏尚无记载。</p>');
  }
  function gauge(title,value,hint,alert=false){
    return '<div><span>'+title+'</span><strong'+(alert?' class="dm-warn"':'')+'>'+value+'</strong><small>'+hint+'</small></div>';
  }
  function petition(){
    const c=d.crisis;
    if(!c)return '';
    const opts=R.choices(s).map(p=>{
      const cost=[p.money?p.money+' 两':'',p.grain?p.grain+' 石':'',p.influence?'人脉 −1':''].filter(Boolean).join('、');
      return '<div>'+act(p.command,p.name+(cost?' · '+cost:''),p.disabled,p.hint)+'<p class="dm-note">'+p.hint+'</p></div>';
    }).join('');
    return '<section class="dm-card sc-petition"><h3>第 '+c.id+' 呈 · '+R.stage(s)+'　'+esc(c.place)+'</h3>'+
      '<p>缘由为'+c.reason+'。<b class="dm-warn">'+R.remaining(s)+'</b>，'+
      ['','逾期不解可能聚众罢市。','积怨深重则转为民变。','再拖延将损失官粮与考功。'][c.level]+
      ' 罢市、民变期间每石目标粮价分别上浮 18、34 分。</p><div class="sc-opts">'+opts+'</div><div class="dm-row">呈诉田户'+
      c.ids.map(id=>'<button data-d-tab="society" data-kin-id="'+id+'">'+id+' · '+esc(s.families[id-1].name)+'</button>').join('')+'</div></section>';
  }
  function crime(){
    if(!d.crime)return '<p>尚无转运失银。治安不高于 48 或压力达到 58 时，月末可能发生库银失窃。</p>';
    const c=s.justice.cases[d.crime-1];
    const verdict={open:'待查',assigned:'交办',referred:'上呈',guilty:'坐实',innocent:'驳回'};
    return '<p>'+esc(c.clue.place)+'转运失银 '+c.clue.silver+' 两，已追回 '+c.collected+' 两。'+
      (c.collected?'此笔已回库。':'先勘验物证，再定案追缴。')+'</p><button data-d-tab="justice" data-case-id="'+c.id+'">查第 '+c.id+' 案 · '+verdict[c.status]+' ›</button>';
  }
  function trend(){
    // 两条线共用 0 至 100 的刻度，悬停可核对逐月实数。
    const points=d.history,labels=['民情压力','治安'];
    if(points.length<2)return '<p class="dm-note">积累两份月末记录后，在此对照民情压力与治安。</p>';
    const line=(k,i)=>{
      const pts=points.map((e,j)=>[8+j*410/(points.length-1),105-e[k]]);
      return '<g stroke="'+(i?'#286258':'#9b422b')+'"><polyline fill="none" stroke-width="2" points="'+pts.join(' ')+'"/>'+
        pts.map(([x,y],j)=>'<circle fill="#fff3d4" r="3.5" stroke-width="2" cx="'+x+'" cy="'+y+'"><title>'+Reign.date(points[j].year,points[j].day)+' '+labels[i]+' '+points[j][k]+'</title></circle>').join('')+'</g>';
    };
    return '<div class="sc-curve"><span>近 '+points.length+' 月　<b>民情压力</b> / <em>治安</em></span><svg role="img" aria-label="民情压力与治安月末走势" viewBox="0 0 426 112"><path d="M8 5h410M8 55h410M8 105h410" stroke="#b0956966"/>'+line('pressure',0)+line('order',1)+'</svg></div>';
  }
  function pulse(){
    const r=R.assess(s),k=d.kin,t=d.trade;
    return '<div class="sc-panel">'+
      (d.town?gauge('全县在籍',k.population+d.town.population+' 人',s.homes+' 户 · 城镇 '+d.town.population+' 人')+
      gauge('田籍人口',k.population+' 人',k.rows.length+' 户'):gauge('田籍人口',k.population+' 人',k.rows.length+' 户 · 城镇尚未开册'))+
      gauge('本地粮价',s.price.toFixed(2)+' 两','每石 · 贫困田户 '+t.poor+' 户')+
      gauge('贫富差距',t.gap+' / 100','田户净产基尼系数 × 100')+
      gauge('吏治风险',SocietyCourt.risk(s)+' / 100','任用、审案与私荐')+
      gauge('民情压力',d.pressure+' / 100',d.crisis?R.stage(s):'月末 36 起可呈诉',d.pressure>=36)+'</div>'+
      petition()+'<div class="dm-grid"><section class="dm-card"><h3>乡里风声</h3>'+
      '<p>当前诱因合计 '+r.score+'，每月按旧压力四成、当前诱因六成合计。'+(d.calmUntil>s.turn?'尚有 '+(d.calmUntil-s.turn)+' 日安抚期。':'')+'</p>'+
      '<div class="sc-factors">'+r.reasons.filter(a=>a.value).map(a=>'<span>'+a.name+' <b>'+(a.value>0?'+':'')+a.value+'</b></span>').join('')+'</div>'+
      '<table><thead><tr><th>当地田籍</th><th>在籍</th><th>断粮</th><th>避灾</th></tr></thead><tbody>'+
      r.places.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+p.ids.length+'</td><td>'+p.hungry+'</td><td>'+p.away+'</td></tr>').join('')+
      '</tbody></table><div class="dm-row">'+ui.jump('watershed','水土赈济')+ui.jump('villages','查看家计')+'</div></section>'+
      '<section class="dm-card"><h3>县库盗案 · '+d.crimes+' 宗</h3>'+crime()+trend()+'<p>累计 '+d.serial+' 次呈诉，亲办 '+d.resolved+' 次，民变 '+d.riots+' 次。</p></section></div>'+
      '<div class="sc-books">'+Object.entries(books).map(([id,name])=>'<button data-d-key="section" data-d-value="'+id+'"><b>'+name+' ›</b><span>'+esc(modules[id].summary(s))+'</span></button>').join('')+'</div>';
  }
  return '<div class="sc-book">'+nav+(mod?mod.render(s,sub,child):tab==='history'?history():pulse())+'</div>';
}
