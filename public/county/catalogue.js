'use strict';
function countyCatalogue({model,cam,folio,modal,ui,fly,atlas,reign,notify,terrain}){
  const $=q=>document.querySelector(q);
  const {tools}=CountyBuild;
  const groups={
    民生:['well','clinic','granary','house','school','academy'],
    工商:['workshop','shop','post','guild','depot','bazaar'],
    军政:['watch','wall','court','inspect','customs','fort'],
    城建:['road','canal','bridge','gate','farm','tree']
  };
  const all=Object.values(groups).flat();
  const state=()=>reign?.state;
  const city=globalThis.ReignCity;
  let section='民生',focus='well',thumbnail,suggested;
  const bounds=$('#bounds');
  const target=$('#takePlot');
  const suggestion=()=>check(model.plan(ui.tool,suggested.x,suggested.z,ui.rotation));
  target.onclick=()=>{if(suggested)ui.build([suggestion()])};
  const role=rank=>ReignCareer.titles[rank];
  function label(){
    suggested=null;target.hidden=true;
    const s=state(),l=s&&city.level(s);
    if(reign&&!s)return;
    const title=ui.tool&&ui.tool!=='erase'?tools[ui.tool].name:'营造总册';
    const f=s&&ReignEconomy.facilities[ui.tool];
    $('#browse strong').textContent=title;
    $('#browse small').textContent=f?'月费 '+f.upkeep+' 两 · 换式 ›':'二十四式 · 选建 ›';
    if(s){
      $('#bounds strong').textContent=l.name;
      $('#bounds small').textContent=city.dimensions(l)+' · 城界 ›';
    }
  }
  function check(p){
    const s=state();
    if(!s||!p.ok)return p;
    const reason=city.reason(s,model,p);
    return reason?{...p,ok:false,reason}:p;
  }
  function lot(tool,after=false){
    const current=cam.view,s=state(),rot=ui.rotation;
    const denied=s&&unavailable(s,tool);
    if(denied?.length)return notify(denied[0]);
    const precision=tool==='bridge'?sights.ford:sights.plot;
    const cx=after?current.x:precision[1],cz=after?current.z:precision[2];
    const zone=s?city.rights[tool]?.zone:'county';
    const l=s&&zone==='urban'?city.level(s):{x:terrain?.bounds?.halfX??terrain?.bounds?.x??68,z:terrain?.bounds?.halfZ??terrain?.bounds?.z??55};
    const span=Math.max(tools[tool].w,tools[tool].d);
    let best=null,distance=Infinity;
    for(let z=-l.z;z<=l.z;z++){
      for(let x=-l.x;x<=l.x;x++){
        const r=(cx-x)**2+(cz-z)**2;
        if(r>=distance||after&&r<Math.max(8,span*span))continue;
        const p=check(model.plan(tool,x,z,rot));
        if(!p.ok)continue;
        let score=r;
        if(s?.tenure){
          const q=ReignCivic.quote(s,[p],'fair');
          if(!q.ok)continue;
          score+=q.cost*12;
        }
        if(s?.frontier){
          // 优先保留防线，住宅优先选林荫，农田优先靠水。
          const F=ReignFrontier;
          if(s.frontier.stage<3&&((!s.frontier.ring&&F.touches(p,'inner'))||F.touches(p,'outer')))score+=40000;
          const seekBonus=tool==='house'||tool==='farm'&&s.frontier.fields<5;
          if(seekBonus&&!F.nearby(terrain.parts,p))score+=16000;
        }
        if(score>=distance)continue;
        distance=score;best=[tools[tool].name+'选址',x,z,Math.max(13,span*2.6),.34,.91];
      }
    }
    if(!best){notify('未找到合适的地块，请尝试转向、腾地或更换建筑');return}
    suggested={x:best[1],z:best[2]};
    fly(best);
  }
  function enter(id,auto){
    const s=state();
    if(s&&unavailable(s,id).length)return;
    folio.close();ui.select(id);label();
    if(auto)lot(id);
  }
  function unavailable(s,id){
    const blocked=city.limits(s,id);
    if(!blocked.length&&Reign.costs[id]>s.money)blocked.push('库银不足');
    return blocked;
  }
  function book(id){
    const s=state();
    const head=s?role(s.rank)+'　·　'+city.level(s).name+'　·　库银 '+s.money+' 两':'自由营造　·　全县通建';
    const nav=[...Object.keys(groups),...(s?['职权','扩城']:[])];
    if(id)focus=id;
    if(id&&all.includes(id))section=Object.keys(groups).find(k=>groups[k].includes(id));
    modal('营造总册','<div class="cb-top">'+head+'</div><div class="cb-tabs">'+
      nav.map(k=>'<button data-group="'+k+'" aria-pressed="'+(k===section)+'">'+k+'</button>').join('')+
      '</div><div class="cb-content"></div>',true);
    folio.classList.add('catalogue');
    $('#folio section>small').textContent='河西工房　·　二十四式';
    for(const b of folio.querySelectorAll('[data-group]'))b.onclick=()=>{
      section=b.dataset.group;focus=groups[section]?.[0]||'well';book();
    };
    if(section==='扩城')return zoning(s);
    if(section==='职权')return authority(s);
    const list=groups[section];
    if(!list.includes(focus))focus=list[0];
    const cards=list.map(k=>{
      const type=tools[k],r=city?.rights[k];
      const locked=s&&unavailable(s,k);
      const note=s?(locked.length?locked[0]:Reign.costs[k]+' 两'):type.w+' × '+type.d+' 格';
      return '<button class="cb-card'+(locked?.length?' restricted':'')+'" data-design="'+k+'">'+
        '<canvas aria-hidden="true"></canvas><strong>'+type.name+'</strong><small>'+note+'</small>'+
        (s&&r&&s.buildings[k]?'<i>已建 '+s.buildings[k]+'</i>':'')+'</button>';
    });
    $('.cb-content').innerHTML='<div class="cb-cards">'+cards.join('')+'</div><div class="cb-side"></div>';
    thumbnail??=countyPortraits();
    for(const button of folio.querySelectorAll('[data-design]')){
      const key=button.dataset.design;
      thumbnail(button.querySelector('canvas'),key);
      button.onclick=()=>{focus=key;detail()};
    }
    detail();
  }
  function authority(s){
    const rows=ReignCareer.titles.map((name,rank)=>{
      const list=Object.keys(city.rights).filter(id=>city.rights[id].rank===rank);
      const status=rank<s.rank?'已获授权':rank===s.rank?'现任':'待升任';
      return '<div class="cb-rank"><strong>'+name+'<small>'+status+'</small></strong><div>'+
        list.map(id=>{
          const r=city.rights[id];
          const open=s.rank>=rank&&s.city.tier>=r.tier;
          return '<button data-permit="'+id+'" class="'+(open?'open':'')+'">'+
            tools[id].name+'<small>'+city.levels[r.tier].name+'起</small></button>';
        }).join('')+'</div></div>';
    });
    $('.cb-content').innerHTML='<div class="cb-ranks">'+rows.join('')+
      '<p>青色表示职权与城池规模均已达标。点建筑查看选址、定额和用银。升任保留原职权限，降任保留原建筑，越权不能再建或拆除。'+(s.frontier?'开荒局须先筑成夯土城才能加建墙段和门楼。':'九类基础营造各职均可办理。')+'</p></div>';
    for(const b of folio.querySelectorAll('[data-permit]'))b.onclick=()=>book(b.dataset.permit);
  }
  function detail(){
    const s=state(),t=tools[focus],r=city?.rights[focus];
    for(const b of folio.querySelectorAll('[data-design]'))b.setAttribute('aria-pressed',b.dataset.design===focus);
    const f=s&&ReignEconomy.facilities[focus],n=s?s.buildings[focus]:model.items().filter(b=>b.tool===focus).length;
    const locked=s?unavailable(s,focus):[];
    const dims=t.w+' × '+t.d+' 格';
    const count=n+(f?' / '+f.limit:'')+' 座';
    const req=s&&r?role(r.rank)+' · '+city.levels[r.tier].name+'起 · '+(s.frontier&&r.zone==='frontier'?'城界内、原小邑外':city.zones[r.zone]):'';
    const upkeep=f?'　月费 '+f.upkeep+' 两':'';
    const name=t.name;
    const text=s?(f?.effect||reign.effects[focus])+(s.frontier?ReignFrontier.hints[focus]||'':''):t.desc;
    $('.cb-side').innerHTML='<div class="cb-heading"><strong>'+name+'</strong><span>'+dims+'</span></div>'+
      '<div class="cb-sketch"><canvas aria-hidden="true"></canvas></div>'+
      (s?'<div class="cb-price">工料 '+Reign.costs[focus]+' 两'+upkeep+'</div>':'')+
      '<p>'+text+'</p>'+
      (req?'<div class="cb-req">'+req+'</div>':'')+
      '<div class="cb-count">已建 '+count+(f?' · 运转 '+ReignEconomy.operations(s).byKind[focus]+' 座':'')+'</div>'+
      (n?'<button id="cbFind">查看已建位置 ↗</button>':'')+
      (locked.length?'<p class="cb-halt">'+locked.join('，')+'</p>':
      '<div class="cb-buttons"><button id="cbManual" class="action">自行选址</button><button id="cbAuto" class="action primary">自动寻址</button></div>');
    thumbnail($('.cb-sketch canvas'),focus);
    if(n)$('#cbFind').onclick=()=>{
      const item=model.items().find(o=>o.tool===focus);
      ui.select('');fly([name,item.x,item.z,Math.max(9,Math.max(item.w,item.d)*2.2),.57,.72]);
    };
    if(!locked.length){
      $('#cbAuto').onclick=()=>enter(focus,true);
      $('#cbManual').onclick=()=>enter(focus,false);
    }
  }
  function zoning(s){
    const l=city.level(s),plan=city.expansion(s);
    const unlocks=Object.keys(city.rights).filter(id=>city.rights[id].tier===s.city.tier+1)
      .map(id=>tools[id].name).join('、');
    const step=city.levels.map((a,i)=>'<span class="'+(i===s.city.tier?'current':i<s.city.tier?'met':'')+'">'+a.name+'</span>').join('');
    const details=plan?'<h3>扩至'+plan.next.name+'　'+city.dimensions(plan.next)+' 格</h3>'+
      plan.checks.map(([label,n,m,u])=>'<div class="cb-line'+(n<m?' short':'')+'"><span>'+label+'</span><strong>'+n+' / '+m+' '+u+'</strong></div>').join('')+
      '<p>支银 '+plan.next.cost+' 两，增容 '+plan.next.housing+' 户。公共设施按自建种类计算。</p>'+
      '<p>扩城后可按职权增建'+unlocks+'。</p>'+
      '<button id="cbExtend" class="action primary" '+(plan.missing.length?'disabled':'')+'>'+(plan.missing.length?'尚缺 '+plan.missing.length+' 项条件':'议定扩城')+'</button>':
      '<h3>都会已成</h3><p>城界已扩至全盛，可以在城内或关外续建，并查阅各级设施定额。</p>';
    let planCard='';
    if(s?.plan&&globalThis.ReignPlan){
      const RP=globalThis.ReignPlan,enc=s.plan.enclosure||{},zc=RP.zoneCounts(s);
      const stateText=enc.inner&&enc.outer?'内外双城':enc.closed?'城垣合围':'尚未合围';
      const zRows=Object.values(RP.zones).map(z=>
        '<span style="display:flex;align-items:center;gap:4px;font-size:12px;color:#3d3124;white-space:nowrap">'+
          '<i style="display:inline-block;width:9px;height:9px;background:'+z.color+';border:1px solid '+z.stroke+';flex-shrink:0"></i>'+
          z.name+' <b>'+(zc[z.id]||0)+'</b></span>'
      ).join('');
      planCard='<div class="cb-plan" style="margin-top:10px;padding:9px 11px;border:1px solid #b5946080;background:#fff8e6b8">'+
        '<div class="cb-line" style="margin-bottom:4px"><span>城郭态势</span><strong>'+stateText+' · 守备 +'+RP.defenseBonus(s)+'</strong></div>'+
        '<div style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;color:#5c4730;margin-bottom:6px">'+
          '<span>内城 '+(enc.innerArea||0)+' 格</span>'+
          '<span>外郭 '+(enc.outerArea||0)+' 格</span>'+
          '<span>城门 '+(enc.gates||0)+'</span>'+
          '<span>角楼 '+(enc.towers||0)+'</span>'+
        '</div>'+
        '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 6px">'+zRows+'</div>'+
      '</div>';
    }
    $('.cb-content').innerHTML='<div class="cb-map"><div class="cb-tiers">'+step+'</div>'+
      '<canvas width="1200" height="880" aria-label="现有城界与下一级城界"></canvas>'+
      '<p>青线为现城界'+(plan?'，朱色虚线为下级城界':'')+'。'+(s.frontier?'扩城增加用地和住房容量。筑墙请在地图上按 F 办理。':s.plan?'扩城增加用地与容量。按 F 可规划自由城垣与六坊。':'扩城保留旧城墙，基础营造仍可在全县选址。')+'</p></div>'+
      '<div class="cb-side cb-goals"><h3>'+l.name+'　'+city.dimensions(l)+' 格</h3>'+
      '<p>全县容纳 '+ReignEconomy.capacity(s)+' 户。'+ReignEconomy.operations(s).summary+'</p>'+details+planCard+'</div>';
    const chart=$('.cb-map canvas');
    atlas.full(chart);
    chart.onclick=null;
    const g=chart.getContext('2d');
    function border(area,color,dash){
      g.strokeStyle=color;g.lineWidth=6;g.setLineDash(dash);
      g.strokeRect(600-(area.x+.5)*8,440-(area.z+.5)*8,(area.x*2+1)*8,(area.z*2+1)*8);
    }
    if(plan)border(plan.next,'#a43e27',[18,10]);
    border(l,'#135c51',[]);
    if(plan)$('#cbExtend').onclick=()=>{
      modal('扩城用印','<p>城界由 '+city.dimensions(l)+' 扩至 '+city.dimensions(plan.next)+' 格。动用库银 '+plan.next.cost+' 两，余 '+(s.money-plan.next.cost)+' 两。增容 '+plan.next.housing+' 户，现有街坊、村落与职权保留。</p>'+
        '<footer><button class="action" id="cbBack">暂缓</button><button class="primary action" id="cbSeal">盖印扩城</button></footer>');
      $('#cbBack').onclick=()=>book();
      $('#cbSeal').onclick=()=>{reign.extend(plan.id);label();book()};
    };
  }
  function draw(plans){
    const s=state();
    if(!s&&!suggested)return;
    const g=$('#overlay').getContext('2d');
    const l=s&&city.level(s);
    g.save();
    function border(area,stroke,pattern){
      const x=area.x+.5,z=area.z+.5;
      g.beginPath();
      for(const [u,v] of [[-x,-z],[x,-z],[x,z],[-x,z]])g.lineTo(...cam.screen(u,v,.05));
      g.closePath();g.lineWidth=3;g.setLineDash(pattern);g.strokeStyle=stroke;g.stroke();
    }
    const active=s&&city.rights[ui.tool];
    if(active&&active.zone!=='county'){
      border(l,'#15534bea',[]);
      g.fillStyle='#57352838';g.rect(-5,-5,innerWidth+10,innerHeight+10);g.fill('evenodd');
      if(active.zone==='frontier'){
        border(city.levels[0],'#b2472b',[6,4]);g.fill();
      }
    }else if(l&&cam.view.size>=40)border(l,'#195244b8',[9,5]);
    // 标签和圆心指向同一地块。触摸标签不按文字所在屏幕位置重新采样。
    target.hidden=!suggested||cam.travelling()||
      Math.hypot(cam.view.x-suggested.x,cam.view.z-suggested.z)>.01;
    if(!target.hidden){
      const p=suggestion();
      target.textContent=p.ok?(s?'点此核价':'点此营造'):'请转向或另寻空地';
      target.disabled=!p.ok;
      if(plans.length){g.restore();return}
      const [x,y]=cam.screen(p.x,p.z);
      g.beginPath();g.setLineDash([]);
      for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])g.lineTo(...cam.screen(p.x+i*p.w/2,p.z+j*p.d/2));
      g.closePath();g.strokeStyle='#fff8db';g.lineWidth=5;g.stroke();
      g.strokeStyle=p.ok?'#215742':'#992f1c';g.lineWidth=3;g.stroke();
      g.fillStyle=p.ok?'#75d8a058':'#b2463454';g.fill();
      g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.fillStyle='#ffedb9';g.fill();g.stroke();
    }
    g.restore();
  }
  function more(item){
    if(!item)return '';
    const s=state(),f=s&&ReignEconomy.facilities[item.tool];
    if(!f)return tools[item.tool].desc+(s?.frontier?ReignFrontier.note(terrain.parts,item):'');
    const count=ReignEconomy.operations(s).byKind[item.tool];
    return f.effect+' 同类运转 '+count+'/'+s.buildings[item.tool]+' 座，每座月费 '+f.upkeep+' 两。';
  }
  $('#browse').onclick=()=>{if(!all.includes(ui.tool)&&section==='扩城')section='民生';book(all.includes(ui.tool)?ui.tool:null)};
  bounds.hidden=!reign;
  bounds.onclick=()=>{section='扩城';book()};
  label();
  return {check,label,lot,more,draw};
}
