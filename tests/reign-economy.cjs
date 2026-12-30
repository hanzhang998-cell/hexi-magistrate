'use strict';

const assert=require('node:assert/strict');
require('../public/reign/economy.js');
const E=globalThis.ReignEconomy;
function game(extra={}) {
  const s={turn:1,day:1,year:1,money:1280,grain:860,privateMoney:100,trust:68,
    order:70,defense:60,homes:436,scenario:'town',drought:false,
    buildings:{},fields:{willow:0,bridge:0,other:38},irrigated:38,...extra};
  E.init(s);
  return s;
}
const full={fields:{willow:24,bridge:18,other:78},irrigated:120};
const dry={drought:true,scenario:'drought'};
const add=(items,k)=>items.reduce((sum,a)=>sum+a[k],0);
const cents=n=>Math.round(n*100);
function step(s,n) {
  while(n--){
    if(s.day>360){s.day=1;s.year++;E.newYear(s)}
    E.daily(s);
    s.day++;
    s.turn++;
  }
  return s;
}
function conserved(s) {
  const m=s.market, f=s.finance;
  const incoming=add(m.caravans.filter(c=>!c.rerouted),'grain');
  return cents(s.grain+add(s.families,'grain')+m.stock+incoming+
    f.rations+f.householdFood+f.townFood+m.divertedGrain-s.output-m.dispatched);
}

// 逐户按田登记，水利模块可以随时更新闸令。查询不改变存档。
{
  const s=game(), before=structuredClone(s), rows=E.register(s);
  assert.equal(s.families.length,120);
  assert.equal(new Set(s.families.map(f=>f.id)).size,120);
  assert.deepEqual(rows.map(r=>r.homes),[6,6,6,6,5,5,4,4,9,9,9,9,9,9,8,8,8]);
  assert.equal(add(rows,'water'),38);
  assert(E.summary(s).includes('常赋')&&E.details(s).length);
  E.options(s);
  assert.deepEqual(s,before);
  s.fields={willow:17,bridge:8,other:42};
  E.irrigate(s);
  assert.deepEqual(E.register(s).map(r=>r.water),[6,6,5,0,5,3,0,0,9,9,9,9,6,0,0,0,0]);
  assert.equal(s.families.filter(f=>f.water).length,67);
  assert.equal(s.families[24].area,'bridge');
}

// 以整个系统盘点，排除外购粮和本年收成，补回消费、改道路损。不论领赈、买粮还是跨月读档都不能多一石。
{
  const s=game(dry), initial=conserved(s);
  for(let i=1;i<=360;i++) {
    if(i===1)assert(E.act(s,'buy'));
    if(i===30||i===210)assert(E.act(s,'relief'));
    if(i===72)assert(E.act(s,'close'));
    if(i===116)assert(E.act(s,'open'));
    if(i===151)assert(E.act(s,'heavy'));
    if(i===216)assert(E.act(s,'light'));
    E.daily(s);
    assert.equal(conserved(s),initial,'第'+i+'日粮食守恒');
    assert.equal(s.money,1280+s.finance.revenue-s.finance.expense);
    assert.equal(s.grain,860+s.finance.grainIn-s.finance.grainOut);
    assert.equal(s.privateMoney,100);
    assert.equal(s.output,add(s.families,'harvest'));
    assert(s.families.every(f=>f.grain>=0&&f.money>=0&&Number.isFinite(f.income)));
    if(i===30||i===150||i===270||i===360){
      const saved=JSON.parse(JSON.stringify(s));
      E.daily(s);
      assert.deepEqual(s,saved);
    }
    s.turn++;s.day++;
  }
  assert(s.market.diverted>0);
  const arrivals=s.market.arrivals;
  const money=s.money, grain=s.grain;
  s.day=1;s.year++;
  E.newYear(s);
  assert(arrivals>0);
  assert.equal(s.output+s.market.arrivals+s.market.diverted,0);
  assert.equal(s.money,money);
  assert.equal(s.grain,grain);
  assert(s.families.every(f=>f.income===0&&f.harvest===0));
}

// 官运不得抵扣未发货的粮，商队可在途中改道。车队一旦转向，不随重开互市折返。
{
  const s=game();
  step(s,24);
  assert(E.act(s,'buy'));
  assert(!E.act(s,'buy'));
  assert(E.act(s,'close'));
  assert(!E.act(s,'open'));
  const copy=JSON.parse(JSON.stringify(s));
  const before=s.grain;
  step(s,11);
  assert.equal(s.grain,before-22);
  assert.equal(s.market.diverted,1);
  assert.equal(s.market.divertedGrain,copy.market.caravans[0].grain);
  step(s,1);
  assert.equal(s.grain,before-22+60);
  assert.equal(s.market.arrivals,copy.market.arrivals+60);
  assert.deepEqual(step(copy,12),s);
  step(s,18);
  assert(E.act(s,'open'));
  assert(!E.act(s,'close'));
  assert.equal(s.market.caravans.length,0);
  const wait=step(game({order:31}),16), guard=game({order:31});
  assert(E.act(guard,'guard'));
  assert(!E.act(guard,'guard'));
  step(guard,16);
  assert.equal(wait.market.arrivals,0);
  assert(guard.market.arrivals>0);
  assert(guard.price<wait.price);
}

// 禁止连点、透支和同日来回调税；缺粮户优先得到救济。
{
  const poor=game({money:0,grain:0});
  const copy=structuredClone(poor);
  for(const id of ['relief','guard','buy','normal','unknown'])assert(!E.act(poor,id));
  assert.deepEqual(poor,copy);
  const s=game(dry), stocks=conserved(s);
  s.families[0].grain=0;
  const prior=conserved(s);
  assert.notEqual(stocks,prior);
  assert(E.act(s,'relief'));
  assert.equal(s.families[0].grain,.6);
  assert.equal(conserved(s),prior);
  assert(!E.act(s,'relief'));
  assert(E.act(s,'heavy'));
  assert(!E.act(s,'light'));
  step(s,60);
  assert(E.act(s,'normal'));
  const hunger=game({money:0,grain:0,order:22});
  hunger.market.stock=0;
  hunger.families.forEach(f=>{f.grain=0;f.money=0});
  step(hunger,9);
  assert.equal(hunger.families[0].hungry,9);
  const aided=structuredClone(hunger);
  aided.money=12;aided.grain=48;
  assert(E.act(aided,'relief'));
  assert.equal(aided.families.filter(f=>f.hungry).length,40);
  assert.equal(aided.money+aided.grain,0);
  step(hunger,21);
  assert(hunger.trust<68&&hunger.homes<436&&hunger.finance.monthPeak===120);
}

// 两季实收、建设收益、税负后果、施工工钱和商会优先购地权均须作用于实际户账。
{
  const town=step(game(),360), drought=step(game(dry),360), wet=step(game(full),360);
  const added=step(game({...full,buildings:{house:4,shop:4,farm:5}}),360);
  const heavy=step(game({tax:'heavy'}),360);
  assert(town.output>1800&&town.output<2050);
  assert(drought.output>1150&&drought.output<1400);
  assert(wet.output>2950&&wet.price<town.price);
  assert(wet.output<added.output&&added.homes>460);
  assert(town.money-1280>=550&&town.money-1280<750);
  assert(heavy.money>town.money&&heavy.trust<town.trust);
  const late=step(game(),149);
  assert.equal(late.output,0);
  Object.assign(late,full);
  step(late,1);
  assert(late.output<step(game(full),150).output*.7);
  const plain=step(game(),10);
  const works=step(game({water:{lastWork:8}}),10);
  const guild=step(game({water:{guild:'accepted'}}),10);
  assert(works.families[0].income>plain.families[0].income);
  assert(guild.price>plain.price);
  assert(step(game({...dry,buildings:{canal:18}}),360).output>drought.output);
  console.log('年收试算通过，常态'+town.output+'石，旱情'+drought.output+'石，满灌'+wet.output+'石，县库常态年净余'+(town.money-1280)+'两。');
}
{
  const s=step(game(),355);
  assert(E.act(s,'buy'));
  step(s,5);
  const cargo=add(s.market.caravans.filter(c=>!c.rerouted),'grain');
  assert(cargo>=60);
  const copy=JSON.parse(JSON.stringify(s));
  const remaining=s.grain;
  step(s,7);
  assert.equal(s.market.openingCargo,cargo);
  assert.equal(s.grain,remaining+60);
  assert.deepEqual(step(copy,7),s);
}
console.log('通过17田120户、水粮守恒、商旅改道、官运跨月、赈济、税负与建设增益测试。');

// 取实际地籍核对田号、户数、地图定位与格心回查，不另造一份坐标表。
{
  const fs=require('node:fs'), vm=require('node:vm');
  const ctx=vm.createContext({ReignEconomy:E});
  ctx.window=ctx;
  for(const name of ['demo/three.min','county/world','county/land','reign/fields']){
    const file=require.resolve('../public/'+name+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});
  }
  const terrain=ctx.countyTerrain();
  ctx.makeCountyLand(ctx.THREE,new ctx.THREE.Scene(),terrain.mark);
  const map=ctx.reignFields(terrain,null,{getContext:()=>null});
  const identities=terrain.marks.filter(p=>p.kind==='field').map(p=>map.find(p));
  assert.equal(new Set(identities).size,17);
  assert.equal(map.find(terrain.at(36,0)),0);
  assert.equal(map.find(null),0);
  assert.equal(map.place(0),null);
  for(const row of E.register(game())){
    const [label,x,z]=map.place(row.field);
    assert.equal(label,row.label);
    assert.equal(map.find(terrain.at(Math.round(x),Math.round(z))),row.field);
    if(row.area==='willow')assert(z>38);
    if(row.area==='bridge')assert(x>40&&z>0&&z<21);
  }
}
console.log('通过原始灌田地籍与17块田号、定位、格心反查一致性测试。');

const limits=Object.fromEntries(Object.entries(E.facilities).map(([id,f])=>[id,f.limit]));
const open=(buildings,extra={})=>step(game({buildings,...extra}),30);
// 首月无免费效果，退建不退本期拨款，重建也不能占用旧名额。
{
  assert.equal(Object.keys(limits).length,15);
  for(const f of Object.values(E.facilities)) {
    assert(Number.isInteger(f.upkeep)&&f.upkeep>0);
    assert(Number.isInteger(f.limit)&&f.limit>=1&&f.limit<=8);
    assert(f.effect.length);
  }
  const s=game({buildings:{...limits}}),before=structuredClone(s);
  const plan=E.operations(s);
  assert.equal(plan.total,32);
  assert.equal(plan.upkeep,103);
  assert.equal(plan.active+plan.paid,0);
  assert.deepEqual(s,before);
  assert.deepEqual({...step(s,29),buildings:{}},step(game(),29));
  step(s,1);
  assert.deepEqual(E.operations(s).byKind,limits);
  assert.equal(E.operations(s).paid,plan.upkeep);
  assert.equal(s.finance.monthExpense,92+plan.upkeep);
  const paid=s.money;
  s.buildings.well=1;
  E.reconcile(s);
  s.buildings.well=6;
  E.reconcile(s);
  assert.equal(E.operations(s).byKind.well,1);
  assert.equal(s.money,paid);
  assert.equal(E.operations(step(s,30)).byKind.well,6);
  assert.equal(E.capacity(s),460);
  s.city={tier:2,extraHomes:20};
  s.buildings.house=2;
  assert.equal(E.capacity(s),496);
  const over=open({academy:2,post:4});
  assert.equal(E.operations(over).active,3);
  assert.equal(E.operations(over).paid,11);
}

// 先结常费。余银六两足开两井、一鼓楼，医馆次月补足才开。
{
  const town={money:0,homes:160,tax:'light'};
  const income=open({},town).finance.monthRevenue;
  const zero=open({well:1},town);
  assert.equal(zero.money,0);
  assert.equal(E.operations(zero).active,0);
  const s=open({well:2,clinic:1,watch:1},{...town,money:92-income+6});
  const report=E.operations(s);
  assert.equal(report.upkeep,9);
  assert.equal(report.paid,6);
  assert.equal(s.money,0);
  assert.equal(report.byKind.well,2);
  assert.equal(report.byKind.clinic,0);
  assert.equal(report.byKind.watch,1);
  s.money+=250;
  assert.equal(E.operations(step(s,30)).active,4);
}

// 水井随生长期作用于缺水户，州学减实缴田赋，都不能直接添官粮。
{
  const plain=step(game(dry),150),wells=step(game({...dry,buildings:{well:6}}),150);
  assert(wells.output>plain.output);
  assert.equal(wells.irrigated,plain.irrigated);
  for(const f of wells.families)if(f.water)assert.equal(f.harvest,plain.families[f.id-1].harvest);
  const a=step(game(full),150),b=step(game({...full,buildings:{well:6,academy:1}}),150);
  assert.equal(a.output,b.output);
  assert.equal(a.finance.grainIn,Math.round(.15*a.output));
  assert.equal(b.finance.grainIn,Math.round(.13*b.output));
  assert(b.grain<a.grain);
}

// 乡学吸纳新户仍需住房，医馆缓解缺粮外迁，义仓按限额动用实物库存。
{
  const base=step(open({}),30);
  const school=step(open({school:2}),30);
  assert.equal(school.homes,base.homes+2);
  assert.equal(E.capacity(base),E.capacity(school));
  const crowded=open({school:2});
  crowded.market.housing=crowded.homes;
  assert.equal(step(crowded,30).homes,crowded.market.housing);
  function shortage(buildings,grain) {
    const s=open(buildings);
    Object.assign(s.market,{stock:0,open:false,caravans:[]});
    s.families.forEach(f=>{f.grain=0});
    s.grain=grain;
    return s;
  }
  const shortageOnly=step(shortage({},100),30);
  const clinic=step(shortage({clinic:2},100),30);
  assert.equal(clinic.homes,shortageOnly.homes+2);
  assert(clinic.homes<436);
  for(const [grain,amount] of [[100,30],[26,4],[13,0]]){
    const s=shortage({granary:2},grain),initial=conserved(s);
    step(s,29);
    assert.equal(conserved(s),initial);
    assert.equal(s.grain,grain-amount);
    assert.equal(s.market.services.released,amount);
    assert.equal(s.finance.grainOut,s.finance.rations+amount);
  }
}

// 工坊从已拨经费发工钱；行会馆增加售粮分成，巡察院只在有商会特许时降低加价。
{
  const normal=step(open({}),10),works=step(open({workshop:4}),10);
  for(const f of works.families)assert.equal(cents(f.income-normal.families[f.id-1].income),4);
  function sell(buildings,privilege){
    const s=step(open(buildings,{water:{guild:privilege?'accepted':'declined'}}),9);
    const f=s.families[0],prior=f.income;
    f.grain=13.2;
    s.price=2;
    step(s,1);
    return {earned:cents(f.income-prior),price:s.price};
  }
  const shop=sell({},true),audit=sell({inspect:1},true),guild=sell({guild:2},true);
  assert(audit.price<shop.price);
  assert.equal(audit.earned-shop.earned,80);
  assert.equal(guild.earned-shop.earned,80);
  assert.deepEqual(sell({},false),sell({inspect:1},false));
}

// 鼓楼、军堡降低商队要求，驿站和转运仓分别缩短商路与官运。改道和官运不征关税。
{
  function diverted(buildings,order,defense){
    const s=open(buildings);
    Object.assign(s,{order,defense});
    return step(s,1).market.diverted;
  }
  assert.equal(diverted({},36,25),1);
  assert.equal(diverted({watch:3,fort:1},36,25),0);
  assert.equal(diverted({watch:3,fort:1},35,25),1);
  assert.equal(diverted({watch:3,fort:1},36,24),1);
  const trade=step(open({post:2,customs:1}),15),plain=step(open({}),15);
  assert.equal(trade.market.caravans[0].due,plain.market.caravans[0].due-2);
  assert.equal(trade.market.caravans[0].grain,plain.market.caravans[0].grain+8);
  const cargo=trade.market.services.cargo;
  assert(E.act(trade,'close'));
  step(trade,13);
  assert.equal(trade.market.services.cargo,cargo);
  const s=open({depot:2,customs:1});
  assert(E.options(s).find(o=>o.id==='buy').desc.includes('8日'));
  assert(E.act(s,'buy'));
  const initial=s.grain;
  step(s,7);
  assert.equal(s.grain,initial);
  step(s,1);
  assert.equal(s.grain,initial+60);
  assert.equal(s.market.services.cargo,0);
}

// 府衙节约常费有户数门槛，大市只对开市期间的成交额征税，互市关只按抵县商粮计税。
{
  const court=open({court:1}),small=open({court:1},{homes:310});
  assert.equal(step(court,30).finance.monthExpense,92-8+5);
  assert.equal(step(small,30).finance.monthExpense,92+5);
  const bazaar=step(open({bazaar:2}),30),plain=step(open({}),30);
  const gain=bazaar.finance.monthRevenue-plain.finance.monthRevenue;
  assert(gain>0&&gain<=24);
  const closed=open({bazaar:2});
  assert(E.act(closed,'close'));
  step(closed,29);
  assert.equal(closed.market.services.surcharge,0);
  const post=step(open({customs:1}),29);
  const cargo=post.market.services.cargo;
  assert(cargo>0);
  const without=structuredClone(post);
  without.market.services.cargo=0;
  assert.equal(step(post,1).finance.monthRevenue-step(without,1).finance.monthRevenue,
    Math.min(10,Math.floor(cargo/20)));
}
{
  const s=game({buildings:{...limits}}),initial=conserved(s);
  for(let d=1;d<=360;d++){
    step(s,1);
    assert.equal(conserved(s),initial,'满额设施第'+d+'日粮食守恒');
    assert.equal(s.money,1280+s.finance.revenue-s.finance.expense);
    assert.equal(s.grain,860+s.finance.grainIn-s.finance.grainOut);
    assert.equal(s.output,add(s.families,'harvest'));
  }
  const saved=JSON.parse(JSON.stringify(s));
  assert.deepEqual(step(saved,20),step(s,20));
  assert.equal(E.operations(s).active,32);
}
console.log('通过15类设施的实际收益与费用、缺银停运、拆后重建、扩城容量、跨年拨款及全年钱粮守恒测试。');
