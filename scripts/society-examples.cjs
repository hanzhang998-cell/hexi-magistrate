'use strict';
// 从正常任职政令生成试玩节点，校验读档后才写入标题菜单。
const {start,load}=require('./domain-engine.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.resolve(__dirname,'../docs/simulation/世情存档');
fs.mkdirSync(out,{recursive:true});
const list=[];
function sample(title,hint,scenario,commands,days,check){
  const g=start(scenario);
  for(const id of ['open',...commands])assert(g.act('society',id),id);
  if(scenario==='town'&&days===240){
    // 给承业关留一份治理过的秋收家底，避免与无人受理的罢市关重复。
    for(const [type,id] of [['office','civil'],['water','seal'],['watershed','bank'],['border','supply']])
      assert(g.act(type,id),id);
    while(g.s.day<=days){
      const s=g.s;
      if(s.water.status==='divide')assert(g.act('water','fair'));
      if(s.petitions[0]?.kind==='cut')assert(g.act('case','report'));
      if(s.watershed.sick&&s.watershed.clinicAt<=s.turn)assert(g.act('watershed','clinic'));
      if(s.day%30===1&&s.order<75)g.act('office','patrol');
      if(s.border.front&&s.border.roster.length>=10)g.act('border','quick');
      assert.equal(g.advance(1,false).ran,1);
    }
  }else assert.equal(g.advance(days,false).ran,days);
  check(g.s.society);
  const raw=g.file(),copy=load(raw);
  assert.equal(copy.file(),raw);
  assert.deepEqual(copy.s,g.s);
  list.push({title,hint,game:JSON.parse(raw)});
  fs.writeFileSync(path.join(out,list.length+' · '+title+'.json'),raw);
  console.log(title,Reign.date(g.s.year,g.s.day),g.s.money+' 两',g.s.grain+' 石');
}
sample('柳湾失银','村民呈诉，转运银又短了一笔。可先调解，再查物证、断案、追缴。','corrupt',[],30,
  d=>assert(d.crisis?.level===1&&d.crime));
sample('荐疏待批','罗春的公荐将于本月末复核。查官场往还，或趁复核前撤疏。','town',
  ['court:probe:j6','court:nominate:j6'],28,d=>assert(d.court.pending));
sample('秋日承业','打开家族生计，点最近承业，看地契与家产如何交接。乡里市情里可查佃租和粮价。','town',
  ['kin:match:1','trade:lease','trade:rent:light'],240,d=>assert(d.kin.successions));
sample('罢市将变','柳湾罢市，市粮涨价。尝试拨粮，或拖到民变再派役护仓。','corrupt',[],60,
  d=>assert.equal(d.crisis.level,2));
fs.writeFileSync(path.resolve(__dirname,'../public/reign/society-samples.js'),
  '// 由 npm run samples:society 生成。\nglobalThis.ReignSocietySamples='+JSON.stringify(list,null,2)+';\n');
