'use strict';

// 不支持立体渲染时的纸本舆图。直接消费实景地籍和玩家的营造记录，不维护第二份地图。
function countyIllustration(canvas,terrain,cam) {
  const ctx=canvas.getContext('2d',{alpha:false})
  const clay='#d5aa77', wood='#805239', ink='#504238', shadow='#74503236', red='#b4482f'
  const blue='#78a9a5', sides=[-1,1], tau=2*Math.PI
  const river=terrain.marks.filter(m=>m.kind==='river').sort((a,b)=>a.z-b.z)
  const land=[]
  for(const item of terrain.marks){
    if(item.kind==='river')continue
    // 一面长城墙按墙段排序，否则镜头斜对城门时会越过前方的摊屋。
    if(item.kind!=='wall'||Math.max(item.w,item.d)<6){land.push(item);continue}
    const axis=item.w>item.d?'x':'z',span=axis==='x'?'w':'d'
    const n=Math.ceil(item[span]/3.15),width=item[span]/n
    for(let i=0;i<n;i++)land.push({...item,[span]:width,[axis]:item[axis]+(i+.5-n/2)*width})
  }
  let seed=37521, scale, rise, clock, detail, records, last=''
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  const pick=a=>a[Math.floor(rand()*a.length)]
  for(let i=0;i<26;i++){
    const offset=(rand()-.5)*2.92,distance=-16+1.78*i+rand()*1.1
    if(Math.abs(distance-20)>1.95)land.push({kind:'walker',x:offset,z:distance,w:.41,d:.41})
    if(distance<22)land.push({kind:'walker',x:distance,z:(rand()-.5)*2.92,w:.41,d:.41})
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

  function sync(items) {
    last=''
    records=[...land,...peaks]
    const grid=new Map(items.map(item=>[item.z*1000+item.x,item.tool]))
    for(const item of items){
      const {tool:kind,x,z}=item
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
    const [x,y]=cam.screen(item.x,item.z), c=Math.cos(angle),s=Math.sin(angle)
    const ax=dx*c-dz*s,az=dx*s+dz*c,bx=tx*c-tz*s,bz=tx*s+tz*c
    return (u,v,h=0)=>[x+u*ax+v*az,y+u*bx+v*bz-h*rise]
  }
  const corners=(p,w,d,y=0)=>[p(-w,-d,y),p(w,-d,y),p(w,d,y),p(-w,d,y)]

  function water(){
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
    if(kind==='canal'){
      path(corners(p,w,d),blue,item.tool?null:'#957853',Math.max(.8,.08*scale))
      line(p(-.7*w,0),p(.7*w,0),'#fdf8d8a8',Math.max(.55,scale*.025))
    }else if(kind==='field'||kind==='farm'){
      path(corners(p,w,d),pick(['#afb36e','#a2ae73','#9caf76','#d4b776']), '#9d855c',.7)
      const n=Math.max(4,Math.floor(d*5.6))
      for(let j=0;j<n;j++){
        const z=((j+.5)/n*2-1)*d
        line(p(-w+.11,z),p(w-.11,z),j%2?'#78825189':'#716a4782',Math.max(.6,.09*scale))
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

  function tree(p,s){
    const yellow=rand()>.42
    const tones=yellow?['#c78331b8','#e0a13ac9','#eebb5db9','#f5c65cb8']:['#798062ac','#99a171bf','#ada977b3','#c9c386b4']
    spot(p(0,0),scale*s*1.11,scale*s*.48,shadow)
    line(p(0,0),p(.049,.024,s*2.39),wood,Math.max(.72,.122*s*scale))
    for(let j=0;j<8;j++){
      const a=2.39*j,x=s*.79*Math.sin(a),z=s*.76*Math.cos(a),h=s*(1.83+1.58*rand())
      const tip=p(x,z,h)
      line(p(0,0,1.16*s),tip,wood,Math.max(.57,.045*scale*s))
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

  // 只画朝向观察者的两片立面。沿屋脊排瓦，檐角上挑。
  function block(p,w,d,base,h,tone,windows=false){
    const sx=p(1,0)[1]>p(-1,0)[1]?1:-1, sz=p(0,1)[1]>p(0,-1)[1]?1:-1
    const top=base+h,weight=Math.max(.52,scale*.024)
    for(const side of [false,true]){
      const span=side?d:w
      const f=(t,y)=>side?p(w*sx,t,base+y):p(t,d*sz,base+y)
      const face=[f(-span,0),f(span,0),f(span,h),f(-span,h)]
      path(face,tint(f(0,h),f(0,0),tone,'#c39064'), '#7d5f46b8',weight)
      if(side)path(face,'#754b352c')
      if(!windows)continue
      const count=Math.max(2,Math.floor(2*span/.94))
      for(let i=0;i<count;i++){
        const mid=span*((i+.5)*2/count-1), r=span/count*.64
        const bottom=i===Math.floor(count/2)?0:h*.29
        path([f(mid-r,bottom),f(mid+r,bottom),f(mid+r,h*.75),f(mid-r,h*.75)],'#684936',wood,weight)
        if(detail)for(let k=-2;k<=2;k++)line(f(mid+k*r*.39,h*.34),f(mid+k*r*.39,h*.74),'#d5ad77',weight*.81)
        line(f(mid-span/count,0),f(mid-span/count,h),wood,weight*2.57)
      }
      line(f(-span,h-.056),f(span,h-.056),ink,weight*3.1)
    }
    path(corners(p,w,d,top),tone,'#73553fa3',weight)
  }

  function roof(p,w,d,y,h,blueTile=false){
    const near=p(0,1)[1]>p(0,-1)[1]?1:-1
    const ridge=a=>p(a*w*.84,0,y+h*(1+Math.abs(a)**5*.14))
    const eave=(a,k)=>p(w*a,k*d,y+Math.abs(a)**5*h*.33)
    const weight=Math.max(.65,scale*.027)
    for(const k of sides)path([eave(k,-1),ridge(k),eave(k,1),p(w*k*.855,0,y)],'#9b8774',ink,weight)
    for(const k of [-near,near]){
      const row=[]
      const n=detail?Math.max(10,Math.ceil(w*8)):5
      for(let j=0;j<=n;j++)row.push(eave(j*2/n-1,k))
      path([ridge(-1),ridge(1),...row.slice().reverse()],
        tint(ridge(0),eave(0,k),blueTile?'#536a73':'#625c5a',k===near?'#827971':'#989189'),ink,weight)
      if(detail)for(let j=0;j<=n;j++)line(ridge(j*2/n-1),row[j],j%2?'#d4bda53d':'#493d365e',weight*.8)
      path(row,null,ink,weight*1.6)
    }
    path([ridge(-1.1),ridge(-.82),ridge(.82),ridge(1.1)],null,'#413937',weight*2.45)
  }

  function structure(item,p,w,d){
    const {kind,label=''}=item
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
    if(kind==='tree')return tree(p,Math.max(.61,Math.min(1.16,w*1.66)))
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
      line(p(-w,0,.84),p(w,0,.84),ink,Math.max(1,d*scale*1.92))
      return
    }
    const gate=kind==='gate'
    if(gate||kind==='wall'){
      const h=item.tool?2.84:3.77
      const curtain=!gate&&!label.includes('楼')&&!item.tool
      if(curtain){
        const k=p(0,1)[1]>p(0,-1)[1]?1:-1
        const f=(u,y)=>p(u,k*d,y)
        const width=w+.018
        path([f(-width,0),f(width,0),f(width,h),f(-width,h)],tint(f(0,h),f(0,0),'#dbaf7d','#c39064'))
        path(corners(p,width,d,h),'#e4bd8c')
        for(const y of [.18,h-.05])line(f(-width,y),f(width,y),'#947158',Math.max(1,scale*.117))
      }else block(p,w,d,0,h,clay)
      if(gate){
        const sign=p(0,1)[1]>p(0,-1)[1]?1:-1
        const r=w*.57
        const opening=[p(-r,d*sign)]
        for(let i=0;i<=18;i++){
          const a=Math.PI*i/18
          opening.push(p(-r*Math.cos(a),d*sign,h*(.424+.46*Math.sin(a))))
        }
        opening.push(p(r,d*sign))
        path(opening,'#675043','#ab8764',Math.max(1,.195*scale))
        path(opening,null,ink,Math.max(.7,.047*scale))
        if(detail)for(let i=0;i<=18;i++){
          const a=Math.PI*i/18
          const seam=b=>p(-(r+b)*Math.cos(a),d*sign,h*.424+(.46*h+b)*Math.sin(a))
          line(seam(0),seam(.16),ink,.88)
        }
        for(const k of sides){
          spot(p(w*.81*k,sign*d,h*.61),.172*scale,.222*scale,red)
          const pole=w*k
          line(p(pole,0,h),p(pole,0,h+2.48),wood,Math.max(.7,.064*scale))
          const flag=(a,b)=>p(pole+a*k,0,h+2.44+b)
          path([flag(0,0),flag(.84,.03),flag(1.5,.23),flag(1.1,-.41),flag(0,-.71)],red)
        }
      }
      if(gate||label.includes('楼')){
        block(p,w*.875,d*.71,h,1.46,'#d6ae7d',true)
        roof(p,1.06*w,1.15*d,h+1.46,gate?1.36:1.07)
      }else{
        const count=Math.max(1,Math.round(w*2/1.04))
        for(let j=0;j<count;j++){
          const i=w*((j+.5)*2/count-1)
          const s=(a,b,y)=>p(i+a,b,y)
          block(s,.314,.2,h,.51,'#e0b585')
          line(s(-.34,0,h+.526),s(.34,0,h+.526),wood,Math.max(.95,.132*scale))
        }
      }
      return
    }
    if(label.includes('宝塔')){
      for(let j=0;j<5;j++){
        const r=1.31-.156*j
        block(p,r,r,j*1.37,1.11,'#db995b',true)
        roof(p,r+.56,r+.56,1.1+j*1.37,.62)
      }
      line(p(0,0,7.07),p(0,0,8.49),'#b28b48',Math.max(.9,.13*scale))
      return
    }
    if(label.includes('谷垛')){
      for(let k=-1;k<=1;k++)spot(p(k*.735,0,.39),scale*.39,scale*.48,'#c79048')
      return
    }
    const shop=kind==='shop'||kind==='inn'
    const floors=kind==='inn'||/楼|货栈|东市$|会馆/.test(label)?2:1
    const h=1.53
    for(let i=0;i<floors;i++)block(p,w*.87,d*.84,i*h,h,pick(['#e6c499','#e8cfa8','#edd7af']),true)
    roof(p,w*1.03,d*1.08,h*floors,Math.min(1.23,.68*d),kind==='camp')
    if(shop||kind==='yamen'||kind==='temple'){
      const front=p(0,1)[1]>p(0,-1)[1]?1:-1
      if(item.tool && front<0)return
      for(const k of sides){
        const x=k*w*.74,z=front*.91*d
        line(p(x,z,h),p(x,z,h-.41),wood,Math.max(.68,.027*scale))
        spot(p(x,z,h-.46),.111*scale,.151*scale,red)
      }
      if(shop)path([p(-w*.58,front*.86*d,h*.82),p(w*.58,front*.86*d,h*.82),
        p(w*.65,front*1.14*d,h*.6),p(-w*.65,front*1.14*d,h*.6)],'#557a7a',ink,.8)
    }
    if(kind==='mill'){
      const center=cam.screen(item.x-2.62,item.z,1.17)
      for(let i=0;i<15;i++){
        const rim=j=>{
          const a=clock*.53+j*tau/15
          return cam.screen(item.x-2.62,item.z+Math.sin(a)*1.08,1.17+Math.cos(a)*1.08)
        }
        line(center,rim(i),wood,Math.max(.7,.049*scale))
        line(rim(i),rim(i+1),ink,Math.max(1,.121*scale))
      }
    }
  }

  function draw(seconds,moving,_plan){
    // 低配设备只在镜头、营造物或水纹变化时重画。
    const {x,z,size,a,p}=cam.view
    const signature=[innerWidth,innerHeight,x,z,size,a,p,Math.floor(seconds*9),moving].join('/')
    if(signature===last)return
    last=signature
    const density=Math.min(1.75,devicePixelRatio||1,Math.sqrt(2200000/(innerWidth*innerHeight)))
    const W=Math.round(innerWidth*density),H=Math.round(innerHeight*density)
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    ctx.setTransform(density,0,0,density,0,0)
    ctx.lineJoin=ctx.lineCap='round'
    clock=seconds
    scale=cam.scale()
    detail=scale>15&&!moving
    const origin=cam.screen(0,0),east=cam.screen(1,0),south=cam.screen(0,1)
    dx=east[0]-origin[0];dz=south[0]-origin[0]
    tx=east[1]-origin[1];tz=south[1]-origin[1]
    rise=origin[1]-cam.screen(0,0,1)[1]
    ctx.fillStyle=tint([0,0],[innerWidth*.52,innerHeight],'#f2dfba','#e8c99c')
    ctx.fillRect(0,0,innerWidth,innerHeight)
    water()
    const drawable=[]
    for(const item of records){
      const [u,v]=cam.screen(item.x,item.z)
      const extent=(item.w+item.d)*scale*.5+scale*1.7
      if(u<-extent||u>innerWidth+extent||v<-extent||v>innerHeight+extent+rise*9)continue
      const {kind,w,d}=item
      const flat=kind==='road'||kind==='field'||kind==='farm'||kind==='canal'||kind==='pasture'||kind==='bridge'||
        (kind==='yamen'&&item.label==='河西县衙'&&w<2)||(kind==='camp'&&item.label==='西营'&&w<1)
      const angle=item.tool?item.rotation*Math.PI/2:
        (kind==='bridge'?w>d:w<d)?Math.PI/2:0
      const swap=Math.abs(Math.sin(angle))>.5
      drawable.push({item,flat,order:kind==='bridge'?1:0,
        point:local(item,angle),w:(swap?d:w)/2,d:(swap?w:d)/2,y:v})
    }
    drawable.sort((a,b)=>a.flat!==b.flat?(a.flat?-1:1):a.flat?a.order-b.order:a.y-b.y)
    for(const {item,flat,point,w,d} of drawable){
      seed=1+(Math.abs(Math.round(item.x*2471+item.z*4421))%2147483645)
      if(flat)surface(item,point,w,d)
      else structure(item,point,w,d)
    }
    ctx.fillStyle=paper
    ctx.fillRect(0,0,innerWidth,innerHeight)
    ctx.fillStyle=tint([0,0],[0,innerHeight*.42],'#fff3d94a','#fff3d900')
    ctx.fillRect(0,0,innerWidth,innerHeight)
  }
  return {sync,draw,low:true,flat:true}
}
