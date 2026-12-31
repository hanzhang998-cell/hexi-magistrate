'use strict';
// 用正式任职与自由营造各自的读档入口校验同一座城。重建不会触碰旧版样本。
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const {start,load,terrain}=require('./domain-engine.cjs');
const {valid}=require('../desktop/files.cjs');
const scope=vm.createContext({CountyBuild,CountyMap,localStorage:{getItem(){return null},setItem(){}}});
vm.runInContext(fs.readFileSync(require.resolve('../public/county/world.js'),'utf8'),scope);
const destination=path.resolve(__dirname,'../docs/ink');
const forms=new Set(), samples=[];
function output(folder,name,file){
  fs.mkdirSync(path.join(destination,folder),{recursive:true});
  fs.writeFileSync(path.join(destination,folder,name+'.json'),file);
}
for(const [biome,label,size] of [
  ['foothill','山麓','standard'],['valley','河谷','standard'],['oasis','绿洲','compact'],
  ['gobi','戈壁','vast'],['steppe','草原','vast'],['frontier','边塞','compact']
]){
  const cfg={biome,size,seed:1731,walled:true,ink:true};
  for(const walled of [true,false]){
    const map={...cfg,walled};
    if(!walled && forms.has(CountyMap.generate(map).formName))map.seed=CountyMap.nextInkSeed(map);
    const g=start('town','scholar',{mapVersion:3,...map});
    for(const id of ['open','town:found','town:family'])assert(g.act('society',id));
    const file=g.file(),form=g.s.mapLayout.formName;
    assert(valid(file));
    assert.equal(load(file).file(),file);
    const plan=JSON.stringify({version:3,map,zones:{},buildings:[]});
    const work=scope.countyWorks(terrain);
    assert(work.load(plan));
    assert.equal(work.file(),plan);
    assert.equal(terrain.countyMap.formName,form);
    forms.add(form);
    samples.push(g.s.mapLayout);
    const name=String(forms.size).padStart(2,'0')+'-'+label+form+'-'+(walled?'初立城郭':'无墙荒聚')+'-'+map.seed;
    output('任职试局',name,file);
    output('自由营造',name+'-营造图',plan);
    console.log(name,size);
  }
}
assert.equal(forms.size,12);

// 只画县城附近的实测占地，让读者同时比较十二张图的巷道和出口。
const chart=['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1135" viewBox="0 0 1440 1135" font-family="Noto Serif CJK SC, Songti SC, serif">',
  '<rect width="100%" height="100%" fill="#f5e9cf"/><g fill="#35392f">',
  '<text x="34" y="52" font-size="32" font-weight="bold">河西守令　·　十二街形</text>',
  '<text x="1402" y="50" font-size="19" text-anchor="end">青灰为街巷　赭色为城垣　朱红为县署与城门　上北下南</text></g>'];
const fills={road:'#4f7472',wall:'#996140',gate:'#ac3926',yamen:'#ac3926',tree:'#9e9c5e',river:'#85b6b4',
  pond:'#85b6b4',canal:'#85b6b4',well:'#85b6b4',field:'#dbbf78',pasture:'#c0c89e',rock:'#b0a18d',ruin:'#c1a288'};
for(const [i,l] of samples.entries()){
  const cfg=l.config,n=String(i+1).padStart(2,'0');
  const title=n+'  '+l.biome.name+' · '+l.formName;
  const spec=({compact:'紧凑',standard:'标准',vast:'广袤'})[cfg.size]+'　'+(cfg.walled?'初立城郭':'无墙荒聚')+'　图号 '+cfg.seed;
  chart.push('<g transform="translate('+(32+348*(i%4))+','+(82+345*Math.floor(i/4))+')">',
    '<text x="162" y="20" text-anchor="middle" fill="#583d2f" font-size="21" font-weight="bold">'+title+'</text>',
    '<svg y="35" width="324" height="265" viewBox="-22 -18 44 36" overflow="hidden"><rect x="-22" y="-18" width="44" height="36" fill="#e9d9b9"/>');
  for(const m of l.marks){
    if(Math.abs(m.x)>22+m.w/2||Math.abs(m.z)>18+m.d/2)continue;
    const inset=['road','wall','gate','river','canal'].includes(m.kind)?0:.10;
    chart.push('<rect fill="'+(fills[m.kind]||'#91816d')+'" x="'+(m.x-m.w/2+inset)+'" y="'+(m.z-m.d/2+inset)+'" width="'+(m.w-2*inset)+'" height="'+(m.d-2*inset)+'" rx="'+(m.kind==='tree'?.4:inset)+'"/>');
  }
  chart.push('</svg><text x="162" y="324" text-anchor="middle" fill="#655843" font-size="16">'+spec+'</text></g>');
}
chart.push('</svg>');
fs.writeFileSync(path.join(destination,'十二街形.svg'),chart.join('\n'));
