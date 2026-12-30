'use strict';

// node tests/borough-balance.cjs · 通过游戏入口执行四年，不直接改写人口、钱粮、资产或地籍。
const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','households','private-works','borough','reign','history']){
  require('../public/reign/'+name+'.js');
}
const terrain=require('../scripts/city-terrain.cjs')();
const starts={ruins:{site:0,seed:1731},new:{site:1,seed:9351}};
const inventory=g=>[g.s.money,g.s.grain,g.s.privateMoney];
const address=h=>h.x+','+h.z;
const fen=n=>Math.round(100*n);

// 县库、官员私账、民资和两种租金分别核对。流水超过 450 笔会滚动，每月只查上次之后的新账。
function inspect(g,book){
  const {s}=g,{living:l,privateWorks:a}=s;
  const fresh=s.ledger.slice(book.tail?s.ledger.indexOf(book.tail)+1:0);
  const totals=fresh.reduce((sum,row)=>sum.map((v,i)=>v+row.delta[i]),book.balances);
  assert.deepEqual(totals,inventory(g));
  book.balances=totals;
  book.tail=s.ledger.at(-1);
  book.min=Math.min(book.min,s.money);
  assert(totals.every(n=>n>=0));
  assert.equal(a.opening+a.income+a.rent+a.sales-a.spent,a.cash);
  assert.equal(l.privateTotal,a.rent);
  assert(a.cash>=0&&l.publicFen>=0&&l.publicFen<100&&l.privateFen>=0&&l.privateFen<100);
  assert.equal(l.people.length+s.families.length,s.homes);
  assert.equal(s.homes,book.homes+s.borough.arrived-s.borough.left);
  assert.equal(l.old,l.people.filter(p=>p.address==='old').length+s.families.length);
  assert(l.old<=l.base);
  const people=new Map(l.people.map(p=>[p.id,p]));
  assert.equal(people.size,l.people.length);
  const assigned=new Set(l.waiting);
  assert.equal(assigned.size,l.waiting.length);
  for(const id of assigned){
    const person=people.get(id);
    assert.equal(person.address,'waiting');
    assert.equal(l.old,l.base,'老坊有空位，仍有来户待安置');
    assert(!l.houses.some(h=>h.ids.length<h.capacity&&ReignHomes.affords(s,person,h.rent)),
      '月末对账后仍有住户错过可负担的空宅');
  }
  const properties=new Map(a.lots.map(lot=>[address(lot),lot]));
  assert.equal(properties.size,a.lots.length);
  for(const p of properties.values())assert.equal(g.model.at(p.x,p.z)?.tool,p.tool);
  assert.equal(l.houses.length,s.buildings.house);
  for(const h of l.houses){
    assert.equal(h.private,properties.has(address(h)));
    assert.equal(g.model.at(h.x,h.z)?.tool,'house');
    assert(h.ids.length<=h.capacity);
    for(const id of h.ids){
      assert(!assigned.has(id));
      assigned.add(id);
      assert.equal(people.get(id).address,address(h));
    }
    const account=h.private?'private':'public';
    book[account]+=fen(h.paid);
  }
  assert.equal(l.old+assigned.size,s.homes);
  assert(l.people.every(p=>p.money>=0&&Number.isFinite(p.money)));
  for(const k of ['private','public'])assert.equal(book[k],l[k+'Total']*100+l[k+'Fen']);
  book.peak=Math.max(book.peak,l.waiting.length);
}

function reload(g,book){
  const copy=Reign.load(g.file(),terrain.kind);
  assert.equal(copy.file(),g.file());
  assert.deepEqual(copy.s,g.s);
  assert.deepEqual(copy.model.items(),g.model.items());
  book.tail=copy.s.ledger.at(-1);
  return copy;
}

function run(story,selection,stop=false){
  let game=Reign.inaugurate(story,'scholar',terrain.kind,selection);
  const label=Reign.stories[story][0]+(selection?' · '+FrontierMap.sites[selection.site].name+selection.seed:'')+(stop?' · 停建':'');
  const first=game.s.year;
  const book={homes:game.s.homes,private:0,public:0,peak:0,min:game.s.money,balances:inventory(game)};
  const act=(module,id)=>assert(game.act(module,id),[label,Reign.date(game.s.year,game.s.day),module,JSON.stringify(id)].join(' '));
  const policy=id=>act('living',id);
  const build=(tool,x,z)=>act('build',[game.model.plan(tool,x,z)]);
  const scores=[];
  let checkpoint;
  act('office','civil');
  // 在两种地图都存在的西郊空地开巷。旧县城和新聚落使用同样的官建预算。
  act('build',Array.from({length:7},(_,i)=>game.model.plan('road',-41+i,12)));
  build('house',-40,10);
  build('house',-36,10);
  policy('settle:-40:10');
  policy('upgrade:-40:10');
  if(stop)policy('works:stop');
  for(let y=0;y<4;y++){
    const {s}=game,l=s.living,a=s.privateWorks;
    assert.equal(s.year,first+y);
    assert.equal(s.day,1);
    policy('rent:'+['low','high','normal','low'][y]);
    if(!stop)policy('works:'+['house','shop','balanced','stop'][y]);
    if(!ReignBorough.invite(s).reason)policy('invite');
    if(y===1){
      const h=ReignBorough.house(s,-40,10);
      assert.equal(h.level,2);
      // 迁回老坊后再安置，原宅的迁离原因在空置时也可追溯。
      if(h.ids.length&&l.old<l.base){
        const id=h.ids[0];
        policy('return:'+id);
        assert.equal(h.last.id,id);
      }
    }
    if(y===2){
      build('erase',-36,10);
      build('house',-36,10);
      assert.equal(ReignBorough.house(s,-36,10).level,1);
    }
    if(s.water.status==='draft'){
      act('water','funds');
      act('water','grant');
      if(!ReignWater.quote(s).affordable){
        act('water','guild');
        act('water','declinegift');
        act('water','phase');
      }
      act('water','seal');
    }
    for(let month=0;month<12;month++){
      if(y===3&&month===2&&!stop)policy('works:balanced');
      const prior=a.lots.length;
      assert.equal(game.advance(30,false).ran,30,label);
      assert(a.lots.length-prior>=0&&a.lots.length-prior<=1);
      if(a.policy==='stop')assert.equal(a.lots.length,prior);
      inspect(game,book);
      if(s.petitions[0]?.kind==='cut')act('case',s.rank?'divide':'report');
    }
    assert.equal(s.day,360);
    act('career','confirm');
    assert.notEqual(s.review.stage,'dismissed',label);
    if(s.review.stage==='invite')act('career','stay');
    scores.push(s.review.court);
    if(y===0)checkpoint=game.file();
    if(y===1||y===3)game=reload(game,book);
    if(y<3)act('career','next');
  }
  // 第一年定考、次年开印与改租可能在相同的 ticks，历史截面不能越过开印。
  const firstYear=ReignHistory.at(game,first,terrain.kind);
  assert.equal(firstYear.file(),checkpoint);
  assert.equal(firstYear.s.living.policy,'low');
  const {s}=game,l=s.living,a=s.privateWorks;
  assert.equal(s.career.years.length,4);
  assert(l.publicTotal>0);
  if(stop)assert.equal(a.lots.length,0);
  else assert(a.lots.length>0&&l.privateTotal>0,label+' 未产生民宅租金');
  assert(s.money>0&&s.homes>=book.homes*.85,label+' 生计或户口急降');
  console.log(label+'｜'+book.homes+'→'+s.homes+' 户，待安置峰值 '+book.peak+
    '，县库月末最低/期末 '+book.min+'/'+s.money+' 两，民建 '+a.lots.length+
    ' 处，官/民租 '+l.publicTotal+'/'+l.privateTotal+' 两，考绩 '+scores.join('/'));
  return {homes:s.homes,money:s.money};
}

for(const story of Object.keys(Reign.stories)){
  const selection=starts[story]||null;
  const enabled=run(story,selection);
  if(selection){
    const baseline=run(story,selection,true);
    assert(enabled.homes>=baseline.homes*.9&&enabled.money>=baseline.money*.8,'启用民建后过早衰退');
  }
}
run('ruins',{site:2,seed:9999});
console.log('通过七剧本、三地貌、两组停建对照。每局四年，逐月核账并验证跨年重放。');
