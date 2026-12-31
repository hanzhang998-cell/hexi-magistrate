// 日历、州郡、军政与年考必须同步。通过真正的政令维持长任，不直接填报数值。
'use strict';
const {start,load}=require('../scripts/domain-engine.cjs');
const assert=require('node:assert/strict');
const hundred=process.argv.includes('--century'),earmark=process.argv.includes('--surplus');
const stories=hundred?['town']:Object.keys(Reign.stories);
const sites={new:{site:1,seed:9351},ruins:{site:0,seed:1731}};
let months=0;
for(const scenario of stories){
  const g=start(scenario,'scholar',sites[scenario]),s=g.s;
  const act=(t,id)=>assert(g.act(t,id),[scenario,s.year,s.day,t,JSON.stringify(id)].join(' '));
  const build=(tool,x,z)=>act('build',[g.model.plan(tool,x,z)]);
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
  const copy=load(g.file());
  assert.deepEqual(copy.s,s);
  assert.equal(copy.file(),g.file());
  console.log(scenario,n+'年',s.homes+'户',low+'两月末最低库银',Math.min(...annual)+'至'+Math.max(...annual)+'分',invites+'次请留',s.border.battles+'战','重放通过');
}
console.log(months+' 次完整月结、两地时钟与县库流水核对通过');
