// 田户沿用原来的一百二十本家账。成员分工、住址、迁移和学业挂在同一户号下。
(function(root){
  'use strict';
  const noop=()=>{},round=n=>Math.round(n*100)/100;
  const cache=new WeakMap();
  const districts={
    willow:{name:'柳湾村',x:17,z:47},bridge:{name:'桥头村',x:49,z:-12},
    spring:{name:'榆泉村',x:-43,z:-28},city:{name:'县城老坊',x:0,z:0}
  };
  const districtsOf=s=>{
    const list=s?.mapLayout?.villages;
    if(!Array.isArray(list)||!list.length)return {...districts};
    const out={city:{...districts.city}};
    for(const v of list)out[v.id]={name:v.name,x:v.x,z:v.z};
    return out;
  };
  const boundsOf=s=>{const b=s?.map?.bounds||s?.mapLayout?.bounds;return {x:b?.halfX??b?.x??68,z:b?.halfZ??b?.z??55}};
  const main=id=>id<=24?'willow':id<=42||id>96?'bridge':'spring';
  const busy=s=>s.day>=121&&s.day<=150||s.day>=241&&s.day<=270;
  function note(s,r,text){
    r.history.push({year:s.year,day:s.day,text});
    if(r.history.length>20)r.history.shift();
  }
  function report(s,text){
    const a=s.villages.events;
    a.unshift(Reign.date(s.year,s.day)+'　'+text);
    if(a.length>20)a.pop();
  }
  function init(s,model,ground){
    if(!s.domains||s.villages)return;
    const b=boundsOf(s);
    const v=s.villages={last:s.turn-1,homes:districtsOf(s),routes:{},schools:[],moves:0,returns:0,
      reserve:0,spent:0,aid:0,earned:0,fees:0,graduates:0,auto:false,events:[],rows:[],titles:s.tenure.history.length};
    for(const f of s.families){
      const surname=f.name[0],id=f.id;
      v.rows.push({id,home:main(id),native:main(id),address:null,extra:0,fallow:false,history:[],
        helper:surname+'秀春秋桂梅青杏兰'[id%8]+'英娘枝月真荷香玉禾'[Math.floor(id/8)%9],
        child:surname+'知景小成文书'[id%6]+'川明星礼善宁湖河松'[Math.floor(id/6)%9],
        work:false,leave:false,care:false,school:'',studied:0,learned:false,wage:0,tuition:0,
        sick:0,displaced:false,debt:0,lost:false,relief:0});
    }
    // 口分田以原田号为准。田户另持的可营造附田才随补偿、换地而增减。
    for(let z=-b.z;z<=b.z;z++)for(let x=-b.x;x<=b.x;x++){
      const c=ReignTenure.cell(s,x,z);
      if(c.kind==='family'&&!c.private&&v.rows[c.id-1]&&c.ground!=='field')v.rows[c.id-1].extra++;
    }
    for(const r of v.rows){
      r.base=r.extra;
      r.address=address(v,r,r.home,ground);
    }
    sync(s,model,ground);
  }
  function address(v,r,home,ground){
    const h=v.homes[home];
    if(home==='camp')return {x:h.x,z:h.z};
    const found=[];
    for(let x=h.x-10;x<=h.x+10;x++)for(let z=h.z-6;z<=h.z+6;z++){
      const k=ground(x,z);
      if(k==='house'||k==='hut'||k==='tent')found.push({x,z});
    }
    return found[(r.id*17)%found.length]||{x:h.x,z:h.z};
  }

  // 跨村路程在地籍变动时重算。官道一步，田埂两步，河上只能过桥。
  function routes(s,items,model,ground){
    const b=boundsOf(s),stride=2*b.x+3,rows=2*b.z+3;
    const key=(x,z)=>(z+b.z+1)*stride+x+b.x+1;
    const v=s.villages,grid=new Uint8Array(stride*rows),steps=[1,-1,stride,-stride];
    for(let z=-b.z;z<=b.z;z++)for(let x=-b.x;x<=b.x;x++){
      const k=model.at(x,z)?.tool||ground(x,z);
      grid[key(x,z)]=!k||k==='field'||k==='tree'||k==='pasture'?2:
        k==='road'||k==='bridge'||k==='gate'?1:0;
    }
    const places={...v.homes};
    v.schools=[];
    for(const p of items)if(p.tool==='school'||p.tool==='academy'){
      const id='night'+p.x+','+p.z;
      places[id]=p;
      v.schools.push({id,x:p.x,z:p.z,name:(p.tool==='school'?'乡学':'州学')+'夜课',tool:p.tool});
    }
    const maxStep=s.map?450:300;
    v.routes={};
    for(const [name,start] of Object.entries(v.homes)){
      const dist=new Int16Array(grid.length).fill(999),queue=Array.from({length:maxStep+1},()=>[]);
      function edge(p){
        const a=(p.w||1)>>1,d=(p.d||1)>>1,list=[];
        for(let x=Math.max(-b.x,p.x-a-1);x<=Math.min(b.x,p.x+a+1);x++)
          for(let z=Math.max(-b.z,p.z-d-1);z<=Math.min(b.z,p.z+d+1);z++)
            if(grid[key(x,z)])list.push(key(x,z));
        return list;
      }
      for(const i of edge(start)){dist[i]=0;queue[0].push(i)}
      for(let t=0;t<maxStep-1;t++)for(const i of queue[t]){
        if(t!==dist[i])continue;
        for(const step of steps){
          const k=i+step,n=t+grid[k];
          if(grid[k]&&n<dist[k]&&n<=maxStep){dist[k]=n;queue[n].push(k)}
        }
      }
      v.routes[name]={};
      for(const [id,p] of Object.entries(places))
        v.routes[name][id]=name===id?0:Math.min(999,...edge(p).map(i=>dist[i]));
    }
  }
  function site(items){
    const roads=items.filter(p=>p.tool==='road');
    return items.find(p=>['farm','well'].includes(p.tool)&&(Math.abs(p.x)>24||Math.abs(p.z)>20)&&
      roads.some(q=>Math.abs(q.x-p.x)+Math.abs(q.z-p.z)<=5));
  }
  function move(s,r,to,ground,why){
    const v=s.villages;
    r.home=to;r.address=address(v,r,to,ground);
    if(to!==r.native)r.fallow=true;
    v.moves++;
    if(to===r.native)v.returns++;
    const text=why+' · '+v.homes[to].name+(r.fallow?'，原田待复耕':'');
    note(s,r,text);report(s,s.families[r.id-1].name+'家'+text);
  }
  function sync(s,model,ground){
    const v=s.villages;
    if(!v)return;
    const rows=s.tenure.history;
    while(v.titles<rows.length){
      const h=rows[v.titles++],who=v.rows[h.id-1],to=v.rows[h.toId-1];
      if(h.action==='征地'&&h.before==='family'&&who){
        who.extra=Math.max(0,who.extra-1);
        note(s,who,'征去附田一格，领 '+h.amount+' 两');
      }else if(h.action==='拨地'&&h.after==='family'&&to){
        to.extra++;note(s,to,'换得附田一格');
      }
    }
    const f=s.frontier,items=model.items(),camp=v.homes.camp;
    if(camp&&model.at(camp.x,camp.z)?.tool!==camp.tool){
      for(const r of v.rows)if(r.home==='camp')move(s,r,r.native,ground,'新庄撤并，返乡');
      delete v.homes.camp;
    }
    const stamp=[f?.stage,f?.cleared.length,v.homes.camp?.x,v.homes.camp?.z].join('/');
    const old=cache.get(s);
    if(old&&stamp===old.stamp&&items.length===old.items.length&&items.every((p,i)=>p===old.items[i]))return;
    cache.set(s,{items,stamp});
    routes(s,items,model,ground);
    const a=site(items);
    v.site=a?{x:a.x,z:a.z,tool:a.tool,w:a.w,d:a.d}:null;
  }
  // 副劳与学童共用世情簿的户内分工。旧档开册前仍按原三口登记办理。
  function duties(s,r){
    const h=s.society?.kin?.rows[r.id-1];
    if(!h)return {};
    const p=h.people[h.pupil-1],n=(s.year-1)*12+Math.ceil(s.day/30);
    const same=h.pupil===h.helper;
    return {missing:!h.helper,occupied:same&&!!r.school,
      reason:!p||p.died||same&&r.lost?'暂无在籍学童':n-p.born<72?'尚未满六岁':same&&r.work?'此人正在出工':''};
  }
  function lesson(s,r,id){
    const v=s.villages,night=v.schools.find(p=>p.id===id);
    const length=v.routes[r.home]?.[id]??999;
    const fee=night?12:8,lost=length<999?6+Math.ceil(length/5):0;
    const aid=night&&s.education.policy!=='normal'?fee:0;
    const cost=fee+lost-aid;
    const active=!night||v.schools.filter(p=>p.tool===night.tool).indexOf(night)<
      (s.market.services?.byKind?.[night.tool]||0);
    const reason=duties(s,r).reason||(!v.homes[id]&&!night?'无此学堂':id==='camp'?'新庄暂未设塾':
      !active?'学堂待拨款':r.learned?'已结业':length>96?'通学过远或路断':
      !r.school&&v.rows.filter(p=>p.school===id).length>=(night?4:6)?'学额已满':
      Math.round(s.families[r.id-1].money*100)<cost?'家计不足':aid>v.reserve+s.money*100?'学费减免待拨':'');
    return {cost,fee,lost,aid,length,reason,name:night?.name||v.homes[id]?.name+'私塾'};
  }
  function daily(s,model,ground,log=noop){
    const v=s.villages;
    if(!v||v.last>=s.turn||s.review||s.ending)return;
    v.last=s.turn;
    if(s.day%10)return;
    if(s.day%30===0)sync(s,model,ground);
    let students=0,fees=0;
    for(const f of s.families){
      const r=v.rows[f.id-1],dist=v.routes[r.home].city;
      const working=r.work&&!r.lost&&!r.displaced&&!r.sick&&!r.care&&dist<=140&&!(r.leave&&busy(s));
      r.wage=working?Math.max(5,32-Math.ceil(dist/7))+(r.learned?8:0):0;
      if(r.wage){
        f.money=round(f.money+r.wage/100);f.income=round(f.income+r.wage/100);
        v.earned+=r.wage;
      }
      if(s.day%30||!r.school)continue;
      const q=lesson(s,r,r.school);
      if(q.reason||r.displaced||r.sick){note(s,r,'停课 · '+(q.reason||'避灾养病'));continue}
      if(q.aid){
        // 夜课另立余分账，避免城镇日课的月报重复核销。
        if(v.reserve<q.aid){s.money--;v.reserve+=100;v.spent++;s.finance.expense++;s.finance.pending++}
        v.reserve-=q.aid;v.aid+=q.aid;
      }
      students++;
      f.money=round(f.money-q.cost/100);r.tuition+=q.cost;v.fees+=q.cost;fees+=q.cost;
      r.studied+=q.length>60?1:2;
      if(r.studied>=12){
        r.studied=12;r.school='';r.learned=true;v.graduates++;
        note(s,r,'结业，短工每旬增收八分');log(r.child+'结业，家中短工每旬增收八分。');
      }
    }
    if(students)report(s,'到课 '+students+' 人，学费与误工合计 '+(fees/100).toFixed(2)+' 两');
    if(v.auto&&s.day%90===0){
      const r=v.rows.find(h=>h.work&&h.home===h.native&&!h.displaced&&
        (v.routes[h.home].city<=62||h.school&&v.routes[h.home][h.school]>v.routes.city[h.school]+10));
      if(r&&v.rows.filter(h=>h.home==='city').length<12)move(s,r,'city',ground,'就近求学做工');
    }
  }
  function factor(s,f){
    const r=s.villages.rows[f.id-1];
    if(r.fallow||r.displaced)return 0;
    const area=(24+r.extra)/(24+r.base);
    return area*(r.sick?.55:1)*(r.lost?.86:r.care?.93:r.work&&!r.leave&&busy(s)?.76:1);
  }
  function act(s,id,model,ground,log=noop){
    const v=s.villages;
    if(!v||typeof id!=='string'||s.ending||s.review)return false;
    const [a,arg,to]=id.split(':'),r=v.rows[+arg-1];
    let text='';
    if(id==='plant'){
      if(v.homes.camp||!v.site||s.money<38||s.grain<5)return false;
      s.money-=38;s.grain-=5;
      v.homes.camp={...v.site,name:'新屯庄'};
      sync(s,model,ground);text='拨银 38 两、粮 5 石，就井田另立新屯庄';
    }else if(id==='migration'){
      v.auto=!v.auto;text=v.auto?'准许逐季随业迁居':'暂停自行迁居';
    }else{
      if(!r||id!==[a,r.id,...(to?[to]:[])].join(':'))return false;
      const f=s.families[r.id-1];
      const duty=duties(s,r);
      if(a==='move'){
        if(!Object.hasOwn(v.homes,to)||r.home===to||r.displaced||s.money<2)return false;
        if(to!==r.native&&v.rows.filter(h=>h.home===to&&h.native!==to).length>=12)return false;
        s.money-=2;move(s,r,to,ground,'迁居');log(f.name+'家迁居'+v.homes[to].name+'，拨移家费 2 两。');
        return '乡户迁居';
      }else if(a==='study'){
        const place=to||r.home;
        if(!Object.hasOwn(v.homes,place)&&!v.schools.some(p=>p.id===place))return false;
        if(r.school||lesson(s,r,place).reason)return false;
        r.school=place;text='为'+r.child+'报名'+lesson(s,r,place).name;
      }else if(to)return false;
      else if(a==='quit'&&r.school){r.school='';text='退学，保留已修课业'}
      else if(a==='hire'&&!duty.missing&&!duty.occupied&&!r.work&&!r.lost&&v.routes[r.home].city<=140&&
        v.rows.filter(h=>h.work).length<12+s.buildings.shop*2){
        r.work=true;text='副劳力签下县市短工'
      }else if(a==='resign'&&r.work){r.work=false;text='解除县市短工'}
      else if(a==='leave'&&r.work){r.leave=!r.leave;text=r.leave?'收获月返家帮农':'收获月照常做工'}
      else if(a==='care'&&!duty.missing&&!r.lost){r.care=!r.care;text=r.care?'副劳力留家照护':'恢复原分工'}
      else if(a==='reclaim'&&r.fallow&&r.home===r.native&&!r.displaced&&s.money>=6&&s.grain>=2){
        s.money-=6;s.grain-=2;r.fallow=false;text='支银 6 两、种粮 2 石复耕'
      }else return false;
      note(s,r,text);text=f.name+'家 · '+text;
    }
    log(text+'。');return '村落 · '+({plant:'立屯',migration:'迁居令',study:'报名',quit:'退学',
      hire:'雇契',resign:'解约',leave:'农忙假',care:'照护',reclaim:'复耕'})[a];
  }
  function newYear(s,model,ground){if(s.villages)sync(s,model,ground)}
  function summary(s){
    const v=s.villages;
    return '田籍 '+v.rows.length+' 户 · 在外 '+v.rows.filter(r=>r.home!==r.native).length+
      ' 户 · 待耕 '+v.rows.filter(r=>r.fallow).length+' 户';
  }
  function almanac(s){
    const month=Math.floor((s.day-1)/30);
    const ticks=Array.from({length:12},(_,i)=>{
      const fill=i===month?'#355a4f':i===4||i===8?'#c58c47':i<9?'#d8caa4':'#dddcce';
      return '<rect x="'+i*34+'" y="1" width="32" height="20" rx="2" fill="'+fill+'"/>'+
        '<text x="'+(i*34+16)+'" y="16" fill="'+(i===month?'#fff6dc':'#563d21')+'">'+
        (i===4?'夏收':i===8?'秋收':i+1)+'</text>';
    }).join('');
    return '<svg viewBox="0 0 406 23" style="display:block;width:100%" aria-label="农历，五、九月收获" role="img" font-size="12" text-anchor="middle">'+ticks+'</svg>';
  }
  function render(s,view,ui){
    const v=s.villages,r=v.rows[+view.house-1]||v.rows[0],f=s.families[r.id-1],home=v.homes[r.home];
    const {act,pick,jump,locate}=ui;
    const op=(a,label,disabled=false,title='')=>act(a+':'+r.id,label,disabled,title);
    const card=(title,body)=>'<section class="dm-card"><h3>'+title+'</h3>'+body+'</section>';
    const line=html=>'<div class="dm-row">'+html+'</div>';
    const text=t=>'<p class="dm-note">'+t+'</p>';
    const options=v.rows.map(p=>'<option value="'+p.id+'" '+(p===r?'selected':'')+'>第 '+p.id+' 户　'+s.families[p.id-1].name+' · '+v.homes[p.home].name+(p.fallow?'〔待耕〕':'')+(p.sick?'〔病〕':'')+'</option>').join('');
    const browse=line('<select data-d-select="house" aria-label="田籍户号">'+options+'</select>'+
      pick('house',r.id===1?120:r.id-1,'上一户')+pick('house',r.id===120?1:r.id+1,'下一户')+jump('watershed','看水土灾情'));
    const dist=v.routes[r.home].city;
    const family=card(f.name+'家 · '+home.name,
      line(locate(r.address.x,r.address.z,'看住所')+locate(...ReignWatershed.coordsOf(s)[f.field-1],'去第 '+f.field+' 田'))+
      '<p>家银 '+f.money.toFixed(2)+' 两　存粮 '+f.grain.toFixed(2)+' 石　年收 '+f.harvest+' 石</p>'+
      '<p>户主 '+f.name+' · '+(r.displaced?'避灾离田':r.sick?'养病':r.fallow?'原田待耕':'在田劳作')+'　'+(f.water?'有水':'缺水')+'</p>'+almanac(s)+
      text('口分田一份，另有附田 '+r.extra+' 格。'+(r.debt?'赈贷欠粮 '+r.debt+' 石。':'')+
        (r.fallow?'返乡后可申领种粮。':'地力和人手逐日计入收成。'))+
      (r.fallow?line(op('reclaim','复耕 · 银 6 粮 2',r.home!==r.native||r.displaced||s.money<6||s.grain<2)):''));
    const duty=duties(s,r);
    const labour=card(r.helper+' · '+(r.lost?'因疫故去':duty.missing?'暂无副劳力':r.care?'家中照护':r.work?'县市短工':'协助务农'),
      text('到县市 '+(dist>140?'路远难达':dist+' 步')+'。上旬工钱 '+(r.wage/100).toFixed(2)+' 两。'+
        (r.work?'五、九月若不告假，收获月生长减约两成。':'签短工后每旬可多领工钱，路远则扣脚费。'))+
      (r.lost||duty.missing?'':line(op(r.work?'resign':'hire',r.work?'解除短工':'签短工',!r.work&&(duty.occupied||dist>140||v.rows.filter(h=>h.work).length>=12+s.buildings.shop*2))+
        (r.work?op('leave',r.leave?'改为全年出工':'准农忙假'):'')+op('care',r.care?'结束照护':'留家照护')))+
      text('照护能缩短病程，期间暂停出工。'+(r.leave?'现按农忙假办理。':'')));
    const school=(id)=>{
      const q=lesson(s,r,id);
      return line(act('study:'+r.id+':'+id,q.name,!!q.reason,q.reason)+
        '<span class="dm-note">'+(q.reason||q.length+' 步 · 学费 '+q.fee+' 分，误工 '+q.lost+' 分'+(q.aid?'，减免 '+q.aid+' 分':''))+'</span>');
    };
    const q=r.school&&lesson(s,r,r.school);
    const study=card(r.child+' · 修课 '+r.studied+' / 12',
      text('已付学费及误工 '+(r.tuition/100).toFixed(2)+' 两。结业后每旬做工加 8 分。')+
      (r.learned?'<p>结业，凭据随户迁移。</p>':q?text(q.name+' · '+(q.reason||q.length+' 步，每月实付 '+q.cost+' 分'))+op('quit','退学保留进度'):
        [...new Set([r.home==='camp'?r.native:r.home,'city',...v.schools.map(p=>p.id)])].map(school).join('')));
    const area=card('城乡往返 · '+v.moves+' 次',
      text('移家费由县库出银 2 两。离村停耕，雇契与课业随户保留。每处可寄籍 12 户。')+
      Object.entries(v.homes).map(([id,h])=>{
        const n=v.rows.filter(p=>p.home===id).length;
        return line(act('move:'+r.id+':'+id,(id===r.home?'现居 ':'迁至 ')+h.name,id===r.home||r.displaced||s.money<2||
          id!==r.native&&v.rows.filter(p=>p.home===id&&p.native!==id).length>=12)+
          text(n+' 户'+(id===r.native?' · 原乡':'')));
      }).join('')+
      line(act('migration',v.auto?'暂缓随业迁居':'准随业迁居')+(!v.homes.camp?act('plant','立新屯 · 银 38 粮 5',!v.site||s.money<38||s.grain<5):''))+
      text(v.homes.camp?'井田拆除后新屯并回原村。':'城外自建水井或农田，五格内铺石板路即可立屯。')+
      text('准迁后每季一户。县市通路不超过 62 步，或迁居可少走十余步上学的短工，可自择迁入。'));
    return browse+'<div class="dm-grid"><div>'+family+labour+study+'</div><div>'+area+
      card('家中近事',text(r.history.slice(-5).reverse().map(h=>Reign.date(h.year,h.day)+'　'+h.text).join('<br>')||'本户沿用原田籍。'))+
      card('乡里来报',text(v.events.slice(0,3).join('<br>')||summary(s)))+'</div></div>';
  }
  root.ReignVillages={init,sync,daily,newYear,act,render,summary,factor,lesson};
})(globalThis);
