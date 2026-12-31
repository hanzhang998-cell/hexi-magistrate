'use strict';
// 工号、课号、户号各自校验。实局重演承业与主动解约，再用一户的小地图隔离通勤和结账。
const assert=require('node:assert/strict');
const {start,load}=require('../scripts/domain-engine.cjs');
const W=ReignEmployment,H=ReignHomes,E=ReignEducation,K=SocietyTownKin;
const fen=n=>Math.round(n*100);
const period=s=>(s.year-1)*12+Math.ceil(s.day/30);
function audit(s){
  const e=s.employment,roster=new Set(),filled=new Set();
  for(const p of s.living.people){
    const h=s.society.town.rows[p.id],members=W.members(s,p);
    assert.equal(members.length,h.people.filter(m=>!m.died&&period(s)-m.born>=216).length);
    assert.equal(members[0].id,p.id);
    assert.equal(members[0].job,p.job);
    let pay=0;
    for(const a of members){
      const m=h.people[a.mid-1],w=e.workers[a.id],d=W.detail(s,a);
      assert(!m.died&&period(s)-m.born>=216);
      assert.equal(a.id,m.id===h.head?p.id:p.id+'.'+m.id);
      assert.equal(a.name,m.name);assert.equal(w.house,p.id);assert.equal(w.mid,a.mid);
      assert.equal(a.job,w.job);assert.equal(a.money,p.money);
      assert.deepEqual(W.home(a),W.home(p));
      assert(!roster.has(a.id));roster.add(a.id);
      assert.equal(W.wage(s,a),d.total);
      assert.equal(d.total,d.base+d.bonus+d.skill+d.education-d.travel-d.order);
      assert(Number.isInteger(d.total)&&d.total>=0);
      if(a.studying){
        assert(!w.site);assert.equal(d.total,0);assert.deepEqual(W.offers(s,a),[]);
      }
      pay+=d.total;
    }
    assert.equal(W.wage(s,p),pay);
  }
  assert.equal(Object.keys(e.workers).length,roster.size);
  for(const site of e.sites){
    assert(site.ids.length<=(site.open?site.capacity:0));
    for(const id of site.ids){
      assert(roster.has(id)&&!filled.has(id));filled.add(id);
      const a=W.person(s,id),w=e.workers[id];
      assert.equal(W.job(s,a),site);
      assert.equal(w.distance,W.commute(s,a,site));
      assert(w.distance>=0&&w.distance<=48);
    }
  }
  assert.equal(filled.size,e.employed);
  for(const id of roster)assert.equal(filled.has(id),!!e.workers[id].site);
}
function replay(g){
  const copy=load(g.file());
  assert.equal(copy.file(),g.file());
  for(const field of ['living','employment','education','society'])assert.deepEqual(copy.s[field],g.s[field],field);
  audit(copy.s);
}
function advance(g,n){assert.equal(g.advance(n,false).ran,n);audit(g.s)}

// 只有立分业册才增加工人。户主原契继续，全部散工加起来仍是原有收入；接业时工契跟人走。
{
  const g=start(),s=g.s,e=s.employment;
  const town=cmd=>assert(g.act('society','town:'+cmd),cmd);
  const work=cmd=>assert(g.act('employment',cmd),cmd);
  assert(g.act('society','open'));town('open');
  assert(!g.act('employment','find:121.2'));
  const p=s.living.people[0],previous=s.living.people.map(p=>W.wage(s,p)),funds=[s.money,s.grain,p.money];
  const original=e.workers[121];
  town('family');town('policy:pause');
  assert.equal(e.workers[121],original);assert.equal(original.mid,1);
  assert.deepEqual(s.living.people.map(p=>W.wage(s,p)),previous);
  assert.deepEqual([s.money,s.grain,p.money],funds);audit(s);
  assert.deepEqual(W.members(s,p).map(a=>a.id),[121,'121.2','121.3']);
  assert.equal(W.person(s,121.2),undefined);
  for(const id of ['121.1','121.4','121.20','0121.2','121.02','121.2:1','121.2\n','__proto__']){
    const file=g.file(),before=JSON.stringify(e);
    assert.equal(g.act('employment','find:'+id),false,id);
    assert.equal(g.file(),file);assert.equal(JSON.stringify(e),before);
  }
  const before=fen(p.money),trade=p.job;
  work('train:121.2:药工');
  assert.equal(fen(p.money),before-30);assert.equal(p.job,trade);
  assert.equal(e.workers['121.2'].job,'药工');
  assert(!g.act('employment','train:121.2:塾师'));
  work('find:121.2');work('find:121.3');
  const other=e.workers['121.3'].site;
  assert(e.workers['121.2'].site&&other);
  work('quit:121.2');
  assert(s.society.town.rows[121].people[1].hold);
  assert.equal(e.workers['121.3'].site,other);
  const survivor=W.person(s,'122.3'),heir=e.workers[survivor.id];
  const offer=W.offers(s,survivor).find(o=>o.h.key!==e.workers[122].site);
  work('hire:122.3:'+offer.h.x+':'+offer.h.z);
  const signed=heir.site;
  advance(g,210);
  assert.equal(e.workers['121.2'].site,null);
  assert.equal(s.society.town.rows[122].head,3);
  assert(!e.workers['122.3']);
  assert.equal(e.workers[122],heir);assert.equal(heir.site,signed);
  assert.equal(W.person(s,122).name,survivor.name);
  assert.equal(W.person(s,122).job,survivor.job);
  assert.equal(W.wage(s,survivor),0); // 旧工号已注销，不能再次领薪。
  assert(!g.act('employment','quit:122.3'));
  replay(g);
}

function fixture(age=15){
  const ground=()=>null,model=CountyBuild.create(ground);
  const s={turn:1,day:1,year:1,money:500,homes:121,order:70,buildings:{},fields:{willow:0,bridge:0,other:38}};
  ReignEconomy.init(s);s.price=1;
  H.init(s,model,ground);W.init(s,model,ground);E.init(s,model,ground);
  const p=s.living.people[0];
  s.society={};E.child(s,p).birth=s.year-age;
  K.init(s);s.society.town.family={};
  const sync=()=>{H.sync(s,model,ground);ReignCivic.sync(s,model,ground);audit(s)};
  const build=(...cmd)=>{assert(model.apply(model.plan(...cmd)));sync()};
  sync();
  return {s,p,ground,model,sync,build,work:id=>W.act(s,model,ground,id)};
}

// 一个工场雇用同户多人，转签、路断、搬迁、举家外迁都要逐人结清。
{
  const {s,p,ground,model,build,sync,work}=fixture(),e=s.employment;
  build('house',0,0);build('shop',10,0);build('shop',16,0);
  for(const a of W.members(s,p))assert(work('hire:'+a.id+':10:0'));
  audit(s);assert.equal(e.employed,3);
  assert.deepEqual(e.sites[0].ids,[121,'121.2','121.3']);
  assert(work('hire:121.3:16:0'));audit(s);
  assert.deepEqual(e.sites[0].ids,[121,'121.2']);
  assert.deepEqual(e.sites[1].ids,['121.3']);
  const before=JSON.stringify(e);sync();assert.equal(JSON.stringify(e),before);
  build('house',-30,0);assert(H.act(s,model,ground,'move:121:-30:0'));sync();
  assert.equal(e.employed,0);
  for(const w of Object.values(e.workers))assert.equal(w.reason,'路断或过远');
  build('shop',-36,0);assert(work('find:121.2'));
  const gone=W.person(s,'121.2');
  s.homes--;sync();
  assert.equal(e.employed,0);assert.deepEqual(e.workers,{});
  assert.equal(W.wage(s,p),0);assert.equal(W.wage(s,gone),0);
  assert.deepEqual(W.members(s,gone),[]);assert.deepEqual(W.offers(s,p),[]);
  assert(!work('find:121.2'));
  s.homes++;sync();
  assert(e.workers['122.2']);assert(!e.workers['121.2']);
}

// 例招只为户主找差事。个人暂缓、整户暂缓、解约休整各自生效；其余空位仍可亲签。
{
  const {s,p,ground,model,build,work}=fixture();
  const h=s.society.town.rows[121],e=s.employment;
  build('shop',0,0);
  const recruit=n=>{
    s.day=n*30;s.turn=n*30;
    assert(W.month(s,model,ground));assert(!W.month(s,model,ground));audit(s);
  };
  h.choice={hold:true};
  recruit(1);assert.equal(e.employed,0);
  h.choice.hold=false;h.people[0].hold='手办 · 解约';
  recruit(2);assert.equal(e.employed,0);
  h.people[0].hold='';
  recruit(3);assert.deepEqual(e.sites[0].ids,[p.id]);
  assert(work('quit:121'));assert(work('find:121.2'));
  h.people[0].hold='手办 · 解约';
  recruit(4);assert.deepEqual(e.sites[0].ids,['121.2']);
  assert(work('find:121'));
}

// 主学号为 121 的成年子弟，工号为 121.4。上学停工到结业当月，次月只涨本人的工资。
{
  const {s,p,ground,model,build,sync,work}=fixture(18);
  const school=()=>E.act(s,model,ground,'enroll:121:basic');
  const a=()=>W.person(s,'121.4'),pay=()=>W.wage(s,a());
  const normal=pay(),base=W.wage(s,p);
  build('shop',0,0);assert(work('find:121.4'));
  assert(!school());assert(work('quit:121.4'));assert(school());
  assert.equal(pay(),0);assert.equal(W.wage(s,p),base-normal);
  assert(!work('find:121.4'));assert(!work('train:121.4:药工'));
  build('erase',0,0);
  for(let n=1;n<=6;n++){
    s.day=n*30;s.turn=s.day;
    const cash=fen(p.money);
    assert(E.month(s,model,ground));
    assert.equal(pay(),0);
    assert(H.month(s,model,ground));
    const expected=base-normal-E.deduction(s,p);
    assert.equal(fen(p.income),expected);
    assert.equal(fen(p.money),cash+expected-H.expense(s));
    assert(!H.month(s,model,ground));sync();
  }
  const c=E.child(s,p);
  assert(c.raise>0&&c.completed===6);
  s.day=181;
  assert.equal(pay(),normal+c.raise);assert.equal(W.wage(s,p),base+c.raise);
  for(const m of W.members(s,p))assert.equal(W.detail(s,m).education,m.id==='121.4'?c.raise:0);
  s.order=30;assert.equal(W.wage(s,p),base+c.raise-30);
}
console.log('家庭分业通过。核对个人工号、分薪、学工互斥、换代留契、通勤与迁出、旧任和重演。');
