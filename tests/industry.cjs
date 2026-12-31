'use strict';
const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const file of ['water','economy','career','affairs','city','frontier','households','private-works','borough','tenure','employment','education','civic','industry','justice','reign'])
  require('../public/reign/'+file+'.js');
const I=ReignIndustry;
function fixture(){
  // 只走本署时钟，以便对每一分货款做独立守恒校验。
  const {s,model,ground}=Reign.govern();
  s.domains={mode:'normal',alert:0};
  I.init(s);ReignJustice.init(s);
  const i=s.industry,pub=s.money,priv=s.privateMoney,grain=s.grain;
  function check(){
    assert.equal(s.money,pub+i.balance.public);
    assert.equal(s.privateMoney,priv+i.balance.private);
    assert.equal(grain-s.grain,i.grain);
    assert(s.money>=0&&s.privateMoney>=0&&s.grain>=0);
    const cap=I.capacity(s);
    assert(cap.used<=cap.storage&&i.transit.length<=cap.seats);
    for(const k of Object.keys(i.stock)){
      const shipping=i.transit.filter(t=>t.kind==='ship'&&t.good===k).reduce((sum,t)=>sum+t.qty,0);
      const pledge=k==='brick'?i.book.public.loan?.pledge||0:0;
      assert(i.stock[k]>=0);
      assert.equal(i.made[k],i.stock[k]+i.used[k]+i.sold[k]+i.lost[k]+shipping+pledge,k);
    }
  }
  const act=id=>I.act(s,id,model,ground);
  const reject=id=>{
    const before=JSON.stringify(s);
    assert.equal(act(id),false,id);
    assert.equal(JSON.stringify(s),before,id);
  };
  const step=n=>{
    for(let t=0;t<n;t++){
      I.daily(s,model,ground);check();
      s.turn++;s.day=s.day%360+1;if(s.day===1)s.year++;
    }
  };
  const batch=k=>{const q=I.order(s,k);assert(act('order:'+k),k+' '+q.reason);step(q.time)};
  return {s,i,act,reject,step,batch,check};
}
{
  const {s,i,reject,step,batch,act,check}=fixture();
  reject('order:toString');reject('ship:meal');reject('order:flour');reject('order:team');
  assert(act('order:wheat'));assert.equal(i.stock.wheat,0);step(1);
  reject('order:flour');step(1);assert.equal(i.stock.wheat,12);
  batch('flour');batch('meal');
  const before=s.money;
  assert(act('ship:meal'));
  const t=i.transit[0];assert.equal(t.actor,'金城行栈');assert.equal(t.until,17);
  assert.equal(i.stock.meal,5);assert.equal(s.money,before);
  step(t.time-1);assert.equal(s.money,before);assert.equal(i.trades.length,0);
  step(1);assert.equal(s.money,before+t.buy+t.fee);
  assert.equal(t.sale,35);assert.equal(t.price,6);assert.equal(t.priceAtGate,7);
  assert.equal(i.tier,1);assert.equal(i.sold.meal,5);
  assert(act('ship:meal'));s.market.open=false;step(18);
  assert.equal(i.stock.meal,5);assert.equal(i.trades.length,1);
  const food=s.market.stock;assert(act('relief'));assert.equal(s.market.stock,food+5);
  check();
  s.turn--;const before2=JSON.stringify(i);I.daily(s);assert.equal(JSON.stringify(i),before2);
}
{
  const {s,i,reject,batch,act,check,step}=fixture();
  assert(act('order:hay'));assert(act('order:wood'));reject('order:stone');step(3);
  batch('horse');assert.equal(I.mounts(s,0),false);assert.equal(I.mounts(s,5),false);
  assert(I.mounts(s,4));assert.equal(i.arms,4);assert.equal(I.mounts(s,1),false);
  batch('hay');batch('horse');batch('team');assert.equal(I.capacity(s).seats,3);
  batch('stone');batch('brick');batch('works');
  assert(s.market.guardUntil>=s.turn+22);assert.equal(i.stock.brick,4);
  assert(act('borrow:public'));reject('borrow:public');reject('order:works');
  assert.equal(i.stock.brick,0);check();
  assert(act('repay:public'));assert.equal(i.stock.brick,4);reject('repay:public');
  check();
}
{
  const {s,i,act,reject,step,batch,check}=fixture();
  batch('wheat');batch('flour');batch('meal');reject('family:meal');
  s.fund=60;
  assert(act('kin'));assert(act('family:meal'));assert(act('shadow:meal'));
  assert.equal(i.conflicts.length,2);
  ReignJustice.sync(s);assert.equal(s.justice.cases.at(-1).kind,'dark');
  step(22);check();
  assert(i.sold.meal>=5);assert.equal(i.trades.length,0);assert.equal(I.appraisal(s).tier,0);
  assert(i.ledger.some(e=>e.side==='private'&&e.reason.includes('结余')));
  for(const side of ['private','public'])for(const k of ['copper','gold','note']){
    assert(act('buy:'+side+':'+k));assert(act('sell:'+side+':'+k));reject('sell:'+side+':'+k);
  }
  reject('borrow:private');assert(act('buy:private:gold'));assert(act('borrow:private'));
  assert(act('agent:private'));step(61);assert.equal(i.book.private.loan,null);
  reject('usury:public');assert(act('usury:private'));
  while(act('buy:private:note')){}
  assert(act('agent:private'));step(31);assert.equal(i.defaults,1);assert(i.book.private.loan.expired);
  while(act('sell:private:note')){}
  assert(act('repay:private'));reject('usury:private');check();
}
{
  const {i,act,reject,step,batch}=fixture();
  for(let n=0;n<5;n++)batch('wheat');
  reject('order:wheat');
  assert(act('discard:wheat'));
  for(let n=0;n<2;n++){batch('hay');batch('horse');batch('team');batch('team')}
  reject('order:team');
  const list=['meal','horse','brick'];
  for(let n=0;n<180;n++){
    for(const k of list)act('ship:'+k);
    for(const k of list.slice(n%3).concat(list.slice(0,n%3))){
      const next=k==='meal'?(i.stock.flour?'meal':i.stock.wheat?'flour':'wheat'):
        k==='horse'?(i.stock.hay?'horse':'hay'):i.stock.wood&&i.stock.stone?'brick':i.stock.wood?'stone':'wood';
      if(i.stock[k]<6)act('order:'+next);
    }
    if(i.tier>=3&&i.stock.brick>=4&&!i.donated)act('guild');
    step(1);
  }
  assert.equal(i.tier,6);assert(i.guild);assert.equal(i.donated,1);assert(i.trades.length>25);
  step(450);assert.equal(i.tier,0);assert(i.firms.some(f=>f.withdrawn));
}

{
  const {s,i,batch,act,reject,step}=fixture();
  const assets=()=>s.living.people.reduce((n,p)=>n+Math.round(p.money*100),0);
  const before=assets();
  batch('wheat');batch('flour');batch('meal');
  assert.equal(assets()-before,i.wages*100);
  assert.equal(i.wages+i.materials,8);
  assert(act('defer'));assert(act('tariff:1'));assert(act('ship:meal'));step(17);
  assert(i.assessed>0);assert.equal(i.duties,0);
  const prev=s.money;
  assert(act('collect'));assert.equal(i.assessed,i.duties);assert.equal(s.money-prev,i.assessed);
  reject('collect');
}
// 以正式任职入口复验交割前后、军马调拨与司法勘验的重演。
{
  for(const file of ['villages','watershed','regions','border','domains'])require('../public/reign/'+file+'.js');
  const drought=Reign.campaign('drought','scholar');
  assert(drought.act('industry','order:wheat'));
  assert.match(I.render(drought.s,{},{pick:()=>'',jump:()=>'',act:()=>''}),/2年1月2日交割/);
  const g=Reign.campaign('town','scholar');
  const act=(m,id)=>assert(g.act(m,id),m+' '+id);
  const advance=n=>assert.equal(g.advance(n,false).ran,n);
  for(const id of ['hire:3','delegate:full','draft:patrol','discuss','seal'])act('justice',id);
  for(const [k,n] of [['wheat',2],['flour',3],['meal',3]]){act('industry','order:'+k);advance(n)}
  act('industry','ship:meal');advance(2);
  for(const id of ['inspect:2','judge:2','recover:2','impeach:2'])act('justice',id);
  assert.equal(g.s.justice.recovered,4);
  assert.deepEqual(g.s,Reign.load(g.file()).s);
  act('industry','order:hay');advance(3);act('industry','order:horse');advance(8);
  const horses=g.s.border.horses;
  act('border','mounts');assert.equal(g.s.border.horses,horses+4);assert(!g.act('border','mounts'));
  assert.equal(g.s.industry.stock.horse,0);assert.equal(g.s.industry.arms,4);
  assert.equal(g.s.industry.trades.length,1);
  assert.deepEqual(g.s,Reign.load(g.file()).s);
}
console.log('产业通过 · 逐日货物守恒与银粮分账、通路择价、七级兴衰、养马修驿、私行、抵押与违约。');
