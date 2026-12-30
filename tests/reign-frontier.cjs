'use strict';

// 用真实县境和玩家可签发的政令验证开荒，不改写国库、工期或城界。
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','reign','history'])require('../public/reign/'+name+'.js');
const terrain=require('../scripts/city-terrain.cjs')();
const {ReignFrontier:F,Reign:R}=globalThis;
const start=(site=0,seed=1731,scenario='ruins')=>R.start(scenario,'scholar',terrain.kind,{site,seed});
const load=file=>R.load(file,terrain.kind);
const act=(g,module,id)=>assert(g.act(module,id),[g.s.day,module,JSON.stringify(id)].join(' '));
const build=(g,tool,x,z,r=0)=>act(g,'build',[g.model.plan(tool,x,z,r)]);
const skip=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const price=(g,ring)=>F.quote(g.s,g.model,ring);
function denied(g,module,id){
  const snapshot=()=>JSON.stringify([g.s,g.model.items(),g.file()]);
  const before=snapshot();
  assert.equal(g.act(module,id),false);
  assert.equal(snapshot(),before,'拒绝政令不能改变地籍、账簿或存档');
}
function same(g,copy){
  assert.deepEqual(copy.s,g.s);
  assert.deepEqual(copy.model.items(),g.model.items());
  assert.equal(copy.file(),g.file());
}
function check(g){
  const restored=load(g.file());
  same(g,restored);
  return restored;
}

// 新任职档必须给出合法的地貌和图号，旧档仍沿用有城墙的县城。
const file=JSON.parse(start().file());
assert.equal(file.version,'hexi-reign-2');
for(const seed of [0,-1,10000,1.5,'1731',null,undefined])assert.throws(()=>load(JSON.stringify({...file,seed})));
for(const site of [-1,3,.2,'0',null,undefined])assert.throws(()=>load(JSON.stringify({...file,site})));
assert.throws(()=>load(JSON.stringify({...file,scenario:'town'})));
assert.throws(()=>load(JSON.stringify({...file,version:'hexi-reign-3'})));
const old=R.start('ruins','scholar',terrain.kind);
assert.equal(JSON.parse(old.file()).version,'hexi-reign-1');
assert(!old.s.frontier);
denied(old,'frontier','inner:1');
const original=terrain.at(0,20);
assert.equal(original.kind,'gate');
for(const [site,seed] of [[0,1731],[1,1],[2,9999]]){
  const g=start(site,seed,'new');
  const f=g.s.frontier;
  assert(terrain.setFrontier(f));
  assert(!terrain.setFrontier(f));
  assert.equal(terrain.kind(0,20),'road');
  const at=F.ground(f,terrain.kind);
  for(let z=-55;z<=55;z++)for(let x=-68;x<=68;x++){
    assert.equal(at(x,z),terrain.kind(x,z),'建造地籍须与画面一致');
    if(Math.abs(x)>24||Math.abs(z)>20)assert.equal(at(x,z),terrain.kind.wild(x,z));
  }
  assert(g.model.plan('road',-13,-4).ok);
  assert(!check(old).model.plan('road',-8,-9).ok);
  check(g);
}
terrain.setFrontier(null);
assert.equal(terrain.at(0,20),original);

// 房屋南沿距两株胡杨恰好两格。向西移两格只剩一株，玩家栽的树也不算原生林。
const grove=start(),initialMarks=FrontierMap.marks(grove.s.frontier);
const capacity=g=>ReignEconomy.capacity(g.s);
const base=capacity(grove);
const shaded=grove.model.plan('house',-9,7),sunny=grove.model.plan('house',-11,7);
assert(shaded.ok&&sunny.ok);
assert.match(F.note(initialMarks,shaded),/增容 2 户/);
assert.equal(F.note(initialMarks,sunny),'');
assert.equal(F.note(initialMarks,grove.model.plan('shop',-9,7)),'');
act(grove,'build',[shaded]);
assert.deepEqual([capacity(grove),grove.s.frontier.shade],[base+10,1]);
const beforeCut=check(grove);
build(beforeCut,'erase',-9,7);
assert.deepEqual([capacity(beforeCut),beforeCut.s.frontier.shade],[base,0]);
act(beforeCut,'build',[sunny]);
assert.equal(capacity(beforeCut),base+8);
check(beforeCut);
act(grove,'frontier','clear:35');
assert.deepEqual([capacity(grove),grove.s.frontier.shade],[base+8,0]);
build(grove,'tree',-11,10);
assert.equal(capacity(grove),base+8);
assert.equal(F.nearby(FrontierMap.marks(grove.s.frontier),shaded),false);
check(grove);
build(grove,'erase',-9,7);
assert.equal(capacity(grove),base);

// 同一田心转向九十度，北沿距野塘从三格变成两格。按户比较每日增量，拆田不冲减已长成的庄稼。
const plain=start(),dry=start(),wet=start();
const field=dry.model.plan('farm',14,-9),turned=wet.model.plan('farm',14,-9,1);
assert(field.ok&&turned.ok);
assert.equal(F.note(initialMarks,field),'');
assert.match(F.note(initialMarks,turned),/临水田/);
assert.match(F.note(initialMarks,turned,5),/按普通田计/);
assert.deepEqual(F.remaining(wet.s.frontier),{wood:34,stone:64});
assert.deepEqual(F.remaining({stage:0,project:{stage:1}}),{wood:18,stone:64});
assert.deepEqual(F.remaining({stage:3}),{wood:0,stone:0});
act(dry,'build',[field]);
act(wet,'build',[turned]);
assert.equal(dry.s.frontier.fields,0);
assert.equal(wet.s.frontier.fields,1);
function growth(g){return g.s.families.map(h=>h.growth)}
function compare(left,right,amount,share=.42/150){
  right.s.families.forEach((h,i)=>{
    const expected=amount*(.92+h.id*23%17*.01)*share;
    assert(Math.abs(h.growth-left.s.families[i].growth-expected)<1e-10);
  });
}
for(const g of [plain,dry,wet])skip(g,1);
compare(plain,dry,.38);
compare(dry,wet,.12);
const reclaimed=check(wet),prior=growth(reclaimed);
build(reclaimed,'erase',14,-9);
assert.equal(reclaimed.s.frontier.fields,0);
assert.deepEqual(growth(reclaimed),prior);
skip(reclaimed,1);
const twoDays=start();
skip(twoDays,2);
compare(twoDays,reclaimed,.5);
check(reclaimed);
for(const g of [plain,dry,wet])skip(g,149);
assert(wet.s.output>dry.s.output&&dry.s.output>plain.s.output);
for(const g of [plain,dry,wet])skip(g,1);
compare(plain,dry,.38,.58/120);
compare(dry,wet,.12,.58/120);
for(const g of [plain,dry,wet])skip(g,119);
assert(wet.s.output>dry.s.output&&dry.s.output>plain.s.output);
check(wet);

// 第六块临水田只有普通农田的收益。改为普通田，第一日生长和两季收成都应完全相同。
const six=start();
for(const [x,z] of [[13,-20],[18,-20],[23,-20],[24,-17],[25,-14],[13,-12]])build(six,'farm',x,z);
const five=check(six);
build(five,'erase',13,-12);
build(five,'farm',14,-9);
assert.deepEqual([six.s.frontier.fields,five.s.frontier.fields],[6,5]);
for(const n of [1,149,120]){
  skip(five,n);skip(six,n);
  assert.deepEqual(six.s.families,five.s.families);
  assert.equal(six.s.output,five.s.output);
}
check(six);

// 二十块普通田封顶，新增的第一块临水田只贡献 +0.12 的临水差额。
const many=start(0,1731,'new');
const places=[];
for(let z=-45;z<=-25;z+=3)for(let x=-60;x<=-25;x+=5){
  const p=many.model.plan('farm',x,z);
  if(p.ok)places.push(p);
}
act(many,'build',places.slice(0,20));
const more=check(many),waterfront=check(many);
act(more,'build',[places[20]]);
act(waterfront,'build',[turned]);
for(const g of [many,more,waterfront])skip(g,1);
assert.deepEqual(growth(many),growth(more));
compare(many,waterfront,.12);

// 旧县城任职档保留自建住宅 +8、普通田 +0.38 的规则，不引入开荒地籍。
const legacy=check(old),oldBase=capacity(legacy);
build(legacy,'house',-35,20);
build(legacy,'farm',-35,24);
assert.equal(capacity(legacy),oldBase+8);
skip(legacy,1);
const blank=check(old);
skip(blank,1);
compare(blank,legacy,.38);
check(legacy);

// 清理旧址、取材、原址重建。旧档改成另一张有效图号但原规划已被占用时也须拒绝。
const cleared=start();
denied(cleared,'build',[cleared.model.plan('house',8,7)]);
act(cleared,'frontier','clear:1');
assert.deepEqual([cleared.s.money,cleared.s.frontier.wood,cleared.s.frontier.stone],[575,3,4]);
for(const id of ['clear:1','clear:0','clear:6.5','clear:99999'])denied(cleared,'frontier',id);
build(cleared,'house',8,7);
build(cleared,'road',-9,-9);
assert.equal(price(cleared,'inner').cost,51);
check(cleared);
assert.throws(()=>load(JSON.stringify({...JSON.parse(cleared.file()),seed:1732})));
assert.throws(()=>load(JSON.stringify({...JSON.parse(cleared.file()),version:'hexi-reign-1'})));

// 批量收料只签一单；含重选、无效或已清地块时，整单作废。
const batch=start();
build(batch,'house',-9,7);
const lot=F.salvage(initialMarks,[1,19,35]);
assert.deepEqual([lot.wage,lot.wood,lot.stone,lot.area],[10,7,8,11]);
for(const ids of ['1,19,19','1,19,9999','1,19,','1,019','1,,19'])denied(batch,'frontier','clear:'+ids);
act(batch,'frontier','clear:1,19,35');
assert.deepEqual(batch.s.ledger.at(-1).delta,[-10,0,0]);
assert.deepEqual([batch.s.frontier.wood,batch.s.frontier.stone,batch.s.frontier.shade],[7,8,0]);
denied(batch,'frontier','clear:2,35');
check(batch);

// 旋转后的铺面屋心不在防线上，后墙却压线。先建铺、先开工两种顺序均不得重叠。
const site=start();
const shop=site.model.plan('shop',-7,-9,1);
act(site,'build',[shop]);
assert.equal(price(site,'inner').blocked.length,1);
assert.equal(price(site,'outer').blocked.length,0);
denied(site,'frontier','inner:1');
build(site,'erase',-7,-11);
act(site,'frontier','inner:1');
assert.equal(site.quote([shop]),null);
denied(site,'build',[shop]);
denied(site,'build',[site.model.plan('tree',13,11)]);
build(site,'shop',-7,-9,0);
assert.deepEqual(site.advance(60,true),{ran:5,paused:true});
assert(!site.model.plan('tree',13,11).ok);
check(site);

// 走内寨路线，全数外购材料。每次开工、完工前夕、完工当日都能重放，施工不能重复扣款。
const inner=start();
function construct(g,ring,stage,days,cost,bonus){
  const q=price(g,ring),f=g.s.frontier,before=g.s.money;
  assert.deepEqual(q.missing,[]);
  assert.deepEqual([q.stage,q.days,q.cost],[stage,days,cost]);
  act(g,'frontier',q.id);
  assert.equal(g.s.money,before-cost);
  assert.deepEqual(g.s.ledger.at(-1).delta,[-cost,0,0]);
  denied(g,'frontier',q.id);
  denied(g,'frontier','outer:'+stage);
  const slow=check(g);
  skip(g,days-1);
  assert.equal(f.stage,stage-1);
  assert.equal(f.project.finish,g.s.turn);
  check(g);
  skip(g,1);
  for(let i=0;i<days;i++)skip(slow,1);
  same(g,slow);
  assert.deepEqual([f.ring,f.stage,f.project,F.bonus(f)],[ring,stage,null,bonus]);
  denied(g,'frontier',q.id);
  check(g);
}
for(const id of ['inner:2','outer:3','inner:01','outer:1:2','invalid:1'])denied(inner,'frontier',id);
for(const kind of ['wall','gate'])denied(inner,'build',[inner.model.plan(kind,-5,-7)]);
construct(inner,'inner',1,5,60,6);
denied(inner,'frontier','inner:2');
denied(inner,'build',[inner.model.plan('wall',-5,-7)]);
act(inner,'build',[-9,-8,-7].map(x=>inner.model.plan('road',x,-9)));
construct(inner,'inner',2,10,114,14);
assert(inner.quote([inner.model.plan('wall',-5,-7)]));
denied(inner,'frontier','inner:3');
build(inner,'well',-4,-5);
act(inner,'city','extend1');
assert.match(price(inner,'outer').missing.join(''),/尚缺/);
denied(inner,'frontier','outer:3');
construct(inner,'inner',3,16,196,23);
assert.equal(inner.s.day,32);
assert.equal(price(inner,'inner'),null);
denied(inner,'frontier','outer:4');

// 直接读玩家示例档。清理的 27 木 48 石分次抵扣，内寨在迁防施工期间仍然存在。
const read=name=>load(fs.readFileSync(path.join(__dirname,'../docs/frontier/城防存档',name+'.json'),'utf8'));
const outer=read('一 · 内寨木栅竣工'),f=outer.s.frontier;
assert.deepEqual([outer.s.day,outer.s.money,f.wood,f.stone,f.cleared.length],[6,496,19,48,15]);
const m=outer.model;
act(outer,'build',[-9,-8,-7].map(x=>m.plan('road',x,-9)));
const advanceWall=check(outer);
act(advanceWall,'frontier','outer:2');
skip(advanceWall,14);
assert(!advanceWall.model.plan('tree',-13,-4).ok);
denied(advanceWall,'build',[advanceWall.model.plan('tree',-23,-4)]);
construct(outer,'outer',2,15,110,20);
same(outer,read('二 · 外郭夯土竣工'));
assert.deepEqual([outer.s.day,outer.s.money,f.wood,f.stone],[21,374,11,24]);
assert(m.plan('tree',-13,-4).ok&&!m.plan('tree',-23,-4).ok);
assert.equal(price(outer,'inner'),null);
build(outer,'well',-4,-5);
act(outer,'city','extend1');
denied(outer,'frontier','inner:3');
assert.equal(price(outer,'outer').buyStone,16);
construct(outer,'outer',3,24,230,32);
same(outer,read('三 · 外郭包砖竣工'));
assert.deepEqual([outer.s.day,outer.s.money,f.wood,f.stone],[45,44,1,0]);

// 七年后仍是同一图号、同一座城。前四十五天的政令记录没有被后续建设重写。
const city=check(read('四 · 河湾新城'));
const priorOrders=JSON.parse(outer.file()).journal;
assert.deepEqual(JSON.parse(city.file()).journal.slice(0,priorOrders.length),priorOrders);
assert.deepEqual([city.s.year,city.s.day,city.s.rank,city.s.city.tier],[7,181,4,4]);
assert.deepEqual([city.s.frontier.seed,city.s.frontier.site,city.s.frontier.ring,city.s.frontier.stage],[1731,0,'outer',3]);
assert.deepEqual([city.s.frontier.shade,city.s.frontier.fields],[5,4]);
assert.equal(ReignEconomy.operations(city.s).active,17);
same(ReignHistory.at(city,0,terrain.kind),start());
assert(city.quote([city.model.plan('shop',-19,16,2)]));
build(city,'house',7,7,2);
skip(city,1);
check(city);

// 防御实效。相同出身下，裸村逐月失防，竣工的包砖城能在驼铃夜警中接回商旅。
for(const [g,guarded] of [[start(),false],[outer,true]]){
  skip(g,205-g.s.day);
  assert.equal(g.s.petitions[0].kind,'raid');
  const {defense,money}=g.s;
  assert.equal(defense,guarded?44:38);
  act(g,'case','sortie');
  assert.equal(g.s.money-money,guarded?96:0);
  assert.equal(g.s.defense-defense,guarded?5:-3);
  check(g);
}

// 冬末开工，年考冻结两日后的工程。新岁首日拆旧址不得逆写上年历史或当前显示的县城。
const winter=start();
act(winter,'office','civil');
skip(winter,358);
act(winter,'frontier','inner:1');
skip(winter,2);
denied(winter,'frontier','clear:1');
act(winter,'career','confirm');
const yearEnd=check(winter);
act(winter,'career','next');
act(winter,'frontier','clear:1');
skip(winter,3);
assert.equal(winter.s.frontier.stage,1);
terrain.setFrontier(winter.s.frontier);
const gate=terrain.at(0,11);
assert.equal(gate.kind,'gate');
assert.equal(terrain.kind(8,7),null);
same(ReignHistory.at(winter,0,terrain.kind),start());
same(ReignHistory.at(winter,1,terrain.kind),yearEnd);
assert.equal(terrain.at(0,11),gate);
assert.equal(terrain.kind(8,7),null);
terrain.setFrontier(null);
assert.equal(terrain.at(0,20),original);
check(winter);
console.log('开荒整局通过。内寨第 32 日、外郭第 45 日完工，核对林荫宅、临水田、清障用料、施工占地、守备、四份示例档、七年新城、跨年历史与旧地籍。');
