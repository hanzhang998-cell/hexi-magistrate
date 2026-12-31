'use strict';
// 对比同一地形、出身与办事顺序的三个难度。只用游戏政令，不补钱粮或改日期。
const {start,load}=require('../scripts/domain-engine.cjs');
const assert=require('node:assert/strict');
const family=process.argv.includes('--family'),town=family||process.argv.includes('--town'),social=town||process.argv.includes('--society');
const sites={new:{site:1,seed:9351},ruins:{site:0,seed:1731}};
const modes=['gentle','normal','hard'];
const summary=modes.map(()=>({scores:[],grain:Infinity,money:Infinity,passed:0}));
for(const scenario of Object.keys(Reign.stories)){
  for(const origin of Object.keys(Reign.origins)){
    let last;
    for(const [i,mode] of modes.entries()){
      const result=summary[i];
      const g=start(scenario,origin,sites[scenario],mode),s=g.s;
      if(social)assert(g.act('society','open'));
      if(town)assert(g.act('society',family?'town:found':'town:open'));
      if(family)assert(g.act('society','town:family'));
      const allow=ReignDomains.difficulty[mode];
      const baseline=[s.money-allow.money,s.grain-allow.grain,s.privateMoney,s.trust,s.order,s.defense,s.homes];
      if(last)assert.deepEqual(baseline,last);
      last=baseline;
      assert(g.act('office','civil'));
      if(scenario==='drought'){
        for(const id of ['funds','grant','phase'])assert(g.act('water',id),id);
      }
      assert(g.act('water','seal'),[scenario,origin,mode].join('/'));
      if(!s.drought)assert(g.act('watershed','bank'));
      for(let m=0;m<12;m++){
        if(s.water.status==='divide')assert(g.act('water','fair'));
        if(s.petitions[0]?.kind==='cut')assert(g.act('case','report'));
        if(s.watershed.sick)g.act('watershed','clinic');
        assert.equal(g.advance(30,false).ran,30);
        assert(s.money>=0&&s.grain>=0&&s.privateMoney>=0);
        result.money=Math.min(result.money,s.money);
        result.grain=Math.min(result.grain,s.grain);
      }
      if(social){
        assert.equal(s.society.months,12);
        assert.equal(s.society.years.length,1);
        assert(s.society.kin.decisions>0);
        assert(s.society.trade.gap>=0&&s.society.trade.gap<=100);
      }
      if(town){
        const d=s.society.town;
        assert.equal(d.population,d.initial+d.arrivals+d.marriages+d.births+d.guardians-d.departures-d.deaths);
        assert.equal(Object.keys(d.rows).length,s.living.people.length);
        assert.equal(s.society.years[0].urban,d.population);
      }
      assert.equal(s.domains.reports.length,12);
      assert.equal(s.domains.mode,mode);
      if(mode==='gentle')assert.equal(s.domains.loss,0);
      else assert(s.domains.loss>0);
      assert(g.act('career','confirm'));
      result.scores.push(s.review.court);
      result.passed+=Number(s.review.court>=60);
      const copy=load(g.file());
      assert.deepEqual(copy.s,s);
    }
  }
  console.log(Reign.stories[scenario][0],'三档难度、四种出身、首年重放一致');
}
for(const [i,r] of summary.entries()){
  assert.equal(r.scores.length,28);
  console.log(ReignDomains.difficulty[modes[i]].name,r.scores.length,'局首年',Math.min(...r.scores),'至',Math.max(...r.scores),'分，合格',r.passed,'月末最低银粮',r.money,r.grain);
}
