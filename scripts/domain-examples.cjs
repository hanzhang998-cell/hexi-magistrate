// 单局按时序演进。六个节点均来自政令队列，保留同一批人和建筑。
'use strict';
const {start,load}=require('./domain-engine.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const g=start(),s=g.s;
const issue=(type,...values)=>{for(const id of values)assert(g.act(type,id),[s.year,s.day,type,JSON.stringify(id)].join(' '))};
const tick=n=>assert.equal(g.advance(n,false).ran,n);
const samples=[],out=path.resolve(__dirname,'../docs/domains/六曹存档');
fs.mkdirSync(out,{recursive:true});
function save(title,hint,view){
  const data=g.file(),copy=load(data);
  assert.equal(copy.file(),data);
  assert.deepEqual(copy.s,s);assert.deepEqual(copy.model.items(),g.model.items());
  console.log(title,Reign.date(s.year,s.day),s.money+' 两',s.grain+' 石',s.homes+' 户',s.watershed.weather,s.industry.transit.map(r=>r.good),s.border.battles+' 战');
  samples.push({title,hint,view,game:JSON.parse(data)});
  fs.writeFileSync(path.join(out,'一二三四五六'[samples.length-1]+' · '+title+'.json'),data);
}
issue('office','civil');
issue('water','seal');
issue('villages','study:1','hire:1');
issue('industry','order:wheat');
issue('justice','hire:3','delegate:full','draft:patrol','discuss','seal');
issue('regions','report:linze','aid:linze');
tick(2);issue('industry','order:flour');tick(3);issue('industry','order:meal');tick(3);
issue('industry','ship:meal');tick(2);
save('春日行商','查发往外埠的面食，翻阅巡防令的经办票据。',['东市',4,6,24,-.42,.78]);
issue('border','recruit','supply','scout');tick(2);
save('河谷点兵','斥候已回营。亲自下三道军令，或请将领代办。',['西营',-17,-10,18,.21,.76]);
issue('border','verify','quick');
while(s.day<=123){
  if(s.water.status==='divide')issue('water','fair');
  if(s.petitions[0]?.kind==='cut')issue('case','report');
  tick(1);
}
assert(s.watershed.flood);
save('桥头汛急','查东岸受灾户，调粮赈济，水退后安置返乡。',['桥头东岸',53,10,30,-.33,.88]);
tick(22);
issue('watershed','return');
tick(26);
assert(s.watershed.sick);
save('夏日巡诊','到水土灾荒派医巡诊，去村落查看病户家计。',['桥头村',49,-12,27,-.53,.7]);
issue('watershed','clinic');tick(3);
if(s.watershed.sick)issue('watershed','clinic');
tick(40);
save('秋审旧案','到官署司法翻阅第 1 案，核对口供与旧契。',['河西县衙',-8,-9,17,.35,.76]);
issue('justice','witness:1','reject:1','inspect:1','reopen:1','judge:1');
tick(357-s.day);
save('岁暮述职','距年考还剩四天，可看月报、核账并开印迎新。',['南门长街',0,19.5,18,.54,.61]);
fs.writeFileSync(path.resolve(__dirname,'../public/reign/domain-samples.js'),'// 由 scripts/domain-examples.cjs 生成。\nglobalThis.ReignDomainSamples='+JSON.stringify(samples)+';\n');
