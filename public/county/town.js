// 河西县城。场景坐标与占地共用同一套局部坐标，+z 朝向建筑正门。
// 木构、瓦片、石道等不逐屋提交。全城按几何合批，动态物件仅有旗面与点叶。
window.makeCountyTown = function makeCountyTown(T, scene, mark) {
  'use strict'
  let seed = 1453
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const pick = a => a[Math.floor(rand()*a.length)]
  const between = (a,b) => a + (b-a)*rand()
  const pi = Math.PI, signs = [-1,1]
  const ink=0x493d35, wood=0x784f3b, pine=0xae7950, red=0xa33f29
  const clay=0xd8ad7d, stone=0xb8a188, slate=0x656467, gold=0xd4a055
  const roofTones=[0x69676a,0x77716c,0x726f70,0x756d66,0x676870]
  const walls=[0xedcc9f,0xecd8b5,0xe6bd90,0xe9d2ad,0xe3c597]
  const color=new T.Color(), pose=new T.Object3D(), v=new T.Vector3(),delta=new T.Vector3()
  const up=new T.Vector3(0,1,0), rotation=new T.Quaternion()
  const base=new T.MeshLambertMaterial()
  const batches = new Map()
  // 梁材的端头嵌在相邻构件内，不生成逐节封盖。
  const cube=new T.BoxGeometry(), rod=new T.CylinderGeometry(.5,.5,1,5,1,true)
  const orb=new T.SphereGeometry(.5,6,5)
  const verts=[], colors=[], leafPositions=[], leafColors=[], leafSizes=[]
  const flags=[], signsList=[]
  const cos=[1,0,-1,0], sin=[0,1,0,-1]
  let ox=0, oz=0, turn=0
  function point(x,y,z) {
    return [ox+x*cos[turn]+z*sin[turn],y,oz+z*cos[turn]-x*sin[turn]]
  }
  function at(x,z,side,draw) {
    const px=ox, pz=oz, pt=turn
    const p=point(x,0,z)
    ox=p[0]; oz=p[2]; turn=(turn+side)%4
    draw()
    ox=px; oz=pz; turn=pt
  }
  function occupy(kind,x,z,w,d,label) {
    const p=point(x,0,z)
    mark(kind,p[0],p[2],turn%2?d:w,turn%2?w:d,label)
  }
  function part(geo,tone,p,w,h,d,q) {
    pose.position.set(...p)
    pose.scale.set(w,h,d)
    if(q) pose.quaternion.copy(q)
    else pose.rotation.set(0,0,0)
    pose.updateMatrix()
    if(!batches.has(geo)) batches.set(geo,[])
    batches.get(geo).push([pose.matrix.clone(),tone])
  }
  function box(c,x,y,z,w,h,d) {
    part(cube,c,point(x,y,z),turn%2?d:w,h,turn%2?w:d)
  }
  function ball(c,x,y,z,w,h,d=w) {
    part(orb,c,point(x,y,z),turn%2?d:w,h,turn%2?w:d)
  }
  function beam(c,a,b,t) {
    v.set(...point(...a))
    delta.set(...point(...b)).sub(v)
    const h=delta.length()
    if(h<.0001) return
    v.addScaledVector(delta,.5)
    rotation.setFromUnitVectors(up,delta.normalize())
    part(rod,c,[v.x,v.y,v.z],t,h,t,rotation)
  }
  function quad(a,b,c,d,tone,light=1) {
    color.set(tone).multiplyScalar(light)
    const C=cos[turn], S=sin[turn]
    for(const p of [a,b,c,c,d,a]) {
      verts.push(ox+p[0]*C+p[2]*S,p[1],oz+p[2]*C-p[0]*S)
      colors.push(color.r,color.g,color.b)
    }
  }
  function paving(x,z,w,d,y,tone,light=1) {
    const a=x-w*.5,b=x+w*.5,c=z-d*.5,e=z+d*.5
    quad([a,y,c],[a,y,e],[b,y,e],[b,y,c],tone,light)
  }
  function plaque(text,x,y,z,w,h) {
    signsList.push({text,corners:[
      point(x-w/2,y-h/2,z),point(x+w/2,y-h/2,z),point(x+w/2,y+h/2,z),point(x-w/2,y+h/2,z)
    ]})
  }
  function lantern(x,y,z,r) {
    box(ink,x,y+r,z,.021,r*1.9,.021)
    ball(0xc74428,x,y,z,1.7*r,2*r)
    for(const k of signs)box(gold,x,y+k*r*.94,z,.64*r,.23*r,.64*r)
    box(red,x,y-1.58*r,z,.22*r,.95*r,.22*r)
  }
  function banner(x,y,z,s) {
    beam(ink,[x,y,z],[x,y+2.45*s,z],.061*s)
    ball(gold,x,y+2.46*s,z,.12,.14)
    flags.push({base:point(x,y+2.35*s,z),s})
  }
  function jar(x,z,s) {
    ball(pick([0x97603d,0xb77f56,0x895c45]),x,s*.45,z,.79*s,.9*s)
    beam(wood,[x,.79*s,z],[x,.96*s,z],.5*s)
    ball(ink,x,.96*s,z,.35*s,.014*s)
  }
  function tree(x,z,s) {
    occupy('tree',x,z,1.55*s,1.55*s,'胡杨')
    const autumn=[0xde8e35,0xeeac44,0xffcc66,0xffdb90]
    const tone=pick([[0xe5a139,0xe9af52,0xf3c35e,0xffda90],[0x869174,0xa7ae87,0xbdb777,0xd2b976],
      [0xc08140,0xdf9c4a,0xf4b354,0xffcd67]])
    beam(wood,[x,0,z],[x+.11*s,1.52*s,z],.17*s)
    for(let i=0;i<9;i++) {
      const a=i*2.39, r=between(.53,1.09)*s, dx=Math.sin(a)*r, dz=Math.cos(a)*r
      const y=between(1.92,3.35)*s, joint=[x+dx*.64,1.64*s,z+dz*.6]
      beam(wood,[x+.07*s,s*between(.86,1.38),z],joint,.077*s)
      beam(wood,joint,[x+dx,y,z+dz],.041*s)
      for(let j=0;j<31;j++) {
        leafPositions.push(...point(x+dx+between(-.56,.56)*s,y+between(-.47,.45)*s,z+dz+between(-.49,.49)*s))
        leafColors.push(...color.set(pick(z>6 && Math.abs(x)<8?autumn:tone)).toArray())
        leafSizes.push(between(.068,.28)*s)
      }
    }
  }

  // 随瓦垄分色，檐口反曲，山墙两侧各收一坡。大殿加瓦棱与正脊鸱尾。
  function roof(y,w,d,h,tone,rich=false) {
    const W=w*.5, D=d*.5, N=Math.ceil(w/(rich ? .17 : .245)), K=rich?5:3
    function sample(u,t,k) {
      return [u*(W-(1-t)*d*.157), y+h*((1-t)**1.69+Math.abs(u)**5*(.088+.295*t*t)),k*t*D]
    }
    const lower=(p,dy)=>[p[0],p[1]-dy,p[2]]
    for(const k of signs) {
      for(let i=0;i<N;i++) {
        const u=2*i/N-1, v=2*(i+1)/N-1, shade=between(.75,1.26)
        for(let j=0;j<K;j++) {
          const t=j/K,s=(j+1)/K
          const a=sample(u,t,k),b=sample(v,t,k),c=sample(v,s,k),e=sample(u,s,k)
          quad(a,b,c,e,tone,shade*between(.965,1.055))
          if(rich && i%2===0) {
            const f=sample(u+.39/N,t,k), g=sample(u+.39/N,s,k)
            // 内缘加一片背阴面，转到任意檐口均能辨认筒瓦。
            quad(a,lower(f,-.043),lower(g,-.043),e,tone,1.39)
            quad(lower(f,-.043),sample(u+.62/N,t,k),sample(u+.62/N,s,k),lower(g,-.043),tone,.62)
          }
          if(i===0 || i===N-1)beam(ink,i?b:a,i?c:e,rich ? .086 : .071)
          if(j===K-1) {
            quad(e,c,lower(c,.094),lower(e,.094),ink)
            if(rich)beam(wood,lower(e,.12),lower(c,.12),.067)
          }
        }
      }
      for(const side of signs) {
        for(let i=0;i<K;i++) {
          const a=sample(side,i/K,k),b=sample(side,(i+1)/K,k)
          quad(a,b,[b[0],y-.045,b[2]],[a[0],y-.045,a[2]],0x9c7456)
          if(rich && i%2===0)beam(wood,a,[a[0],y-.045,a[2]],.054)
        }
        const foot=sample(side,1,k), tip=sample(side*1.036,1.042,k)
        tip[1]+=.12*h
        beam(ink,foot,tip,.076)
        if(rich)beam(ink,tip,[tip[0]-side*.053,tip[1]+.075,tip[2]],.068)
      }
    }
    const left=sample(-1,0,1), right=sample(1,0,1)
    beam(ink,lower(left,.044*h),lower(right,.044*h),rich ? .167 : .12)
    for(const k of signs) {
      const p=sample(k,0,1), q=sample(k*1.055,0,1)
      q[1]+=.153
      beam(ink,p,q,.102)
      if(rich)ball(ink,...q,.14,.19)
    }
  }

  // 沿街木构。四面布柱，临街一面配槛窗、栏杆、遮阳布与铺面。
  function awning(w,z,tone) {
    const width=w*.82
    for(const k of signs) {
      box(wood,k*width*.5,.68,z+.78,.054,1.36,.054)
      beam(pine,[k*width*.5,.86,z+.78],[k*width*.5,1.24,z+.37],.047)
    }
    const a=(x,t)=>[x,1.44-.26*t-.095*Math.sin(pi*t),z+.12+t*.74]
    for(let i=0;i<7;i++)for(let j=0;j<3;j++) {
      const x=width*(i/7-.5), x1=x+width/7, v=j/3, v1=v+1/3
      quad(a(x,v),a(x1,v),a(x1,v1),a(x,v1),tone,between(.85,1.11))
    }
    box(wood,0,1.16,z+.86,width+.11,.057,.064)
    box(pine,0,.39,z+.35,width*.86,.47,.44)
    box(wood,0,.64,z+.35,width*.91,.07,.48)
    for(let i=-1;i<2;i++)ball(pick([0xb88343,0xcb9247,0x808967]),i*width*.27,.717,z+.36,.39,.16,.29)
  }
  function house(kind,label,x,z,w,d,side=0,storeys=1,rich=false,baseY=0) {
    at(x,z,side,()=>{
      const shop=kind==='shop'||kind==='inn'
      const wall=pick(walls), height=rich?1.63:between(1.28,1.52)
      const frame=kind==='temple'||kind==='yamen'?0x8e422f:wood
      const overhang=rich ? .44 : .34
      const canopy=shop ? .89-overhang : 0
      if(baseY===0)occupy(kind,0,canopy/2,w+2*overhang,d+2*overhang+canopy,label)
      box(stone,0,baseY+.109,0,w+.18,.22,d+.18)
      for(let level=0;level<storeys;level++) {
        const y=baseY+level*height
        box(wall,0,y+height*.51,0,w,height*.952,d)
        box(frame,0,y+height-.102,0,w+.18,.164,d+.18)
        box(wood,0,y+.23,0,w+.095,.09,d+.095)
        if(level)box(ink,0,y+.057,0,w+.44,.114,d+.44)
        for(let facing=0;facing<4;facing++)at(0,0,facing,()=>{
          const W=facing%2?d:w, front=(facing%2?w:d)*.5
          const n=Math.max(2,Math.floor(W/(rich ? .9 : 1.13))), span=W/n
          for(let j=0;j<=n;j++) {
            const post=j*span-W*.5
            box(frame,post,y+height*.5,front,.097,height,.095)
            if(rich) {
              box(frame,post,y+height-.135,front+.08,.16,.16,.33)
              if(level===storeys-1)box(frame,post,y+height-.052,front+.226,.33,.091,.272)
            }
            if(j===n)break
            const px=post+span*.5, door=!level && facing===0 && j===Math.floor(n/2)
            box(door?0x6b4331:0x594638,px,y+height*(door ? .48 : .57),front+.02,span*.73,height*(door ? .75 : .44),.04)
            if(rich || facing===0 || level) {
              for(let l=-1;l<=1;l++)
                box(0xb9916c,px+span*.165*l,y+height*.57,front+.05,.027,height*.407,.027)
              box(pine,px,y+height*.57,front+.061,span*.73,.032,.028)
            }
          }
          if((level||baseY) && rich) {
            box(wood,0,y+.42,front+.208,W+.5,.08,.079)
            for(let ax=-W/2;ax<=W/2;ax+=.27)box(wood,ax,y+.245,front+.21,.041,.34,.041)
          }
        })
      }
      const y=baseY+height*storeys
      roof(y,w+overhang*2,d+overhang*2,Math.min(1.67,d*.37+.14),pick(roofTones),rich)
      if(shop)awning(w,d*.5,pick([0x537783,0x69878a,0xb3835a,0xb89362]))
      if(!baseY && (shop || rich)) {
        for(const k of signs)lantern(k*w*.404,y-.46,d*.5+.25,rich ? .156 : .113)
        if(rich) {
          const width=Math.min(w*.65,1.84)
          box(ink,0,y-.345,d*.5+.373,width,.421,.071)
          plaque(label,0,y-.345,d*.5+.419,width,.421)
        }
      }
    })
  }

  // 夯土城墙收分，正反两面均有石券与敌楼。四面沿同一轴旋转。
  function curtain(a,b,label) {
    const w=b-a, x=(a+b)/2
    occupy('wall',x,0,w,2.02,label)
    box(0xb38b6a,x,.238,0,w,.476,2.02)
    box(0x99795f,x,3.82,0,w,.17,1.9)
    for(const k of signs) {
      quad([a,.46,k],[b,.46,k],[b,3.75,k*.84],[a,3.75,k*.84],clay)
      for(let i=0;i<Math.ceil(w*4);i++) {
        const h=between(.57,3.6), l=between(.08,.54), x0=between(a,b-l)
        const face=(1.006-(h-.46)*.16/3.29)*k, dy=between(.045,.157)
        quad([x0,h,face],[x0+l,h,face],[x0+l*.85,h+dy,face-.008*k],[x0+.05,h+dy,face-.008*k],
          pick([0xdaac79,0xe2b989,0xcea274]))
      }
      // 版筑土层和冲蚀斑块顺着城墙斜面铺开，避免平铺纹理重复。
      const pore=(x,y)=>[x,y,k*(1.011-(y-.46)*.16/3.29)]
      for(let i=0;i<Math.floor(w/2);i++) {
        const x=a+.8+i*2, y=1.79+1.03*Math.sin(x*3.74)
        const size=.24+.16*Math.cos(x*5)
        for(let j=0;j<7;j++) {
          const edge=t=>{
            const r=size*(1+.22*Math.sin(x*t*3+.1))
            return pore(x+Math.cos(t)*r*1.62,y+Math.sin(t)*r)
          }
          quad(pore(x,y),edge(j*2*pi/7),edge((j+.5)*2*pi/7),edge((j+1)*2*pi/7),i%2?0xcc9e72:0xe1b787)
        }
      }
      const n=Math.ceil(w/1.04)
      for(let i=0;i<n;i++) {
        const u=a+(i+.5)*w/n
        box(0xe1b687,u,4.095,k*.712,.65,.415,.359)
        box(0x8b725b,u,4.32,k*.712,.71,.079,.412)
      }
    }
  }
  function cityGate(label) {
    occupy('gate',0,0,6.8,3.46,label)
    const r=2, center=1.48, n=25, deep=1.54
    const arch=(u,r,z)=>[Math.cos(u)*r,center+Math.sin(u)*r,z]
    for(const k of signs) {
      box(0xd9a878,k*2.7,1.94,0,1.4,3.88,deep*2)
      box(0xbb906a,k*2.7,.241,0,1.42,.48,deep*2+.03)
      banner(k*4.44,3.86,0,1.065)
      for(let i=0;i<6;i++)box(i%2?0xc39e76:0xb49071,2.165*k,(i+.5)*center/6,0,.335,center/6-.009,deep*2+.24)
      for(const face of signs) {
        box(wood,2.68*k,2.66,face*1.63,.077,.62,.189)
        lantern(2.68*k,2.16,face*1.76,.22)
      }
    }
    for(let i=0;i<n;i++) {
      const u=pi*i/n,v=pi*(i+1)/n
      quad(arch(u,r,deep),arch(v,r,deep),arch(v,r,-deep),arch(u,r,-deep),0x725440)
      for(const k of signs) {
        const a=arch(u,r,k*deep),b=arch(v,r,k*deep)
        quad(a,b,[b[0],3.9,b[2]],[a[0],3.9,a[2]],0xdfb080)
        const z=k*(deep+.087)
        quad(arch(u,r-.01,z),arch(v,r-.01,z),arch(v,r+.32,z),
          arch(u,r+.32,z),pick([0xb38c6a,0xcaa27b,0xc7a889]))
        const seam=k*(deep+.094)
        quad(arch(u,r,seam),arch(u+.009,r,seam),arch(u+.009,r+.32,seam),
          arch(u,r+.32,seam),0x82614e)
        beam(0x674d3a,arch(u,r,z),arch(v,r,z),.047)
      }
    }
    box(ink,0,3.93,0,6.96,.162,3.45)
    house('gate',label,0,0,5.97,2.75,0,1,true,4.01)
    for(const k of signs)at(0,0,k===1?0:2,()=>{
      plaque(label,0,4.002,1.761,2.23,.523)
      for(const s of signs)lantern(2.39*s,5.13,1.566,.155)
    })
  }
  for(let i=0;i<4;i++) {
    const side='南东北西'[i], span=i%2?20:24
    at(sin[i]*(i%2?24:20),cos[i]*(i%2?24:20),i,()=>{
      curtain(-span+1.34,-3.4,side+'城墙')
      curtain(3.4,span-1.34,side+'城墙')
      cityGate('河西'+side+'门')
    })
    const x=24*(cos[i]+sin[i]), z=20*(cos[i]-sin[i])
    at(x,z,i,()=>{
      occupy('wall',0,0,3.22,3.22,'戍城角楼')
      box(clay,0,1.91,0,2.7,3.82,2.7)
      box(stone,0,.234,0,2.83,.468,2.83)
      box(ink,0,3.819,0,3.08,.182,3.08)
      house('wall','戍城角楼',0,0,2.49,2.49,0,1,false,3.91)
    })
  }

  for(const k of signs) {
    const x=8.72*k
    occupy('wall',x,20,3.05,2.63,'南门敌楼')
    box(ink,x,4.36,20,2.83,.161,2.34)
    house('wall','南门敌楼',x,20,2.323,1.77,0,1,false,4.44)
  }

  // 主街铺错缝石板，支巷用浅色碾土。通行带为两街轴线两侧各 1.35。
  function road(label,x,z,w,d,stoneRoad=false,kind='road') {
    occupy(kind,x,z,w,d,label)
    paving(x,z,w,d,stoneRoad ? .018 : .011,stoneRoad?0xbf9f78:0xd7b58b)
    if(!stoneRoad)return
    const n=Math.round(d/.505), steps=Math.round(w/.68)
    for(let j=0;j<n;j++) {
      const z0=z-d/2+(j+.5)*d/n
      for(let i=0;i<steps+(j%2);i++) {
        const shift=(j%2)*.5
        const a=Math.max(0,i-shift),b=Math.min(steps,i+1-shift)
        paving(x+((a+b)/steps-1)*w/2,z0,(b-a)*w/steps-.018,d/n-.013,.025,
          pick([0xd8bfa4,0xe4cfb5,0xd6b99b,0xe1c9a7,0xd4bc9d]),between(.945,1.074))
      }
    }
  }
  road('南北大街',0,0,4,36.54,true)
  for(const k of signs) {
    road('东西大街',k*12.135,0,20.27,4,true)
    at(0,k*19.635,0,()=>road('城门石道',0,0,3.98,2.73,true))
    at(k*23.635,0,1,()=>road('城门石道',0,0,3.98,2.73,true))
  }
  function fence(kind,label,x,z,w,side=0,h=.97) {
    at(x,z,side,()=>{
      occupy(kind,0,0,w,.29,label)
      box(0xe3bb8b,0,h/2,0,w,h,.194)
      box(slate,0,h,0,w+.04,.106,.29)
      for(const k of signs)box(0xbd9876,k*(w-.152)/2,h/2,0,.16,h+.14,.259)
    })
  }
  function court(kind,label,x,z,w,d,opening) {
    paving(x,z,w,d,.009,0xdab88d)
    fence(kind,label,x,z-d/2,w)
    for(const k of signs) {
      fence(kind,label,x+k*w/2,z,d,1)
      fence(kind,label,x+k*(w+opening)/4,z+d/2,(w-opening)/2)
    }
  }
  function stairs(x,z,w) {
    for(let i=0;i<3;i++)box(i===2?0xc6b498:stone,x,.035+i*.042,z-i*.154,w,.07+i*.084,.158)
  }

  // 县衙正门、两厢、甬道、正堂。
  court('yamen','县衙院墙',-8,-9.8,9.8,12,3.6)
  house('yamen','河西县衙',-8,-12.9,6.7,3.2,0,1,true)
  house('yamen','县衙仪门',-8,-3.99,3.6,1.34,0,1,true)
  road('河西县衙',-8,-8.15,1.78,5.06,true,'yamen')
  stairs(-8,-10.79,2.33)
  for(const k of signs) {
    house('yamen',k===1?'东签押房':'西签押房',-8+k*3.644,-8.09,4.35,1.51,k===1?3:1)
    tree(-8+k*2.27,-9.49,.775)
    tree(-8+k*2.84,-4.96,.735)
    box(stone,-8+k*2.3,.22,-3.18,.53,.44,.51)
    const x=-8+k*2.3
    ball(0x928777,x,.637,-3.18,.39,.453)
    ball(0xa39b8c,x,.882,-3.062,.307,.277)
    for(const side of signs) {
      box(stone,x+side*.116,.542,-3.001,.105,.22,.154)
      ball(stone,x+side*.107,.963,-3.077,.116,.121)
    }
  }

  // 五层八角塔。每层收分，逐面挑出檐口与悬铃。
  function pagoda(x,z) {
    at(x,z,0,()=>{
      occupy('temple',0,0,4.22,4.22,'慈恩寺宝塔')
      function p(i,r,y) {
        const a=(i+.5)*pi/4
        return [Math.sin(a)*r,y,Math.cos(a)*r]
      }
      box(stone,0,.157,0,3.63,.314,3.63)
      let y=.31
      for(let layer=0;layer<5;layer++) {
        const r=1.36-layer*.135, top=y+(layer===0?1.47:.98)
        for(let i=0;i<8;i++) {
          quad(p(i,r,y),p(i+1,r,y),p(i+1,r,top),p(i,r,top),0xe0b985)
          quad(p(i+.22,r*.96,y+.21),p(i+.78,r*.96,y+.21),p(i+.78,r*.96,top-.11),p(i+.22,r*.96,top-.11),ink)
          beam(red,p(i,r,y),p(i,r,top),.103)
          beam(wood,p(i,r,top-.089),p(i+1,r,top-.089),.12)
          const tip=p(i,r+.73,top+.142)
          for(let j=0;j<4;j++) {
            const a=i+j/4,b=a+.25
            const eave=(u)=>p(u,r+.73,top+.14*Math.cos(2*pi*u))
            quad(eave(a),eave(b),p(b,r+.24,top+.153),p(a,r+.24,top+.153),slate,between(.87,1.18))
            quad(p(a,r+.24,top+.153),p(b,r+.24,top+.153),p(b,r*.56,top+.518),p(a,r*.56,top+.518),slate)
            beam(ink,eave(a),eave(b),.069)
          }
          beam(ink,p(i,r*.56,top+.5),tip,.077)
          ball(gold,tip[0],tip[1]-.095,tip[2],.097,.18)
          if(layer===4)quad(p(i,r*.56,top+.51),p(i+1,r*.56,top+.51),[0,top+.98,0],[0,top+.98,0],ink)
        }
        y=top+.282
      }
      beam(gold,[0,y+.56,0],[0,y+1.69,0],.084)
      for(let i=0;i<4;i++)ball(gold,0,y+.72+i*.205,0,.55-i*.126,.215)
    })
  }
  court('temple','慈恩寺院墙',15,-12.1,13.5,11.84,2.32)
  pagoda(15,-11)
  house('temple','慈恩寺',15,-16,6.21,2.47,0,1,true)
  house('temple','钟楼',10.34,-11.83,2.57,2.36,1,2)
  house('temple','藏经楼',19.84,-12.73,4.58,2.26,3,2)
  road('佛塔甬道',15,-7.53,1.42,2.53,true)
  for(const k of signs) {
    tree(15+k*3.38,-8.13,.86)
    tree(15+k*5.125,-16.45,.92)
    box(red,15+k*.91,1,-6.18,.143,2,.143)
  }
  occupy('temple',15,-6.18,3.34,1.31,'慈恩寺山门')
  box(red,15,1.84,-6.18,2.7,.188,.27)
  at(15,-6.18,0,()=>roof(2,3.34,1.31,.53,slate))

  // 西北戍营与东仓。帐幕用分片布面，绳索系在边桩上。
  function tent(x,z) {
    at(x,z,0,()=>{
      occupy('camp',0,0,3.17,3.36,'戍军毡帐')
      box(0xd6bb90,0,.49,0,2.36,.98,2.66)
      for(const k of signs) {
        for(let j=0;j<6;j++) {
          const a=j*.49-1.47, b=a+.49
          quad([0,1.72,a],[0,1.72,b],[k*1.38,.87,b],[k*1.38,.87,a],0x74838a,j%2 ? 1 : .83)
        }
        for(const s of signs) {
          const p=[k*1.51,.05,s*1.57]
          beam(wood,[k*1.18,1,s*1.21],p,.033)
          box(wood,p[0],.12,p[2],.06,.24,.06)
        }
        for(const s of signs) {
          const z=s*1.343
          quad([0,1.72,z],[k*1.23,.968,z],[k*1.23,.89,z],[0,.89,z],0xd6bb90)
        }
      }
      box(ink,0,.49,1.34,.845,.98,.046)
      box(wood,0,1.71,0,.078,.078,3.127)
    })
  }
  court('camp','西营围墙',-18,-11.72,8.2,12.3,2.92)
  house('camp','西营',-18,-15.68,5.42,2.42,0,1,true)
  road('西营',-18,-9.79,.725,8.13,false,'camp')
  for(const k of signs) {
    tent(-18+k*1.92,-11.79)
    tent(-18+k*1.92,-7.89)
    banner(-18+k*1.62,0,-5.38,1.245)
  }
  house('store','常平仓',19,-3.75,5.44,2.02,0,1,true)
  for(let i=0;i<7;i++) {
    ball(0xc1a269,17.15+(i%4)*.453,.241+Math.floor(i/4)*.379,-2.371,.472,.456,.534)
  }
  house('store','盐库',9.41,-3.99,3.395,2.325)
  tree(13.28,-3.845,.88)
  // 临街房屋依真实朝向布置。商铺外廊与摊车之间留出行人通道。
  for(const [label,x,z,w,d,side,n] of [
    ['绸缎庄',-19.87,-3.61,4.168,1.74,0,1],
    ['西市茶铺',-15.412,-3.59,2.974,1.77,0,1],
    ['文墨斋',4.41,-3.91,3.47,2.58,3,2],
    ['纸马铺',4.29,-8.137,3.16,2.257,3,1],
    ['北市药局',4.36,-12.26,3.54,2.43,3,2],
    ['马具铺',4.43,-16.543,2.939,2.798,3,1],
    ['绢行',-4.4,4.43,3.48,2.624,1,2],
    ['西市',-9.342,4.19,3.917,2.239,2,1],
    ['柴炭行',-14.198,4.161,3.652,2.149,2,1],
    ['胡商货栈',-19.32,4.17,4.233,2.468,2,2],
    ['东市茶楼',4.38,4,2.968,2.555,3,2],
    ['东市',4.67,8.034,3.544,2.632,3,2],
    ['陶坊',4.23,12,2.785,2.3,3,1],
    ['南市布行',4.308,15.86,2.996,2.24,3,2],
    ['迎宾酒楼',-4.54,15.839,3.39,2.375,1,2],
    ['粮行',9.037,4.18,3.32,2.244,2,1],
    ['东市药铺',13.921,4.08,3.948,2.247,2,1],
    ['驼商会馆',19.498,4.019,4.401,2.098,2,2]
  ]) house('shop',label,x,z,w,d,side,n,n===2)
  house('inn','通远客栈',-5.08,10.37,5.142,3.219,1,2,true)
  house('inn','客舍',-9.431,10.48,3.734,2.398,1)
  house('house','陶坊后院',9.1,9.618,3.35,2.59,2)
  house('house','南门里',8.869,15.716,3.386,2.619)
  road('西市横巷',-12.28,6.735,20.56,1.148)
  road('东市横巷',12.117,6.348,20.234,.985)
  road('里坊巷',-11.889,12.882,.92,11.14)
  road('寺前巷',7.122,-10.44,.953,16.88)
  // 西南民居以小院、边墙和过巷相接。东南 12..21、7..16 留作营造。
  for(const row of [0,1])for(const col of [0,1]) {
    const x=-20.152+5.096*col, z=9.95+5.57*row
    const label=(row?'南':'西')+'坊民宅'
    court('house',label,x,z,4.627,5.047,1.13)
    house('house',label,x,z-.839,between(3.02,3.434),1.975,0,col+row===2?2:1)
    tree(x-1.413,z+1.357,between(.577,.88))
    for(let i=0;i<3;i++)jar(x+.87+.391*i,z+.878+rand()*.19,.412+rand()*.185)
  }
  house('house','通远里',-9.327,16.437,3.543,2.173)
  for(const [x,z,s] of [[-2.95,7.183,.79],[-2.714,13.65,.95],[2.721,10.216,.708],
    [2.908,13.88,.662],[6.32,17.345,1.05],[-7.45,13.704,.948],[-9.919,7.87,.84],
    [7.365,11.636,.895],[9.962,12.686,.923],[13.649,17.755,.73],[20.365,17.74,.836],
    [-4.615,-17.041,1.062],[-10.056,-17.086,.853],[-14.348,-4.86,.657],
    [6.431,-6.226,.594],[6.306,-14.238,.654],[21.708,-5.924,.624]])tree(x,z,s)

  // 合批输出。静态表面以顶点色入画，木构以实例色入画。
  for(const [geo,rows] of batches) {
    const mesh=new T.InstancedMesh(geo,base,rows.length)
    rows.forEach(([m,c],i)=>{
      mesh.setMatrixAt(i,m)
      mesh.setColorAt(i,color.set(c))
    })
    scene.add(mesh)
  }
  const surfaces=new T.BufferGeometry()
  surfaces.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  surfaces.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  surfaces.computeVertexNormals()
  scene.add(new T.Mesh(surfaces,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})))

  // 一张匾额图集供所有门楼、商号使用，离线时取系统字库。
  if(typeof document!=='undefined') {
    const atlas=document.createElement('canvas')
    atlas.width=1024; atlas.height=64*Math.ceil(signsList.length/4)
    const ctx=atlas.getContext('2d'), points=[],uv=[]
    ctx.font='bold 44px KaiTi,STKaiti,serif'
    ctx.textAlign='center'
    ctx.lineWidth=2
    signsList.forEach(({text,corners},n)=>{
      const x=n%4*256, y=Math.floor(n/4)*64
      ctx.fillStyle='#48372b'; ctx.fillRect(x,y,256,64)
      ctx.strokeStyle=ctx.fillStyle='#f7d799'
      ctx.strokeRect(x+4,y+4,248,56)
      ctx.fillText(text,x+128,y+48,232)
      for(const i of [0,1,2,0,2,3]) {
        points.push(...corners[i])
        uv.push((x+(i===1||i===2?255:1))/atlas.width,1-(y+(i<2?63:1))/atlas.height)
      }
    })
    const texture=new T.CanvasTexture(atlas)
    texture.colorSpace=T.SRGBColorSpace
    const signsGeo=new T.BufferGeometry()
    signsGeo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    signsGeo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    scene.add(new T.Mesh(signsGeo,new T.MeshBasicMaterial({map:texture})))
  }
  const leaves=new T.BufferGeometry()
  leaves.setAttribute('position',new T.Float32BufferAttribute(leafPositions,3))
  leaves.setAttribute('tint',new T.Float32BufferAttribute(leafColors,3))
  leaves.setAttribute('diameter',new T.Float32BufferAttribute(leafSizes,1))
  const leafInk=new T.ShaderMaterial({
    uniforms:{px:{value:44}},
    vertexShader:'uniform float px; attribute vec3 tint; attribute float diameter; varying vec3 pigment; void main(){pigment=tint; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=max(1.,diameter*px);}',
    fragmentShader:'varying vec3 pigment; void main(){vec2 p=gl_PointCoord-.5; if(abs(p.x+.34*p.y)+abs(p.y)*.78>.46)discard; gl_FragColor=vec4(pigment,1.);}'
  })
  scene.add(new T.Points(leaves,leafInk))

  const cloth=new T.BufferGeometry(), count=12, index=[]
  const position=new T.BufferAttribute(new Float32Array(flags.length*(count+1)*3*3),3)
  position.setUsage(T.DynamicDrawUsage)
  cloth.setAttribute('position',position)
  flags.forEach((flag,n)=>{
    for(let i=0;i<count;i++)for(let row=0;row<2;row++) {
      const a=(n*(count+1)+i)*3+row
      index.push(a,a+1,a+3,a+1,a+4,a+3)
    }
  })
  cloth.setIndex(index)
  const flagMesh=new T.Mesh(cloth,new T.MeshBasicMaterial({color:0xb93922,side:T.DoubleSide}))
  flagMesh.frustumCulled=false
  scene.add(flagMesh)
  function animate(seconds,pixelsPerUnit) {
    leafInk.uniforms.px.value=pixelsPerUnit
    let j=0
    for(const {base:[x,y,z],s} of flags) {
      for(let i=0;i<=count;i++) {
        const u=i/count, v=seconds*3.1-u*6.8+x*.19+z*.147
        const dy=s*u*(.105*Math.sin(v)-.038), dz=s*u*.257*Math.cos(v)
        const length=s*u*1.61, height=s*(.741-.177*u)
        position.setXYZ(j++,x+length,y+dy,z+dz)
        position.setXYZ(j++,x+length-.34*s*u**3,y+dy-.5*height,z+dz+.067*u*s)
        position.setXYZ(j++,x+length*.976,y+dy-height,z+dz-.032)
      }
    }
    position.needsUpdate=true
  }
  animate(0,44)
  return animate
}
