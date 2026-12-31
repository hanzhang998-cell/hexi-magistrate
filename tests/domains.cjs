'use strict';
const {start,load,terrain}=require('../scripts/domain-engine.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
require('../public/reign/domain-samples.js');
const actions=(g,t,...ids)=>ids.forEach(id=>assert(g.act(t,id),String(id)));
const step=(g,n)=>assert.equal(g.advance(n,false).ran,n);
const saves=fs.readdirSync('docs/domains/六曹存档');
assert.equal(saves.length,6);
assert.equal(ReignDomainSamples.length,6);
for(const sample of ReignDomainSamples){
  const raw=fs.readFileSync('docs/domains/六曹存档/'+saves.find(n=>n.endsWith(sample.title+'.json')),'utf8');
  assert.equal(JSON.stringify(sample.game),raw);
  const g=load(raw),s=g.s;
  assert.equal(g.file(),raw);
  if(s.day===11){
    assert.equal(s.industry.transit[0].kind,'ship');
    actions(g,'justice','inspect:2','judge:2','recover:2');
    assert(!g.act('justice','recover:2'));
    step(g,7);assert.equal(s.industry.transit.length,0);
  }else if(s.day===13){
    actions(g,'border','verify','manual','front');
    const locked=load(g.file()),prev=locked.file();
    for(const id of [['water','seal'],['domains','focus:guard'],['justice','inspect:2'],['office','patrol'],['villages','hire:2'],['industry','order:hay'],['regions','report:guzang']]){
      assert(!locked.act(...id));
    }
    assert.equal(locked.advance(200,false).ran,0);assert.equal(locked.file(),prev);
    actions(locked,'border','flank','hold');step(locked,3);
    assert.equal(locked.s.border.battles,1);
    assert.deepEqual(load(locked.file()).s,locked.s);
  }else if(s.day===124){
    assert.equal(s.watershed.flood,8);actions(g,'watershed','aid:bridge');
    assert.equal(g.act('watershed','return'),false);
    step(g,22);actions(g,'watershed','return');assert(!s.watershed.sheltered);
  }else if(s.day===172){
    const patients=s.watershed.sick;actions(g,'watershed','clinic');assert(s.watershed.sick<patients);
  }else if(s.day===215){
    actions(g,'justice','witness:1','reject:1','inspect:1','reopen:1','judge:1');
    assert.equal(s.justice.cases[0].status,'guilty');
  }else{
    assert.equal(s.day,357);
    step(g,4);actions(g,'career','confirm');
    assert.equal(s.rank,1);
    const past=g.file();
    actions(g,'career','next');step(g,1);
    assert.equal(s.watershed.weather,'dry');assert.equal(s.regions.position,1);
    assert.equal(ReignHistory.at(g,1,terrain.kind).file(),past);
  }
  assert.deepEqual(load(g.file()).s,g.s);
}
for(const [k,money,grain,day] of [['gentle',1580,1020,44],['normal',1280,860,52],['hard',1100,750,59]]){
  const g=start('town','scholar',null,k);
  assert.equal(g.s.money,money);assert.equal(g.s.grain,grain);
  const before=g.file();
  assert(!g.act('domains','open:gentle'));
  assert(!g.act(['domains'],'open:normal'));assert(!g.act('domains','focus:constructor'));
  assert.equal(g.file(),before);
  step(g,day-1);assert.equal(ReignDomains.warning(g.s)[0],64);
  assert(g.advance(10,true).paused);assert.equal(g.s.day,day+1);
  step(g,64-day);assert.equal(g.s.watershed.weather,'sand');
  assert.equal(g.s.domains.loss,ReignDomains.difficulty[k].loss);
  assert.deepEqual(load(g.file()).s,g.s);
}
for(const era of ['start','inaugurate','govern']){
  const g=Reign[era]('town','scholar',terrain.kind);
  step(g,49);
  const prev=g.file(),s=g.s;
  assert(!s.domains);assert(!g.act('domains','open:gentle'));assert.equal(g.file(),prev);
  const amounts=[s.money,s.grain,s.privateMoney,s.homes,s.year,s.day];
  actions(g,'domains','open:normal');
  assert.deepEqual([s.money,s.grain,s.privateMoney,s.homes,s.year,s.day],amounts);
  assert.deepEqual(JSON.parse(g.file()).journal.slice(0,-1),JSON.parse(prev).journal);
  step(g,30);
  assert.equal(s.regions.days,30);assert.deepEqual(load(g.file()).s,s);
}
console.log('六份任职进度可逐字重放。三档难度、指挥封锁、四季、升职与三代旧档接续通过。');
