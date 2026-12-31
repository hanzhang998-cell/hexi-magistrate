'use strict';
// 仅用真实地籍、旧档、现行政令与时钟操作。未开启按人登记的旧任仍须沿原规则月结。
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {start,load,terrain}=require('../scripts/domain-engine.cjs');
const W=ReignEmployment,E=ReignEducation;
const hash=text=>createHash('sha256').update(text).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const fen=amount=>Math.round(amount*100);
const funds=s=>[s.money,s.grain,s.privateMoney];
const home=(s,id)=>s.living.people.find(p=>p.id===id);
const row=(s,id)=>s.society.town.rows[id];
const run=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const issue=(g,type,...ids)=>ids.forEach(id=>assert(g.act(type,id),type+' '+JSON.stringify(id)));
const town=(g,...ids)=>issue(g,'society',...ids.map(id=>'town:'+id));
function deny(g,type,...ids){
  const before=digest(g.s),file=g.file();
  for(const id of ids){
    assert.equal(g.act(type,id),false,'本应拒绝 '+type+' '+JSON.stringify(id));
    assert.equal(g.file(),file,'拒绝后仍记录政令 '+id);
  }
  assert.equal(digest(g.s),before,'拒绝后仍改变状态 '+type+' '+ids.join(' '));
}
function replay(g){
  const copy=load(g.file());
  assert.equal(copy.file(),g.file());
  assert.equal(digest(copy.s),digest(g.s),'重演后的全状态改变');
  assert.deepEqual(copy.model.items(),g.model.items());
  return copy;
}

// d340261 未修改工作树。依次为样档原文、旧引擎重放的 s、再走三十日的 s，勿用新规则刷新。
// 另列日期、公私钱粮、总户、城镇户、已签工、学成、田籍人口、已结月数、城镇人口与承业次数。
const legacy=[
  ['1 · 老坊迎亲.json',
    'dd37e0d45f1334c0eed4707fcbf46000f5759ef7f9563646a499a9726553158f',
    '1bba6d13366901915118313e71a6fdb79620894e24867cf08df845e5b99c7165',
    '4783f7bbc5a7ba8f0c4adff0397b6e11b268789fa59590eba6f769defcec8091',
    [1,1,1280,860,70,436,316,107,0,495,0,1164,0]],
  ['2 · 曹家接业.json',
    'ae7fa38dbff9007fcbe64d10c7045f9b199ab3a59f7d2419637c0f5720afb790',
    '2d0720ebea034d6c9dac0dff9bef1199e028585bae86df283f21322aea5c1196',
    '16184fdcda51560f1c2ae5bddfafc55f93782b551c257977b8ae8caf06e0e8a6',
    [1,211,1456,790,98,456,336,162,6,499,7,1278,3]]
];
const sample=name=>readFileSync(join(__dirname,'../docs/simulation/城镇存档',name),'utf8');
for(const [name,original,loaded,continued,expected] of legacy){
  const raw=sample(name);
  assert.equal(hash(raw),original,name+' 原件有变');
  const g=load(raw),s=g.s,d=s.society;
  assert.equal(g.file(),raw);
  assert(!Object.hasOwn(d.town,'family'));
  assert.deepEqual([s.year,s.day,...funds(s),s.homes,s.living.people.length,s.employment.employed,
    s.education.graduates,d.kin.population,d.months,d.town.population,d.town.successions],expected);
  assert.equal(digest(s),loaded,name+' 原版重演有变');
  deny(g,'employment','find:121.2','quit:122.3');
  deny(g,'education','enroll:125.3:basic','leave:121.4');
  run(g,30);
  assert(!Object.hasOwn(d.town,'family'));
  assert.equal(digest(s),continued,name+' 续玩月结有变');
}
console.log('d340261 城镇旧档通过 · 两份原件、两次重放、两次原规则月结');

// 同一人可同时保留雇佣和课业档案，但不能同时占用岗位和学额。各册索引双向校验。
function census(g){
  const s=g.s,t=s.society.town,w=s.employment,e=s.education;
  assert(t.family);
  assert.equal(s.families.length,120);
  assert.equal(s.society.kin.rows.length,120);
  assert.equal(s.homes,s.living.people.length+120);
  assert.equal(Object.keys(t.rows).length,s.living.people.length);
  const workers=new Set(),pupils=new Set(),studying=new Set();
  let population=0;
  for(const p of s.living.people){
    const h=t.rows[p.id],jobs=W.members(s,p),children=E.members(s,p);
    assert(h&&h.id===p.id&&p.id>120&&!t.archive[p.id]&&h.choice);
    population+=h.people.filter(m=>!m.died).length;
    assert.equal(h.people[h.head-1].name,p.name);
    assert.equal(h.people[h.pupil-1].name,e.children[p.id].name);
    assert(!h.people[h.head-1].died&&!h.people[h.pupil-1].died);
    assert(Number.isFinite(p.income)&&Number.isFinite(p.money)&&p.money>=0);
    const key=(mid,main)=>mid===main?p.id:p.id+'.'+mid;
    for(const c of children){
      const m=h.people[c.mid-1];
      assert(m&&!m.died&&!pupils.has(c.id));
      assert.equal(c.house,p.id);assert.equal(c.name,m.name);
      assert.equal(c.id,key(c.mid,h.pupil));assert.equal(e.children[c.id],c);
      pupils.add(c.id);
      if(c.school)studying.add(p.id+'.'+c.mid);
    }
    assert(pupils.has(p.id));
    for(const j of jobs){
      const m=h.people[j.mid-1],contract=w.workers[j.id];
      assert(m&&!m.died&&!workers.has(j.id));
      assert.equal(j.id,key(j.mid,h.head));
      assert.equal(j.house,p.id);assert.equal(j.name,m.name);
      assert.equal(j.address,p.address);
      assert.equal(contract.house,p.id);assert.equal(contract.mid,m.id);
      if(studying.has(p.id+'.'+j.mid))assert(!contract.site,'在读成员仍签工 '+j.id);
      workers.add(j.id);
    }
    assert(workers.has(p.id));
  }
  assert.equal(t.population,population);
  assert.equal(population,t.initial+t.arrivals+t.births+t.marriages+t.guardians-t.deaths-t.departures);
  assert.equal(t.departures,Object.values(t.archive).reduce((n,h)=>n+h.count,0));
  function seats(keys,table,sites,field){
    const occupied=new Set();
    assert.equal(keys.size,Object.keys(table).length,'生者名册与工学索引条数不符');
    for(const place of sites){
      assert(place.ids.length<=place.capacity);
      for(const id of place.ids){
        assert(keys.has(id)&&!occupied.has(id),'重复或滞留名额 '+id);
        assert.equal(table[id][field],place.key);
        occupied.add(id);
      }
    }
    for(const id of keys)assert.equal(occupied.has(id),!!table[id][field]);
    return occupied.size;
  }
  assert.equal(seats(workers,w.workers,w.sites,'site'),w.employed);
  assert.equal(seats(pupils,e.children,e.schools,'school'),studying.size);
  assert.equal(e.spent*100,e.reserve+e.aid);
  assert.equal(s.privateWorks.rent,s.living.privateTotal);
  assert(funds(s).every(x=>Number.isFinite(x)&&x>=0));
}
function settle(g,n){
  const s=g.s,tail=s.ledger.at(-1),before=funds(s);
  run(g,n);
  const start=tail?s.ledger.indexOf(tail)+1:0;
  assert(!tail||start>0,'流水已滚动，应分段核对');
  const totals=s.ledger.slice(start).reduce((f,r)=>f.map((v,i)=>v+r.delta[i]),before);
  assert.deepEqual(totals,funds(s),'县库、存粮或私银不合流水');
  census(g);
}
function upgrade(g){
  const s=g.s,t=s.society.town;
  const balances=()=>digest([funds(s),s.ledger,s.families,s.society.kin,s.homes,s.living,s.tenure,
    t.population,t.initial,t.arrivals,t.marriages,t.successions,t.births,t.deaths,t.departures,
    s.living.people.map(p=>{
      const h=t.rows[p.id],w=s.employment.workers[p.id],c=s.education.children[p.id];
      return [h.head,h.pupil,h.people.map(m=>m.name),w.site,c.name,c.school,c.qualification,c.progress];
    })]);
  const before=balances(),file=JSON.parse(g.file());
  town(g,'family');
  assert.equal(balances(),before,'启用本身不应补收费用、更换工学或变更人口');
  assert.deepEqual(JSON.parse(g.file()).journal,[...file.journal,[file.ticks,'society','town:family']]);
  census(g);
  deny(g,'society','town:family','town:found','town:open');
}
function found(...args){
  const g=start(...args);
  issue(g,'society','open');town(g,'found');upgrade(g);
  return g;
}

// 在开局档与承业后的旧档上启用，继承已有姓名、雇契、学籍和月结进度。
for(const [name] of legacy){
  const g=load(sample(name));
  upgrade(g);
  settle(g,30);
  replay(g);
}

// 标题画面两份新试局与玩家可导入的文件必须一致，按首档提示操作即可抵达第二档。
{
  require('../public/reign/town-samples.js');
  const raw=ReignTownSamples.slice(2,4).map((entry,i)=>{
    const file=sample((i+3)+' · '+entry.title+'.json');
    assert.equal(file,JSON.stringify(entry.game));
    return file;
  });
  const g=load(raw[0]);
  issue(g,'employment','find:121.2','find:121.3');
  town(g,'aim:121:study','policy:study');
  settle(g,30);
  assert.equal(g.file(),raw[1]);
  const copy=replay(g),s=copy.s,h=row(s,121);
  assert(h.people[1].hold&&h.people[2].hold&&!h.choice.hold);
  assert.equal(W.members(s,121).filter(j=>W.job(s,j)).length,3);
  const students=E.members(s,121).filter(c=>c.school);
  assert.deepEqual(students.map(c=>c.id),[121,'121.5']);
  assert(students.every(c=>c.progress.book===0));
  settle(copy,30);
  assert(students.every(c=>c.progress.book===2));
}

// 拒绝越权或有歧义的成员号。原数字工号与学号分别属于户主和原主学童。
{
  const g=start(),s=g.s;
  deny(g,'society','town:family');
  issue(g,'society','open');deny(g,'society','town:family');
  town(g,'found');
  deny(g,'society','town:keep:121:2','town:aim:121:study');
  upgrade(g);
  const h=row(s,121),p=home(s,121),a=h.people[1],t=s.society.town;
  assert.equal(h.head,1);
  assert(E.members(s,p).filter(c=>!E.quote(s,c.id,'basic').reason).length>=2);
  deny(g,'society','town:family:1','town:free:121:2','town:aim:121:bad','town:aim:120:work',
    'town:keep:121:0','town:keep:121:900','town:keep:121:2:3','town:keep:121.2','town:keep:__proto__:1');
  deny(g,'employment','find:121.1','find:121.'+h.pupil,'quit:121.1','find:121.02','find:0121.2',
    'find:121.20','find:121.2.0','find:121.2:','find:__proto__','train:121.2:木匠:','train:121.02:行商');
  deny(g,'education','enroll:121.'+h.pupil+':basic','enroll:121.2:basic','enroll:121.99:basic',
    'enroll:0121:basic','enroll:121:basic:','enroll:121.0:basic','enroll:__proto__:basic');
  const bad=JSON.parse(g.file());
  bad.journal.push([bad.ticks,'employment','find:121.02']);
  assert.throws(()=>load(JSON.stringify(bad)),/无法复原/);
  town(g,'aim:121:study','keep:121:2');
  assert(a.hold&&!h.choice.hold);
  deny(g,'society','town:keep:121:2','town:aim:121:study');
  town(g,'hold:121','release:121');
  assert(a.hold&&!h.choice.hold,'户级恢复不应覆盖个人保护');
  town(g,'free:121:2');
  const before=t.population,cash=fen(p.money),next=s.living.nextId;
  town(g,'match:121');
  assert.equal(fen(p.money),cash-30);
  assert.equal(t.population,before+1);
  const mate=h.people.at(-1);
  assert.equal(s.employment.workers['121.'+mate.id].mid,mate.id);
  const farm=digest([s.families,s.society.kin]),q=ReignBorough.invite(s);
  issue(g,'living','invite');deny(g,'living','invite');
  census(g);
  assert.equal(digest([s.families,s.society.kin]),farm);
  assert.equal(s.living.nextId,next+q.n);
  for(let id=next;id<next+q.n;id++)assert(W.members(s,id).length>=2);
  issue(g,'office','civil');
  settle(g,76);
  const incoming=s.living.nextId;
  settle(g,1);
  assert(s.living.nextId>incoming&&W.members(s,incoming).length>=2,'第七十七日来户须当天立册');
  replay(g);
}

// 两户合住一院。同户分别签工、同校求学；工钱和费用按人，房租和安置按户。
{
  const g=found(),s=g.s,h=row(s,121),p=home(s,121),w=s.employment,e=s.education;
  town(g,'policy:pause');
  const build=(tool,x)=>issue(g,'build',[g.model.plan(tool,x,10)]);
  build('house',-40);build('shop',-36);build('school',-29);
  issue(g,'living','move:121:-40:10','move:125:-40:10');
  const shop=()=>w.sites.find(o=>o.key==='-36,10');
  const hire=id=>'hire:'+id+':-36:10';
  const staff=[121,'121.2','121.3',125,'125.2'];
  const money=fen(p.money),job=w.workers['121.2'].job;
  const trade=job==='行商'?'木匠':'行商';
  issue(g,'employment','train:121.2:'+trade);
  assert.equal(fen(p.money),money-30);
  assert.equal(w.workers['121.2'].job,trade);
  assert(h.people[1].hold&&!h.choice.hold&&!h.people[h.head-1].hold);
  deny(g,'employment','train:121.2:'+job);
  issue(g,'employment',...staff.map(hire));
  assert.equal(shop().ids.length,shop().capacity);
  assert.deepEqual(new Set(shop().ids),new Set(staff));
  deny(g,'employment',hire('125.3'),hire('121.2'));
  census(g);
  const school='school@-29,10',enroll=id=>'enroll:'+id+':'+school;
  deny(g,'education',enroll(121));
  settle(g,30);
  issue(g,'education','policy:aid');
  const children=E.members(s,p).filter(c=>!E.quote(s,c.id,school).reason);
  assert(children.length>=2);
  const sibling=children.find(c=>c.id!==p.id);
  issue(g,'education',enroll(121),enroll(sibling.id));
  assert(h.people[sibling.mid-1].hold&&h.people[h.pupil-1].hold&&!h.choice.hold);
  assert.equal(e.children[121].school,school);
  assert.equal(e.children[sibling.id].school,school);
  deny(g,'education',enroll(sibling.id),'enroll:'+sibling.id+':basic');
  deny(g,'employment','find:'+sibling.id);
  const wages=W.members(s,p).reduce((n,j)=>n+W.wage(s,j),0);
  assert.equal(W.wage(s,p),wages);
  const budget=TownFamily.budget(s,p);
  assert.equal(budget.income,wages);
  assert.equal(budget.rent,fen(ReignBorough.house(s,-40,10).rent));
  assert.equal(budget.spare,wages-budget.rent-budget.expense-budget.tuition);
  settle(g,30);
  const fees=e.children[121].cost+sibling.cost;
  assert(fees>0&&e.spent>0);
  assert.equal(fees,budget.tuition);
  assert.equal(e.children[121].progress.book,3);
  assert.equal(sibling.progress.book,3);
  assert.equal(fen(p.income)+fees,wages);
  build('erase',-29);
  for(const c of [e.children[121],sibling]){
    assert.equal(c.school,'');assert.equal(c.progress.book,3);
  }
  build('erase',-36);
  for(const id of staff)assert(!w.workers[id].site);
  const renters=[...ReignBorough.house(s,-40,10).ids],paid=s.civic.paid,cash=s.money;
  const balances=renters.map(id=>fen(home(s,id).money));
  assert(renters.includes(121)&&renters.includes(125));
  build('erase',-40);
  assert.equal(s.civic.paid-paid,renters.length*2);
  assert.equal(cash-s.money,renters.length*2);
  for(const [i,id] of renters.entries()){
    const resident=home(s,id);
    assert.equal(fen(resident.money),balances[i]+200);
    assert.notEqual(resident.address,'-40,10');
  }
  census(g);replay(g);
}

// 两人报名后，另一个成年人转业支银。现银只够第一人入塾，家计报价与本月实际扣款应一致。
{
  const g=found(),s=g.s,p=home(s,382),e=s.education;
  town(g,'policy:pause');
  issue(g,'education','enroll:382:basic','enroll:382.4:basic');
  assert.equal(TownFamily.budget(s,p).tuition,68);
  issue(g,'employment','train:382.2:木匠');
  assert.equal(fen(p.money),48);
  assert.equal(E.quote(s,382,'basic').reason,'');
  assert(E.quote(s,'382.4','basic').reason);
  const budget=TownFamily.budget(s,p);
  assert.equal(budget.tuition,34);
  settle(g,30);
  assert.equal(e.last.studied,1);assert.equal(e.last.paused,1);
  assert.equal(e.children[382].cost,budget.tuition);
  assert.equal(e.children['382.4'].cost,0);
  assert.equal(e.children['382.4'].progress.book,0);
  assert.deepEqual(e.schools[0].ids,[382,'382.4']);
  replay(g);
}

// 在同一份月末前夜的档上，比较自择和全城暂停。仅转业即刻扣银，次月的工钱和课费不得提前入账。
{
  const g=found(),s=g.s;
  town(g,'aim:121:study','keep:121:2','keep:121:5','hold:125');
  issue(g,'employment','quit:121');issue(g,'education','policy:aid','delegate:basic');
  for(const policy of ['study','work']){
    town(g,'policy:'+policy);
    run(g,29);
    const paused=load(g.file());
    town(paused,'policy:pause');
    settle(paused,1);settle(g,1);
    const choices=s.society.town.choices.last;
    assert.equal(choices.cost,30*choices.train);
    assert.equal(paused.s.society.town.choices.last.cost,0);
    assert.deepEqual(s.ledger,paused.s.ledger);
    assert.deepEqual(funds(s),funds(paused.s));
    let paid=0;
    for(const [i,p] of s.living.people.entries()){
      const before=paused.s.living.people[i];
      assert.equal(p.id,before.id);assert.equal(p.income,before.income);
      paid+=fen(before.money)-fen(p.money);
    }
    assert.equal(paid,choices.cost);
    assert(!s.employment.workers[121].site&&!s.employment.workers['121.2'].site);
    assert(!s.education.children['121.5'].school);
    for(const j of W.members(s,125))assert.equal(s.employment.workers[j.id].site,paused.s.employment.workers[j.id].site);
    for(const c of E.members(s,125))assert(!c.school);
  }
  assert(s.society.town.choices.total.train>0);
}

// 商路明珠。两个实际场所分别雇用第 122 户父子，七月承业时只保留继任者本人的工契。
{
  const g=found('trade'),s=g.s,t=s.society.town,h=t.rows[122],w=s.employment;
  const parcel=()=>ReignTenure.cell(s,7,49);
  const site=key=>w.sites.find(v=>v.key===key);
  town(g,'policy:pause');issue(g,'living','works:stop');issue(g,'economy','heavy','close');
  assert.equal(parcel().id,122);assert.equal(parcel().owner,'曹瑞泉');
  issue(g,'employment','hire:122.3:-4:8','hire:122:-6:-12');
  issue(g,'education','enroll:376.4:basic');
  settle(g,60);
  assert(s.education.schools[0].ids.includes('376.4'));
  settle(g,30);
  assert(t.archive[376]&&!t.rows[376]);
  assert(!s.education.schools[0].ids.includes('376.4'));
  deny(g,'education','enroll:376.4:basic','leave:376.4');
  deny(g,'employment','find:376.2');deny(g,'society','town:free:376:4','town:keep:376:2');
  settle(g,119);
  assert.deepEqual(ReignTenure.history(s,7,49),[]);
  assert.equal(h.head,1);
  assert(site('-6,-12').ids.includes(122)&&site('-4,8').ids.includes('122.3'));
  const own={...w.workers['122.3']},held=h.people[2].hold;
  assert(held);
  settle(g,1);
  assert.equal(h.head,3);
  assert.equal(parcel().owner,'曹清川');
  assert.equal(h.people[2].hold,held);
  assert.equal(home(s,122).job,own.job);
  assert.equal(h.inheritance[0].job,own.job);
  assert.equal(h.inheritance[0].site,own.site);
  assert.deepEqual(w.workers[122],own);
  assert(!w.workers['122.3']&&!site('-6,-12').ids.includes(122)&&site('-4,8').ids.includes(122));
  deny(g,'employment','quit:122.3','find:122.1','train:122.3:木匠');
  deny(g,'society','town:free:122:1','town:keep:122:1');
  const history=ReignTenure.history(s,7,49);
  assert.equal(history.length,1);
  assert.deepEqual([history[0].from,history[0].to,history[0].turn],['曹瑞泉','曹清川',210]);
  const copy=replay(g);
  assert.deepEqual(ReignTenure.history(copy.s,7,49),history);
  issue(copy,'employment','quit:122');
  assert(!copy.s.employment.workers[122].site);
  assert.match(row(copy.s,122).people[2].hold,/解约/);
}

// 阵前不能补开分册或改工学。解令后允许同户两个学童自主报名，名额在次月结费。
{
  const g=start('border','soldier');
  issue(g,'society','open');town(g,'found');
  issue(g,'border','manual','front');
  deny(g,'society','town:family');
  issue(g,'border','flank','hold');upgrade(g);
  town(g,'aim:121:study','policy:study');
  settle(g,30);
  const s=g.s,a=s.society.town.choices.last,e=s.education;
  assert.equal(a.book,e.schools[0].capacity);
  assert.equal(a.cost,30*a.train);
  assert.equal(e.last.studied,0);
  assert(e.schools[0].ids.includes(121)&&e.schools[0].ids.includes('121.5'));
  assert(s.employment.sites.some(h=>h.ids.some(id=>typeof id==='string')));
  const available=s.living.people.find(p=>!e.children[p.id].school&&E.age(s,p)<=19);
  deny(g,'education','enroll:'+available.id+':basic');
  settle(g,30);
  assert(e.last.studied>0);
  const restored=replay(g);
  census(restored);
}
{
  const g=found('border','soldier');
  issue(g,'border','manual','front');
  const locked=replay(g);
  assert(ReignDomains.locked(locked.s));
  deny(locked,'society','town:aim:121:study','town:keep:121:2','town:hold:121');
  deny(locked,'employment','find:121.2');deny(locked,'education','enroll:121.5:basic');
  assert.equal(locked.advance(10,false).ran,0);
  issue(locked,'border','flank','hold');town(locked,'keep:121:2');
  census(locked);
}

// 年终考核冻结工学和家议。开印后第一天就要有新成年的工号，年末回看只含上年动作。
{
  const g=found(),s=g.s;
  town(g,'policy:pause');
  for(let i=0;i<12;i++)settle(g,30);
  assert.equal(s.day,360);assert.equal(s.review.stage,'draft');
  assert.equal(g.advance(1,false).ran,0);
  deny(g,'society','town:aim:121:study','town:keep:121:2');
  deny(g,'employment','find:121.2');deny(g,'education','enroll:121.5:basic');
  issue(g,'career','confirm');
  deny(g,'society','town:policy:study');
  const file=g.file(),sealed=digest(s);
  assert(!s.education.children['133.6']&&!s.employment.workers['127.3']);
  issue(g,'career','next');
  assert.equal(s.day,1);assert.equal(s.year,2);
  census(g);
  assert.equal(E.age(s,'133.6'),7);
  const adult=W.members(s,127).find(j=>j.mid===3);
  assert(adult&&s.employment.workers[adult.id]);
  issue(g,'employment','train:'+adult.id+':'+(adult.job==='行商'?'木匠':'行商'));
  town(g,'policy:study');
  assert.equal(JSON.parse(g.file()).ticks,JSON.parse(file).ticks);
  settle(g,30);
  assert.equal(s.society.history.length,13);
  assert.equal(s.society.years.length,1);
  const prev=ReignHistory.at(g,1,terrain.kind);
  assert.equal(prev.file(),file);
  assert.equal(digest(prev.s),sealed);
  replay(g);
}
console.log('家庭联调通过 · 旧任分册、同户工学、个人与整户干预、迁出入、拆迁、地契承业、阵前封锁与岁末重放');
