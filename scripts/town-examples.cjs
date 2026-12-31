'use strict';
// 城镇试玩沿用开册命令，四份旧世情档继续按原规则校验。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {start,load}=require('./domain-engine.cjs');
const out=path.resolve(__dirname,'../docs/simulation/城镇存档');
fs.mkdirSync(out,{recursive:true});
const list=[];
let g=start(),s=g.s;
const issue=(type,id)=>assert(g.act(type,id),type+' '+id);
function save(title,hint,house){
  const data=g.file(),copy=load(data);
  assert.deepEqual(copy.s,s);
  assert.equal(copy.file(),data);
  list.push({title,hint,house,game:JSON.parse(data)});
  fs.writeFileSync(path.join(out,list.length+' · '+title+'.json'),data);
  console.log(title,Reign.date(s.year,s.day),'第',house,'户',s.society.town.population,'人');
}
issue('society','open');issue('society','town:open');
const t=s.society.town;
assert(SocietyTownKin.proposal(s,121)?.name);
save('老坊迎亲','第 121 户长子女已可议婚。登记婚书，或为子弟择校，月末再查街坊的工学打算。',121);
issue('society','town:match:121');issue('society','town:policy:study');
issue('office','civil');issue('water','seal');issue('watershed','bank');
issue('border','supply');
while(s.day<=210){
  if(s.water.status==='divide')issue('water','fair');
  if(s.petitions[0]?.kind==='cut')issue('case','report');
  if(s.watershed.sick&&s.watershed.clinicAt<=s.turn)issue('watershed','clinic');
  if(s.day%30===1&&s.order<75)g.act('office','patrol');
  if(s.border.front&&s.border.roster.length>=10)g.act('border','quick');
  assert.equal(g.advance(1,false).ran,1);
}
assert(t.rows[122]?.inheritance.length);
assert(t.choices.total.book);
save('曹家接业','第 122 户已交割。对照新户主、雇契和课籍，再筛选正在求学的街坊。',122);
// 保持前两份试局的原命令，并从同一户提供两种新玩法。
g=start();s=g.s;
issue('society','open');issue('society','town:found');issue('society','town:family');
save('马家分业','正月初一。为冯启信、马清宁分别找工，给马怀秋和马清荷各报一份课。',121);
issue('employment','find:121.2');
issue('employment','find:121.3');
issue('society','town:aim:121:study');
issue('society','town:policy:study');
assert.equal(g.advance(30,false).ran,30);
assert.equal(ReignEducation.members(s,121).filter(c=>c.school).length,2);
assert(ReignEmployment.members(s,121).filter(w=>ReignEmployment.job(s,w)).length>=2);
save('同窗共读','二月初一。马家已为两个孩子选好蒙塾，查家议与修课预算，过一个月看两份进度。',121);
fs.writeFileSync(path.resolve(__dirname,'../public/reign/town-samples.js'),
  '// 由 npm run samples:town 生成。\nglobalThis.ReignTownSamples='+JSON.stringify(list,null,2)+';\n');
