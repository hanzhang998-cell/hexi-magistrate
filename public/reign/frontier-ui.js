'use strict';
// 勘图和城防账用同一张局部地籍图，沿线冲突、清理后余料与实景一致。
function frontierChart(canvas,marks,ring,buildings=[],conflicts=[]){
  const g=canvas.getContext('2d');
  canvas.width=1100;canvas.height=880;
  g.setTransform(20,0,0,20,550,440);
  let state=719;
  const rand=()=>(state=state*16807%2147483647)/2147483647;
  const rect=(x,z,w,h,c)=>{g.fillStyle=c;g.fillRect(x-w/2,z-h/2,w,h)};
  function oval(x,z,w,h,c){
    g.fillStyle=c;g.beginPath();g.ellipse(x,z,w,h,0,0,2*Math.PI);g.fill();
  }
  function line(pts,c,w){
    g.beginPath();for(const p of pts)g.lineTo(...p);
    g.lineWidth=w;g.strokeStyle=c;g.stroke();
  }
  rect(0,0,55,44,'#ead7b2');
  for(let i=0;i<230;i++)oval(rand()*55-27.5,rand()*44-22,rand()*4,rand()*1.8,'#9a7c4710');
  for(let i=-27;i<28;i++)rect(i-.5,0,.025,44,'#87603935');
  for(let i=-21;i<=22;i++)rect(0,i-.5,55,.025,'#87603935');
  for(let i=0;i<450;i++){
    const x=rand()*55-27.5,z=rand()*44-22;
    line([[x-.08,z],[x,z+.18],[x+.14,z-.08]],'#98864f64',.056);
  }
  for(const {kind,x,z,w,d} of marks){
    if(kind==='road'){
      rect(x,z,w,d,'#c69d64');
      rect(x,z,w-.14,d-.14,'#f8e9c5');
      continue;
    }
    if(kind==='gate'||kind==='wall'){
      rect(x,z,w,d,'#685140');
      rect(x,z,w-.22,d-.22,kind==='gate'?'#a04330':'#a08b6d');continue;
    }
    if(kind==='pond'){
      for(const [a,c] of [[.1,'#afab76'],[0,'#ecdfb8'],[-.15,'#77a4a1'],[-.4,'#598889']]){
        g.beginPath();g.fillStyle=c;
        for(let i=0;i<40;i++){
          const t=i*.157,r=.94+.046*Math.sin(5*t+x)+.04*Math.sin(3*t+z);
          g.lineTo(x+Math.cos(t)*r*(w/2+a),z+Math.sin(t)*r*(d/2+a));
        }
        g.fill();
      }
      for(const i of [-1,0,1])rect(x+i*.49,z+i*.4,.96,.072,'#cde5d2');continue;
    }
    oval(x-.2,z+.3,w*.59,d*.42,'#64432c47');
    if(kind==='tree'){
      rect(x,z,.14,1.34,'#6a4c34');
      oval(x,z-.5,.59,.89,'#5b6b46');
      oval(x+.06,z-.63,.51,.78,rand()<.55?'#a5a452':'#d89f37');
      oval(x+.18,z-.86,.24,.31,'#f3d779');continue;
    }
    if(kind==='rock'){oval(x,z,.51,.45,'#846858');oval(x+.08,z-.12,.4,.31,'#b59778');continue}
    if(kind==='well'){oval(x,z,.96,.82,'#916f50');oval(x,z,.72,.58,'#f4dcb0');oval(x,z,.56,.42,'#497d78');continue}
    if(kind==='ruin'){
      line([[x-1.18,z+.9],[x-1.18,z-1.12],[x+.64,z-1.12]],'#966949',.44);
      for(let j=0;j<9;j++)rect(x+rand()*2-1,z+rand()*1.7-.6,.48,.3,'#bc8554');
      continue;
    }
    if(kind==='tent'){oval(x,z,1.35,1.15,'#7b5c40');oval(x,z-.15,1.24,1.14,'#fff1c9');oval(x,z-.28,.36,.3,'#ae7551');continue}
    const roof=kind==='yamen'?'#c48f39':kind==='stall'?'#426b6a':'#ae7640';
    rect(x,z+.42,w-.43,1.8,'#71462e');rect(x,z+.4,w-.6,1.58,'#e1b77d');rect(x,z+.72,.62,.96,'#663d2f');
    rect(x,z-.42,w,1.91,'#594432');rect(x,z-.41,w-.16,1.7,roof);
    for(let i=-w/2+.25;i<w/2;i+=.29)rect(x+i,z-.32,.064,1.53,'#ffe8b55e');
    rect(x,z-.74,w+.15,.19,'#674d38');
  }
  for(const p of buildings){
    rect(p.x,p.z,p.w,p.d,'#2c5547');rect(p.x,p.z,p.w-.24,p.d-.24,'#79956d');
  }
  if(ring){
    const {x,z}=FrontierMap.rings[ring];
    g.setLineDash([.56,.28]);g.strokeStyle='#a3341c';g.lineWidth=.24;
    g.strokeRect(-x,-z,2*x,2*z);g.setLineDash([]);
    for(const p of conflicts)rect(p.x,p.z,p.w,p.d,'#bb3c23');
  }
  g.textAlign='center';g.font='bold 1.12px serif';g.fillStyle='#623c26';
  g.fillText('北',25,-17.2);
  line([[24.5,-19],[25,-20.4],[25.5,-19],[25,-19.35],[24.5,-19]],'#623c26',.1);
  line([[-25,19.9],[-25,20.3],[-20,20.3],[-20,19.9]],'#62432e',.12);
  g.fillText('五格',-22.5,19.52);
  for(let i=0;i<17000;i++)rect(rand()*55-27.5,rand()*44-22,.063,.08,'#57331313');
}

function frontierDesk({terrain,cam,model,ui,modal,folio,change,game,start,fly,pause,endBuild,advance,beginBuild,startZoneBrush}){
  const $=q=>document.querySelector(q),F=ReignFrontier,M=FrontierMap;
  $('#hud').insertAdjacentHTML('beforeend','<button id="fortify" class="paper" hidden></button>');
  const badge=$('#fortify');
  let seed=1731,site=0,chosen='inner',current;
  let v3Biome='foothill',v3Size='standard',v3Seed=1731,v3Walled=true,v3Preview='elevation',v3CacheKey='',v3CacheLayout=null;
  let planRef=null,planTab='wall',autoStage=1,upgradeStage=2,previewAuto=true,activeZone='residential',planSelectedClear=new Set();
  const previewModes=[['elevation','高程地貌'],['water','水系灌区'],['resources','物产资源'],['roads','驿道关隘']];
  const button=(id,label,disabled=false)=>'<button id="'+id+'" class="primary action" '+(disabled?'disabled':'')+'>'+label+'</button>';
  function modeSwitch(mode){
    if(!globalThis.CountyMap)return '';
    return '<div class="survey-choices" style="margin-bottom:2px">'+
      '<button data-survey-mode="v2" aria-pressed="'+(mode==='v2')+'" style="font-size:14px;padding:5px 2px">旧址三势</button>'+
      '<button data-survey-mode="v3" aria-pressed="'+(mode==='v3')+'" style="font-size:14px;padding:5px 2px">全县六貌</button></div>';
  }
  function bindModeSwitch(story,origin){
    for(const b of folio.querySelectorAll('[data-survey-mode]'))b.onclick=()=>{
      if(b.dataset.surveyMode==='v3')surveyV3(story,origin);
      else survey(story,origin);
    };
  }
  function panel(title,heading,aside,beforeChart=''){
    modal(title,'<div class="survey-grid"><div>'+beforeChart+'<canvas id="surveyMap" aria-label="聚落地形图"></canvas><div class="survey-key">'+heading+'</div></div><div class="survey-notes">'+aside+'</div></div>',true);
    folio.classList.add('survey');
    $('#folio section>small').textContent='河西工房　／　聚落图志';
  }
  function survey(story,origin){
    const v2Story=F.starts(story)?story:'ruins';
    function preview(){
      const marks=M.marks(F.init(v2Story,{site,seed}));
      const count=k=>marks.filter(m=>m.kind===k).length;
      $('#availableLots').textContent='残垣 '+count('ruin')+'　胡杨 '+count('tree')+'　砾石 '+count('rock');
      frontierChart($('#surveyMap'),marks);
    }
    const opening=Reign.stories[v2Story];
    const choices=M.sites.map((item,i)=>'<button data-site="'+i+'" aria-pressed="'+(i===site)+'">'+item.name+'</button>').join('');
    panel('勘选新址','土巷与水塘保留。清理残垣、胡杨和砾石后，腾出的土地可以营造。',
      modeSwitch('v2')+
      '<h3>'+opening[0]+'　<small>小邑 · 无城垣</small></h3>'+
      '<p>全县 '+opening[2].homes+' 户　库银 '+opening[2].money+' 两</p>'+
      '<div class="survey-choices">'+choices+'</div><p>'+M.sites[site].desc+['临水田可增产。','林荫宅多容两户。','采石能省筑墙钱。'][site]+'</p>'+
      '<div class="survey-seed"><label>图号 <input id="mapSeed" type="number" required value="'+seed+'" min="1" max="9999"></label><button id="reroll" class="action">换一幅图 ↻</button></div>'+
      '<div class="survey-row"><span>可收料</span><b id="availableLots"></b></div>'+
      '<p>按 F 选内寨或外郭。先立木栅，再筑夯土城，最后包砖。落脚会替换自动进度。</p>'+
      button('settle','在此落脚')+'<button id="backStories">返回选择任地</button>');
    preview();
    bindModeSwitch(story,origin);
    for(const b of folio.querySelectorAll('[data-site]'))b.onclick=()=>{site=+b.dataset.site;survey(v2Story,origin)};
    $('#reroll').onclick=()=>{seed=(seed+Math.floor(Math.random()*9998))%9999+1;survey(v2Story,origin)};
    const input=$('#mapSeed');
    function applySeed(){
      const n=input.valueAsNumber;
      if(!input.validity.valid)return;
      if(n!==seed){seed=n;preview()}
    }
    input.onchange=applySeed;
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(input.reportValidity())applySeed()}};
    $('#settle').onclick=()=>{
      if(!input.reportValidity())return;
      applySeed();start(v2Story,origin,{site,seed});
    };
    $('#backStories').onclick=()=>folio.close();
  }
  function surveyV3(story,origin){
    const CM=globalThis.CountyMap;
    if(!CM){
      modal('全县舆图未载入','<p>当前页面尚未载入全县舆图，请稍后再试。</p><footer><button id="backStories" class="action">合卷</button></footer>');
      $('#backStories').onclick=()=>folio.close();
      return;
    }
    const safeStory=Object.hasOwn(Reign.stories,story)?story:'town';
    const opening=Reign.stories[safeStory];
    const cfg=CM.normalizeConfig({biome:v3Biome,size:v3Size,seed:v3Seed,walled:v3Walled,ink:true});
    const cacheKey=[cfg.biome,cfg.size,cfg.seed,cfg.walled?1:0].join(':');
    const getLayout=()=>{
      const nextCfg=CM.normalizeConfig({biome:v3Biome,size:v3Size,seed:v3Seed,walled:v3Walled,ink:true});
      const key=[nextCfg.biome,nextCfg.size,nextCfg.seed,nextCfg.walled?1:0].join(':');
      if(key!==v3CacheKey||!v3CacheLayout){
        v3CacheLayout=CM.generate(nextCfg);
        v3CacheKey=key;
      }
      return v3CacheLayout;
    };
    if(cacheKey!==v3CacheKey||!v3CacheLayout){v3CacheLayout=CM.generate(cfg);v3CacheKey=cacheKey}
    function bonusLine(b){
      const tags=[];
      if(b.bonus.defense)tags.push('守备 '+(b.bonus.defense>0?'+':'')+b.bonus.defense);
      if(b.bonus.water)tags.push('水利 '+(b.bonus.water>0?'+':'')+b.bonus.water);
      if(b.bonus.wood)tags.push('林木 '+(b.bonus.wood>0?'+':'')+b.bonus.wood);
      if(b.bonus.stone)tags.push('石料 '+(b.bonus.stone>0?'+':'')+b.bonus.stone);
      if(b.bonus.pasture)tags.push('草场 '+(b.bonus.pasture>0?'+':'')+b.bonus.pasture);
      return tags.slice(0,4).join('　')||'均衡';
    }
    function preview(){
      const layout=getLayout();
      const chart=$('#surveyMap');
      chart.width=640;chart.height=480;
      CM.drawPreview(chart,layout,v3Preview);
      const st=layout.stats;
      const connected=CM.checkConnectivity(layout);
      $('#countyConnect').textContent=(connected?'四关三村贯通':'尚有阻隔')+' · '+layout.bounds.w+'×'+layout.bounds.d;
      $('#countyLots').textContent='林 '+st.trees+'　石 '+st.rocks+'　垣 '+st.ruins+'　牧 '+st.pastures+'　泉 '+st.ponds+(st.beacons?'　燧 '+st.beacons:'');
      $('#countyForm').textContent=layout.formName||'县境';
      $('#countyTrait').textContent=layout.biome.trait+'（'+bonusLine(layout.biome)+'）';
    }
    const biome=CM.biomeById[v3Biome];
    const biomeBtns=CM.biomes.map(item=>'<button data-biome="'+item.id+'" aria-pressed="'+(item.id===v3Biome)+'" style="font-size:14px;padding:6px 2px">'+item.name+'</button>').join('');
    const sizeBtns=Object.values(CM.sizes).map(item=>'<button data-size="'+item.id+'" aria-pressed="'+(item.id===v3Size)+'" style="font-size:14px;padding:5px 2px">'+item.name+'</button>').join('');
    const wallBtns='<button data-walled="0" aria-pressed="'+(!v3Walled)+'" style="font-size:14px;padding:5px 2px">无墙荒聚</button>'+
      '<button data-walled="1" aria-pressed="'+v3Walled+'" style="font-size:14px;padding:5px 2px">初立城郭</button>';
    const previewTabs='<div class="survey-choices" style="margin-bottom:6px">'+previewModes.map(([id,label])=>
      '<button data-preview="'+id+'" aria-pressed="'+(id===v3Preview)+'" style="font-size:13px;padding:5px 2px">'+label+'</button>').join('')+'</div>';
    const homes=opening[2].homes??436,money=opening[2].money??1280;
    panel('勘选全县舆图','可切换高程地貌、水系灌区、物产资源与驿道关隘。更换街形会保留地貌与图幅。记下图号和右侧选项，即可重访同一座县城。',
      modeSwitch('v3')+
      '<h3 style="font-size:20px">'+opening[0]+'　<small style="line-height:28px">'+(v3Walled?'初立城郭':'无墙荒聚')+' · '+biome.name+' · <span id="countyForm"></span></small></h3>'+
      '<p style="font-size:13px;line-height:1.5">全县 '+homes+' 户　库银 '+money+' 两</p>'+
      '<div class="survey-choices" style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px">'+biomeBtns+'</div>'+
      '<p style="font-size:13px;line-height:1.55">'+biome.desc+'</p>'+
      '<div class="survey-choices">'+sizeBtns+'</div>'+
      '<div class="survey-choices">'+wallBtns+'</div>'+
      '<div class="survey-seed"><label>图号 <input id="mapSeed" type="number" required value="'+v3Seed+'" min="1" max="999999" style="width:118px;letter-spacing:1px"></label><button id="reroll" class="action">换图号 ↻</button></div>'+
      '<div class="survey-choices ink-options"><button id="newStreets">换街形</button><button id="newRegion">随缘选址</button></div>'+
      '<div class="survey-row" style="font-size:13px"><span style="white-space:nowrap;flex-shrink:0">地貌禀赋</span><b id="countyTrait" style="text-align:right"></b></div>'+
      '<div class="survey-row" style="font-size:13px"><span style="white-space:nowrap;flex-shrink:0">路网核验</span><b id="countyConnect" style="text-align:right"></b></div>'+
      '<div class="survey-row" style="font-size:13px"><span style="white-space:nowrap;flex-shrink:0">山林物产</span><b id="countyLots" style="text-align:right"></b></div>'+
      '<p style="font-size:12px;line-height:1.5">赴任后将替换当前自动进度，可先于右上角书册留档。</p>'+
      button('settle','在此赴任')+'<button id="backStories">返回选择任地</button>',previewTabs);
    preview();
    bindModeSwitch(safeStory,origin);
    for(const b of folio.querySelectorAll('[data-biome]'))b.onclick=()=>{v3Biome=b.dataset.biome;surveyV3(safeStory,origin)};
    for(const b of folio.querySelectorAll('[data-size]'))b.onclick=()=>{v3Size=b.dataset.size;surveyV3(safeStory,origin)};
    for(const b of folio.querySelectorAll('[data-walled]'))b.onclick=()=>{v3Walled=b.dataset.walled==='1';surveyV3(safeStory,origin)};
    for(const b of folio.querySelectorAll('[data-preview]'))b.onclick=()=>{
      v3Preview=b.dataset.preview;
      for(const t of folio.querySelectorAll('[data-preview]'))t.setAttribute('aria-pressed',String(t.dataset.preview===v3Preview));
      preview();
    };
    $('#newStreets').onclick=()=>{
      v3Seed=CM.nextInkSeed(getLayout().config);
      surveyV3(safeStory,origin);
    };
    $('#newRegion').onclick=()=>{
      const choices=CM.biomes.filter(b=>b.id!==v3Biome);
      v3Biome=choices[Math.floor(Math.random()*choices.length)].id;
      v3Seed=Math.floor(Math.random()*999999)+1;
      surveyV3(safeStory,origin);
    };
    $('#reroll').onclick=()=>{v3Seed=(v3Seed+Math.floor(Math.random()*999998))%999999+1;surveyV3(safeStory,origin)};
    const input=$('#mapSeed');
    function applySeed(){
      const n=input.valueAsNumber;
      if(!input.validity.valid)return;
      if(n!==v3Seed){v3Seed=n;preview()}
    }
    input.onchange=applySeed;
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(input.reportValidity())applySeed()}};
    $('#settle').onclick=()=>{
      if(!input.reportValidity())return;
      applySeed();
      start(safeStory,origin,{mapVersion:3,biome:v3Biome,size:v3Size,seed:v3Seed,walled:v3Walled,ink:true});
    };
    $('#backStories').onclick=()=>folio.close();
  }
  function update(s){
    const f=s.frontier,pl=s.plan;
    if(current!==f){current=f;chosen=f?.project?.ring||f?.ring||'inner'}
    badge.hidden=!(f||pl)||!!s.ending||!!s.review;
    if(badge.hidden)return;
    if(f){
      const p=f.project;
      badge.innerHTML='<span>城防 <kbd>F</kbd></span><strong>'+F.levels[f.stage]+'</strong><small>'+
        (p?F.levels[p.stage]+' · 余 '+(p.finish-s.turn+1)+' 日':M.sites[f.site].name+' '+f.seed+' · 守备 +'+F.bonus(f))+
        '</small><small>木材 '+f.wood+'　石料 '+f.stone+'</small>';
      return;
    }
    const RP=globalThis.ReignPlan,enc=pl.enclosure||{},p=pl.project;
    const status=enc.inner&&enc.outer?'内外双城':enc.closed?'城垣合围':p?'在建工程':'自由规划';
    const def=RP?RP.defenseBonus(s):Math.round(enc.defense||0);
    const sub=p?(RP?RP.wallLevels[p.stage]:'城垣')+' · 余 '+Math.max(1,p.finish-s.turn+1)+' 日':'守备 +'+def;
    badge.innerHTML='<span>城郭 <kbd>F</kbd></span><strong>'+status+'</strong><small>'+sub+'</small><small>木材 '+(pl.wood||0)+'　石料 '+(pl.stone||0)+'</small>';
  }
  function clear(ids,fromChart=false){
    const s=game().s,f=s.frontier,q=F.salvage(terrain.parts,ids);
    const loss=f.shade-F.count(terrain.parts.filter(m=>!ids.includes(m.id)),model.items()).shade;
    pause();
    const cap=F.remaining(f);
    const surplus=f.wood+q.wood>cap.wood||f.stone+q.stone>cap.stone;
    const m=ids.length===1&&terrain.parts.find(m=>m.id===ids[0]);
    const where=m?'<p>'+m.label+'　·　'+(m.x<0?'西':'东')+Math.abs(m.x)+'　'+(m.z<0?'北':'南')+Math.abs(m.z)+'</p>':'';
    modal(q.title,where+'<p>支银 '+q.wage+' 两，得木材 '+q.wood+'、石料 '+q.stone+'。腾出 '+q.area+' 格。'+
      '收料后合计木材 '+(f.wood+q.wood)+'、石料 '+(f.stone+q.stone)+'。此令不可撤回。</p>'+
      (surplus?'<p><b>后续城防最多还用木材 '+cap.wood+'、石料 '+cap.stone+'。多余工料无法折银。</b></p>':'')+
      (loss?'<p><b>砍伐后 '+loss+' 座民居失去林荫，容量减少 '+(loss*2)+' 户。</b></p>':'')+
      '<footer><button id="skipClear" class="action">暂缓</button>'+button('approveClear',s.money<q.wage?'库银不足':'盖印收料',s.money<q.wage)+'</footer>');
    $('#skipClear').onclick=()=>fromChart?open():folio.close();
    $('#approveClear').onclick=()=>{change('frontier','clear:'+ids.join(','));if(fromChart)open()};
  }
  function planMarks(s){
    const clearedSet=new Set(s.plan?.cleared||[]);
    const raw=terrain.parts&&terrain.parts.length?terrain.parts:(terrain.countyMap?.marks||s.mapLayout?.marks||[]);
    return raw.filter(m=>m&&!clearedSet.has(m.id));
  }
  function clearPlan(ids,fromChart=false){
    const RP=globalThis.ReignPlan,s=game().s,pl=s.plan;
    if(!RP||!pl)return;
    const marks=planMarks(s),q=RP.salvage(marks,ids);
    if(!q)return;
    pause();
    const m=ids.length===1&&marks.find(item=>item.id===ids[0]);
    const where=m?'<p>'+m.label+'　·　'+(m.x<0?'西':'东')+Math.abs(m.x)+'　'+(m.z<0?'北':'南')+Math.abs(m.z)+'</p>':'';
    modal(q.title,where+'<p>支银 '+q.wage+' 两，得木材 '+q.wood+'、石料 '+q.stone+'。腾出 '+q.area+' 格。'+
      '收料后合计木材 '+(pl.wood+q.wood)+'、石料 '+(pl.stone+q.stone)+'。此令不可撤回。</p>'+
      '<footer><button id="skipClear" class="action">暂缓</button>'+button('approveClear',s.money<q.wage?'库银不足':'盖印收料',s.money<q.wage)+'</footer>');
    $('#skipClear').onclick=()=>fromChart?openPlan():folio.close();
    $('#approveClear').onclick=()=>{
      planSelectedClear.clear();
      change('plan','clear:'+ids.join(','));
      if(fromChart)openPlan();else folio.close();
    };
  }
  function makeChartCam(layout,cw=640,ch=480){
    const b=layout.bounds;
    const w=b.w||(b.halfX*2+1),d=b.d||(b.halfZ*2+1);
    const padX=Math.max(20,cw*0.055),padY=Math.max(24,ch*0.085);
    const sc=Math.min((cw-padX*2)/w,(ch-padY*2)/d);
    const ox=cw/2,oy=ch/2+4;
    return {
      scale:()=>sc,
      screen:(x,z)=>[ox+x*sc,oy+z*sc],
      point:(u,v)=>({x:(u-ox)/sc,z:(v-oy)/sc})
    };
  }
  function drawPlanBlocks(g,chartCam,blocks){
    if(!Array.isArray(blocks)||!blocks.length)return;
    g.save();
    g.beginPath();
    for(const blk of blocks){
      const cells=blk?.cells;
      if(!Array.isArray(cells)||cells.length<4)continue;
      const set=new Set(cells.map(c=>c.x+','+c.z));
      const edge=(x1,z1,x2,z2)=>{
        const a=chartCam.screen(x1,z1),b=chartCam.screen(x2,z2);
        g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);
      };
      for(const c of cells){
        const {x,z}=c;
        if(!set.has(x+','+(z-1)))edge(x-.5,z-.5,x+.5,z-.5);
        if(!set.has((x+1)+','+z))edge(x+.5,z-.5,x+.5,z+.5);
        if(!set.has(x+','+(z+1)))edge(x-.5,z+.5,x+.5,z+.5);
        if(!set.has((x-1)+','+z))edge(x-.5,z-.5,x-.5,z+.5);
      }
    }
    g.setLineDash([3,3]);
    g.lineWidth=1;
    g.strokeStyle='#5c462a66';
    g.stroke();
    g.setLineDash([]);
    g.restore();
  }
  function drawPlanWalls(g,s,chartCam,layoutMarks){
    const RP=globalThis.ReignPlan;
    if(!RP)return;
    const lvlColor=['','#9b6b33','#6d5239','#265c52'];
    const walls=[],gates=[],seen=new Set();
    const visitFoot=(obj,isGate)=>{
      const w=obj.w||1,d=obj.d||1;
      const x0=Math.round(obj.x-(w-1)/2),z0=Math.round(obj.z-(d-1)/2);
      for(let z=z0;z<z0+d;z++)for(let x=x0;x<x0+w;x++){
        const k=x+','+z;
        if(isGate){gates.push([x,z]);seen.add('g:'+k)}
        else if(!seen.has('w:'+k)){walls.push([x,z]);seen.add('w:'+k)}
      }
    };
    for(const m of layoutMarks)if(m&&(m.kind==='wall'||m.kind==='gate'))visitFoot(m,m.kind==='gate');
    for(const it of model.items())if(it&&(it.tool==='wall'||it.tool==='gate'))visitFoot(it,it.tool==='gate');
    const sz=Math.max(2,chartCam.scale());
    g.save();
    for(const [x,z] of walls){
      if(seen.has('g:'+x+','+z))continue;
      const lv=RP.wallLevel(s,x,z,model,terrain.kind);
      const [u,v]=chartCam.screen(x,z);
      g.fillStyle=lvlColor[lv]||'#6d5239';
      g.fillRect(u-sz/2,v-sz/2,sz+0.35,sz+0.35);
    }
    for(const [x,z] of gates){
      const lv=RP.wallLevel(s,x,z,model,terrain.kind);
      const [u,v]=chartCam.screen(x,z);
      g.fillStyle='#a33524';
      g.fillRect(u-sz/2,v-sz/2,sz+0.4,sz+0.4);
      g.strokeStyle=lv===3?'#dff4e8':lv===1?'#f0c988':'#fff0cf';
      g.lineWidth=1;
      g.strokeRect(u-sz/2,v-sz/2,sz,sz);
    }
    g.restore();
  }
  function openPlan(){
    const s=game().s,pl=s?.plan,RP=globalThis.ReignPlan,CM=globalThis.CountyMap;
    if(!pl||!RP||s.review||s.ending)return;
    pause();
    if(planRef!==pl){
      planRef=pl;planTab='wall';
      previewAuto=!pl.enclosure?.closed;
      planSelectedClear.clear();
    }
    const baseLayout=terrain.countyMap||s.mapLayout||(s.map&&CM?CM.generate(s.map,pl.cleared||[]):null);
    if(!baseLayout){
      modal('城郭与坊区','<p>当前页面尚未载入全县舆图，请稍后再试。</p><footer><button id="closePlan" class="action">合卷</button></footer>');
      $('#closePlan').onclick=()=>folio.close();
      return;
    }
    const clearedSet=new Set(pl.cleared||[]);
    const filteredMarks=clearedSet.size?baseLayout.marks.filter(m=>m&&!clearedSet.has(m.id)):baseLayout.marks;
    const filteredLayout=clearedSet.size?{...baseLayout,marks:filteredMarks}:baseLayout;
    const supplyMarks=filteredMarks.filter(m=>m&&m.id&&RP.supply[m.kind]);
    const enc=pl.enclosure||{},p=pl.project;
    const row=(k,v)=>'<div class="survey-row" style="font-size:13px"><span style="white-space:nowrap;flex-shrink:0">'+k+'</span><b style="text-align:right">'+v+'</b></div>';
    const tabs='<div class="survey-choices" style="margin-bottom:6px">'+
      [['wall','城垣营造'],['zone','六坊划区'],['clear','清障收料']].map(([id,label])=>
        '<button data-plan-tab="'+id+'" aria-pressed="'+(planTab===id)+'" style="font-size:14px;padding:6px 2px">'+label+'</button>').join('')+
      '</div>';
    const aq=planTab==='wall'&&!p?RP.quoteAutoWall(s,model,terrain.kind,autoStage):null;
    const uq=planTab==='wall'&&!p?RP.quoteUpgrade(s,model,'all',upgradeStage,terrain.kind):null;
    const encLabel=enc.inner&&enc.outer?'内外双城':enc.closed?'城垣合围':'尚未合围';
    const stageIdx=enc.avgStage>=2.8?3:enc.avgStage>=1.8?2:enc.avgStage>=0.8?1:0;
    const steps=RP.wallLevels.map((n,i)=>'<span class="'+(i===stageIdx?'here':i<stageIdx?'done':'')+'" style="font-size:13px;padding:4px 1px">'+n+'</span>').join('');
    let aside='',keyNote='';
    if(planTab==='wall'){
      aside='<div class="survey-steps">'+steps+'</div>'+
        row('城郭态势',encLabel+' · 守备 +'+RP.defenseBonus(s))+
        row('内城与外郭','内城 '+(enc.innerArea||0)+' 格　外郭 '+(enc.outerArea||0)+' 格')+
        row('门楼与角楼','城门 '+(enc.gates||0)+'　角楼 '+(enc.towers||0))+
        row('工房存料','木材 '+(pl.wood||0)+'　石料 '+(pl.stone||0)+'　银 '+s.money+' 两')+
        (enc.missingGates?'<div class="survey-missing" style="font-size:13px">城垣尚未开设城门，宜增设门楼通商。</div>':'');
      if(p){
        const left=Math.max(1,p.finish-s.turn+1);
        aside+='<h3>'+(p.kind==='wall'?'依势筑城':'升筑城垣')+' · '+RP.wallLevels[p.stage]+'</h3>'+
          '<progress max="'+p.days+'" value="'+Math.max(0,p.days-left)+'"></progress>'+
          row('工期 '+p.days+' 日','还需 '+left+' 日')+
          '<p style="font-size:13px">工料已拨。竣工后城垣落成，遇急报处理完毕可续进。</p>'+
          button('workUntil','推进至下一事');
      }else{
        const autoBtns=[1,2,3].map(st=>'<button data-auto-stage="'+st+'" aria-pressed="'+(autoStage===st)+'" style="font-size:12px;padding:4px 2px">'+RP.wallLevels[st]+'</button>').join('');
        const upBtns=[2,3].map(st=>'<button data-up-stage="'+st+'" aria-pressed="'+(upgradeStage===st)+'" style="font-size:12px;padding:4px 2px">'+RP.wallLevels[st]+'</button>').join('');
        aside+='<div style="padding:7px 9px;border:1px solid #b594607a;background:#fff8e688;display:grid;gap:5px">'+
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px"><strong style="font-size:13px;color:#2f4a3f">依势筑城</strong><button id="toggleAutoPreview" style="font-size:12px;padding:2px 7px;border:1px solid #a78c60;color:#5e462d">'+(previewAuto?'隐去轮廓':'预览轮廓')+'</button></div>'+
          '<div class="survey-choices">'+autoBtns+'</div>'+
          (aq?'<div style="font-size:12px;color:#5b4630;line-height:1.45">拟筑墙 '+aq.walls.length+'、门 '+aq.gates.length+' · '+aq.days+' 日 · 守备 +'+aq.powerGain+'<br>木 '+aq.wood+' 石 '+aq.stone+'（补购 '+aq.buyWood+'/'+aq.buyStone+'）· <b>'+aq.cost+' 两</b></div>'+
          (aq.missing.length?'<div class="survey-missing" style="font-size:12px">'+aq.missing.join(' · ')+'</div>':''):'')+
          button('orderAutoWall','核准依势筑城',!aq?.ok)+
          '</div>'+
          '<div style="padding:7px 9px;border:1px solid #b594607a;background:#fff8e688;display:grid;gap:5px">'+
          '<strong style="font-size:13px;color:#2f4a3f">升筑城垣（全城）</strong>'+
          '<div class="survey-choices">'+upBtns+'</div>'+
          (uq&&uq.cells.length?'<div style="font-size:12px;color:#5b4630;line-height:1.45">可升 '+uq.cells.length+' 格 · '+uq.days+' 日 · 守备 +'+uq.powerGain+'<br>木 '+uq.wood+' 石 '+uq.stone+'（补购 '+uq.buyWood+'/'+uq.buyStone+'）· <b>'+uq.cost+' 两</b></div>'+
          (uq.missing.length?'<div class="survey-missing" style="font-size:12px">'+uq.missing.join(' · ')+'</div>':''):'<div style="font-size:12px;color:#735e46">当前无可升筑城垣</div>')+
          '<button id="orderUpgrade" class="action" '+(uq?.ok?'':'disabled')+' style="font-size:13px;padding:6px 8px">核准升筑城垣</button>'+
          '</div>'+
          '<div class="survey-choices"><button id="freeWall" style="font-size:13px;padding:6px 2px">自由绘墙</button><button id="freeGate" style="font-size:13px;padding:6px 2px">增设城门</button></div>';
      }
      keyNote='棕：木栅　褐：夯土　青：包砖　朱：城门'+(previewAuto&&aq?'　虚线：拟建城垣':'')+'。';
    }else if(planTab==='zone'){
      const zc=RP.zoneCounts(s);
      const zDefs=Object.values(RP.zones);
      const zBtns=zDefs.map(z=>
        '<button data-zone="'+z.id+'" aria-pressed="'+(activeZone===z.id)+'" style="font-size:13px;padding:5px 2px;display:flex;align-items:center;justify-content:center;gap:4px">'+
        '<i style="display:inline-block;width:9px;height:9px;background:'+z.color+';border:1px solid '+z.stroke+';flex-shrink:0"></i>'+z.name+'</button>'
      ).join('');
      const zDesc=activeZone==='clear'?'拖动舆图框选区域以撤去坊区划界。':RP.zones[activeZone]?.desc||'';
      const zSummary=zDefs.map(z=>{
        const pct=Math.round(RP.zoneBonus(s,z.id)*100);
        return '<div class="survey-row" style="font-size:12px"><span style="display:flex;align-items:center;gap:5px;white-space:nowrap"><i style="display:inline-block;width:8px;height:8px;background:'+z.color+';border:1px solid '+z.stroke+'"></i>'+z.name+'</span><b>'+(zc[z.id]||0)+' 格'+(pct?' · +'+pct+'%':'')+'</b></div>';
      }).join('');
      aside='<div class="survey-choices" style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px">'+zBtns+'</div>'+
        '<div class="survey-choices"><button data-zone="clear" aria-pressed="'+(activeZone==='clear')+'" style="font-size:13px;padding:5px 2px">清除划区</button></div>'+
        '<p style="font-size:12px;line-height:1.5">'+zDesc+'</p>'+
        button('brushZone','在实景划区',!startZoneBrush)+
        '<div style="display:grid;gap:4px;margin-top:2px">'+zSummary+'</div>'+
        row('街巷围合坊块',(pl.blocks?.length||0)+' 处')+
        row('已划总计',zc.total+' 格');
      const zName=activeZone==='clear'?'清除划区':RP.zones[activeZone]?.name||'坊区';
      keyNote='在图中拖动框选即可划定「'+zName+'」，虚线为街巷围合坊块。';
    }else{
      const countKind=k=>supplyMarks.filter(m=>m.kind===k).length;
      aside=row('残垣可清',countKind('ruin')+' 处（木 3 石 4 · 5 两）')+
        row('胡杨可伐',countKind('tree')+' 处（木 4 · 3 两）')+
        row('砾石可采',countKind('rock')+' 处（石 4 · 2 两）')+
        row('已清理',(pl.cleared?.length||0)+' 处')+
        row('工房存料','木材 '+(pl.wood||0)+'　石料 '+(pl.stone||0))+
        row('当前库银',s.money+' 两')+
        '<p style="font-size:13px;line-height:1.55">点选图中残垣、胡杨或砾石单处清障收料；按住 Shift 可多选批量核算。清理后腾出平地可供营造。</p>'+
        (planSelectedClear.size?button('clearReset','清空已选 ('+planSelectedClear.size+')'):'');
      keyNote='点图中残垣、胡杨或砾石收料，按住 Shift 可多选。已清理 '+(pl.cleared?.length||0)+' 处。';
    }
    panel('城郭与坊区',keyNote,aside,tabs);
    $('#folio section>small').textContent='河西工房　／　城郭图志';
    const chart=$('#surveyMap');
    chart.width=640;chart.height=480;
    const chartCam=makeChartCam(baseLayout,640,480);
    const previewMode=planTab==='zone'?'roads':planTab==='clear'?'resources':'elevation';
    function paintChart(dragBox=null){
      if(CM)CM.drawPreview(chart,filteredLayout,previewMode);
      const g=chart.getContext('2d');
      if(planTab==='zone')drawPlanBlocks(g,chartCam,pl.blocks);
      if(globalThis.CountyCityOverlay){
        CountyCityOverlay.drawOverlay(g,chartCam,s,{
          showZones:planTab==='zone'||Object.keys(pl.zones||{}).length>0,
          showEnclosure:true,
          previewWalls:planTab==='wall'&&previewAuto&&aq?{walls:aq.walls,gates:aq.gates}:null,
          zoneBrush:dragBox,
          turn:s.turn
        });
      }
      drawPlanWalls(g,s,chartCam,filteredMarks);
      if(planTab==='clear'&&planSelectedClear.size){
        g.save();
        for(const item of supplyMarks)if(planSelectedClear.has(item.id)){
          const [u,v]=chartCam.screen(item.x,item.z);
          g.beginPath();g.arc(u,v,Math.max(4,chartCam.scale()*((item.w||1)/2+.7)),0,2*Math.PI);
          g.strokeStyle='#a3221b';g.lineWidth=2;g.stroke();
        }
        g.restore();
      }
    }
    paintChart();
    for(const b of folio.querySelectorAll('[data-plan-tab]'))b.onclick=()=>{
      planTab=b.dataset.planTab;openPlan();
    };
    if(planTab==='wall'){
      for(const b of folio.querySelectorAll('[data-auto-stage]'))b.onclick=()=>{
        autoStage=Number(b.dataset.autoStage);previewAuto=true;openPlan();
      };
      for(const b of folio.querySelectorAll('[data-up-stage]'))b.onclick=()=>{
        upgradeStage=Number(b.dataset.upStage);openPlan();
      };
      if($('#toggleAutoPreview'))$('#toggleAutoPreview').onclick=()=>{
        previewAuto=!previewAuto;openPlan();
      };
      if($('#workUntil'))$('#workUntil').onclick=()=>{folio.close();endBuild();advance(360)};
      if($('#freeWall'))$('#freeWall').onclick=()=>{folio.close();beginBuild?.('wall')};
      if($('#freeGate'))$('#freeGate').onclick=()=>{folio.close();beginBuild?.('gate')};
      if($('#orderAutoWall')&&aq)$('#orderAutoWall').onclick=()=>{
        modal('依势筑城用印','<p>依势拟定 '+RP.wallLevels[autoStage]+'，墙段 '+aq.walls.length+' 处、城门 '+aq.gates.length+' 座，工期 '+aq.days+' 日。'+
          '支银 '+aq.cost+' 两（含补购木材 '+aq.buyWood+'、石料 '+aq.buyStone+'），余 '+(s.money-aq.cost)+' 两。开工后工料不退。</p>'+
          '<footer><button id="reconsider" class="action">改拟</button>'+button('sealWall','盖印开工')+'</footer>');
        $('#reconsider').onclick=openPlan;
        $('#sealWall').onclick=()=>{endBuild();change('plan','autoWall:'+autoStage)};
      };
      if($('#orderUpgrade')&&uq)$('#orderUpgrade').onclick=()=>{
        modal('升筑城垣用印','<p>将现有城垣升筑至 '+RP.wallLevels[upgradeStage]+'，共 '+uq.cells.length+' 格，工期 '+uq.days+' 日。'+
          '支银 '+uq.cost+' 两（含补购木材 '+uq.buyWood+'、石料 '+uq.buyStone+'），余 '+(s.money-uq.cost)+' 两。开工后工料不退。</p>'+
          '<footer><button id="reconsider" class="action">改拟</button>'+button('sealWall','盖印开工')+'</footer>');
        $('#reconsider').onclick=openPlan;
        $('#sealWall').onclick=()=>{endBuild();change('plan','upgrade:all:'+upgradeStage)};
      };
      chart.style.cursor='default';chart.style.touchAction='';
      chart.onpointerdown=chart.onpointermove=chart.onpointerup=chart.onpointercancel=chart.onmousemove=chart.onclick=null;
    }else if(planTab==='zone'){
      for(const b of folio.querySelectorAll('[data-zone]'))b.onclick=()=>{
        activeZone=b.dataset.zone;openPlan();
      };
      if($('#brushZone'))$('#brushZone').onclick=()=>{
        folio.close();startZoneBrush?.(activeZone);
      };
      const chartCell=e=>{
        const r=chart.getBoundingClientRect();
        const pt=chartCam.point((e.clientX-r.left)*(chart.width/r.width),(e.clientY-r.top)*(chart.height/r.height));
        const b=baseLayout.bounds;
        const minX=b.minX??-b.halfX,maxX=b.maxX??b.halfX,minZ=b.minZ??-b.halfZ,maxZ=b.maxZ??b.halfZ;
        return {x:Math.max(minX,Math.min(maxX,Math.round(pt.x))),z:Math.max(minZ,Math.min(maxZ,Math.round(pt.z)))};
      };
      let drag=null;
      chart.style.cursor='crosshair';chart.style.touchAction='none';
      chart.onmousemove=chart.onclick=null;
      chart.onpointerdown=e=>{
        if(e.button!==0)return;
        e.preventDefault();
        try{chart.setPointerCapture(e.pointerId)}catch{}
        const c=chartCell(e);
        drag={x1:c.x,z1:c.z,x2:c.x,z2:c.z,zoneId:activeZone};
        paintChart(drag);
      };
      chart.onpointermove=e=>{
        if(!drag)return;
        const c=chartCell(e);
        if(c.x!==drag.x2||c.z!==drag.z2){drag.x2=c.x;drag.z2=c.z;paintChart(drag)}
      };
      chart.onpointerup=e=>{
        if(!drag)return;
        const d=drag;drag=null;
        try{chart.releasePointerCapture(e.pointerId)}catch{}
        change('plan','zone:'+activeZone+':'+d.x1+':'+d.z1+':'+d.x2+':'+d.z2);
        openPlan();
      };
      chart.onpointercancel=()=>{drag=null;paintChart()};
    }else{
      const renderCargo=()=>{
        $('.survey-cargo')?.remove();
        const price=RP.salvage(supplyMarks,[...planSelectedClear]);
        if(!price)return;
        $('.survey-key').insertAdjacentHTML('afterend','<div class="survey-cargo"><strong>选中 '+planSelectedClear.size+' 处　木材 '+price.wood+'　石料 '+price.stone+'　合计 '+price.wage+' 两</strong>'+button('collectLots','核对收料')+'</div>');
        $('#collectLots').onclick=()=>clearPlan([...planSelectedClear],true);
      };
      if(planSelectedClear.size)renderCargo();
      if($('#clearReset'))$('#clearReset').onclick=()=>{planSelectedClear.clear();openPlan()};
      const pickClear=e=>{
        const r=chart.getBoundingClientRect();
        const pt=chartCam.point((e.clientX-r.left)*(chart.width/r.width),(e.clientY-r.top)*(chart.height/r.height));
        const direct=terrain.at(Math.round(pt.x),Math.round(pt.z));
        if(direct?.id&&RP.supply[direct.kind]&&!clearedSet.has(direct.id))return direct;
        let best=null,bestDist=2.6;
        for(const m of supplyMarks){
          const dx=Math.max(0,Math.abs(pt.x-m.x)-(m.w||1)/2),dz=Math.max(0,Math.abs(pt.z-m.z)-(m.d||1)/2);
          const dist=Math.hypot(dx,dz);
          if(dist<bestDist){bestDist=dist;best=m}
        }
        return best;
      };
      chart.style.touchAction='';
      chart.onpointerdown=chart.onpointermove=chart.onpointerup=chart.onpointercancel=null;
      chart.onmousemove=e=>{const m=pickClear(e);chart.style.cursor=m?'pointer':'default';chart.title=m?RP.supply[m.kind].title+'（'+m.label+'）':''};
      chart.onclick=e=>{
        const m=pickClear(e);
        if(!m)return;
        if(!e.shiftKey&&!planSelectedClear.size)return clearPlan([m.id],true);
        if(planSelectedClear.has(m.id))planSelectedClear.delete(m.id);else planSelectedClear.add(m.id);
        paintChart();
        renderCargo();
      };
    }
  }
  function inspect(m){
    const s=game().s;
    if(s.plan&&m&&!s.ending&&!s.review&&globalThis.ReignPlan){
      const RP=globalThis.ReignPlan;
      const clearedSet=new Set(s.plan.cleared||[]);
      if(m.id&&RP.supply[m.kind]&&!clearedSet.has(m.id)){clearPlan([m.id],false);return true}
      if(m.kind==='gate'||m.kind==='wall'){open();return true}
      return false;
    }
    if(!m?.front||s.ending||s.review)return false;
    if(m.id&&F.supply[m.kind]){clear([m.id]);return true}
    if(m.kind==='gate'||m.kind==='wall'){open();return true}
    return false;
  }
  function open(){
    const s=game().s;
    if(!s||s.review||s.ending)return;
    if(s.plan&&globalThis.ReignPlan)return openPlan();
    const f=s.frontier;
    if(!f)return;
    pause();
    const p=f.project;
    if(p||f.ring==='outer')chosen=p?.ring||f.ring;
    const q=F.quote(s,model,chosen);
    const steps=F.levels.map((n,i)=>'<span class="'+(i===f.stage?'here':i<f.stage?'done':'')+'">'+n+'</span>').join('');
    const remaining=f.cleared.length;
    const row=(k,v)=>'<div class="survey-row"><span>'+k+'</span><b>'+v+'</b></div>';
    let aside='<h3>'+M.sites[f.site].name+' · 图号 '+f.seed+'<small>库银 '+s.money+' 两</small></h3>'+
      '<div class="survey-steps">'+steps+'</div>'+
      row('工房存料','木材 '+f.wood+'　石料 '+f.stone)+row('城防守备','+'+F.bonus(f)+'　边防 '+s.defense);
    if(p){
      const left=p.finish-s.turn+1;
      aside+='<h3>'+F.rings[p.ring]+' · '+F.levels[p.stage]+'在建</h3>'+
        '<progress max="'+p.days+'" value="'+(p.days-left)+'"></progress>'+row('工期 '+p.days+' 日','还需 '+left+' 日')+
        '<p>工料已拨。施工线内暂缓营造，旧防线在竣工后交替。遇县务急报，处理后可继续。</p>'+button('workUntil','推进至下一事');
    }else if(q){
      const choices=Object.keys(F.rings).map(k=>{
        const r=M.rings[k];
        return '<button data-ring="'+k+'" aria-pressed="'+(k===chosen)+'" '+(k==='inner'&&f.ring==='outer'?'disabled':'')+'>'+F.rings[k]+' '+(r.x*2+1)+'×'+(r.z*2+1)+'</button>';
      }).join('');
      aside+='<div class="survey-choices">'+choices+'</div>'+
        row('修成'+F.levels[q.stage],q.days+' 日　守备 +'+q.power)+
        row('用料','木材 '+q.wood+'　石料 '+q.stone)+
        row('补购','木材 '+q.buyWood+'　石料 '+q.buyStone)+
        row('支银',q.wage+' 工钱 ＋ '+(q.cost-q.wage)+' 购料 ＝ '+q.cost+' 两')+
        (q.missing.length?'<div class="survey-missing">'+q.missing.join(' · ')+'</div>':
        '<p>木材每份 3 两，石料每份 2 两。修成木栅可抵消月度城防损耗。'+(f.ring==='inner'&&chosen==='outer'?'竣工拆旧寨，腾出原址。':'')+'</p>')+
        (q.blocked.length?button('findBlock','定位沿线建筑'):button('wallOrder','核准工程',q.missing.length));
    }else{
      aside+='<h3>'+F.rings[f.ring]+' · 四门已固</h3><p>城墙已包砖。每月可免城防损耗，遇夜警时守备加成计入出关接应。城防内外仍可继续营造。</p>'+button('seeGate','近看城楼');
    }
    panel('城防与工料',(p?'朱线为在建城防。':q?'朱线为拟建城防，深青为自建，朱块为冲突。':'')+'点图中残垣、树木或砾石收料，按住 Shift 点选多处。已清理 '+remaining+' 处。',aside);
    const chart=$('#surveyMap');
    frontierChart(chart,terrain.parts,q?chosen:null,model.items(),q?.blocked);
    function pick(e){
      const r=chart.getBoundingClientRect();
      const m=terrain.at(Math.round((e.clientX-r.left)/r.width*55-27.5),Math.round((e.clientY-r.top)/r.height*44-22));
      return m?.front&&m.id&&F.supply[m.kind]?m:null;
    }
    chart.onmousemove=e=>{const m=pick(e);chart.style.cursor=m?'pointer':'default';chart.title=m?F.supply[m.kind].title:''};
    const selected=new Set();
    chart.onclick=e=>{
      const m=pick(e);
      if(!m)return;
      if(!e.shiftKey&&!selected.size)return clear([m.id],true);
      if(selected.has(m.id))selected.delete(m.id);else selected.add(m.id);
      frontierChart(chart,terrain.parts,q?chosen:null,model.items(),q?.blocked);
      const g=chart.getContext('2d');
      for(const item of terrain.parts)if(selected.has(item.id)){
        g.beginPath();g.arc(item.x,item.z,item.w/2+.36,0,2*Math.PI);
        g.strokeStyle='#a3221b';g.lineWidth=.25;g.stroke();
      }
      $('.survey-cargo')?.remove();
      const price=F.salvage(terrain.parts,[...selected]);
      if(!price)return;
      $('.survey-key').insertAdjacentHTML('afterend','<div class="survey-cargo"><strong>选中 '+selected.size+' 处　木材 '+price.wood+'　石料 '+price.stone+'　合计 '+price.wage+' 两</strong>'+button('collectLots','核对收料')+'</div>');
      $('#collectLots').onclick=()=>clear([...selected],true);
    };
    for(const b of folio.querySelectorAll('[data-ring]'))b.onclick=()=>{chosen=b.dataset.ring;open()};
    if($('#findBlock'))$('#findBlock').onclick=()=>{
      const a=q.blocked[0];ui.select('');fly(['沿线冲突',a.x,a.z,13,.31,.93]);
    };
    if($('#seeGate'))$('#seeGate').onclick=()=>{ui.select('');fly(sights.gate)};
    if($('#workUntil'))$('#workUntil').onclick=()=>{folio.close();endBuild();advance(360)};
    if($('#wallOrder'))$('#wallOrder').onclick=()=>{
      modal('城防用印','<p>'+F.rings[q.ring]+' · '+F.levels[q.stage]+'，工期 '+q.days+' 日。支银 '+q.cost+' 两，余 '+(s.money-q.cost)+' 两。开工锁定沿线，工料不退。'+
        (f.ring==='inner'&&q.ring==='outer'?'新墙建成后撤去内寨。':'')+'</p>'+
        '<footer><button id="reconsider" class="action">改拟</button>'+button('sealWall','盖印开工')+'</footer>');
      $('#reconsider').onclick=open;
      $('#sealWall').onclick=()=>{endBuild();change('frontier',q.id);fly(['筑城工地',0,2,q.ring==='inner'?36:57,.18,.96])};
    };
  }
  badge.onclick=open;
  function drawRoute(){
    const p=terrain.frontier?.project;
    if(p){
      const g=$('#overlay').getContext('2d'),r=M.rings[p.ring];
      g.save();g.beginPath();
      for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]])g.lineTo(...cam.screen(x*r.x,z*r.z,.06));
      g.closePath();g.strokeStyle='#ffefc195';g.lineWidth=Math.max(4,cam.scale()*.8);g.stroke();
      g.setLineDash([10,6]);g.strokeStyle='#aa472e';g.lineWidth=2;g.stroke();g.restore();
      return;
    }
    const s=game?.()?.s;
    if(s?.plan?.project&&globalThis.CountyCityOverlay){
      CountyCityOverlay.drawOverlay($('#overlay').getContext('2d'),cam,s,{turn:s.turn});
    }
  }
  return {survey,surveyV3,update,open,inspect,drawRoute};
}
