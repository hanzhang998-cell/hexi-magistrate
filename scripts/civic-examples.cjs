// node scripts/civic-examples.cjs · 由既有街坊任职档续任，检查地契、雇契、学籍后生成 PC 试局。
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../public/county/build.js');
require('../public/county/frontier-map.js');
for(const name of ['water','economy','career','affairs','city','frontier','households','private-works',
  'borough','tenure','employment','education','civic','reign'])require('../public/reign/'+name+'.js');
const terrain=require('./city-terrain.cjs')();
const out=path.resolve(__dirname,'../docs/civic/民生存档');
const trials=[];
const E=ReignEducation;
function issue(g,subject,...orders){
  for(const id of orders)assert(g.act(subject,id),[Reign.date(g.s.year,g.s.day),subject,JSON.stringify(id)].join(' '));
}
function open(name){
  const file=fs.readFileSync(path.resolve(__dirname,'../docs/households/街坊存档/'+name+'.json'),'utf8');
  const game=Reign.load(file,terrain.kind);
  assert.equal(game.file(),file);
  assert(game.s.living&&!game.s.tenure);
  issue(game,'civic','open');
  const next=JSON.parse(game.file()),old=JSON.parse(file);
  assert.deepEqual(next.journal,[...old.journal,[old.ticks,'civic','open']]);
  return game;
}
function build(g,tool,x,z,method='fair'){
  const proposal={...g.model.plan(tool,x,z),method};
  const q=g.quote([proposal]);
  assert(q?.land.ok&&q.money<=g.s.money,[tool,x,z,q?.land.reason||proposal.reason].join(' '));
  issue(g,'build',[proposal]);
}
function reach(g,day){
  const n=day-g.s.day;
  assert(n>0&&g.advance(n,false).ran===n);
  assert(!g.s.ending&&!g.s.review&&g.s.money>0&&g.s.grain>0);
}
function save(g,title,hint,view,check){
  const {s}=g,file=g.file(),restored=Reign.load(file,terrain.kind);
  assert.deepEqual(restored.s,s);
  assert.deepEqual(restored.model.items(),g.model.items());
  assert.equal(restored.file(),file);
  assert(!s.petitions.length&&s.employment.employed>0);
  assert.equal(s.homes,s.living.people.length+s.families.length);
  assert.equal(s.education.spent*100,s.education.aid+s.education.reserve);
  // 实际执行交接给玩家的下一步，只动读回副本。
  check(restored);
  trials.push({title,hint,view,game:JSON.parse(file)});
  console.log(title,Reign.date(s.year,s.day),s.money+' 两',s.grain+' 石',s.employment.employed+' 户在岗',
    '补偿 '+s.tenure.paid+' 两','学成 '+s.education.graduates+' 人');
}

// 西北坊，原有宅院、旧井、民营商宅保持原状。先留出安玉义名下的两格民田供议价。
const west=open('二 · 街坊渐盛');
save(west,'西坊议地','按 L 查西 9 北 8 的田契，试试按价补偿与换地。',
  ['西北新坊',-7,-4,15,.38,.82],g=>{
    for(const x of [-9,-11])assert.equal(ReignTenure.cell(g.s,x,-8).kind,'family');
    issue(g,'land','fair:-9:-8:1','swap:-11:-8:1');
    assert.equal(g.s.tenure.receipts.length,2);
    issue(g,'education','enroll:121:basic');
    reach(g,151);
    assert.equal(E.child(g.s,121).progress.book,2);
  });

// 同一局从井北开工。工坊偿付田户，乡学给商会另拨替地。月底拨过运维款才招生。
build(west,'workshop',-9,-9);
build(west,'tree',-20,-2);
build(west,'tree',-14,-2);
build(west,'school',-17,-4,'swap');
reach(west,151);
issue(west,'education','policy:aid','enroll:151:workshop@-9,-9','enroll:407:school@-17,-4','enroll:404:school@-17,-4');
reach(west,157);
issue(west,'case','escort');
reach(west,181);
issue(west,'education','enroll:201:workshop@-9,-9');
reach(west,205);
issue(west,'case','fort');
reach(west,255);
issue(west,'case','remit');
reach(west,267);
assert(west.s.tenure.receipts.some(v=>v.id===70&&v.amount>0));
assert(west.s.tenure.history.some(v=>v.swap));
assert.equal(E.child(west.s,151).qualification,'工匠');
assert.equal(E.child(west.s,201).progress.craft,8);
assert.equal(E.child(west.s,407).progress.book,9);
save(west,'学徒出师','查第 151 户的工钱，再过四日看第 201 户出师。',
  ['西坊乡学',-12,-5,16,.31,.84],g=>{
    reach(g,271);
    for(const [id,title] of [[201,'工匠'],[404,'文书'],[407,'入仕']])assert.equal(E.child(g.s,id).qualification,title);
  });

// 七年旧城另从立籍后续接。府前修路，商街留荫。第 121 户在州学受雇，子弟也在此就读。
const city=open('三 · 河湾旧城立籍');
issue(city,'land','swap:-11:-8:1','talk:-15:-5:1');
build(city,'road',-11,-8);
build(city,'tree',-15,-5);
issue(city,'employment','hire:121:-19:-14');
issue(city,'education','policy:free','enroll:121:academy@-19,-14','enroll:181:academy@-19,-14',
  'enroll:301:academy@-19,-14','enroll:664:guild@-19,-5','enroll:127:school@5,-15');
reach(city,301);
const graduate=E.child(city.s,121);
assert.equal(graduate.qualification,'入仕');
assert.equal(E.child(city.s,301).qualification,'文书');
assert.equal(E.child(city.s,664).qualification,'工匠');
assert(city.s.education.schools.every(v=>v.active));
assert.equal(city.s.employment.workers[121].site,'-19,-14');
save(city,'州学选才','查第 121 户的雇契和学籍，看'+graduate.name+'如何考中入仕。',
  ['河湾州学',-15,-12,17,.36,.78],g=>{
    const p=g.s.living.people.find(v=>v.id===121);
    assert.equal(ReignEmployment.detail(g.s,p).education,48);
    reach(g,331);
    assert(E.child(g.s,127).qualification);
  });

function write(target,text){
  if(!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==text)fs.writeFileSync(target,text);
}
fs.mkdirSync(out,{recursive:true});
for(const [i,{title,game}] of trials.entries())write(path.join(out,'一二三'[i]+' · '+title+'.json'),JSON.stringify(game));
write(path.resolve(__dirname,'../public/reign/civic-samples.js'),
  '// 由 scripts/civic-examples.cjs 生成，与随包民生存档相同。\nconst ReignCivicSamples='+JSON.stringify(trials)+';\n');
