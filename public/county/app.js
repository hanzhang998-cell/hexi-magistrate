'use strict';

function openCounty(){
  const $=selector=>document.querySelector(selector);
  const canvas=$('#landscape'),folio=$('#folio'),info=$('#info');
  const terrain=countyTerrain(),cam=countyView(()=>terrain.bounds);
  const primary=countyGraphics(canvas,terrain,cam);
  let graphics=primary,illustration;
  const governing=!!globalThis.Reign&&(document.body.hasAttribute('data-reign')||new URLSearchParams(location.search).has('play'));
  const work=governing?{model:CountyBuild.create(terrain.kind),back:[],forward:[],warning:()=>''}:countyWorks(terrain);
  const {model}=work;
  let reign,book;
  const atlas=countyAtlas(terrain,cam,$('#miniMap'),$('#overlay'),fly,primary.low);
  const ui={tool:'',rotation:0,zoneBrush:'',zoneDrag:null,dirty,model,hideInfo,select,inspect,build,history,turn,atlas:showAtlas,help,
    pick:(u,v)=>graphics.pick?.(u,v),blocked:()=>folio.open};
  const controls=countyControls(canvas,cam,ui);
  const {tools}=CountyBuild;
  let toastTimer,changed=true,activeUntil=0,plotNo=0;
  let frameId=0,wakeTimer=0,drawing=false,synced,syncedKey='',overlayScene,wallTopoKey='',wallTopoCache=null;
  let activeLayerData=null,lastSyncedLayerData=null,lastHoverText='',lastAutoKey=null;
  function layerBounds(){
    const b=terrain.bounds;
    const hx=b?.halfX??b?.x??68,hz=b?.halfZ??b?.z??55;
    return {minX:-hx,maxX:hx,minZ:-hz,maxZ:hz};
  }
  function resolveTod(mode){
    if(mode!=='auto')return mode==='dusk'||mode==='night'?mode:'day';
    const st=reign?.displayState;
    if(Number.isFinite(st?.day)){
      return ['day','dusk','night'][((Math.floor(st.day)-1)%3+3)%3];
    }
    const season=document.documentElement.dataset.season;
    return season==='autumn'?'dusk':season==='winter'?'night':'day';
  }
  function applyTod(mode){
    const next=resolveTod(mode);
    if(document.documentElement.dataset.tod!==next){
      document.documentElement.dataset.tod=next;
    }
    lastAutoKey=mode==='auto'?((reign?.displayState?.day??'')+'|'+(document.documentElement.dataset.season||'')):null;
  }
  function setHoverText(text){
    const next=text||'';
    if(next===lastHoverText)return;
    lastHoverText=next;
    layers?.setHover(next);
  }
  const layers=globalThis.countyMapLayers?.mount({
    hud:$('#hud'),
    onLayer(id){
      if(!id){
        activeLayerData=null;
        lastSyncedLayerData=null;
        atlas.setLayer(null);
        layers?.sync(null);
      }
      setHoverText('');
      dirty();
    },
    onTod(tod){
      applyTod(tod);
      dirty();
    },
    onClose(){dirty()}
  })||null;
  ui.onHover=c=>{
    if(!layers||!c||!activeLayerData){setHoverText('');return}
    setHoverText(globalThis.countyMapLayers?.describeCell?.(activeLayerData,c.x,c.z)||'');
  };
  function wake(){
    if(drawing||frameId||document.hidden)return;
    clearTimeout(wakeTimer);
    frameId=requestAnimationFrame(frame);
  }
  function dirty(moving=false){
    changed=true;
    if(moving)activeUntil=performance.now()+160;
    wake();
  }
  function notify(message){
    const toast=$('#toast');
    toast.textContent=message;toast.hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,2100);
  }
  function hideInfo(){info.hidden=true}
  function pop4(m){return (m&1)+((m>>1)&1)+((m>>2)&1)+((m>>3)&1)}
  function decorateWalls(s,list){
    const RP=globalThis.ReignPlan;
    if(!s?.plan||!RP)return list;
    let hasWall=false,geomSig='';
    for(let i=0;i<list.length;i++){
      const it=list[i];
      if(it&&(it.tool==='wall'||it.tool==='gate')){
        hasWall=true;
        geomSig+=it.tool[0]+it.x+','+it.z+','+(it.w||1)+'x'+(it.d||1)+','+(it.rotation||0)+';';
      }
    }
    if(!hasWall)return list;
    let topo=null;
    const CCO=globalThis.CountyCityOverlay;
    if(CCO&&typeof CCO.wallTopology==='function'){
      const tKey=terrain.revision+'|'+geomSig;
      if(tKey!==wallTopoKey){
        wallTopoCache=CCO.wallTopology(list,terrain,s.plan.wallLevels,terrain.bounds);
        wallTopoKey=tKey;
      }
      topo=wallTopoCache;
    }
    return list.map(it=>{
      if(!it||(it.tool!=='wall'&&it.tool!=='gate'))return it;
      const wallStage=RP.wallLevel(s,it.x,it.z,model,terrain.kind);
      const entry=topo?topo.get(it.x+','+it.z):null;
      const corner=!!(it.tool==='wall'&&entry&&(entry.corner||entry.junction||pop4(entry.mask)===1));
      return {...it,wallStage,corner};
    });
  }
  function buildScaffolds(s){
    const out=[];
    if(!s)return out;
    const turn=s.turn||0;
    if(s.water?.status==='building'){
      const mx=sights.mill?sights.mill[1]:44,mz=sights.mill?sights.mill[2]:14;
      const rem=Number.isFinite(s.water.deadline)?Math.max(0,s.water.deadline-turn):3;
      out.push({x:mx,z:mz,w:3,d:3,progress:Math.max(.2,Math.min(.9,1-rem/10))});
    }
    if(s.borough?.project){
      const bp=s.borough.project;
      const rem=Number.isFinite(bp.finish)?Math.max(0,bp.finish-turn):2;
      out.push({x:bp.x,z:bp.z,w:3,d:3,progress:Math.max(.2,Math.min(.95,1-rem/12))});
    }
    if(s.frontier?.project){
      const fp=s.frontier.project;
      const ringKey=fp.ring||s.frontier.ring||'inner';
      const ring=globalThis.FrontierMap?.rings?.[ringKey]||(ringKey==='outer'?{x:23,z:19}:{x:13,z:11});
      const days=Math.max(1,fp.days||1);
      const start=Number.isFinite(fp.finish)?fp.finish-days+1:turn;
      const progress=Math.max(.15,Math.min(.95,(turn-start+.5)/days));
      const rx=ring.x,rz=ring.z,hx=Math.round(rx*.5),hz=Math.round(rz*.5);
      const pts=[[-rx,-rz],[hx,-rz],[rx,-rz],[rx,hz],[rx,rz],[-hx,rz],[-rx,rz],[-rx,-hz]];
      for(let i=0;i<pts.length;i++){
        out.push({x:pts[i][0],z:pts[i][1],w:2,d:2,progress});
      }
    }
    const cells=s.plan?.project?.cells;
    if(Array.isArray(cells)&&cells.length){
      const pp=s.plan.project;
      const days=Math.max(1,pp.days||1);
      const start=Number.isFinite(pp.start)?pp.start:(Number.isFinite(pp.finish)?pp.finish-days+1:turn);
      const progress=Math.max(.15,Math.min(.95,(turn-start+.5)/days));
      const count=Math.min(16,cells.length);
      for(let i=0;i<count;i++){
        const idx=count===1?0:Math.floor(i*(cells.length-1)/(count-1));
        const c=cells[idx];
        out.push({x:c.x,z:c.z,w:2,d:2,progress});
      }
    }
    return out;
  }
  function sync(scene){
    book?.label();
    // 试局和历年舆图可共用一套地形，但田签及灾情只属于当前读入的世界。
    if(scene&&scene!==overlayScene){
      overlayScene=scene;
      atlas.resetOverlay();
    }
    const s=scene||reign?.displayState||null;
    const rawItems=governing?ReignBorough.decorate(s,model.items()):model.items();
    const items=decorateWalls(s,rawItems);
    const scaffolds=buildScaffolds(s);
    const entities=s&&globalThis.ReignGrowth?.bindEntities?ReignGrowth.bindEntities(s,model,terrain.kind):null;
    const cleared=Array.isArray(s?.plan?.cleared)?s.plan.cleared:[];
    // 预置门墙的等级保存在民政档，不改变原图的可复现地籍。
    const masonry=s?.plan?.wallLevels;
    const fort=terrain.countyMap?.marks?.filter(m=>m.kind==='wall'||m.kind==='gate')||[];
    const stages=fort.map(m=>masonry?.[m.x+','+m.z]||m.stage||2);
    const meta={scaffolds,entities,cleared,stages,growthStage:s?.growth?.stage||0};
    let wallSig='';
    for(let i=0;i<items.length;i++){
      const it=items[i];
      if(it?.wallStage!=null)wallSig+=it.x+','+it.z+':'+it.wallStage+(it.corner?'c':'')+';';
    }
    const entSig=entities?JSON.stringify(entities):'';
    // 买地、换租或读档可能只改账册。地籍、入住标记及模型相同时保留几何与日影。
    const key=[terrain.revision,JSON.stringify(items),wallSig,stages.join(''),meta.growthStage,s?.plan?.project?.finish||0,cleared.length,
      s?.borough?.project?.finish||0,s?.frontier?.project?.finish||0,s?.water?.status||'',scaffolds.length,entSig].join('/');
    if(graphics!==synced||key!==syncedKey){
      if(terrain.isV3 && entities)meta.entities=InkPaths.route(terrain.countyMap,items,entities);
      graphics.sync(items,meta);atlas.sync(items);
      synced=graphics;syncedKey=key;lastScene='';
    }
    $('#undo').disabled=!work.back.length;
    $('#redo').disabled=!work.forward.length;
    hideInfo();dirty();
  }
  function fly(place){
    folio.close();hideInfo();controls.reset();cam.go(place);if(document.documentElement.hasAttribute('data-still'))cam.advance(Infinity);dirty(true);
  }
  let returnView=null,viewIndex=0;
  const gallery=$('#gallery');
  function visit(index){
    if(!returnView){
      const {name,x,z,size,a,p}=cam.view;
      returnView=[name,x,z,size,a,p];
      $('#hud').classList.add('touring');gallery.hidden=false;
    }
    const total=terrain.views.length;
    viewIndex=(index+total)%total;
    const scene=terrain.views[viewIndex];
    $('#gallery small').textContent='建筑近赏　'+(viewIndex+1)+' / '+total;
    $('#gallery strong').textContent=scene[0];
    fly(scene);
  }
  function endTour(){
    if(!returnView)return;
    $('#hud').classList.remove('touring');gallery.hidden=true;
    fly(returnView);returnView=null;
  }
  $('#tour').onclick=()=>visit(0);
  $('#prevView').onclick=()=>visit(viewIndex-1);
  $('#nextView').onclick=()=>visit(viewIndex+1);
  $('#endTour').onclick=endTour;
  window.addEventListener('keydown',e=>{
    if(!returnView||folio.open)return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat)visit(viewIndex+(e.key==='ArrowLeft'?-1:1));
    }
  },true);
  const names={view:'察看',road:'石路',canal:'水渠',bridge:'木桥',wall:'城墙',gate:'门楼',house:'民居',shop:'商铺',farm:'农田',tree:'胡杨',erase:'拆除'};
  for(const [id,name] of Object.entries(names)){
    const btn=document.createElement('button');
    btn.type='button';btn.dataset.tool=id==='view'?'':id;
    btn.innerHTML='<i data-icon="'+id+'"></i>'+name;
    btn.title=tools[id]?.desc||'拖动游览，点选地物查看详情';
    btn.onclick=()=>select(btn.dataset.tool);
    $('#palette').append(btn);
  }
  const openMap=document.createElement('button');
  openMap.innerHTML='<i data-icon="map"></i>舆图';
  openMap.id='mobileMap';openMap.onclick=showAtlas;
  $('#palette').append(openMap);
  countyIcons();
  let zonePointerId=null;
  function endZoneBrush(silent=false){
    if(!ui.zoneBrush&&!ui.zoneDrag)return;
    ui.zoneBrush='';ui.zoneDrag=null;zonePointerId=null;
    canvas.style.cursor='';
    if(!silent)notify('已退出划区');
    dirty();
  }
  function startZoneBrush(zoneId){
    const RP=globalThis.ReignPlan;
    if(zoneId!=='clear'&&!(RP&&Object.hasOwn(RP.zones,zoneId)))return;
    if(!reign&&!terrain.isV3){notify('请先切换至全县舆图后再划区');return}
    select('');
    ui.zoneBrush=zoneId;ui.zoneDrag=null;
    canvas.style.cursor='crosshair';
    const name=zoneId==='clear'?'清除划区':RP.zones[zoneId].name;
    notify('拖动划定「'+name+'」，按 Esc 或右键结束');
    dirty();
  }
  function zoneCellAt(ev){
    const p=cam.point(ev.clientX,ev.clientY),b=terrain.bounds;
    const minX=b.minX??-(b.halfX??b.x??68),maxX=b.maxX??(b.halfX??b.x??68);
    const minZ=b.minZ??-(b.halfZ??b.z??55),maxZ=b.maxZ??(b.halfZ??b.z??55);
    return {x:Math.max(minX,Math.min(maxX,Math.round(p.x))),z:Math.max(minZ,Math.min(maxZ,Math.round(p.z)))};
  }
  window.addEventListener('pointerdown',e=>{
    if(!ui.zoneBrush||folio.open||e.target!==canvas)return;
    if(e.button===2){e.preventDefault();e.stopImmediatePropagation();endZoneBrush();return}
    if(e.button===1||e.shiftKey)return;
    if(e.button!==0)return;
    e.preventDefault();e.stopImmediatePropagation();
    hideInfo();cam.stop();
    zonePointerId=e.pointerId;
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    const c=zoneCellAt(e);
    ui.zoneDrag={x1:c.x,z1:c.z,x2:c.x,z2:c.z,zoneId:ui.zoneBrush};
    dirty();
  },true);
  window.addEventListener('pointermove',e=>{
    if(zonePointerId===null||e.pointerId!==zonePointerId||!ui.zoneDrag)return;
    e.preventDefault();e.stopImmediatePropagation();
    const c=zoneCellAt(e);
    if(c.x!==ui.zoneDrag.x2||c.z!==ui.zoneDrag.z2){
      ui.zoneDrag.x2=c.x;ui.zoneDrag.z2=c.z;dirty();
    }
  },true);
  window.addEventListener('pointerup',e=>{
    if(zonePointerId===null||e.pointerId!==zonePointerId)return;
    e.preventDefault();e.stopImmediatePropagation();
    const drag=ui.zoneDrag;
    ui.zoneDrag=null;zonePointerId=null;
    try{canvas.releasePointerCapture(e.pointerId)}catch{}
    if(!drag)return;
    const {x1,z1,x2,z2,zoneId}=drag;
    if(reign&&reign.state?.plan){
      reign.act('plan','zone:'+zoneId+':'+x1+':'+z1+':'+x2+':'+z2);
    }else if(work.setZones){
      const next={...(work.zones?.()||{})};
      const minX=Math.min(x1,x2),maxX=Math.max(x1,x2),minZ=Math.min(z1,z2),maxZ=Math.max(z1,z2);
      let count=0;
      for(let zz=minZ;zz<=maxZ;zz++)for(let xx=minX;xx<=maxX;xx++){
        const k=xx+','+zz;
        if(zoneId==='clear'){if(Object.hasOwn(next,k)){delete next[k];count++}}
        else if(next[k]!==zoneId){next[k]=zoneId;count++}
      }
      work.setZones(next);
      const RP=globalThis.ReignPlan;
      notify((zoneId==='clear'?'清除划区':'划定'+(RP?.zones[zoneId]?.name||'坊区'))+' · '+count+' 格');
    }
    dirty();
  },true);
  window.addEventListener('pointercancel',e=>{
    if(zonePointerId===null||e.pointerId!==zonePointerId)return;
    ui.zoneDrag=null;zonePointerId=null;dirty();
  },true);
  window.addEventListener('contextmenu',e=>{
    if(ui.zoneBrush&&e.target===canvas){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  window.addEventListener('keydown',e=>{
    if(ui.zoneBrush&&!folio.open&&e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();endZoneBrush();
    }
  },true);
  function select(tool){
    if(tool&&terrain.frontier){
      const lock=ReignFrontier.limits(terrain.frontier,tool);
      if(lock){notify(lock);return}
    }
    if(returnView)endTour();
    endZoneBrush(true);
    controls.reset();hideInfo();ui.tool=tool;ui.rotation=0;
    for(const btn of document.querySelectorAll('[data-tool]'))btn.setAttribute('aria-pressed',btn.dataset.tool===tool);
    canvas.classList.toggle('building',!!tool);
    $('#exit').hidden=!tool;
    $('#tour').hidden=!!tool;
    book?.label();
    $('#turn').hidden=!(tools[tool]?.w>1||['bridge','wall'].includes(tool));
    $('#plot').firstChild.textContent=tool==='bridge'?'前往河滩':tool&&!names[tool]?'另寻空地':'前往空地';
    dirty();
  }
  function turn(){
    if($('#turn').hidden)return;
    ui.rotation=(ui.rotation+1)%4;dirty();
    notify('营造方向已转至 '+(ui.rotation*90)+'°');
  }
  function build(plans){
    if(reign)return reign.plan(plans);
    const count=work.commit(plans);
    if(!count){notify(plans[0]?.reason||'请重新选址');return}
    sync();
    const verb=ui.tool==='erase'?'已拆除':'已建成';
    notify(work.warning()||verb+' · '+tools[ui.tool].name+(count>1?' × '+count:'')+
      (plans.length>count?'，跳过 '+(plans.length-count)+' 处':''));
  }
  function history(redo){
    if(returnView)return;
    const revision=terrain.revision;
    if(reign||!work.history(redo))return;
    // 跨图恢复后沿用导入时的镜头边界校正。同图编辑不打断正在进行的移镜。
    if(terrain.revision!==revision)cam.move(0,0);
    controls.reset();sync();notify(work.warning()||(redo?'已重做':'已撤销'));
  }
  function inspect(hit,lookup=false){
    if(returnView||!hit)return;
    const x=hit.x,z=hit.z;
    if(lookup&&reign?.lookup(x,z))return;
    const item=model.at(x,z),place=terrain.at(x,z);
    let entity=hit.entity||null;
    if(!entity&&typeof graphics.pickEntity==='function'){
      const picked=graphics.pickEntity(x,z,1.35);
      const flatItem=item&&(item.tool==='road'||item.tool==='bridge'||item.tool==='canal'||item.tool==='farm');
      if(picked&&(!item||flatItem||Math.hypot(picked.x-x,picked.z-z)<0.75)){
        entity=picked.entity||picked;
      }
    }
    if(reign?.inspect(item?null:place,item,entity,hit))return;
    const free=model.plan('road',x,z).ok;
    const water=model.plan('bridge',x,z).ok;
    const coord=(x<0?'西':'东')+Math.abs(x)+'　'+(z<0?'北':'南')+Math.abs(z);
    $('#info small').textContent=(item?'新建':place?'原有':'地块')+'　·　'+coord;
    $('#info h2').textContent=item?tools[item.tool].name:place?.label||(free?'可用空地':'县境之外');
    $('#info p').textContent=item?book.more(item)+' 占地 '+item.w+' × '+item.d+(reign?' 格。拆除不返工料。':' 格。拆除后可撤销。'):
      water?'可横跨水面拖动，连建木桥。':free?'在此选址营造，或在下方挑选其他工程。':
      place?'原有地物受保护。可移近察看街巷与山水。':'可在县城及周边郊野选址营造。';
    const action=$('#inspectAction');
    action.textContent=item?'拆除此处':water?'选用木桥':free?'选用民居':place?'移近察看':'返回县城';
    action.onclick=()=>{
      if(item){
        const erasure=model.plan('erase',x,z);
        if(reign)return reign.plan([erasure]);
        if(work.commit([erasure])){sync();notify(work.warning()||'已拆除 · '+tools[item.tool].name)}
      }else if(water||free){
        const tool=water?'bridge':'house';
        if(reign)reign.beginBuild(tool);else select(tool);
      }
      else fly(place?[place.label,x,z,12]:sights.city);
    };
    info.hidden=false;
  }
  $('#info .cross').onclick=hideInfo;
  $('#turn').onclick=turn;
  $('#exit').onclick=()=>select('');
  $('#plot').onclick=()=>{
    if(ui.tool&&!names[ui.tool])book.lot(ui.tool,true);
    else if(ui.tool==='bridge')fly(sights.ford);
    else{
      const choices=['plot','field','plain'];
      if(countyDistrict(cam.view,terrain)===sights[choices[plotNo%3]][0])plotNo++;
      fly(sights[choices[plotNo++%3]]);
    }
  };
  $('#undo').onclick=()=>history(false);$('#redo').onclick=()=>history(true);
  $('#plus').onclick=()=>{cam.adjust(.78,0);dirty(true)};
  $('#minus').onclick=()=>{cam.adjust(1.28,0);dirty(true)};
  $('#north').onclick=()=>{const {x,z,size}=cam.view;fly(['',x,z,size,0,.95])};
  if(!document.fullscreenEnabled)$('#full').hidden=true;
  $('#full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{notify('浏览器未允许全屏')}
  };
  function modal(title,contents,wide=false){
    folio.classList.remove('dossier','catalogue','survey','borough','civic','cv-confirm','domains');
    controls.reset();hideInfo();$('#toast').hidden=true;
    folio.classList.toggle('wide',wide);
    $('#folio section').innerHTML='<small>河西守令　·　县城与郊野</small><h2>'+title+'</h2>'+contents;
    if(!folio.open)folio.showModal();
    folio.scrollTop=0;
  }
  $('#folio .cross').onclick=()=>folio.close();
  folio.onclick=e=>{
    if(e.target!==folio)return;
    const r=folio.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)folio.close();
  };
  function showAtlas(){
    endTour();
    modal('全境舆图','<div id="atlasBody"><canvas width="1200" height="880" title="点击地图前往任意地点"></canvas><div class="spots"></div></div><p>点选地名或图上任一处前往。朱框为当前视野。</p>',true);
    for(const [key,place] of Object.entries(sights)){
      const b=document.createElement('button');
      b.textContent=place[0];b.dataset.go=key;b.onclick=()=>fly(place);
      b.classList.toggle('hot',['all','plot','field','plain','ford'].includes(key));
      $('.spots').append(b);
    }
    atlas.full($('#atlasBody canvas'));
  }
  $('#location').onclick=$('#atlas').onclick=showAtlas;
  function help(){
    modal('游览与营造',
      '<p><b>游览</b>　拖动或 WASD 平移，滚轮缩放。右键左右拖动转向、上下拖动调俯角。Q / E 也能转向，点「北」归正。</p>'+
      '<p><b>寻路</b>　点地名或按 M 打开舆图。在营造栏点「建筑近赏」看门楼、店铺和村舍，用左右箭头切换，Esc 回到原位。</p>'+
      '<p><b>营造</b>　点「营造总册」选建筑，自动寻址或自行选址。青色可建，红色跳过。按 R 转向。路、渠、桥、墙和胡杨可拖动连建，按住 Shift 拖动可平移。</p>'+
      (governing?'<p><b>六曹</b>　按 G 查城乡、水土、产业、司法、州郡和军务。指引和设置也在六曹中。L 查民生，按 Alt 点地块查地契。</p>':'')+
      (governing?'<p><b>户籍</b>　按 H 查宅院、迁居、招徕与民营。可在实景点民居查看租户。开荒局按 F 筹办城防。</p>':'')+
      (governing?'<p><b>任职</b>　点「书案」受理来报，选择「下一事」快进至关键日期。时间在批阅时暂停。营造需要动用库银，盖印后不能撤销。书册可存档、读档或另行赴任。</p>':'<p><b>图册</b>　右键单击或 Esc 退出营造。Ctrl + Z 撤销，Ctrl + Y 重做。工程自动保存到本机，可用书册按钮导出。</p>')+
      (primary.flat?'<p>设备未启用 WebGL，当前显示平面舆图。</p>':
        '<footer><button id="renderMode" class="action">'+(graphics.flat?'切换至立体街巷':'切换至轻量平面舆图')+'</button></footer>'));
    if(primary.flat)return;
    $('#renderMode').onclick=()=>{
      if(!illustration){
        const sheet=document.createElement('canvas');
        sheet.id='sheet';sheet.setAttribute('aria-hidden','true');canvas.after(sheet);
        illustration=countyIllustration(sheet,terrain,cam);
      }
      graphics.release?.();
      graphics=graphics===primary?illustration:primary;
      $('#sheet').hidden=!graphics.flat;
      folio.close();sync();
      notify(graphics.flat?'轻量平面舆图':'立体街巷');
    };
  }
  $('#help').onclick=help;
  $('#file').onclick=()=>{
    const cm=globalThis.CountyMap;
    const cur=terrain.isV3&&terrain.countyMap?terrain.countyMap.config:{biome:'oasis',size:'standard',seed:1731,walled:false};
    const mapSection=!governing&&cm?'<div style="margin-top:16px;padding-top:12px;border-top:1px solid #b8925c80">'+
      '<p style="margin:0 0 8px"><b>全县新图</b>'+(terrain.isV3?'（当前：'+terrain.countyMap.biome.name+' · '+cm.sizes[cur.size].name+' · #'+cur.seed+'）':'（切换为程序化全县地形）')+'</p>'+
      '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;align-items:end;font:14px/1.4 system-ui,sans-serif;color:#564432">'+
        '<label style="display:grid;gap:3px">地貌<select id="cmBiome" style="padding:5px;border:1px solid #9a825c;background:#fff8e6;color:#362b21;font:inherit">'+
          cm.biomes.map(b=>'<option value="'+b.id+'"'+(b.id===cur.biome?' selected':'')+'>'+b.name+'</option>').join('')+'</select></label>'+
        '<label style="display:grid;gap:3px">规制<select id="cmSize" style="padding:5px;border:1px solid #9a825c;background:#fff8e6;color:#362b21;font:inherit">'+
          Object.values(cm.sizes).map(s=>'<option value="'+s.id+'"'+(s.id===cur.size?' selected':'')+'>'+s.name+'</option>').join('')+'</select></label>'+
        '<label style="display:grid;gap:3px">图号<input id="cmSeed" type="number" min="1" max="999999" step="1" value="'+cur.seed+'" style="width:100%;padding:5px;border:1px solid #9a825c;background:#fff8e6;color:#362b21;font:inherit"></label>'+
      '</div>'+
      '<label style="display:inline-flex;align-items:center;gap:6px;margin-top:8px;font:14px/1.4 system-ui,sans-serif;color:#564432"><input id="cmWalled" type="checkbox"'+(cur.walled?' checked':'')+'>含初始城垣</label>'+
      '<div class="fileactions" style="margin-top:10px"><button class="action primary" id="cmGenerate">生成全县新图</button>'+
        (terrain.isV3?'<button class="action" id="cmRestore">恢复经典旧城</button>':'')+'</div></div>':'';
    modal('营造图册','<p>本县已有 <b>'+model.items().length+'</b> 处自建地物。'+
      (work.warning()||'改动自动保存于当前浏览器。')+'</p><p>换设备前请先导出。读入图册会替换当前工程，可用撤销恢复。</p>'+
      '<footer><button class="action primary" id="export">导出图册</button><button class="action" id="import">读入图册</button><button class="action" id="clear">清空自建</button></footer>'+
      mapSection);
    $('#export').onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([work.file()],{type:'application/json'}));
      a.download='河西营造图.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    };
    $('#import').onclick=()=>$('#upload').click();
    $('#clear').onclick=()=>{
      modal('清空自建工程','<p>保留原有城镇与郊野，移除全部自建地物。刷新前可撤销。</p><footer><button class="action" id="cancel">取消</button><button class="action primary" id="confirm">确认清空</button></footer>');
      $('#cancel').onclick=()=>folio.close();
      const empty=terrain.isV3&&terrain.countyMap?JSON.stringify({version:3,map:terrain.countyMap.config,zones:work.zones?.()||{},buildings:[]}):'{"version":1,"buildings":[]}';
      $('#confirm').onclick=()=>read(empty,'已清空自建工程');
    };
    if(!governing&&cm){
      $('#cmGenerate').onclick=()=>{
        const seed=Number($('#cmSeed').value);
        if(!Number.isInteger(seed)||seed<1||seed>999999){notify('图号须为 1 至 999999 的整数');return}
        const cfg={biome:$('#cmBiome').value,size:$('#cmSize').value,seed,ink:true,walled:!!$('#cmWalled').checked};
        terrain.setCountyMap(cfg);
        model.restore([]);
        work.clearHistory?.();
        work.save?.();
        sync();
        fly(sights.city||[terrain.countyMap.biome.name+'全境',0,2,46,.25,.88]);
        notify('已生成 '+terrain.countyMap.biome.name+'全县舆图 · #'+seed);
      };
      if(terrain.isV3)$('#cmRestore').onclick=()=>{
        terrain.setCountyMap(null);
        model.restore([]);
        work.clearHistory?.();
        work.save?.();
        sync();
        fly(sights.gate);
        notify('已恢复经典旧城');
      };
    }
  };
  function read(json,success){
    folio.close();
    if(!work.load(json)){notify('图册无效，当前工程已保留');return}
    cam.move(0,0);
    sync();notify(work.warning()||success);
  }
  $('#upload').onchange=async e=>{
    const file=e.target.files[0];
    if(!file)return;
    e.target.value='';
    try {read(file.size<=5e6?await file.text():'','图册已读入')}
    catch{folio.close();notify('读取失败，当前工程已保留')}
  };
  const touch=matchMedia('(pointer:coarse)').matches;
  function hint(plans){
    const type=tools[ui.tool];
    let text=touch?'双指旋转、缩放或平移':'拖动平移　右键转向　滚轮缩放';
    let invalid=plans.length&&!plans.some(p=>p.ok);
    if(type){
      if(invalid)text=plans[0].reason;
      else if(plans.length>1)text=(reign?'松开核价':'松开落成')+' · '+plans.filter(p=>p.ok).length+' 处可用';
      else text=type.name+'　'+(type.w>1?(ui.rotation%2?type.d+' × '+type.w:type.w+' × '+type.d)+' 格 · '+ui.rotation*90+'°':
        ui.tool==='bridge'?'跨水拖动连建':ui.tool==='erase'?'拖动拆除自建地物':'点选或拖动连建');
    }
    if(reign&&type&&!invalid){
      const q=plans.length&&reign.state?.tenure?reign.estimate(plans):null;
      if(q?.land&&!q.land.ok){text=q.land.reason;invalid=true}
      else text+=' · '+(q?.money??Reign.costs[ui.tool]*Math.max(1,plans.filter(p=>p.ok).length))+' 两'+
        (q?.land?.cost?'（含'+(q.land.relocate?'安置':'征地')+q.land.cost+' 两）':'');
    }
    if(terrain.frontier&&plans.length===1&&!invalid){
      const effect=ReignFrontier.note(terrain.parts,plans[0],terrain.frontier.fields);
      if(effect)text+=' · '+effect;
    }
    if(ui.zoneBrush){
      const RP=globalThis.ReignPlan;
      const name=ui.zoneBrush==='clear'?'清除划区':RP?.zones[ui.zoneBrush]?.name||'坊区';
      text=ui.zoneDrag?('松开划定「'+name+'」· '+((Math.abs(ui.zoneDrag.x2-ui.zoneDrag.x1)+1)*(Math.abs(ui.zoneDrag.z2-ui.zoneDrag.z1)+1))+' 格'):('拖动划定「'+name+'」　Shift 拖动平移　右键或 Esc 结束');
      invalid=false;
    }
    $('#hint span').textContent=text;$('#hint').classList.toggle('bad',!!invalid);
  }

  let last=0,lastDraw=-Infinity,moving=false,plans=[],lastScene='';
  function frame(now){
    frameId=0;
    if(document.hidden)return;
    drawing=true;
    const dt=last?Math.min(.1,(now-last)/1000):1/60;last=now;
    controls.step(dt);
    if(cam.travelling()){cam.advance(now);dirty(true)}
    const active=now<activeUntil;
    const st=reign?.displayState||null;
    if(layers?.getTod()==='auto'){
      const autoKey=(st?.day??'')+'|'+(document.documentElement.dataset.season||'');
      if(autoKey!==lastAutoKey)applyTod('auto');
    }
    if(changed){
      plans=controls.preview();hint(plans);
      $('#district').textContent=countyDistrict(cam.view,terrain);
      $('#needle').style.transform='rotate('+cam.view.a+'rad)';
      const layerId=layers?.getLayer()||'';
      activeLayerData=layerId&&globalThis.countyMapLayers?.compute
        ?globalThis.countyMapLayers.compute(layerId,st,model,terrain,layerBounds())
        :null;
      atlas.setLayer(activeLayerData);
      if(activeLayerData!==lastSyncedLayerData){
        lastSyncedLayerData=activeLayerData;
        layers?.sync(activeLayerData);
      }
      atlas.draw(ui.tool,plans);
      reign?.drawRoute();
      const showPlanOverlay=!!(ui.zoneBrush||ui.zoneDrag||ui.tool==='wall'||ui.tool==='gate'||(!reign&&st?.plan?.project));
      if(showPlanOverlay&&globalThis.CountyCityOverlay){
        const base=st||{plan:{zones:work.zones?.()}};
        const payload=reign&&st?.plan?.project&&base.plan?{...base,plan:{...base.plan,project:null}}:base;
        CountyCityOverlay.drawOverlay($('#overlay').getContext('2d'),cam,payload,{
          showZones:!!ui.zoneBrush,
          showEnclosure:!!ui.tool&&(ui.tool==='wall'||ui.tool==='gate'),
          zoneBrush:ui.zoneDrag,
          turn:st?.turn
        });
      }
      if(!returnView&&(!reign||document.body.classList.contains('constructing')))book.draw(plans);
      if(reign&&!ui.tool&&!returnView)reign.draw();
    }
    const plan=plans.length===1&&plans[0].ok?plans[0]:null;
    // 仅光标在同格内移动时复用当前场景。低速设备的动态点景降低刷新频率。
    const root=document.documentElement,still=root.hasAttribute('data-still');
    const season=governing&&!root.hasAttribute('data-original')?root.dataset.season:'';
    const weather=root.dataset.weather||'',tod=root.dataset.tod||'';
    const signature=changed?[...Object.values(cam.view),season,weather,tod,still,innerWidth,innerHeight,devicePixelRatio,plan?.tool,plan?.x,plan?.z,plan?.rotation].join(','):lastScene;
    const delay=still?Infinity:graphics.flat?150:graphics.low?950:32;
    if(signature!==lastScene||active!==moving||(!folio.open&&now-lastDraw>=delay)){
      graphics.draw(still?0:now/1000,active,plan,season);
      lastScene=signature;lastDraw=now;moving=active;
      if(!$('#loading').hidden){
        $('#loading').hidden=true;
        if(work.warning())notify(work.warning());
        else if(graphics.flat)notify('当前设备使用平面舆图模式');
      }
    }
    changed=false;drawing=false;
    // 镜头停稳后，只有看得见的动景需要唤醒。任职时钟独立运行，过日仍会请求重画。
    if(active)wake();
    else if(!still&&!folio.open&&graphics.animated!==false){
      const wait=delay-(performance.now()-lastDraw);
      if(wait<22)wake();
      else wakeTimer=setTimeout(wake,wait-10);
    }
  }
  window.addEventListener('keydown',()=>{
    if(!frameId)last=0;
    wake();
  });
  folio.addEventListener('close',wake);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelAnimationFrame(frameId);frameId=0;clearTimeout(wakeTimer)}
    else dirty();
  });
  new MutationObserver(()=>dirty()).observe(document.documentElement,
    {attributes:true,attributeFilter:['data-still','data-original','data-season','data-weather','data-tod']});
  if(governing)reign=openReign({terrain,model,cam,folio,ui,dirty,sync,fly,notify,modal,startZoneBrush});
  book=countyCatalogue({model,cam,folio,modal,ui,fly,atlas,reign,notify,terrain});
  ui.check=book.check;
  select('');sync();
}
try{openCounty()}
catch(e){
  console.error(e);
  document.querySelector('#loading span').textContent='未能铺展地图，请使用新版浏览器重试。';
}
