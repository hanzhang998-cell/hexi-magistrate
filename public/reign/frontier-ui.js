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

function frontierDesk({terrain,cam,model,ui,modal,folio,change,game,start,fly,pause,endBuild,advance}){
  const $=q=>document.querySelector(q),F=ReignFrontier,M=FrontierMap;
  $('#hud').insertAdjacentHTML('beforeend','<button id="fortify" class="paper" hidden></button>');
  const badge=$('#fortify');
  let seed=1731,site=0,chosen='inner',current;
  let v3Biome='oasis',v3Size='standard',v3Seed=1731,v3Walled=false,v3Preview='elevation',v3CacheKey='',v3CacheLayout=null;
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
    const cfg=CM.normalizeConfig({biome:v3Biome,size:v3Size,seed:v3Seed,walled:v3Walled});
    const cacheKey=[cfg.biome,cfg.size,cfg.seed,cfg.walled?1:0].join(':');
    const getLayout=()=>{
      const nextCfg=CM.normalizeConfig({biome:v3Biome,size:v3Size,seed:v3Seed,walled:v3Walled});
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
    panel('勘选全县舆图','可切换高程地貌、水系灌区、物产资源与驿道关隘。图号决定河道、三村十七田与山川起伏。',
      modeSwitch('v3')+
      '<h3 style="font-size:20px">'+opening[0]+'　<small style="line-height:28px">'+(v3Walled?'初立城郭':'无墙荒聚')+' · '+biome.name+'</small></h3>'+
      '<p style="font-size:13px;line-height:1.5">全县 '+homes+' 户　库银 '+money+' 两</p>'+
      '<div class="survey-choices" style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px">'+biomeBtns+'</div>'+
      '<p style="font-size:13px;line-height:1.55">'+biome.desc+'</p>'+
      '<div class="survey-choices">'+sizeBtns+'</div>'+
      '<div class="survey-choices">'+wallBtns+'</div>'+
      '<div class="survey-seed"><label>图号 <input id="mapSeed" type="number" required value="'+v3Seed+'" min="1" max="999999" style="width:118px;letter-spacing:1px"></label><button id="reroll" class="action">换一幅图 ↻</button></div>'+
      '<div class="survey-row" style="font-size:13px"><span>地貌禀赋</span><b id="countyTrait"></b></div>'+
      '<div class="survey-row" style="font-size:13px"><span>路网核验</span><b id="countyConnect"></b></div>'+
      '<div class="survey-row" style="font-size:13px"><span>山林物产</span><b id="countyLots"></b></div>'+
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
      start(safeStory,origin,{mapVersion:3,biome:v3Biome,size:v3Size,seed:v3Seed,walled:v3Walled});
    };
    $('#backStories').onclick=()=>folio.close();
  }
  function update(s){
    const f=s.frontier;
    if(current!==f){current=f;chosen=f?.project?.ring||f?.ring||'inner'}
    badge.hidden=!f||!!s.ending||!!s.review;
    if(badge.hidden)return;
    const p=f.project;
    badge.innerHTML='<span>城防 <kbd>F</kbd></span><strong>'+F.levels[f.stage]+'</strong><small>'+
      (p?F.levels[p.stage]+' · 余 '+(p.finish-s.turn+1)+' 日':M.sites[f.site].name+' '+f.seed+' · 守备 +'+F.bonus(f))+
      '</small><small>木材 '+f.wood+'　石料 '+f.stone+'</small>';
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
  function inspect(m){
    const s=game().s;
    if(!m?.front||s.ending||s.review)return false;
    if(m.id&&F.supply[m.kind]){clear([m.id]);return true}
    if(m.kind==='gate'||m.kind==='wall'){open();return true}
    return false;
  }
  function open(){
    const s=game().s,f=s.frontier;
    if(!f||s.review||s.ending)return;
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
    if(!p)return;
    const g=$('#overlay').getContext('2d'),r=M.rings[p.ring];
    g.save();g.beginPath();
    for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]])g.lineTo(...cam.screen(x*r.x,z*r.z,.06));
    g.closePath();g.strokeStyle='#ffefc195';g.lineWidth=Math.max(4,cam.scale()*.8);g.stroke();
    g.setLineDash([10,6]);g.strokeStyle='#aa472e';g.lineWidth=2;g.stroke();g.restore();
  }
  return {survey,surveyV3,update,open,inspect,drawRoute};
}
