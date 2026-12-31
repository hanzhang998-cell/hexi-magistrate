'use strict';

// 不支持立体渲染时的纸本舆图。直接消费实景地籍和玩家的营造记录，不维护第二份地图。
function countyIllustration(canvas,terrain,cam) {
  const screen=canvas.getContext('2d',{alpha:false})
  let ctx=screen,layers=null
  const clay='#d5aa77', wood='#805239', ink='#504238', shadow='#74503236', red='#b4482f'
  const blue='#78a9a5', sides=[-1,1], tau=2*Math.PI
  const river=[],land=[],walkers=[],v3Tribs=[]
  let revision,marks,v3Ground=null,v3GroundRev=-1,v3Peaks=[]
  let seed=37521, scale, rise, clock=0, detail, records, last='', animated=false
  let scaffolds=[], entities=null, clearedIds=[], tod='day', weather='', lanterns=[]
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  const pick=a=>a[Math.floor(rand()*a.length)]
  const getArt=()=>globalThis.countyVariantArt||null
  const getDraw2D=()=>globalThis.countyVariantArt?.draw2D||null
  function variantOf(tool,x,z){
    const fn=getArt()?.variantFor
    if(typeof fn==='function')return fn(tool,x,z)
    let h=Math.imul(Math.round(x*8)|0,374761393)^Math.imul(Math.round(z*8)|0,668265263)
    h=Math.imul(h^(h>>>13),1274126177)>>>0
    return ((h^(h>>>16))>>>0)%3
  }
  function hashIdx(n){
    let h=Math.imul((n|0)+1,2654435761)>>>0
    h=Math.imul(h^(h>>>15),2246822519)>>>0
    return h>>>0
  }
  function caravanDir(c){
    if(Number.isFinite(c.dx)||Number.isFinite(c.dz)){
      const len=Math.hypot(c.dx||0,c.dz||0)
      if(len>1e-4)return [(c.dx||0)/len,(c.dz||0)/len]
    }
    const rev=c.rerouted?-1:1
    if(c.source==='industry'){
      if(c.route===1)return [1,0]
      if(c.route===2)return [0,1]
      return [-1,0]
    }
    if(c.isPublic||c.route===1)return [0,-rev]
    return [rev,0]
  }
  function sampleEntities(t){
    const out=[]
    if(!entities)return out
    const ws=Array.isArray(entities.walkers)?entities.walkers:[]
    for(let i=0;i<ws.length;i++){
      const w=ws[i]
      const step=w.path&&InkPaths.sample(w,i,t)
      if(step){out.push({x:step.x,z:step.z,mobile:w.path.length>1,entity:{kind:'walker',...w}});continue}
      const hx=Number(w.homeX)||0,hz=Number(w.homeZ)||0
      const wx=Number(w.workX)||hx,wz=Number(w.workZ)||hz
      const dx=wx-hx,dz=wz-hz,dist=Math.hypot(dx,dz)
      let ex=hx,ez=hz
      if(dist>=0.2){
        const phase=(hashIdx(i)%1000)/1000
        const speed=0.72+(i%5)*0.08
        const cycle=(((t*speed)/(dist*2)+phase)%1+1)%1
        const u=cycle<0.5?cycle*2:(1-cycle)*2
        ex=hx+dx*u;ez=hz+dz*u
      }
      out.push({x:ex,z:ez,mobile:dist>=.2,entity:{kind:'walker',...w}})
    }
    const cs=Array.isArray(entities.caravans)?entities.caravans:[]
    for(let i=0;i<cs.length;i++){
      const c=cs[i]
      const step=c.path&&InkPaths.sample(c,i,t,true)
      if(step){out.push({x:step.x,z:step.z,entity:{kind:'caravan',...c}});continue}
      const [dx,dz]=caravanDir(c)
      const drift=t===0?0:Math.sin(t*0.18+i*1.1)*1.8
      out.push({x:(Number(c.x)||0)+dx*drift,z:(Number(c.z)||0)+dz*drift,entity:{kind:'caravan',...c}})
    }
    return out
  }
  function pickEntity(x,z,radius=1.4){
    const list=sampleEntities(clock||0)
    let best=null,bestD=radius
    for(let i=0;i<list.length;i++){
      const p=list[i]
      const d=Math.hypot(p.x-x,p.z-z)
      if(d<=bestD){bestD=d;best=p}
    }
    return best?{x:best.x,z:best.z,entity:best.entity}:null
  }
  function noteLantern(pt,r=22){
    if(tod==='day'||!pt)return
    if(lanterns.length<96)lanterns.push({x:pt[0],y:pt[1],r})
  }
  for(let i=0;i<26;i++){
    const offset=(rand()-.5)*2.92,distance=-16+1.78*i+rand()*1.1
    if(Math.abs(distance-20)>1.95)walkers.push({kind:'walker',x:offset,z:distance,w:.41,d:.41})
    if(distance<22)walkers.push({kind:'walker',x:distance,z:(rand()-.5)*2.92,w:.41,d:.41})
  }
  function buildV3Ground(layout){
    const {halfX:bx,halfZ:bz,w,d}=layout.bounds
    const pal=layout.biome.palette
    const cell=2
    const c=document.createElement('canvas')
    c.width=w*cell;c.height=d*cell
    const g=c.getContext('2d')
    const tones=[pal.bank,pal.low,pal.base,pal.high,pal.cliff]
    for(let z=-bz;z<=bz;z++){
      const py=(z+bz)*cell
      for(let x=-bx;x<=bx;x++){
        const px=(x+bx)*cell
        const t=layout.tierAt(x,z)
        g.fillStyle=tones[t]||pal.base
        g.fillRect(px,py,cell,cell)
        if(t>=3){
          const tn=layout.tierAt(x,z-1),tw=layout.tierAt(x-1,z),ts=layout.tierAt(x,z+1)
          if(t===4&&ts<4){
            g.fillStyle='rgba(54,42,30,0.34)'
            g.fillRect(px,py,cell,cell)
          }else if(tn<t||tw<t){
            g.fillStyle=t===4?'rgba(48,38,28,0.28)':'rgba(92,74,50,0.18)'
            g.fillRect(px,py,cell,Math.max(1,cell*0.55))
          }
        }
      }
    }
    return c
  }
  function buildV3Peaks(bounds){
    const bx=bounds.halfX??bounds.x??68,bz=bounds.halfZ??bounds.z??55
    const out=[]
    let s=91823+bx*37+bz*73
    const r=()=>(s=Math.imul(s,16807)%2147483647)/2147483647
    for(const k of sides){
      for(let x=-bx-46;x<bx+52;x+=7+r()*5){
        if(Math.abs(x)>9)out.push({x,z:k*(bz+14+r()*12),w:18,d:12,kind:'hill'})
      }
      for(let z=-bz-14;z<bz+26;z+=7+r()*5){
        if(Math.abs(z)>11)out.push({x:k*(bx+14+r()*9),z,w:17,d:14,kind:'hill'})
      }
    }
    return out
  }
  function readTerrain(){
    marks=terrain.marks
    revision=terrain.revision
    river.length=land.length=v3Tribs.length=0
    for(const item of marks){
      if(item.kind==='river'){
        river.push(item)
        if(terrain.isV3&&item.label==='雪融溪')v3Tribs.push(item)
        continue
      }
      // 只切分长墙，田地等地物一直沿用当前地籍的对象。
      if(item.kind!=='wall'||Math.max(item.w,item.d)<6){land.push(item);continue}
      const axis=item.w>item.d?'x':'z',span=axis==='x'?'w':'d'
      const n=Math.ceil(item[span]/3.15),width=item[span]/n
      for(let i=0;i<n;i++)land.push({...item,[span]:width,[axis]:item[axis]+(i+.5-n/2)*width})
    }
    river.sort((a,b)=>a.z-b.z)
    if(terrain.isV3&&terrain.countyMap){
      v3Peaks=buildV3Peaks(terrain.bounds)
      if(v3GroundRev!==revision){
        if(v3Ground){v3Ground.width=v3Ground.height=0}
        v3Ground=buildV3Ground(terrain.countyMap)
        v3GroundRev=revision
      }
    }else{
      v3Peaks=[]
      if(v3Ground){v3Ground.width=v3Ground.height=0;v3Ground=null;v3GroundRev=-1}
      for(let i=0;i<walkers.length;i+=terrain.frontier?5:1)land.push(walkers[i])
    }
  }

  // 纸纹固定在纸面。用一张小纹理重复铺底，转向时不重新生成随机数。
  const tile=document.createElement('canvas')
  tile.width=tile.height=192
  const brush=tile.getContext('2d')
  for(let i=0;i<5600;i++){
    brush.fillStyle=rand()<.5?'#55321712':'#fffde83a'
    brush.fillRect(rand()*192,rand()*192,rand()*1.9+.4,rand()*1.23+.24)
  }
  const paper=ctx.createPattern(tile,'repeat')
  const peaks=[]
  for(const k of sides){
    for(let x=-114;x<120;x+=7+rand()*5){
      if(Math.abs(x)>7 && Math.abs(x-36)>9)peaks.push({x,z:k*(69+rand()*12),w:18,d:12,kind:'hill'})
    }
    for(let z=-68;z<80;z+=7+rand()*5)if(Math.abs(z)>11)
      peaks.push({x:k*(82+rand()*9),z,w:17,d:14,kind:'hill'})
  }

  const compounds=new Set(['well','clinic','school','workshop','watch','granary','post','guild',
    'bazaar','academy','depot','court','inspect','customs','fort'])
  function sync(items, meta) {
    last=''
    release()
    scaffolds=Array.isArray(meta?.scaffolds)?meta.scaffolds:[]
    entities=meta?.entities||null
    clearedIds=Array.isArray(meta?.cleared)?meta.cleared:[]
    if(marks!==terrain.marks||revision!==terrain.revision)readTerrain()
    records=[...land,...(terrain.isV3?v3Peaks:peaks)]
    const config=terrain.countyMap?.config
    if(config?.ink&&!config.walled&&(meta?.growthStage||0)<2){
      records=records.map(m=>m.kind==='house'?{...m,kind:'hut'}:
        m.kind==='shop'||m.kind==='inn'?{...m,small:true}:m)
    }
    if(meta?.stages?.length){
      const stages=new Map();let i=0
      for(const m of terrain.countyMap.marks)if(m.kind==='gate'||m.kind==='wall'){
        stages.set(m,meta.stages[i++])
      }
      const brick=terrain.countyMap.marks.filter(m=>stages.get(m)===3)
      records=records.map(item=>{
        if(item.kind!=='wall'&&item.kind!=='gate')return item
        return brick.some(m=>m.kind===item.kind&&Math.abs(m.x-item.x)<=m.w/2&&Math.abs(m.z-item.z)<=m.d/2)?{...item,stage:3,wallStage:3}:item
      })
    }
    const grid=new Map(items.map(item=>[item.z*1000+item.x,item.tool]))
    for(const item of items){
      const {tool:kind,x,z}=item
      if(compounds.has(kind)||kind==='house'&&(item.level!=null||item.occupied!=null||item.private)){
        compound(item);continue
      }
      let rotation=item.rotation
      if(kind==='wall'||kind==='bridge'){
        const match=(i,j)=>[kind,kind==='wall'?'gate':''].includes(grid.get((z+j)*1000+x+i))
        const alongX=match(1,0)||match(-1,0),alongZ=match(0,1)||match(0,-1)
        if(alongX!==alongZ)rotation=Number(kind==='bridge'?alongX:alongZ)
      }
      if(kind==='bridge'&&item.under)records.push({...item.under[0],kind:'canal'})
      records.push({...item,kind,rotation})
    }
  }
  sync([])

  function path(points,fill,stroke,width=1) {
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
  }
  const line=(a,b,color,w=1)=>path([a,b],null,color,w)
  function spot([x,y],rx,ry,color){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.ellipse(x,y,rx,ry,0,0,tau)
    ctx.fill()
  }
  function tint(a,b,c,d){
    const g=ctx.createLinearGradient(...a,...b)
    g.addColorStop(0,c)
    g.addColorStop(1,d)
    return g
  }

  // 地物使用相机的同一组投影基向量，旋转院落时同时旋转檐口和门窗。
  let dx,dz,tx,tz
  function local(item,angle){
    const b=terrain.countyMap?.bounds
    const elev=terrain.isV3&&terrain.countyMap&&item.kind!=='river'&&b&&Math.abs(item.x)<=b.halfX&&Math.abs(item.z)<=b.halfZ?Math.max(0,terrain.countyMap.heightAt(item.x,item.z)):0
    const [x,y]=cam.screen(item.x,item.z,elev), c=Math.cos(angle),s=Math.sin(angle)
    const ax=dx*c-dz*s,az=dx*s+dz*c,bx=tx*c-tz*s,bz=tx*s+tz*c
    return (u,v,h=0)=>[x+u*ax+v*az,y+u*bx+v*bz-h*rise]
  }
  const corners=(p,w,d,y=0)=>[p(-w,-d,y),p(w,-d,y),p(w,d,y),p(-w,d,y)]

  function water(){
    if(terrain.isV3&&terrain.countyMap){
      const layout=terrain.countyMap,pal=layout.biome.palette
      const bz=layout.bounds.halfZ??55
      const samples=[]
      for(let z=-bz-80;z<=bz+80;z+=3)samples.push({z,x:layout.riverX(z),hw:layout.riverWidthAt(z)})
      const layers=[
        [1.18,pal.bank],[1.04,'#93b7ac'],[.86,pal.water],[.46,'#5a8d8e48']
      ]
      for(const [mult,color] of layers){
        const left=samples.map(s=>cam.screen(s.x-s.hw*mult,s.z))
        const right=samples.map(s=>cam.screen(s.x+s.hw*mult,s.z)).reverse()
        path(left.concat(right),color)
      }
      for(let i=0;i<v3Tribs.length;i++){
        const m=v3Tribs[i],p=local(m,0)
        path(corners(p,.58,.58),pal.water)
      }
      if(clock!==0){
        for(let i=1;i<samples.length;i++){
          const a=samples[i-1],b=samples[i],v=(clock*.42+i*.19)%1,off=Math.sin(i*34)*a.hw*.42
          const pt=t=>cam.screen(a.x+(b.x-a.x)*t+off,a.z+(b.z-a.z)*t)
          line(pt(v),pt(v+.34),'#e2f0d68c',Math.max(.72,.039*scale))
        }
      }
      return
    }
    if(!river.length)return
    const section=(m,k)=>cam.screen(m.x+m.w*.5*k,m.z)
    const channel=[{...river[0],z:-240},...river,{...river[river.length-1],z:240}]
    for(const [size,color] of [[1.11,'#b59b76'],[1,'#93b7ac'],[.81,blue],[.44,'#6ba0a044']]){
      const left=channel.map(m=>section(m,-size)),right=channel.map(m=>section(m,size)).reverse()
      path(left.concat(right),color)
    }
    for(let i=1;i<river.length;i++){
      const a=river[i-1],b=river[i],v=(clock*.46+i*.23)%1,off=Math.sin(i*34)*1.93
      const p=(t)=>cam.screen(a.x+(b.x-a.x)*t+off,a.z+t)
      line(p(v),p(v+.32),'#e2f0d68c',Math.max(.72,.039*scale))
    }
  }

  function surface(item,p,w,d){
    const kind=item.kind
    if(item.front&&kind==='pond')return pond(p,w,d)
    if(terrain.isV3&&kind==='road'){
      const cutStone=terrain.countyMap.config.walled && Math.abs(item.x)<21 && Math.abs(item.z)<21
      path(corners(p,w+.012,d+.012),cutStone?'#cfb89f':'#caaa7e')
      if(cutStone&&detail){
        for(let row=0;row<d*4;row++){
          const z=row*.5-d,offset=(row%2)*.25
          line(p(-w,z),p(w,z),'#997c6366',stroke(.013))
          for(let x=-w+offset;x<w;x+=.5)line(p(x,z),p(x,Math.min(d,z+.5)),'#9173594f',stroke(.011))
        }
      }
      if(detail&&w*d>.5)for(let i=0;i<Math.min(18,Math.ceil(w*d*.8));i++){
        const x=(rand()-.5)*w*1.7,z=(rand()-.5)*d*1.7
        line(p(x,z),p(x+.04+rand()*.12,z),'#aa784952',stroke(.035))
      }
      return
    }
    if(!terrain.isV3&&item.front&&kind==='road'){
      // 两条驿道的格边与原有郊野路口相距半格，只在交接处续画车辙。
      if(item.w===49)w+=.5
      if(item.d===19){p=shift(p,-Math.sign(item.z)*.25,0);w+=.25}
      path(corners(p,w,d),tint(p(0,-d),p(0,d),'#ba885332','#c9985c88'))
      for(const k of sides){
        const z=k*d*.513
        line(p(-w,z),p(w,z),'#b380494c',stroke(.112))
        line(p(-w,z+.083),p(w,z+.083),'#ffedbe63',stroke(.063))
      }
      if(detail)for(let i=0;i<w*3;i++){
        const x=(rand()-.5)*w*1.96,z=(rand()-.5)*d*1.94
        line(p(x,z),p(x+.027+rand()*.147,z),'#aa784961',stroke(.039))
      }
      return
    }
    if(kind==='canal'){
      path(corners(p,w,d),blue,item.tool?null:'#957853',Math.max(.8,.08*scale))
      line(p(-.7*w,0),p(.7*w,0),'#fdf8d8a8',Math.max(.55,scale*.025))
    }else if(kind==='field'||kind==='farm'){
      const fv=variantOf('farm',item.x,item.z)
      const fColors=terrain.isV3||item.tool==='farm'?['#d4b776','#a2ae73','#9caf76']:['#afb36e','#a2ae73','#9caf76','#d4b776']
      path(corners(p,w,d),terrain.isV3||item.tool==='farm'?fColors[fv]:pick(fColors), '#9d855c',.7)
      const n=Math.max(4,Math.floor(d*5.6))
      for(let j=0;j<n;j++){
        const z=((j+.5)/n*2-1)*d
        line(p(-w+.11,z),p(w-.11,z),j%2?'#78825189':'#716a4782',Math.max(.6,.09*scale))
      }
      if(detail&&item.tool==='farm'){
        if(fv===0){
          line(p(0,0),p(0,0,.78),wood,stroke(.06))
          line(p(-.32,0,.58),p(.32,0,.58),wood,stroke(.05))
          spot(p(0,0,.84),scale*.16,scale*.08,'#d1ab60')
        }else if(fv===1){
          path([p(-w*.92,d*.74),p(w*.92,d*.74),p(w*.92,d*.92),p(-w*.92,d*.92)],blue,'#6c8680',.5)
          line(p(-.2,d*.83),p(.2,d*.83,.32),wood,stroke(.06))
        }else{
          path(corners(shift(p,w*.58,0),.32,.46,.52),'#be9554',wood,.6)
          for(let j=-1;j<=0;j++)spot(p(j*.65,0,.22),scale*.15,scale*.18,'#7d925b')
        }
      }
    }else if(kind==='pasture'){
      path(corners(p,w,d),'#c6bd7a','#876448',Math.max(.8,.1*scale))
      for(let j=0;j<18;j++){
        const x=w*(rand()-.5)*1.78,z=d*(rand()-.5)*1.73
        spot(p(x,z),scale*.39,scale*.2,shadow)
        spot(p(x,z,.46),scale*.33,scale*.22,j%4?'#f3e7c9':'#8f6545')
        spot(p(x+.26,z,.5),scale*.124,scale*.115,ink)
      }
    }else if(kind==='bridge'){
      path(corners(p,w,d),'#ab7a52','#684932',.9)
      for(let v=-d;v<d;v+=.26)line(p(-w,v),p(w,v),'#734e35a0',.82)
      for(const side of sides){
        const x=side*w*.92
        line(p(x,-d,.42),p(x,d,.42),wood,Math.max(1,.077*scale))
        for(let j=-d;j<d;j+=.81)line(p(x,j),p(x,j,.58),ink,Math.max(.9,.092*scale))
      }
    }else{
      const paved=item.tool || /石道|大街|县衙/.test(item.label)
      path(corners(p,w,d),paved?'#ddc4a0':'#d4b68a',item.tool?'#b39369':'#c5a376',.64)
      if(detail&&paved){
        for(let v=-d;v<d;v+=.61)line(p(-w,v),p(w,v),'#9b765b4d',.8)
        for(let u=-w;u<w;u+=.78)line(p(u,-d),p(u,d),'#fff1cc8c',.8)
      }else if(!paved){
        for(const k of sides)line(p(-w,k*d*.4),p(w,k*d*.4),'#ae896553',Math.max(.6,.045*scale))
      }
    }
  }

  let season=''
  const leaves={spring:['#9fa856bd','#99af67de','#b8c57eff','#d1c56eb5'],summer:['#496749c7','#668459cd','#85985bd6','#a4aa57ce'],autumn:['#a14926cd','#c06a26ca','#d9912ad5','#e3ac43d1'],winter:['#726c5a99','#9698929a','#d2d1bcc7','#e4e5dbdf']}
  const treeSpecies=[
    ['#c78331b8','#e0a13ac9','#eebb5db9','#f5c65cb8'],
    ['#72866ab8','#8da17bc9','#7e9270b9','#9fa981b8'],
    ['#9f614cb8','#8e5441c9','#b17155b9','#7f684eb8']
  ]
  function tree(p,s,item){
    const tv=item&&(terrain.isV3||item.tool==='tree')?variantOf('tree',item.x,item.z):-1
    const yellow=rand()>.42
    const tones=leaves[season]||(tv>=0?treeSpecies[tv]:(yellow?['#c78331b8','#e0a13ac9','#eebb5db9','#f5c65cb8']:['#798062ac','#99a171bf','#ada977b3','#c9c386b4']))
    const hMul=tv===2?0.72:1
    spot(p(0,0),scale*s*1.11,scale*s*.48,shadow)
    line(p(0,0),p(.049,.024,s*2.39*hMul),wood,Math.max(.72,.122*s*scale))
    for(let j=0;j<8;j++){
      const a=2.39*j,x=s*.79*Math.sin(a),z=s*.76*Math.cos(a),h=s*(1.83+1.58*rand())*hMul
      const tip=p(x,z,h)
      line(p(0,0,1.16*s*hMul),tip,wood,Math.max(.57,.045*scale*s))
      if(tv===1)line(tip,p(x*1.08,z*1.08,Math.max(.4*s,h-1.05*s)),'#72866a90',Math.max(.5,.038*scale*s))
      spot(tip,.47*scale*s,.51*scale*s,pick(tones))
      if(detail){
        const branchSeed=seed
        for(let k=0;k<21;k++){
          const leaf=p(x+(rand()-.5)*s,z+(rand()-.5)*s,h+(rand()-.5)*s)
          spot(leaf,(.055+rand()*.087)*scale*s,.081*scale*s,pick(tones))
        }
        seed=branchSeed
      }
    }
  }

  function hill(p,r,high){
    for(let j=0;j<5;j++){
      const x=r*(rand()-.5),z=r*j*.13,h=high*r*(.39+rand()*.68)
      const top=p(x,z,h)
      const points=[p(x-.61*r,z,.02),p(x-.31*r,z,h*.66),p(x-.24*r,z,h*.58),top,p(x+.31*r,z,h*.62),p(x+.66*r,z,.02)]
      path(points,tint(top,p(x,z),'#9c8475c4','#d3b79866'))
      path(points.slice(0,5),null,'#86726177',.95)
      path([top,p(x+.31*r,z,h*.62),p(x+.66*r,z),p(x+.14*r,z,h*.33)],'#725e4928')
    }
  }

  // 檐口与瓦垄共用一组曲线。细线按同一墨色一次落笔，拖动时只留主体。
  function strokes(rows,color,width) {
    ctx.beginPath()
    for(const row of rows){
      ctx.moveTo(...row[0])
      for(let j=1;j<row.length;j++)ctx.lineTo(...row[j])
    }
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
  }
  const near=p=>p(0,1)[1]>p(0,-1)[1]?1:-1
  const faceRect=(f,x,y,w,h)=>[f(x-w,y),f(x+w,y),f(x+w,y+h),f(x-w,y+h)]
  function lantern(f,x,h,r=.14) {
    const pos=f(x,h)
    noteLantern(pos,Math.max(18,r*scale*9))
    line(f(x,h+r*2.72),f(x,h-r*1.72),wood,Math.max(.62,r*scale*.18))
    spot(pos,scale*r*.85,scale*r,red)
    if(!detail)return
    spot([pos[0]-.26*scale*r,pos[1]],scale*r*.36,scale*r*.78,'#ec855890')
    for(const k of sides)spot([pos[0],pos[1]+r*scale*.89*k],r*scale*.44,r*scale*.18,'#d39c5c')
  }
  function plaque(f,label,y,w) {
    if(!detail || !label)return
    const r=Math.min(w,.98),h=.2
    path(faceRect(f,0,y-h,r,h*2),'#513e33','#ae8451',scale*.023)
    const a=f(-r,y+h),b=f(r,y+h),c=f(-r,y-h)
    if(Math.abs(b[0]-a[0])<26||c[1]-a[1]<8)return
    // 以立面的两个投影方向作文字基向量，背面观看时仍从左向右读。
    const [from,to]=a[0]<b[0]?[a,b]:[b,a]
    ctx.save()
    ctx.transform((to[0]-from[0])/160,(to[1]-from[1])/160,0,(c[1]-a[1])/40,...from)
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle='#f0d59c';ctx.font='bold 29px KaiTi,STKaiti,serif'
    ctx.fillText(label,80,21,146)
    ctx.restore()
  }

  // 只画朝向观察者的两片立面。正门居中开在底层，楼上加木栏和格心。
  function block(p,w,d,base,h,tone,kind='',entrance=true){
    const sx=p(1,0)[1]>p(-1,0)[1]?1:-1, sz=near(p)
    const weight=Math.max(.52,scale*.024)
    const official=kind==='temple'||kind==='yamen', frame=official?'#923e30':wood
    const raised=base>0
    for(const side of [false,true]){
      const span=side?d:w
      const f=(t,y)=>side?p(w*sx,t,base+y):p(t,d*sz,base+y)
      const face=faceRect(f,0,0,span,h)
      path(face,detail?tint(f(0,h),f(0,0),tone,'#c39064'):tone, '#7d5f46b8',weight)
      if(side)path(face,'#754b352c')
      if(!kind || Math.abs(f(-span,0)[0]-f(span,0)[0])<2)continue
      const entry=entrance&&!raised&&!side&&kind!=='pagoda'
      const dark=raised||kind==='store'||kind==='shop'||kind==='pagoda'||kind==='inn'
      let count=Math.max(2,Math.floor(2*span/.94))
      if(entry&&count%2===0)count++
      const bay=span/count, posts=[],grids=[]
      if(!detail){
        path(faceRect(f,0,h*.328,span*.93,h*.474),dark?'#644d40':'#b99472')
        if(entry)path(faceRect(f,0,.02,bay*.71,h*.811),frame)
        for(let j=0;j<=count;j++){
          const x=bay*2*j-span
          posts.push([f(x,.094),f(x,h)])
        }
        strokes(posts,frame,weight*2.88)
        continue
      }
      path(faceRect(f,0,0,span,.154),raised?ink:'#a18a72')
      path(faceRect(f,0,h-.239,span,.238),'#693c2744')
      for(let i=0;i<count;i++){
        const mid=bay*(2*i+1)-span,r=bay*.77
        const door=entry&&i===Math.floor(count/2)
        if(door) {
          path(faceRect(f,mid,.137,r,h*.812-.137),official?'#9c402d':'#825035',ink,weight)
          const seams=[[f(mid,.14),f(mid,h*.816)]]
          for(const s of sides){
            for(const y of [.27,h*.683])seams.push([f(mid+s*r*.061,y),f(mid+s*r*.91,y)])
            spot(f(mid+s*.066,h*.456),scale*.029,scale*.034,'#d4a15e')
            path(faceRect(f,mid+s*r,.066,.065,.197),'#ab947c',ink,weight*.39)
          }
          strokes(seams,'#56372d',weight*1.1)
          continue
        }
        const bottom=(kind==='store' ? .56 : .337)*h, top=h*.784
        path(faceRect(f,mid,bottom,r,top-bottom),dark?'#624a3d':'#d4b184',frame,weight*1.91)
        for(let k=-2;k<=2;k++)grids.push([f(mid+r*k/3,bottom),f(mid+r*k/3,top)])
        for(const k of [.22,.76])grids.push([f(mid-r,bottom+(top-bottom)*k),f(mid+r,bottom+(top-bottom)*k)])
        line(f(mid-r-.04,bottom),f(mid+r+.04,bottom),frame,weight*2.1)
        if(raised||official)path(faceRect(f,mid,.187,r,.205),kind==='temple'?'#55736b':'#ae7750',frame,weight*1.25)
        if(kind==='temple'){
          const y=(bottom+top)*.5
          path([f(mid,y+.099),f(mid+.113,y),f(mid,y-.099),f(mid-.113,y)],'#dfb465',frame,weight)
        }
      }
      if(grids.length)strokes(grids,dark?'#c39966':frame,weight*.77)
      for(let j=0;j<=count;j++){
        const x=bay*2*j-span
        posts.push([f(x,.107),f(x,h)])
        posts.push([f(x-.062,h-.118),f(x+.062,h-.118)])
      }
      strokes(posts,frame,weight*3.18)
      line(f(-span,h-.076),f(span,h-.076),kind==='temple'?'#48635d':ink,weight*3.5)
      if(raised&&kind!=='pagoda'){
        const bar=(u,y)=>side?p((w+.105)*sx,u,base+y):p(u,(d+.105)*sz,base+y)
        const rails=[]
        for(let a=-span;a<=span;a+=.27)rails.push([bar(a,.12),bar(a,.44)])
        strokes(rails,frame,weight*1.44)
        for(const y of [.11,.44])line(bar(-span-.098,y),bar(span+.098,y),frame,weight*2.75)
      }
    }
    path(corners(p,w,d,base+h),tone,'#73553fa3',weight)
  }

  function roof(p,w,d,y,h,kind='',tiles){
    const front=near(p), fine=detail&&scale>27
    const rich=['gate','temple','pagoda','yamen'].includes(kind)
    const weight=Math.max(.65,scale*.026), n=fine?Math.ceil(w*9):4
    const tile=(a,t,k)=>p(w*a*(.808+.192*t),d*t*k,
      y+h*((1-t)**1.68+Math.abs(a)**5*(.094+.29*t*t)))
    const ridge=a=>tile(a,0,1)
    const lift=(pt,r)=>[pt[0],pt[1]-r*rise]
    if(!detail){
      for(const k of sides)path([tile(k,1,-1),ridge(k),tile(k,1,1),p(w*k*.84,0,y)],'#b28263')
      for(const k of [-front,front])path([ridge(-1),ridge(1),tile(1,1,k),tile(.54,1,k),tile(-.54,1,k),tile(-1,1,k)],
        tiles?.[k===front?0:1]||(k===front?'#7b736e':'#93887f'),ink,weight)
      path([ridge(-1),ridge(0),ridge(1)],null,ink,weight*2.2)
      return
    }
    const gable=k=>[tile(k,1,-1),tile(k,.51,-1),ridge(k),tile(k,.51,1),tile(k,1,1)]
    for(const k of sides){
      path([...gable(k),p(k*w*.845,d*.84,y),p(k*w*.845,-d*.84,y)],'#ba8862',wood,weight)
      line(ridge(k),p(k*w*.845,0,y),wood,weight*2.05)
    }
    const crest=[]
    for(let j=0;j<=8;j++)crest.push(ridge(j/4-1))
    for(const k of [-front,front]){
      const row=[],dark=[],light=[]
      for(let j=0;j<=n;j++){
        const u=j*2/n-1, edge=tile(u,1,k)
        row.push(edge)
        if(fine){
          const points=[ridge(u),tile(u,.35,k),tile(u,.72,k),edge]
          dark.push(points)
          light.push(points.map(([x,y])=>[x+weight*.92,y]))
        }
      }
      path([...crest,tile(1,.51,k),...row.slice().reverse(),tile(-1,.51,k)],
        tint(ridge(0),tile(0,1,k),tiles?.[0]||(kind==='camp'?'#536a73':'#615d5b'),
          tiles?.[k===front?1:2]||(k===front?'#8b8177':'#a09a8f')),ink,weight)
      if(fine){
        strokes(dark,'#4035345c',weight*.85)
        strokes(light,'#f8e1c347',weight*.62)
      }
      path(row,null,ink,weight*2.41)
      if(fine){
        path(row.map(pt=>lift(pt,.039)),null,'#b69d86',weight*.84)
        if(k===front)for(let j=0;j<=n;j++)spot(row[j],weight*.82,weight*.89,j%2?'#644e3f':'#574635')
      }
    }
    for(const k of sides){
      path(gable(k),null,ink,weight*1.93)
      const end=ridge(k),tip=lift(end,rich ? .204 : .122)
      line(end,[tip[0]+k*.061*scale,tip[1]],ink,weight*2.84)
      if(rich)spot(tip,weight*1.91,weight*2.45,ink)
    }
    path(crest,null,'#403a37',weight*3.77)
    path(crest.map(pt=>lift(pt,.055)),null,'#998575',weight*.94)
  }

  function storefront(p,w,d,front,label,upper,privateShop,shopVariant){
    const f=(x,y)=>p(x,d*front*.988,y), r=w*.764
    const awningDyes=['#527576','#a9523b','#ae884e']
    const cloth=privateShop?'#b7603e':(shopVariant>=0?awningDyes[shopVariant%3]:pick(['#527576','#66888a','#a96a4f','#ae884e']))
    const top=(x,t)=>p(x* r,front*d*(.664+.33*t),1.417-.26*t-.054*Math.sin(t*Math.PI))
    if(detail){
      const counter=(x,z,y)=>p(x,front*d*.877+z,y)
      block(counter,r*.806,.202,0,.487,'#b18054')
      for(let j=-1;j<=1;j++){
        const x=r*j*.506
        if(/[布绢墨绸]/.test(label)){
          for(let i=0;i<3;i++)line(counter(x-.174,0,.532+i*.055),counter(x+.174,0,.532+i*.055),
            [cloth,'#e2bb83',red][i],scale*.066)
        }else{
          spot(counter(x,0,.594),scale*.158,scale*.129,j===0?'#985339':'#b78b4d')
          spot(counter(x,0,.694),scale*.101,scale*.033,wood)
        }
      }
    }
    for(const k of sides){
      line(f(k*r,0),f(k*r,1.22),wood,Math.max(.77,scale*.048))
      line(f(k*r,.86),top(k,.55),wood,Math.max(.71,scale*.029))
      if(!upper)lantern(f,k*(r+.128),.957,.095)
    }
    path([top(-1,0),top(1,0),top(1,.5),top(1,1),top(-1,1),top(-1,.5)],cloth,ink,.97)
    if(detail){
      const seams=[]
      for(let i=1;i<7;i++){
        const u=2*i/7-1
        seams.push([top(u,0),top(u,.5),top(u,1)])
      }
      strokes(seams,'#fff4dc40',scale*.019)
    }
    line(top(-1,1),top(1,1),'#e5c297',Math.max(.7,scale*.038))
    if(!upper)plaque(f,label,1.146,Math.min(.661,r*.66))
    if(privateShop)privateSign(shift(p,2.241,1.162),1.902,-1)
  }

  // 院落只占一份地籍。分开排序堂屋、前后院墙和院中器物，避免转过屋角时远墙盖住近屋。
  const jade=['#425958','#738478','#96a393'], slate=['#3c4750','#65707a','#869195']
  const russet=['#73513d','#a5764e','#bc9268'], gold='#e1ae54', teal='#346863'
  const shift=(p,x,z,h=0)=>(u,v,y=0)=>p(x+u,z+v,h+y)
  const stroke=n=>Math.max(.6,scale*n)
  function hall(p,w,d,h,style,name,tiles,floors=1,plinth=.11){
    const body=shift(p,0,0,plinth),front=near(p)>0
    const official=style==='yamen'||style==='temple', pale=tiles===slate
    path(corners(shift(p,.13,.11),w,d),shadow)
    block(p,w-.08,d-.08,0,plinth,pale?'#b6ab98':'#bd9a70')
    if(front&&name)for(let i=0;i<2;i++)
      block(shift(p,0,d-.1+i*.11),Math.min(w*.56,.65),.1,0,plinth*(1-i*.5),'#d9c6a3')
    for(let j=0;j<floors;j++){
      block(body,w*.84,d*.79,j*h,h,pale?'#e7dfc9':official?'#eec48e':'#e8cda4',style,front)
      if(j<floors-1)roof(body,w+.045,d+.035,(j+1)*h-.023,.22,style,tiles)
    }
    const height=h*floors
    roof(body,w,d,height,Math.min(1.04,d*.83),style,tiles)
    if(front&&name){
      const f=(x,y)=>body(x,d*.825,y)
      plaque(f,name,height-.28,w*.49)
      if(!pale&&(official||style==='inn'))for(const k of sides)lantern(f,k*w*.69,height-.41,.117)
    }
  }
  function standard(p,color,h,side=1){
    const f=(x,y)=>p(x*side,0,h+y)
    line(p(0,0),f(0,.1),wood,stroke(.065))
    spot(f(0,.1),scale*.06,scale*.074,gold)
    path([f(0,0),f(.42,.05),f(.94,-.09),f(.73,-.32),f(.98,-.66),f(.37,-.56),f(0,-.62)],color,ink,stroke(.014))
    if(detail){
      line(f(.084,0),f(.084,-.59),gold,stroke(.027))
      path([f(.23,-.27),f(.42,-.1),f(.63,-.29),f(.42,-.48)],'#edc579')
    }
  }
  function drum(p,r,length=.62){
    const k=near(p)
    for(const i of sides)line(p(i*r*.82,0),p(i*r*.65,0,1.58*r),ink,stroke(.077))
    line(p(-r,0,.67*r),p(r,0,.67*r),wood,stroke(.112))
    const arc=(j,z,t=1)=>p(r*t*Math.cos(j*tau/20),z*k*r,r*(1.48+t*Math.sin(j*tau/20)))
    const circle=(z,t)=>Array.from({length:20},(_,i)=>arc(i,z,t))
    path(circle(-length,1),'#8b452f',ink,stroke(.045))
    for(let j=0;j<20;j++)path([arc(j,-length),arc(j+1,-length),arc(j+1,length),arc(j,length)],'#aa4c33')
    path(circle(length,1),'#ebc787',ink,stroke(.048))
    path(circle(length,.758),'#e3b470','#bc8047',stroke(.016))
    if(detail)for(let j=0;j<20;j++)spot(arc(j,length,.88),r*.047*scale,r*.047*scale,wood)
  }
  function well(p){
    const ring=(r,h)=>Array.from({length:12},(_,i)=>p(r*Math.cos(i*tau/12),r*Math.sin(i*tau/12),h))
    path(ring(1.21,0),'#b29e7f',ink,stroke(.026))
    if(detail){
      const edge=ring(1.21,0),center=p(0,0)
      for(const point of edge)line(center,point,'#826d5aac',stroke(.016))
    }
    const bottom=ring(.78,.04),top=ring(.78,.65),lip=ring(.545,.65)
    for(let i=0;i<12;i++){
      const j=(i+1)%12
      path([bottom[i],bottom[j],top[j],top[i]],['#9a8977','#ab9780','#baa58b'][i%3],'#75624e',stroke(.022))
    }
    path(top,'#dac7a9',ink,stroke(.035))
    path(lip,tint(p(0,0,.86),p(0,0,.37),'#324239','#51746e'),ink,stroke(.033))
    path(ring(.38,.615),'#719892')
    if(detail)for(const k of sides)line(p(-.152,k*.135,.615),p(.098,k*.135,.615),'#dce5ceba',stroke(.021))
    for(let i=0;i<12;i++)line(lip[i],top[i],wood,stroke(.017))
    for(const k of sides)block(shift(p,k*.88,0),.082,.105,0,1.77,wood)
    line(p(-1.15,0,1.51),p(1.17,0,1.51),ink,stroke(.157))
    line(p(-.31,0,1.51),p(.31,0,1.51),'#cea165',stroke(.228))
    line(p(0,0,1.51),p(0,0,.65),wood,stroke(.032))
    line(p(1.16,0,1.51),p(1.16,0,1.09),wood,stroke(.073))
    line(p(1.16,0,1.09),p(1.38,0,1.09),ink,stroke(.074))
    if(detail)for(let j=-3;j<=3;j++)line(p(j*.087,0,1.42),p(j*.087,0,1.607),'#885830',stroke(.018))
    const bucket=shift(p,.78,.86)
    block(bucket,.18,.18,0,.35,'#a87540')
    path(corners(bucket,.145,.145,.352),'#679091')
    path([bucket(-.18,0,.31),bucket(0,0,.55),bucket(.18,0,.31)],null,ink,stroke(.033))
  }
  function canopy(p,w,d,h,dye){
    for(const i of sides)for(const j of sides)
      line(p(i*w*.89,j*d*.83),p(i*w*.89,j*d*.83,h+.17),wood,stroke(.059))
    const n=detail?9:1
    for(const j of [-near(p),near(p)]){
      const e=(i,l=0)=>p(w*(i*2/n-1),j*d,h-l)
      const r=i=>p(w*(i*2/n-1),0,h+d*.47)
      for(let i=0;i<n;i++){
        const shade=i===1||i===n-2?'#e9c690':dye
        path([e(i),e(i+1),r(i+1),r(i)],shade)
        if(detail){
          path([e(i),e(i+1),r(i+1),r(i)],j===near(p)?'#63361e14':'#fff4cf1c')
          line(e(i),r(i),'#fff2ca58',stroke(.019))
          line(e(i,.068),e(i+1,.068),'#e2b570',stroke(.019))
        }
        path([e(i),e(i+1),e(i+1,.11),e(i+.5,.183),e(i,.11)],shade,wood,stroke(.014))
      }
      path([e(0),e(n),r(n),r(0),e(0)],null,ink,stroke(.03))
    }
  }
  function wares(p,w,type){
    path(corners(shift(p,.058,.066),w+.024,.29),shadow)
    if(type==='desk'){
      for(const k of sides)for(const t of sides)
        line(p(k*w*.765,t*.169),p(k*w*.765,t*.169,.311),wood,stroke(.062))
      block(p,w,.25,.278,.112,'#985d3f')
    }else block(p,w,.25,0,.39,'#ba8350')
    const k=near(p)
    if(type==='desk'){
      path(corners(p,w*.75,.19,.401),'#f5dea7',wood,stroke(.018))
      for(const j of sides)line(p(j*w*.68,-.18,.43),p(j*w*.68,.18,.43),'#f4e0bd',stroke(.089))
      if(detail)for(let i=-2;i<=2;i++)line(p(.075*i,-.117,.405),p(.075*i,.117,.405),'#8d7653',stroke(.016))
    }else if(type==='chest'){
      const f=(x,y)=>p(x,.251*k,y)
      for(let i=-2;i<=2;i++)for(let j=0;j<2;j++){
        path(faceRect(f,w*i*.4,j*.183+.02,w*.187,.156),'#986042',wood,stroke(.022))
        spot(f(w*i*.4,j*.183+.102),scale*.036,scale*.026,gold)
      }
    }else{
      for(let i=-1;i<=1;i++){
        const x=i*w*.65, r=w*.27
        spot(p(x,0,.426),scale*r,scale*r*.56,wood)
        for(const j of [-1,0,1])spot(p(x+j*r*.54,0,j?.493:.561),r*.45*scale,r*.38*scale,
          ['#ad5032','#e7b443','#7e8d5c'][i+1])
      }
    }
  }
  function cargo(p,n,hue='#b08750'){
    for(let i=0;i<n;i++){
      const y=.34*i
      block(p,.304,.247,y,.333,i%2?'#d5a76b':hue)
      for(const k of sides){
        const strap=t=>p(.184*k,t,y+.344)
        path([p(.184*k,-.248,y),strap(-.249),strap(.249),p(.184*k,.248,y)],null,wood,stroke(.037))
      }
    }
  }
  function horse(p){
    const f=(x,y)=>p(x,0,y)
    spot(f(0,0),scale*.65,scale*.173,shadow)
    for(const k of sides)for(const j of sides)
      line(p(k*.345,j*.115,.49),p(k*.36+j*.081,j*.128,.01),ink,stroke(.077))
    path([f(-.39,.525),f(-.61,.44),f(-.69,.15)],null,ink,stroke(.106))
    path([f(-.49,.46),f(-.44,.724),f(.204,.737),f(.359,1.03),f(.372,1.16),f(.48,1.046),
      f(.712,.91),f(.69,.795),f(.486,.84),f(.429,.452),f(.215,.362),f(-.352,.362)],'#995631',ink,stroke(.033))
    path([f(-.248,.747),f(.14,.747),f(.118,.486),f(-.211,.491)],teal,gold,stroke(.023))
    line(f(.18,.717),f(.38,1.046),ink,stroke(.053))
    spot(f(.5,.976),scale*.026,scale*.026,ink)
  }
  function privateSign(p,h,dir){
    const f=(x,y)=>p(x,0,y)
    line(f(.194*dir,0),f(.194*dir,h),wood,stroke(.051))
    line(f(-.254,h-.056),f(.254,h-.056),wood,stroke(.046))
    path(faceRect(f,0,h-.611,.146,.547),teal,ink,stroke(.018))
    path([f(0,h-.201),f(.103,h-.341),f(0,h-.482),f(-.103,h-.341),f(0,h-.201)],null,gold,stroke(.026))
    if(detail)for(const y of [.13,.554])line(f(-.146,h-y),f(.146,h-y),gold,stroke(.022))
  }
  function houseDoor(f,vacant,h){
    if(vacant){
      line(f(-.382,.698),f(.382,.698),'#b08559',stroke(.105))
      for(const k of sides)line(f(.217*k,.613),f(.217*k,.781),ink,stroke(.051))
      path(faceRect(f,0,.505,.068,.123),gold,ink,stroke(.021))
    }else for(const k of sides){
      line(f(.43*k,h+.073),f(.43*k,h-.221),wood,stroke(.022))
      lantern(f,.43*k,h-.296,.116)
    }
  }
  // 以实景同一组前院、厢房和正堂的中心点参与全图遮挡排序。
  function residence(item,put,enclose){
    const vacant=item.occupied===0,tower=item.level===3
    if(item.private)put(-1.21,1.399,p=>privateSign(p,1.134,1))
    if(tower||item.level===2){
      enclose(.41)
      if(tower){
        put(0,-.412,p=>{
          const front=near(p)>0
          block(p,1.023,.577,0,1.561,'#e5ccad','house',front)
          roof(p,1.329,.886,1.561,.574,'house',slate)
          block(p,.863,.558,1.664,.368,wood)
          block(p,1.105,.754,1.973,.087,ink)
          block(p,.903,.566,1.995,1.468,'#f0dcbf','yamen',false)
          for(const k of sides){
            const x=k*1.037,z=near(p)*.702
            line(p(x,z,2.043),p(x,z,3.518),red,stroke(.066))
          }
          if(front&&!vacant){
            const f=(x,y)=>p(x,.816,y)
            for(const k of sides){
              line(f(k*1.041,3.584),f(k*1.041,3.181),wood,stroke(.026))
              lantern(f,k*1.041,3.073,.111)
              const x=.633*k
              path(faceRect(f,x,1.832,.177,.541),red,ink,stroke(.016))
              path([f(x,2.236),f(x+.115,2.1),f(x,1.968),f(x-.115,2.1),f(x,2.236)],null,gold,stroke(.022))
              line(f(x-.177,1.869),f(x+.177,1.869),gold,stroke(.031))
            }
          }
          roof(p,1.207,.876,3.463,.829,'yamen',jade)
        })
        put(.875,.824,p=>tree(p,.291))
      }else{
        put(0,-.752,p=>{
          block(p,1.063,.36,0,1.69,'#e4c593','house',near(p)>0)
          roof(p,1.368,.645,1.69,.823,'house')
        })
        for(const k of sides)put(k*.942,.527,p=>{
          block(p,.445,.199,0,1.181,'#e9d8bd','house',near(p)>0)
          roof(p,.75,.484,1.181,.419,'house',slate)
        },-k)
      }
      put(0,1.237,p=>{
        const h=tower?1.297:1.101,frame=tower?red:wood
        const f=(x,y)=>p(x,.136,y)
        if(vacant)block(p,.35,.063,0,h-.1,wood)
        for(const k of sides){
          line(f(k*.403,0),f(k*.403,h),frame,stroke(.119))
          line(f(k*.403,0),f(k*.403,.239),'#af9478',stroke(.171))
        }
        line(f(-.51,h-.107),f(.51,h-.107),frame,stroke(.153))
        if(near(p)>0)houseDoor(f,vacant,h)
        roof(p,.607,.21,h,.284,'house',tower?jade:undefined)
      })
    }else put(0,-.14,p=>{
      const front=near(p)>0
      block(p,1.1,.94,0,1.45,'#edc99f','house',front)
      roof(p,1.44,1.21,1.45,.843,'house',slate)
      if(!front)return
      const f=(x,y)=>p(x,1.318,y)
      houseDoor(f,vacant,1.45)
      if(vacant||!detail)return
      const hv=variantOf('house',item.x,item.z)
      if(hv===1){
        for(const u of [.56,1.08])line(f(u,0),f(u,.62),wood,stroke(.037))
        line(f(.52,.62),f(1.12,.62),wood,stroke(.045))
        for(let j=0;j<3;j++)line(f(.62,.14+j*.13),f(1.02,.14+j*.13),j%2?wood:'#a67449',stroke(.065))
        spot(f(-.82,.16),scale*.12,scale*.14,'#995839')
      }else if(hv===2){
        for(let j=0;j<3;j++){
          const bx=-1.04+j*.14
          line(f(bx,0),f(bx+(j-1)*.04,.78+j*.12),'#72866a',stroke(.036))
          spot(f(bx+(j-1)*.04,.84+j*.12),scale*.12,scale*.09,'#8da17b')
        }
        line(f(.84,0),f(.84,.24),'#9b8e7e',stroke(.09))
        spot(f(.84,.26),scale*.22,scale*.07,'#c9b498')
        spot(f(.84,.34),scale*.06,scale*.05,'#4e7e7a')
      }else{
        line(f(-1.13,.667),f(-.43,.667),wood,stroke(.048))
        for(const k of sides){
          const x=-.772+k*.119,u=-.772+k*.276
          line(f(u,0),f(u,.704),wood,stroke(.037))
          path(faceRect(f,x,.258,.103,.41),k<0?teal:gold)
          line(f(x-.103,.311),f(x+.103,.311),'#f5dbac',stroke(.029))
          spot(f(.924+k*.133,.167),scale*.113,scale*.137,'#995839')
        }
      }
    })
  }
  function compound(item){
    const {tool,rotation}=item, angle=rotation*Math.PI/2,c=Math.round(Math.cos(angle)),s=Math.round(Math.sin(angle))
    const w=(s?item.d:item.w)*.5,d=(s?item.w:item.d)*.5
    const fort=tool==='fort', stone=['court','inspect','guild','academy','watch','customs'].includes(tool)
    const put=(x,z,paint,turn=0)=>records.push({
      x:item.x+c*x+s*z,z:item.z+c*z-s*x,w:item.w,d:item.d,tool,rotation:(rotation+turn+4)%4,paint
    })
    // 先画铺地，再由全图共同排序各院落的屋檐和墙垣。
    records.push({...item,floor:true,paint:p=>{
      path(corners(p,w-.018,d-.018),stone?'#d2b994':'#dcb580','#ad8459',stroke(.026))
      const span=tool==='customs'?1.04:stone?.67:.48
      if(w>2.5||stone){
        path(corners(p,span,d-.018),stone?'#ddcaaa':'#e6c595')
        if(detail)for(let j=-d+.42;j<d;j+=.41)line(p(-span,j),p(span,j),'#9f7f5550',stroke(.014))
      }
      if(detail)for(let j=0;j<w*d*4;j++){
        const x=(rand()-.5)*(w*2-.32),z=(rand()-.5)*(d*2-.28)
        line(p(x,z),p(x+.098,z),'#966c4433',stroke(.022))
      }
    }})
    function wall(x,z,half,turn=0){
      const n=Math.ceil(half/1.16),r=half/n
      for(let i=0;i<n;i++){
        const a=(2*i+1-n)*r
        put(x+(turn?0:a),z+(turn?-a:0),p=>{
          const h=fort?1.12:.61
          block(p,r+.015,fort?.163:.089,0,h,fort?'#c79665':tool==='inspect'?'#eadfc2':'#e0bd90')
          if(fort){
            block(p,r+.012,.19,h,.113,'#ba8756')
            for(const j of [-1,0,1])block(shift(p,j*r*.667,0),r*.222,.143,h+.11,.223,clay)
          }else{
            line(p(-r,0,h),p(r,0,h),ink,stroke(.127))
            line(p(-r,0,h+.029),p(r,0,h+.029),'#887b6e',stroke(.075))
          }
        },turn)
      }
    }
    const wing=fort?.228:.145
    function enclose(entry){
      wall(0,-d+wing,w-wing)
      for(const k of sides){
        wall(k*(w-wing),0,d-wing,1)
        wall(k*(w-wing+entry)*.5,d-wing,(w-wing-entry)*.5)
      }
    }
    function portal(p,name,shade,lamps=false,h=1.31){
      const face=(x,y)=>p(x,.14*near(p),y)
      for(const k of sides){
        block(shift(p,k*.76,0),.125,.127,0,h,shade)
        block(shift(p,k*.76,0),.189,.188,0,.236,'#af9478')
        if(lamps)lantern(face,k*.92,h-.39,.137)
      }
      block(p,1.065,.131,h-.217,.246,shade)
      roof(p,1.16,.445,h,.45,'gate',shade===ink?slate:undefined)
      plaque(face,name,h-.184,.536)
    }
    const main=(z,...attrs)=>put(0,z,p=>hall(p,...attrs))
    const flag=(x,z,tone,h=1.88,k=1)=>put(x,z,p=>standard(p,tone,h,k))
    const stack=(x,z,n,tone)=>put(x,z,p=>cargo(p,n,tone))
    if(tool==='house')return residence(item,put,enclose)
    if(tool==='well')put(0,0,well)
    if(tool==='clinic'){
      main(-.453,1.39,.955,1.51,'house','医馆',jade)
      put(-.74,.727,p=>{
        wares(p,.53,'chest')
        spot(p(.025,0,.437),.378*scale,.174*scale,'#946d3f')
        for(let j=0;j<8;j++)
          spot(p(.251*Math.sin(j*2),.098*Math.cos(j*2),.467),.073*scale,.048*scale,j%2?'#7b8256':'#b28d4e')
      })
      put(1.184,.726,p=>{
        const f=(x,y)=>p(x,0,y)
        line(f(0,0),f(0,2.301),wood,stroke(.062))
        line(f(-.47,2.151),f(.224,2.151),wood,stroke(.047))
        path([f(-.423,2.132),f(.16,2.132),f(.16,1.336),f(-.142,1.447),f(-.423,1.336)],teal,ink,stroke(.021))
        path([f(-.13,2.044),f(.036,1.806),f(-.13,1.557),f(-.296,1.806)],gold)
        line(p(0,0,1.43),p(0,0,1.16),ink,stroke(.045))
        for(const [r,h] of [[.172,.913],[.116,1.14]]){
          spot(p(0,0,h),r*scale,r*scale,'#945722')
          spot(p(0,0,h+.015),r*.843*scale,r*.899*scale,gold)
        }
        line(p(-.108,0,1.051),p(.108,0,1.051),red,stroke(.042))
      })
    }
    if(tool==='school'||tool==='academy'){
      const large=tool==='academy'
      enclose(.836)
      main(-1.217,large?2.01:1.889,.975,large?1.69:1.29,large?'temple':'house',large?'州学':'乡学',large?jade:undefined)
      for(const k of sides){
        if(large)put(k*2.59,.09,p=>hall(p,1.58,.656,1.175,'house','斋舍',slate),-k)
        put(k*(large?1.427:1.696),.69,p=>tree(p,large?.417:.519))
        for(const z of [.234,1.071])put(k*.728,z,p=>wares(p,.426,'desk'))
      }
      if(large)put(0,2.027,p=>portal(p,'泮宫',wood,false,1.125))
    }
    if(tool==='workshop'){
      put(.82,-.427,p=>hall(p,1.502,.937,1.32,'store','工坊',russet))
      put(-1.574,-.213,p=>{
        block(p,.609,.619,0,.916,'#b87955')
        block(p,.456,.47,.916,.293,'#ab6846')
        block(p,.262,.263,1.193,1.251,'#96614e')
        block(p,.291,.283,2.441,.12,'#ae7552')
        path(corners(p,.165,.165,2.573),ink)
        const f=(x,y)=>p(x,.621,y)
        if(near(p)>0){
          path([f(-.322,0),f(-.29,.493),f(0,.668),f(.29,.493),f(.322,0)],ink)
          path([f(-.243,.123),f(-.143,.417),f(-.057,.26),f(.064,.499),f(.223,.123)],'#db6935')
          line(f(-.154,.146),f(.185,.146),gold,stroke(.089))
        }
      })
      put(-.83,.954,p=>{
        for(let j=0;j<5;j++){
          const x=j%3*.204-.239,z=.183*(j%3-1),y=j<3?.122:.326
          line(p(x-.611,z,y),p(x+.63,z,y),wood,stroke(.189))
          for(const k of sides)spot(p(x+k*.633,z,y),scale*.076,scale*.066,'#e1b076')
        }
      })
      put(1.186,.88,p=>wares(p,.72,'chest'))
    }
    if(tool==='watch')put(0,0,p=>{
      block(p,1.105,1.09,0,.453,'#b29275')
      block(p,.978,.926,.453,1.17,'#d39f72','yamen')
      roof(p,1.406,1.34,1.608,.576,'gate',slate)
      block(p,.923,.881,1.991,.176,'#984531')
      drum(shift(p,0,0,2.151),.551,1.205)
      for(const k of sides)for(const j of sides)
        line(p(.727*k,.708*j,2.15),p(.727*k,.708*j,4.019),'#923e30',stroke(.123))
      const f=(x,y)=>p(x,near(p)*.813,y)
      for(const k of sides)lantern(f,.729*k,3.597)
      for(let j=-4;j<=4;j++)line(f(.19*j,2.131),f(.19*j,2.408),red,stroke(.045))
      line(f(-.85,2.408),f(.85,2.408),wood,stroke(.079))
      roof(p,1.228,1.148,4.012,.834,'gate',slate)
      plaque(f,'鼓楼',2.043,.472)
    })
    if(tool==='granary'){
      put(0,-.417,p=>{
        for(const k of sides)for(const j of [-1,0,1])
          block(shift(p,j*1.491,k*.576),.155,.167,0,.537,'#ad8863')
        hall(shift(p,0,0,.48),2.232,1.031,1.162,'store','义仓',russet)
      })
      put(0,.749,p=>{
        for(let i=0;i<4;i++)block(shift(p,0,i*.133),.46,.091,0,.56-i*.131,'#c8ad88')
      })
      for(const k of sides)put(k*1.487,.888,p=>{
        for(const a of [-1,1,0]){
          const q=shift(p,a*.291,0,a?0:.258)
          spot(q(0,0,.21),.302*scale,.219*scale,'#b37f40')
          spot(q(0,0,.263),.281*scale,.167*scale,'#dfaf5a')
          line(q(-.093,0,.411),q(.096,0,.411),wood,stroke(.042))
        }
      })
    }
    if(tool==='post'){
      put(-.504,-1.264,p=>hall(p,1.834,1.02,1.393,'inn','驿站'))
      put(-1.142,1.057,p=>{
        horse(p)
        canopy(p,1.189,.739,1.317,'#ab794c')
      })
      put(-1.086,1.99,p=>{
        block(p,.801,.159,0,.339,wood)
        path(corners(p,.739,.117,.34),blue)
      })
      stack(1.91,-1.426,3)
      flag(1.385,.957,red,2.35)
      put(1.092,1.772,horse,2)
    }
    if(tool==='guild'){
      enclose(.818)
      main(-1.061,2.043,1.178,1.359,'yamen','行会馆',russet,2)
      put(0,1.946,p=>portal(p,'商会',red,true,1.56))
      for(const k of sides){
        put(k*1.546,1.553,p=>tree(p,.428))
        flag(k*1.045,.498,teal,1.785,k)
      }
    }
    if(tool==='bazaar'){
      const dyes=[teal,'#ab543a','#526877','#b47c37','#6b7d57','#8b4140']
      for(const k of sides)for(let j=0;j<3;j++){
        const x=2.219*(j-1),z=k*1.342,dye=dyes[(k===1?3:0)+j]
        put(x,z,p=>{
          wares(shift(p,0,.226),.832,'spice')
          canopy(p,1.074,.865,1.29,dye)
        },k===1?2:0)
      }
      for(const k of sides)flag(k*3.188,0,k===1?red:teal,2.046,-k)
    }
    if(tool==='depot'){
      for(const k of sides){
        put(1.642*k,-1.039,p=>hall(p,1.603,1.269,1.656,'store',k===1?'乙仓':'甲仓',slate,1,.327))
        stack(2.781*k,.706,3);stack(2.13*k,.886,2,'#8d8059');stack(2.636*k,1.558,1)
      }
      put(.137,1.342,p=>{
        block(p,1.088,.441,.24,.161,wood)
        for(const k of sides){
          cargo(shift(p,k*.375,0,.399),k===1?1:2)
          line(p(-1,k*.327,.337),p(-1.86,k*.327,.187),wood,stroke(.062))
        }
        const wheel=i=>p(.339*Math.cos(i*tau/12),.481*near(p),.34+.339*Math.sin(i*tau/12))
        for(let j=0;j<12;j++){
          line(wheel(j),wheel(j+1),ink,stroke(.063))
          if(j%2===0)line(wheel(j),wheel(j+6),wood,stroke(.034))
        }
      })
    }
    if(tool==='court'||tool==='inspect'){
      const court=tool==='court'
      enclose(.853)
      main(-1.897,2.607,1.323,court?1.965:1.31,court?'yamen':'house',court?'府衙':'巡察院',court?undefined:slate,court?1:2,.232)
      for(const k of sides){
        put(k*2.497,.744,p=>hall(p,1.583,.737,1.252,court?'yamen':'store',
          court?'公廨':k<0?'卷库':'阅卷堂',court?undefined:slate),-k)
        if(court){
          flag(k*1.476,-.331,red,2.292,k)
          put(k*1.372,2.647,p=>drum(p,.368))
        }else{
          put(k*1.317,-.166,p=>tree(p,.521))
          put(k*1.053,1.616,p=>wares(p,.469,'desk'))
        }
      }
      put(0,2.965,p=>portal(p,court?'仪门':'巡察',court?red:ink,court,1.685))
      if(!court)put(0,.974,p=>{
        block(p,.48,.277,0,.125,'#ab9478')
        block(p,.349,.129,.12,.907,'#646568')
        plaque((x,y)=>p(x,near(p)*.13,y),'肃静',.75,.306)
      })
    }
    if(tool==='customs'){
      put(0,0,p=>{
        for(const k of sides)block(shift(p,1.063*k,0),.318,.767,0,1.867,clay)
        block(p,1.383,.774,1.849,.43,clay)
        const top=shift(p,0,0,2.263)
        hall(top,1.627,.985,1.196,'yamen','互市关',jade)
        const f=(x,y)=>p(x,near(p)*.784,y)
        for(const k of sides)line(f(k*.745,1.436),f(k*.387,1.876),wood,stroke(.125))
      })
      for(const k of sides){
        put(k*2.467,.306,p=>{
          wares(p,.756,'chest')
          canopy(p,.956,1.084,1.245,k===1?teal:'#b17b41')
        })
        stack(k*2.868,-1.507,2)
        flag(k*1.521,1.766,red,2.385,k)
      }
    }
    if(fort){
      enclose(.866)
      main(-1.591,1.72,1.111,1.338,'camp','将台',slate,1,.487)
      flag(-.79,.236,red,3.268)
      put(0,2.976,p=>portal(p,'都护军堡',wood,false,1.658))
      for(const k of sides){
        for(const j of sides)put(k*3.798,j*2.808,p=>{
          block(p,.565,.549,0,1.935,clay)
          block(p,.553,.541,1.933,.666,'#9a7352','camp')
          roof(p,.697,.699,2.574,.613,'gate',slate)
        })
        put(k*2.459,-1.882,p=>standard(p,teal,2.603,k))
        for(const z of [-.472,1.494])put(k*2.393,z,p=>{
          const front=near(p),a=p(0,.738,1.276),b=p(0,-.738,1.276)
          path(corners(shift(p,.075,.064),.975,.791),shadow)
          for(const t of [-front,front])path([p(-.919,t*.751),p(.919,t*.751),t>0?a:b],
            '#decca2',wood,stroke(.028))
          if(front>0)path([p(-.292,.752),p(.292,.752),p(0,.746,.976)],ink)
          const right=p(1,0)[1]>p(-1,0)[1]?1:-1
          for(const i of [-right,right]){
            path([p(i*.919,-.751),p(i*.919,.751),a,b],i===right?'#c2a677':'#ead9b4',wood,stroke(.024))
            if(detail)for(const t of sides)line(p(0,t*.43,1.276),p(i*.945,t*.431),'#876449',stroke(.031))
          }
          line(a,b,wood,stroke(.052))
        })
      }
    }
  }

  // 新村地物由本轮地籍直接标出，与常设城镇、玩家营造的同名地物分别绘制。
  function tuft(p,size){
    const rays=[]
    for(let j=-2;j<=2;j++)rays.push([p(0,0),p(size*j*.25,.018,size*(.68+rand()*.42-.116*Math.abs(j)))])
    strokes(rays,'#827743b8',stroke(.027))
  }
  function stones(p){
    // 与远山分开处理。低矮石块按相机朝向显示两面，外圈散落几粒碎砾。
    const k=near(p),i=p(1,0)[1]>p(-1,0)[1]?1:-1
    const a=p(-.366*i,.187*k),b=p(.243*i,.259*k),c=p(.437*i,-.123*k)
    const u=p(-.262*i,.138*k,.214),v=p(.176*i,.181*k,.318),t=p(.251*i,-.135*k,.261)
    spot(p(.044,.061),.472*scale,.218*scale,'#83563550')
    path([a,b,v,u],'#97816d','#796453',stroke(.018))
    path([b,c,t,v],'#776558','#675648',stroke(.017))
    path([u,p(-.173*i,-.112*k,.343),t,v],'#c6b18e','#88725c',stroke(.017))
    if(detail){
      line(u,v,'#e5c699',stroke(.024))
      for(let j=0;j<8;j++)spot(p(.438*Math.cos(j*.774),.358*Math.sin(j*.774)),
        scale*(.038+.044*rand()),scale*.037,pick(['#947964','#aa8d6d','#796658']))
    }
  }
  function pond(p,w,d){
    const ring=[],n=40,phase=rand()*tau
    for(let j=0;j<n;j++){
      const a=j*tau/n, r=.86+.083*Math.sin(3*a+phase)+.047*Math.cos(7*a)+.042*rand()
      ring.push([w*r*Math.cos(a),d*r*Math.sin(a)])
    }
    const edge=r=>ring.map(([x,z])=>p(x*r,z*r))
    path(edge(1.025),'#c5a36d')
    path(edge(.96),'#a59f66')
    path(edge(.917),'#eed6a3')
    path(edge(.871),tint(p(-w,-d),p(.34*w,d),'#7aaaa4','#a1c2a2'),'#778468',stroke(.032))
    path(edge(.752),'#51939666')
    path(edge(.528),'#47879340')
    for(let i=0;i<14;i++){
      const [x,z]=ring[(i*11)%n],f=rand()*.684
      line(p(x*f-.064*w,z*f),p(x*f+.089*w,z*f),'#ecedcb96',stroke(.024))
    }
    if(!detail)return
    for(let j=0;j<n;j+=2){
      const [x,z]=ring[j]
      if(j%6)tuft(shift(p,x*.934,z*.934),.228+.245*rand())
      else spot(p(x*.956,z*.956),scale*.134,scale*.073,'#8e7853b5')
    }
  }
  function thatch(p,w,d,y,h){
    const k=near(p),count=Math.max(9,Math.round(w*(detail?19:6)))
    const rim=(x,z)=>p(x*w,z*d,y+.055*Math.sin(7*x+z)-.065*(1-x*x))
    const top=x=>p(x*w*.898,0,y+h+.052*Math.sin(4*x))
    for(const i of sides)path([rim(i,-1),rim(i,1),top(i)],'#a67245',wood,stroke(.033))
    for(const t of [-k,k]){
      const e=[],r=[],straw=[],dark=[]
      for(let j=0;j<=count;j++){
        const a=j*2/count-1,q=rim(a,t),ridge=top(a)
        q[1]+=rand()*.096*scale
        e.push(q);r.push(ridge)
        if(detail)(j%3?straw:dark).push([q,ridge])
      }
      path(r.concat(e.slice().reverse()),tint(top(0),rim(0,t),'#aa7441',t===k?'#d6984d':'#e2b464'),wood,stroke(.038))
      if(detail){
        strokes(straw,'#f1cd817a',stroke(.029));strokes(dark,'#8657337d',stroke(.021))
        const fringe=e.map(([x,y])=>[[x,y-.115*rise],[x+.018*scale,y+.048*rise]])
        strokes(fringe,'#8d5c32ce',stroke(.014))
        for(const v of [.36,.69]){
          const row=r.map(([x,y],j)=>[x+(e[j][0]-x)*v,y+(e[j][1]-y)*v])
          path(row,null,'#735431b5',stroke(.046))
          path(row.map(([x,y])=>[x,y-.036*rise]),null,'#e8ba75',stroke(.023))
        }
        for(const i of [-.71,0,.71])line(top(i),rim(i,t),'#735236',stroke(.044))
      }
    }
    line(top(-1.073),top(1.073),wood,stroke(.095))
    if(detail)for(const a of [-.86,-.47,.19,.84]){
      const x=w*.898*a
      for(const i of sides)line(p(x,.186*i,y+h*.855),p(x,-.131*i,y+h+.14),wood,stroke(.054))
    }
  }
  function hut(p,office){
    const w=office?1.819:.986,d=office?.845:.769,h=office?1.674:1.215
    const k=near(p),sx=p(1,0)[1]>p(-1,0)[1]?1:-1
    const f=(x,y)=>p(x,d*k,y)
    if(office&&k<0)standard(shift(p,-2.071,.972),'#a34c32',2.566,1)
    block(p,w,d,0,h,office?'#e4c595':pick(['#dfb888','#c48e60','#d4a673']))
    path(faceRect(f,0,h*.795,w,h*.189),'#58321f42')
    path(faceRect(f,0,0,w,.132),'#917153')
    const shut=(x,r)=>{
      path(faceRect(f,x,h*.36,r,h*.327),'#655142',wood,stroke(.064))
      for(let j=-1;j<=1;j++)line(f(x+j*r*.51,h*.36),f(x+j*r*.51,h*.687),'#ca965b',stroke(.026))
      line(f(x-r-.045,h*.347),f(x+r+.045,h*.347),wood,stroke(.071))
    }
    if(k>0){
      const x=office?0:-.307,r=office?.407:.297
      path(faceRect(f,x,.013,r,h*.802),ink,'#73462b',stroke(.071))
      for(let j=-2;j<=2;j++)
        path(faceRect(f,x+r*j*.369,.041,r*.163,h*.704),office?'#894532':'#98613d')
      for(const v of [.196,.555,.784])line(f(x-r-.046,h*v),f(x+r+.046,h*v),wood,stroke(.047))
      if(office){
        for(const i of sides){
          shut(i*1.086,.342)
          line(p(i*1.541,d+.249),p(i*1.541,d+.249,h),wood,stroke(.109))
          block(shift(p,i*1.541,d+.249),.108,.113,0,.173,'#ad8d68')
        }
        line(f(0,.054),f(0,h*.701),ink,stroke(.035))
      }else shut(.457,.226)
      block(shift(p,x,d+.135),r+.14,.149,0,.066,'#c7aa86')
    }else if(office){
      for(const j of sides)shut(j*.768,.328)
      for(let j=-2;j<=2;j++)line(f(j*.798,h*.777),f(j*.798,h*.88),wood,stroke(.111))
    }else shut(0,.212)
    if(detail){
      const side=(z,y)=>p(w*sx,z,y)
      for(let i=0;i<12;i++){
        const a=rand()*1.5-.75,b=rand()*.723+.083
        line(side(a*d,b*h),side((a+.169)*d,b*h),'#6f472846',stroke(.025))
      }
      for(const face of [side,f]){
        const r=face===side?d:w
        path([face(-r*.796,h*.77),face(-r*.707,h*.506),face(-r*.773,h*.418),
          face(-r*.621,h*.21)],null,'#8755369a',stroke(.021))
      }
    }
    thatch(p,w+.221,d+.262,h,office?.874:.705)
    if(office&&k>0){
      const ledge=(x,y)=>p(x,d+.269,y)
      plaque(ledge,'里正草堂',h-.314,.758)
      for(const i of sides)lantern(ledge,i*1.517,h-.477,.117)
      standard(shift(p,-2.071,.972),'#a34c32',2.566,1)
      wares(shift(p,1.051,1.112),.513,'desk')
    }else if(k>0){
      const rung=(x,h)=>p(.89+x,1.331-.238*h,h)
      for(const i of sides)line(rung(.124*i,0),rung(.124*i,1.569),wood,stroke(.045))
      for(let i=0;i<6;i++)line(rung(-.154,i*.226+.185),rung(.154,i*.226+.185),wood,stroke(.033))
      for(let i=0;i<3;i++){
        const q=shift(p,-.981,1.1+.061*Math.sin(4*i),.064+i*.097)
        line(q(-.263,0),q(.261,0),wood,stroke(.109))
        spot(q(.261,0),scale*.051,scale*.051,'#e6bd78')
      }
    }
  }
  function rubble(p){
    const front=near(p),right=p(1,0)[1]>p(-1,0)[1]?1:-1
    const broken=(face,profile)=>{
      const edge=profile.map(([x,h])=>face(x,h))
      path([face(profile[0][0],0),...edge,face(profile.at(-1)[0],0)],
        tint(face(0,1.022),face(0,.147),'#d19f6f','#ae7853'),wood,stroke(.024))
      path(edge,null,'#f0c48a',stroke(.094))
      if(detail){
        for(let j=1;j<profile.length;j++) {
          const [x,h]=profile[j],q=(profile[j-1][0]+x)*.5
          if(h>.47)path([face(q,h*.766),face(q+.051,h*.621),face(q-.035,h*.346)],null,'#78472d88',stroke(.02))
        }
      }
    }
    const end=k=>{
      const f=(x,h)=>p(x,k*.811,h)
      if(k<0)broken(f,[[-1,.59],[-.581,.546],[-.532,.782],[-.297,.71],[.058,.863],[.37,.728],[.49,1.18],[.813,1.13],[1,.861]])
      else {
        broken(f,[[-1,.82],[-.69,.833],[-.58,.532],[-.173,.301],[-.16,.086]])
        broken(f,[[.538,.255],[.61,.594],[.817,.489],[1,.661]])
      }
    }
    const side=k=>broken((z,h)=>p(k*1.014,z,h),[[-.807,k>0?.875:.59],[-.57,.551],
      [-.277,.315],[.21,.18],[.495,.437],[.704,.607],[.807,k>0?.654:.82]])
    path(corners(p,1,.807),'#7b503f87')
    end(-front);side(-right)
    if(detail)for(let i=0;i<26;i++){
      const x=rand()*1.834-.911,z=rand()*1.48-.739
      const u=rand()*.119+.038,v=rand()*.066+.021
      block(shift(p,x,z),u,v,0,.056+rand()*.081,pick(['#9f7656','#c39670','#b07d55']))
    }
    line(p(-.861,-.683),p(-.664,-.679,1.44),ink,stroke(.139))
    line(p(-.68,-.683,1.202),p(.825,.533,.198),'#70432f',stroke(.152))
    end(front);side(right)
    if(detail)for(let i=0;i<7;i++)
      block(shift(p,rand()*1.759-.913,.941+.305*rand()),.099,.078,0,.106,'#c29064')
  }
  function ragTent(p){
    const k=near(p),right=p(1,0)[1]>p(-1,0)[1]?1:-1
    const peak=(z)=>p(-.056,z*.942,1.556+.071*z)
    const hem=(x,z)=>p(x*1.094,z*.944,.089)
    for(const side of [-k,k])path([hem(-1,side),hem(1,side),peak(side)],'#dec595',wood,stroke(.031))
    for(const i of [-right,right]){
      const dye=i===right?'#bd966e':'#e1c495'
      path([hem(i,-1),peak(-1),peak(1),hem(i,1)],dye,wood,stroke(.033))
      if(detail){
        for(const z of [-.74,-.195,.388,.8])line(hem(i,z),peak(z),'#77624988',stroke(.022))
        const patch=[p(i*.421,-.142,.911),p(i*.426,.268,.915),p(i*.691,.351,.553),p(i*.687,-.131,.538)]
        path(patch,'#84543e82','#8060409c',stroke(.018))
        for(let j=0;j<4;j++)line(p(i*.396,j*.094-.096,.955),p(i*.469,j*.094-.091,.858),'#ddc392',stroke(.019))
      }
    }
    if(k>0){
      path([p(-.548,.956),p(.469,.956),p(-.053,.95,1.158)],'#55443c')
      path([p(.537,.97),p(-.049,.961,1.384),p(.717,.96,.274)],'#f1dca8',wood,stroke(.021))
    }
    line(peak(-1.158),peak(1.106),ink,stroke(.048))
    for(const i of sides)for(const side of sides){
      line(p(i*.627,side*.709,.717),p(i*1.3,side*1.133),'#926c42',stroke(.022))
      line(p(i*1.298,side*1.13),p(i*1.259,side*1.113,.163),wood,stroke(.066))
    }
  }
  function ragStall(p){
    wares(shift(p,-.123,.286),.81,'spice')
    const beam=(x,z)=>p(x,z,1.336-.245*z-.085*x*x+.041*x)
    for(const k of sides)for(const t of sides)
      line(p(k*.976,t*.68),beam(k*1.021,t*.67),wood,stroke(.055))
    for(const j of [-1,0,1])line(beam(-1.193,j*.741),beam(1.188,j*.741),ink,stroke(.076))
    for(let i=0;i<8;i++){
      if(i===1)continue
      const x=i*.29-1.161,q=x+.291,r=i===5?.457:.809
      path([beam(x,-.816),beam(q,-.816),beam(q,r),beam(x+.087,r+.153),beam(x,r)],
        i%2?'#718680':'#637978',wood,stroke(.014))
    }
    path([beam(-.047,-.517),beam(.342,-.483),beam(.32,.094),beam(-.131,-.085)],'#b39061',wood,stroke(.015))
    if(detail)for(const i of [-.86,.927])line(beam(i,-.869),beam(i,.818),'#eed1a472',stroke(.024))
  }
  function defence(item,p,w,d){
    const {label}=item,stage=item.wallStage??item.stage,gate=item.kind==='gate',k=near(p)
    const brick=stage===3, height=brick?2.931:2.067
    const f=(x,y)=>p(x,(stage===1?.088:d)*k,y)
    const pier=1.615
    path(corners(shift(p,.084,.189),w,d+.077),shadow)
    if(stage===1){
      const logs=(left,right)=>{
        const n=Math.max(2,Math.round((right-left)/.242)),r=(right-left)/n
        for(let i=0;i<n;i++){
          const x=left+r*(i+.5), h=1.274+rand()*.319
          path([f(x-r*.505,0),f(x-r*.506,h-.217),f(x,h),f(x+r*.503,h-.225),f(x+r*.507,0)],
            i%2?'#ac7446':'#985730',ink,stroke(.023))
          if(detail){
            path([f(x-r*.473,h-.207),f(x,h),f(x+r*.508,h-.234)],'#d7a66b')
            line(f(x-r*.266,.121),f(x-r*.266,h-.246),'#e0ab6e99',stroke(.026))
          }
        }
        for(const y of [.308,.997]){
          line(f(left,y),f(right,y),wood,stroke(.113))
          if(detail){
            line(f(left,y+.039),f(right,y+.039),'#c79762',stroke(.023))
            for(let i=0;i<n;i+=3){
              const x=left+r*(i+.574)
              for(const q of sides)line(f(x-.065,y+q*.091),f(x+.065,y-q*.091),'#d6af75',stroke(.026))
            }
          }
        }
      }
      if(!gate)return logs(-w,w)
      logs(-w,-pier);logs(pier,w)
      for(const i of sides)for(const j of sides){
        const q=shift(p,1.786*i,.283*j)
        block(q,.113,.121,0,2.138,'#855337')
        block(q,.137,.149,0,.238,'#9b8163')
        for(const h of [.286,1.523,1.846])block(q,.122,.132,h,.077,'#d2a06b')
      }
      line(f(-2.187,1.966),f(2.187,1.966),wood,stroke(.184))
      for(const i of sides)line(f(1.8*i,1.394),f(1.172*i,1.959),wood,stroke(.115))
      thatch(p,2.247,.649,2.089,.532)
      plaque(f,label,1.86,.49)
      return
    }
    function courses(start,end){
      const r=(end-start)*.5,c=(end+start)*.5
      block(shift(p,c,0),r+.008,d,0,height,brick?'#8c8982':'#d2a36d')
      path(faceRect(f,c,0,r,height),tint(f(0,height),f(0,0),brick?'#a6a195':'#e3b57f',brick?'#6c6863':'#ae7850'))
      if(detail){
        const n=brick?12:5,dy=height/n,rows=[]
        for(let j=0;j<n;j++){
          const y=j*dy
          rows.push([f(start,y),f(end,y)])
          if(brick){
            for(let x=start+(j%2?.31:.628);x<end;x+=.628)
              rows.push([f(x,y),f(x,y+dy)])
          }else for(let i=0;i<3;i++){
            const x=r*(rand()*1.733-.865)+c,v=y+rand()*dy
            line(f(x,v),f(Math.min(x+.174,end),v),'#77482a35',stroke(.036))
          }
        }
        strokes(rows,brick?'#463e375e':'#ebd3ae8e',stroke(.015))
      }
      if(!brick){
        const n=Math.ceil(r/.979)
        for(let j=0;j<n;j++){
          const x=start+(j+.5)*(end-start)/n
          path([f(x-.149,0),f(x-.074,height),f(x+.067,height),f(x+.098,0)],'#ad764984')
        }
      }
      line(f(start,.143),f(end,.143),brick?'#564d48':'#805338',stroke(.161))
    }
    function parapet(start,end){
      const n=Math.max(1,Math.round((end-start)/.884)),step=(end-start)/n
      line(f(start,height),f(end,height),brick?'#554d48':'#996342',stroke(.131))
      for(let j=0;j<n;j++){
        const x=start+(j+.5)*step,t=shift(p,x,d*k*.429),cap=brick?.442:.328
        block(t,step*.326,.174,height,cap,brick?'#928e8a':'#d6a673')
        if(brick&&detail)line(f(x,height+.121),f(x,height+.292),ink,stroke(.056))
        line(t(-step*.346,0,height+cap),t(step*.346,0,height+cap),brick?'#554942':'#b07c51',stroke(.098))
      }
    }
    if(!gate){
      courses(-w,w)
      parapet(-w,w)
      return
    }
    // 券洞不填底色，门下仍能看到贯穿县境的原路。
    const spring=brick?1.305:1.174, vault=brick?1.074:.512
    const arc=(i,b=0,z=k)=>p(-(pier+b)*Math.cos(i*Math.PI/16),d*z,spring+(vault+b)*Math.sin(i*Math.PI/16))
    for(const i of sides){
      const q=shift(p,i*(pier+w)*.5,0)
      block(q,(w-pier)*.5,d,0,height,brick?'#817970':'#bf905e')
    }
    for(let j=0;j<16;j++)path([arc(j),arc(j+1),arc(j+1,0,-k),arc(j,0,-k)],'#67513e')
    const opening=Array.from({length:17},(_,i)=>arc(i))
    path([...opening,f(pier,height),f(-pier,height)],brick?'#8c8881':'#d6a06c',wood,stroke(.021))
    courses(-w,-pier);courses(pier,w)
    path(corners(p,w,d,height),brick?'#ab9f8d':'#dbb47f')
    const edge=brick?'#ccc1ae':'#a2734b'
    for(let j=0;j<16;j++)
      path([arc(j),arc(j+1),arc(j+1,.176),arc(j,.176)],edge,wood,stroke(.011))
    for(const i of sides)line(f(i*(pier+.084),0),f(i*(pier+.084),spring),edge,stroke(.164))
    parapet(-w,-1.628);parapet(1.628,w)
    const base=shift(p,0,0,height)
    if(brick){
      hall(base,1.832,.897,1.168,'yamen','',slate,2,.082)
      plaque(f,label,height-.131,.521)
      for(const i of sides){
        standard(shift(base,i*1.925,0),red,1.942,i)
        lantern((x,y)=>base(x,.855*k,y),i*1.226,1.902,.159)
      }
    }else if(terrain.isV3){
      hall(base,2.08,1.19,1.17,'yamen','',slate,1,.092)
      plaque(f,label,height-.092,.79)
      for(const i of sides){
        standard(shift(base,i*2.11,0),red,1.79,i)
        lantern((x,y)=>base(x,1.02*k,y),i*1.412,.853,.15)
      }
    }else{
      for(const i of sides)for(const j of sides)
        line(base(1.313*i,.348*j),base(1.313*i,.348*j,1.017),wood,stroke(.109))
      for(const y of [.072,.371])line(f(-1.464,height+y),f(1.464,height+y),wood,stroke(.082))
      roof(base,1.65,.733,1.002,.534,'gate')
      plaque(f,label,height+.164,.533)
    }
  }
  function beacon(p,w,d){
    const r=Math.min(w,d)*.72
    block(p,r,r,0,.45,'#a68e72')
    block(p,r*.84,r*.84,.45,2.05,'#c99c6e')
    block(p,r*.92,r*.92,2.5,.28,'#8f785f')
    for(const sx of sides)for(const sz of sides)block(shift(p,sx*r*.68,sz*r*.68),.22,.22,2.78,.32,'#b88c5e')
    spot(p(0,0,2.92),scale*.28,scale*.16,'#3a2e28')
    spot(p(0,0,3.02),scale*.18,scale*.2,'#c74d2c')
    standard(shift(p,r*.45,0),red,4.05,1)
  }
  function cliffRock(p,w,d){
    const tone=terrain.countyMap?.biome?.palette?.cliff||'#85725e'
    const r=Math.max(w,d)*.85,h=Math.max(1.6,r*1.15)
    path([p(-r,.4*d,0),p(-r*.45,-.3*d,h),p(r*.35,-.2*d,h*.92),p(r,.45*d,0)],tint(p(0,0,h),p(0,0,0),tone,'#594d42'),ink,stroke(.03))
    path([p(-r*.45,-.3*d,h),p(0,.1*d,h*.55),p(r*.35,-.2*d,h*.92)],'#d9c5a644')
    line(p(-r*.45,-.3*d,h),p(r*.35,-.2*d,h*.92),'#3f352d',stroke(.04))
  }
  function settlement(item,p,w,d){
    const {kind}=item
    if(kind==='wall'||kind==='gate')return defence(item,p,w,d)
    if(kind==='tree')return tree(p,.655,item)
    if(kind==='rock')return stones(p)
    if(kind==='hill')return hill(p,Math.max(w,d),.9)
    if(kind==='cliff')return cliffRock(p,w,d)
    if(kind==='beacon'){
      const d2=getDraw2D()
      if(terrain.isV3&&d2?.drawBeacon){
        noteLantern(p(0,0,3.2),Math.max(20,scale*1.9))
        d2.drawBeacon(ctx,p(0,0),Math.max(.55,scale*.55),detail)
        return
      }
      noteLantern(p(0,0,3.0),Math.max(20,scale*1.8))
      return beacon(p,w,d)
    }
    if(['house','shop','inn','temple','store','camp','mill'].includes(kind)||(kind==='yamen'&&item.label!=='里正草堂'))
      return structure(item,p,w,d,true)
    spot(p(.098,.062),scale*w*.92,scale*d*.514,'#b38b6030')
    path(corners(shift(p,.134,.105),w*.755,d*.586),shadow)
    if(detail){
      for(let i=0;i<14;i++){
        const x=(rand()-.5)*w*1.839,z=(rand()-.5)*d*1.822
        spot(p(x,z),scale*.089,scale*.04,'#835a3b55')
      }
      tuft(shift(p,-w*.686,d*.76),.344)
    }
    if(kind==='hut'||kind==='yamen')hut(p,kind==='yamen')
    else if(kind==='well')well(p)
    else if(kind==='ruin')rubble(p)
    else if(kind==='tent')ragTent(p)
    else if(kind==='stall')ragStall(p)
  }
  function structure(item,p,w,d,skipFront=false){
    const {kind,label=''}=item
    if(item.front&&!skipFront)return settlement(item,p,w,d)
    if(kind==='scaffold'){
      const d2=getDraw2D()
      const pt=p(0,0)
      if(d2?.drawScaffold){d2.drawScaffold(ctx,pt,item.w||3,item.d||3,item.progress??.5,scale);return}
      const pw=Math.max(10,(item.w||3)*scale*.42),ph=Math.max(8,(item.d||3)*scale*.38)
      path([[pt[0]-pw*.4,pt[1]],[pt[0]+pw*.4,pt[1]],[pt[0]+pw*.4,pt[1]-ph*(item.progress??.5)],[pt[0]-pw*.4,pt[1]-ph*(item.progress??.5)]],'#ca9862b8',wood,1)
      for(const sx of [-pw*.5,0,pw*.5])line([pt[0]+sx,pt[1]],[pt[0]+sx,pt[1]-ph-4],wood,Math.max(1,scale*.08))
      return
    }
    if(kind==='live-caravan'){
      const d2=getDraw2D(),pt=p(0,0),cv=item.entity||item
      const cKind=(cv.isPublic||cv.good==='粮')?'cart':'camel'
      const cScale=Math.max(.55,Math.min(1.5,scale*.065))
      const label=detail&&scale>11?(cv.firm||''):''
      if(d2?.drawCamelCart){d2.drawCamelCart(ctx,pt[0],pt[1],cScale,cKind,label);return}
      spot(pt,scale*.65,scale*.28,shadow)
      path([[pt[0]-scale*.45,pt[1]-scale*.12],[pt[0]+scale*.45,pt[1]-scale*.12],[pt[0]+scale*.45,pt[1]-scale*.46],[pt[0]-scale*.45,pt[1]-scale*.46]],cKind==='cart'?'#7d553b':'#b48755',ink,.8)
      return
    }
    if(kind==='live-walker'){
      if(scale<4)return
      const pt=p(0,0),ent=item.entity||item
      const r=Math.max(1.2,Math.min(5.2,.14*scale))
      const raw=ent.color
      const body=typeof raw==='number'?'#'+raw.toString(16).padStart(6,'0'):(raw||'#74816d')
      spot(pt,r*1.15,r*.46,shadow)
      spot([pt[0],pt[1]-r*1.1],r*.72,r*.92,body)
      spot([pt[0],pt[1]-r*2.25],r*.56,r*.6,'#d2a179')
      spot([pt[0],pt[1]-r*2.65],r*.6,r*.35,ent.isFarmer?'#d8b376':ink)
      return
    }
    if(kind==='walker'){
      if(scale<10)return
      const [x,y]=p(0,0),r=(.115+.04*rand())*scale
      spot([x,y],r*1.43,r*.51,shadow)
      const shade=pick(['#8e4637','#5b7677','#864d38','#555660','#b58a49'])
      line([x,y],[x,y-r*1.77],ink,r*1.01)
      path([[x-r*.82,y-r*3.89],[x+r*.82,y-r*3.89],[x+r*1.28,y-r*.84],[x-r*1.28,y-r*.84]],shade,ink,.45)
      line([x-r,y-r*2.4],[x+r,y-r*2.4],wood,.3*r)
      line([x-r*.67,y-r*3.8],[x+r*.67,y-r*2.86],'#f7efd68f',.27*r)
      spot([x,y-r*4.36],r*.81,r*.92,'#bd845a')
      spot([x,y-r*4.88],r*.89,r*.65,ink)
      return
    }
    if(kind==='tree')return tree(p,Math.max(.61,Math.min(1.16,w*1.66)),item)
    if(kind==='hill')return hill(p,w,1.09)
    if(kind==='rock')return hill(p,w,.44)
    path(corners((u,v)=>p(u+.23,v+.16),w*1.04,d*1.04),shadow)
    if(label.includes('毡帐')){
      const rim=(i,h=1.05)=>p(.76*w*Math.cos(i*tau/12),.76*d*Math.sin(i*tau/12),h)
      const apex=p(0,0,1.96)
      for(let i=0;i<12;i++){
        const a=rim(i),b=rim(i+1)
        if(a[0]<b[0])continue
        path([a,b,rim(i+1,0),rim(i,0)],i===2?wood:'#e0c5a2','#997f62',.71)
        line(rim(i,.16),rim(i+1,.16),'#967357',.093*scale)
      }
      for(let i=0;i<12;i++)path([rim(i),rim(i+1),apex],i%2?'#d4b191':'#e5cbaa','#9e856d',.71)
      line(apex,p(0,0,2.39),wood,.078*scale)
      return
    }
    if(label==='南关茶摊'){
      const dye=pick(['#567b79','#ac5840','#537384','#b27b41'])
      block(p,w*.74,d*.5,0,.49,'#b78454')
      for(const k of [-1,0,1]){
        spot(p(k*.58,0,.53),scale*.24,scale*.15,'#a87c46')
        for(let i=-1;i<=1;i++)spot(p(k*.58+i*.11,0,i===0?.68:.61),scale*.088,scale*.081,['#a85d39','#e0b436','#81915a'][k+1])
      }
      for(const k of sides)for(const v of sides)line(p(w*k*.91,d*v*.83),p(w*k*.91,d*v*.83,1.43),wood,.066*scale)
      for(const k of sides)path([p(-w,k*d,1.4),p(w,k*d,1.4),p(w,0,1.74),p(-w,0,1.74)],dye,ink,.75)
      return
    }
    if(d<.24||label.endsWith('院墙')){
      block(p,w,d,0,.81,clay)
      const k=near(p)
      if(detail){
        const n=Math.ceil(w/1.13)
        for(let j=0;j<=n;j++){
          const x=w*(j*2/n-1)
          line(p(x,d*k),p(x,d*k,.92),'#af7956',scale*.105)
        }
        line(p(-w,d*k,.127),p(w,d*k,.127),'#9e7756',scale*.098)
      }
      for(const s of [-k,k])
        path([p(-w,0,.98),p(w,0,.98),p(w,d*s*1.26,.832),p(-w,d*s*1.26,.832)],'#85796c',ink,Math.max(.71,.024*scale))
      return
    }
    const gate=kind==='gate'
    if(gate||kind==='wall'){
      const wStage=item.wallStage??item.stage??(item.tool?2:2)
      const isCorner=!!item.corner&&!gate
      if(wStage===1){
        const k=near(p),f=(x,y)=>p(x,.088*k,y)
        const logs=(left,right)=>{
          const n=Math.max(2,Math.round((right-left)/.24)),r=(right-left)/n
          for(let i=0;i<n;i++){
            const x=left+r*(i+.5),lh=1.32+rand()*.28
            path([f(x-r*.5,0),f(x-r*.5,lh-.2),f(x,lh),f(x+r*.5,lh-.2),f(x+r*.5,0)],i%2?'#ac7446':'#985730',ink,stroke(.022))
            if(detail)line(f(x-r*.25,.12),f(x-r*.25,lh-.24),'#e0ab6e99',stroke(.024))
          }
          for(const y of [.32,1.0])line(f(left,y),f(right,y),wood,stroke(.11))
        }
        if(!gate){
          logs(-w,w)
          if(isCorner){
            block(p,.32,.32,0,1.95,'#855337')
            line(p(0,0,1.95),p(0,0,2.35),wood,stroke(.06))
          }
          return
        }
        const pier=Math.min(w*.58,1.5)
        logs(-w,-pier);logs(pier,w)
        for(const i of sides)block(shift(p,(pier+.15)*i,0),.12,.14,0,2.1,'#855337')
        line(f(-w,1.95),f(w,1.95),wood,stroke(.16))
        thatch(p,Math.min(w*1.05,2.2),.62,2.05,.52)
        plaque(f,label||'木栅门',1.82,.48)
        return
      }
      const brick=wStage===3
      const wallTone=brick?'#8c8982':clay
      const wallTop=brick?'#aba394':'#e4bd8c'
      const h=brick?(item.tool?3.2:3.95):(item.tool?2.84:3.77)
      const curtain=!gate&&!label.includes('楼')&&!item.tool
      if(curtain&&!brick){
        const k=p(0,1)[1]>p(0,-1)[1]?1:-1
        const f=(u,y)=>p(u,k*d,y)
        const width=w+.018
        path([f(-width,0),f(width,0),f(width,h),f(-width,h)],tint(f(0,h),f(0,0),'#dbaf7d','#c39064'))
        path(corners(p,width,d,h),'#e4bd8c')
        if(detail){
          path(faceRect(f,0,0,width,.43),'#a98468')
          for(let i=0;i<12;i++){
            const x=width*(rand()*1.63-.83),y=rand()*2.67+.65
            line(f(x,y),f(x+.11+rand()*.28,y),'#a66e4147',scale*(.014+rand()*.057))
          }
          for(let i=0;i<4;i++)
            line(f(-width,i*.74+.51),f(width,i*.74+.51),'#f4dbac61',scale*.018)
        }
        for(const y of [.18,h-.05])line(f(-width,y),f(width,y),'#947158',Math.max(1,scale*.117))
      }else if(brick&&!gate){
        const k=near(p),f=(u,y)=>p(u,k*d,y)
        block(p,w,d,0,h,wallTone)
        path(faceRect(f,0,0,w,h),tint(f(0,h),f(0,0),'#a6a195','#6c6863'))
        path(corners(p,w,d,h),wallTop)
        if(detail){
          const rows=[]
          for(let j=0;j<8;j++){
            const y=j*(h/8)
            rows.push([f(-w,y),f(w,y)])
            for(let x=-w+(j%2?.28:.56);x<w;x+=.56)rows.push([f(x,y),f(x,y+h/8)])
          }
          strokes(rows,'#463e375e',stroke(.016))
        }
        line(f(-w,.15),f(w,.15),'#564d48',stroke(.14))
      }else block(p,w,d,0,h,wallTone)
      if(gate){
        const sign=p(0,1)[1]>p(0,-1)[1]?1:-1
        const r=w*.57
        const opening=[p(-r,d*sign)]
        for(let i=0;i<=18;i++){
          const a=Math.PI*i/18
          opening.push(p(-r*Math.cos(a),d*sign,h*(.424+.46*Math.sin(a))))
        }
        opening.push(p(r,d*sign))
        path(opening,tint(p(0,d*sign,h*.84),p(0,d*sign),'#493931','#987356'),brick?'#ccc1ae':'#b79778',Math.max(1,.357*scale))
        path(opening,null,ink,Math.max(.7,.041*scale))
        const f=(x,y)=>p(x,d*sign,y)
        if(detail){
          ctx.save()
          ctx.beginPath()
          for(const a of opening)ctx.lineTo(...a)
          ctx.closePath();ctx.clip()
          const center=f(0,0),offset=(center[0]-p(0,0)[0])*.67
          const inner=opening.map(([x,y])=>[center[0]+(x-center[0])*.87-offset,
            center[1]+(y-center[1])*.86-h*.044*scale])
          path(inner,tint(f(0,h*.77),center,'#ad865e','#e8c995'))
          const road=(x,t)=>p(x,d*sign*(1-t),0)
          path([road(-r,0),road(r,0),road(r,1.45),road(-r,1.45)],
            tint(center,road(0,1.45),'#ddc49f','#a28367'))
          for(let j=0;j<5;j++)
            line(road(-r,j*.29),road(r,j*.29),'#a3836466',scale*.018)
          ctx.restore()
        }
        if(detail)for(let i=0;i<=18;i++){
          const a=Math.PI*i/18
          const seam=b=>p(-(r+b)*Math.cos(a),d*sign,h*.424+(.46*h+b)*Math.sin(a))
          line(seam(0),seam(.172),'#725b48',Math.max(.76,.022*scale))
        }
        for(const k of sides){
          if(detail)for(let j=0;j<5;j++)
            path(faceRect(f,k*(r+.096),h*.084*j,.105,h*.084),brick?'#9a958d':'#c6a587','#85614a',scale*.015)
          lantern(f,w*.81*k,h*.605,.204)
        }
      }
      if(gate||label.includes('楼')){
        block(p,w*.875,d*.71,h,1.46,brick?'#c8b79f':'#d6ae7d',kind)
        if(gate){
          const front=near(p)
          plaque((x,y)=>p(x,d*front,y),label||'城门楼',h-.033,w*.39)
          for(const s of sides)lantern((x,y)=>p(x,d*.792*front,y),w*s*.69,h+.966,.151)
        }
        roof(p,1.06*w,1.15*d,h+1.46,gate?1.36:1.07,kind,brick?slate:undefined)
        if(gate)for(const k of sides){
          const pole=k*(item.tool?w*.95:w+.753),z=near(p)*d*.37
          const flag=(a,b)=>p(pole+a*k,z,h+2.12+b)
          line(p(pole,z,h),flag(0,.21),wood,Math.max(.7,.058*scale))
          spot(flag(0,.21),scale*.066,scale*.085,'#c99146')
          path([flag(0,0),flag(.41,.041),flag(.96,-.082),flag(1.53,.083),
            flag(1.27,-.261),flag(1.55,-.523),flag(.88,-.634),flag(.45,-.556),flag(0,-.645)],red)
          if(detail)line(flag(.084,.003),flag(.084,-.598),'#d6a15a',scale*.032)
        }
      }else{
        const count=Math.max(1,Math.round(w*2/1.04))
        for(let j=0;j<count;j++){
          const i=w*((j+.5)*2/count-1)
          const s=(a,b,y)=>p(i+a,b,y)
          block(s,.314,.2,h,brick?.56:.51,brick?'#928e8a':'#e0b585')
          if(brick&&detail)line(s(0,d*.2,h+.12),s(0,d*.2,h+.34),ink,stroke(.05))
          line(s(-.34,0,h+(brick?.58:.526)),s(.34,0,h+(brick?.58:.526)),brick?'#554942':wood,Math.max(.95,.132*scale))
        }
        if(isCorner){
          if(brick){
            block(p,w*.95,d*.95,h,.82,'#88837c')
            roof(p,w*1.12,d*1.12,h+.82,.58,'gate',slate)
          }else{
            block(p,w*.95,d*.95,h,.42,'#bf8e5c')
            line(p(-w,0,h+.44),p(w,0,h+.44),wood,stroke(.1))
          }
        }
      }
      return
    }
    if(label.includes('宝塔')){
      for(let j=0;j<5;j++){
        const r=1.31-.156*j
        block(p,r,r,j*1.37,1.11,'#db995b','pagoda')
        roof(p,r+.56,r+.56,1.1+j*1.37,.62,'pagoda')
      }
      line(p(0,0,7.07),p(0,0,8.49),'#b28b48',Math.max(.9,.13*scale))
      for(let k=0;k<4;k++)spot(p(0,0,7.57+k*.222),scale*(.26-.045*k),scale*.107,'#bf8c41')
      return
    }
    if(label.includes('谷垛')){
      for(let k=-1;k<=1;k++)spot(p(k*.735,0,.39),scale*.39,scale*.48,'#c79048')
      return
    }
    const shop=kind==='shop'||kind==='inn'
    const floors=!item.small&&/楼|货栈|东市$|会馆|通远客栈|药局|文墨斋|绢行|南市布行/.test(label)?2:1
    const h=1.53,front=near(p),height=h*floors
    const depth=shop?d*.653:d*.84
    const entry=front>0 || !(item.tool || shop)
    for(let i=0;i<floors;i++)block(p,w*.87,depth,i*h,h,pick(['#e6c499','#e8cfa8','#edd7af']),kind,entry)
    roof(p,w*1.02,depth+.32,height,Math.min(1.23,.68*d),kind)
    if((shop||kind==='yamen'||kind==='temple'||kind==='store'||kind==='camp')&&entry){
      const f=(x,y)=>p(x,front*(depth+.218),y)
      if(!shop||floors===2){
        for(const k of sides)lantern(f,k*w*.696,height-.47)
        plaque(f,label,height-.325,w*.5)
      }
      if(shop)storefront(p,w,d,front,label||'商铺',floors===2,item.tool==='shop'&&item.private,item.tool==='shop'||terrain.isV3?variantOf('shop',item.x,item.z):-1)
    }
    if(kind==='mill'){
      if(clock!==0)animated=true
      if(layers)layer(item)
      else wheel(item)
    }
  }
  function wheel(item){
    const v3=terrain.isV3&&terrain.countyMap
    const offX=v3?(item.rotation===1?1.85:-1.85):-2.62
    const baseY=v3?Math.max(0,terrain.countyMap.heightAt(item.x,item.z))+1.05:1.17
    const center=cam.screen(item.x+offX,item.z,baseY)
    const rim=j=>{
      const a=clock*.53+j*tau/15
      return cam.screen(item.x+offX,item.z+Math.sin(a)*1.08,baseY+Math.cos(a)*1.08)
    }
    for(let i=0;i<15;i++){
      line(center,rim(i),wood,Math.max(.7,.049*scale))
      line(rim(i),rim(i+1),ink,Math.max(1,.121*scale))
    }
  }
  // 流水在建筑之下，水轮在磨坊之后、近岸屋舍之前。停稳后第二次绘制才保留
  // 两侧的静态笔触，滑动或切场景时立即归还画布。静景与无流水的镜头不建缓存。
  function release(){
    if(layers){
      for(const {sheet} of layers)sheet.width=sheet.height=0
      layers=null
    }
  }
  function layer(mill){
    const sheet=document.createElement('canvas')
    sheet.width=canvas.width;sheet.height=canvas.height
    ctx=sheet.getContext('2d')
    ctx.setTransform(screen.getTransform())
    ctx.lineJoin=ctx.lineCap='round'
    layers.push({sheet,mill})
  }
  function composite(){
    ctx=screen
    for(const {sheet,mill} of layers){
      if(mill)wheel(mill)
      // 位图已按设备像素烘好，不能重复应用缩放。
      ctx.save();ctx.resetTransform();ctx.drawImage(sheet,0,0);ctx.restore()
    }
  }

  function draw(seconds,moving,_plan,tintName){
    season=tintName||''
    const root=document.documentElement
    tod=root?.dataset?.tod||'day'
    weather=root?.dataset?.weather||''
    const d2=getDraw2D()
    // 低配设备只在镜头、营造物、时辰、天气或水纹变化时重画。
    const {x,z,size,a,p}=cam.view
    const signature=[terrain.revision,season,tod,weather,scaffolds.length,innerWidth,innerHeight,devicePixelRatio,x,z,size,a,p,moving,seconds===0].join('/')
    if(signature===last&&(!animated||Math.floor(seconds*9)===Math.floor(clock*9)))return
    const weatherMode=(!weather||weather==='clear')?(season==='winter'?'frost':'clear'):weather
    const hasMovingWeather=weatherMode==='sand'||weatherMode==='flood'||weatherMode==='frost'
    const liveEntities=[]
    scale=cam.scale()
    // 只让看得见的行旅唤醒画布。居民在走动时也不能把他们的旧位置烘入静态图层。
    let hasMovingEntity=false
    for(const le of sampleEntities(seconds)){
      const caravan=le.entity.kind==='caravan'
      if(!caravan&&scale<4)continue
      const [u,v]=cam.screen(le.x,le.z),pad=caravan?scale*3+24:scale+12
      if(u<-pad||u>innerWidth+pad||v<-pad||v>innerHeight+pad+2*scale*Math.cos(p))continue
      if(seconds!==0&&(caravan||le.mobile))hasMovingEntity=true
      liveEntities.push({kind:caravan?'live-caravan':'live-walker',x:le.x,z:le.z,w:1,d:1,entity:le.entity,y:v+.05})
    }
    const cache=signature===last&&animated&&!moving&&seconds!==0&&!hasMovingWeather&&!hasMovingEntity&&tod==='day'
    if(!cache)release()
    last=signature
    const budget=moving?530000:2200000
    const density=Math.min(1.75,devicePixelRatio||1,Math.sqrt(budget/(innerWidth*innerHeight)))
    const W=Math.round(innerWidth*density),H=Math.round(innerHeight*density)
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    ctx.setTransform(density,0,0,density,0,0)
    ctx.lineJoin=ctx.lineCap='round'
    clock=seconds
    detail=scale>15&&!moving
    lanterns.length=0
    const origin=cam.screen(0,0),east=cam.screen(1,0),south=cam.screen(0,1)
    dx=east[0]-origin[0];dz=south[0]-origin[0]
    tx=east[1]-origin[1];tz=south[1]-origin[1]
    rise=origin[1]-cam.screen(0,0,1)[1]
    const bTint=terrain.isV3&&terrain.countyMap&&d2?.biomeTint?d2.biomeTint(terrain.countyMap.config?.biome,season||'autumn',tod):null
    ctx.fillStyle=bTint?tint([0,0],[innerWidth*.52,innerHeight],bTint.paper,bTint.ground):tint([0,0],[innerWidth*.52,innerHeight],'#f2dfba','#e8c99c')
    ctx.fillRect(0,0,innerWidth,innerHeight)
    if(terrain.isV3&&v3Ground&&terrain.countyMap){
      const b=terrain.countyMap.bounds
      ctx.save()
      ctx.transform(dx,tx,dz,tz,origin[0],origin[1])
      ctx.drawImage(v3Ground,-b.halfX-.5,-b.halfZ-.5,b.w,b.d)
      ctx.strokeStyle='#7a634688'
      ctx.lineWidth=Math.max(.25,1.2/Math.max(1,scale))
      ctx.strokeRect(-b.halfX-.5,-b.halfZ-.5,b.w,b.d)
      ctx.restore()
      if(d2?.drawElevationBand)d2.drawElevationBand(ctx,cam,terrain.countyMap)
      if(bTint?.wash){ctx.fillStyle=bTint.wash;ctx.fillRect(0,0,innerWidth,innerHeight)}
    }
    // 水纹、磨轮、动态天气与可见行旅之外的笔触静止。
    if(seconds===0)animated=false
    else{
      let riverVisible=false
      if(terrain.isV3&&terrain.countyMap){
        const layout=terrain.countyMap,bz=layout.bounds.halfZ??55
        for(let rz=-bz;rz<=bz;rz+=4){
          const [u,v]=cam.screen(layout.riverX(rz),rz),pad=(layout.riverWidthAt(rz)+2)*scale
          if(u>-pad&&u<innerWidth+pad&&v>-pad&&v<innerHeight+pad){riverVisible=true;break}
        }
      }else{
        riverVisible=river.some(m=>{
          const [u,v]=cam.screen(m.x,m.z), pad=(m.w+1)*scale
          return u>-pad&&u<innerWidth+pad&&v>-pad&&v<innerHeight+pad
        })
      }
      animated=riverVisible||hasMovingWeather||hasMovingEntity
    }
    water()
    if(layers)return composite()
    if(cache){layers=[];layer()}
    const drawable=[]
    for(const item of records){
      const [u,v]=cam.screen(item.x,item.z)
      const extent=(item.w+item.d)*scale*.5+scale*1.7
      if(u<-extent||u>innerWidth+extent||v<-extent||v>innerHeight+extent+rise*9)continue
      const {kind,w,d}=item
      const flat=item.floor||kind==='road'||kind==='field'||kind==='farm'||kind==='canal'||kind==='pasture'||kind==='bridge'||(item.front&&kind==='pond')||
        (kind==='yamen'&&item.label==='河西县衙'&&w<2)||(kind==='camp'&&item.label==='西营'&&w<1)
      let angle=(kind==='bridge'?w>d:w<d)?Math.PI/2:0
      if(item.tool||item.front&&item.rotation!=null&&kind!=='wall'&&kind!=='road'&&kind!=='pond')angle=item.rotation*Math.PI/2
      else if(kind==='shop'||kind==='inn'){
        if(Math.abs(item.x)<6)angle=item.x<0?Math.PI/2:-Math.PI/2
        else if(Math.abs(item.z)<6)angle=item.z<0?0:Math.PI
      }
      const swap=Math.abs(Math.sin(angle))>.5
      drawable.push({item,flat,order:kind==='bridge'?1:0,
        point:local(item,angle),w:(swap?d:w)/2,d:(swap?w:d)/2,y:v})
    }
    for(let i=0;i<scaffolds.length;i++){
      const sc=scaffolds[i]
      if(!sc)continue
      const [u,v]=cam.screen(sc.x,sc.z)
      const ext=((sc.w||3)+(sc.d||3))*scale*.5+28
      if(u<-ext||u>innerWidth+ext||v<-ext||v>innerHeight+ext+rise*4)continue
      const item={kind:'scaffold',x:sc.x,z:sc.z,w:sc.w||3,d:sc.d||3,progress:sc.progress??.5}
      drawable.push({item,flat:false,order:0,point:local(item,0),w:item.w/2,d:item.d/2,y:v+.1})
    }
    for(const item of liveEntities){
      drawable.push({item,flat:false,order:0,point:local(item,0),w:.5,d:.5,y:item.y})
    }
    drawable.sort((a,b)=>a.flat!==b.flat?(a.flat?-1:1):a.flat?a.order-b.order:a.y-b.y)
    for(const {item,flat,point,w,d} of drawable){
      seed=1+(Math.abs(Math.round(item.x*2471+item.z*4421))%2147483645)
      if(item.paint)item.paint(point)
      else if(flat)surface(item,point,w,d)
      else structure(item,point,w,d)
    }
    ctx.fillStyle=paper;ctx.globalAlpha=.56
    ctx.fillRect(0,0,innerWidth,innerHeight)
    ctx.globalAlpha=1
    ctx.fillStyle=tint([0,0],[0,innerHeight*.42],'#fff3d94a','#fff3d900')
    ctx.fillRect(0,0,innerWidth,innerHeight)
    if(layers)composite()
    if(d2?.drawWeather)d2.drawWeather(ctx,innerWidth,innerHeight,weather||'clear',season||'autumn',seconds,seconds===0)
    if(d2?.drawNightWash&&tod!=='day')d2.drawNightWash(ctx,innerWidth,innerHeight,tod,lanterns)
  }
  return {sync,draw,release,pickEntity,low:true,flat:true,get animated(){return animated}}
}
