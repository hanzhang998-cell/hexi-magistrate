'use strict';
const assert=require('node:assert/strict');
const {start,load,terrain}=require('../scripts/domain-engine.cjs');
const R=ReignRegions;
const issue=(g,id)=>assert.ok(g.act('regions',id),id);
const tick=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const deny=(g,id)=>{
  const old=JSON.stringify([g.s,g.file()]);
  assert.equal(g.act('regions',id),false,id);
  assert.equal(JSON.stringify([g.s,g.file()]),old);
};
const stable=g=>assert.deepEqual(load(g.file()).s,g.s);
{
  const g=start(),{s}=g,c=R.county(s,'linze');
  const cash=s.money,grain=s.grain,vault=c.grain;
  s.career.grade=17;
  for(const id of ['draft','joint','audit','levy','relief','treasury','farm'])deny(g,id+':linze');
  s.career.grade=5;
  for(const id of ['report:linze:','report:no','__proto__:linze','side:__proto__'])deny(g,id);
  issue(g,'report:linze');issue(g,'aid:linze');issue(g,'side:water');
  assert.equal(s.money,cash-9);assert.equal(s.grain,grain-12);
  for(const id of ['report:linze','aid:linze','side:water','side:guard'])deny(g,id);
  tick(g,3);assert.equal(c.grain,vault);stable(g);
  tick(g,1);assert.equal(c.grain,vault+12);
  tick(g,1);assert.equal(c.case.status,'sent');
  tick(g,1);assert.equal(c.case.status,'done');
  assert.equal(c.grain,vault+12+c.case.recovered);assert.equal(s.regions.service,1);
  assert.equal(R.influence(s).verdict,-1);
  stable(g);
}
{
  const cases=['report','relief','joint','audit','draft'];
  for(const [rank,verb] of cases.entries()){
    const g=start(),s=g.s,c=R.county(s,'linze'),prior=c.officer.name;
    s.rank=rank;
    if(rank<4)deny(g,cases[rank+1]+':linze');
    issue(g,verb+':linze');
    assert.equal(c.case.order,verb);
    const finish=c.case.due-s.turn;
    tick(g,finish);
    assert.equal(c.closed,1);assert.equal(c.handled,1);
    if(rank===3){assert.notEqual(c.officer.name,prior);assert.equal(c.case.recovered,c.case.hidden)}
    if(rank===2){assert(c.works);tick(g,22-finish);assert.equal(c.canal,1)}
    if(rank===4){assert.equal(s.regions.shipments[0].grain,30);tick(g,2);assert.equal(s.regions.shipments.length,0)}
    deny(g,'report:linze');
  }
}
{
  const g=start(),s=g.s,c=R.county(s,'linze');
  const ui={act:(id,label)=>label,pick:(key,value,label)=>label};
  s.rank=2;
  issue(g,'joint:linze');issue(g,'levy:linze');
  const frozen=JSON.stringify(s.regions);
  for(const v of s.regions.counties)assert(R.render(s,{county:v.id},ui).includes(v.name));
  assert.equal(JSON.stringify(s.regions),frozen);
  s.rank=0;
  R.sync(s);assert.equal(c.case.handed,true);assert(c.works);
  deny(g,'farm:linze');
  tick(g,22);
  assert.equal(c.canal,1);assert.equal(c.handled,0);
  assert.equal(c.closed,1);assert.equal(s.regions.shipments.length,0);
  assert(s.ledger.some(e=>e.label==='州郡朝局'&&e.delta[1]===45));
  s.rank=2;issue(g,'farm:linze');tick(g,28);
  assert.equal(c.land.family,77);assert.equal(c.land.wild,25);
  issue(g,'road:linze');tick(g,20);assert.equal(c.road,1);
}
{
  // 次年考官受贿，第三年追责。存档队列可重放到御史查实前后，往年考册不重写。
  const g=start('drought','noble'),s=g.s;
  tick(g,360);
  assert(s.review);
  assert(g.act('career','bribe'));
  const past=JSON.stringify([s.career.years,s.regions.years]);
  assert(s.career.years[0].court>s.career.years[0].base);
  assert(g.act('career','next'));assert.equal(s.regions.pending.length,1);
  const fails=s.fails;
  tick(g,14);assert.equal(s.regions.censure,0);
  tick(g,1);assert.equal(s.regions.censure,1);assert.equal(s.regions.penalty,4);
  assert.equal(s.fails,fails);assert.equal(JSON.stringify([s.career.years,s.regions.years]),past);
  assert(s.regions.suspended>s.turn);
  issue(g,'reinstate');deny(g,'reinstate');
  assert.equal(s.regions.suspended,0);
  stable(g);
  assert(ReignCareer.record(s).some(l=>l.includes('属县折计')));
}
{
  const old=Reign.govern('town','scholar',terrain.kind);
  assert(!old.s.domains&&!old.s.regions);
  deny(old,'side:water');
  tick(old,30);stable(old);
  const initial=ReignCareer.score(old.s);
  assert(old.act('domains','open:normal'));
  assert.deepEqual(ReignCareer.score(old.s),initial);
  assert.equal(old.s.regions.days,0);tick(old,1);assert.equal(old.s.regions.days,1);
  stable(old);
}
function century(split){
  // 以真实年月在区域模块走满一百年。单测隔离起家城市的撤职结局，不篡改任职档。
  let s=start().s;
  const fields=s.regions.counties.map(c=>Object.values(c.land).reduce((a,b)=>a+b,0));
  for(let n=1;n<=36000;n++){
    s.year=1+Math.floor((n-1)/360);s.day=1+(n-1)%360;s.turn=n;
    if(s.day===1){
      s.rank=s.year%5;s.drought=s.year%3===2;
      R.newYear(s);
      assert(R.act(s,'report:linze'));
    }
    if(s.day===230&&s.rank>=2)R.act(s,'treasury:guzang');
    R.daily(s);R.daily(s);
    if(n===split)s=JSON.parse(JSON.stringify(s));
    if(s.day%30===0)for(const [i,c] of s.regions.counties.entries()){
      assert.equal(Object.values(c.land).reduce((a,b)=>a+b,0),fields[i]);
      for(const k of ['homes','money','grain','reserve','trust','guard','annual','tax'])
        assert(Number.isSafeInteger(c[k])&&c[k]>=0&&c[k]<25000,c.name+k);
      assert(c.guard<=100&&c.trust<=100&&c.officer.age<62);
    }
  }
  assert.equal(s.regions.days,36000);assert.equal(s.regions.years.length,100);
  assert(s.regions.court.reign>=3);assert(s.regions.counties.every(c=>c.succession>0&&c.closed===100));
  assert(s.regions.years.some(y=>y.war));assert(s.regions.years.some(y=>!y.war));
  return s.regions;
}
const centuryRun=century(0);
assert.deepEqual(century(18003),centuryRun);
console.log('州郡朝局通过五职同案、转运、降职交接、贿案、旧档和两次百年日历复核。'+
  '共 '+centuryRun.court.reign+' 朝，末年各县户数 '+centuryRun.counties.map(v=>v.homes).join('、')+'。');
