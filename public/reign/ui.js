'use strict';
function openReign({terrain,model,cam,folio,ui,dirty,sync,fly,notify,modal,startZoneBrush}){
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
    fly,pause:()=>{speed=0;paint()},endBuild,advance,beginBuild,startZoneBrush});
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
  const growthName=st=>st?.growth?(st.growth.stageName||globalThis.ReignGrowth?.stages?.[st.growth.stage]?.name||''):'';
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
      <div class="begin">${cont?btn('load:auto','继续任职','primary'):''}${btn('county','全县新图',cont?'':'primary')}${btn('import','读入存档')}</div>
      <div class="dm-sample">${btn('campaign','六曹试局　·　接掌河西 ›')}${btn('intro','玩法与难度')}</div>
      <div class="front-options">${btn('start','经典赴任')}${btn('pioneer','荒村勘图 ›')}${btn('livelihood','民生试局 ›')}${btn('neighborhood','街坊试局 ›')}${btn('trials','城建试局 ›','trial-link')}</div>
      <small>G 六曹　·　L 民生　·　H 户籍　·　空格行时</small>
    </div>`;
    const samples=$('#arrival .dm-sample');
    samples.querySelector('[data-reign=campaign]').textContent='六曹试局';
    samples.insertAdjacentHTML('afterbegin',btn('social','世情试局 ›'));
    $('#arrival small').textContent='G 六曹　·　J 世情簿　·　H 户籍　·　空格行时';
    const update=()=>{
      const story=$('#story').value;
      $('.premise').innerHTML=ReignCity.levels[ReignCity.initial(story)].name+' · '+Reign.stories[story][1]+'<br>'+(Reign.origins[$('#origin').value]?.[1]||'赴任时随机抽取一种出身');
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
    const previous=terrain.countyMap,front=terrain.frontier;
    if(next.s.map)terrain.setCountyMap(next.s.mapLayout||next.s.map,next.s.plan?.cleared||[]);
    else terrain.setFrontier(next.s.frontier);
    if(!model.restore(next.model.items())){
      if(previous)terrain.setCountyMap(previous);else terrain.setFrontier(front);
      throw Error('建设地籍无法复原');
    }
    ReignSeason.sync(next.s);
    sync(next.s);
  }
  function recall(index){
    const years=[0,...s.career.years.map(row=>row.year)];
    if(index<0||index>=years.length)return;
    speed=0;endBuild();hideCtx();folio.close();
    yearIndex=index;
    memory=ReignHistory.at(game,years[index],terrain.kind);
    display(memory);
    const past=memory.s;
    const place=past.map?(globalThis.CountyMap?.biomeById[past.map.biome]?.name||past.map.biome):'';
    const pastStage=growthName(past);
    document.body.classList.add('recalling');
    $('#rewind').hidden=false;
    $('#rewind').innerHTML='<div>'+btn('past','‹ 上年','',index===0?'disabled':'')+
      '<strong>'+(index?'第 '+past.year+' 年末':'上任之初')+'</strong>'+
      btn('later','次年 ›','',index===years.length-1?'disabled':'')+btn('present','回到当下')+
      '</div><small>旧影 · '+past.homes+' 户　自建 '+(model.items().length-(past.privateWorks?.lots.length||0))+' 处'+(past.living?'　民建 '+past.privateWorks.lots.length+' 处':'')+'　'+ReignCity.level(past).name+(place?' · '+place:'')+(pastStage?' · '+pastStage:'')+(past.frontier?' · '+ReignFrontier.levels[past.frontier.stage]:'')+'　得水 '+past.irrigated+' 户　库银 '+past.money+' 两</small>';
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
    if(memory){
      memory=null;$('#rewind').hidden=true;document.body.classList.remove('recalling');
    }
    game=next;s=game.s;speed=elapsed=0;domains.reset();
    effects.canal=s.domains?'从河流或旧渠连续引到田埂，每块田最多多灌两户。按 G 到水土灾荒勘验。':'缓解缺水田的减产，至多计 24 段。东渠水案另办。';
    $('#arrival').hidden=true;
    document.body.classList.remove('choosing');
    endBuild();hideCtx();folio.close();paint();save();
    if(s.review||s.ending)show('career');
    else if(ReignDomains.locked(s))domains.open('border');
    else if(s.frontier)fly([sights.city[0],0,1,s.frontier.stage?(s.frontier.ring==='inner'?36:55):29,.29,.83]);
    else if(s.map?.ink===true)fly(s.mapLayout.sights.gate||sights.city);
    else if(s.map)fly([sights.city[0],0,2,s.map.walled?46:34,.27,.85]);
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
    const previous=key;
    key=prefix;
    try{enterWorld(next);return true}
    catch(error){key=previous;throw error}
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
    speed=0;hideCtx();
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
    const stageLabel=growthName(s)||ReignCity.level(s).name;
    $('#hud header span').textContent=rank()+' · '+stageLabel+' · '+(key===normal?s.homes+' 户':key===expanded?'六曹试局':key===trial?'试局':key===county?'民生试局':'街坊试局');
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
        const v3=f.version==='hexi-reign-3'&&f.map?((globalThis.CountyMap?.biomeById[f.map?.biome]?.name||f.map?.biome||'')+' · '+(globalThis.CountyMap?.sizes[f.map?.size]?.name||f.map?.size||'')+' '+(f.map?.seed??'')):'';
        const place=(v3?' · '+v3:site?' · '+FrontierMap.sites[site.site].name+' '+site.seed:'')+(f.journal?.some(r=>r[1]==='living'&&r[2]==='register')?' · 立籍':'');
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
    speed=0;hideCtx();folio.close();
    building=true;
    document.body.classList.add('constructing');
    ui.select(tool);
    paint();
  }
  const infoEl=$('#info');
  infoEl?.querySelector('.cross')?.addEventListener('click',()=>hideCtx());
  const villageNames=[['willow','柳湾村'],['bridge','桥头村'],['spring','榆泉村'],['camp','新屯庄']];
  const ctxPlaceKinds=new Set([
    'yamen','court','barracks','camp','tent','shop','stall','inn','store','mill',
    'temple','hut','house','well','school','academy','clinic','workshop','watch',
    'granary','post','guild','bazaar','depot','inspect','customs','fort','wall',
    'gate','ruin','rock','tree','canal','river'
  ]);
  const legacyPlaceDesks={mill:'water',canal:'water',river:'water',store:'economy',stall:'economy',yamen:'desk',barracks:'office'};
  const legacyPlaceLabels={water:'东渠水利',economy:'市易总账',desk:'批阅书案',office:'官署军务'};
  let ctxHost=null,ctxTarget=null,ctxRendered=null;
  function ensureCtxStyle(){
    if($('#reignCtxStyle'))return;
    const st=document.createElement('style');
    st.id='reignCtxStyle';
    st.textContent=
      '#info.ctx-mode{width:min(308px,calc(100vw - 24px));max-height:max(180px,calc(100dvh - 320px));overflow-y:auto;overscroll-behavior:contain;padding:15px 16px 14px;z-index:4}'+
      '#info.ctx-mode>small,#info.ctx-mode>h2,#info.ctx-mode>p,#info.ctx-mode>#inspectAction,#info:not(.ctx-mode)>.ml-ctx-host{display:none}'+
      '#info.ctx-mode>.cross{top:9px;right:9px;z-index:2;background:#f7ebd0d8;border-radius:2px}'+
      '#info.ctx-mode .ml-ctx-head{padding-right:28px}'+
      '@media(max-width:660px){#info.ctx-mode{width:min(264px,calc(100vw - 18px));max-height:max(160px,calc(100dvh - 410px))}}';
    document.head.appendChild(st);
  }
  function ensureCtxHost(){
    if(!infoEl)return null;
    if(!ctxHost){
      ensureCtxStyle();
      ctxHost=document.createElement('div');
      ctxHost.className='ml-ctx-host';
      infoEl.appendChild(ctxHost);
    }
    return ctxHost;
  }
  function hideCtx(){
    ctxTarget=null;ctxRendered=null;
    if(!infoEl)return;
    infoEl.classList.remove('ctx-mode');
    if(ctxHost)ctxHost.innerHTML='';
  }
  function parseNumericId(raw){
    if(Number.isSafeInteger(raw))return raw;
    if(typeof raw==='string'){
      const m=/:(\d+)$/.exec(raw);
      if(m)return Number(m[1]);
      if(/^\d+$/.test(raw))return Number(raw);
    }
    return undefined;
  }
  function parseCmd(raw){
    if(typeof raw!=='string')return raw;
    const t=raw.trim();
    if(t.startsWith('{')||t.startsWith('[')){
      try{return JSON.parse(t)}catch{return raw}
    }
    return raw;
  }
  function normalizeEntityTarget(entity){
    if(!entity||typeof entity!=='object')return null;
    if(entity.kind==='caravan'){
      const c=entity.caravan||entity;
      return {kind:'caravan',caravan:{
        ...c,
        id:parseNumericId(c.id)??c.id,
        public:!!(c.public??c.isPublic),
        route:c.routeName||(typeof c.route==='string'?c.route:''),
        grain:c.grain??c.qty??0
      }};
    }
    if(entity.kind==='walker'||entity.kind==='person'){
      const p=entity.person||entity;
      const paired=/^(\d+)\.(\d+)$/.exec(p.id);
      const pid=Number.isSafeInteger(p.personId)?p.personId:paired?+paired[1]:parseNumericId(p.id);
      return {kind:'person',person:{...p,id:pid,mid:p.mid??(paired?+paired[2]:null)}};
    }
    return null;
  }
  function detectVillage(place){
    if(!place)return null;
    if(place.kind==='village'){
      const id=place.villageId||villageNames.find(([,n])=>place.label?.includes(n))?.[0]||'willow';
      const name=place.label||villageNames.find(([k])=>k===id)?.[1]||'聚落';
      return {kind:'village',villageId:id,name,x:place.x,z:place.z};
    }
    if(!['road','house','hut'].includes(place.kind)||!place.label)return null;
    const hit=villageNames.find(([,n])=>place.label.includes(n));
    return hit?{kind:'village',villageId:hit[0],name:hit[1],x:place.x,z:place.z}:null;
  }
  function renderCtx(){
    const ml=globalThis.countyMapLayers;
    if(!ml?.buildContext||!ml?.renderContextHtml||!ctxTarget||!s||!game)return false;
    const host=ensureCtxHost();
    if(!host)return false;
    const ctx=ml.buildContext(ctxTarget,s,game.model,game.ground||terrain.kind);
    if(!ctx||ctx.kind==='empty')return false;
    if(ctxTarget.kind==='building'&&!ctxTarget.item&&ctxTarget.place){
      const deskId=legacyPlaceDesks[ctxTarget.place.kind];
      if(deskId&&!ctx.actions.some(a=>a.nav===deskId)){
        ctx.actions.unshift({id:deskId,label:legacyPlaceLabels[deskId],primary:true,disabled:false,reason:'',module:deskId,cmd:'',nav:deskId});
      }
    }
    ctxRendered=ctx;
    host.innerHTML=ml.renderContextHtml(ctx);
    infoEl.classList.add('ctx-mode');
    infoEl.hidden=false;
    return true;
  }
  function showCtx(target){
    ctxTarget=target;
    if(!renderCtx()){hideCtx();return false}
    return true;
  }
  function planErase(target){
    const it=target?.item;
    const x=it?.x??target?.place?.x,z=it?.z??target?.place?.z;
    if(it&&Number.isFinite(x)&&Number.isFinite(z)){
      const erasure=game.model.plan('erase',x,z);
      if(erasure?.ok){plan([erasure]);return true}
    }
    beginBuild('erase');
    return true;
  }
  function openCtxNav(nav,pid){
    if(!nav)return false;
    if(nav==='housing'){ctxTarget?.item?housing.open(ctxTarget.item):housing.open();return true}
    if(nav==='employment'){civic.open('employment',pid);return true}
    if(nav==='education'){civic.open('education',pid);return true}
    if(nav==='frontier'){frontier.open();return true}
    if(nav==='domains:villages'&&pid&&domains.villages){domains.villages(pid);return true}
    if(nav.startsWith('tenure:')){
      const [tx,tz]=nav.slice(7).split(',').map(Number);
      if(Number.isFinite(tx)&&Number.isFinite(tz)){civic.open('land',{x:tx,z:tz});return true}
      civic.open('land');return true;
    }
    if(nav.startsWith('domains:')){domains.open(nav.slice(8));return true}
    if(nav==='domains'){domains.open();return true}
    if(nav.startsWith('build:')){
      const tool=nav.slice(6);
      if(tool==='erase')return planErase(ctxTarget);
      if(tool&&Object.hasOwn(CountyBuild.tools,tool)){beginBuild(tool);return true}
    }
    if(nav==='field'&&ctxTarget?.fieldId){show('field',ctxTarget.fieldId);return true}
    if(['fields','economy','water','office','desk','career','log'].includes(nav)){show(nav);return true}
    return false;
  }
  function runCtxAct(mod,cmd){
    if(!game||!s)return false;
    const silentInChange=mod==='domains'||Object.hasOwn(ReignDomains.names,mod)||['living','civic','land','employment','education'].includes(mod);
    const prevLog=s.log.at(-1);
    const ok=change(mod,cmd);
    if(ok){
      ReignSeason?.tone?.('seal');
      if(silentInChange&&s.log.at(-1)!==prevLog)notify(s.log.at(-1).text);
      if(!folio.open&&!s.review&&!s.ending&&ctxTarget)renderCtx();
      return true;
    }
    return false;
  }
  function handleCtxAction(btn){
    if(!s||!game)return;
    const id=btn.dataset.ctxId||'';
    const rawMod=btn.dataset.ctxModule||'';
    const rawCmd=btn.dataset.ctxCmd||'';
    const nav=btn.dataset.ctxNav||'';
    const cmd=parseCmd(rawCmd);
    const pid=ctxTarget?.kind==='person'?ctxTarget.person?.id:undefined;
    // 户号是整数，其他成员的点分工号和学号必须按原字符串传入民生册。
    function rosterTarget(module){
      if(pid){
        const key=typeof cmd==='string'&&/^(?:assign|enroll):(\d+\.\d+)$/.exec(cmd);
        return key?key[1]:pid;
      }
      const place=ctxTarget?.item||ctxTarget?.place;
      if(!place)return;
      const list=module==='education'?s.education?.schools:s.employment?.sites;
      const site=list?.find(v=>v.x===place.x&&v.z===place.z);
      if(site)return module==='education'?{key:site.key}:{x:site.x,z:site.z};
    }
    if(rawMod==='map-layers'&&typeof cmd==='string'&&cmd.startsWith('layer:')){
      const layerId=cmd.slice(6);
      const lb=/^[a-z]+$/.test(layerId)?document.querySelector('.ml-root [data-layer="'+layerId+'"]'):null;
      if(lb){
        if(document.querySelector('.ml-drawer')?.hidden)document.querySelector('.ml-toggle')?.click();
        lb.click();
      }else notify('舆图图层暂未启用');
      return;
    }
    if(rawMod==='camera'&&typeof cmd==='string'&&cmd.startsWith('focus:')){
      const [fx,fz]=cmd.slice(6).split(',').map(Number);
      if(Number.isFinite(fx)&&Number.isFinite(fz))fly([ctxRendered?.title||'实地察看',fx,fz,15,.28,.9]);
      return;
    }
    if(id==='clear'){
      if(ctxTarget?.item){planErase(ctxTarget);return}
      if(ctxTarget?.place?.id&&(s.plan||s.frontier)){
        if(runCtxAct(s.plan?'plan':'frontier','clear:'+ctxTarget.place.id)){
          hideCtx();if(infoEl)infoEl.hidden=true;
        }
        return;
      }
      if(ctxTarget?.place&&(s.plan||s.frontier)&&frontier.inspect(ctxTarget.place))return;
      notify('此处为原有地物，不可清障');
      return;
    }
    if(id==='erase'||cmd==='build:erase'){planErase(ctxTarget);return}
    if(typeof cmd==='string'&&cmd.startsWith('build:')){
      const tool=cmd.slice(6);
      if(tool&&Object.hasOwn(CountyBuild.tools,tool)){beginBuild(tool);return}
    }
    if(id==='relocate'||rawMod==='housing'){
      if(pid&&s.living?.people?.some(p=>p.id===pid)){housing.person(pid);return}
      housing.open(ctxTarget?.item||undefined);return;
    }
    if(id==='job'||(rawMod==='employment'&&(!cmd||(typeof cmd==='string'&&cmd.startsWith('assign:'))))){
      civic.open('employment',rosterTarget('employment'));return;
    }
    if(id==='school'||(rawMod==='education'&&(!cmd||(typeof cmd==='string'&&cmd.startsWith('enroll:'))))){
      civic.open('education',rosterTarget('education'));return;
    }
    if(rawMod==='domains'&&typeof cmd==='string'&&Object.hasOwn(ReignDomains.names,cmd)){
      domains.open(cmd);return;
    }
    if(rawMod==='villages'&&typeof cmd==='string'&&cmd.startsWith('aid:')){
      const area=cmd.slice(4);
      if(['willow','bridge','other'].includes(area)){
        if(!s.domains||!s.watershed){domains.open('villages');return}
        runCtxAct('watershed',cmd);return;
      }
      domains.open('villages');return;
    }
    if(rawMod==='education'&&cmd==='auto'){
      const x=ctxTarget?.item?.x??ctxTarget?.place?.x,z=ctxTarget?.item?.z??ctxTarget?.place?.z;
      const sc=s.education?.schools?.find(v=>v.x===x&&v.z===z);
      if(s.tenure&&sc){runCtxAct('education','delegate:'+sc.key);return}
      civic.open('education');return;
    }
    if(rawMod==='borough'&&typeof cmd==='string'){
      const m=/^upgrade:(-?\d+),(-?\d+)$/.exec(cmd);
      if(m){
        if(!s.living){housing.open(ctxTarget?.item||undefined);return}
        runCtxAct('living','upgrade:'+m[1]+':'+m[2]);return;
      }
    }
    if(rawMod==='frontier'&&typeof cmd==='string'&&cmd.startsWith('wall:')){
      if(s.frontier||s.plan)frontier.open();else show('office');
      return;
    }
    if(rawMod&&cmd!==''&&cmd!=null){
      const arg=typeof cmd==='string'&&cmd.startsWith(rawMod+':')?cmd.slice(rawMod.length+1):cmd;
      if(rawMod==='watershed'||rawMod==='villages'){
        if(!s.domains){domains.open(rawMod);return}
        runCtxAct(rawMod,arg);return;
      }
      if(rawMod==='education'||rawMod==='employment'){
        if(!s.tenure){civic.open(rawMod,pid);return}
        runCtxAct(rawMod,arg);return;
      }
      if(rawMod==='living'||rawMod==='civic'||rawMod==='land'){
        if(!s.living&&rawMod==='living'){housing.open();return}
        if(!s.tenure&&(rawMod==='civic'||rawMod==='land')){civic.open();return}
        runCtxAct(rawMod,arg);return;
      }
      if(rawMod==='economy'||rawMod==='water'||rawMod==='office'||rawMod==='career'){
        runCtxAct(rawMod,arg==='release'?'relief':arg);return;
      }
    }
    openCtxNav(nav,pid);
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
  function inspect(place,item,entity,pos){
    hideCtx();
    if(memory)return true;
    if(s&&ReignDomains.locked(s)){domains.open('border');return true}
    if(!s)return false;
    if(entity){
      const target=normalizeEntityTarget(entity);
      if(target&&showCtx(target))return true;
      if(target?.kind==='person'&&target.person?.id&&s.living?.people?.some(p=>p.id===target.person.id)){
        housing.person(target.person.id);return true;
      }
      if(target?.kind==='caravan'){show('economy');return true}
      return false;
    }
    if(item){
      if(s.living&&housing.inspect(item))return true;
      const target=item.tool==='farm'?{kind:'field',item}:{kind:'building',item};
      return showCtx(target);
    }
    if(!place)return false;
    if((s.frontier||s.plan)&&frontier.inspect(place))return true;
    const n=fields.find(place)||(place.kind==='field'&&Number.isInteger(place.fieldId)?place.fieldId:0);
    if(n){
      if(showCtx({kind:'field',fieldId:n,mark:place}))return true;
      show('field',n);return true;
    }
    const village=detectVillage(place);
    if(village&&showCtx(village))return true;
    if(ctxPlaceKinds.has(place.kind)){
      const mark=(place.kind==='canal'||place.kind==='river')&&pos&&Number.isFinite(pos.x)&&Number.isFinite(pos.z)
        ?{...place,x:pos.x,z:pos.z}:place;
      if(showCtx({kind:'building',place:mark}))return true;
    }
    const id={mill:'water',canal:'water',store:'economy',shop:'economy',stall:'economy',yamen:'desk',barracks:'office'}[place.kind];
    if(id){show(id);return true}
    return false;
  }
  function change(module,id){
    if(!game)return false;
    const last=s.log.at(-1),year=s.year;
    if(!game.act(module,id))return notify('本次未能执行，请复核条件');
    const town=module==='society'&&id.startsWith('town:');
    if(['employment','education','living','civic'].includes(module)||town)refreshLayers();
    save();
    if(s.review?.stage==='invite')save('invite');
    if(module==='society'||module==='domains'||Object.hasOwn(ReignDomains.names,module)){
      if(module==='domains'||town)display(game);
      speed=0;paint();return true;
    }
    if(['living','civic','land','employment','education'].includes(module)){
      if(module==='living'||module==='civic'||module==='employment'||module==='education')display(game);
      paint();
      return true;
    }
    if(module==='plan'){
      display(game);paint();
      if(typeof id==='string'&&(id.startsWith('autoWall:')||id.startsWith('upgrade:')))folio.close();
      notify(s.log.at(-1).text);return true;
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
    const stage=s.frontier?.stage,planProj=s.plan?.project,revision=s.borough?.revision,work=s.borough?.project,growthStage=s.growth?.stage;
    const {paused}=game.advance(count,true,save);
    const finished=s.frontier&&s.frontier.stage!==stage;
    const planFinished=!!(planProj&&!s.plan?.project);
    const growthChanged=growthStage!==s.growth?.stage;
    const growthPromoted=s.growth&&Number.isFinite(growthStage)&&s.growth.stage>growthStage;
    if(finished||planFinished||revision!==s.borough?.revision||growthChanged)display(game);
    if(paused)speed=0;
    save();paint();
    if(s.review)show('career');
    else if(work&&!s.borough.project)notify(ReignBorough.levels[work.level].name+'落成 · 按 H 查看宅院');
    else if(finished||planFinished)notify(s.log.at(-1).text);
    else if(paused&&posted()){if(growthPromoted)notify('城貌进阶 · 已晋为「'+(growthName(s)||s.growth.stage)+'」');show('desk');}
    else if(paused&&['divide','balance'].includes(s.water.status)){if(growthPromoted)notify('城貌进阶 · 已晋为「'+(growthName(s)||s.growth.stage)+'」');show('water');}
    else if(growthPromoted)notify('城貌进阶 · 已晋为「'+(growthName(s)||s.growth.stage)+'」');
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
    else if(id==='county'){
      const storySelect=$('#story'),originSelect=$('#origin');
      const story=storySelect&&Object.hasOwn(Reign.stories,storySelect.value)?storySelect.value:'town';
      let origin=originSelect?.value||'random';
      if(origin==='random')origin=Object.keys(Reign.origins)[Math.floor(Math.random()*Object.keys(Reign.origins).length)];
      if(!Object.hasOwn(Reign.origins,origin))origin='scholar';
      return frontier.surveyV3(story,origin);
    }else if(id==='start'||id==='pioneer'){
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
      const place=s.map?(globalThis.CountyMap?.biomeById[s.map.biome]?.name||s.map.biome)+'-'+(globalThis.CountyMap?.sizes[s.map.size]?.name||s.map.size)+'-'+s.map.seed+'-':s.frontier?FrontierMap.sites[s.frontier.site].name+s.frontier.seed+'-':'';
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
    const ctxBtn=e.target.closest('button[data-ctx-id]');
    if(ctxBtn&&!ctxBtn.disabled&&infoEl?.contains(ctxBtn)){handleCtxAction(ctxBtn);return}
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
    if(e.code==='KeyF'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat&&(s.frontier||s.plan)){
      e.preventDefault();frontier.open();return;
    }
    if(e.key==='Escape'&&!building&&infoEl&&!infoEl.hidden&&infoEl.classList.contains('ctx-mode')){
      e.preventDefault();hideCtx();infoEl.hidden=true;return;
    }
    if(e.key==='Escape'&&building&&!ui.tool&&!ui.zoneBrush)endBuild();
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
  return {inspect,plan,beginBuild,act:change,effects,get state(){return s},get displayState(){return memory?.s||s},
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
