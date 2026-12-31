// 日历、州郡、军政与年考必须同步。通过真正的政令维持长任，不直接填报数值。
'use strict';
const {start,load}=require('../scripts/domain-engine.cjs');
const assert=require('node:assert/strict');
const hundred=process.argv.includes('--century'),earmark=process.argv.includes('--surplus');
const stories=hundred?['town']:Object.keys(Reign.stories);
const family=process.argv.includes('--family'),town=family||process.argv.includes('--town'),social=town||process.argv.includes('--society');
const sites={new:{site:1,seed:9351},ruins:{site:0,seed:1731}};
let months=0;
for(const scenario of stories){
  const g=start(scenario,'scholar',sites[scenario]),s=g.s;
  const act=(t,id)=>assert(g.act(t,id),[scenario,s.year,s.day,t,JSON.stringify(id)].join(' '));
  const build=(tool,x,z)=>act('build',[g.model.plan(tool,x,z)]);
  if(social)act('society','open');
  if(town)act('society',family?'town:found':'town:open');
  if(family)act('society','town:family');
  act('office','civil');
  build('house',-40,10);build('house',-36,10);
  build('farm',-46,16);build('farm',-40,16);build('farm',-46,10);
  act('build',Array.from({length:6},(_,i)=>g.model.plan('road',-41+i,12)));
  if(s.frontier)act('frontier','inner:1');
  else act('build',Array.from({length:6},(_,i)=>g.model.plan('wall',-41+i,14)));
  const n=hundred?100:4,from=s.year;
  let low=s.money,invites=0,annual=[],tail=s.ledger.at(-1);
  const funds=()=>[s.money,s.grain,s.privateMoney];
  let balance=funds();
  for(let i=0;i<n;i++){
    assert.equal(s.year,from+i);
    if(earmark&&s.rank>=1&&!s.regions.fund)act('regions','fund:both');
    if(s.water.status==='draft'){
      if(!ReignWater.quote(s).affordable){act('water','funds');act('water','grant');act('water','phase')}
      act('water','seal');
    }
    if(hundred){
      for(const p of s.watershed.fields){
        if(p.salt>=19)act('watershed','dredge:'+p.id);
        if(p.soil<78&&p.crop!=='bean')act('watershed','crop:'+p.id+':bean');
        if(p.soil>94&&p.crop==='bean')act('watershed','crop:'+p.id+':wheat');
      }
    }
    if(s.money>=100&&s.grain>=80&&!s.drought)act('watershed','bank');
    if(s.money>300&&s.grain>160&&s.border.cash<42&&s.border.grain<=180)g.act('border','supply');
    for(let m=1;m<=12;m++){
      if(social&&s.society.crisis){
        const offer=ReignSociety.choices(s).find(o=>!o.disabled&&(o.id!=='grain'||s.grain>100));
        if(offer)act('society',offer.command);
      }
      if(hundred){
        for(const [id,r] of Object.entries(s.watershed.regions))if(r.request)act('watershed','hear:'+id);
        if(s.order<75)g.act('office','patrol');
        if(s.border.prisoners.length)g.act('border','ransom');
        if(s.border.roster.length<16)g.act('border','recruit');
        if(s.border.cash<20)act('border','wages');
        if(s.border.gear<8)act('border','forge');
        if(s.border.grain<20)act('border','ration');
        if(s.border.fallen.some(v=>!v.paid))g.act('border','pension');
      }
      if(s.border.front&&s.border.roster.length>=10&&s.day<=330)g.act('border','quick');
      if(s.watershed.sick)g.act('watershed','clinic');
      if(s.water.status==='divide')act('water','fair');
      if(s.petitions[0]?.kind==='cut')act('case',s.rank?'divide':'report');
      assert.equal(g.advance(30,false).ran,30);
      months++;
      assert.equal(s.regions.days,(i*12+m)*30);
      assert.equal(s.border.days,s.regions.days);
      assert.equal(s.villages.rows.length,120);
      assert.equal(s.homes,s.families.length+s.living.people.length);
      if(town){
        const t=s.society.town;
        assert.equal(t.population,t.initial+t.arrivals+t.marriages+t.births+t.guardians-t.departures-t.deaths);
        assert.equal(Object.keys(t.rows).length,s.living.people.length);
        assert.equal(s.society.history.at(-1).urban,t.population);
        assert(s.living.people.every(p=>p.money>=0&&t.rows[p.id].people[t.rows[p.id].head-1].name===p.name));
        assert(s.education.schools.every(a=>a.ids.length<=a.capacity&&a.ids.every(id=>s.education.children[id].school===a.key)));
        assert(s.employment.sites.every(a=>a.ids.length<=a.capacity&&a.ids.every(id=>s.employment.workers[id].site===a.key)));
      }
      assert.equal(s.domains.reports.at(-1).month,m);
      assert(s.ledger.includes(tail));
      for(const line of s.ledger.slice(s.ledger.indexOf(tail)+1))balance=line.delta.map((d,k)=>balance[k]+d);
      tail=s.ledger.at(-1);
      assert.deepEqual(funds(),balance);
      assert(balance.every(x=>Number.isSafeInteger(x)&&x>=0));
      low=Math.min(s.money,low);
    }
    act('career','confirm');
    if(hundred&&s.review.court<65)console.log(s.year,s.review.marks,s.money,s.grain,s.trust,s.order,s.defense,s.homes,s.output);
    annual.push(s.review.court);
    if(s.review.stage==='invite'){invites++;act('career','stay')}
    assert.notEqual(s.review.stage,'dismissed',scenario+' '+s.year+' '+annual.join('/'));
    if(i+1<n)act('career','next');
    if(hundred&&(i+1)%10===0)console.log('已过',i+1,'年',s.homes,'户',s.money,'两',s.border.battles,'战',annual.at(-1),'分');
  }
  if(earmark&&hundred){
    const b=s.regions.fund;
    assert.equal(b.entries.length,12);
    assert(b.homes>0&&b.guard>0&&b.entries.every(x=>x.balance>=b.floor));
    console.log('余银政策实拨',b.homes,'两恤农，',b.guard,'两补饷');
  }
  if(social){
    const d=s.society,k=d.kin;
    assert.equal(d.months,n*12);assert.equal(d.years.length,n);assert.equal(d.history.length,24);
    assert.equal(k.population,k.initial+k.births+k.marriages+(k.guardians||0)-k.deaths);
    assert.equal(k.population,k.rows.reduce((a,h)=>a+h.people.filter(p=>!p.died).length,0));
    assert(k.marriages&&k.births&&k.successions&&k.deaths&&k.decisions);
    assert(s.families.every(f=>f.money>=0&&f.grain>=0));
    console.log('世情',scenario,'田籍人口',k.population,'婚、生、殁、承业、自择',k.marriages,k.births,k.deaths,k.successions,k.decisions,'争讼',d.serial,'民变',d.riots,'盗案',d.crimes);
  }
  if(town){
    const t=s.society.town;
    assert.equal(t.population,Object.values(t.rows).reduce((n,h)=>n+h.people.filter(m=>!m.died).length,0));
    console.log('城镇',scenario,'在籍',t.population,'人，迁入、迁出、婚、生、殁、承业',t.arrivals,t.departures,t.marriages,t.births,t.deaths,t.successions,'自择',JSON.stringify(t.choices.total));
  }
  const copy=load(g.file());
  assert.deepEqual(copy.s,s);
  assert.equal(copy.file(),g.file());
  console.log(scenario,n+'年',s.homes+'户',low+'两月末最低库银',Math.min(...annual)+'至'+Math.max(...annual)+'分',invites+'次请留',s.border.battles+'战','重放通过');
}
console.log(months+' 次完整月结、两地时钟与县库流水核对通过');
