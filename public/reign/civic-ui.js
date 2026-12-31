'use strict';
// 一张地籍贯通选址、补偿、就业与读书。点击只改预览，盖印再交给任职引擎核价。
function civicDesk({game,modal,folio,fly,cam,change,advance,endBuild,plan,pause,person,field,deed}){
  const T=ReignTenure,C=ReignCivic;
  const sections={land:'地籍图',ledger:'补偿簿',employment:'就业',education:'教育'};
  const tones={public:'#ccab70',family:'#86a270',trade:'#b96346',estate:'#ab8857',army:'#697b86',temple:'#94829f',wild:'#e5cea2'};
  const prices=['#ebd8ad','#dfc18c','#dba66b','#c78251','#b4613c','#97482e','#7c3826','#652d21'];
  const grounds={road:'#fff1c8',canal:'#659ba0',river:'#66969b',pond:'#6f9d99',bridge:'#bf9466',wall:'#77634b',tree:'#5a7849',ruin:'#948063'};
  const $=sel=>folio.querySelector(sel);
  const coord=p=>ReignBorough.coord(p.x,p.z);
  const date=v=>Reign.date(v.year,v.day);
  const row=(a,b)=>'<div class="bh-row"><span>'+a+'</span><strong>'+b+'</strong></div>';
  const note=(v,warn)=>'<p class="'+(warn?'bh-warn':'bh-note')+'">'+v+'</p>';
  const line=v=>'<div class="bh-line">'+v+'</div>';
  const btn=(cmd,label,cls='',disabled=false)=>'<button class="bh-btn '+cls+'" data-civic="'+cmd+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
  const pick=(cmd,label,active)=>btn(cmd,label,active?'bh-on':'');
  const bOf=()=>{const b=state?.map?.bounds;return {x:b?.halfX??b?.x??68,z:b?.halfZ??b?.z??55}};
  const clamp=(n,v)=>Math.min(v,Math.max(-v,n));
  const page=(x,z)=>{const b=bOf();return {x:clamp(Math.round(x),b.x),z:clamp(Math.round(z),b.z)}};
  const at=(v,p)=>v.x===p.x&&v.z===p.z;
  const dot=k=>'<i class="cv-dot" style="background:'+tones[k]+'"></i>';
  const types=Object.keys(tones);
  let state,tab,selected,center,method,size,zoom,tip,books,marker,stamp,layer='title',stock;
  function visit(x,z,label){
    marker={x,z,label,turn:state.turn};
    fly([label,x,z,16,.33,.94]);
  }
  function draw(){
    if(!marker||state!==game().s||state.turn!==marker.turn||cam.travelling())return;
    const {x,z,label}=marker,ctx=document.querySelector('#overlay').getContext('2d');
    const [u,v]=cam.screen(x,z,.13);
    if(u<0||u>innerWidth||v<0||v>innerHeight)return;
    ctx.save();ctx.strokeStyle='#8d321f';ctx.lineWidth=2.5;ctx.beginPath();
    for(const [a,b] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]])ctx.lineTo(...cam.screen(x+a,z+b,.13));
    ctx.closePath();ctx.fillStyle='#bc422b4d';ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(u,v-44);ctx.stroke();
    ctx.font='bold 15px serif';ctx.textAlign='center';ctx.fillStyle='#83331e';
    const w=ctx.measureText(label).width+22;
    ctx.fillRect(u-w/2,v-68,w,26);ctx.fillStyle='#fff3cf';ctx.fillText(label,u,v-50);
    ctx.restore();
  }
  function init(s){
    state=s;tab='land';method='fair';size=1;zoom=1;tip='';marker=null;layer='title';
    center={x:0,z:0};stock=null;
    selected=T.cell(s,-9,-8);
    if(!selected||selected.blocked||selected.free){
      selected=available('family')[0]||T.cell(s,0,0);
    }
    const api=key=>({game,visit,person,refresh:()=>panel(),change:cmd=>issue(key,cmd),
      education:id=>open('education',id),employment:id=>open('employment',id)});
    books={employment:employmentDesk(api('employment')),education:educationDesk(api('education'))};
  }
  function open(where,target){
    const s=game()?.s;
    if(!s||s.ending||s.review)return false;
    pause();endBuild();
    marker=null;
    if(!s.tenure){
      modal('启用地契与民生',note('从今天登记七类地契、住户的工作与子弟的学籍。保留原有营造、往年账目和政令。'+
        (s.living?'':'一并启用住户与街坊。')+'立契后请用本版续玩，可先从书册导出旧档。')+
        line(btn('close','暂缓')+btn('enable','立契启用','bh-primary')));
      return true;
    }
    if(s!==state)init(s);
    if(where)tab=where;
    stock=null;
    if(where==='land'&&target){selected=page(target.x,target.z);center=selected;zoom=2;size=1}
    panel(where==='land'?undefined:target);
    return true;
  }
  function issue(subject,cmd){
    const s=game().s,prior=s.log.at(-1),ok=!!change(subject,cmd);
    if(state!==s&&s.tenure)init(s);
    tip=ok?(s.log.at(-1)!==prior?s.log.at(-1).text:'已登记。'):'条件已变，请重新核对。';
    stock=null;
    if(s.tenure)panel();
    return ok;
  }
  function methods(active,build=false){
    return '<div class="cv-methods">'+Object.entries(T.methods).map(([id,name])=>
      '<button class="bh-btn '+(active===id?'bh-on':'')+'" '+(build?'data-reign="assess:':'data-civic="method:')+id+'">'+name+'</button>').join('')+'</div>';
  }
  function names(q){
    const rows=q.owners.map(v=>row(v.owner+(v.id?' · 第 '+v.id+' 户':'')+'　'+v.name+' '+v.cells+' 格',v.amount+' 两')).join('');
    const extra=q.changes.filter(p=>p.swap).map(p=>row(coord(p)+' 换至',coord(p.swap))).join('');
    return '<div class="bh-list cv-owners">'+rows+extra+'</div>';
  }
  function detail(q){
    if(!q.ok)return note(q.reason,true);
    const mode=q.method;
    const explanation={fair:'按每格现价补偿，地契转入县衙。',talk:'民心达 55、治安达 40，可议减每格 1 两。',swap:'十六格内等量换地，另补地价差与搬迁费。',force:'不给补银，民心 '+q.trust+'，治安 '+q.order+'。',agent:'工房代办，民田、商地每格减 1 两，另付工费 '+q.fee+' 两。'};
    return names(q)+note(explanation[mode],mode==='force');
  }
  function pricing(proposal){
    const q=proposal.land;
    if(q.relocate)return q.cost?note('每户安置 2 两，共支 '+q.cost+' 两，直接发给原住户。'):'';
    if(!q.changes.length&&q.ok)return '';
    return '<div class="cv-assess">'+row('选址',coord(proposal.items[0])+(proposal.items.length>1?' 起，共 '+proposal.items.length+' 处':''))+
      row('工料 / 征地',proposal.works+' / '+q.cost+' 两')+
      methods(q.method,true)+detail(q)+'</div>';
  }
  function available(kind){
    if(!stock){
      const b=bOf();
      stock=Object.fromEntries(types.map(k=>[k,[]]));
      for(let z=-b.z;z<=b.z;z++)for(let x=-b.x;x<=b.x;x++){
        const c=T.cell(state,x,z);
        if(!c.blocked||c.kind==='army'&&!c.tool&&!c.ground)stock[c.kind].push(c);
      }
      for(const points of Object.values(stock))points.sort((a,b)=>a.x*a.x+a.z*a.z-b.x*b.x-b.z*b.z);
    }
    return stock[kind];
  }
  function locLink(p){
    return btn('locate:'+p.x+':'+p.z,coord(p),'cv-link');
  }
  function recipient(p){
    const f=state.families.find(v=>v.id===p.id),v=f||state.living.people.find(v=>v.id===p.id);
    if(!v)return p.owner;
    return btn((f?'farmer:'+f.field:'person:'+v.id),p.owner+' · 第 '+p.id+' 户 ↗','cv-link');
  }
  function quote(){
    const cells=C.parcel(selected.x,selected.z,size,bOf());
    return cells?T.quote(state,cells,method):{ok:false,reason:'选区超出本县边界，请移动中心。'};
  }
  function plot(){
    const p=T.cell(state,selected.x,selected.z),q=quote(),history=T.history(state,p.x,p.z).reverse();
    const item=game().model.at(p.x,p.z);
    const trace=history.map(v=>row(date(v)+'　'+v.action,v.from+' → '+v.to+(v.amount||v.company?' · '+(v.amount+v.company)+' 两':'')+(v.swap?'　'+locLink(v.swap):''))).join('');
    const label=p.tool?CountyBuild.tools[p.tool].name:p.ground?'原有地物':p.free?'免征空地':'未建地块';
    const title=dot(p.kind)+p.name+'　'+coord(p);
    const body='<h3>'+title+'<em class="bh-stamp">'+label+'</em></h3>'+
      row('权利人',recipient(p))+row('本格地价 / 现业主累计领款',p.price+' 两 / '+T.received(state,p.id,p.owner)+' 两')+
      (p.company?row('合资方',p.company):'')+line(btn('visit','实地察看 ↗')+
      (p.private?btn('deed','查房契与收购'):!p.blocked?btn('build:road','铺路核价')+btn('build:house','建宅核价'):'')+
      (item&&state.education.schools.some(h=>at(h,item))?btn('class','查学籍'):'')+
      (item&&state.employment.sites.some(h=>h.built&&at(h,item))?btn('site','查雇工'):''));
    const priced=q.ok?row('征 '+q.count+' 格 · '+q.owners.length+' 家','共 '+q.cost+' 两'):'';
    const terms=size===1&&(p.blocked||p.free)?
      note(p.reason||'此地可直接营造。盖印后地权归县衙，拆除保留官契。'):
      methods(method)+priced+detail(q)+(q.ok?line(btn('ask',q.affordable?'核准征地 · '+q.cost+' 两':'库银不足','bh-primary',!q.affordable)):'');
    const ledger=trace?'<h3>过契记录</h3><div class="bh-list cv-trace">'+trace+'</div>':'';
    return '<div class="cv-land"><div><div class="cv-mapbar">'+
      pick('layer:title','按地权',layer==='title')+pick('layer:price','按地价',layer==='price')+
      '<span></span>'+btn('zoom:0','全县')+btn('zoom:1','城内')+btn('zoom:2','近看')+'</div>'+
      '<canvas id="cv-map" width="1140" height="744" aria-label="全县地籍图，点选地块，拖动平移，滚轮缩放"></canvas>'+
      '<div class="cv-key">'+(layer==='price'?prices.map((color,i)=>'<span><i class="cv-dot" style="background:'+color+'"></i>'+(i+1)+' 两</span>').join(''):
        types.map(k=>btn('find:'+k,dot(k)+T.kinds[k],'cv-find')).join(''))+'</div>'+
      '<div id="cv-hover">'+(layer==='price'?'赭色越深，地价越高。':'点图查契，点图例轮看同类地块。')+'　拖动平移，滚轮缩放。</div></div>'+
      '<div class="bh-section">'+body+
      '<div class="cv-size"><strong>征地范围</strong>'+[1,3,5].map(n=>pick('size:'+n,n+' × '+n,n===size)).join('')+'</div>'+terms+ledger+'</div></div>';
  }
  function ledger(){
    const t=state.tenure;
    const receipts=[...t.receipts,...state.civic.relief.map(v=>({...v,action:'拆迁安置',owner:v.name,channel:'住户现银'}))]
      .sort((a,b)=>b.year-a.year||b.day-a.day);
    const payments=receipts.map(r=>'<div class="cv-event"><small>'+date(r)+'　'+r.action+' · '+r.channel+'</small>'+row(recipient(r),r.amount+' 两')+'</div>').join('');
    // 连片相同过户合并一行，点地址仍能回到该格检视每次变更。
    const groups=[];
    for(const v of t.history){
      const last=groups.at(-1);
      if(last&&last.turn===v.turn&&last.action===v.action&&last.method===v.method&&last.from===v.from&&last.to===v.to&&!v.swap){
        last.cells++;last.silver+=v.amount+v.company;
      }else groups.push({...v,cells:1,silver:v.amount+v.company});
    }
    const moves=groups.reverse().map(v=>'<div class="cv-event"><small>'+date(v)+'　'+v.action+' · '+(T.methods[v.method]||T.kinds[v.after])+'　'+v.cells+' 格</small>'+
      row(v.from+' → '+v.to,locLink(v)+(v.swap?' ⇄ '+locLink(v.swap):''))+'</div>').join('');
    return '<div class="bh-grid"><div class="bh-section"><h3>领款名册</h3>'+
      row('征收与收购净补款',(t.paid-t.fees-t.company)+' 两')+row('工房代办 / 合资结款',t.fees+' / '+t.company+' 两')+
      row('拆迁安置 / 合计支银',state.civic.paid+' / '+(state.civic.paid+t.paid)+' 两')+
      '<div class="bh-list cv-paid">'+(payments||note('暂无领款。地籍图中可选有主地块议征。'))+'</div></div>'+
      '<div class="bh-section"><h3>过契簿</h3>'+note('点方位查原址，换地记录可往返查看两处田契。')+
      '<div class="bh-list cv-stamps">'+(moves||note('尚未变更地契。'))+'</div></div></div>';
  }
  function map(){
    const canvas=$('#cv-map'),ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
    const mb=bOf(),k=zoom===0&&state.map?Math.min(6.4,Math.min(W/(mb.x*2+8),H/(mb.z*2+8))):[6.4,14.5,30][zoom];
    const g=game(),city=ReignCity.level(state);
    const orig=()=>({a:W/2-center.x*k,b:H/2-center.z*k});
    const points=e=>{
      const r=canvas.getBoundingClientRect();
      return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height];
    };
    function grid(e){
      const [x,y]=points(e),{a,b}=orig();
      return {x:Math.round((x-a)/k),z:Math.round((y-b)/k)};
    }
    let drag;
    function paint(){
      ctx.fillStyle='#d6bd90';ctx.fillRect(0,0,W,H);
      const {a,b}=orig();
      ctx.save();ctx.translate(a,b);ctx.scale(k,k);
      const box=(p,w,d,stroke)=>ctx[stroke?'strokeRect':'fillRect'](p.x-w/2,p.z-d/2,w,d);
      const l=Math.max(-mb.x,Math.floor(-a/k)),r=Math.min(mb.x,Math.ceil((W-a)/k));
      const u=Math.max(-mb.z,Math.floor(-b/k)),v=Math.min(mb.z,Math.ceil((H-b)/k));
      for(let z=u;z<=v;z++)for(let x=l;x<=r;x++){
        const p=T.cell(state,x,z),f=grounds[p.ground]||grounds[p.tool];
        ctx.fillStyle=f||(layer==='price'?prices[Math.min(8,p.price)-1]:tones[p.kind]);
        ctx.fillRect(x-.5,z-.5,1.05,1.05);
        if((p.ground||p.tool)&&!f){
          ctx.fillStyle=p.kind==='public'?'#503e3096':'#412b221c';
          ctx.fillRect(x-.44,z-.44,.88,.88);
        }
        if(p.ground==='field'){ctx.fillStyle='#254e3340';ctx.fillRect(x-.4,z-.36,.8,.2)}
        if(zoom===2){ctx.strokeStyle='#653e221c';ctx.lineWidth=1/k;ctx.strokeRect(x-.5,z-.5,1,1)}
      }
      ctx.lineWidth=2/k;ctx.strokeStyle='#633d29a0';
      for(const p of g.model.items()){
        if(grounds[p.tool])continue;
        box(p,p.w,p.d,true);
        ctx.fillStyle='#f9edce';
        if(zoom>0){ctx.font='bold '+Math.min(1.2,21/k)+'px serif';ctx.textAlign='center';ctx.fillText(CountyBuild.tools[p.tool].name,p.x,p.z+.27,p.w-.22)}
      }
      ctx.strokeStyle='#264d43';ctx.lineWidth=3/k;ctx.setLineDash([11/k,7/k]);
      box({x:0,z:0},2*city.x+1,2*city.z+1,true);ctx.setLineDash([]);
      if(zoom===0){
        ctx.textAlign='center';ctx.font='bold '+26/k+'px serif';ctx.lineWidth=6/k;ctx.strokeStyle='#f8e6bf';ctx.fillStyle='#533e2a';
        const labels=state.map&&Array.isArray(state.mapLayout?.villages)?[[0,-3,'县城'],...state.mapLayout.villages.map(v=>[v.x,v.z-3,v.name])]:[[-42,-21,'西郊'],[17,-45,'东渠'],[54,3,'桥头村'],[54,42,'柳湾村']];
        for(const [x,z,title] of labels){
          ctx.strokeText(title,x,z);ctx.fillText(title,x,z);
        }
      }
      const span=Math.max(1,16/k);
      ctx.fillStyle='#ffefad60';box(selected,size,size);
      ctx.lineWidth=7/k;ctx.strokeStyle='#fff5c7';box(selected,size,size,true);
      ctx.lineWidth=4/k;ctx.strokeStyle='#8f2619';box(selected,size,size,true);
      ctx.beginPath();ctx.arc(selected.x,selected.z,span*.28,0,2*Math.PI);ctx.fillStyle='#a32a17';ctx.fill();
      ctx.restore();
      const tx=Math.round(selected.x*k+a),ty=Math.round(selected.z*k+b);
      if(tx>0&&tx<W&&ty>0&&ty<H){
        const text=coord(selected),ax=Math.max(110,Math.min(tx,W-110)),by=ty<97?ty+65:ty-48;
        ctx.fillStyle='#793020';ctx.fillRect(ax-91,by-32,182,45);ctx.textAlign='center';
        ctx.fillStyle='#fff5ce';ctx.font='bold 25px serif';ctx.fillText(text,ax,by);
      }
      ctx.fillStyle='#264b40';ctx.beginPath();ctx.moveTo(W-45,14);ctx.lineTo(W-62,59);
      ctx.lineTo(W-45,48);ctx.lineTo(W-28,59);ctx.closePath();ctx.fill();
      ctx.font='bold 25px serif';ctx.textAlign='center';ctx.fillText('北',W-45,86);
    }
    paint();
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      const [x,z]=points(e);
      drag={x,z,center,moved:false};canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(drag){
        const [x,z]=points(e);
        if(!drag.moved&&Math.hypot(x-drag.x,z-drag.z)<8)return;
        drag.moved=true;
        center=page(drag.center.x-(x-drag.x)/k,drag.center.z-(z-drag.z)/k);paint();return;
      }
      const pos=grid(e),c=T.cell(state,pos.x,pos.z);
      $('#cv-hover').textContent=c?coord(c)+'　'+c.name+' · '+c.owner+'　'+c.price+' 两 / 格　'+c.reason:'县界之外';
    };
    canvas.onpointercancel=()=>{drag=null};
    canvas.onpointerup=e=>{
      const tap=drag&&!drag.moved;drag=null;
      if(!tap)return;
      const p=grid(e);
      if(T.cell(state,p.x,p.z)){selected=p;panel()}
    };
    canvas.onwheel=e=>{
      e.preventDefault();
      const next=Math.max(0,Math.min(2,zoom+Math.sign(-e.deltaY)));
      if(next===zoom)return;
      const p=grid(e);
      center=next?page(p.x,p.z):{x:0,z:0};zoom=next;panel();
    };
  }
  function panel(target){
    const s=state,e=s.employment,a=s.education;
    const nav=Object.entries(sections).map(([key,title])=>pick('tab:'+key,title,tab===key)).join('');
    const show=(title,n)=>'<div><small>'+title+'</small><strong>'+n+'</strong></div>';
    const stats=show('在岗 / 岗位',e.employed+' / '+e.slots)+show('在读',a.schools.reduce((n,h)=>n+h.ids.length,0))+show('学成',a.graduates);
    const body=tab==='land'?plot():tab==='ledger'?ledger():books[tab].render(target);
    modal('地契与民生','<div class="bh-header"><div class="bh-tabs">'+nav+'</div><div class="bh-totals">'+stats+'</div>'+
      btn('wait','推进月结 ›')+'</div>'+(tip?'<div class="bh-receipt" role="status">'+tip+'</div>':'')+'<div id="cv-page">'+body+'</div>',true);
    tip='';
    folio.classList.add('borough','civic');
    $('#folio section>small').textContent=date(s)+'　／　库银 '+s.money+' 两　民心 '+s.trust+'　治安 '+s.order;
    if(tab==='land')map();
    else if(books[tab])books[tab].bind($('#cv-page'));
  }
  function click(cmd){
    const [action,a,b]=cmd.split(':'),s=game()?.s;
    if(!s||s.review||s.ending)return;
    if(action==='close')return folio.close();
    if(action==='enable')return issue('civic','open');
    if(!s.tenure||state!==s)return;
    if(action==='tab')tab=a;
    else if(action==='wait'){
      folio.close();return advance(30-(s.day-1)%30);
    }else if(action==='layer')layer=a;
    else if(action==='method')method=a;
    else if(action==='size')size=+a;
    else if(action==='zoom'){
      zoom=+a;center=zoom===2?selected:{x:0,z:0};
    }else if(action==='find'){
      const list=available(a);
      if(!list.length)tip='暂无可选地块。';
      else{
        const i=list.findIndex(v=>at(v,selected));
        let p=list[(i+1)%list.length];
        if(i>=0)p=list.slice(i+1).find(v=>Math.abs(v.x-selected.x)>5||Math.abs(v.z-selected.z)>5)||list[0];
        selected=page(p.x,p.z);center=selected;size=1;zoom=Math.max(zoom,1);
      }
    }else if(action==='locate')return open('land',{x:+a,z:+b});
    else if(action==='visit')return visit(selected.x,selected.z,T.cell(s,selected.x,selected.z).name+' · '+coord(selected));
    else if(action==='build'){
      const p=game().model.plan(a,selected.x,selected.z);
      if(!p.ok)tip=p.reason;
      else return plan([{...p,method}]);
    }else if(action==='site')return open('employment',game().model.at(selected.x,selected.z));
    else if(action==='class')return open('education',state.education.schools.find(h=>at(h,game().model.at(selected.x,selected.z))));
    else if(action==='deed')return deed(game().model.at(selected.x,selected.z));
    else if(action==='person')return person(+a);
    else if(action==='farmer')return field(+a);
    else if(action==='ask'){
      const q=quote();if(!q.ok||!q.affordable)return;
      stamp=[method,selected.x,selected.z,size].join(':');
      modal('核准征地 · '+T.methods[method],note('以 '+coord(selected)+' 为中心，征收 '+q.count+' 格，转为官田。')+
        detail(q)+row('共支 / 余银',q.cost+' / '+(s.money-q.cost)+' 两')+
        line(btn('back','改拟')+btn('confirm','盖印征地','bh-primary')));
      folio.classList.add('borough','civic','cv-confirm');
      $('#folio section>small').textContent=date(s)+'　／　库银 '+s.money+' 两';
      return;
    }else if(action==='confirm'){
      const id=stamp;stamp=null;method='fair';size=1;return issue('land',id);
    }
    panel();
  }
  folio.addEventListener('click',e=>{
    const b=e.target.closest('[data-civic]');
    if(b&&!b.disabled)click(b.dataset.civic);
  });
  return {open,draw,pricing};
}
