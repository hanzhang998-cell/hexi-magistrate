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
  let seed=37521, scale, rise, clock, detail, records, last='', animated=false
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

  const compounds=new Set(['well','clinic','school','workshop','watch','granary','post','guild',
    'bazaar','academy','depot','court','inspect','customs','fort'])
  function sync(items) {
    last=''
    records=[...land,...peaks]
    const grid=new Map(items.map(item=>[item.z*1000+item.x,item.tool]))
    for(const item of items){
      const {tool:kind,x,z}=item
      if(compounds.has(kind)){compound(item);continue}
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

  function storefront(p,w,d,front,label,upper){
    const f=(x,y)=>p(x,d*front*.988,y), r=w*.764
    const cloth=pick(['#527576','#66888a','#a96a4f','#ae884e'])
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
      const h=item.tool?2.84:3.77
      const curtain=!gate&&!label.includes('楼')&&!item.tool
      if(curtain){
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
        path(opening,tint(p(0,d*sign,h*.84),p(0,d*sign),'#493931','#987356'),'#b79778',Math.max(1,.357*scale))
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
            path(faceRect(f,k*(r+.096),h*.084*j,.105,h*.084),'#c6a587','#85614a',scale*.015)
          lantern(f,w*.81*k,h*.605,.204)
        }
      }
      if(gate||label.includes('楼')){
        block(p,w*.875,d*.71,h,1.46,'#d6ae7d',kind)
        if(gate){
          const front=near(p)
          plaque((x,y)=>p(x,d*front,y),label||'城门楼',h-.033,w*.39)
          for(const s of sides)lantern((x,y)=>p(x,d*.792*front,y),w*s*.69,h+.966,.151)
        }
        roof(p,1.06*w,1.15*d,h+1.46,gate?1.36:1.07,kind)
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
          block(s,.314,.2,h,.51,'#e0b585')
          line(s(-.34,0,h+.526),s(.34,0,h+.526),wood,Math.max(.95,.132*scale))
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
    const floors=/楼|货栈|东市$|会馆|通远客栈|药局|文墨斋|绢行|南市布行/.test(label)?2:1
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
      if(shop)storefront(p,w,d,front,label||'商铺',floors===2)
    }
    if(kind==='mill'){
      animated=true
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
    const signature=[innerWidth,innerHeight,x,z,size,a,p,moving].join('/')
    if(signature===last&&(!animated||Math.floor(seconds*9)===Math.floor(clock*9)))return
    last=signature
    const budget=moving?530000:2200000
    const density=Math.min(1.75,devicePixelRatio||1,Math.sqrt(budget/(innerWidth*innerHeight)))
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
    // 水纹和磨轮之外的笔触静止，在城内近看无需周期性重画。
    animated=river.some(m=>{
      const [u,v]=cam.screen(m.x,m.z), pad=(m.w+1)*scale
      return u>-pad&&u<innerWidth+pad&&v>-pad&&v<innerHeight+pad
    })
    water()
    const drawable=[]
    for(const item of records){
      const [u,v]=cam.screen(item.x,item.z)
      const extent=(item.w+item.d)*scale*.5+scale*1.7
      if(u<-extent||u>innerWidth+extent||v<-extent||v>innerHeight+extent+rise*9)continue
      const {kind,w,d}=item
      const flat=item.floor||kind==='road'||kind==='field'||kind==='farm'||kind==='canal'||kind==='pasture'||kind==='bridge'||
        (kind==='yamen'&&item.label==='河西县衙'&&w<2)||(kind==='camp'&&item.label==='西营'&&w<1)
      let angle=(kind==='bridge'?w>d:w<d)?Math.PI/2:0
      if(item.tool)angle=item.rotation*Math.PI/2
      else if(kind==='shop'||kind==='inn'){
        if(Math.abs(item.x)<6)angle=item.x<0?Math.PI/2:-Math.PI/2
        else if(Math.abs(item.z)<6)angle=item.z<0?0:Math.PI
      }
      const swap=Math.abs(Math.sin(angle))>.5
      drawable.push({item,flat,order:kind==='bridge'?1:0,
        point:local(item,angle),w:(swap?d:w)/2,d:(swap?w:d)/2,y:v})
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
  }
  return {sync,draw,low:true,flat:true}
}
