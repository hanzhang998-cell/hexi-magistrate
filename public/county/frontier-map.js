// 始建聚落的地籍由同一组场地参数确定。旧县境、村田和驿道仍取自郊野图。
(function(root){
  'use strict';
  const rings={inner:{x:13,z:11},outer:{x:23,z:19}};
  const sites=[
    {name:'河湾',desc:'旧河汊留下数处野塘，胡杨沿岸而生，宜顺着水岸铺街。'},
    {name:'胡杨林',desc:'树丛深浅相间，林间留有空地，拓路时可择树清理。'},
    {name:'砾原',desc:'戈壁石滩环绕旧址，水塘稀少，清石后可连片营造。'}
  ];
  const mark=(kind,x,z,w,d,label)=>({kind,x,z,w,d,label,front:true});

  function walls(ring,stage){
    if(!ring||!stage)return [];
    const {x,z}=rings[ring];
    const result=[];
    const name=['','木栅','夯土墙','包砖城墙'][stage];
    function add(kind,cx,cz,w,d,label,rotation){
      result.push({...mark(kind,cx,cz,w,d,label),stage,rotation});
    }
    for(const side of [-1,1]){
      add('gate',0,z*side,5,1,side<0?'北门':'南门',side<0?2:0);
      add('gate',x*side,0,1,5,side<0?'西门':'东门',side<0?3:1);
      // 门洞占五格。四个转角只归横墙，避免重叠计价和占地。
      for(const half of [-1,1]){
        add('wall',half*(x+3)/2,side*z,x-2,1,name,0);
        add('wall',side*x,half*(z+2)/2,1,z-3,name,1);
      }
    }
    return result;
  }

  // 地块尺寸已经包含旋转。按闭区间整数格登记，门闸在轴路上优先。
  function index(marks){
    const cells=new Map();
    for(const p of marks){
      const left=p.x-(p.w-1)/2,top=p.z-(p.d-1)/2;
      for(let z=top;z<top+p.d;z++)for(let x=left;x<left+p.w;x++){
        const key=z*49+x;
        if(cells.get(key)?.kind!=='gate')cells.set(key,p);
      }
    }
    return (x,z)=>Number.isInteger(x)&&Number.isInteger(z)&&Math.abs(x)<=24&&Math.abs(z)<=20?cells.get(z*49+x):undefined;
  }

  function marks(f){
    let state=Math.imul(f.seed,0x9e3779b1)^Math.imul(f.site+1,0x85ebca6b);
    function integer(low,high){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      return low+Math.floor((state/4294967296)*(high-low+1));
    }
    function shuffle(items){
      for(let i=items.length-1;i>0;i--){
        const j=integer(0,i);
        [items[i],items[j]]=[items[j],items[i]];
      }
      return items;
    }

    const entries=[],used=new Set();
    let nextId=1;
    function place(kind,x,z,w,d,label,rotation=0){
      const left=x-(w-1)/2,top=z-(d-1)/2;
      for(let j=top;j<top+d;j++)for(let i=left;i<left+w;i++){
        if(used.has(j*49+i))return false;
      }
      for(let j=top;j<top+d;j++)for(let i=left;i<left+w;i++)used.add(j*49+i);
      const p=mark(kind,x,z,w,d,label);
      if(kind==='ruin'||kind==='tree'||kind==='rock')p.id=nextId++;
      if(['yamen','stall','hut','tent','ruin','well'].includes(kind))p.rotation=rotation;
      entries.push(p);
      return true;
    }

    place('road',0,0,49,3,'东西驿道');
    for(const side of [-1,1])place('road',0,11*side,3,19,'南北驿道');

    // 以十字街为界，里正院、集市和帐户各占一坊，余下一坊完整留给玩家。
    const quarters=shuffle([[-1,-1],[1,-1],[-1,1],[1,1]]);
    const labels={hut:'土坯草房',yamen:'里正草堂',well:'汲水井',stall:'布篷小摊',tent:'旧毡帐',ruin:'断壁残垣'};
    function home([sx,sz],kind,u,v){
      return place(kind,sx*u,sz*v,kind==='yamen'?5:3,3,labels[kind],sz>0?2:0);
    }
    function lane([sx,sz],v,width){
      place('road',sx*(width+3)/2,sz*v,width,1,'聚落土巷');
    }
    const [office,market,camp]=quarters;
    const left=integer(0,1);
    home(office,'yamen',left?4:9,3);
    home(office,'well',left?10:4,3);
    const alley=integer(5,6);
    lane(office,alley,9);
    home(office,'hut',integer(3,4),alley+2);
    home(office,'ruin',integer(8,10),alley+2);

    const positions=shuffle([3,7,11]);
    home(market,'stall',positions[0],3);
    home(market,'hut',positions[1],3);
    if(integer(0,1))home(market,'hut',positions[2],3);
    if(integer(0,1)){
      lane(market,6,9);
      home(market,'tent',integer(3,4),8);
      home(market,'hut',integer(8,10),8);
    }
    home(camp,'tent',integer(3,5),3);
    home(camp,'hut',integer(9,11),3);
    if(integer(0,1)){
      lane(camp,7,5);
      home(camp,'tent',3,9);
    }

    // 每个地块在两圈防线之间留出一格净空。植被和乱石按簇分布，避开街道和宅基地。
    const belts=shuffle(quarters.slice());
    const plots=[];
    for(const [sx,sz] of belts){
      plots.push([sx*7,sz*15],[sx*18,sz*15]);
      if(sx!==belts[0][0]||sz!==belts[0][1])plots.push([sx*18,sz*6]);
    }
    shuffle(plots);
    const ponds=f.site===0?integer(2,3):f.site===1?1:0;
    for(let i=0;i<ponds;i++){
      const [x,z]=plots[i];
      place('pond',x+integer(-1,1),z+integer(-1,1),i===0&&f.site===0?7:5,integer(0,1)?3:5,'野塘');
    }
    const ruins=integer(2,4)+(f.site===2?1:0);
    for(let i=0;i<ruins;i++){
      const [x,z]=plots[ponds+i];
      place('ruin',x+integer(-2,2),z+integer(-1,1),3,3,labels.ruin,integer(0,1)*2);
    }
    function scatter(kind,[x,z],count,dx=4,dz=3){
      const label=kind==='rock'?'大砾石':'胡杨';
      for(let attempts=0;count>0&&attempts<60;attempts++){
        if(place(kind,x+integer(-dx,dx),z+integer(-dz,dz),1,1,label))count--;
      }
    }
    for(let i=0;i<plots.length;i++){
      if(i<ponds)scatter('tree',plots[i],integer(4,7));
      if(f.site===1&&i%2===0)scatter('tree',plots[i],integer(5,8));
      if(f.site===2&&i%2===0)scatter('rock',plots[i],integer(4,7));
      if(i%3===1)scatter('tree',plots[i],integer(1,3));
      if(i%3===2)scatter('rock',plots[i],integer(1,3));
    }
    for(const [sx,sz] of [office,market,camp]){
      scatter('tree',[sx*7,sz*8],f.site===2?1:integer(2,4),5,2);
    }
    // 清理只隐去原编号，不改变后续抽样或下一件地物的编号。
    const cleared=new Set(f.cleared);
    return entries.filter(p=>!p.id||!cleared.has(p.id)).concat(walls(f.ring,f.stage));
  }

  root.FrontierMap={marks,index,walls,rings,sites};
})(globalThis);
