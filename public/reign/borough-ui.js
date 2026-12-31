'use strict';
// 户籍、房契和民间营造共用一册。界面只送政令，金额、户号与施工规则均由引擎复核。
function boroughDesk({game,modal,folio,fly,cam,change,advance,beginBuild,endBuild,plan,pause,fields,civic}){
  const B=ReignBorough,H=ReignHomes,P=ReignPrivate;
  const $=q=>folio.querySelector(q);
  const tabs={homes:'宅院',people:'居民',migration:'迁徙',works:'民间营造'};
  const rate={low:'减租',normal:'常租',high:'增租'};
  const policies={balanced:'商住兼顾',house:'民居优先',shop:'商铺优先',stop:'暂停民建'};
  const loc=v=>B.coord(v.x,v.z);
  const pair=v=>v.x+':'+v.z;
  const key=v=>v.x+','+v.z;
  const day=v=>Reign.date(v.year,v.day);
  const address=a=>({old:'老坊',waiting:'待安置',outside:'外县'})[a]||B.coord(...a.split(',').map(Number));
  const type=h=>B.levels[h.level].name;
  const privateTitle=l=>l.owner+' · '+CountyBuild.tools[l.tool].name;
  let current,selected,person,tab,preview,tip='',filter='',query='',pins,plot,zone;
  const button=(cmd,text,style='',disabled=false)=>'<button class="bh-btn '+style+'" data-bh="'+cmd+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
  const action=(cmd,text,disabled=false)=>button(cmd,text,'bh-primary',disabled);
  const row=(title,value)=>'<div class="bh-row"><span>'+title+'</span><strong>'+value+'</strong></div>';
  const section=(title,content,side='')=>'<div class="bh-section"><h3>'+title+side+'</h3>'+content+'</div>';
  const line=content=>'<div class="bh-line">'+content+'</div>';
  const caption=value=>'<p class="bh-note">'+value+'</p>';
  const note=value=>'<p class="bh-warn">'+value+'</p>';
  const list=(content,extra='')=>'<div class="bh-list '+extra+'">'+content+'</div>';
  const split=(a,b)=>'<div class="bh-grid"><div>'+a+'</div><div>'+b+'</div></div>';
  const option=(cmd,title,info,active)=>'<button class="bh-option" aria-pressed="'+!!active+'" data-bh="'+cmd+'"><strong>'+title+'</strong><span>'+info+'</span></button>';
  const stamp=t=>'<em class="bh-stamp">'+t+'</em>';
  const choices=(values,command,value)=>line(Object.entries(values).map(([k,v])=>button(command+':'+k,v,k===value?'bh-on':'',k===value)).join(''));
  const visit=v=>button('visit:'+pair(v),'实地察看 ↗');
  const picture=(tool,level=1,occupied=1,privateLot=false)=>'<canvas data-model="'+tool+'" data-level="'+level+'" data-occupied="'+occupied+'" data-owner="'+Number(privateLot)+'" aria-label="建筑式样"></canvas>';
  const decorate=()=>{
    for(const c of folio.querySelectorAll('[data-model]')){
      const d=c.dataset;
      preview??=countyPortraits();
      preview(c,d.model,{level:+d.level,occupied:+d.occupied,private:!!+d.owner});
    }
  };
  function occupant(p){
    return option('person:'+p.id,p.name+'　'+p.job,'第 '+p.id+' 户　'+address(p.address),p.id===person&&tab==='people');
  }
  function homes(s){
    const l=s.living,all=l.houses;
    let h=all.find(v=>key(v)===selected)||all[0];
    if(!h)return split(
      section('立坊安民',picture('house',1,0)+caption('县内尚无新宅。自建第一座民居，或等民间筹资。')+
      line(action('build','选址建宅 · 45 两')+button('tab:works','看民间选址'))),
      section('在册居所',row('田籍住户',s.families.length+' 户')+row('老坊居民',l.old-s.families.length+' 户')+
        row('待安置',l.waiting.length+' 户')+caption('原住户沿用县内老坊和村落。在新宅落成后，住户会考虑工钱、月租、邻里与路程，自行搬迁。'))+
      section('改建次序',caption('灰瓦民居 8 户 → 合院 12 户 → 楼院 18 户。近两株原生胡杨可额外容纳 2 户。')));
    selected=key(h);
    const left=section('宅院簿　'+all.length+' 座',list(all.map(v=>option('home:'+pair(v),
      (v.private?'民':'官')+' · '+type(v)+'　'+v.ids.length+' / '+v.capacity+' 户',
      loc(v)+(v.shade?'　林荫':'')+(v.ids.length===0?'　空宅':''),v===h)).join(''),'bh-houses')+
      line(button('build','另建民居')+button('tab:migration','议租与招徕')));
    const work=s.borough.project,project=work&&key(work)===key(h)?work:null;
    const q=B.upgrade(s,h),addr=pair(h),settle='settle:'+addr;
    const missing=H.reason(s,settle);
    const card='<div class="bh-card">'+picture('house',h.level,h.ids.length,h.private)+'<div>'+
      row('入住',h.ids.length+' / '+h.capacity+' 户')+row('每户月租',h.rent.toFixed(2)+' 两')+
      row('上月实收',h.paid.toFixed(2)+' 两')+row('业主',h.owner)+'</div></div>';
    const commands=visit(h)+(s.tenure?button('deed:'+addr,'地契'):'')+(h.private?button('buy:'+addr,'议价收购'):button('erase:'+addr,'议拆', '',!!project));
    const status=h.road?'临路':'离街';
    const info=caption([status,h.shade?'林荫增容 2 户':'',h.services?'周边有 '+h.services+' 种便民设施':'',
      h.jobs.length?'附近可做工　'+h.jobs.join('、'):'附近工作机会少'].filter(Boolean).join('　·　'));
    const upgrade=project?note('正在改建'+B.levels[project.level].name+'，还需 '+(project.finish-s.turn+1)+' 日。'):
      q&&!h.private?caption('改建'+q.name+'增容 '+(q.capacity-B.levels[h.level].capacity)+' 户，月租每户增加 0.08 两。'+(q.reason?' '+q.reason+'。':'')):'';
    const control=line(button(settle,'安置一户','',!!missing)+(project?action('advance','推进工期'):
      q&&!h.private?action('upgrade:'+addr,'改建'+q.name+' · '+q.cost+' 两',!!q.reason):'')+commands);
    const residents=h.ids.map(id=>l.people.find(p=>p.id===id));
    const room='<div class="bh-tenants">'+residents.map(p=>button('person:'+p.id,p.name+' · '+p.job)).join('')+'</div>';
    const last=h.last?caption('最近迁离　'+day(h.last)+'　'+h.last.name+' → '+address(h.last.to)+'　'+h.last.reason):'';
    const right=section(type(h)+'　'+loc(h),card+info+upgrade+control+(missing&&h.ids.length<h.capacity?note(missing):''),
      stamp(h.private?'民产':'官产'))+section('院内住户',room+(!residents.length?caption('暂无人入住。'):'')+last);
    return '<div class="bh-home">'+split(left,right)+'</div>';
  }
  function matching(l){
    return l.people.filter(p=>(!filter||p.address===filter||filter==='housed'&&p.address.includes(','))&&
      (!query||[p.id,p.name,p.job].some(v=>String(v).includes(query))));
  }
  function people(s){
    const l=s.living,rows=matching(l);
    const p=rows.find(v=>v.id===person)||rows[0];
    person=p?.id;
    const search='<div class="bh-find"><input id="bhQuery" type="search" placeholder="姓名、工种或户号" aria-label="查找住户">'+
      '<select id="bhFilter" aria-label="居住地筛选">'+[['','全部'],['waiting','待安置'],['old','老坊'],['housed','新宅']].map(([k,v])=>
      '<option value="'+k+'" '+(filter===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div>';
    const left=section('城镇居民　'+rows.length+' 户',search+list(rows.map(occupant).join(''),'bh-people')+line(button('fields','另查田籍 '+s.families.length+' 户')));
    if(!p)return split(left,section('查户',caption('未查到符合条件的居民。')));
    const offer=l.houses.filter(h=>h.ids.length<h.capacity&&key(h)!==p.address);
    const dest=offer.map(h=>'<option value="'+pair(h)+'" '+(!H.affords(s,p,h.rent)?'disabled':'')+'>'+loc(h)+'　'+type(h)+'　'+h.rent.toFixed(2)+' 两'+(!H.affords(s,p,h.rent)?' · 租重':'')+'</option>').join('');
    const can=offer.some(h=>H.affords(s,p,h.rent));
    const links=line((p.address.includes(',')?button('home:'+p.address.replace(',',':'),'看此宅'):'')+
      (p.address!=='old'?button('return:'+p.id,'迁回老坊','',l.old>=l.base):'')+button('build','另建民居'));
    const moves=p.history.slice().reverse().map(m=>'<p>'+day(m)+'　'+address(m.from)+' → '+address(m.to)+'　'+m.reason+'</p>').join('');
    const work=s.tenure&&ReignEmployment.job(s,p),child=s.tenure&&ReignEducation.child(s,p);
    const school=child?.school&&s.education.schools.find(h=>h.key===child.school);
    const family=s.society?.town?.family&&TownFamily.profile(s,p.id);
    const detail=s.tenure?line(button('employment:'+p.id,'就业 · '+(family?family.jobs+' 人签工':work?.name||'散工'))+
      button('education:'+p.id,'教育 · '+(family?family.pupils+' 人在读':school?.name||child?.qualification||'未入学'))):'';
    const right=section(p.name+'　'+p.job,row('现居',address(p.address))+row('月入 / 现银',p.income.toFixed(2)+' / '+p.money.toFixed(2)+' 两')+
      row('缘由',p.reason)+detail+
      (s.society?line('<button class="bh-btn" data-reign="town:'+p.id+'">城镇家谱 ›</button>'):'')+links,stamp('第 '+p.id+' 户'))+
      section('指名迁居',dest?line('<select id="bhDest" aria-label="迁居目的地">'+dest+'</select>'+action('relocate','迁入',!can))+
      caption('候选宅院按每户月租列示。口粮与赋税后难以承担的租约不可选。'):caption('暂无其他空余宅院。'))+
      section('迁居经历',list(moves||caption('原住老坊，尚无迁居记录。'),'bh-trace'));
    return split(left,right);
  }
  function migration(s){
    const l=s.living,b=s.borough,q=B.invite(s);
    const details=section('本月户口',row('迁入 / 迁出',b.arrival+' / '+b.departure+' 户')+
      row('上月迁入 / 迁出',b.monthIn+' / '+b.monthOut+' 户')+row('老坊及村落',l.old+' / '+l.base+' 户')+
      row('上月官宅入库 / 民宅入账',l.publicRent+' / '+l.privateRent+' 两')+
      caption('市易、民心、治安和粮价影响月末去留。张榜招徕每月一次，每户用银 4 两、粮 2 石。')+
      line(action('invite','招徕 '+q.n+' 户',!!q.reason)+button('wait','推进月结 · 遇事停'))+
      (q.reason?note(q.reason):''))+
      section('官宅租例',choices(rate,'rent',l.policy)+caption('每户每月减租 0.12、常租 0.25、增租 0.48 两。民宅按 0.32 两起租。每升一级加 0.08 两。官民分账，月末各自满两入账，余数结转。'));
    const lives=new Set(l.people.map(p=>p.id));
    const moves=l.moves.slice().reverse().map(m=>'<button data-bh="person:'+m.id+'" class="bh-move" '+(lives.has(m.id)?'':'disabled')+'><strong>'+m.name+'　'+m.reason+
      '</strong><span>'+day(m)+'　'+address(m.from)+' → '+address(m.to)+'</span></button>').join('');
    return split(details,section('迁徙簿 · 近八十笔',list(moves||caption('尚无迁徙。可先建宅或张榜招徕。'),'bh-moves')));
  }
  function works(s){
    const a=s.privateWorks,g=game(),q=P.plan(s,g.model,g.ground);
    plot=q;
    const proposal=q.tool?'<div class="bh-card">'+picture(q.tool,1,1,true)+'<div>'+row('承建',privateTitle(q))+
      row('地块',loc(q))+row('地价 / 工料',q.land+' / '+q.base+' 两')+row('民资支出',q.cost+' 两')+'</div></div>'+caption(q.why)+(q.reason?note('本月预计 · '+q.reason):'')+
      line(button('plot','察看拟址 ↗')+button('works:lock:'+pair(q),'保留这片地')):
      caption(q.reason||'暂未选址。');
    const fund=section('民间营造令',choices(policies,'works',a.policy)+caption('民间每月末自行择地出资，以下是按当前市况估算的下一处。')+
      proposal+line(action('wait','推进月结 · 遇事停')))+section('民资簿',row('可支用 / 预计本月储蓄',a.cash+' / '+q.income+' 两')+
      row('历次建造 / 收购补款',a.spent+' / '+a.sales+' 两')+row('起始 / 储蓄 / 房租',a.opening+' / '+a.income+' / '+a.rent+' 两'));
    const zones=a.zones.map(v=>line(button('zone:'+pair(v),loc(v)+' ↗')+button('works:unlock:'+pair(v),'解除保留'))).join('');
    const reserve=section('保留地　'+a.zones.length+' 片','<div class="bh-plate"><canvas id="bhMap" width="640" height="400" aria-label="民间营造地籍，点击选取保留地"></canvas>'+
      '<div><span class="bh-key">民间拟址</span><span class="bh-key">已有民产</span><span class="bh-key">保留地</span>'+
      caption('点图选地。划为保留地后，民间不在这片 7 × 7 格内动工。')+'</div></div>'+
      '<div id="bhProtect" class="bh-line"></div>'+list(zones,'bh-zones'));
    const lots=a.lots.slice().reverse().map(v=>option('lot:'+pair(v),privateTitle(v),
      day(v)+'　'+loc(v)+'　'+v.cost+' 两',false)).join('');
    let growthCard='';
    if(s.growth&&globalThis.ReignGrowth){
      const RG=globalThis.ReignGrowth,gr=s.growth,stages=RG.stages;
      const stageIdx=Math.max(0,Math.min(stages.length-1,Number.isInteger(gr.stage)?gr.stage:0));
      const curStage=stages[stageIdx],nextStage=stages[stageIdx+1]||null;
      const morph=typeof RG.evaluateMorphology==='function'?RG.evaluateMorphology(s,g.model):null;
      const score=Number.isFinite(gr.score)?gr.score:(morph?.score??0);
      const homesCount=s.homes||0;
      const liveHint=morph&&morph.score!==score?'（现估 '+morph.score+'）':'';
      const pct=nextStage?Math.round(Math.min(
        Math.max(0,Math.min(1,(score-curStage.minScore)/Math.max(1,nextStage.minScore-curStage.minScore))),
        nextStage.minHomes<=curStage.minHomes?1:Math.max(0,Math.min(1,(homesCount-curStage.minHomes)/Math.max(1,nextStage.minHomes-curStage.minHomes)))
      )*100):100;
      const strip='<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:6px 0 8px">'+
        stages.map((st,i)=>{
          const cur=i===stageIdx,met=i<stageIdx;
          const bg=cur?'#304f44':met?'#44684f1a':'#fff8e699';
          const fg=cur?'#fff3d4':met?'#235542':'#846246';
          const bd=cur?'#304f44':met?'#6b886c80':'#b5946070';
          return (i?'<span style="color:#9e8156;font-size:12px;flex:none">→</span>':'')+
            '<span style="flex:1;min-width:86px;text-align:center;padding:5px 4px;font-size:13px;font-weight:'+(cur?700:600)+';letter-spacing:.08em;background:'+bg+';color:'+fg+';border:1px solid '+bd+'">'+st.name+'</span>';
        }).join('')+'</div>';
      const bar='<div style="height:5px;background:#d8c39b80;margin:2px 0 6px"><div style="height:100%;width:'+pct+'%;background:#304f44"></div></div>';
      const goal=nextStage
        ?'下阶「'+nextStage.name+'」需评分 '+score+' / '+nextStage.minScore+liveHint+'、户口 '+homesCount+' / '+nextStage.minHomes+' 户。'
        :'已臻「'+curStage.name+'」极盛规制。';
      const privHouses=a.lots.filter(v=>v?.tool==='house').length;
      const privShops=a.lots.filter(v=>v?.tool==='shop').length;
      const statTile=(label,val)=>'<div style="padding:6px 8px;border:1px solid #b5946055;background:#fff9ec99;text-align:center">'+
        '<div style="font:12px/1.4 system-ui,sans-serif;color:#684b30">'+label+'</div>'+
        '<strong style="font-size:16px;color:#2d493d">'+val+'</strong></div>';
      const metricsGrid='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:7px;margin:8px 0">'+
        statTile('民建宅院',privHouses+' 座')+
        statTile('民建商铺',privShops+' 座')+
        statTile('累计落成',(gr.totalLots||0)+' 处')+
        statTile('延拓街巷',(gr.totalLanes||0)+' 格')+
        statTile('院落升层',(gr.totalUpgrades||0)+' 座')+
        statTile('关厢新铺',(gr.totalSuburbs||0)+' 座')+'</div>';
      const m=morph?.metrics;
      const countyLine=m?caption('全县现存：民居 '+m.houses+' 座（合院 '+m.courtyards+' · 楼院 '+m.towers+'）· 商铺 '+m.shops+' 座 · 道路 '+m.roads+' 段 · 运转设施 '+m.facilities+' 类。'):'';
      const vh=gr.villageHealth||{};
      const vOrder=['willow','bridge','spring','camp'];
      const vKeys=[...vOrder.filter(k=>vh[k]),...Object.keys(vh).filter(k=>!vOrder.includes(k)&&vh[k])];
      const vTone=st=>st==='兴旺'?['#235542','#44684f1c']:st==='平稳'?['#3d5447','#8c7a5618']:st==='吃紧'?['#8c521f','#c48a3420']:['#953824','#b53f281a'];
      const villagesHtml=vKeys.length
        ?'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin-top:6px">'+
          vKeys.map(k=>{
            const v=vh[k],[fg,bg]=vTone(v.status);
            const parts=[];
            if(Number.isFinite(v.households))parts.push(v.households+' 户');
            if(Number.isFinite(v.waterRatio))parts.push('得水 '+Math.round(v.waterRatio*100)+'%');
            if(v.schoolAccess)parts.push('通学');
            if(v.sick>0)parts.push('病 '+v.sick);
            if(v.displaced>0)parts.push('避灾 '+v.displaced);
            return '<div style="padding:7px 10px;border:1px solid #b5946066;background:#fff9ec88">'+
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">'+
                '<strong style="font-size:14px;color:#324938">'+v.name+'</strong>'+
                '<span style="font:600 12px/1.4 system-ui,sans-serif;padding:1px 6px;color:'+fg+';background:'+bg+';border:1px solid '+fg+'55">'+(v.status||'—')+(Number.isFinite(v.score)?' · '+v.score+' 分':'')+'</span>'+
              '</div>'+
              (parts.length?'<div style="font:12px/1.5 system-ui,sans-serif;color:#684b30;margin-top:3px">'+parts.join(' · ')+'</div>':'')+
            '</div>';
          }).join('')+'</div>'
        :caption('待首月结后核计村落生计。');
      growthCard=section('城貌演进 · '+curStage.name,
        '<div style="padding:10px 13px;border:1px solid #b5946080;background:#fff8e6b8">'+
          caption(curStage.desc+'　'+goal)+strip+bar+metricsGrid+countyLine+
          '<div style="margin-top:8px;padding-top:7px;border-top:1px solid #b5946050">'+
            '<div style="font-size:14px;font-weight:700;color:#304f44;letter-spacing:.06em">村落生计</div>'+
            villagesHtml+
          '</div>'+
          (gr.lastSummary?caption('上月演进 · '+gr.lastSummary):'')+
        '</div>',
        stamp('评分 '+score+liveHint));
    }
    return split(fund,reserve+section('民契　'+a.lots.length+' 处',caption(a.last?'上月结算 · '+a.last:'尚未到月末。')+
      list(lots||caption('暂无民产。'),'bh-lots')))+growthCard;
  }
  function drawPlots(s){
    const canvas=$('#bhMap'),c=canvas.getContext('2d'),{width:w,height:h}=canvas;
    const {model,ground}=game(),area=ReignCity.level(s),a=s.privateWorks;
    const k=(h-18)/(area.z*2+1);
    const colors={road:'#fff4da',bridge:'#a18958',tree:'#84904e',wall:'#775a46',gate:'#a98053',
      canal:'#76a4a2',pond:'#76a4a2',river:'#76a4a2',field:'#bbb56b',farm:'#aca15b',rock:'#b8a187'};
    const cell=(x,z,width,depth,color)=>{
      c.fillStyle=color;c.fillRect(x-width/2,z-depth/2,width,depth);
    };
    function frame(v,color,fill){
      const {x,z,w,d}=v;
      cell(x,z,w,d,fill);
      c.strokeStyle=color;c.lineWidth=3/k;c.strokeRect(x-w/2,z-d/2,w,d);
    }
    c.fillStyle='#f2e1c1';c.fillRect(0,0,w,h);
    c.setTransform(k,0,0,k,w/2,h/2);
    frame({x:0,z:0,w:area.x*2+1,d:area.z*2+1},'#9c7753','#e6cda2');
    for(let z=-area.z;z<=area.z;z++)for(let x=-area.x;x<=area.x;x++){
      const mark=ground(x,z);
      if(mark)cell(x,z,1.05,1.05,colors[mark]||'#ac7d54');
    }
    for(const item of model.items()){
      if(Math.abs(item.x)>area.x||Math.abs(item.z)>area.z)continue;
      cell(item.x,item.z,item.w,item.d,colors[item.tool]||'#766048');
    }
    for(const v of a.lots)frame(v,'#204d3f','#427968');
    for(const v of a.zones)frame(v,'#775794','#896c9f66');
    if(plot.tool)frame(plot,'#942711','#c84923');
    const background=c.getImageData(0,0,w,h);
    c.setLineDash([5/k,3/k]);
    function mark(v){
      c.putImageData(background,0,0);
      if(v)frame({...v,w:7,d:7},'#3e3623','#fff6bd77');
    }
    const pos=e=>{
      const r=canvas.getBoundingClientRect();
      const x=Math.round(((e.clientX-r.left)*w/r.width-w/2)/k);
      const z=Math.round(((e.clientY-r.top)*h/r.height-h/2)/k);
      return Math.abs(x)<=area.x&&Math.abs(z)<=area.z?{x,z}:null;
    };
    function target(){
      const v=zone||{x:Math.round(cam.view.x),z:Math.round(cam.view.z)};
      const held=a.zones.some(r=>key(r)===key(v));
      $('#bhProtect').innerHTML=button('works:'+(held?'unlock:':'lock:')+pair(v),
        (held?'解除保留':zone?'保留所选地块':'保留视野中心')+' · '+loc(v));
      mark(zone);
    }
    target();
    canvas.onmousemove=e=>mark(pos(e));
    canvas.onmouseleave=()=>mark(zone);
    canvas.onclick=e=>{zone=pos(e);target()};
  }
  function panel(){
    const s=game().s,l=s.living;
    const stat=(text,n)=>'<div><small>'+text+'</small><strong>'+n+'</strong></div>';
    const title='户籍与街坊';
    const navigation='<div class="bh-tabs">'+Object.entries(tabs).map(([id,label])=>button('tab:'+id,label,id===tab?'bh-on':'')).join('')+'</div>';
    const head='<div class="bh-header">'+navigation+'<div class="bh-totals">'+stat('全县户口',s.homes)+
      stat('可容',H.capacity(s))+stat('新宅在住',s.homes-l.old-l.waiting.length)+stat('待安置',l.waiting.length)+'</div></div>';
    const html=({homes,people,migration,works})[tab](s);
    const scroll=$('.bh-houses')?.scrollTop||0;
    modal(title,head+(tip?'<div class="bh-receipt" role="status">'+tip+'</div>':'')+html,true);
    tip='';
    folio.classList.add('borough');
    $('#folio section>small').textContent=Reign.date(s.year,s.day)+'　／　库银 '+s.money+' 两　官粮 '+s.grain+' 石';
    decorate();
    if(tab==='works')drawPlots(s);
    if(tab==='homes'&&$('.bh-houses')){
      $('.bh-houses').scrollTop=scroll;
      const selectedRow=$('.bh-houses [aria-pressed=true]');
      if(selectedRow)selectedRow.scrollIntoView({block:'nearest'});
    }
    if(tab==='people'){
      const input=$('#bhQuery');
      input.value=query;
      input.oninput=e=>{
        if(e.isComposing)return;
        query=e.target.value;
        const cursor=e.target.selectionStart;
        panel();$('#bhQuery').focus();$('#bhQuery').setSelectionRange(cursor,cursor);
      };
      input.oncompositionend=e=>input.oninput(e);
      $('#bhFilter').onchange=e=>{filter=e.target.value;panel()};
      $('.bh-people [aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    }
  }
  function open(v){
    const s=game().s;
    if(!s||s.review||s.ending)return;
    if(current!==s){
      current=s;person=selected=pins=null;tab='homes';filter=query=tip='';
    }
    pause();endBuild();
    pins=zone=null;
    if(!s.living){
      modal('启用住户与街坊',caption('这是沿用旧制的任职。可从今日起为 '+s.homes+' 户立籍，保留原有账目与地籍，之后按月结租、迁居和民间营造。立籍前可先用书册导出旧档。')+
        line(button('dismiss','暂缓')+action('register','立籍启用')));
      return;
    }
    if(v){
      if(v.tool==='shop'){tab='works';return deed(v)}
      selected=key(v);tab='homes';
    }
    panel();
  }
  function deed(v){
    const s=game().s,l=B.lot(s,v.x,v.z);
    if(!l)return panel();
    modal('民间房契',row(l.holder?'合资方':'业主',l.owner)+(l.holder?row('持契人',l.holder+' · 第 '+l.holderId+' 户'):'')+row('坐落',loc(l))+row('成契',day(l))+
      row('地价 / 工料',l.land+' / '+(l.cost-l.land)+' 两')+caption(l.why)+
      caption('收购将支付原价的 120%，房屋留在原址。')+
      line(button('back','回册')+visit(l)+(l.tool==='house'?button('home:'+pair(l),'查住户'):'')+action('buy:'+pair(l),'收购 · '+B.price(l)+' 两',s.money<B.price(l)))+
      (s.money<B.price(l)?note('库银不足。'):''));
  }
  function confirm(title,content,cmd,label){
    modal(title,content+line(button('back','改拟')+action('confirm:'+cmd,label)));
    decorate();
  }
  function issue(id){
    const s=game().s;
    if(id.startsWith('works:'))zone=null;
    if(!change('living',id)){
      tip=H.reason(s,id)||'未能办理，请复核。';
      if(id.startsWith('works:'))tip='请核对保留地范围、已有保留地和民建政策。';
    }else{
      tip=s.log.at(-1).text;
    }
    panel();
  }
  function focus(v,title,outline=false){
    const item=game().model.at(v.x,v.z);
    const angle=item?.rotation||0;
    pins=outline?{x:v.x,z:v.z,w:v.w,d:v.d,turn:game().s.turn}:null;
    fly([title,v.x,v.z,outline?19:11,.42+angle*Math.PI/2,.77]);
  }
  function click(cmd){
    const {s,model,ground}=game();
    if(s.review||s.ending||current!==s)return;
    const [verb,u,v]=cmd.split(':'),x=+u,z=+v,h=B.house(s,x,z);
    if(verb==='dismiss')return folio.close();
    if(verb==='register')return issue(cmd);
    if(!s.living)return;
    if(verb==='tab')tab=u;
    else if(verb==='deed')return civic('land',{x,z});
    else if(verb==='employment'||verb==='education')return civic(verb,x);
    else if(verb==='home'){selected=key(h);tab='homes'}
    else if(verb==='person'){
      if(tab!=='people')query=filter='';
      tab='people';person=x;
    }else if(verb==='build')return beginBuild('house');
    else if(verb==='fields')return fields();
    else if(verb==='visit')return focus({x,z},h?type(h):'民间商铺');
    else if(verb==='plot'){
      const plot=P.plan(s,model,ground);
      if(plot.tool)return focus(plot,'民间拟址',true);
    }else if(verb==='zone')return focus({x,z,w:7,d:7},'保留地',true);
    else if(verb==='erase')return plan([model.plan('erase',x,z)]);
    else if(verb==='lot')return deed({x,z});
    else if(verb==='buy'){
      const l=B.lot(s,x,z);
      const split=s.tenure&&l&&ReignTenure.split(s,l,B.price(l));
      if(l)return confirm('议定收购',caption(loc(l)+'　'+privateTitle(l))+
        (split?caption('持契人 '+split.owner+' 领 '+split.amount+' 两，合资方收 '+split.company+' 两。外迁户由县衙代管。'):'')+
        caption('原价 '+l.cost+' 两，按原价的 120% 向上取整，付 '+B.price(l)+' 两，余银 '+(s.money-B.price(l))+' 两。保留原址和住户，产权归县衙。'),cmd,'盖印收购');
    }else if(verb==='upgrade'){
      const q=B.upgrade(s,h);
      if(q&&!q.reason)return confirm('改建'+q.name,picture('house',h.level+1)+
        caption(loc(h)+'　'+type(h)+' → '+q.name+'。工期 '+q.days+' 日，完工后可容 '+(q.capacity+(h.shade?2:0))+' 户。')+
        caption('拨银 '+q.cost+' 两，余 '+(s.money-q.cost)+' 两。施工期间原户仍可居住，完工后每户月租增加 0.08 两。'),cmd,'盖印开工');
    }else if(verb==='invite'){
      const q=B.invite(s);
      return confirm('张榜招徕',caption('接纳 '+q.n+' 户，支银 '+q.silver+' 两、粮 '+q.grain+' 石。来户按工种与家计选择新宅或老坊。'),cmd,'盖印招徕');
    }else if(verb==='confirm')return issue(cmd.slice(8));
    else if(verb==='relocate')return issue('move:'+person+':'+$('#bhDest').value);
    else if(verb==='advance'||verb==='wait'){
      folio.close();
      return advance(verb==='wait'?30-(s.day-1)%30:360);
    }else if(verb!=='back')return issue(cmd);
    panel();
  }
  folio.addEventListener('click',e=>{
    const el=e.target.closest('[data-bh]');
    if(el&&!el.disabled)click(el.dataset.bh);
  });
  function inspect(item){
    const s=game().s;
    if(s.review||s.ending||item.tool!=='house'&&!B.lot(s,item.x,item.z))return false;
    open(item);return true;
  }
  function draw(){
    const s=game().s;
    if(!s.living)return;
    const p=s.borough.project;
    if(!p&&(!pins||current!==s||s.turn!==pins.turn))return;
    const ctx=document.querySelector('#overlay').getContext('2d');
    function box(v,color,label){
      const x=v.x,z=v.z,w=v.w/2,d=v.d/2;
      ctx.save();ctx.beginPath();
      for(const [a,b] of [[-w,-d],[w,-d],[w,d],[-w,d]])ctx.lineTo(...cam.screen(x+a,z+b,.1));
      ctx.closePath();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([6,3]);ctx.stroke();
      const [cx,cy]=cam.screen(x,z,v===pins ? .1 : 2.85);
      ctx.font='bold 14px serif';ctx.textAlign='center';ctx.fillStyle=color;
      const width=ctx.measureText(label).width+18;
      ctx.fillRect(cx-width/2,cy-18,width,26);ctx.fillStyle='#fff3cd';ctx.fillText(label,cx,cy);
      ctx.restore();
    }
    if(p)box({...p,w:3,d:3},'#923822','改建 · 余 '+(p.finish-s.turn+1)+' 日');
    if(pins&&current===s&&pins.turn===s.turn)box(pins,'#244d43',pins.w===7?'保留地':'民间拟址');
  }
  return {open,inspect,draw,person(id){open();person=id;tab='people';filter=query='';panel()}};
}
