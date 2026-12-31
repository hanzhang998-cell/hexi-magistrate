// 东渠承接旧案实流，支渠沿玩家地籍寻水。每日只计当日生长，水权、天气和土壤均可查。
(function(root){
  'use strict';
  const coords=[[9,43],[50,47],[56,47],[63,47],[54,9],[62,9],[54,18],[62,18],
    [9,-40],[16,-40],[24,-40],[9,-33],[16,-33],[24,-33],[47,27],[55,27],[62,27]];
  const coordsOf=s=>s?.mapLayout?.fields?s.mapLayout.fields.slice().sort((a,b)=>(a.fieldId||0)-(b.fieldId||0)).map(f=>[f.x,f.z]):coords;
  const areas={willow:'柳湾',bridge:'桥头',other:'东渠沿岸'};
  const weather={clear:'天晴',dry:'春旱',sand:'风沙',flood:'东岸汛灾',plague:'夏疫',frost:'早霜'};
  const crops={wheat:'麦',millet:'粟',bean:'豆'};
  const noop=()=>{},round=n=>Math.round(n*100)/100,clamp=n=>Math.min(100,Math.max(0,n));
  const cache=new WeakMap();
  const steps=[[1,0],[-1,0],[0,1],[0,-1]],key=(x,z)=>z*200+x;
  const area=i=>i<=4?'willow':i<=8?'bridge':'other';
  const current=s=>s.day>=64&&s.day<72?'sand':s.drought&&s.day<=120?'dry':
    !s.drought&&s.day>=123&&s.day<145?'flood':s.day>=171&&s.day<193?'plague':
      s.day>=250&&s.day<260?'frost':'clear';
  const operating=(s,id)=>Math.min(s.market.services?.byKind?.[id]||0,s.buildings[id]);
  function record(s,text,log){
    const a=s.watershed.events;
    a.unshift(Reign.date(s.year,s.day)+'　'+text);
    if(a.length>24)a.pop();
    log(text);
  }
  function init(s,model,ground){
    if(!s.domains||s.watershed)return;
    const fieldCoords=coordsOf(s);
    const w=s.watershed={year:s.year,last:s.turn-1,weather:current(s)==='dry'?'dry':'clear',flood:0,sick:0,wet:[],
      health:{treated:0,lost:0,placed:0},sheltered:0,bank:false,clinicAt:0,groundwater:48,pump:null,
      regions:{},priority:0,delivery:null,dispatched:0,arrived:0,paidBack:0,checks:[],events:[],
      fields:fieldCoords.map(([x,z],i)=>({id:i+1,x,z,crop:'wheat',soil:86+i%5*2,salt:6+i%4*3,
        wet:0,dry:0,bad:0,drained:0}))};
    for(const id of Object.keys(areas))w.regions[id]={open:true,trust:65,pressure:0,request:'',heard:0,aid:0};
    sync(s,model,ground);
  }
  function nearest(x,z,list=coords){
    let id=1,d=Infinity;
    list.forEach(([u,v],i)=>{
      const n=(x-u)**2+(z-v)**2;
      if(n<d){d=n;id=i+1}
    });
    return id;
  }
  // 桥下的渠段保留。只从河面或原有引水渠出发，连到田埂才有灌溉收益。
  function network(items,ground,list=coords){
    const lines=new Map(),queue=[],found=new Set(),fed=new Set();
    for(const p of items){
      if(p.tool==='canal')lines.set(key(p.x,p.z),p);
      else if(p.tool==='bridge')for(const u of p.under||[])if(u.tool==='canal')lines.set(key(u.x,u.z),u);
    }
    function visit(p){
      const k=key(p.x,p.z);
      if(!found.has(k)){queue.push(p);found.add(k)}
    }
    for(const p of lines.values())if(steps.some(([dx,dz])=>
      ['canal','river'].includes(ground(p.x+dx,p.z+dz))))visit(p);
    for(const p of queue)for(const [dx,dz] of steps){
      const x=p.x+dx,z=p.z+dz,next=lines.get(key(x,z));
      if(next)visit(next);
      if(ground(x,z)==='field')fed.add(nearest(x,z,list));
    }
    return {length:lines.size,connected:queue.length,fields:[...fed].sort((a,b)=>a-b),
      cells:Array.from(lines.values(),p=>[p.x,p.z,found.has(key(p.x,p.z))])};
  }
  function sync(s,model,ground){
    const w=s.watershed;
    if(!w)return;
    const old=cache.get(s),items=model.items();
    if(!old||old.length!==items.length||!old.every((item,i)=>item===items[i])){
      cache.set(s,items);w.network=network(items,ground,coordsOf(s));
    }
    ReignWater.refresh(s);ReignEconomy.irrigate(s);
  }
  // 既有村序先分水。分区关闸后剩水可顺次下泄。新渠和井渠只给实际通到的田。
  function allocate(s,base){
    const w=s.watershed;
    if(!w?.network)return base;
    const open=f=>w.regions[f.area].open;
    const dry=w.weather==='dry'?8:0,volume=Math.max(0,base.irrigated-dry);
    const wet=w.wet;wet.fill(false);
    const fields={willow:0,bridge:0,other:0};
    let n=0;
    function give(f){
      if(!open(f)||wet[f.id])return;
      wet[f.id]=true;fields[f.area]++;n++;
    }
    if(w.priority)for(const f of s.families)if(f.field===w.priority&&n<volume)give(f);
    for(const f of s.families)if(f.index<=base.fields[f.area]&&n<volume)give(f);
    for(const f of s.families)if(n<volume)give(f);
    w.intake=n;
    const cap=Math.max(0,120-(s.cut||0)-dry);
    for(const id of w.network.fields){
      let budget=2;
      for(const f of s.families)if(n<cap&&f.field===id&&open(f)&&!wet[f.id]&&budget){
        give(f);budget--;
      }
    }
    w.branch=n-w.intake;
    let pumped=0;
    if(w.pump&&s.turn<w.pump.end){
      for(const f of s.families)if(pumped<2&&f.field===w.pump.field&&open(f)&&!wet[f.id]){
        give(f);pumped++;
      }
    }
    w.pumped=pumped;
    return {irrigated:n,fields};
  }
  function factor(s,f){
    const w=s.watershed,r=w.fields[f.field-1];
    const variety=r.crop==='millet'?(f.water?.95:1.35):r.crop==='bean'?.89:1;
    const hit=w.weather==='flood'&&!w.bank&&f.area==='bridge'?.55:
      w.weather==='sand'&&f.area==='other'&&r.crop!=='millet'?.72:
      w.weather==='frost'&&f.field>=9&&f.field<=14?.53:1;
    return Math.max(.38,(65+r.soil*.45-r.salt*.38)/100)*variety*hit;
  }
  function draw(s,id){
    const w=s.watershed;
    if(w.pump&&s.turn<w.pump.end||s.money<8||w.groundwater<16||!w.regions[area(id)].open)return false;
    s.money-=8;w.groundwater-=16;w.pump={field:id,end:s.turn+8};
    return true;
  }
  function crisis(s,log){
    const w=s.watershed,rows=s.villages.rows,next=current(s);
    if(next===w.weather)return;
    w.weather=next;
    if(next!=='flood')w.flood=0;
    if(next==='clear')return;
    s.domains.alert=s.turn;
    let msg=weather[next]+' · ';
    if(next==='flood'){
      const hit=w.bank?[]:rows.filter(r=>r.home==='bridge').slice(0,8);
      for(const r of hit){r.displaced=true;r.fallow=true}
      w.flood=hit.length;
      msg+=w.bank?'东堤稳固，桥头无户离田。':'桥头 '+hit.length+' 户暂避高处，水退后可拨种返乡。';
    }else if(next==='plague'){
      const cases=rows.filter(r=>(r.home==='bridge'||r.home==='willow')&&!r.lost);
      cases.sort((a,b)=>Number(b.displaced)-Number(a.displaced)||(a.id+7*s.year)%43-(b.id+7*s.year)%43);
      const count=Math.min(cases.length,6+Math.min(4,rows.filter(r=>r.displaced).length));
      for(let i=0;i<count;i++)cases[i].sick=1;
      msg+=count+' 户告病，出工暂停。可派医、照护或赈粮。';
    }else msg+=next==='dry'?'融雪不足，总闸减供 8 户。':next==='sand'?'沿渠麦田受损，粟田耐风。':'北田麦穗受冻。';
    record(s,msg,log);
  }
  function health(s,log){
    const w=s.watershed,rows=s.villages.rows;
    let dead=false;
    for(const r of rows)if(r.sick){
      r.sick+=r.care?3:1;
      if(r.sick>=20){
        if(!dead&&!r.care&&r.displaced&&!r.relief&&!r.lost){
          dead=true;r.lost=true;r.work=false;w.health.lost++;
          r.history.push({...date(s),text:'疫后丧亲，家中缺少劳力'});
          s.domains.alert=s.turn;
          record(s,'避灾户 '+s.families[r.id-1].name+' 家中 '+r.helper+' 病故，可拨抚恤。',log);
        }
        r.sick=0;
      }
    }
    w.sick=rows.filter(r=>r.sick).length;
    w.sheltered=rows.filter(r=>r.displaced).length;
  }
  const date=s=>({year:s.year,day:s.day});
  function convoy(s,id){
    const w=s.watershed;
    const max=Math.min(12,4+Math.floor((s.buildings.road||0)/6)+operating(s,'granary')*2);
    const list=s.families.filter(f=>f.area===id).sort((a,b)=>{
      const score=f=>f.grain-(s.villages.rows[f.id-1].displaced?100:0)-(f.hungry?20:0);
      return score(a)-score(b)||a.id-b.id;
    }).slice(0,Math.min(max,Math.floor(s.grain)));
    const staff=operating(s,'clinic')+operating(s,'granary')+1;
    const cost=Math.ceil(list.length/staff);
    const reason=w.delivery?'已有粮车在途':w.regions[id].aid===s.turn?'今日已领':!list.length?'官粮不足':s.money<cost?'脚费不足':'';
    return {cost,list,reason};
  }
  function send(s,id,loan){
    const w=s.watershed,{cost,list,reason}=convoy(s,id);
    if(reason)return false;
    s.money-=cost;s.grain-=list.length;
    w.delivery={id,loan,due:s.turn+Math.max(1,4-s.buildings.bridge-operating(s,'depot')),ids:list.map(f=>f.id)};
    w.dispatched+=list.length;
    return true;
  }
  function deliver(s,log){
    const w=s.watershed,d=w.delivery;
    if(d&&s.turn>=d.due){
      for(const id of d.ids){
        const r=s.villages.rows[id-1],f=s.families[id-1];
        f.grain=round(f.grain+1);r.relief++;
        if(d.loan)r.debt++;
      }
      const reg=w.regions[d.id];
      reg.aid=s.turn;reg.pressure=clamp(reg.pressure-14);
      w.arrived+=d.ids.length;w.delivery=null;
      record(s,areas[d.id]+'粮车到村，逐户签收 '+d.ids.length+' 石。',log);
    }
    if(s.day===151||s.day===271)for(const r of s.villages.rows)if(r.debt){
      const f=s.families[r.id-1],repay=Math.min(r.debt,Math.max(0,Math.floor(f.grain)-1));
      f.grain=round(f.grain-repay);r.debt-=repay;s.grain+=repay;w.paidBack+=repay;
    }
  }
  function month(s,log){
    const w=s.watershed;
    if(s.day<=270)for(const p of w.fields){
      const irrigated=p.wet>=p.dry;
      p.soil=clamp(p.soil+(p.crop==='bean'?3:irrigated?-1:-2));
      p.salt=clamp(p.salt+(irrigated?1:-1)+(w.pump?.field===p.id?2:0));
      p.wet=0;p.dry=0;
    }
    for(const [id,reg] of Object.entries(w.regions)){
      const homes=s.families.filter(f=>f.area===id);
      const harm=homes.filter(f=>f.hungry||s.villages.rows[f.id-1].displaced||s.villages.rows[f.id-1].sick).length;
      const dry=homes.filter(f=>!f.water).length;
      const pressure=harm*2+(s.day<=270?Math.round(16*dry/homes.length):0)-5;
      reg.pressure=clamp(reg.pressure+pressure);
      reg.trust=clamp(reg.trust-Math.sign(pressure));
      if(reg.pressure>=30&&!reg.request){
        reg.request=harm?'赈粮安置':'请开分水闸';s.domains.alert=s.turn;
        record(s,areas[id]+'乡老请愿 · '+reg.request+'。',log);
      }
      if(reg.pressure>=75){s.trust=Math.max(0,s.trust-1);s.order=Math.max(0,s.order-1)}
    }
    w.groundwater=Math.min(72,w.groundwater+(s.drought?2:5));
  }
  function daily(s,model,ground,log=noop){
    const w=s.watershed;
    if(!w||s.review||s.ending||w.last>=s.turn)return;
    w.last=s.turn;
    if(w.pump&&s.turn>=w.pump.end)w.pump=null;
    crisis(s,log);deliver(s,log);health(s,log);
    ReignWater.refresh(s);ReignEconomy.irrigate(s);
    if(s.day<=270)for(const f of s.families){
      const p=w.fields[f.field-1];
      p[f.water?'wet':'dry']++;
      if(f.hungry||!f.water)p.bad++;
    }
    if(s.day%30===0)month(s,log);
  }
  function newYear(s,model,ground){
    const w=s.watershed;
    if(!w||w.year===s.year)return;
    w.year=s.year;w.bank=false;w.priority=0;w.weather=s.drought?'dry':'clear';w.flood=0;
    for(const r of s.villages.rows)r.relief=0;
    for(const p of w.fields){p.bad=0;p.soil=clamp(p.soil+7);p.salt=clamp(p.salt-4)}
    sync(s,model,ground);
  }
  function act(s,id,model,ground,log=noop){
    const w=s.watershed;
    if(!w||s.review||s.ending||typeof id!=='string')return false;
    const [a,b,c]=id.split(':'),p=w.fields[+b-1],reg=Object.hasOwn(areas,b)&&w.regions[b];
    const rows=s.villages.rows;
    let label='';
    if(id==='bank'){
      if(w.bank||s.grain<6||s.money<36||s.day>=123||s.drought)return false;
      s.money-=36;s.grain-=6;w.bank=true;
      label='东岸加堤，支银 36 两、粮 6 石，防本年汛灾';
    }else if(id==='clinic'){
      if(!w.sick||s.turn<w.clinicAt)return false;
      const n=Math.min(w.sick,2+operating(s,'clinic')*4);
      if(s.money<n*2||s.grain<n)return false;
      const ill=rows.filter(r=>r.sick).sort((r,t)=>Number(t.displaced)-Number(r.displaced)||r.id-t.id);
      for(const r of ill.slice(0,n))r.sick=0;
      s.money-=2*n;s.grain-=n;w.health.treated+=n;w.sick-=n;w.clinicAt=s.turn+3;
      label='巡诊 '+n+' 户，支银 '+2*n+' 两、粮 '+n+' 石';
    }else if(id==='return'){
      const hit=rows.filter(r=>r.displaced);
      if(!hit.length||w.weather==='flood'||s.money<4*hit.length||s.grain<2*hit.length)return false;
      for(const r of hit){
        r.displaced=false;
        if(r.home===r.native)r.fallow=false;
        r.history.push({...date(s),text:'退水返村，领种复耕'});
      }
      s.money-=4*hit.length;s.grain-=2*hit.length;
      w.sheltered=0;label='赈给种粮，安置返村 '+hit.length+' 户';
    }else if(id==='kin'){
      const r=rows.find(p=>p.lost&&!p.placed);
      if(!r||s.money<12||s.grain<2)return false;
      s.money-=12;s.grain-=2;
      const f=s.families[r.id-1];
      f.money=round(f.money+12);f.grain=round(f.grain+2);
      r.placed=true;w.health.placed++;label='赈恤 '+f.name+' 家，领银 12 两、粮 2 石';
    }else if(reg){
      if(a==='gate'&&(id==='gate:'+b+':on'||id==='gate:'+b+':off')&&reg.open!==(c==='on')){
        reg.open=c==='on';label=areas[b]+(reg.open?'开闸':'关闸');
      }else if(id==='hear:'+b&&reg.request&&s.money>=6){
        s.money-=6;reg.request='';reg.heard++;
        reg.pressure=clamp(reg.pressure-25);reg.trust=clamp(reg.trust+9);label='听取'+areas[b]+'请愿，支银 6 两调解';
      }else if((id==='aid:'+b||id==='loan:'+b)&&send(s,b,a==='loan')){
        label='发往'+areas[b]+(a==='loan'?'赈贷':'赈粮')+' '+w.delivery.ids.length+' 石，已装车';
      }else return false;
    }else if(p&&String(p.id)===b){
      if(id==='draw:'+b&&draw(s,p.id))label='第 '+b+' 田启井八日，动用地下水 16 份';
      else if(id==='priority:'+b){
        w.priority=w.priority===p.id?0:p.id;
        label=w.priority?'第 '+b+' 田先灌':'恢复旧例轮灌';
      }else if(id==='dredge:'+b&&p.drained!==s.year&&s.money>=12){
        s.money-=12;p.salt=clamp(p.salt-12);p.soil=clamp(p.soil+5);p.drained=s.year;
        label='第 '+b+' 田开沟排盐，支银 12 两';
      }else if(id==='crop:'+b+':'+c&&Object.hasOwn(crops,c)&&p.crop!==c&&s.grain>=2&&
          (s.day<=30||s.day>=151&&s.day<=165)&&p.sown!==s.year*2+Number(s.day>150)){
        p.crop=c;p.sown=s.year*2+Number(s.day>150);s.grain-=2;label='第 '+b+' 田换种'+crops[c]+'，支种粮 2 石';
      }else if(id==='inspect:'+b&&p.checked!==s.turn){
        p.checked=s.turn;
        if(!s.water.audit&&['settled','divide'].includes(s.water.status))ReignWater.act(s,'audit',log);
        const audit=s.water.audit?s.water.missing?'查实工料虚报 '+s.water.missing+' 两':'工料相符':'东渠未通，尚不能验料';
        label='查第 '+b+' 田 · 缺水或缺粮 '+p.bad+' 户日，地力 '+p.soil+'，盐分 '+p.salt+'。'+audit;
        w.checks.unshift({...date(s),id:p.id,text:label});if(w.checks.length>12)w.checks.pop();
      }else return false;
    }else return false;
    sync(s,model,ground);
    record(s,label+'。',log);return label;
  }
  function summary(s){
    const w=s.watershed;
    return weather[w.weather]+' · 获水 '+s.irrigated+' 户 · 告病 '+w.sick+' 户';
  }
  // 以所查田为中心横切一段河谷。岸线、渠格、田号来自与营造共用的地籍。
  function map(p,net,ground,register,s){
    if(!ground)return '';
    const ink={river:'#639895',canal:'#367f82',bridge:'#9e7250',field:'#bbae79',
      road:'#efe3c5',house:'#b68764',tree:'#8d9d66'};
    const list=coordsOf(s),b=s?.mapLayout?.bounds;
    const left=b?Math.max(-b.halfX,Math.min(b.halfX-67,p.x-34)):1;
    const top=b?Math.min(b.halfZ-23,Math.max(-b.halfZ,p.z-11)):Math.min(32,Math.max(-55,p.z-11));
    const paths={};
    for(let z=top;z<top+24;z++)for(let x=left;x<left+68;x++){
      const k=ground(x,z);
      if(ink[k])paths[k]=(paths[k]||'')+'M'+(x-left)*6+' '+((z-top)*6+3)+'h6';
    }
    const base=Object.entries(paths).map(([k,d])=>'<path stroke="'+ink[k]+'" stroke-width="6.2" d="'+d+'"/>').join('');
    const canals=net.cells.map(([x,z,on])=>'<rect x="'+(x-left)*6+'" y="'+(z-top)*6+
      '" width="6" height="6" fill="'+(on?'#174e60':'#ad5845')+'"/>').join('');
    const fields=list.map(([x,z],i)=>{
      const r=register[i];
      if(x<left||x>left+67||z<top+1||z>top+22)return '';
      return '<g transform="translate('+((x-left)*6+3)+' '+((z-top)*6+3)+')">'+
        '<circle r="10" stroke="'+(p.id===i+1?'#a3341f':'#f9e6bf')+'" stroke-width="'+(p.id===i+1?3:1)+
        '" fill="'+(r.water?'#245755':'#87633a')+'"/><text y="4" fill="#fff9dd">'+(i+1)+'</text></g>';
    }).join('');
    return '<svg aria-label="田渠位置，朱圈为所查田" role="img" viewBox="0 0 408 144" font-size="12" text-anchor="middle" style="display:block;width:100%;background:#e8d1a6">'+base+canals+fields+'</svg>';
  }
  function render(s,view,ui,model,ground){
    const w=s.watershed,p=w.fields[+view.field-1]||w.fields[0],k=p.id;
    const {act,locate,jump}=ui;
    const line=html=>'<div class="dm-row">'+html+'</div>';
    const note=t=>'<p class="dm-note">'+t+'</p>';
    const card=(t,b)=>'<section class="dm-card"><h3>'+t+'</h3>'+b+'</section>';
    const register=ReignEconomy.register(s),f=register[k-1];
    const picker='<select data-d-select="field" aria-label="选择田块">'+register.map((v,i)=>
      '<option value="'+v.field+'" '+(i===k-1?'selected':'')+'>'+v.label+' · '+v.water+'/'+v.homes+' 户有水</option>').join('')+'</select>';
    const warning=ReignDomains.warning(s);
    const head=line('<strong>'+summary(s)+'</strong>'+picker+locate(p.x,p.z,'到田边')+jump('villages','查乡户'))+
      (warning?'<p class="dm-warn">'+warning[1]+' · 尚有 '+(warning[0]-s.day)+' 日</p>':'');
    const gates=Object.entries(w.regions).map(([id,r])=>{
      const households=s.families.filter(v=>v.area===id).length;
      return '<tr><td>'+areas[id]+'</td><td>'+s.fields[id]+'/'+households+'</td><td>'+r.trust+' / '+r.pressure+'</td>'+
        '<td>'+act('gate:'+id+(r.open?':off':':on'),r.open?'关闸':'开闸')+'</td></tr>';
    }).join('');
    const intake=card('东渠分水',
      '<table><tr><th>灌区</th><th>得水</th><th>信任 / 积怨</th><th>闸令</th></tr>'+gates+'</table>'+
      note('东渠入田 '+w.intake+' 户，接通支渠另灌 '+w.branch+' 户，井灌 '+w.pumped+' 户。'+
        (s.cut?'上游截流减供 '+s.cut+' 户。':'')+'关闭一闸可让余水下泄。')+
      line(act('priority:'+k,w.priority===k?'恢复旧例':'第 '+k+' 田先灌')+
        act('draw:'+k,'汲井 · 8 两',s.money<8||w.groundwater<16||w.pump&&s.turn<w.pump.end||!w.regions[area(k)].open))+
      note('地下水 '+w.groundwater+'/72 份。开井耗 16 份，八日内每日最多补两户。'+
        (w.pump&&s.turn<w.pump.end?'第 '+w.pump.field+' 田井灌余 '+(w.pump.end-s.turn)+' 日。':'')));
    const net=w.network;
    const canals=card('支渠勘验 · '+net.connected+' / '+net.length+' 格连源',
      map(p,net,ground,register,s)+
      note('朱圈为所查田，绿签为有水田。自建渠深青为通、赭红为断。可沿南 45，从东 38 至东 46 连铺九格渠，接祁连河到柳湾第二田。')+
      line(locate(50,42,'看柳湾引水渠')+locate(36,-34,'看北河滩'))+
      note(net.fields.length?'可补水田号 '+net.fields.join('、')+'，每田最多增灌两户。':'尚无自建渠抵田。')+
      (net.cells.length?line(net.cells.slice(0,10).map(([x,z,on])=>locate(x,z,(on?'通':'断')+' '+x+'，'+z)).join('')):''));
    const soil=card(f.label+' · '+crops[p.crop]+'田',
      '<p>地力 '+p.soil+'　盐分 '+p.salt+'　实收 '+f.harvest+' 石</p>'+
      line(Object.entries(crops).map(([id,name])=>act('crop:'+k+':'+id,'种'+name,p.crop===id||s.grain<2||
        (s.day>30&&(s.day<151||s.day>165))||p.sown===s.year*2+Number(s.day>150))).join('')+
        act('dredge:'+k,'排盐 · 12 两',s.money<12||p.drained===s.year))+
      note('正月或六月上半月可换种一次，耗种粮 2 石。麦喜水、粟耐旱沙、豆养地。连灌积盐，每年可整治一次。')+
      line(act('inspect:'+k,'核查本田与料票',p.checked===s.turn))+
      note(w.checks.find(v=>v.id===k)?.text||'核对缺水、土质和东渠工料。侵吞经查实后可往水利追缴。'));
    const ch=w.health,n=Math.min(w.sick,2+4*operating(s,'clinic'));
    const hospital=card('医粮与安置',
      note('避灾 '+w.sheltered+' 户，已诊 '+ch.treated+' 户，亡故 '+ch.lost+' 人。每三日可派巡医，运转医馆每座增诊四户。')+
      line(act('bank','加堤 · 银 36 粮 6',w.bank||s.money<36||s.grain<6||s.day>=123||s.drought)+
        act('clinic','巡诊 '+n+' 户 · 银 '+2*n+' 粮 '+n,!n||s.turn<w.clinicAt||s.money<n*2||s.grain<n)+
        act('return','退水返村',!w.sheltered||w.weather==='flood'||s.money<w.sheltered*4||s.grain<w.sheltered*2)+
        act('kin','抚恤 · 银 12 粮 2',ch.lost<=ch.placed||s.money<12||s.grain<2))+
      note('平年四月前后备堤。退水后每户拨银 4 两、种粮 2 石，安置后复耕。'));
    const d=w.delivery;
    const relief=card('赈运与民情',
      note('发粮 '+w.dispatched+' 石，到村 '+w.arrived+' 石，收回赈贷 '+w.paidBack+' 石。'+
        (d?areas[d.id]+'粮车余 '+Math.max(1,d.due-s.turn+1)+' 日。':'每户一石，优先避灾、断粮户。赈贷在两季收成后按余粮归还。'))+
      Object.entries(w.regions).map(([id,r])=>{
        const q=convoy(s,id);
        return line('<b>'+areas[id]+'</b>'+act('aid:'+id,'赈粮',!!q.reason)+act('loan:'+id,'赈贷',!!q.reason)+
          '<span class="dm-note">'+(q.reason||'银 '+q.cost+' 粮 '+q.list.length)+'</span>'+
          (r.request?act('hear:'+id,'调解 · '+r.request+' 6 两',s.money<6):''));
      }).join('')+
      note('道路与义仓决定车载量，派粮按户收脚费，有医馆和义仓可减。积怨达 30 会请愿，达 75 则损及全县治安。'));
    return head+'<div class="dm-grid"><div>'+intake+soil+canals+'</div><div>'+hospital+relief+
      card('水吏呈报',note(w.events.slice(0,4).join('<br>')||'尚无灾报。'))+'</div></div>';
  }
  root.ReignWatershed={init,sync,allocate,daily,newYear,act,render,summary,factor,network,coords,coordsOf};
})(globalThis);
