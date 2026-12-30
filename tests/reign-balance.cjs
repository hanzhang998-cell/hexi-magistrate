'use strict';

// 长期平衡抽测，单独执行 node tests/reign-balance.cjs。地块取自整局回归验证过的西郊空地。
const assert=require('node:assert/strict');
require('../public/county/build.js');
for(const name of ['water','economy','career','affairs','city','reign'])require('../public/reign/'+name+'.js');
const {Reign:R,ReignWater:W,ReignCareer:C}=globalThis;
const scenarios=Object.keys(R.stories),origins=Object.keys(R.origins);
const strategies=[
  {name:'搁置政务'},
  {name:'只委托主簿',officer:'civil'},
  {name:'主簿与营造',officer:'civil',manage:true},
  {name:'县尉与营造',officer:'marshal',manage:true}
];
const limit=8;
function simulate(story,origin,policy) {
  const game=R.start(story,origin),s=game.s;
  const label=[story,origin,policy.name].join(' / ');
  const act=(module,id)=>assert(game.act(module,id),label+' 无法执行 '+module+' '+id);
  function line(tool,n,x,z,gap) {
    act('build',Array.from({length:n},(_,i)=>game.model.plan(tool,x+gap*i,z)));
  }
  if(policy.officer)act('office',policy.officer);
  if(policy.manage){
    line('house',2,-40,10,4);
    line('farm',3,-46,16,6);
    line('wall',6,-41,14,1);
    line('road',6,-41,12,1);
  }
  for(let i=1;i<=limit;i++){
    if(policy.manage){
      if(s.water.status==='draft'){
        if(s.money<W.quote(s).money){
          // 大灾开局由商会公助和州拨合筹，余银只够分期时先付一半。
          act('water','funds');
          act('water','guild');
          act('water','grant');
          act('water','phase');
        }
        act('water','seal');
      }
      game.advance(112,false);
      act('case',s.rank?'divide':'report');
    }
    game.advance(360,false);
    act('career','confirm');
    assert.equal(s.career.years.length,i,label);
    assert(s.money>=0 && s.grain>=0 && s.privateMoney>=0,label+' 钱粮透支');
    const stage=s.review.stage;
    if(stage==='invite') {
      assert(s.rank===C.capital.rank&&s.homes>=C.capital.homes&&s.output>=C.capital.output,label);
      act('career','capital');
    }
    if(stage==='dismissed') {
      assert.equal(s.fails,3,label);
      act('career','leave');
    }
    if(s.ending||i===limit)break;
    act('career','next');
  }
  return {label,years:s.career.years.length,first:s.career.years[0].court,outcome:s.ending||'held'};
}

function range(numbers){
  const min=Math.min(...numbers),max=Math.max(...numbers);
  return min===max?String(min):min+'–'+max;
}

let total=0;
for (const policy of strategies) {
  const results=scenarios.flatMap(story=>origins.map(origin=>simulate(story,origin,policy)));
  total+=results.length;
  const outcomes=[];
  for(const [id,name] of [['dismissed','撤职'],['capital','入京'],['held','仍在任']]){
    const group=results.filter(r=>r.outcome===id);
    if(group.length)outcomes.push(group.length+' 局'+name+'（'+range(group.map(r=>r.years))+' 年）');
  }
  console.log(policy.name+'，首考 '+range(results.map(r=>r.first))+' 分，'+outcomes.join('、')+'。');
  // 允许继续校准具体分数和年份，锁住不作为有代价、稳定经营能走完全局这两条底线。
  for(const r of results){
    if(!policy.officer)assert.equal(r.outcome,'dismissed',r.label);
    if(policy.manage)assert.equal(r.outcome,'capital',r.label);
  }
}
assert.equal(total,112);
console.log('共 '+total+' 局，年数按实际游玩年计算，含大灾之年的上任当年。');
