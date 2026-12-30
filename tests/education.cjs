'use strict';
const assert=require('node:assert/strict');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','households','private-works',
  'borough','employment','education','tenure','civic','reign'])require('../public/reign/'+name+'.js');
const E=ReignEducation,H=ReignHomes,J=ReignEmployment;
const fen=n=>Math.round(n*100);
function fixture(){
  const ground=()=>null,model=CountyBuild.create(ground);
  const s={homes:173,money:80,price:1.64,order:68,trust:70,year:1,day:1,turn:1,
    fields:{willow:0,bridge:0,other:38},buildings:{},privateWorks:{lots:[],cash:0,rent:0}};
  ReignEconomy.init(s);
  for(const m of [H,J,E])m.init(s,model,ground);
  const {education:e,living:l}=s;
  const person=id=>l.people.find(p=>p.id===id);
  const check=()=>{
    assert.equal(Object.keys(e.children).length,l.people.length);
    assert.equal(l.people.length+s.families.length,s.homes);
    const enrolled=new Set();
    for(const place of e.schools){
      assert(place.ids.length<=place.capacity);
      for(const id of place.ids){
        assert(!enrolled.has(id)&&person(id));
        assert.equal(E.child(s,id).school,place.key);
        enrolled.add(id);
      }
    }
    for(const p of l.people)assert.equal(!!E.child(s,p).school,enrolled.has(p.id));
    assert(e.reserve>=0&&e.reserve<100);
    assert.equal(e.spent*100,e.aid+e.reserve);
  };
  function sync(){
    for(const m of [H,J,E])m.sync(s,model,ground);
    check();
  }
  function build(tool,x,z){
    assert(model.apply(model.plan(tool,x,z)));
    s.buildings={};
    for(const item of model.items())s.buildings[item.tool]=(s.buildings[item.tool]||0)+1;
    ReignEconomy.reconcile(s);
    sync();
  }
  function act(id){
    assert(E.act(s,model,ground,id),id);
    sync();
  }
  function deny(id){
    const before=JSON.stringify(s);
    assert.equal(E.act(s,model,ground,id),false,id);
    assert(JSON.stringify(s)===before,'拒绝政令后学籍或钱粮发生变化');
  }
  function month(n){
    s.year=Math.ceil(n/12);s.day=((n-1)%12+1)*30;s.turn=30*n;
    J.month(s,model,ground);
    const silver=s.money,paid=s.finance.expense,current=s.finance.monthExpense;
    assert(E.month(s,model,ground));
    assert.equal(silver-s.money,e.last.spent);
    assert.equal(s.finance.expense-paid,e.last.spent);
    assert.equal(s.finance.monthExpense-current,e.last.spent);
    const once=JSON.stringify(s);
    assert.equal(E.month(s,model,ground),false);
    assert(JSON.stringify(s)===once,'月末重复计费');
    H.month(s,model,ground);
    for(const p of l.people)assert.equal(fen(p.income),J.wage(s,p)-E.deduction(s,p));
    check();
  }
  check();
  return {s,e,l,person,sync,model,ground,build,month,act,deny};
}

// 入学不创造新人口，也不预扣整月费用。满额、重复报名和伪造户号的政令不得部分生效。
{
  const {s,e,l,person,model,ground,act,deny,month}=fixture();
  const homes=s.homes,p=person(121),money=p.money;
  assert.equal(E.month(s,model,ground),false);
  assert.equal(E.bonus({},p)+E.deduction({},p),0);
  assert.equal(e.schools.length,1);
  for(const invalid of ['policy:toString','policy:free:x','enroll:0121:basic','enroll:121:missing',
    'enroll:121:basic:0','enroll:120:basic','leave:121','__proto__',null])deny(invalid);
  for(let i=121;i<127;i++)act('enroll:'+i+':basic');
  assert.equal(E.quote(s,127,'basic').reason,'学额已满');
  deny('enroll:127:basic');deny('enroll:121:basic');
  act('leave:122');
  act('enroll:127:basic');
  assert.equal(p.money,money);
  assert.equal(E.child(s,p).progress.book,0);
  const fee=E.quote(s,p,'basic').cost;
  month(1);
  assert.equal(E.deduction(s,122),0);
  assert.equal(fen(p.money),fen(money)+J.wage(s,p)-H.expense(s)-fee);
  act('leave:121');
  assert.equal(E.deduction(s,p),fee,'退学不得抹去已结费用');
  assert.equal(E.child(s,p).progress.book,2);
  month(2);
  assert.equal(E.deduction(s,p),0);
  act('enroll:121:basic');
  const before=J.wage(s,p);
  for(let i=3;i<=7;i++)month(i);
  const c=E.child(s,p);
  assert.equal(c.progress.book,12);
  assert.equal(c.qualification,'入仕');
  assert(c.score>=85&&c.history.at(-1).text.includes('结业考试'));
  assert.equal(E.bonus(s,p),0,'结业当月不提前涨薪');
  assert.equal(E.deduction(s,p),fee);
  deny('enroll:121:basic');
  month(8);
  assert.equal(J.wage(s,p),before+48);
  assert.equal(E.deduction(s,p),0);
  assert.equal(s.homes,homes);
  assert.equal(l.people.length+120,homes);
}

// 贫户免学费后仍可能无法承担误工。县库余分先抵学费，钱不够时停课、无进度也无费用。
{
  const {s,e,act,deny,month,person}=fixture(),p=person(121);
  p.wage=H.expense(s)+30;p.money=0;s.money=1;
  deny('enroll:121:basic');
  act('policy:free');
  const free=E.quote(s,p,'basic');
  assert.equal(free.cost,free.lost);
  assert(free.reason.includes('家计不足'));
  deny('enroll:121:basic');
  act('policy:aid');
  act('enroll:121:basic');
  const q=E.quote(s,p,'basic');
  assert(q.cost>0&&q.cost<free.cost);
  month(1);
  assert.equal(s.money,0);
  assert.equal(fen(p.money),20-q.cost);
  assert.equal(e.reserve,100-q.aid);
  month(2);month(3);
  assert.equal(e.spent,1);
  assert.equal(e.aid,3*q.aid);
  month(4);
  assert(E.child(s,p).pause.includes('库银不足'));
  assert.equal(E.deduction(s,p),0);
  assert.equal(E.child(s,p).progress.book,6);
  s.money=1;month(5);
  assert.equal(E.child(s,p).pause,'');
  assert.equal(e.spent,2);
  act('policy:normal');
  p.money=0;
  month(6);
  assert(E.child(s,p).pause.includes('家计不足'));
  assert.equal(E.deduction(s,p),0);
}

// 委招只从负担得起的家庭中按家底排序。主动退学不自动补回，暂停招收不清退原班。
{
  const {s,e,l,act,deny,month}=fixture();
  const first=l.people.filter(p=>!E.quote(s,p,'basic').reason)
    .sort((a,b)=>a.money-b.money||a.id-b.id).slice(0,2).map(p=>p.id);
  deny('delegate:basic:extra');
  act('delegate:basic');
  month(1);
  assert.deepEqual(e.schools[0].ids,first);
  act('leave:'+first[0]);
  month(2);
  assert(!E.child(s,first[0]).school);
  assert.equal(e.schools[0].ids.length,3);
  act('delegate:basic');
  const previous=[...e.schools[0].ids];
  month(3);
  assert.deepEqual(e.schools[0].ids,previous);
  assert.equal(E.child(s,first[1]).progress.book,6);
}

// 实体校舍须获得拨款并有可达路径。转校保留同科课业，拆除释放学额，停运可复学。
{
  const {s,e,person,act,deny,build,sync,month,model,ground}=fixture();
  const p=person(121);
  build('school',-7,6);build('academy',-16,12);build('workshop',-2,12);
  const school='school@-7,6',academy='academy@-16,12',workshop='workshop@-2,12';
  deny('enroll:121:'+school);
  assert(!e.schools[1].active);
  s.market.services={byKind:{school:1,academy:1,workshop:1}};
  sync();
  assert(E.quote(s,p,school).distance>0);
  assert(E.quote(s,122,academy).reason.includes('岁'));
  act('enroll:121:'+school);
  deny('enroll:121:basic');
  month(1);
  assert.equal(E.child(s,p).progress.book,3);
  s.market.services.byKind.school=0;
  month(2);
  assert.equal(E.deduction(s,p),0);
  assert.equal(E.child(s,p).progress.book,3);
  s.market.services.byKind.school=1;
  month(3);
  assert.equal(E.child(s,p).progress.book,6);
  build('house',46,36);
  if(p.address!=='46,36')assert(H.act(s,model,ground,'move:121:46:36'));
  sync();
  assert.equal(E.quote(s,p,school).distance,-1);
  month(4);
  assert.equal(E.deduction(s,p),0);
  build('erase',-7,6);
  assert.equal(E.child(s,p).school,'');
  assert(E.child(s,p).history.at(-1).text.includes('已拆'));
  assert(H.act(s,model,ground,'return:121'));
  sync();
  act('enroll:121:'+academy);
  assert.equal(E.quote(s,p,academy).months,2);
  month(5);month(6);
  assert.equal(E.child(s,p).progress.book,12);
  assert.equal(E.child(s,p).qualification,'入仕');
  const apprentice=person(122);
  act('enroll:122:'+workshop);
  month(7);month(8);month(9);
  assert.equal(E.child(s,apprentice).qualification,'工匠');
  assert.equal(E.bonus(s,apprentice),0);
  month(10);
  assert.equal(E.bonus(s,apprentice),34);
  assert.equal(e.graduates,2);
}

// 迁出清理学籍，迁入另登记，跨年年龄更新且不能冒领原户的课业和增收。
{
  const {s,e,person,act,sync,month}=fixture();
  const p=person(121);
  act('enroll:121:basic');
  month(12);
  const age=E.age(s,p);
  month(13);
  assert.equal(E.age(s,p),age+1);
  assert.equal(E.child(s,p).progress.book,4);
  p.money=0;
  s.homes--;sync();
  assert.equal(E.child(s,p),undefined);
  assert.deepEqual(e.schools[0].ids,[]);
  s.homes++;sync();
  assert.equal(E.child(s,s.living.people.at(-1)).progress.book,0);
}

// 实际存档回放。新制度开启前的往月不追加费用，月末学费与官宅租金分项入账。
{
  const ground=()=>null;
  const game=Reign.inaugurate('town','scholar',ground),{s}=game;
  game.advance(30,false);
  assert(!s.education&&!game.act('education','policy:aid'));
  assert(game.act('civic','open'));
  assert(game.act('education','policy:free'));
  assert(game.act('education','enroll:121:basic'));
  assert.equal(game.advance(30,false).ran,30);
  assert.equal(s.education.spent,1);
  assert.equal(s.education.aid,16);
  assert.equal(E.child(s,121).progress.book,2);
  assert.equal(s.ledger.filter(a=>a.label==='学费减免与助学'&&a.delta[0]===-1).length,1);
  const copy=Reign.load(game.file(),ground);
  assert.deepEqual(copy.s,s);
  assert.equal(copy.file(),game.file());
  for(const play of [game,copy])play.advance(150,false);
  assert.deepEqual(copy.s,s);
  assert.equal(E.child(s,121).qualification,'入仕');
}
console.log('通过子弟学额、通学与迁居、转学与停办、误工和助学账、考试入仕与学徒出师、跨年及存档回放。');
