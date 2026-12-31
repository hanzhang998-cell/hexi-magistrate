'use strict';
function openReign({terrain,model,cam,folio,ui,dirty,sync,fly,notify,modal}){
  const $=s=>document.querySelector(s);
  const fields=reignFields(terrain,cam,$('#overlay'));
  const normal='hexi.reign.v1.',trial=normal+'city.',quarter=normal+'borough.',county=normal+'civic.',expanded=normal+'domains.',social=normal+'society.';
  let key=normal;
  const tabs={desk:['书案','book'],water:['水利','canal'],fields:['田籍','farm'],housing:['户籍','residents'],civic:['民生','civic'],domains:['六曹','domains'],economy:['市易','shop'],office:['官署','gate'],build:['营造','house'],career:['仕途','north'],log:['县志','map']};
  const effects={house:'增容 8 户，还可安顿来投的匠户。',shop:'增加商队备货和商税。',farm:'增加本县收成。',road:'每六段缩短商旅运程，并缓解治安流失。',
    canal:'缓解缺水田的减产，至多计 24 段。东渠水案另办。',bridge:'缩短商旅运程，桥险时可以借道。',tree:'栽植胡杨，点缀街巷。',wall:'增益守备，六段可抵消每月城防损耗。',gate:'可抵四段城墙的守备。',erase:'只拆自建地物，不退还原有工料。'};
  let memory=null,yearIndex=0;
  let game,s,speed=0,elapsed=0,clock=performance.now(),failed=false,proposal,building=false;
  document.title='河西守令 · 执印赴任';
  document.body.classList.add('reigning','choosing');
  $('#hud').insertAdjacentHTML('beforeend',`
    <div id="rewind" class="ink" hidden></div>
    <div id="stores" class="ink"></div>
    <div id="brief" class="paper"></div>
    <section id="council">
      <div class="ink" id="timebar"></div>
      <div class="ink" id="desks">${Object.entries(tabs).map(([id,[label,icon]])=>'<button data-reign="'+id+'"><i data-icon="'+icon+'"></i>'+label+'</button>').join('')}</div>
    </section>
    <button id="finishBuild" class="primary action" data-reign="done">返回县务</button>`);
  document.body.insertAdjacentHTML('beforeend','<section id="arrival"></section><input type="file" id="readReign" accept=".json" hidden>');
  $('#file').title='任职存档与新局';
  $('#file').onclick=()=>show('archive');
  countyIcons();
  const btn=(command,title,cls='',extra='')=>'<button data-reign="'+command+'" class="'+cls+'" '+extra+'>'+title+'</button>';
  const difficulty=()=>$('#difficulty')?.value||'normal';
  const domains=domainsDesk({game:()=>game,modal,folio,fly,show,dispatch,advance,change,endBuild,task,notice,pause:()=>{speed=0;paint()}});
  $('#desks [data-reign=domains]').title='城乡家计、水土、产业、司法、朝局与军政（G）';
  const frontier=frontierDesk({terrain,cam,model,ui,modal,folio,change,game:()=>game,
    start:(story,origin,selection)=>setWorld(Reign.campaign(story,origin,terrain.kind,selection,difficulty())),
    fly,pause:()=>{speed=0;paint()},endBuild,advance});
  const housing=boroughDesk({game:()=>game,modal,folio,fly,cam,change,advance,beginBuild,endBuild,plan,
    pause:()=>{speed=0;paint()},fields:()=>show('fields'),civic:(...args)=>civic.open(...args)});
  const civic=civicDesk({game:()=>game,modal,folio,fly,cam,change,advance,endBuild,plan,
    pause:()=>{speed=0;paint()},person:id=>housing.person(id),field:id=>show('field',String(id)),deed:v=>housing.open(v)});
  $('#desks [data-reign=civic]').title='地契、补偿、就业与教育（L）';
  $('#desks [data-reign=housing]').title='户籍与街坊（H）';
  const foot=(...items)=>'<footer>'+items.map(([id,label,main])=>btn(id,label,'action'+(main?' primary':''))).join('')+'</footer>';
  const paragraphs=rows=>rows.map(p=>'<p>'+p+'</p>').join('');
  const posted=()=>s.petitions[0];
  const rank=()=>ReignCareer.titles[s.rank];
  const date=()=>Reign.date(s.year,s.day);
  const readSlot=(slot,prefix=key)=>{try{return window.hexiFiles?window.hexiFiles.read(prefix+slot):localStorage.getItem(prefix+slot)}catch{return null}};
  function save(slot='auto'){
    try{
      const file=game.file();
      if(window.hexiFiles){
        if(!window.hexiFiles.write(key+slot,file))throw Error('未落盘');
      }else localStorage.setItem(key+slot,file);
      failed=false;return true;
    }
    catch{if(!failed)notify('无法自动保存，请用书册导出存档');failed=true;return false}
  }
  // 新开任职才自动立两册。旧档、备份与试局直接 enterWorld，保留原来的命令序列。
  function setWorld(next){
    if(!next.act('society','open')||!next.act('society','town:found')||!next.act('society','town:family'))throw Error('世情簿未能开立');
    enterWorld(next);
  }
  function startup(){
    key=normal;ReignSeason.sync();
    const options=(obj)=>Object.entries(obj).map(([id,[label]])=>'<option value="'+id+'">'+label+'</option>').join('');
    const cont=readSlot('auto');
    $('#arrival').innerHTML=`<div class="letters">
      <div class="subtitle">大漠孤城　·　一方民生</div>
      <div class="title">河西守令 <div class="seal">河西<br>縣印</div></div>
      <p>掌一方县印，兴水利、通商旅、听民讼。<br>岁末奏报政绩，去留且看这一年。</p>
      <div class="settings"><label>任地<select id="story">${options(Reign.stories)}</select></label>
      <label>出身<select id="origin">${options(Reign.origins)}<option value="random">随缘</option></select></label>
      <label>难度<select id="difficulty"><option value="gentle">宽裕</option><option value="normal" selected>常制</option><option value="hard">艰困</option></select></label></div>
      <p class="premise"></p>
      <div class="begin">${cont?btn('load:auto','继续任职','primary'):''}${btn('start','执印赴任',cont?'':'primary')}${btn('import','读入存档')}</div>
      <div class="dm-sample">${btn('campaign','六曹试局　·　接掌河西 ›')}${btn('intro','玩法与难度')}</div>
      <div class="front-options">${btn('pioneer','荒村勘图 ›')}${btn('livelihood','民生试局 ›')}${btn('neighborhood','街坊试局 ›')}${btn('trials','城建试局 ›','trial-link')}</div>
      <small>G 六曹　·　L 民生　·　H 户籍　·　空格行时</small>
    </div>`;
    const samples=$('#arrival .dm-sample');
    samples.querySelector('[data-reign=campaign]').textContent='六曹试局';
    samples.insertAdjacentHTML('afterbegin',btn('social','世情试局 ›'));
    $('#arrival small').textContent='G 六曹　·　J 世情簿　·　H 户籍　·　空格行时';
    const update=()=>{
      const story=$('#story').value;
      $('.premise').innerHTML=ReignCity.levels[ReignCity.initial(story)].name+' · '+Reign.stories[story][1]+'<br>'+(Reign.origins[$('#origin').value]?.[1]||'赴任时随机抽取一种出身');
      $('#arrival [data-reign=start]').textContent=ReignFrontier.starts(story)?'勘选新址':'执印赴任';
    };
    $('#story').onchange=$('#origin').onchange=update;update();
    $('#arrival').hidden=false;
    if(window.hexiFiles?.recovered?.())$('#arrival small').textContent='存档曾中断，已从完整备份恢复。请核对续玩日期。';
    document.body.classList.add('choosing');
  }
  function societyTrial(id){
    const prior=readSlot('auto',social);
    if(!id){
      const row=(i,title,hint)=>btn('social:'+i,'<strong>'+title+'</strong><span>'+hint+'</span>','trial-choice');
      return modal('世情试局','<p>按 J 查世情簿。换试局会覆盖本组自动档，正式任职和其他试局单独保存。</p>'+
        (prior?row('resume','继续世情试局',slotName(prior)):'')+
        [2,3,0,1].map(i=>row('town'+i,ReignTownSamples[i].title,ReignTownSamples[i].hint)).join('')+
        ReignSocietySamples.map((a,i)=>row(i,a.title,a.hint)).join(''));
    }
    if(id==='resume')return restore(prior,'auto',social);
    const town=id.startsWith('town'),sample=town?ReignTownSamples[id.slice(4)]:ReignSocietySamples[id];
    if(sample&&restore(JSON.stringify(sample.game),null,social)){
      if(town)domains.town(sample.house);
      else domains.society();
    }
  }
  function campaign(id){
    const prior=readSlot('auto',expanded);
    if(!id){
      const row=(i,name,hint)=>btn('campaign:'+i,'<strong>'+name+'</strong><span>'+hint+'</span>','trial-choice');
      modal('六曹试局','<p>从同一局不同日子接手，按 G 查六曹。另选试局会替换这组自动档，正式任职单独保存。</p>'+
        (prior?row('resume','继续六曹试局',slotName(prior)):'')+
        ReignDomainSamples.map((a,i)=>row(i,a.title,a.hint)).join(''));
      return;
    }
    if(id==='resume')return restore(prior,'auto',expanded);
    try{
      const sample=ReignDomainSamples[id];
      const next=Reign.load(JSON.stringify(sample.game),terrain.kind);
      key=expanded;enterWorld(next);
      if(sample){fly(sample.view);notify('按 G 进入六曹 · '+sample.hint)}
    }catch{key=normal;message('无法读入','六曹试局无法复原，请使用本版存档。')}
  }
  function trials(){
    const previous=readSlot('auto',trial);
    const hints=['四项扩城条件已齐，点左上角「县城」核对开支并扩至繁城。','打开「营造总册 → 职权」，查看知州新获的驿站、行会馆和州学权限。','十五类设施均已运转。打开总册选「军政 → 都护军堡」，可查看已建位置。'];
    const option=(id,title,desc)=>btn('trial:'+id,'<strong>'+title+'</strong><span>'+desc+'</span>','trial-choice');
    modal('城建试局','<p>试局使用独立存档，保留正式任职进度。选择新试局会替换上一次试局的自动进度。</p>'+
      (previous?option('resume','继续试局',slotName(previous)):'')+
      ReignCitySamples.map(({title},i)=>option(i,title,hints[i])).join(''));
  }
  function playTrial(id){
    try{
      if(id==='resume'){
        if(!restore(readSlot('auto',trial),'auto',trial))return;
      }else{
        const next=Reign.load(JSON.stringify(ReignCitySamples[id].game),terrain.kind);
        key=trial;
        enterWorld(next);
      }
      if(!s.review&&!s.ending&&!ReignDomains.locked(s)){
        beginBuild();
        fly(s.city.tier===4?['西门新城',-39,9,21,-.26,.69]:sights.plain);
        notify(id==='0'?'点左上角「县城」核对扩城条件':'点左上角「营造总册」查阅职权与建筑');
      }
    }catch{key=normal;message('无法开局','未能复原这份试局，请重新选择。')}
  }
  function neighborhood(id){
    const previous=readSlot('auto',quarter);
    if(!id){
      const hints=['同街两座新宅，试试安置一户、调租和改建合院。','楼院与合院隔巷相望，到户籍查新铺的房契，或给下一批民建留地。','接手由无墙荒村发展而来的河湾新城，对照历年舆图，继续营造。'];
      const entry=(id,name,desc)=>btn('quarter:'+id,'<strong>'+name+'</strong><span>'+desc+'</span>','trial-choice');
      modal('街坊试局','<p>点民居或按 H 查户籍。试局单独留档，新试局替换上一次街坊试局的自动进度。</p>'+
        (previous?entry('resume','继续街坊试局',slotName(previous)):'')+
        ReignBoroughSamples.map(({title},i)=>entry(i,title,hints[i])).join(''));
      return;
    }
    if(id==='resume')return restore(previous,'auto',quarter);
    try{
      const next=Reign.load(JSON.stringify(ReignBoroughSamples[id].game),terrain.kind);
      key=quarter;
      enterWorld(next);
      if(!s.review&&!s.ending){
        if(id==='0'||id==='1')fly(['西北新坊',-6.65,-2.05,12.3,.38,.82]);
        notify('点民居查住户 · 按 H 管理街坊');
      }
    }catch{key=normal;message('无法开局','请查验街坊试局存档。')}
  }
  function livelihood(id){
    const previous=readSlot('auto',county);
    if(!id){
      const entry=(n,title,desc)=>btn('livelihood:'+n,'<strong>'+title+'</strong><span>'+desc+'</span>','trial-choice');
      modal('民生试局','<p>按 L 查地契、就业与教育。另选试局只替换民生试局的自动档，可先在右上角书册留档。</p>'+
        (previous?entry('resume','继续民生试局',slotName(previous)):'')+
        ReignCivicSamples.map(({title,hint},i)=>entry(i,title,hint)).join(''));
      return;
    }
    if(id==='resume')return restore(previous,'auto',county);
    try{
      const sample=ReignCivicSamples[id];
      const next=Reign.load(JSON.stringify(sample.game),terrain.kind);
      key=county;
      enterWorld(next);
      if(!s.review&&!s.ending){
        if(sample)fly(sample.view);
        notify('按 L 查阅民生册　·　Alt 单击地块查契');
      }
    }catch{key=normal;message('无法开局','请查验民生试局的存档。')}
  }
  function display(next){
    terrain.setFrontier(next.s.frontier);ReignSeason.sync(next.s);
    if(!model.restore(next.model.items()))throw Error('建设地籍无法复原');
    sync(next.s);
  }
  function recall(index){
    const years=[0,...s.career.years.map(row=>row.year)];
    if(index<0||index>=years.length)return;
    speed=0;endBuild();folio.close();
    yearIndex=index;
    memory=ReignHistory.at(game,years[index],terrain.kind);
    display(memory);
    const past=memory.s;
    document.body.classList.add('recalling');
    $('#rewind').hidden=false;
    $('#rewind').innerHTML='<div>'+btn('past','‹ 上年','',index===0?'disabled':'')+
      '<strong>'+(index?'第 '+past.year+' 年末':'上任之初')+'</strong>'+
      btn('later','次年 ›','',index===years.length-1?'disabled':'')+btn('present','回到当下')+
      '</div><small>旧影 · '+past.homes+' 户　自建 '+(model.items().length-(past.privateWorks?.lots.length||0))+' 处'+(past.living?'　民建 '+past.privateWorks.lots.length+' 处':'')+'　'+ReignCity.level(past).name+(past.frontier?' · '+ReignFrontier.levels[past.frontier.stage]:'')+'　得水 '+past.irrigated+' 户　库银 '+past.money+' 两</small>';
  }
  function present(){
    memory=null;
    $('#rewind').hidden=true;document.body.classList.remove('recalling');
    display(game);
  }
  // M5 的图层按日期缓存。同日签工、报名或切换同日期的存档也需要更新。
  function refreshLayers(){
    if(!globalThis.countyMapLayers?.clearCache)return;
    globalThis.countyMapLayers.clearCache();
    dirty(true);
  }
  function enterWorld(next){
    refreshLayers();
    rescue=null;display(next);
    game=next;s=game.s;speed=elapsed=0;domains.reset();
    effects.canal=s.domains?'从河流或旧渠连续引到田埂，每块田最多多灌两户。按 G 到水土灾荒勘验。':'缓解缺水田的减产，至多计 24 段。东渠水案另办。';
    $('#arrival').hidden=true;
    document.body.classList.remove('choosing');
    endBuild();folio.close();paint();save();
    if(s.review||s.ending)show('career');
    else if(ReignDomains.locked(s))domains.open('border');
    else if(s.frontier)fly([sights.city[0],0,1,s.frontier.stage?(s.frontier.ring==='inner'?36:55):29,.29,.83]);
    else if(cam.view.x!==sights.gate[1]||cam.view.z!==sights.gate[2]||cam.view.name!==sights.gate[0])fly(sights.gate);
  }
  // 文件结构完好也可能含有失效政令。先完整重演备份，确认后才恢复对应档位。
  let rescue;
  function restore(json,slot,prefix=key){
    rescue=null;
    let next;
    try{next=Reign.load(json,terrain.kind)}
    catch{
      if(slot&&window.hexiFiles?.backup){
        try{
          const raw=window.hexiFiles.backup(prefix+slot);
          if(raw){
            const game=Reign.load(raw,terrain.kind);
            rescue={prefix,slot,raw,game};
            return sheet('存档未能重现','<p>这一卷的政令无法重演，已核对上一份备份。</p><p><b>'+
              slotName(raw)+'</b>　'+Reign.date(game.s.year,game.s.day)+'，库银 '+game.s.money+
              ' 两。</p><p>恢复会另存原件，续玩会更新本组的自动档。</p>'+
              foot(['close','暂不恢复'],['recover:'+slot,'恢复备份并继续',true]));
          }
        }catch{rescue=null}
      }
      return message('无法读入','存档不完整，或属于不同版本。当前进度已保留。');
    }
    key=prefix;enterWorld(next);return true;
  }
  function recover(slot){
    const pending=rescue;
    rescue=null;
    if(!pending||pending.slot!==slot)return;
    const {prefix,raw,game}=pending;
    if(!window.hexiFiles?.recover?.(prefix+slot,raw)){
      return message('备份未能写入','请检查磁盘和目录权限，重新读档后再试。');
    }
    key=prefix;enterWorld(game);notify('已从上次备份恢复，请核对日期');
  }
  function message(title,text){sheet(title,'<p>'+text+'</p>'+foot(['close','合卷',true]))}
  $('#readReign').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{restore(await file.text())}catch{message('无法读入','无法读取此文件。')}
  };
  function sheet(title,html,wide=false){
    speed=0;
    if(s)paint();
    modal(title,html,wide);
    folio.classList.add('dossier');
    $('#folio section>small').textContent=s?date()+'　·　河西'+rank()+'　·　库银 '+s.money+' 两':'河西守令';
  }
  // 日末才把日期拨到次日。县志保留发报时的原文，案头与行时回执按屏幕上的当日算余期。
  function forecast(){
    const warning=s.domains&&ReignDomains.warning(s);
    if(!warning)return;
    const [at,name]=warning,left=at-s.day;
    const hint={
      风沙将至:'查麦田供水。春麦怕沙，来季可改种粟。',
      东岸汛期:s.watershed.bank?'东堤已加固，可免本年桥头避灾。':left?'可在「医粮与安置」加堤，需银 36 两、粮 6 石。':'已过加堤期限，留粮赈济桥头。',
      旱后巡田:'查各田供水，缺水可先汲井。',
      夏疫预警:'留银粮备巡诊，每户需银 2 两、粮 1 石。',
      早霜将至:'北田麦穗怕冻，核查存粮与灾户。'
    }[name];
    return [name,(left?'还有 '+left+' 日。':'就在今日。')+hint];
  }
  function notice(){
    const last=s.log.at(-1)?.text||'';
    if(!s.domains)return last;
    if(last.startsWith('节候预报'))return forecast()?.join(' · ')||last;
    if(last.startsWith('节候应急')){
      const report=s.watershed.events[0];
      if(report)return report+' '+last;
    }
    return last;
  }
  function task(){
    if(s.review||s.ending)return ['career',ReignCareer.summary(s),s.ending?'重温任职实录，或另赴新任。':'先核对地方实绩与朝廷考绩，再定去留。','court'];
    if(ReignDomains.locked(s))return ['domains','军阵待令','继续下达军令或委将处置。亲自指挥期间县务暂停。','garrison'];
    if(posted()){
      const c=posted(),[name,loc,desc]=ReignAffairs.subjects[c.kind];
      return ['desk',name+' · '+(c.deadline-s.turn+1)+' 日内',desc,loc];
    }
    const w=s.water;
    if(w.status==='building')return ['water','东渠施工中',w.agentName+'督办，预计 '+Math.max(0,w.finish-s.turn)+' 日后完工。可点「下一事」快进。','mill'];
    if(w.status!=='settled')return ['water',{draft:'春耕缺水',divide:'闸下分水',balance:'续拨工款'}[w.status],ReignWater.summary(s),'mill'];
    if(s.watershed){
      const w=s.watershed;
      if(w.sick)return ['domains:watershed','夏疫 · '+w.sick+' 户告病',w.clinicAt>s.turn?'再过 '+(w.clinicAt-s.turn)+' 日可巡诊。可按「过一日」逐日等候。':'在「医粮与安置」派医巡诊，每三日可派一次。','village'];
      if(w.flood)return ['domains:watershed','桥头 · '+w.flood+' 户避灾','运粮赈济桥头村，汛退后拨种复耕。','east'];
      if(w.sheltered)return ['domains:watershed','水退待归 · '+w.sheltered+' 户','点「退水返村」安置，共需银 '+4*w.sheltered+' 两、种粮 '+2*w.sheltered+' 石。','east'];
      const warning=forecast();
      if(warning)return ['domains:watershed',...warning,'south'];
      if(w.weather==='sand')return ['domains:watershed','风沙侵田','沿渠麦田受损。查各田作物和缺水户，粟田耐风。','south'];
      if(w.weather==='frost')return ['domains:watershed','北田早霜','麦穗受冻。查看田况，秋收后核实收成。','south'];
      if(s.day<31&&s.year===1)return ['fields','东渠已分水',s.irrigated+' 户得水。可查田籍，或点「下一事」等正月月报。','south'];
      if(s.day===31&&s.domains.reports.length)return ['domains:report',s.year===1?'首份月报':'正月月报','税租合计 '+s.finance.monthRevenue+' 两。查看月末余银、存粮，按需转往市易调粮。','market'];
    }
    if(s.day===181)return ['career','年中巡察', '预评已出，查看本年考目及短板。','court'];
    if(s.day===151||s.day===271)return ['fields',s.day===151?'夏粮入仓':'秋收已毕','本年已收 '+s.output+' 石。巡看田地，核对各户存粮。','south'];
    if(s.society?.crisis)return ['domains:society','民情 · '+ReignSociety.stage(s),ReignSociety.brief(s),'court'];
    if(s.day===31)return ['economy','首份月报',(s.living?'税租合计 ':'税入 ')+s.finance.monthRevenue+' 两。现可调税、调粮、委派属官或修建新坊。','market'];
    return ['log','县中近况',s.log.at(-1).text,'court'];
  }
  function paint(){
    if(!s)return;
    frontier.update(s);ReignSeason.sync(s);
    $('#hud header span').textContent=rank()+' · '+ReignCity.level(s).name+' · '+(key===normal?s.homes+' 户':key===expanded?'六曹试局':key===trial?'试局':key===county?'民生试局':'街坊试局');
    const stats=[['库银',s.money,'两','ledger'],['官粮',s.grain,'石','economy'],['民心',s.trust,'','office'],['户口',s.homes,'户','housing'],['粮价',s.price.toFixed(2),'','economy']];
    if(key===social){
      const title=$('#hud header span');
      title.textContent=title.textContent.replace(/街坊试局$/,'世情试局');
    }
    $('#stores').innerHTML=stats.map(([name,num,unit,id])=>btn(id,'<span>'+name+'</span><strong>'+num+'</strong>'+unit)).join('');
    const [id,title,desc,where]=task();
    const locked=s.ending||s.review||ReignDomains.locked(s)?'disabled':'';
    const guide=s.domains&&s.year===1&&!locked?btn('domains:guide','首年指引 ›','dm-guide-link','title="查当日待办和全年考期（六曹 → 指引）"'):'';
    const season=['春','夏','秋','冬'][Math.floor((s.day-1)/90)],stamp=(s.drought?'旱年':'河西')+(posted()?'急报':'案头');
    $('#brief').innerHTML='<small>'+season+(guide?' / ':'　／　')+stamp+guide+'</small><h2>'+title+'</h2><p>'+desc+'</p><div>'+btn(id,id==='log'?'翻阅县志':id==='career'?'查看考册':'开卷','primary')+btn('go:'+where,'赴现场 →')+'</div>';
    $('#desks [data-reign=domains]').classList.toggle('urgent',!!s.domains&&(ReignDomains.locked(s)||!!s.society?.crisis||s.domains.alert>0&&s.domains.alert>=s.turn-1));
    $('#timebar').innerHTML='<strong>'+date()+'</strong>'+btn('pause',speed?'暂停':'行时','',locked)+[1,2,5,10].map(n=>btn('speed:'+n,n+'×',n===speed?'lit':'',locked)).join('')+btn('next','下一事 ›','forward',locked);
    $('#desks [data-reign=desk]').classList.toggle('urgent',!!posted()||['balance','divide','draft'].includes(s.water.status));
    $('#desks [data-reign=housing]').classList.toggle('urgent',!!s.living?.waiting.length);
    $('#file').classList.toggle('unsafe',failed);
    dirty();
  }
  function choices(module,opts){
    let group='';
    return '<div class="choices">'+opts.map(o=>{
      let header='';
      if(o.group&&group!==o.group){group=o.group;header='<h3>'+o.group+'</h3>'}
      return header+btn('act:'+module+':'+o.id,'<strong>'+o.title+'</strong>'+(o.disabled?'<em>'+o.disabled+'</em>':'')+'<span>'+o.desc+'</span>',o.selected?'selected':'',o.disabled?'disabled':'');
    }).join('')+'</div>';
  }
  function table(head,rows){
    const row=(values,tag)=>'<tr>'+values.map(v=>'<'+tag+'>'+v+'</'+tag+'>').join('')+'</tr>';
    return '<div class="roll"><table><thead>'+row(head,'th')+'</thead><tbody>'+rows.map(r=>row(r,'td')).join('')+'</tbody></table></div>';
  }
  const signed=n=>(n>0?'+':'')+Math.round(n*100)/100;
  function moduleSheet(id,title,footer){
    const m=Reign.modules[id];
    const details=m.details(s);
    const options=(s.review||s.ending)&&id!=='career'?[]:m.options(s);
    const n=id==='career'?3:id==='water'?3:2;
    const extra=details.length>n?'<details><summary>细目与凭据</summary>'+paragraphs(details.slice(n))+'</details>':'';
    sheet(title+'　<small>'+m.summary(s)+'</small>',paragraphs(details.slice(0,n))+extra+choices(id,options)+footer,true);
  }
  function slotName(raw){
    try{
      const f=JSON.parse(raw);
      if(Number.isSafeInteger(f.ticks)&&Object.hasOwn(Reign.stories,f.scenario)){
        const site=f.version==='hexi-reign-2'?ReignFrontier.init(f.scenario,f):null;
        const place=(site?' · '+FrontierMap.sites[site.site].name+' '+site.seed:'')+(f.journal?.some(r=>r[1]==='living'&&r[2]==='register')?' · 立籍':'');
        return Reign.stories[f.scenario][0]+place+' · 已过 '+f.ticks+' 天';
      }
    }catch{}
    return '无法识别';
  }
  function show(id,arg){
    if(id==='archive'){
      const slots=['1','2','3'].map(slot=>{
        let label='空卷';
        const raw=readSlot(slot);
        if(raw)label=slotName(raw);
        return [slot,label,btn('save:'+slot,raw?'覆盖':'存入','action'),raw?btn('load:'+slot,'读档','action'):''];
      });
      const backups=[['month0','月初甲'],['month1','月初乙'],['year','年考前'],['invite','接诏前']]
        .filter(([slot])=>readSlot(slot))
        .map(([slot,name])=>[name,slotName(readSlot(slot)),btn('load:'+slot,'读档','action')]);
      const roll=backups.length?'<details><summary>自动备份 · 月初轮换与年考</summary>'+table(['节点','留存','续玩'],backups)+'</details>':'';
      sheet(key===social?'世情试局档案':key===expanded?'六曹试局档案':key===county?'民生试局档案':key===quarter?'街坊试局档案':key===trial?'城建试局档案':'任职档案','<p>'+date()+' · '+rank()+' · '+(failed?'本机存储失败，请导出。':window.hexiFiles?'已存入本机存档目录，保留上次写入的完整备份。':'自动保存于此浏览器。另起新局将替换自动进度，请先留档。')+'</p>'+
        table(['卷','留存','存档','续玩'],slots)+roll+(window.hexiFiles?btn('directory','打开存档目录','action'):'')+foot(['export','导出存档',true],['import','读入文件'],['restart','另赴新任']));return;
    }
    if(id==='desk'){
      if(s.review||s.ending)return show('career');
      if(!posted()&&s.water.status!=='settled')return show('water');
      if(!posted())return sheet('书案清简','<p>本日无待批公文。'+(s.reply?'州府批复尚需 '+(s.reply-s.turn)+' 日。':'查看账册、修建街坊，或快进到下一件大事。')+'</p>'+foot(['office','委派属官'],['next','下一事',true]));
      const c=posted(),[name,loc,desc]=ReignAffairs.subjects[c.kind];
      sheet(name,'<p>'+desc+'</p><p><b>限 '+(c.deadline-s.turn+1)+' 日内办结</b>。'+(c.evidence?'官契与证言相符，牙人擅改租额。':'逾期将损及治安、民心与考绩。')+'</p>'+
        choices('case',ReignAffairs.plan(s,c))+foot(['go:'+loc,'前往现场'],['office','查阅县情']),true);
    }else if(id==='career'){
      if(s.ending)return sheet('河西任职实录 · '+ReignCareer.summary(s),paragraphs(ReignCareer.record(s))+foot(['recall','历年舆图',true],['archive','存档与新局'],['close','回看河西']),true);
      moduleSheet(id,'仕途',foot(['record','任职实录'],['ledger','核账']));
    }else if(id==='record'){
      sheet('河西任职实录',paragraphs(ReignCareer.record(s))+foot(['recall','历年舆图',true],['career','返回仕途']),true);
    }else if(id==='economy')moduleSheet(id,'市易',foot(['go:market','东市'],['fields','田籍'],['ledger','核对收支']));
    else if(id==='water')moduleSheet(id,'东渠',foot(['go:mill','亲临渠首'],['field:1','柳湾田'],['field:5','桥头田'],['ledger','查账']));
    else if(id==='office'){
      sheet('官署与家计','<p>治安 <b>'+s.order+'</b>　边防 <b>'+s.defense+'</b>　人脉 '+s.influence+'　私银 '+s.privateMoney+' 两　驼行股本 '+s.fund+' 两</p>'+
        '<p>新案现由'+ReignAffairs.posts[s.officer]+'。已结 '+s.handled+' 案，逾期 '+s.missed+' 案。既有案件仍由你审理。</p>'+
        (s.review||s.ending?'':choices(id,ReignAffairs.options(s)))+foot(['go:court','县衙'],['go:garrison','西营'],['ledger','公私账簿']),true);
    }else if(id==='ledger'){
      sheet('公私账簿','<p>库银 '+s.money+' 两　官粮 '+s.grain+' 石　私银 '+s.privateMoney+' 两 · 近 450 笔</p>'+
        table(['日期','经手','库银','官粮','私银'],s.ledger.slice().reverse().map(r=>[r.date,r.label,...r.delta.map(signed)]))+foot(['water','东渠查账'],['economy','市易'],['log','县志']),true);
    }else if(id==='log'){
      sheet('河西县志','<p>近 400 条记事 · 新事在前</p>'+table(['日期','纪事'],s.log.slice().reverse().map(r=>[r.date,r.text]))+foot(['record','任职实录'],['ledger','账簿']),true);
    }else if(id==='fields'){
      sheet('东渠田籍','<p>全县 '+s.homes+' 户，渠下在册 120 户。<b>'+s.irrigated+' 户得水</b>。点田名看农户，点定位查看田色。</p>'+
        table(['田地','得水','缺粮','本年收成','巡田'],ReignEconomy.register(s).map(r=>[btn('field:'+r.field,r.label,'link'),r.water+'/'+r.homes,r.hungry+' 户',r.harvest+' 石',btn('visit:'+r.field,'定位 ↗','link')]))+foot(['water','东渠分水'],['economy','赈济调粮']),true);
    }else if(id==='field'){
      const row=ReignEconomy.register(s)[arg-1];
      sheet(row.label,'<p>第 '+arg+' 号田　'+row.water+' / '+row.homes+' 户得水　合存 '+row.grain+' 石</p>'+
        table(['户主','田况','存粮','现银','收入','收成'],s.families.filter(f=>f.field===+arg).map(f=>[f.name,f.hungry?'断粮 '+f.hungry+' 日':f.water?'得水':'待水',f.grain,f.money,f.income,f.harvest]))+
        '<p>粮以石计，银以两计。收入与收成为本年累计。</p>'+foot(['visit:'+arg,'前往田边',true],['fields','全册'],['water','水利'],['economy','赈济']),true);
    }
  }
  function endBuild(){
    building=false;
    document.body.classList.remove('constructing');
    ui.select('');
  }
  function beginBuild(tool=''){
    if(s.review||s.ending)return show('career');
    speed=0;folio.close();
    building=true;
    document.body.classList.add('constructing');
    ui.select(tool);
    paint();
  }
  function plan(plans){
    if(s.review||s.ending)return show('career');
    if(!plans.length)return notify('请在本县范围内分段营造');
    proposal=game.quote(plans);
    if(!proposal)return notify(plans.find(p=>p.reason)?.reason||ReignCity.reason(s,game.model,plans[0])||'此处无法施工');
    const q=proposal;
    const affordable=s.money>=q.money&&q.land?.ok!==false;
    const f=ReignEconomy.facilities[q.tool];
    let info=f?f.effect+'</p><p>月费 '+f.upkeep+' 两，月底预拨下月用度，缺银时停运。':effects[q.tool];
    if(s.living&&q.tool==='erase'){
      const residents=q.items.reduce((n,p)=>n+(ReignBorough.house(s,p.x,p.z)?.ids.length||0),0);
      if(residents)info+='</p><p><b>将迁移 '+residents+' 户。先找可负担的新宅，再回老坊，余户登记待安置。</b>';
    }
    if(s.living&&q.tool==='house')info+=' 可在「户籍」安置、改建、收租。';
    if(s.frontier){
      const effect=ReignFrontier.note(terrain.parts,plans[0],s.frontier.fields);
      if(effect)info+=' 本址为'+effect+'。';
      if(s.frontier.stage<3&&q.tool!=='erase'&&plans.some(p=>p.ok&&
        ((!s.frontier.ring&&ReignFrontier.touches(p,'inner'))||ReignFrontier.touches(p,'outer'))))
        info+='</p><p><b>此处占用备选防线。以后沿此线筑墙须先拆除。</b>';
    }
    const details=q.land?civic.pricing(q):'';
    sheet(CountyBuild.tools[q.tool].name+' · '+q.items.length+' 处','<p>'+info+'</p>'+details+'<p>用银 <b>'+q.money+' 两</b>，'+(affordable?'余银 '+(s.money-q.money)+' 两。':q.land?.ok===false?'请另选地块或方式。':'库银不足。')+
      (plans.length>q.items.length?'跳过 '+(plans.length-q.items.length)+' 处。':'')+'盖印即刻执行，不能撤销。</p>'+
      (affordable?foot(['close','改拟'],['approve','盖印',true]):foot(['close','改拟'])),!!details);
  }
  function inspect(place,item){
    if(memory)return true;
    if(s&&ReignDomains.locked(s)){domains.open('border');return true}
    if(s?.living&&item&&housing.inspect(item))return true;
    if(!s||!place)return false;
    if(s.frontier&&frontier.inspect(place))return true;
    const n=fields.find(place);
    if(n){show('field',n);return true}
    const id={mill:'water',canal:'water',store:'economy',shop:'economy',stall:'economy',yamen:'desk',barracks:'office'}[place.kind];
    if(id){show(id);return true}
    return false;
  }
  function change(module,id){
    const last=s.log.at(-1),year=s.year;
    if(!game.act(module,id))return notify('本次未能执行，请复核条件');
    if(['employment','education','living','civic'].includes(module)||module==='society'&&id.startsWith('town:'))refreshLayers();
    save();
    if(s.review?.stage==='invite')save('invite');
    if(module==='society'||module==='domains'||Object.hasOwn(ReignDomains.names,module)){
      if(module==='domains')display(game);
      speed=0;paint();return true;
    }
    if(['living','civic','land','employment','education'].includes(module)){
      if(module==='living'||module==='civic')display(game);
      paint();
      return true;
    }
    if(module==='build'||module==='frontier'){
      display(game);folio.close();paint();
      notify(s.log.at(-1).text);return;
    }
    if(s.living&&['city','case'].includes(module))display(game);
    if(s.review||s.ending)return show('career');
    if(year!==s.year){
      folio.close();paint();notify('新岁开印 · '+rank()+' · '+(s.drought?'旱情再临':'春耕在即'));return;
    }
    const stay=module==='water'&&['draft','balance'].includes(s.water.status)||module==='case'&&id==='probe'||
      module==='water'&&['audit','recover','patch'].includes(id);
    if(stay){
      show(module==='case'?'desk':module);
      if(s.log.at(-1)!==last&&module==='water'){
        const outcome=document.createElement('p');
        outcome.className='receipt';outcome.textContent=s.log.at(-1).text;
        $('#folio h2').after(outcome);
      }
      return;
    }
    folio.close();paint();
    if(s.log.at(-1)!==last)notify(s.log.at(-1).text);
  }
  function advance(count){
    if(ReignDomains.locked(s))return domains.open('border');
    if(s.review||s.ending)return show('career');
    const stage=s.frontier?.stage,revision=s.borough?.revision,work=s.borough?.project;
    const {paused}=game.advance(count,true,save);
    const finished=s.frontier&&s.frontier.stage!==stage;
    if(finished||revision!==s.borough?.revision)display(game);
    if(paused)speed=0;
    save();paint();
    if(s.review)show('career');
    else if(work&&!s.borough.project)notify(ReignBorough.levels[work.level].name+'落成 · 按 H 查看宅院');
    else if(finished)notify(s.log.at(-1).text);
    else if(paused&&posted())show('desk');
    else if(paused&&['divide','balance'].includes(s.water.status))show('water');
    else if(paused)notify(notice());
  }
  function dispatch(command){
    const [id,arg,value]=command.split(':');
    if(id!=='recover')rescue=null;
    if(s&&$('#arrival').hidden&&ReignDomains.locked(s)&&!['archive','write','save','load','recover','export','directory','restart','close','import'].includes(id))return domains.open('border');
    if(id==='directory')window.hexiFiles?.folder();
    else if(id==='social')societyTrial(arg);
    else if(id==='campaign')campaign(arg);
    else if(id==='intro')modal('掌一城，理六曹','<p>初次游玩选「河西小邑」。按 G 进入六曹，点「指引」从第一笔东渠工款开始。按 J 看家族、市情、官场和县史。日常书案、营造和民生仍在地图下方。</p><p>宽裕多 300 两、160 石，灾前 20 日提示。常制按剧本开局，提前 12 日示警，每次应灾拨粮 4 石。艰困少 180 两、110 石，提前 5 日示警，应灾拨粮 10 石。</p><p>可在六曹设置调整字号、静景、四季和音效。六曹试局独立留档。</p>');
    else if(id==='domains')arg==='society'?domains.society():domains.open(arg);
    else if(id==='trials')trials();
    else if(id==='livelihood')livelihood(arg);
    else if(id==='neighborhood')neighborhood();
    else if(id==='quarter')neighborhood(arg);
    else if(id==='trial')playTrial(arg);
    else if(id==='recall')recall(s.career.years.length);
    else if(id==='past')recall(yearIndex-1);
    else if(id==='later')recall(yearIndex+1);
    else if(id==='present')present();
    else if(id==='start'||id==='pioneer'){
      if(id==='pioneer'){
        if(!ReignFrontier.starts($('#story').value))$('#story').value='ruins';
        $('#story').onchange();
      }
      let origin=$('#origin').value;
      if(origin==='random')origin=Object.keys(Reign.origins)[Math.floor(Math.random()*4)];
      const story=$('#story').value;
      if(ReignFrontier.starts(story))return frontier.survey(story,origin);
      setWorld(Reign.campaign(story,origin,terrain.kind,null,difficulty()));
    }else if(id==='restart'){
      folio.close();speed=0;endBuild();startup();
    }else if(id==='load')restore(readSlot(arg),arg);
    else if(id==='recover')recover(arg);
    else if(id==='save'){
      if(readSlot(arg))sheet('覆盖存档','<p>将当前任职进度写入第 '+arg+' 卷，替换原记录。</p>'+foot(['archive','返回'],['write:'+arg,'确认覆盖',true]));
      else dispatch('write:'+arg);
    }else if(id==='write'){
      if(save(arg))show('archive');else message('存档未写入','无法在此设备保存，请先导出存档。');
    }else if(id==='import')$('#readReign').click();
    else if(id==='export'){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([game.file()],{type:'application/json'}));
      const place=s.frontier?FrontierMap.sites[s.frontier.site].name+s.frontier.seed+'-':'';
      a.download='河西守令-'+place+date()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    }else if(id==='close')folio.close();
    else if(id==='next'){folio.close();speed=elapsed=0;advance(360)}
    else if(id==='speed'||id==='pause'){
      if(!s.review&&!s.ending){speed=id==='speed'?Number(arg):speed?0:1;clock=performance.now();paint()}
    }else if(id==='act')change(arg,value);
    else if(id==='assess')plan(proposal.items.map((v,i)=>i?v:{...v,method:arg}));
    else if(id==='approve')change('build',proposal.items);
    else if(id==='go'||id==='visit'){
      endBuild();
      fly(id==='go'?sights[arg]:fields.place(Number(arg)));
    }else if(id==='build')beginBuild();
    else if(id==='town')domains.town(Number(arg));
    else if(id==='household')housing.person(Number(arg));
    else if(id==='worker')civic.open('employment',arg.includes('.')?arg:Number(arg));
    else if(id==='pupil')civic.open('education',arg.includes('.')?arg:Number(arg));
    else if(id==='housing')housing.open();
    else if(id==='civic')civic.open();
    else if(id==='done')endBuild();
    else show(id,arg);
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button[data-reign]');
    if(button&&!button.disabled)dispatch(button.dataset.reign);
  });
  window.addEventListener('keydown',e=>{
    if(!$('#arrival').hidden&&!folio.open){
      e.stopImmediatePropagation();return;
    }
    if(folio.open||!s||!$('#gallery').hidden)return;
    if(memory){
      if(e.key==='Escape'){e.stopImmediatePropagation();present()}
      return;
    }
    if(ReignDomains.locked(s)&&['KeyG','KeyH','KeyL','KeyF','Space'].includes(e.code)){
      e.preventDefault();domains.open('border');return;
    }
    if(e.code==='KeyJ'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat){
      e.preventDefault();domains.society();return;
    }
    if(e.code==='KeyG'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat){
      e.preventDefault();domains.open();return;
    }
    if(e.code==='KeyH'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat){
      e.preventDefault();housing.open();return;
    }
    if(e.code==='KeyL'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat){
      e.preventDefault();civic.open();return;
    }
    if(e.code==='KeyF'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat&&s.frontier){
      e.preventDefault();frontier.open();return;
    }
    if(e.key==='Escape'&&building&&!ui.tool)endBuild();
    if(!building&&e.code==='Space'&&e.target.tagName!=='BUTTON'&&!e.repeat){
      e.preventDefault();dispatch('pause');
    }
  },true);
  document.addEventListener('visibilitychange',()=>{clock=performance.now()});
  setInterval(()=>{
    const now=performance.now(),ms=now-clock;clock=now;
    if(!s||!speed||folio.open||document.hidden||!$('#gallery').hidden)return;
    elapsed+=ms*speed;
    if(elapsed>=20000){const days=Math.floor(elapsed/20000);elapsed%=20000;advance(days)}
  },120);
  startup();
  return {inspect,plan,beginBuild,effects,get state(){return s},get displayState(){return memory?.s||s},
    estimate:plans=>game.quote(plans),lookup:(x,z)=>!memory&&s&&(ReignDomains.locked(s)?(domains.open('border'),true):civic.open('land',{x,z})),
    extend:id=>change('city',id),drawRoute:frontier.drawRoute,draw:()=>{
    if(!s)return;
    ReignSeason.draw(memory?memory.s:s,cam,$('#overlay'));
    fields.draw(memory?memory.s:s);
    if(!memory){housing.draw();civic.draw()}
    const n=fields.find(terrain.at(Math.round(cam.view.x),Math.round(cam.view.z)));
    if(n&&cam.view.size<=22)$('#district').textContent=fields.place(n)[0];
  }};
}
