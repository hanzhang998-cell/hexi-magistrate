'use strict';
// 从正式任职入口执行 10 局 40 年。所有变化均走玩家可签发的政令，月末按分核账。
const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','households','private-works',
  'borough','tenure','employment','education','civic','reign','history'])require('../public/reign/'+name+'.js');
const terrain=require('../scripts/city-terrain.cjs')();
const {Reign:R,ReignEmployment:Jobs,ReignEducation:Edu,ReignTenure:Land}=globalThis;
const selection={ruins:{site:0,seed:1731},new:{site:1,seed:9351}};
const balances=s=>[s.money,s.grain,s.privateMoney];
const sum=(rows,fn)=>rows.reduce((n,p)=>n+fn(p),0);
const fen=n=>Math.round(n*100);
const coord=p=>p.x+','+p.z;
const totals={months:0,graduates:0,bought:0,relief:0,contracts:0,school:0};

function audit(g,b){
  const {s}=g,{living:l,privateWorks:a,tenure:t,education:e,employment:w}=s;
  const fresh=s.ledger.slice(b.tail?s.ledger.indexOf(b.tail)+1:0);
  for(const r of fresh)b.funds=b.funds.map((v,i)=>v+r.delta[i]);
  assert.deepEqual(b.funds,balances(s));
  assert(b.funds.every(n=>Number.isSafeInteger(n)&&n>=0));
  b.tail=s.ledger.at(-1);b.low=Math.min(b.low,s.money);
  assert.equal(s.homes,b.start+s.borough.arrived-s.borough.left);
  assert.equal(s.homes,s.families.length+l.people.length);
  assert.equal(s.civic.paid,sum(s.civic.relief,r=>r.amount));
  assert.equal(t.paid,sum(t.receipts,r=>r.amount));
  assert.equal(t.paid,t.fees+sum(t.history,r=>r.amount+r.company));
  assert.equal(t.company,a.sales);
  assert.equal(sum(Object.values(t.accounts),n=>n),
    sum(t.receipts,r=>['机构账','迁出代管'].includes(r.channel)?r.amount:0));
  assert.equal(a.cash,a.opening+a.income+a.rent+a.sales-a.spent);
  assert(a.cash>=0);
  assert.equal(a.rent,l.privateTotal);
  for(const lot of a.lots){
    const c=Land.cell(s,lot.x,lot.z);
    assert(c.private&&c.blocked);
    assert.equal(c.id,lot.holderId);
    assert.equal(c.tool,lot.tool);
    assert.equal(c.company,lot.owner);
  }

  const residents=new Map(l.people.map(p=>[p.id,p]));
  assert.equal(residents.size,l.people.length);
  const housed=new Set(l.waiting),employed=new Set(),students=new Set();
  assert.equal(housed.size,l.waiting.length);
  assert.equal(l.old,s.families.length+l.people.filter(p=>p.address==='old').length);
  for(const id of l.waiting)assert.equal(residents.get(id).address,'waiting');
  assert.equal(l.houses.length,s.buildings.house);
  for(const h of l.houses){
    const c=Land.cell(s,h.x,h.z);
    assert.equal(c.tool,'house');
    assert.equal(c.private,h.private);
    assert(h.ids.length<=h.capacity);
    for(const id of h.ids){
      assert(!housed.has(id));housed.add(id);
      assert.equal(residents.get(id).address,coord(h));
    }
    b[h.private?'private':'public']+=fen(h.paid);
  }
  assert.equal(l.old+housed.size,s.homes);
  for(const account of ['public','private']){
    assert.equal(b[account],l[account+'Total']*100+l[account+'Fen']);
    assert(l[account+'Fen']>=0&&l[account+'Fen']<100);
  }

  assert.equal(Object.keys(w.workers).length,residents.size);
  assert.equal(w.slots,sum(w.sites,v=>v.open?v.capacity:0));
  for(const h of w.sites){
    assert(h.ids.length<=(h.open?h.capacity:0));
    for(const id of h.ids){
      assert(!employed.has(id),'一户不得重复占岗');employed.add(id);
      assert.equal(w.workers[id].site,h.key);
      assert(w.workers[id].distance>=0&&w.workers[id].distance<=Jobs.limit);
      assert.equal(Jobs.job(s,residents.get(id)),h);
    }
  }
  assert.equal(employed.size,w.employed);
  assert.equal(Object.keys(e.children).length,residents.size);
  for(const school of e.schools){
    assert(school.ids.length<=school.capacity);
    for(const id of school.ids){
      assert(!students.has(id),'一名子弟不得重复占学额');students.add(id);
      assert.equal(e.children[id].school,school.key);
      assert(!e.children[id].qualification);
    }
  }
  for(const p of residents.values()){
    assert(Number.isFinite(p.money)&&p.money>=0);
    const c=e.children[p.id];
    assert.equal(!!w.workers[p.id].site,employed.has(p.id));
    assert.equal(!!c.school,students.has(p.id));
    assert(c.progress.book<=Edu.total&&c.progress.craft<=Edu.total);
  }
  const attend=Object.values(e.children).filter(c=>c.charged===e.lastMonth);
  assert.equal(e.last.studied,attend.length);
  assert.equal(e.last.fees+e.last.lost,e.last.aid+sum(attend,c=>c.cost));
  assert.equal(e.spent*100,e.aid+e.reserve);
  assert(e.reserve>=0&&e.reserve<100);
  b.scholarship+=e.last.aid;
  assert.equal(e.aid,b.scholarship);
  totals.months++;
}

function run(story,site,stop=false){
  let g=R.govern(story,'scholar',terrain.kind,site);
  const first=g.s.year,label=R.stories[story][0]+(site?' · '+FrontierMap.sites[site.site].name+site.seed:'')+(stop?' · 停建':'');
  const book={start:g.s.homes,funds:balances(g.s),private:0,public:0,low:g.s.money,scholarship:0};
  const act=(module,id)=>assert(g.act(module,id),[label,R.date(g.s.year,g.s.day),module,JSON.stringify(id)].join(' '));
  const policy=id=>act('living',id);
  const build=(tool,x,z)=>act('build',[g.model.plan(tool,x,z)]);
  const scores=[];
  let checkpoint;
  act('office','civil');
  act('land','fair:-31:-16:1');
  act('land','agent:-34:-10:1');
  act('land','swap:-27:31:1');
  act('build',Array.from({length:7},(_,i)=>g.model.plan('road',-41+i,12)));
  build('house',-40,10);build('house',-36,10);
  policy('settle:-40:10');policy('upgrade:-40:10');
  if(stop)policy('works:stop');
  for(let y=0;y<4;y++){
    const {s}=g,a=s.privateWorks;
    assert.equal(s.year,first+y);assert.equal(s.day,1);
    policy('rent:'+['low','high','normal','low'][y]);
    if(!stop)policy('works:'+['house','shop','balanced','stop'][y]);
    if(!ReignBorough.invite(s).reason)policy('invite');
    act('education','policy:'+['free','aid','normal','free'][y]);
    act('employment','policy:'+['poor','skill','near','skill'][y]);
    const candidate=s.living.people.find(p=>!Jobs.job(s,p)&&Jobs.offers(s,p).length);
    if(candidate)act('employment','find:'+candidate.id);
    if(y===1&&s.city.tier&&s.money>550)build('school',-29,10);
    if(y===2){
      const h=ReignBorough.house(s,-36,10),count=h.ids.length,paid=s.civic.paid;
      build('erase',-36,10);
      assert.equal(s.civic.paid,paid+2*count);
      build('house',-36,10);
    }
    if(s.water.status==='draft'){
      act('water','funds');act('water','grant');
      if(!ReignWater.quote(s).affordable){
        act('water','guild');act('water','declinegift');act('water','phase');
      }
      act('water','seal');
    }
    for(let m=0;m<12;m++){
      if(y===3&&m===2&&!stop)policy('works:balanced');
      if(m%6===0){
        for(const school of s.education.schools){
          let count=0;
          for(const p of s.living.people){
            const child=Edu.child(s,p);
            if(child.school||child.qualification||Edu.quote(s,p,school.key).reason)continue;
            act('education','enroll:'+p.id+':'+school.key);
            if(school.kind==='school')totals.school++;
            if(++count===3)break;
          }
        }
      }
      if(y===1&&m===6&&a.lots.length&&s.money>350){
        const l=a.lots[0];
        policy('buy:'+l.x+':'+l.z);totals.bought++;
      }
      const prior=a.lots.length;
      assert.equal(g.advance(30,false).ran,30);
      assert(a.lots.length-prior>=0&&a.lots.length-prior<=1);
      if(a.policy==='stop')assert.equal(a.lots.length,prior);
      audit(g,book);
      if(!s.review&&s.petitions[0]?.kind==='cut')act('case',s.rank?'divide':'report');
    }
    assert.equal(s.day,360);
    act('career','confirm');
    assert.notEqual(s.review.stage,'dismissed',label);
    if(s.review.stage==='invite')act('career','stay');
    scores.push(s.review.court);
    if(y===0)checkpoint=g.file();
    if(y===1||y===3){
      const copy=R.load(g.file(),terrain.kind);
      assert.equal(copy.file(),g.file());
      assert.deepEqual(copy.s,s);
      assert.deepEqual(copy.model.items(),g.model.items());
      g=copy;book.tail=g.s.ledger.at(-1);
    }
    if(y<3)act('career','next');
  }
  const past=ReignHistory.at(g,first,terrain.kind);
  assert.equal(past.file(),checkpoint);
  assert.equal(past.s.tenure.company,0);
  assert.equal(Land.cell(past.s,-31,-16).kind,'public');
  const {s}=g;
  assert(s.education.graduates>0&&s.money>0&&s.homes>=book.start*.85);
  totals.graduates+=s.education.graduates;
  totals.relief+=s.civic.paid;
  totals.contracts+=s.privateWorks.lots.length;
  console.log(label+'｜'+book.start+'→'+s.homes+' 户，在岗 '+s.employment.employed+'，学成 '+s.education.graduates+
    '，月末最低/期末库银 '+book.low+'/'+s.money+' 两，考绩 '+scores.join('/'));
}
for(const story of Object.keys(R.stories)){
  run(story,selection[story]||null);
  if(selection[story])run(story,selection[story],true);
}
run('ruins',{site:2,seed:9999});
assert.equal(totals.months,480);
assert(totals.bought&&totals.contracts&&totals.relief&&totals.school);
console.log('十局四年通过，480 次月结、跨年读档与旧影。乡学报名 '+totals.school+'，累计学成 '+totals.graduates+'，收购 '+totals.bought+
  ' 处，拆迁安置 '+totals.relief+' 两，期末民契 '+totals.contracts+' 处。');
