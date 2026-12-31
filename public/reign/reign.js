(function(root){
  'use strict';
  const stories={
    town:['河西小邑','府库尚足，春耕在即。推荐初次游玩。',{}],
    drought:['大灾之年','次年旱灾，前考未过。商会愿代筹渠款。',{year:2,fails:1,drought:true,money:840,grain:480,trust:54}],
    trade:['商路明珠','商旅云集，治安吃紧。',{money:1790,order:47,homes:461}],
    border:['边关告急','西营空虚，春末即有军情。',{defense:34,grain:620,merit:48}],
    new:['新城初立','无墙聚落，官银充足。自行勘选地势，筑屋招徕。',{homes:335,money:1520,trust:74}],
    ruins:['百废待兴','战后荒村，城垣尽失。自行勘图，从残垣中收料筑寨。',{money:580,grain:390,defense:44,homes:389}],
    corrupt:['积弊深重','里甲失信，前任留有亏空。',{trust:36,order:42,money:760,merit:42}]
  };
  const origins={
    scholar:['寒门','私银 70 · 民心 +6',70,1,{trust:6}],
    noble:['世家','私银 190 · 人脉 8',190,8,{}],
    soldier:['行伍','私银 95 · 边防 +12',95,2,{defense:12}],
    exile:['贬谪','私银 130 · 治安 +10 · 朝廷任务 −8',130,4,{order:10,merit:-8}]
  };
  const costs={road:4,canal:6,bridge:12,wall:8,gate:66,house:45,shop:68,farm:35,tree:2,erase:0,...ReignCity.costs};
  const date=(year,day)=>year+'年'+Math.ceil(day/30)+'月'+((day-1)%30+1)+'日';
  const modules={water:ReignWater,economy:ReignEconomy,office:ReignAffairs,career:ReignCareer};
  function start(scenario='town',origin='scholar',terrainAt=()=>null,selection=null){
    if(!Object.hasOwn(stories,scenario)||!Object.hasOwn(origins,origin))throw Error('无此出身或剧本');
    const isV3=selection?.mapVersion===3&&!!root.CountyMap;
    const mapCfg=isV3?CountyMap.normalizeConfig(selection):null;
    const mapLayout=mapCfg?CountyMap.generate(mapCfg):null;
    const frontier=!isV3&&selection!==null?ReignFrontier.init(scenario,selection):null;
    let activePlan=null;
    let clearedCacheLen=-1,clearedCacheSet=null;
    function isCleared(id){
      if(!id||!activePlan?.cleared?.length)return false;
      if(activePlan.cleared.length!==clearedCacheLen){
        clearedCacheLen=activePlan.cleared.length;
        clearedCacheSet=new Set(activePlan.cleared);
      }
      return clearedCacheSet.has(id);
    }
    function markFootprint(item,visit){
      const w=item.w||1,d=item.d||1;
      const x0=Math.round(item.x-(w-1)/2),z0=Math.round(item.z-(d-1)/2);
      for(let z=z0;z<z0+d;z++)for(let x=x0;x<x0+w;x++)visit(x,z);
    }
    const ground=mapLayout?Object.assign((x,z)=>{
      const entry=mapLayout.at(x,z);
      if(!entry)return null;
      if(isCleared(entry.id))return null;
      return entry.kind||null;
    },{
      isV3:true,bounds:mapLayout.bounds,mapLayout,heightAt:mapLayout.heightAt,tierAt:mapLayout.tierAt,slopeOk:mapLayout.slopeOk,parts:mapLayout.marks,revision:0
    }):frontier?ReignFrontier.ground(frontier,terrainAt):terrainAt.original||terrainAt;
    const model=CountyBuild.create(ground);
    const [, ,privateMoney,influence,bonus]=origins[origin];
    const s={scenario,origin,privateMoney,influence,year:1,day:1,turn:1,money:1280,grain:860,trust:68,
      order:70,defense:60,homes:436,merit:60,tax:'normal',drought:false,rank:0,fails:0,ending:'',
      fields:{willow:0,bridge:0,other:38},irrigated:38,log:[],ledger:[],buildings:{},...stories[scenario][2]};
    for(const [k,n] of Object.entries(bonus))s[k]+=n;
    if(frontier)s.frontier=frontier;
    if(mapCfg){
      s.map={version:3,...mapCfg,bounds:{...mapLayout.bounds,x:mapLayout.bounds.halfX,z:mapLayout.bounds.halfZ}};
      Object.defineProperty(s,'mapLayout',{value:mapLayout,writable:true,configurable:true});
      if(mapLayout.biome?.bonus?.defense)s.defense=Math.min(100,s.defense+mapLayout.biome.bonus.defense);
    }
    const journal=[];
    let ticks=0;
    function syncPlanDefense(){
      if(!s.plan||!root.ReignPlan)return;
      const next=ReignPlan.defenseBonus(s);
      const prev=s.plan.appliedDefense||0;
      if(next!==prev){
        s.defense=Math.max(0,Math.min(100,s.defense+next-prev));
        s.plan.appliedDefense=next;
      }
    }
    function syncGrowth(){
      if(!s.map||!root.ReignGrowth)return;
      if(!s.growth)ReignGrowth.init(s);
      const morph=ReignGrowth.evaluateMorphology(s,model,ground);
      s.growth.stage=morph.stage;
      s.growth.stageName=morph.name;
      s.growth.score=morph.score;
    }
    function census(){
      for(const key of Object.keys(costs))s.buildings[key]=0;
      for(const item of model.items())s.buildings[item.tool]++;
      if(frontier)ReignFrontier.recount(frontier,model);
    }
    function log(text){
      s.log.push({date:date(s.year,s.day),text});
      if(s.log.length>400)s.log.shift();
    }
    function balance(){return [s.money,s.grain,s.privateMoney]}
    function settle(before,label){
      const delta=balance().map((n,i)=>n-before[i]);
      if(delta.some(Boolean)){
        s.ledger.push({date:date(s.year,s.day),label,delta});
        if(s.ledger.length>450)s.ledger.shift();
      }
      for(const k of ['trust','order','defense','merit','influence'])s[k]=Math.max(0,Math.min(k==='influence'?20:100,s[k]));
    }
    census();
    // 跨县限水须在首轮灌溉之前存在。
    ReignCity.init(s);ReignAffairs.init(s);
    if(mapCfg&&root.ReignPlan){
      ReignPlan.init(s,mapLayout.bounds);
      activePlan=s.plan;
      if(mapCfg.walled){
        for(const m of mapLayout.marks){
          if(m.kind!=='wall'&&m.kind!=='gate')continue;
          const st=Number.isFinite(m.stage)?m.stage:2;
          markFootprint(m,(x,z)=>{s.plan.wallLevels[ReignPlan.key(x,z)]=st;});
        }
      }
      ReignPlan.sync(s,model,ground);
      syncPlanDefense();
    }
    for(const m of [ReignWater,ReignEconomy,ReignCareer])m.init(s);
    if(mapCfg&&root.ReignGrowth)syncGrowth();
    log(stories[scenario][0]+' · '+origins[origin][0]+'出身，到任河西。');
    if(frontier)log(FrontierMap.sites[frontier.site].name+' · 图号 '+frontier.seed+'。尚无城垣，可清理残垣、筹建木栅寨。');
    if(mapCfg)log(mapLayout.biome.name+'（'+mapLayout.bounds.name+'）· 图号 '+mapCfg.seed+(mapCfg.walled?' · 初立城郭。':' · 尚无城垣，可自由筑墙或兴坊。'));
    function nextYear(){
      s.year++;s.day=1;s.turn++;s.drought=s.year%3===2;s.merit=60;
      if(!s.reply)s.cut=0;
      for(const m of Object.values(modules))m.newYear?.(s,log);
      if(s.domains){
        const before=balance();
        ReignDomains.newYear(s,model,ground,log);
        settle(before,'六曹岁首交接');
      }
      ReignWater.refresh(s);ReignEconomy.irrigate(s);
      if(s.society?.town?.family)ReignCivic.sync(s,model,ground);
      log('新岁开印。'+(s.drought?'雪水偏少，旱情传至河西。':'祁连融雪，春耕将至。'));
    }
    function day(){
      if(s.review||s.ending)return false;
      const status=s.water.status,prior=s.petitions.length,reply=s.reply,grant=s.water.grantAt,deadline=s.water.deadline,rotate=s.water.rotateUntil;
      let renovated=false;
      if(s.domains){
        let last=balance();
        ReignDomains.daily(s,model,ground,log,(before,label)=>{
          settle(before,label);last=balance();
        });
        settle(last,'防灾口粮');
      }
      for(const [key,m] of Object.entries(modules)){
        const b=balance(),homes=s.homes;
        m.daily(s,log);
        settle(b,{water:'渠务及磨税',economy:'田市与官仓',office:'衙署与家计',career:'考核'}[key]);
        if(s.living&&homes!==s.homes){
          const reason=key==='economy'?(s.homes>homes?'民生安定，迁入本县':
            homes>ReignEconomy.capacity(s)?'居所不足，迁往外县':'生计艰难，离开本县'):'衙署安置来户';
          ReignBorough.reconcile(s,model,ground,log,reason);
          if(s.tenure&&s.day%30!==0)ReignCivic.sync(s,model,ground);
        }
        // 先处理迁入和衙署安置，再收取租金。年考读取结算后的收支和人口。
        if(s.living&&key==='office'){
          if(s.tenure&&s.day%30===0){
            const civic=balance();
            ReignCivic.month(s,model,ground,log);
            settle(civic,'学费减免与助学');
          }
          const start=balance();
          renovated=ReignBorough.daily(s,model,ground,log,census);
          settle(start,'官宅收租');
          if(s.map&&root.ReignGrowth&&s.day%30===0){
            if(!s.growth)ReignGrowth.init(s);
            const grown=ReignGrowth.month(s,model,ground,log,census);
            if(grown){
              const grownChanged=!!(grown.builtLots?.length||grown.lanesAdded||grown.upgraded?.length||grown.suburbsAdded?.length);
              if(grownChanged){
                census();
                if(s.plan&&root.ReignPlan){ReignPlan.sync(s,model,ground);syncPlanDefense();}
                if(s.borough)s.borough.revision=(s.borough.revision||0)+1;
                s.growth.rev=(s.growth.rev||0)+1;
              }
              if(grown.morphology){
                s.growth.stage=grown.morphology.stage;
                s.growth.stageName=grown.morphology.name;
                s.growth.score=grown.morphology.score;
              }
              if(grown.stageChanged||grown.upgraded?.length)renovated=true;
            }
          }
          if(s.regions?.fund&&s.day%30===0){
            const before=balance();
            ReignRegions.distribute(s,log);
            settle(before,'余银支用');
          }
          // 收租后可能已换宅或添设新工场。开城镇谱后，择业要按新址查路、查岗。
          const refresh=s.tenure&&(renovated||s.day%30===0);
          if(refresh&&s.society?.town)ReignCivic.sync(s,model,ground);
          if(s.society)ReignSociety.endDay(s,log,settle,model,ground);
          if(refresh&&!s.society?.town)ReignCivic.sync(s,model,ground);
        }
      }
      const finished=frontier&&ReignFrontier.daily(s,log);
      if(s.tenure&&finished)ReignCivic.sync(s,model,ground);
      const planDone=s.plan&&root.ReignPlan&&ReignPlan.daily(s,model,ground,log);
      if(planDone){census();syncPlanDefense();if(s.tenure)ReignCivic.sync(s,model,ground);}
      ReignEconomy.irrigate(s);
      if(s.domains)ReignDomains.report(s);
      ticks++;
      if(s.review)return true;
      const pause=s.domains?.alert===s.turn||renovated||!!finished||!!planDone||grant!==s.water.grantAt||status!==s.water.status||s.petitions.length>prior||
        reply!==s.reply||deadline===s.turn+1||rotate===s.turn+1||[30,150,180,270].includes(s.day);
      s.turn++;s.day++;
      // 年龄按出生月计算。翻月当天即可入学、就业，毕业者的加薪从这一天起生效。
      if(s.day%30===1&&s.society?.town?.family)ReignCivic.sync(s,model,ground);
      return pause;
    }
    function advance(n=1,interrupt=true,checkpoint){
      let ran=0,paused=false;
      if(!Number.isSafeInteger(n)||n<1)return {ran,paused};
      while(ran<n&&!s.review&&!s.ending&&!(s.domains&&ReignDomains.locked(s))){
        paused=day();ran++;
        if(checkpoint){
          if(s.review)checkpoint('year');
          else if(s.day%30===1)checkpoint('month'+(Math.floor((s.turn-1)/30)%2));
        }
        if(interrupt&&paused)break;
      }
      return {ran,paused};
    }
    function quote(plans){
      if(s.ending||s.review||!Array.isArray(plans)||!plans.length||plans.length>401)return null;
      const tool=plans[0]?.tool;
      if(typeof tool!=='string'||!Object.hasOwn(costs,tool))return null;
      const good=[];
      for(const p of plans){
        if(p?.tool!==tool)continue;
        const target=model.plan(tool,p.x,p.z,p.rotation);
        if(target.ok&&!ReignCity.reason(s,model,target))good.push(target);
      }
      if(!good.length||ReignCity.limits(s,tool,good.length).length)return null;
      const items=good.map(({x,z,rotation})=>({tool,x,z,rotation})),works=costs[tool]*good.length;
      if(!s.tenure)return {tool,items,money:works};
      const method=plans[0].method??'fair';
      if(!Object.hasOwn(ReignTenure.methods,method)||typeof method!=='string')return null;
      if(method!=='fair')items[0].method=method;
      const land=ReignCivic.quote(s,good,method);
      return {tool,items,money:works+land.cost,works,land};
    }
    function construct(plans){
      const q=quote(plans);
      if(!q||q.money>s.money||q.items.length!==plans.length)return false;
      const before=model.items();
      if(q.land){
        // 批量铺路可能有重叠，先预演全批，成功后才能向各受偿户发款。
        if(!q.land.ok)return false;
        if(q.items.length>1){
          const test=CountyBuild.create(ground);
          if(!test.restore(before)||!q.items.every(p=>test.apply(test.plan(p.tool,p.x,p.z,p.rotation))))return false;
        }
        if(!ReignCivic.pay(s,q.items,q.land,log))return false;
      }
      const erasedWalls=[];
      if(s.plan&&root.ReignPlan&&q.tool==='erase'){
        for(const {x,z} of q.items){
          const target=model.at(x,z);
          if(target&&(target.tool==='wall'||target.tool==='gate'))erasedWalls.push(target);
        }
      }
      for(const {tool,x,z,rotation} of q.items){
        if(!model.apply(model.plan(tool,x,z,rotation))){model.restore(before);return false}
      }
      census();
      if(s.plan&&root.ReignPlan){
        if(q.tool==='wall'||q.tool==='gate'){
          const def=CountyBuild.tools[q.tool];
          for(const {x,z,rotation} of q.items){
            const rot=rotation%2===1;
            markFootprint({x,z,w:rot?def.d:def.w,d:rot?def.w:def.d},(cx,cz)=>{
              const k=ReignPlan.key(cx,cz);
              if(!Object.hasOwn(s.plan.wallLevels,k))s.plan.wallLevels[k]=1;
            });
          }
        }else if(q.tool==='erase'&&erasedWalls.length){
          for(const target of erasedWalls){
            markFootprint(target,(cx,cz)=>{
              const rem=model.at(cx,cz);
              if(!rem||rem.tool!=='wall'&&rem.tool!=='gate'){
                const gk=ground(cx,cz);
                if(gk!=='wall'&&gk!=='gate')delete s.plan.wallLevels[ReignPlan.key(cx,cz)];
              }
            });
          }
        }
        ReignPlan.sync(s,model,ground);
        syncPlanDefense();
      }
      ReignEconomy.reconcile(s);
      s.money-=q.works??q.money;
      log('营造 · '+CountyBuild.tools[q.tool].name+' × '+plans.length+'，用银 '+q.money+' 两。');
      return true;
    }
    function act(subject,id){
      if(typeof subject!=='string'||s.ending||s.review&&subject!=='career'||s.domains&&ReignDomains.locked(s)&&subject!=='border')return false;
      const b=balance(),rank=s.rank,review=!!s.review;
      let label;
      if(subject==='society'){
        if(!s.domains||!root.ReignSociety||!(label=ReignSociety.act(s,id,log)))return false;
      }else if(subject==='domains'||s.domains&&Object.hasOwn(ReignDomains.names,subject)){
        if(!root.ReignDomains||!(label=ReignDomains.action(s,subject,id,model,ground,log)))return false;
      }else if(['civic','employment','education','land'].includes(subject)){
        if(!(label=ReignCivic.action(s,model,ground,subject,id,log)))return false;
        if(s.society?.town&&(subject==='employment'||subject==='education'))SocietyTownChoices.manual(s,subject,id);
      }else if(subject==='living'){
        if(!(label=ReignBorough.act(s,model,ground,id,log)))return false;
      }else if(subject==='build'){
        if(!construct(id))return false;
        label='营造 · '+CountyBuild.tools[id[0].tool].name;
      }else if(subject==='plan'){
        if(!s.plan||!root.ReignPlan||!(label=ReignPlan.act(s,id,model,ground,log)))return false;
        if(id.startsWith('clear:')){
          clearedCacheLen=-1;
          ground.revision=(ground.revision||0)+1;
          ground.parts=mapLayout.marks.filter(m=>!isCleared(m.id));
        }
        census();
        ReignPlan.sync(s,model,ground);
        syncPlanDefense();
      }else if(subject==='frontier'){
        if(!frontier||!(label=ReignFrontier.act(s,model,id,log)))return false;
        if(id.startsWith('clear:'))ReignFrontier.recount(frontier,model);
      }else if(subject==='city'){
        if(!ReignCity.expand(s,id,log))return false;
        label='扩城 · '+ReignCity.level(s).name;
      }else if(subject==='case'){
        const c=s.petitions[0];
        if(!c||!ReignAffairs.resolve(s,c,id,log))return false;
        label=ReignAffairs.subjects[c.kind][0];
      }else{
        if(!Object.hasOwn(modules,subject))return false;
        const m=modules[subject],option=m.options(s).find(o=>o.id===id);
        if(!option||option.disabled||!m.act(s,id,log))return false;
        label=option.title;
      }
      if(s.living&&subject!=='living'&&(subject==='build'||subject==='city'||subject==='frontier'||
          s.living.people.length+s.families.length!==s.homes)){
        ReignBorough.reconcile(s,model,ground,log,subject==='case'?'县衙受理安置':undefined);
      }
      if(s.tenure&&!s.review&&!s.ending&&subject!=='civic')ReignCivic.sync(s,model,ground);
      if(s.domains&&!s.review&&!s.ending)ReignDomains.sync(s,model,ground,log);
      if(rank>s.rank&&s.rank===0){
        const c=s.petitions.find(c=>c.kind==='cut');
        if(c){s.petitions.splice(s.petitions.indexOf(c),1);s.reply=s.turn+12;log('卸州印，未结截水案移交新任知州。')}
      }
      ReignEconomy.irrigate(s);
      if(s.growth&&root.ReignGrowth&&(subject==='build'||subject==='city'||subject==='plan'||subject==='living'))syncGrowth();
      settle(b,label);
      journal.push([ticks,subject,subject==='build'?id.map(({tool,x,z,rotation,method},i)=>
        i===0&&s.tenure&&method&&method!=='fair'?{tool,x,z,rotation,method}:{tool,x,z,rotation}):id]);
      if(review&&!s.review&&!s.ending)nextYear();
      return true;
    }
    // 存初始条件与有序操作。重放总在空白副本执行，通过后才替换玩家当前地图。
    function file(){
      if(s.map)return JSON.stringify({version:'hexi-reign-3',mapVersion:3,scenario,origin,map:{biome:s.map.biome,size:s.map.size,seed:s.map.seed,walled:s.map.walled,...(s.map.ink?{ink:true}:{})},ticks,journal});
      if(frontier)return JSON.stringify({version:'hexi-reign-2',scenario,origin,seed:frontier.seed,site:frontier.site,ticks,journal});
      return JSON.stringify({version:'hexi-reign-1',scenario,origin,ticks,journal});
    }
    return {s,model,ground,act,advance,quote,file};
  }
  // 立籍是首道政令。旧任职档未曾立籍时，重演不会在往年凭空加盖民宅或追收租银。
  function inaugurate(...args){
    const game=start(...args);
    game.act('living','register');
    return game;
  }
  function govern(...args){
    const game=inaugurate(...args);
    game.act('civic','open');
    return game;
  }
  function campaign(scenario,origin,terrainAt,selection=null,difficulty='normal'){
    const g=govern(scenario,origin,terrainAt,selection);
    if(!g.act('domains','open:'+difficulty))throw Error('六曹簿未能开立');
    return g;
  }
  function load(json,terrainAt){
    const x=JSON.parse(json);
    if(!['hexi-reign-1','hexi-reign-2','hexi-reign-3'].includes(x?.version)||!Array.isArray(x.journal)||!Number.isSafeInteger(x.ticks)||x.ticks<0||
       typeof x.scenario!=='string'||typeof x.origin!=='string')throw Error('任职档无效');
    if(x.version==='hexi-reign-3'&&!root.CountyMap)throw Error('缺少全县舆图生成器');
    if(x.version==='hexi-reign-3'&&x.mapVersion!==3)throw Error('任职档舆图版本无效');
    const selection=x.version==='hexi-reign-3'?{mapVersion:3,...CountyMap.savedConfig(x.map)}:x.version==='hexi-reign-2'?{seed:x.seed,site:x.site}:null;
    const game=start(x.scenario,x.origin,terrainAt,selection);
    let at=0;
    function move(t){
      if(!Number.isSafeInteger(t)||t<at||t>x.ticks||game.advance(t-at,false).ran!==t-at)throw Error('日期顺序错误');
      at=t;
    }
    for(const [t,subject,id] of x.journal){
      move(t);
      if(!game.act(subject,id))throw Error('无法复原任职记录');
    }
    move(x.ticks);return game;
  }
  root.Reign={start,inaugurate,govern,campaign,load,stories,origins,costs,date,modules};
})(globalThis);
