'use strict';
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const R=SocietyTrade;
const round=n=>Math.round(n*100);
const snapshot=g=>JSON.stringify([g.s,g.file()]);
const tick=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const ui={esc:String,pick:(k,v,label)=>label,act:(id,label,disabled)=>'<button data-id="'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>'};
function game(){
  const g=start();
  assert(g.act('society','open'));
  return g;
}
function order(g,id){
  const before=accounts(g.s);
  assert(g.act('society','trade:'+id),id);
  assert.deepEqual(accounts(g.s),before,'银粮不平 '+id);
}
function deny(g,...ids){
  for(const id of ids){
    const before=snapshot(g);
    assert.equal(g.act('society','trade:'+id),false,id);
    assert.equal(snapshot(g)===before,true,'拒绝政令改写了账簿 '+id);
  }
}
// 本模块往来都在四社、粮铺、田户和官库之间，庄借不按欠款再加一次银。
function accounts(s){
  const t=s.society.trade;
  const silver=s.money*100+t.exchange+Object.values(t.groups).reduce((n,g)=>n+g.cash,0)+
    s.families.reduce((n,f)=>n+round(f.money),0);
  const grain=round(s.market.stock)+t.reserve*100;
  return {silver,grain};
}
function replay(g){
  const c=load(g.file());
  assert.deepEqual(c.s.society,g.s.society);
  assert.deepEqual(c.s.families,g.s.families);
  assert.deepEqual(c.s.ledger,g.s.ledger);
  assert.deepEqual(c.s.market,g.s.market);
}
function pages(g){
  const before=snapshot(g);
  for(const tradeTab of ['groups','market','people','book']){
    const html=R.render(g.s,{tradeTab,tradeHouse:'1'},ui);
    assert(!/NaN|undefined|Infinity/.test(html),tradeTab);
    if(tradeTab==='groups')assert.match(html,/data-id="talk:farm"/);
    if(tradeTab==='people')assert.match(html,/data-d-select="tradeHouse"/);
  }
  assert.equal(snapshot(g)===before,true,'翻页不可改账');
}
{
  const g=start(),s=g.s;
  assert.equal(R.price(s,1.73),1.73);
  assert.equal(R.act(s,'lease'),false);
  tick(g,30);
  const legacy=load(g.file());
  assert(!legacy.s.society);
  assert.equal(legacy.s.price,s.price);
  const before=[s.money,s.grain,s.market.stock,JSON.stringify(s.families)];
  assert(g.act('society','open'));
  assert.deepEqual([s.money,s.grain,s.market.stock,JSON.stringify(s.families)],before);
  assert.equal(s.society.trade.history.length,0);
  assert.equal(Object.keys(s.society.trade.accounts).length,120);
  const copy=snapshot(g);R.init(s);assert.equal(snapshot(g)===copy,true);
  deny(g,'talk:__proto__','rent:constructor','loan:001','redeem:0','loan:121','lease:','lend');
  tick(g,30);assert.equal(s.society.trade.history.length,1);replay(g);
}
{
  const g=game(),s=g.s,t=s.society.trade;
  pages(g);
  const budget=s.money;
  order(g,'talk:farm');
  assert.equal(s.money,budget-2);assert.equal(s.finance.pending,2);
  assert.equal(t.groups.farm.anger,14);assert.equal(t.groups.estate.anger,21);
  order(g,'rent:light');assert.equal(t.rent,'light');
  const factors=s.families.map(f=>ReignVillages.factor(s,f));
  order(g,'lease');assert.equal(t.leased,8);
  const ids=s.families.filter(f=>t.accounts[f.id].lease).map(f=>f.id);
  const [id,paid,swapped]=ids;
  const keys=new Set();
  for(const i of ids){
    const p=t.accounts[i].lease,c=ReignTenure.cell(s,p.x,p.z);
    assert.equal(c.kind,'estate');assert(!c.blocked);
    assert(ReignVillages.factor(s,s.families[i-1])>factors[i-1]);
    keys.add(p.x+','+p.z);
  }
  assert.equal(keys.size,8);
  for(const [method,n] of [['fair',paid],['force',id],['swap',swapped]]){
    const p=t.accounts[n].lease;
    assert(g.act('land',method+':'+p.x+':'+p.z+':1'));
  }
  const paidOnce=s.tenure.paid,privateBank=s.tenure.accounts['安家庄'];
  const replacement=s.tenure.history.at(-1);
  assert(paidOnce>0&&privateBank>0);
  deny(g,'lease','talk:farm','rent:dear','rent:light');
  tick(g,30);
  assert.equal(t.leased,6);assert(!t.accounts[id].lease&&!t.accounts[paid].lease);
  assert.equal(t.groups.estate.taken,3);assert.equal(t.groups.estate.forced,1);
  const moved=t.accounts[swapped];
  assert.equal(replacement.action,'拨地');
  assert.equal(moved.lease.x,replacement.x);assert.equal(moved.lease.z,replacement.z);
  assert.equal(moved.rent,2);assert(moved.book.some(b=>b.text.includes('随庄契换佃')));
  assert.equal(s.villages.rows[swapped-1].extra,s.villages.rows[swapped-1].base+1);
  assert.equal(s.tenure.paid,paidOnce);assert.equal(s.tenure.accounts['安家庄'],privateBank);
  assert.equal(t.total.rent,6*2);assert.equal(t.groups.estate.cash,9600+12);
  assert.equal(t.accounts[id].rent,0);
  assert.equal(s.villages.rows[id-1].extra,s.villages.rows[id-1].base);
  assert(t.groups.estate.stage===1&&t.events.some(e=>e.text.includes('退佃')));
  pages(g);
  tick(g,60);order(g,'rent:dear');order(g,'lease');assert.equal(t.leased,14);
  assert.equal(t.groups.estate.taken,3);replay(g);
}
{
  const g=game(),s=g.s,t=s.society.trade;
  const before=s.money,grain=s.market.stock;
  order(g,'release');
  assert.equal(s.market.stock,grain+16);assert.equal(t.reserve,32);
  const first=t.deals[0];
  assert.equal(first.cost,Math.round(s.price*94)*16);
  assert.equal(s.money-before,first.fee);
  assert.equal(first.fee,Math.floor(first.cost*5/10000));
  assert.equal(s.finance.revenue,first.fee);
  assert.equal(s.market.sales,0);
  deny(g,'release','stock');
  const standard=R.price(s,2);
  order(g,'ceiling');deny(g,'ceiling');
  assert.equal(round(standard-R.price(s,2)),14);
  tick(g,30);
  const stock=round(s.market.stock);
  order(g,'stock');assert.equal(round(s.market.stock),stock-1200);
  assert.equal(t.reserve,44);assert.equal(t.total.bought,12);
  assert(g.act('economy','heavy'));
  tick(g,30);
  assert.equal(t.ceiling,s.turn);
  assert(!R.render(s,{tradeTab:'market'},ui).includes('平粜 -14'));
  order(g,'release');
  assert.equal(t.total.fees,Math.floor((first.cost*5+t.deals.at(-1).cost*8)/10000));
  deny(g,'stock','release','ceiling');
  pages(g);replay(g);
}
{
  const g=game(),s=g.s,t=s.society.trade;
  assert(g.act('economy','close'));assert(g.act('economy','heavy'));
  deny(g,'stock','release','ceiling');
  tick(g,60);assert.equal(t.groups.guild.stage,1);
  assert.equal(s.society.crisis.level,1);
  const marked=(level,n,label)=>{
    assert.equal(s.society.crisis?.level||0,level);
    const noCrisis={...s,society:{...s.society,crisis:null}};
    assert.equal(round(R.price(s,2)-R.price(noCrisis,2)),n);
    if(n)assert(R.render(s,{tradeTab:'market'},ui).includes(label+' +'+n+' 分'));
  };
  marked(1,0);tick(g,20);marked(2,18,'聚众罢市');
  tick(g,15);marked(3,34,'民变');
  tick(g,10);marked(0,0);
  tick(g,45);assert.equal(t.groups.guild.stage,2);
  tick(g,60);assert.equal(t.groups.guild.stage,3);
  assert(g.act('economy','open'));
  deny(g,'release');
  assert(t.history.some(h=>h.poor>=12)&&t.total.loan>0);
  assert(t.history.some(h=>h.up>0)&&t.history.some(h=>h.down>0));
  order(g,'talk:guild');
  tick(g,150);
  assert.equal(t.history.length,12);pages(g);replay(g);
}
// 单模块核账。固定口粮、农忙与地契，以免其他系统的生产、病灾或衣食支出混进银粮核对。
function settle(s,n){
  s.turn=n*30;s.year=Math.floor((n-1)/12)+1;s.day=(n-1)%12*30+30;
  const before=accounts(s);R.month(s);assert.deepEqual(accounts(s),before);
}
{
  const {s}=game(),t=s.society.trade,f=s.families[0],a=t.accounts[1];
  f.money=0;f.grain=0;R.refresh(s);
  assert(t.poor>=1);
  const before=accounts(s);
  assert(R.act(s,'loan:1'));
  assert.equal(f.money,1);assert.equal(a.debt,106);assert.equal(t.groups.estate.cash,9500);
  assert.equal(R.act(s,'loan:1'),false);
  assert(R.act(s,'redeem:1'));assert.equal(a.debt,0);assert.equal(t.groups.gentry.cash,7694);
  assert.equal(t.groups.estate.cash,9606);assert.equal(t.total.interest,6);
  assert.equal(R.act(s,'redeem:1'),false);
  assert.deepEqual(accounts(s),before);
  assert(R.act(s,'lending'));assert.equal(t.lending,false);
  settle(s,1);assert.equal(R.act(s,'loan:1'),false);
  s.turn=s.day=31;assert(R.act(s,'loan:1'));
  f.name='王承志';
  settle(s,2);settle(s,3);settle(s,4);assert.equal(a.debt,106);
  settle(s,5);
  assert.equal(a.missed,1);assert.equal(a.debt,5);assert.equal(f.money,.99);
  settle(s,6);settle(s,7);settle(s,8);
  assert.equal(a.loss,5);assert.equal(a.debt,0);assert.equal(a.ban,420);
  assert(t.events.some(e=>e.text.includes('王承志连欠四月')));
  assert.equal(R.act(s,'loan:1'),false);
  const silver=accounts(s);
  assert(R.act(s,'donate'));assert.equal(t.total.relief,600);
  assert.equal(R.act(s,'relief'),false);
  assert.deepEqual(accounts(s),silver);
  assert.equal(t.groups.gentry.cash,7094);
  const ledger=JSON.stringify(t);R.month(s);assert.equal(JSON.stringify(t)===ledger,true);
  settle(s,9);
  const cash=s.money;assert(R.act(s,'relief'));
  assert.equal(s.money,cash-6);assert.deepEqual(accounts(s),silver);
  assert.equal(t.total.relief,1200);
}
{
  const {s}=game(),t=s.society.trade;
  const {guild}=t.groups;
  assert.equal(R.ease(s,'__proto__',5),false);assert.equal(R.ease(s,'guild',-1),false);
  s.market.open=false;
  for(let i=1;i<=9;i++)settle(s,i);
  assert.equal(guild.stage,3);assert.equal(t.tension,100);
  assert(R.ease(s,'guild',80));assert.equal(guild.anger,20);
  s.market.open=true;settle(s,10);assert.equal(guild.stage,0);
  assert.equal(t.tension,Math.max(...Object.values(t.groups).map(v=>v.anger)));
  assert.equal(R.price(s,10),4.2);assert.equal(R.price(s,.15),.85);
  s.market.stock=10;settle(s,11);
  assert.equal(t.reserve,40);assert.equal(s.market.stock,18);
  s.market.stock=s.homes*2;settle(s,12);
  assert.equal(t.reserve,46);assert.equal(s.market.stock,s.homes*2-6);
  s.money=0;
  assert.equal(R.act(s,'talk:guild'),false);assert.equal(R.act(s,'ceiling'),false);
}
function century(){
  const {s}=game(),t=s.society.trade;
  const balance=accounts(s);
  let assessed=0;
  for(let n=1;n<=1200;n++){
    s.tax=['light','normal','heavy'][Math.floor(n/6)%3];
    s.price=[1.15,1.68,2.70,1.45][n%4];
    if(n%3===1)R.act(s,'lease');
    if(n%4===1)R.act(s,'rent:'+['light','dear','usual'][n%3]);
    const prior=t.total.sold;
    R.act(s,n%2?'release':'stock');
    settle(s,n);
    assessed+=(t.total.sold-prior)*Math.round(s.price*94)*({light:3,normal:5,heavy:8}[s.tax]);
    assert.deepEqual(accounts(s),balance);
    assert(t.reserve>=0&&t.reserve<=96&&t.exchange>=0);
    assert(t.tension>=0&&t.tension<=100&&t.gap>=0&&t.gap<=100);
    assert(t.counts.reduce((a,b)=>a+b,0)===120);
    assert(t.leased<=32&&t.debt>=0&&t.events.length<=100&&t.history.length<=24&&t.deals.length<=24);
    assert(Object.values(t.groups).every(g=>Number.isSafeInteger(g.cash)&&g.cash>=0&&g.anger>=0&&g.anger<=100));
    assert(s.families.every(f=>f.money>=0&&t.accounts[f.id].book.length<=8));
  }
  assert.equal(t.last,1200);assert.equal(t.history.length,24);assert.equal(t.leased,32);
  assert.equal(t.total.fees*10000+t.taxCarry,assessed);
  return t;
}
const hundred=century();assert.deepEqual(century(),hundred);
console.log('乡里市情通过 · 旧档、租契征地、银粮守恒、赈借与销账、赋税和罢市民变、全年重演、两轮百年专项。百年累计收租 '+hundred.total.rent+' 分，批发税 '+hundred.total.fees+' 两。');
