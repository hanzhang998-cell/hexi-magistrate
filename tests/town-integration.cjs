'use strict';
// 集成测试只从真实地籍、真实存档和合法政令进入，校验时不补造人物或更改时钟。
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {start,load,terrain}=require('../scripts/domain-engine.cjs');

const hash=value=>createHash('sha256').update(value).digest('hex');
const state=g=>hash(JSON.stringify(g.s));
const funds=s=>[s.money,s.grain,s.privateMoney];
const run=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const issue=(g,k,...actions)=>actions.forEach(id=>assert(g.act(k,id),k+' '+JSON.stringify(id)));
const town=(g,...actions)=>issue(g,'society',...actions.map(id=>'town:'+id));
function deny(g,k,...actions){
  const before=state(g),file=g.file();
  for(const id of actions){
    assert.equal(g.act(k,id),false,'本应拒绝 '+k+' '+JSON.stringify(id));
    assert.equal(state(g),before,'拒绝后状态有变 '+id);
    assert.equal(g.file(),file,'拒绝后政令有变 '+id);
  }
}
function replay(g){
  const copy=load(g.file());
  assert.equal(copy.file(),g.file(),'重放后政令变化');
  assert.equal(state(copy),state(g),'重放后时钟或账簿变化');
  assert.deepEqual(copy.model.items(),g.model.items(),'重放后自建地图变化');
  return copy;
}

// 8527aef，PC 1.3.0-dev.1。依次为原文件、原引擎重放、原引擎继续三十天的 SHA-256。
// 这些散列由旧版直接取得，不能从当前版重新生成。连未开城镇册时的后续月结也须保持原样。
const legacy=[
  ['1 · 柳湾失银.json',
    '68604ba5f205b22f96e4a6354266d338b8fe6a59de9d1b1220228ff9c0d1b4d4',
    '5ca86664832c81f6081aa04bf9fb244a39d9a39fe2bd3e899ae245623f41a331',
    'c2a792e98005653303049aaa149d1500848ec9e67b4aaa6c74496e2a8d310271',
    [1,31,643,806,74,436,316,154,0,499,44,1,0,1]],
  ['2 · 荐疏待批.json',
    '75d1d840af5b3127c638d8d777fdf7f0410b2be88b0ead4dfeb1be08006e31eb',
    'f0223689536bb431b8ed6f1f1015488b018e4530e2aeab135616df3d96a4d7cc',
    '8552845d5df086eaafb884a2f0b1995990a4d0639380cd8613f679e1fe20441e',
    [1,29,1116,828,67,436,316,107,0,495,13,0,0,0]],
  ['3 · 秋日承业.json',
    'c205009a35c34f7bdaec0a8062c833eebe76bf493806594cc110cb06c65013fe',
    '1016faf326964df8229cea336010a61858bf5e9f59b8c603667afe84a62a85f2',
    'acb025b7d506e4f1e15b33340784618a53aa43a1ed7246d1676fe31e355a8664',
    [1,241,1548,768,102,459,339,164,0,498,18,0,0,8]],
  ['4 · 罢市将变.json',
    '67514cd5e05d3b80c8391b779df4bbad1c4eb71939692a48d7237159a6e1d4e3',
    'c2a792e98005653303049aaa149d1500848ec9e67b4aaa6c74496e2a8d310271',
    'a340fad7c7601b467e11b26e5ad3585696d347b9a482a1ce6ef395fab88a1ed7',
    [1,61,726,784,78,434,314,159,0,499,60,1,0,2]]
];
const sample=name=>readFileSync(join(__dirname,'../docs/simulation/世情存档',name),'utf8');
for(const [name,original,loaded,continued,expected] of legacy){
  const raw=sample(name);
  assert.equal(hash(raw),original,name+' 的发行版已变');
  const g=load(raw),s=g.s,d=s.society;
  assert.equal(g.file(),raw,name+' 政令失真');
  assert(!Object.hasOwn(d,'town'));
  assert.deepEqual([s.year,s.day,...funds(s),s.homes,s.living.people.length,s.employment.employed,
    s.education.graduates,d.kin.population,d.pressure,d.crimes,d.riots,d.months],expected,name);
  assert.equal(state(g),loaded,name+' 旧任重放结果变化');
  run(g,30);
  assert(!Object.hasOwn(d,'town'));
  assert.equal(state(g),continued,name+' 旧任续玩结果变化');
}
console.log('8527aef 世情旧任通过 · 四份原件、四份完整重放状态、四次未开城镇册的后续月结');

const people=s=>new Map(s.living.people.map(p=>[p.id,p]));
const count=h=>h.people.filter(p=>!p.died).length;
const fen=n=>Math.round(100*n);
function census(g){
  const s=g.s,t=s.society.town,l=s.living,w=s.employment,e=s.education;
  const live=people(s),ids=Array.from(live.keys()).sort((a,b)=>a-b);
  assert.equal(s.families.length,120);
  assert.equal(s.society.kin.rows.length,120);
  assert.equal(live.size,l.people.length);
  assert.equal(s.homes,120+live.size);
  for(const table of [t.rows,w.workers,e.children])assert.deepEqual(Object.keys(table).map(Number),ids);
  let population=0;
  for(const p of live.values()){
    const h=t.rows[p.id],c=e.children[p.id];
    assert(p.id>120&&!t.archive[p.id]);
    assert(h.choice);
    assert.deepEqual(h.people.map(m=>m.id),h.people.map((m,i)=>i+1));
    for(const [index,name] of [[h.head,p.name],[h.pupil,c.name]]){
      const member=h.people[index-1];
      assert(member&&!member.died,'户主或课籍指向亡者，第 '+p.id+' 户');
      assert.equal(member.name,name);
    }
    assert(Number.isFinite(p.income)&&Number.isFinite(p.money)&&p.money>=0);
    population+=count(h);
  }
  assert.equal(t.population,population);
  assert.equal(population,t.initial+t.arrivals+t.births+t.marriages+(t.guardians||0)-t.deaths-t.departures);
  assert.equal(t.departures,Object.values(t.archive).reduce((n,h)=>n+h.count,0));
  // 每户只有一份工契、一个学籍、一个住处。列表两端都要核对，防止幽灵名额。
  function seats(table,groups,field){
    const used=new Set();
    for(const site of groups){
      assert(site.ids.length<=site.capacity);
      for(const id of site.ids){
        assert(live.has(id)&&!used.has(id));
        assert.equal(table[id][field],site.key);
        used.add(id);
      }
    }
    for(const id of ids)assert.equal(used.has(id),!!table[id][field]);
    return used.size;
  }
  assert.equal(seats(w.workers,w.sites,'site'),w.employed);
  seats(e.children,e.schools,'school');
  assert.equal(e.spent*100,e.reserve+e.aid);
  assert.equal(l.old,120+l.people.filter(p=>p.address==='old').length);
  const tenants=new Set();
  for(const h of [...l.houses,{ids:l.waiting,capacity:l.waiting.length}]){
    const address=h.ids===l.waiting?'waiting':h.x+','+h.z;
    assert(h.ids.length<=h.capacity);
    for(const id of h.ids){
      assert(!tenants.has(id));
      assert.equal(live.get(id)?.address,address);
      tenants.add(id);
    }
  }
  assert.equal(l.old+tenants.size,s.homes);
  assert.equal(s.privateWorks.rent,l.privateTotal);
  assert(funds(s).every(n=>n>=0&&Number.isFinite(n)));
}
function reconcile(g,fn){
  const s=g.s,tail=s.ledger.at(-1),before=funds(s);
  fn();
  const pos=tail?s.ledger.indexOf(tail)+1:0;
  assert(!tail||pos>0,'应分段核对，避免流水滚动截断');
  const after=s.ledger.slice(pos).reduce((f,r)=>f.map((v,i)=>v+r.delta[i]),before);
  assert.deepEqual(after,funds(s),'真实钱粮与公私流水不相符');
  census(g);
}
function open(g){
  const s=g.s,d=s.society;
  const accounts=()=>hash(JSON.stringify([funds(s),s.ledger,s.homes,s.living,s.families,
    s.employment,s.education,s.tenure,s.borough,d.kin,d.trade,d.court,d.history,d.years]));
  const before=accounts(),first=JSON.parse(g.file());
  town(g,'open');
  assert.equal(accounts(),before,'中途立谱不得追收、迁居或修改已有课籍和工契');
  assert.deepEqual(JSON.parse(g.file()).journal,[...first.journal,[first.ticks,'society','town:open']]);
  assert.equal(d.town.initial,d.town.population);
  census(g);
  deny(g,'society','town:open','town:match:1','town:hold:120','town:hold:__proto__',
    'town:policy:__proto__','town:release:121:1','town:match:121:','town:hold:0121');
}
function snapshot(g){
  const s=g.s,d=s.society,t=d.town;
  const last=d.history.at(-1);
  assert.equal(last.urban,t.population);
  assert.equal(last.urbanHomes,s.living.people.length);
  assert.equal(last.population,d.kin.population);
  assert.equal(last.succession,t.successions);
  assert.equal(s.domains.reports.at(-1).homes,s.homes);
}

// 首日登记、安置、月中来户。既有工契、学籍与新立谱同用一个户号。
{
  const g=start(),s=g.s;
  deny(g,'society','town:open','town:match:121');
  issue(g,'society','open');deny(g,'society','town:match:121');
  open(g);
  const t=s.society.town,farms=hash(JSON.stringify([s.families,s.society.kin]));
  const n=t.population;
  reconcile(g,()=>town(g,'match:121'));
  deny(g,'society','town:match:121');
  assert.equal(t.population,n+1);
  const next=s.living.nextId,q=ReignBorough.invite(s),cash=s.money,grain=s.grain;
  reconcile(g,()=>issue(g,'living','invite'));
  deny(g,'living','invite');
  assert.equal(s.money,cash-q.silver);assert.equal(s.grain,grain-q.grain);
  let added=0;
  for(let i=0;i<q.n;i++)added+=count(t.rows[next+i]);
  assert.equal(t.arrivals,added);assert.equal(t.population,n+1+added);
  assert.equal(hash(JSON.stringify([s.families,s.society.kin])),farms);
  issue(g,'office','civil');
  reconcile(g,()=>run(g,76));
  const prior=s.homes,previous=s.living.nextId;
  reconcile(g,()=>run(g,1)); // 第七十七日主簿代办安置，不能等月底才入册
  assert(s.homes>prior);
  assert(t.rows[previous]);
  replay(g);
}

// 旧任包含呈诉、失银、候批荐疏、已完成的田户承业。开册前一律不补算城镇月份。
for(const [name] of legacy){
  const g=load(sample(name)),s=g.s,months=s.society.months;
  open(g);
  reconcile(g,()=>run(g,30-((s.day-1)%30)));
  assert.equal(s.society.months,months+1);
  snapshot(g);
  replay(g);
}

// 同一天开宅、迁居、签工，次月乡学才获拨。学校、工场和民居依次拆除，各清自己的名册。
{
  const g=start(),s=g.s;
  issue(g,'society','open');open(g);
  town(g,'policy:pause');
  const t=s.society.town,h=t.rows[121],initial=h.people.map(m=>m.name);
  const build=(tool,x)=>issue(g,'build',[g.model.plan(tool,x,10)]);
  reconcile(g,()=>{
    build('house',-40);build('shop',-36);build('school',-29);
    issue(g,'living','move:121:-40:10');issue(g,'employment','hire:121:-36:10');
  });
  assert(h.choice.hold&&h.choice.manual);
  assert.equal(s.employment.workers[121].site,'-36,10');
  deny(g,'education','enroll:121:school@-29,10');
  reconcile(g,()=>run(g,30));
  const school=s.education.schools.find(e=>e.key==='school@-29,10');
  assert(school.active);
  const enroll=id=>'enroll:'+id+':'+school.key;
  const candidates=s.living.people.filter(p=>!ReignEducation.quote(s,p.id,school.key).reason);
  assert.equal(candidates[0].id,121);
  assert(candidates.length>school.capacity);
  issue(g,'education','policy:aid');
  issue(g,'education',...candidates.slice(0,school.capacity).map(p=>enroll(p.id)));
  deny(g,'education',enroll(121),enroll(candidates[school.capacity].id),'enroll:121:basic');
  const child=s.education.children[121];
  assert.equal(child.progress.book,0);
  reconcile(g,()=>run(g,30));
  assert.equal(child.progress.book,3);
  assert(s.education.last.studied>0&&s.education.spent>0);
  assert.equal(s.employment.workers[121].site,'-36,10');
  assert.deepEqual(t.rows[121].people.map(m=>m.name),initial);
  reconcile(g,()=>build('erase',-29));
  assert.equal(child.school,'');assert.equal(child.progress.book,3);
  assert(!s.education.schools.some(a=>a.key===school.key));
  reconcile(g,()=>build('erase',-36));
  assert.equal(s.employment.workers[121].site,null);
  assert(!s.employment.sites.some(a=>a.key==='-36,10'));
  const renters=[...ReignBorough.house(s,-40,10).ids],pay=s.civic.paid,cash=s.money;
  const before=renters.map(id=>fen(people(s).get(id).money));
  const erase=[g.model.plan('erase',-40,10)];
  assert(renters.includes(121)&&renters.length>1);
  reconcile(g,()=>issue(g,'build',erase));deny(g,'build',erase);
  assert.equal(s.civic.paid-pay,2*renters.length);
  assert.equal(cash-s.money,2*renters.length);
  const live=people(s);
  for(const [i,id] of renters.entries()){
    assert.equal(fen(live.get(id).money),before[i]+200);
    assert.notEqual(live.get(id).address,'-40,10');
  }
  assert.deepEqual(t.rows[121].people.map(m=>m.name),initial);
  town(g,'release:121','policy:study');deny(g,'society','town:release:121');
  issue(g,'education','delegate:basic');
  reconcile(g,()=>run(g,30));
  assert.equal(s.education.schools[0].ids.length,2,'委招学额不应被自主报名挤占');
  replay(g);
}

// 商路明珠有一处第 122 户原宅契。换户主后，新查契与过往签名必须能同时核对。
{
  const g=start('trade'),s=g.s;
  issue(g,'society','open');open(g);town(g,'policy:pause');
  issue(g,'economy','heavy','close');
  const t=s.society.town,cell=()=>ReignTenure.cell(s,7,49);
  assert.equal(cell().id,122);assert.equal(cell().owner,'曹瑞泉');
  const old=cell().owner;
  reconcile(g,()=>run(g,90));
  assert(t.departures>0);assert(Object.keys(t.archive).length>0);
  for(const a of Object.values(t.archive)){
    assert(!t.rows[a.id]&&!s.education.children[a.id]&&!s.employment.workers[a.id]);
    assert(a.name&&a.count>0&&a.turn<=s.turn);
  }
  const gone=Object.values(t.archive)[0];
  deny(g,'society','town:hold:'+gone.id,'town:match:'+gone.id);
  deny(g,'employment','find:'+gone.id);deny(g,'education','enroll:'+gone.id+':basic');
  assert.equal(ReignTenure.cell(s,7,8).id,302);
  assert.equal(ReignTenure.cell(s,7,8).owner,t.archive[302].name);
  assert.deepEqual(ReignTenure.history(s,7,8),[]);
  reconcile(g,()=>run(g,119));
  assert.equal(cell().owner,old);assert.deepEqual(ReignTenure.history(s,7,49),[]);
  const book=t.rows[122],name=people(s).get(122).name;
  assert.equal(old,name);
  reconcile(g,()=>run(g,1));
  assert.notEqual(cell().owner,old);
  assert.equal(cell().owner,people(s).get(122).name);
  const history=ReignTenure.history(s,7,49);
  assert.equal(history.length,1);
  assert.deepEqual([history[0].action,history[0].from,history[0].to,history[0].turn],
    ['承业',old,cell().owner,210]);
  assert.equal(book.inheritance[0].money,people(s).get(122).money);
  const copy=replay(g);
  assert.deepEqual(ReignTenure.history(copy.s,7,49),history);
  // 发生承业后，历史查询也会逐户回查迁出档案，旧契仍只归已经迁出的第 302 户。
  assert.equal(ReignTenure.cell(copy.s,7,8).owner,t.archive[302].name);
  assert.deepEqual(ReignTenure.history(copy.s,7,8),[]);
}

// 民生册已经办过的报名、解约须留痕。毕业当月按旧薪扣课费，次月新薪仅计一份。
{
  const g=start(),s=g.s;
  issue(g,'society','open');
  issue(g,'employment','quit:121');issue(g,'education','enroll:122:basic');
  run(g,30);
  const c=s.education.children[122];
  assert.equal(c.progress.book,2);
  open(g);
  const t=s.society.town;
  assert(t.rows[121].choice.hold&&t.rows[122].choice.hold);
  assert.equal(t.rows[122].choice.manual,'报名');
  reconcile(g,()=>run(g,150));
  const p=people(s).get(122),pupil=t.rows[122].people[t.rows[122].pupil-1];
  assert.equal(c.qualification,'识字');assert.equal(pupil.qualification,c.qualification);
  assert.equal(c.completed,6);assert.equal(c.progress.book,12);
  assert.equal(ReignEducation.bonus(s,p),22);
  assert.equal(fen(p.income)+c.cost+22,ReignEmployment.wage(s,p));
  const priorJob=s.employment.workers[122].site,student=c.name;
  reconcile(g,()=>run(g,30));
  assert.equal(fen(p.income),ReignEmployment.wage(s,p));
  assert.equal(t.rows[122].inheritance.length,1);
  assert.equal(s.employment.workers[122].site,priorJob);
  assert.equal(s.education.children[122].name,student);
  assert.equal(ReignEducation.bonus(s,p),22);
  replay(g);
}

// 亲征时未立谱不能补开，立谱后也不能绕开军令。在途档重载后仍锁阵。
for(const enabled of [false,true]){
  const g=start('border','soldier');
  issue(g,'society','open');if(enabled)open(g);
  issue(g,'border','manual','front');
  const locked=replay(g);
  assert(ReignDomains.locked(locked.s));
  deny(locked,'society','town:open','town:match:121','town:policy:work');
  deny(locked,'living','invite');deny(locked,'employment','quit:121');
  assert.equal(locked.advance(30,false).ran,0);
  issue(locked,'border','flank','hold');assert(!ReignDomains.locked(locked.s));
  if(!enabled)open(locked);
  town(locked,'policy:work');
  reconcile(locked,()=>run(locked,30));snapshot(locked);
  replay(locked);
}

// 勘图档两种起点及两端难度。进度可从月末前一日恢复，首月自择不另发工资、上课或重复记账。
for(const [story,origin,site,seed,mode] of [['new','noble',1,9351,'gentle'],['ruins','soldier',0,1731,'hard']]){
  const g=start(story,origin,{site,seed},mode);
  issue(g,'society','open');open(g);
  const s=g.s;
  run(g,29);
  const paused=replay(g);town(paused,'policy:pause');
  for(const x of [g,paused])reconcile(x,()=>run(x,1));
  const t=s.society.town,actions=t.choices.last;
  assert.equal(actions.cost,actions.train*30);
  assert(actions.book+actions.craft>0);
  const wages=people(paused.s);
  const difference=s.living.people.reduce((sum,p)=>{
    assert.equal(p.income,wages.get(p.id).income);
    return sum+fen(wages.get(p.id).money)-fen(p.money);
  },0);
  assert.equal(difference,actions.cost);
  assert.deepEqual(funds(s),funds(paused.s));
  assert.equal(s.education.last.studied,0);
  assert.equal(s.education.schools.flatMap(h=>h.ids).length,actions.book+actions.craft);
  reconcile(g,()=>run(g,30));
  assert(s.education.last.studied>0);snapshot(g);
  replay(g);
}

// 大灾之年从第二年起算。定考与开印可共用同一个 ticks，年末回看不能带入次年动作。
{
  const g=start('drought','exile'),s=g.s;
  issue(g,'society','open');open(g);
  for(let m=0;m<12;m++){
    reconcile(g,()=>run(g,30));snapshot(g);
  }
  assert.equal(s.year,2);assert.equal(s.day,360);
  assert.equal(s.review.stage,'draft');
  deny(g,'society','town:open','town:policy:work','town:hold:121');
  assert.equal(g.advance(1,false).ran,0);
  issue(g,'career','confirm');
  deny(g,'society','town:policy:work');
  const closed=g.file(),sealed=state(g),year=JSON.stringify(s.society.years[0]);
  issue(g,'career','next');town(g,'policy:work');
  assert.equal(s.year,3);assert.equal(s.day,1);
  assert.equal(JSON.parse(g.file()).ticks,JSON.parse(closed).ticks);
  reconcile(g,()=>run(g,30));snapshot(g);
  assert.equal(s.society.history.length,13);assert.equal(s.society.years.length,1);
  assert.equal(JSON.stringify(s.society.years[0]),year);
  const previous=ReignHistory.at(g,2,terrain.kind);
  assert.equal(previous.file(),closed);
  assert.equal(state(previous),sealed);
  replay(g);
}
console.log('城镇联调通过 · 旧任与首日立谱、迁入迁出、工学与拆迁、地契承继、军令和年考封锁、勘图档及跨年回读');
