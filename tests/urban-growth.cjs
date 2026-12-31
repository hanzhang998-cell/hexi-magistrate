'use strict';

const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const rootDir=path.join(__dirname,'..');
const loadIfExists=rel=>{
  const full=path.join(rootDir,rel);
  if(fs.existsSync(full))require(full);
};

require('../public/county/build.js');
require('../public/county/frontier-map.js');
loadIfExists('public/county/county-map.js');
loadIfExists('public/reign/city-plan.js');
for(const mod of [
  'water','economy','career','affairs','city','frontier',
  'households','private-works','borough','tenure','employment',
  'education','civic','villages','watershed','industry','reign','urban-growth'
]){
  require('../public/reign/'+mod+'.js');
}

const terrain=require('../scripts/city-terrain.cjs')();
const {
  Reign:R,
  ReignGrowth:G,
  ReignCity:C,
  ReignFrontier:F,
  ReignEconomy:E,
  ReignHomes:H,
  ReignPrivate:P,
  ReignBorough:B,
  ReignTenure:T,
  ReignEmployment:Emp,
  CountyBuild:CB
}=globalThis;

const validHealth=new Set(['兴旺','平稳','吃紧','凋敝']);
const checkLedger=a=>{
  assert.equal(a.cash,a.opening+a.income+a.rent+a.sales-a.spent,'民资账簿平衡');
  assert(Number.isSafeInteger(a.cash)&&a.cash>=0,'民资现银为非负整数');
};

function makeOasisGround(bounds={x:68,z:55}){
  // 简化绿洲测试底图：十字主驿道贯穿城郭并延伸至关厢，西北角设高崖，东北为宜居二三级台地，东侧设野河与林荫。
  const base=(x,z)=>{
    if(Math.abs(x)>bounds.x||Math.abs(z)>bounds.z)return 'rock';
    if(z===0&&Math.abs(x)<=bounds.x-4)return 'road';
    if(x===0&&Math.abs(z)<=bounds.z-4)return 'road';
    if(x>=-4&&x<=4&&z>=-4&&z<=4){
      if(x===0||z===0)return 'road';
      if(x===-3&&z===-3)return 'yamen';
      if(x===3&&z===-3)return 'stall';
      if(x===-3&&z===3)return 'hut';
    }
    // 河渠位于 x=38，留出主路穿过（z=0 已为 road）。
    if(x===38&&Math.abs(z)<=26&&z!==0)return 'river';
    if(x===-28&&z===6)return 'pond';
    if(x===-26&&z===5||x===-26&&z===7||x===6&&z===-8||x===8&&z===-8)return 'tree';
    return null;
  };
  base.bounds={...bounds};
  base.tierAt=(x,z)=>{
    if(x<=-22&&z<=-22)return 4; // 高崖禁建区
    if(x>=8&&x<=26&&z>=-18&&z<=18)return 2; // 宜居台地
    if(x>=27&&x<=35&&z>=-12&&z<=12)return 3;
    if(x===38&&Math.abs(z)<=26)return 0;
    return 1;
  };
  base.slopeOk=(x,z,w=1,d=1)=>{
    const hw=(w-1)/2,hd=(d-1)/2;
    for(let j=z-hd;j<=z+hd;j++){
      for(let i=x-hw;i<=x+hw;i++){
        if(base.tierAt(i,j)>=4)return false;
      }
    }
    return true;
  };
  return base;
}

// 1. 六阶城貌演进校验（荒村野聚 -> 河西府城）
{
  assert.equal(G.stages.length,6);
  assert.deepEqual(G.stages.map(st=>st.name),['荒村野聚','边塞聚落','河西邑镇','规制县城','丝路繁城','河西府城']);
  assert.deepEqual(G.stages.map(st=>st.id),['hamlet','settlement','township','county','city','capital']);

  const g=R.inaugurate('new','scholar',terrain.kind,{site:0,seed:1731});
  const s=g.s;
  s.map={id:'oasis',seed:1731,bounds:{x:68,z:55}};
  G.init(s);
  assert.equal(s.growth.stage,0);
  assert.equal(s.growth.score,0);

  const m0=G.evaluateMorphology(s,g.model,g.ground);
  assert.equal(m0.stage,0);
  assert.equal(m0.name,'荒村野聚');
  assert(m0.next&&m0.next.id==='settlement');
  assert(m0.progress>=0&&m0.progress<1);

  const fakeModel=(counts)=>({
    items:()=>{
      const arr=[];
      for(const [tool,n] of Object.entries(counts)){
        for(let i=0;i<n;i++)arr.push({tool,x:i,z:0,w:1,d:1,rotation:0});
      }
      return arr;
    }
  });
  const setServices=(kinds)=>{
    const byKind={};
    for(const k of kinds){s.buildings[k]=1;byKind[k]=1;}
    s.market.services={byKind,paid:0,released:0,cargo:0,surcharge:0};
  };

  // Stage 1: 边塞聚落
  s.homes=335;
  s.frontier.stage=1;s.frontier.ring='inner';
  setServices(['well']);
  const m1=G.evaluateMorphology(s,fakeModel({house:3,shop:1,road:12}),g.ground);
  assert.equal(m1.stage,1,'应晋入边塞聚落: '+m1.score);
  assert.equal(m1.name,'边塞聚落');

  // Stage 2: 河西邑镇
  s.homes=380;
  s.living.houses=[{x:4,z:4,level:2,ids:[1,2]}];
  s.industry={tier:1};
  setServices(['well','clinic','watch']);
  const m2=G.evaluateMorphology(s,fakeModel({house:6,shop:2,road:24}),g.ground);
  assert.equal(m2.stage,2,'应晋入河西邑镇: '+m2.score);
  assert.equal(m2.name,'河西邑镇');
  assert.equal(m2.metrics.courtyards,1);

  // Stage 3: 规制县城
  s.homes=430;
  s.frontier.stage=2;s.frontier.ring='inner';
  s.industry={tier:2};
  s.living.houses=[
    {x:4,z:4,level:2,ids:[1,2]},
    {x:-4,z:4,level:2,ids:[3,4]},
    {x:8,z:4,level:2,ids:[5,6]},
    {x:16,z:4,level:3,ids:[7,8]}
  ];
  setServices(['well','clinic','school','watch','workshop']);
  const m3=G.evaluateMorphology(s,fakeModel({house:8,shop:3,road:36}),g.ground);
  assert.equal(m3.stage,3,'应晋入规制县城: '+m3.score);
  assert.equal(m3.name,'规制县城');
  assert.equal(m3.metrics.courtyards,3);
  assert.equal(m3.metrics.towers,1);

  // Stage 4: 丝路繁城
  s.homes=480;
  s.frontier.stage=3;s.frontier.ring='outer';
  s.industry={tier:3};
  s.living.houses=[
    {x:4,z:4,level:2,ids:[1,2]},{x:-4,z:4,level:2,ids:[3,4]},
    {x:8,z:4,level:2,ids:[5,6]},{x:-8,z:4,level:2,ids:[7,8]},
    {x:18,z:4,level:3,ids:[9,10]},{x:38,z:4,level:3,ids:[11,12]}
  ];
  setServices(['well','clinic','school','watch','workshop','post','guild']);
  const m4=G.evaluateMorphology(s,fakeModel({house:12,shop:5,road:48}),g.ground);
  assert.equal(m4.stage,4,'应晋入丝路繁城: '+m4.score);
  assert.equal(m4.name,'丝路繁城');
  assert(m4.metrics.outerHomes>0&&m4.metrics.suburbHomes>0);

  // Stage 5: 河西府城
  s.homes=540;
  s.industry={tier:4};
  s.living.houses=[
    {x:4,z:4,level:2,ids:[1]},{x:-4,z:4,level:2,ids:[2]},
    {x:8,z:4,level:2,ids:[3]},{x:-8,z:4,level:2,ids:[4]},
    {x:12,z:4,level:2,ids:[5]},
    {x:16,z:4,level:3,ids:[6]},{x:-16,z:4,level:3,ids:[7]},{x:20,z:4,level:3,ids:[8]}
  ];
  setServices(['well','clinic','school','academy','watch','workshop','post','guild','bazaar']);
  const m5=G.evaluateMorphology(s,fakeModel({house:14,shop:6,road:56}),g.ground);
  assert.equal(m5.stage,5,'应晋入河西府城: '+m5.score);
  assert.equal(m5.name,'河西府城');
  assert.equal(m5.next,null);
  assert.equal(m5.progress,1);
}

// 2. 动态地价与吸引场（多图幅、缓存、路距、河流阻断/桥接、服务、水源、分区、高程崖壁）
{
  const savedPlan=globalThis.ReignPlan;
  try{
    const zones=new Map();
    const zKey=(x,z)=>x+','+z;
    for(let z=6;z<=14;z++)for(let x=6;x<=14;x++)zones.set(zKey(x,z),'residential');
    for(let z=-10;z<=-4;z++)for(let x=6;x<=14;x++)zones.set(zKey(x,z),'commercial');
    for(let z=6;z<=14;z++)for(let x=-18;x<=-8;x++)zones.set(zKey(x,z),'agricultural');
    for(let z=-12;z<=-6;z++)for(let x=-16;x<=-10;x++)zones.set(zKey(x,z),'industrial');
    const s={turn:1,homes:360,city:{tier:1},plan:{rev:1,zones}};
    globalThis.ReignPlan={
      zoneAt:(_s,x,z)=>zones.get(zKey(x,z))||null
    };

    // 测试三种图幅规格：compact 56x45, standard 68x55, vast 84x68
    for(const b of [{x:56,z:45},{x:68,z:55},{x:84,z:68}]){
      const gr=makeOasisGround(b);
      const md=CB.create(gr);
      const f1=G.evaluateGrid(s,md,gr,b);
      const f2=G.evaluateGrid(s,md,gr,b);
      assert.equal(f1,f2,'同回合未变动应命中 WeakMap 缓存');
      assert.deepEqual(f1.bounds,b);
      assert.equal(f1.landValue(-30,-30),0,'峭壁地价应为 0');
      assert.equal(f1.appeal(-30,-30),0,'峭壁宜居分应为 0');
      assert.equal(f1.shopAppeal(-30,-30),0,'峭壁商气应为 0');
      for(let z=-b.z;z<=b.z;z+=7){
        for(let x=-b.x;x<=b.x;x+=7){
          const lv=f1.landValue(x,z);
          if(gr.tierAt(x,z)>=4)assert.equal(lv,0);
          else assert(lv>=1&&lv<=12,'非峭壁地价须落在 1..12: '+lv);
        }
      }
    }

    const gr=makeOasisGround({x:68,z:55});
    const md=CB.create(gr);
    const baseField=G.evaluateGrid(s,md,gr);

    // 路距效应
    assert(baseField.roadDist(10,1)<baseField.roadDist(10,20));
    assert(baseField.landValue(10,1)>baseField.landValue(10,20));
    assert(baseField.shopAppeal(10,1)>baseField.shopAppeal(10,20));

    // 水源与林荫提升居住吸引
    assert(baseField.appeal(-25,6)>baseField.appeal(-25,20),'野塘旁胡杨荫庇处更宜居');

    // 高程台地偏好（tier 2 vs tier 1，在均远离分区时对比）
    assert(baseField.appeal(18,16)>baseField.appeal(-18,16),'台地高于平地且无农区抑制作祟');

    // 分区效应：住宅 > 农业；商业商气与地价更高；工业缩短职距但降低居住吸引
    assert(baseField.appeal(10,10)>baseField.appeal(-12,10),'住宅区宜居分高于农业保护区');
    assert(baseField.shopAppeal(10,-6)>baseField.shopAppeal(10,10),'商业区商气高于住宅区');
    assert(baseField.landValue(10,-6)>=baseField.landValue(-12,10),'商业区地价高于农业区');
    assert(baseField.landValue(-12,10)<=3,'农业保护区地价受抑制');
    assert(baseField.appeal(-12,10)<=2,'农业保护区宜居分大幅抑制');

    // 河流阻断服务与架桥复通 + 缓存随建筑变更失效
    assert(md.apply(md.plan('well',35,10,0)));
    assert(md.apply(md.plan('school',30,12,0)));
    const fWithSvc=G.evaluateGrid(s,md,gr);
    assert.notEqual(fWithSvc,baseField,'新增设施后缓存应失效');
    assert(fWithSvc.serviceScore(35,10)>=2,'井与乡学应叠加多种服务');
    assert(fWithSvc.serviceScore(40,10)<fWithSvc.serviceScore(35,10),'无桥河对岸服务覆盖受阻');

    // 在 x=38, z=10 架桥后，河对岸服务应复通提升
    assert(md.apply(md.plan('bridge',38,10,0)));
    const fBridged=G.evaluateGrid(s,md,gr);
    assert(fBridged.serviceScore(40,10)>fWithSvc.serviceScore(40,10),'架桥后河对岸应恢复服务覆盖');

    // 工业区缩短有效职距（先在城中落座工坊以便有基准职距）
    assert(md.apply(md.plan('workshop',-10,-2,0)));
    const fInd=G.evaluateGrid(s,md,gr);
    assert(fInd.jobDist(-12,-8)<fInd.jobDist(-12,-14),'工业区内部应强化就工吸引');

    // 重复水井不得冒充多种服务
    const svBefore=fInd.serviceScore(35,10);
    assert(md.apply(md.plan('well',32,6,0)));
    assert.equal(G.evaluateGrid(s,md,gr).serviceScore(35,10),svBefore,'重复建造水井不增服务种类数');

    // 修改规划版本号失效缓存
    s.plan.rev=2;
    const fRev=G.evaluateGrid(s,md,gr);
    assert.notEqual(fRev,fInd,'规划版本号变化应失效缓存');
  }finally{
    globalThis.ReignPlan=savedPlan;
  }
}

// 3. 旧档隔离、停建令与重复回合保护
{
  const legacy=R.inaugurate('town','scholar',terrain.kind);
  legacy.advance(29,false);
  const before=JSON.stringify([legacy.s,legacy.model.items()]);
  assert.equal(G.month(legacy.s,legacy.model,legacy.ground),null,'非 V3 局（无 s.map）不得运行自然演进');
  assert.equal(JSON.stringify([legacy.s,legacy.model.items()]),before);

  const gr=makeOasisGround({x:68,z:55});
  const v3=R.inaugurate('new','scholar',gr,{site:0,seed:1731});
  v3.s.map={id:'oasis',seed:1731,bounds:{x:68,z:55}};
  // 非月末
  assert.equal(G.month(v3.s,v3.model,gr),null,'非月末不得演进');

  // 停建令
  v3.s.day=30;v3.s.turn=30;
  v3.s.privateWorks.policy='stop';
  const itemsBefore=v3.model.items().length;
  const resStop=G.month(v3.s,v3.model,gr);
  assert(resStop&&resStop.builtLots.length===0&&resStop.lanesAdded===0&&resStop.upgraded.length===0&&resStop.suburbsAdded.length===0);
  assert.equal(v3.model.items().length,itemsBefore);
  assert.equal(v3.s.growth.lastTurn,30);
  assert.equal(G.month(v3.s,v3.model,gr),null,'同回合禁止重复执行');
  checkLedger(v3.s.privateWorks);
}

// 4. 36 个月 V3 绿洲有机生长模拟（含多地块、延巷、升层、关厢成市、农区保护、崖壁禁建、确定性重演）
function run36MonthSim(){
  const savedPlan=globalThis.ReignPlan;
  const zones=new Map();
  const zKey=(x,z)=>x+','+z;
  // 东侧规划大片住宅区（腹地暂未通路，考验延巷），北侧设商业区，西南设农业保护区
  for(let z=2;z<=16;z++)for(let x=6;x<=20;x++)zones.set(zKey(x,z),'residential');
  for(let z=-10;z<=-2;z++)for(let x=6;x<=18;x++)zones.set(zKey(x,z),'commercial');
  for(let z=4;z<=18;z++)for(let x=-20;x<=-6;x++)zones.set(zKey(x,z),'agricultural');

  globalThis.ReignPlan={zoneAt:(_s,x,z)=>zones.get(zKey(x,z))||null};
  try{
    const gr=makeOasisGround({x:68,z:55});
    const g=R.inaugurate('new','scholar',gr,{site:0,seed:2026});
    const {s,model}=g;
    // 在独立模型上应用扩展后的 V3 绿洲地形（避免 FrontierMap 随机干扰主十字驿道）。
    const v3Model=CB.create(gr);
    s.map={id:'oasis',seed:2026,bounds:{x:68,z:55}};
    s.plan={rev:1,zones,enclosure:{closed:1,stage:2}};
    delete s.frontier;
    s.city={tier:1,extraHomes:24}; // 县城界 31x26，留出 35..45 关厢空间
    s.money=2200;
    s.grain=1200;
    s.market.open=true;
    s.market.stock=420;
    s.market.housing=360;
    s.privateWorks.cash=620;
    s.privateWorks.opening=620;
    s.privateWorks.spent=0;
    s.privateWorks.income=0;
    s.privateWorks.rent=0;
    s.privateWorks.sales=0;
    // 锁定一片县衙预留街区
    s.privateWorks.zones.push({x:-10,z:-10,w:7,d:7});

    // 官建基础配套（井、乡学、医馆、工坊）并启用运维
    assert(v3Model.apply(v3Model.plan('well',6,2,0)));
    assert(v3Model.apply(v3Model.plan('workshop',-10,-2,0)));
    assert(v3Model.apply(v3Model.plan('school',10,-12,0)));
    assert(v3Model.apply(v3Model.plan('clinic',-6,2,0)));
    const census=()=>{
      for(const k of Object.keys(R.costs))s.buildings[k]=0;
      for(const it of v3Model.items())s.buildings[it.tool]++;
    };
    census();
    s.market.services={byKind:{well:1,workshop:1,school:1,clinic:1},paid:12,released:0,cargo:0,surcharge:0};
    s.industry={tier:2,transit:[
      {id:101,kind:'ship',good:'meal',qty:5,from:1,until:15,actor:'沙州驼社',route:0,risk:2,mode:'ship'},
      {id:102,kind:'work',good:'brick',qty:4,from:1,until:6,actor:'王户',route:0,risk:0,mode:'ship'}
    ]};
    H.sync(s,v3Model,gr);
    G.init(s);

    let maxLotsInMonth=0;
    let totalMultiLotMonths=0;
    const logs=[];
    const logFn=t=>logs.push(t);

    for(let m=1;m<=36;m++){
      s.turn=m*30;
      s.day=((m-1)%12+1)*30;
      s.year=Math.floor((m-1)/12)+1;
      // 模拟人口持续迁入、市集稳定补货、民资收租增长
      s.homes+=6;
      s.market.stock=420+m*12;
      s.market.caravans=[
        {id:m,grain:65,public:m%3===0,due:s.turn+5,route:m%3===0?'官运粮车':'西出商道',rerouted:false}
      ];
      // 每月按实际人口与住户对账并注资（模拟繁荣商贸月租与分红）
      H.sync(s,v3Model,gr);
      H.month(s,v3Model,gr,logFn);
      if(m%2===0){
        s.privateWorks.income+=85;
        s.privateWorks.cash+=85;
      }
      const res=G.month(s,v3Model,gr,logFn,census);
      assert(res,'第 '+m+' 月应正常执行演进');
      if(res.builtLots.length>maxLotsInMonth)maxLotsInMonth=res.builtLots.length;
      if(res.builtLots.length>=2)totalMultiLotMonths++;
      checkLedger(s.privateWorks);
      // 模拟商铺/住宅增多后偶尔触发外市人口上涨与街区升级
      if(m===12){
        s.city.tier=1;
        s.plan.enclosure={closed:2,stage:2};
      }
      if(m===24){
        s.homes+=30;
        s.privateWorks.income+=200;
        s.privateWorks.cash+=200;
        s.market.stock=800;
      }
    }

    const items=v3Model.items();
    // 地籍合法性复原校验：绝无重叠或越界
    const verifyModel=CB.create(gr);
    assert(verifyModel.restore(items),'全部演进地物须通过地籍复原校验');

    // 检查所有新增建筑未触碰高崖、农业保护区、锁定街区
    for(const it of items){
      const hw=(it.w-1)/2,hd=(it.d-1)/2;
      for(let z=it.z-hd;z<=it.z+hd;z++){
        for(let x=it.x-hw;x<=it.x+hw;x++){
          assert(gr.tierAt(x,z)<4,'禁止在峭壁营建: '+x+','+z);
          if(it.tool==='house'||it.tool==='shop'||it.tool==='road'){
            assert.notEqual(zones.get(zKey(x,z)),'agricultural','禁止侵占农业保护区: '+it.tool+'@'+x+','+z);
          }
        }
      }
      if(it.tool==='house'||it.tool==='shop'){
        assert(!(Math.abs(it.x+10)*2<it.w+7&&Math.abs(it.z+10)*2<it.d+7),'禁止闯入锁定街区');
      }
    }

    assert(s.growth.totalLots>=10,'36月应形成规模化民建: '+s.growth.totalLots);
    assert(maxLotsInMonth>=2&&totalMultiLotMonths>=1,'应触发单月多地块扩张');
    assert(s.growth.totalLanes>0,'应触发自发延巷: '+s.growth.totalLanes);
    assert(s.growth.totalUpgrades>0,'应触发院落升层: '+s.growth.totalUpgrades);
    assert(s.living.houses.some(h=>h.level>=2),'地籍住户表须实际升层至合院或楼院');
    assert(s.growth.totalSuburbs>0,'应触发关厢成市: '+s.growth.totalSuburbs);
    assert(s.growth.stage>=2,'城貌应至少跃迁至河西邑镇以上: '+s.growth.stage);
    assert(s.growth.history.length===36);

    // 村落健康校验
    for(const vid of ['willow','bridge','spring']){
      const vh=s.growth.villageHealth[vid];
      assert(vh,'应包含村落健康: '+vid);
      assert(validHealth.has(vh.status),'村落状态有效: '+vh.status);
    }

    // 实体绑定校验
    const bound=G.bindEntities(s,v3Model,gr);
    assert(bound.walkers.length>0&&bound.walkers.length<=48);
    const townWalkers=bound.walkers.filter(w=>!w.isFarmer);
    const farmWalkers=bound.walkers.filter(w=>w.isFarmer);
    assert(townWalkers.length>0&&farmWalkers.length>0,'行人须兼含城镇住户与田户');
    const peopleById=new Map(s.living.people.map(p=>[p.id,p]));
    const famById=new Map(s.families.map(f=>[f.id,f]));
    for(const w of townWalkers){
      const p=peopleById.get(w.personId);
      assert(p,'城镇行人须对应真实户籍 ID');
      assert.equal(w.name,p.name);
      assert.equal(w.job,p.job);
      assert.equal(w.address,p.address);
      const m=/^(-?\d+),(-?\d+)$/.exec(p.address);
      if(m){assert.equal(w.homeX,+m[1]);assert.equal(w.homeZ,+m[2]);}
    }
    for(const w of farmWalkers){
      const f=famById.get(w.personId);
      assert(f,'农家行人须对应真实田户 ID');
      assert.equal(w.name,f.name);
      assert.equal(w.job,'田户');
    }

    assert.equal(bound.caravans.length,2,'应绑定 1 支市集商队与 1 支在途商路货队（排除工单）');
    const mc=bound.caravans.find(c=>c.source==='market');
    const ic=bound.caravans.find(c=>c.source==='industry');
    assert(mc&&ic);
    assert(mc.progress>=0&&mc.progress<=1&&Number.isFinite(mc.x)&&Number.isFinite(mc.z));
    assert(ic.progress>=0&&ic.progress<=1&&ic.firm==='沙州驼社'&&ic.good==='面食'&&ic.routeName==='敦煌');
    assert(ic.isPublic===true);

    return {
      items,
      growth:s.growth,
      privateWorks:s.privateWorks,
      maxLotsInMonth,
      boundCount:bound.walkers.length,
      caravanCount:bound.caravans.length
    };
  }finally{
    globalThis.ReignPlan=savedPlan;
  }
}

const sim1=run36MonthSim();
const sim2=run36MonthSim();
assert.equal(JSON.stringify(sim1.items),JSON.stringify(sim2.items),'两次独立 36 月模拟地物须完全一致');
assert.equal(JSON.stringify(sim1.growth),JSON.stringify(sim2.growth),'两次独立 36 月模拟演进账须完全一致');
assert.equal(JSON.stringify(sim1.privateWorks),JSON.stringify(sim2.privateWorks),'两次独立 36 月模拟民资账须完全一致');

// 4b. 真实 CountyMap 与 ReignPlan 联调校验（{halfX, halfZ}、zoneRev、enclosure）
if(globalThis.CountyMap&&globalThis.ReignPlan){
  const layout=CountyMap.generate({biome:'oasis',size:'vast',seed:2026});
  const gr=(x,z)=>layout.at(x,z)?.kind||null;
  gr.bounds=layout.bounds;
  gr.tierAt=layout.tierAt;
  gr.slopeOk=layout.slopeOk;
  const s={turn:1,homes:360,city:{tier:1},map:{id:'oasis',seed:2026},mapLayout:layout,
    living:{people:[{id:1,name:'周安',job:'行商',income:2,money:3,address:'old'}],houses:[]},
    families:[{id:1,field:1,area:'willow',name:'张永安',water:true,income:1,money:2}],
    market:{open:true,stock:200,caravans:[]}};
  ReignPlan.init(s,layout.bounds);
  const md=CB.create(gr);
  const f1=G.evaluateGrid(s,md,gr);
  assert.deepEqual(f1.bounds,{x:84,z:68},'须正确识别 CountyMap halfX/halfZ 图幅');
  assert.equal(f1,G.evaluateGrid(s,md,gr),'未变动应命中缓存');
  s.plan.zones['10,10']='commercial';
  s.plan.zoneRev=1;
  const f2=G.evaluateGrid(s,md,gr);
  assert.notEqual(f2,f1,'zoneRev 递增须失效缓存');
  assert.equal(f2.zoneAt(10,10),'commercial');
  s.plan.enclosure={inner:{closed:true},outer:{closed:true},closed:true,avgStage:2.6,rings:[]};
  const mp=G.evaluateMorphology(s,md,gr);
  assert.equal(mp.metrics.closed,2,'应识别 ReignPlan 内外双环城郭');
  const b=G.bindEntities(s,md,gr);
  const fw=b.walkers.find(w=>w.isFarmer);
  assert(fw&&fw.workX===layout.fields[0].x&&fw.workZ===layout.fields[0].z,'田户须绑定 mapLayout 实际田坐标');
}

// 5. 离线合规检查
{
  const src=fs.readFileSync(path.join(rootDir,'public/reign/urban-growth.js'),'utf8');
  assert(!/(?:@import\s|\burl\(\s*["']?(?!data:|#)[^)]*\)|\b(?:fetch|import)\s*\(|new\s+(?:XMLHttpRequest|WebSocket|Audio|Image)\b)/.test(src),'须通过离线合规检查');
  assert(!src.includes('Math.random'),'严禁使用 Math.random');
}

console.log(
  '城镇演进通过 · 六阶城貌、三图幅地价吸引场、缓存与分区高程、36月模拟('+
  '民建'+sim1.growth.totalLots+', 延巷'+sim1.growth.totalLanes+', 升层'+sim1.growth.totalUpgrades+
  ', 关厢'+sim1.growth.totalSuburbs+', 终阶'+G.stages[sim1.growth.stage].name+' '+sim1.growth.score+
  ', 峰值月建'+sim1.maxLotsInMonth+'座)、实体绑定('+sim1.boundCount+'人/'+sim1.caravanCount+'队)、确定性重演'
);
