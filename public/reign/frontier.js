// 开荒局的县城。存档只保存初勘的地势、图号和玩家政令，重放按日复原城防。
(function(root){
  'use strict';
  const levels=['无城垣','木栅寨','夯土城','包砖城'];
  const rings={inner:'内寨',outer:'外郭'};
  const supply={
    ruin:{title:'清理残垣',wage:5,wood:3,stone:4},
    rock:{title:'开采砾石',wage:2,wood:0,stone:4},
    tree:{title:'采伐胡杨',wage:3,wood:4,stone:0}
  };
  // 工钱，木材，石料，日数，守备加成。不同周长对应不同工程量。
  const rates={
    inner:[null,[36,8,0,5,6],[72,4,15,10,14],[126,6,26,16,23]],
    outer:[null,[54,16,0,8,9],[110,8,24,15,20],[198,10,40,24,32]]
  };
  const starts=scenario=>['ruins','new'].includes(scenario);
  function init(scenario,selection){
    const {site,seed}=selection||{};
    if(!starts(scenario)||!Number.isInteger(site)||site<0||site>=FrontierMap.sites.length||
       !Number.isInteger(seed)||seed<1||seed>9999)throw Error('开荒图号无效');
    return {site,seed,stage:0,ring:null,cleared:[],wood:0,stone:0,project:null};
  }
  // 独立于屏幕上的地图，读档验证和历年回看不会改动在玩的地籍。
  function ground(f,base){
    const outside=base.wild||base;
    let at,key;
    return (x,z)=>{
      const next=f.stage+':'+f.cleared.length;
      if(key!==next){key=next;at=FrontierMap.index(FrontierMap.marks(f))}
      return at(x,z)?.kind||outside(x,z);
    };
  }
  const bonus=f=>f?.plan&&root.ReignPlan?root.ReignPlan.defenseBonus(f):f?.stage?rates[f.ring][f.stage][4]:0;
  function touches(p,ring){
    const {x,z}=FrontierMap.rings[ring],u=Math.abs(p.x),v=Math.abs(p.z);
    const a=(p.w-1)/2,b=(p.d-1)/2;
    return u-a<=x&&v-b<=z&&(u+a>=x||v+b>=z);
  }
  function limits(f,tool){
    if((tool==='wall'||tool==='gate')&&f.stage<2)return '先在「城防」修成夯土城';
    return '';
  }
  function land(f,p){
    if(f.project&&touches(p,f.project.ring))return '与在建城防冲突，请避开朱色施工线';
    return '';
  }
  // 按占地边格计算距离，不按建筑中心。只计原生林木，不能反复栽树换容量。
  const hints={house:'两格内保留两株原生胡杨，可多容 2 户。',farm:'两格内有野塘可额外增产，最多计 5 田。'};
  function nearby(marks,p){
    if(p.tool!=='house'&&p.tool!=='farm')return false;
    const kind=p.tool==='house'?'tree':'pond';
    let need=kind==='tree'?2:1;
    for(const m of marks){
      if(m.kind!==kind||Math.abs(m.x-p.x)>(m.w+p.w-2)/2+2||
         Math.abs(m.z-p.z)>(m.d+p.d-2)/2+2)continue;
      need--;
      if(need===0)return true;
    }
    return false;
  }
  function note(marks,p,fields=0){
    if(!nearby(marks,p))return '';
    if(p.tool==='house')return '林荫宅 · 增容 2 户';
    return fields>=5?'临水田 · 已有 5 田增产，本次按普通田计':'临水田 · 增产（限 5 田）';
  }
  // 开工即拨料。以后各期都选外郭，才会用到这份上限。
  function remaining(f){
    const from=(f.project?.stage??f.stage)+1;
    let wood=0,stone=0;
    for(const [,w,s] of rates.outer.slice(from)){wood+=w;stone+=s}
    return {wood,stone};
  }
  function count(marks,items){
    let shade=0,fields=0;
    for(const p of items)if(nearby(marks,p)){
      if(p.tool==='house')shade++;
      else fields++;
    }
    return {shade,fields};
  }
  function recount(f,model){Object.assign(f,count(FrontierMap.marks(f),model.items()))}
  function salvage(marks,ids){
    if(!ids.length||ids.length>marks.length)return null;
    const selected=new Set(ids);
    if(selected.size!==ids.length)return null;
    const found=marks.filter(m=>selected.has(m.id)&&supply[m.kind]);
    if(found.length!==ids.length)return null;
    const title=found.length===1?supply[found[0].kind].title:'清理 '+found.length+' 处';
    const q={title,wage:0,wood:0,stone:0,area:0};
    for(const m of found){
      const item=supply[m.kind];
      q.wage+=item.wage;q.wood+=item.wood;q.stone+=item.stone;q.area+=m.w*m.d;
    }
    return q;
  }
  function quote(s,model,ring){
    const f=s.frontier,stage=f.stage+1;
    if(!Object.hasOwn(rings,ring)||stage>3||f.ring==='outer'&&ring==='inner')return null;
    const [wage,wood,stone,days,power]=rates[ring][stage];
    const buyWood=Math.max(0,wood-f.wood),buyStone=Math.max(0,stone-f.stone);
    const cost=wage+3*buyWood+2*buyStone;
    const blocked=model.items().filter(p=>touches(p,ring));
    const missing=[];
    if(f.project)missing.push('已有城防工程在建');
    if(stage===2&&s.buildings.road<3)missing.push('自建石路 '+s.buildings.road+'/3 段');
    if(stage===3&&s.city.tier<1)missing.push('城界须扩至县城');
    if(blocked.length)missing.push('沿线有 '+blocked.length+' 处自建地物');
    if(cost>s.money)missing.push('尚缺 '+(cost-s.money)+' 两');
    return {stage,ring,wage,wood,stone,buyWood,buyStone,cost,days,power,blocked,missing,id:ring+':'+stage};
  }
  function act(s,model,id,log){
    const f=s.frontier;
    if(!f||typeof id!=='string'||s.review||s.ending)return false;
    if(id.startsWith('clear:')){
      if(id.length>600||!/^clear:[1-9]\d*(,[1-9]\d*)*$/.test(id))return false;
      const ids=id.slice(6).split(',').map(Number);
      const q=salvage(FrontierMap.marks(f),ids);
      if(!q||s.money<q.wage)return false;
      s.money-=q.wage;f.wood+=q.wood;f.stone+=q.stone;
      f.cleared.push(...ids);
      log(q.title+' · 支银 '+q.wage+' 两，得木材 '+q.wood+'、石料 '+q.stone+'，原地可建。');
      return q.title;
    }
    const q=quote(s,model,id.split(':')[0]);
    if(!q||q.id!==id||q.missing.length)return false;
    f.wood-=q.wood-q.buyWood;f.stone-=q.stone-q.buyStone;
    s.money-=q.cost;
    f.project={ring:q.ring,stage:q.stage,days:q.days,finish:s.turn+q.days-1};
    const title=rings[q.ring]+' · '+levels[q.stage];
    log(title+'开工，支银 '+q.cost+' 两，工期 '+q.days+' 日。');
    return title;
  }
  function daily(s,log){
    const f=s.frontier,p=f?.project;
    if(!p||s.turn<p.finish)return false;
    f.stage=p.stage;f.ring=p.ring;f.project=null;
    log(rings[f.ring]+' · '+levels[f.stage]+'落成，守备加成 '+bonus(f)+'，四门通行。');
    return true;
  }
  root.ReignFrontier={init,starts,levels,rings,supply,ground,bonus,limits,land,quote,act,daily,touches,hints,nearby,note,count,recount,salvage,remaining};
})(globalThis);
