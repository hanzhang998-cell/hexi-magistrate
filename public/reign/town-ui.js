'use strict';
// 浏览位置只存在六曹视图中。与户籍、就业、教育互查时始终传户号。
function townPage(s,v,ui){
  const {esc,pick,act}=ui,t=s.society.town;
  const line=html=>'<div class="dm-row">'+html+'</div>';
  const card=(title,body)=>'<section class="dm-card"><h3>'+title+'</h3>'+body+'</section>';
  const note=text=>'<p class="dm-note">'+esc(text)+'</p>';
  if(!t)return card('城镇续谱 · '+s.living.people.length+' 户',
    '<p>按今日户籍立谱。住址、家银、雇契和修课进度照旧，往月不追算。每月收租后，住户按家计与志向安排下月的差事和课业。</p>'+
    note('此后须用能读取城镇家谱的版本继续。可先备份当前存档。')+
    line('<button data-d-link="export">先导出存档</button>'+act('open','开城镇家谱')));
  const K=SocietyTownKin,A=SocietyTownChoices,E=ReignEducation,J=ReignEmployment;
  const n=(s.year-1)*12+Math.ceil(s.day/30),people=s.living.people;
  const stats=t.choices,monthly=stats.last;
  const cash=f=>Number(f).toFixed(2)+' 两',fen=x=>cash(x/100);
  const date=m=>Math.ceil(m/12)+'年'+((m-1)%12+1)+'月';
  const address=k=>k==='old'?'老坊':k==='waiting'?'待安置':'宅院（'+k+'）';
  const item=(label,val)=>'<div><span>'+label+'</span><strong>'+esc(val)+'</strong></div>';
  const figures='<div class="tw-pulse">'+item('城镇在籍',people.length+' 户 · '+t.population+' 人')+
    item('婚入 / 添丁',t.marriages+' / '+t.births+' 人')+item('故去 / 承业',t.deaths+' 人 / '+t.successions+' 户次')+
    item('迁入 / 迁出',t.arrivals+' / '+t.departures+' 人')+'</div>';
  const policy=line('<b>全城自择</b>'+Object.entries(A.policies).map(([id,name])=>act('policy:'+id,name,id===stats.policy)).join('')+
    '<span class="dm-note">上月签工 '+(monthly.hire+monthly.swap)+' 户 · 学艺 '+monthly.train+' 户 · 读书 '+monthly.book+' 人 · 拜师 '+monthly.craft+' 人</span>');
  const filters={all:'全城',recent:'上月有变动',match:'可婚配',heir:'已承业',study:'在学',poor:'家银不足一两',hold:'已暂缓',away:'待安置'};
  const filter=Object.hasOwn(filters,v.filter)?v.filter:'all';
  const rows=people.filter(p=>{
    const h=t.rows[p.id];
    if(filter==='recent')return h.choice?.kind;
    if(filter==='match'){const q=K.proposal(s,p.id);return q&&!q.reason}
    if(filter==='heir')return h.inheritance.length;
    if(filter==='study')return E.child(s,p).school;
    if(filter==='poor')return p.money<1;
    if(filter==='hold')return h.choice?.hold;
    if(filter==='away')return p.address==='waiting';
    return true;
  });
  const previous=Number(v.house),p=rows.find(r=>r.id===previous)||rows[0];
  const options=rows.map(u=>'<option value="'+u.id+'" '+(p===u?'selected':'')+'>第 '+u.id+' 户　'+esc(u.name)+' · '+esc(u.job)+' · '+address(u.address)+'</option>');
  const select='<select data-d-select="filter" aria-label="城镇筛选">'+Object.entries(filters).map(([k,label])=>
    '<option value="'+k+'" '+(filter===k?'selected':'')+'>'+label+'</option>').join('')+'</select>';
  const index=rows.indexOf(p);
  const latest=people.filter(u=>t.rows[u.id].inheritance.length)
    .sort((a,b)=>t.rows[b.id].inheritance.at(-1).turn-t.rows[a.id].inheritance.at(-1).turn)[0];
  const next=(shift,title)=>pick('house',rows[(index+shift+rows.length)%rows.length].id,title,false);
  const nav=line(select+'<b>'+rows.length+' 户</b>'+(p?'<select data-d-select="house" aria-label="城镇户号">'+options.join('')+'</select>'+
    next(-1,'上一户')+next(1,'下一户'):'')+(latest?'<button data-d-link="town:'+latest.id+'">最近承业</button>':''));
  const head=figures+policy+nav;
  if(!p)return head+card('本栏暂无住户',line(pick('filter','all','返回全城',false)));
  const h=t.rows[p.id],c=E.child(s,p),w=s.employment.workers[p.id],job=J.job(s,p),school=s.education.schools.find(u=>u.key===c.school);
  const choice=h.choice||A.detail(s,p.id),home=s.living.houses.find(u=>u.x+','+u.z===p.address);
  const link=(id,title)=>'<button data-d-link="'+id+':'+p.id+'">'+title+' ›</button>';
  const hint=t.archive[previous]?'第 '+previous+' 户已举家迁出。已改看第 '+p.id+' 户。':'';
  const book=card('第 '+p.id+' 户 · '+esc(p.name)+'家　<small>'+address(p.address)+'</small>',
    '<div class="tw-accounts">'+item('现银',cash(p.money))+item('预计月工钱',fen(J.wage(s,p)))+
    item('日用税粮 / 月',fen(ReignHomes.expense(s)))+item('月租',cash(home?.rent||0))+'</div>'+
    note(p.job+' · '+(job?job.name+'，步行 '+w.distance+' 步':'街坊散工')+'。'+c.name+' '+E.age(s,p)+' 岁，'+
      (c.qualification||school?.name||'未在学')+'。本户学成加薪 '+fen(E.bonus(s,p))+' 已计入工钱，修课费用另扣。')+
    line(act((choice.hold?'release:':'hold:')+p.id,choice.hold?'恢复本户自择':'暂缓本户自择')+link('household','查户籍')+link('worker','就业')+link('pupil','教育')+(home?ui.locate(home.x,home.z,'看住处') :'')));
  const plans=card('下月生计 · '+esc(choice.action||'待合议'),
    '<p>'+esc(choice.reason||'月末结算租金后，再决定下月的差事与课业。')+'</p>'+
    (choice.work?note('差事　'+choice.work):'')+(choice.study?note('学业　'+choice.study):'')+
    (choice.manual?'<b>手办 · '+esc(choice.manual)+'</b>':'')+
    note('暂缓时保留手办安排。亲办解约后不再自动签工，直到恢复自择或重新手签。原有雇契、在读课业及县署委招照常办理。'));
  const proposal=K.proposal(s,p.id),names=id=>h.people[id-1]?.name;
  const pedigree=h.people.map(m=>{
    const age=Math.max(0,Math.floor(((m.died||n)-m.born)/12));
    const role=m.died?'故':m.id===h.head?'户主':m.id===h.pupil?'课籍':age<18?'幼辈':'家人';
    const parent=h.people[m.parent-1];
    const ties=[parent?'亲长 '+parent.name+(parent.mate?'、'+names(parent.mate):''):'',m.mate?'配偶 '+names(m.mate):''].filter(Boolean);
    return '<tr class="'+(m.died?'tw-gone':m.id===h.head?'tw-head':'')+'"><td>'+m.gen+' 世</td><td><b>'+esc(m.name)+'</b> · '+role+
      '</td><td>'+age+' 岁 · '+esc(m.trait)+'</td><td>'+ties.map(esc).join('<br>')+'</td><td>'+
      esc(m.died?date(m.died)+'殁':m.qualification||(m.id===h.pupil&&c.school?'在学':'在籍'))+'</td></tr>';
  }).join('');
  const family=card('城镇家谱 · '+h.people.filter(m=>!m.died).length+' 人同户',
    (h.inheritance.length?note('最近承业　'+names(h.inheritance.at(-1).from)+' → '+p.name+' · '+date(h.inheritance.at(-1).n)): '')+
    (proposal?line(act('match:'+p.id,'登记婚书 · '+esc(proposal.name)+(proposal.cost?' 支 '+fen(proposal.cost):' 免礼'),!!proposal.reason,proposal.reason))+
      (proposal.reason?note(proposal.reason):''):note('成年可议婚，婚入后同户共财。'))+
    '<div class="tw-tree"><table><thead><tr><th>世次</th><th>姓名与分工</th><th>年岁与性情</th><th>亲属</th><th>生卒与课业</th></tr></thead><tbody>'+pedigree+'</tbody></table></div>');
  const heirs=h.inheritance.slice().reverse().map(a=>note(date(a.n)+'　'+names(a.from)+' → '+names(a.to)+'。承银 '+cash(a.money)+'，'+address(a.address)+'，'+a.job+'。')).join('');
  const history=card('承业与家事',heirs+h.events.map(note).join('')||note('立谱后会记下婚育、交割与工学变动。'));
  return head+(hint?note(hint):'')+'<div class="dm-grid tw-grid"><div>'+book+plans+'</div><div>'+family+history+'</div></div>';
}
