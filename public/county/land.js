// 河西县郊。所有地物用同一组世界坐标绘制、登记，建设预览与场景共用地界。
window.makeCountyLand = function (T, scene, mark) {
  'use strict'
  let seed = 10721
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const range = (a,b) => a + (b-a)*rand(), pick = items => items[Math.floor(rand()*items.length)]
  const tau = Math.PI*2, sin = Math.sin, cos = Math.cos, sides = [-1,1]
  const wood=0x80523c, beam=0x594239, oak=0xad794e, roofEdge=0x514843, stone=0xae9983
  const straw=0xe0b66e, red=0xba4931, slate=0x5b717d, linen=0xf2d6a6
  const clay=[0xeac89a,0xe4bb8f,0xedd1aa,0xdec294], tiles=[0x646468,0x6f6969,0x807571,0x68656a]
  const root=new T.Group(), wheel=new T.Group(), batches=new Map()
  root.name='河西郊野'
  wheel.name='水磨木轮'
  scene.add(root)
  root.add(wheel)
  const cube=new T.BoxGeometry(), log=new T.CylinderGeometry(.5,.5,1,6)
  const timber=new T.CylinderGeometry(.5,.5,1,4,1,true)
  const orb=new T.IcosahedronGeometry(.5,0), oval=new T.SphereGeometry(.5,7,5)
  const disk=new T.CircleGeometry(.5,9).rotateX(-Math.PI/2), cone=new T.ConeGeometry(.5,1,8)
  const pose=new T.Object3D(), v=new T.Vector3(), u=new T.Vector3(), up=new T.Vector3(0,1,0), ink=new T.Color()
  function add(geo,tone,x,y,z,w,h,d,parent=root) {
    pose.position.set(x,y,z)
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    if(!batches.has(parent)) batches.set(parent,new Map())
    const shapes=batches.get(parent)
    if(!shapes.has(geo)) shapes.set(geo,[])
    shapes.get(geo).push([pose.matrix.clone(),new T.Color(tone)])
  }
  function part(geo,tone,x,y,z,w,h,d,yaw=0,pitch=0,roll=0,parent=root){
    pose.rotation.set(pitch,yaw,roll,'YXZ')
    add(geo,tone,x,y,z,w,h,d,parent)
  }
  const box=(...args)=>part(cube,...args)
  const ball=(...args)=>part(oval,...args)
  const shade=(x,z,w,d)=>part(disk,beam,x,.044,z,w,1,d)
  function rod(c,a,b,r){
    v.set(...a)
    u.set(...b).sub(v)
    v.addScaledVector(u,.5)
    const len=u.length()
    pose.quaternion.setFromUnitVectors(up,u.normalize())
    add(timber,c,v.x,v.y,v.z,r,len,r)
  }
  // 地貌与屋面按顶点着色，薄瓦、田垄、沙纹采用双面笔触。
  const vertices=[],colors=[]
  function quad(a,b,c,d,tone,gain=1) {
    ink.set(tone).multiplyScalar(gain)
    for(const p of [a,b,c,c,d,a]){
      vertices.push(...p)
      colors.push(ink.r,ink.g,ink.b)
    }
  }
  function flat(x,z,w,d,y,tone,gain=1){
    const l=x-w/2,r=x+w/2,n=z-d/2,s=z+d/2
    quad([l,y,n],[l,y,s],[r,y,s],[r,y,n],tone,gain)
  }

  // 黄沙铺至远景以外。底板高程固定，细碎的风痕不占建设格。
  const floor=new T.PlaneGeometry(432,432,84,84).rotateX(-Math.PI/2)
  const pos=floor.attributes.position, sand=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), z=pos.getZ(i)
    ink.set(0xe6c699).multiplyScalar(range(.93,1.04)+.036*sin(x*.31+z*.08)+.023*cos(z*.31))
    sand.push(ink.r,ink.g,ink.b)
  }
  floor.setAttribute('color',new T.Float32BufferAttribute(sand,3))
  const terrain=new T.Mesh(floor,new T.MeshLambertMaterial({vertexColors:true}))
  terrain.name='戈壁沙地'
  terrain.receiveShadow=true
  root.add(terrain)
  function ridge(x,z,w,d,h){
    const n=14, rings=[]
    const shape=Array.from({length:n+1},(_,i)=>[i*tau/n,range(.74,1.08)])
    shape[n]=shape[0]
    for(let j=0;j<5;j++){
      const t=j/4
      const row=shape.map(([a,k])=>{
        const r=(1-.89*t)*k
        return [x+w*(r*cos(a)+t*.08),-.15+h*t*(.42+.53*t)*range(.84,1.1),z+d*(r*sin(a)-t*.08)]
      })
      row[n]=row[0]
      rings.push(row)
      if(!j)continue
      for(let i=0;i<n;i++){
        const prev=rings[j-1]
        quad(prev[i],row[i],row[i+1],prev[i+1],[0xcbb18b,0xbda187,0xb09781,0xc5ac90][j-1],range(.91,1.08))
      }
    }
    for(let i=0;i<n;i+=2)quad(rings[4][i],[x+w*.08,h,z-d*.08],rings[4][i+2],rings[4][i+1],0xd3ba9f)
  }
  for(const side of sides){
    for(const x of [-87,-63,-47,-33,-17,16,57,78,94]){
      ridge(x,side*range(72,80),range(10,16),range(10,15),range(4,10))
      ridge(x,side*range(87,99),range(13,18),range(12,19),range(8,17))
    }
    for(const z of [-56,-39,-24,-14,18,34,54]){
      ridge(side*range(85,90),z,range(10,14),range(9,12),range(4,11))
    }
  }
  for(let i=0;i<1800;i++){
    const x=range(-99,99), z=range(-86,86)
    if(Math.abs(x)<25&&Math.abs(z)<21)continue
    flat(x,z,range(.25,1.2),range(.015,.1),.006,pick([0xdab98f,0xeed3ab,0xd8b68b]))
    if(i%3===0)flat(x+.37,z+.15,.62,.035,.006,0xd1b288)
  }

  // 祁连河每一单位采一条断面，登记精度与建桥时的宽度判断一致。
  const riverX=z=>36+2.8*sin(z*.093)+1.55*sin(z*.185)
  const banks=[-2.6,-2.3,-1.72,-.6,.77,1.7,2.3,2.6]
  const wash=[0xc5ac87,0x9db7a7,0x84b4b1,0x75a7a7,0x7dafae,0x9fb7a8,0xc5ac87]
  const edge=(z,index)=>[riverX(z)+banks[index],index===0||index===7?.015:.032,z]
  for(let j=-210;j<=210;j++){
    mark('river',riverX(j),j,4.6,1,'祁连河')
    for(let i=0;i<7;i++){
      quad(edge(j-.5,i),edge(j+.5,i),edge(j+.5,i+1),edge(j-.5,i+1),wash[i],range(.965,1.045))
    }
    if(Math.abs(j)<3||Math.abs(j)>80||Math.abs(Math.abs(j)-34)<4)continue
    for(const side of sides){
      const x=riverX(j)+side*2.3
      for(let i=0;i<3;i++) {
        const r=range(.08,.32)
        part(orb,pick([0xa79b85,0xb5aa92,0xc6b498]),x+range(-.17,.29),.04,j+range(-.48,.48),r,r*.7,r*1.52,rand())
      }
      if(rand()<.46)for(let k=0;k<6;k++){
        part(cone,pick([0xaaa873,0x858a58,0xc6b76c]),x+side*.24,.14,j+k*.08,.09,range(.25,.66),.09,0,0,range(-.45,.45))
      }
    }
  }
  const glintGeo=new T.CircleGeometry(.5,6).rotateX(-Math.PI/2)
  const glints=new T.InstancedMesh(glintGeo,new T.MeshBasicMaterial({color:0xc8ddd0}),236)
  glints.instanceMatrix.setUsage(T.DynamicDrawUsage)
  glints.frustumCulled=false
  const streaks=Array.from({length:glints.count},()=>[range(0,166),range(-2,2),range(.45,1.12),range(.13,.62)])
  root.add(glints)
  function stream(time){
    streaks.forEach(([start,dx,speed,length],i)=>{
      const z=(start+time*speed)%166-83
      pose.position.set(riverX(z)+dx,.037,z)
      pose.rotation.set(0,Math.atan(riverX(z+.5)-riverX(z-.5)),0)
      pose.scale.set(.043,1,length)
      pose.updateMatrix()
      glints.setMatrixAt(i,pose.matrix)
    })
    glints.instanceMatrix.needsUpdate=true
  }

  // 进城官道、村路及渡口。石板和车辙只画在路面，不重复占地。
  function road(label,x,z,w,d){
    mark('road',x,z,w,d,label)
    const vertical=w<d, length=Math.max(w,d)
    flat(x,z,w,d,.018,0xc9ae88)
    flat(x,z,w-(vertical?.4:0),d-(vertical?0:.4),.021,0xd6b991)
    for(let t=-length/2+.5;t<length/2;t+=range(.7,1.9)){
      for(const side of sides){
        const delta=(.64+.055*sin(t*.33))*side
        flat(x+(vertical?delta:t),z+(vertical?t:delta),vertical?.064:.81,vertical?.81:.064,.025,0xbda17d)
      }
    }
  }
  road('北关驿道',0,-115.5,4,189)
  road('南关商道',0,115.5,4,189)
  road('西出丝路',-117.5,0,185,4)
  road('东津驿道',28.5,0,7,4)
  road('东行丝路',125,0,170,4)
  for(let i=0;i<23;i++)for(let j=0;j<6;j++){
    const x=(j-2.5)*.65+(i%2-.5)*.12
    flat(x,21.24+i*.47,.63,.45,.031,pick([0xe0c9ac,0xd9bd98,0xd9c1aa,0xcfb99c]),range(.95,1.05))
  }
  function bridge(){
    mark('bridge',36,0,8,4,'东津桥')
    for(let i=0;i<40;i++)box(pick([0xb58760,0xac8058,0xa47851]),32.1+i*.2,.029,0,.193,.078,4)
    for(const side of sides){
      const z=side*1.88
      for(let j=0;j<=10;j++){
        const x=32+j*.8
        box(beam,x,.36,z,.114,.83,.12)
        box(oak,x,.79,z,.16,.11,.165)
        if(j%2===0)box(stone,x,.09,z,.3,.26,.32)
      }
      box(wood,36,.675,z,8.1,.09,.093)
      box(oak,36,.29,z,8.1,.067,.067)
    }
  }
  bridge()

  // 胡杨使用分叉木干与点叶。靠近南门的枝叶更密，远林按较小预算合批。
  const leaves=[],pigments=[],sizes=[]
  function tree(x,z,s=1,rich=false){
    mark('tree',x,z,.97*s,.97*s,'胡杨')
    const tones=pick([[0xe6a145,0xe9ad51,0xf6c965,0xf9d998],[0xa0a572,0xbcb77b,0xc3c68a,0xd8bc7b],
      [0xdf8f43,0xecaa55,0xf3b956,0xf5d484],[0x7a8c69,0x9fa880,0xb9b684,0xc6c78d]])
    shade(x,z,3.1*s,2.35*s)
    rod(wood,[x,.02,z],[x+.09*s,s*1.7,z],.148*s)
    const count=rich?10:6
    for(let i=0;i<count;i++){
      const angle=i*2.4, r=range(.38,.97)*s, dx=r*sin(angle),dz=r*cos(angle)
      const y=range(1.87,3.46)*s
      const branch=[x+dx*.69,s*1.71,z+dz*.61]
      rod(wood,[x+.056*s,s*range(.85,1.43),z],branch,.072*s)
      rod(beam,branch,[x+dx,y,z+dz],.04*s)
      for(let j=0;j<(rich?43:19);j++){
        leaves.push(x+dx+range(-.6,.6)*s,y+range(-.5,.45)*s,z+dz+range(-.58,.58)*s)
        pigments.push(...ink.set(pick(tones)).toArray())
        sizes.push(range(.095,rich?.275:.38)*s)
      }
    }
  }
  function lantern(x,y,z,s=.145){
    rod(wood,[x,y,z],[x,y+.31,z],.022)
    ball(red,x,y,z,s*1.64,s*2,s*1.62)
    for(const sign of sides)box(beam,x,y+sign*.88*s,z,s,.04,s)
    box(0xc77732,x,y-s*1.5,z,.025,.17,.025)
  }
  const chimneys=[]
  function roof(x,y,z,w,d,turn,rich){
    const tone=pick(tiles), rise=Math.min(1.39,d*.31), rows=Math.ceil(w/(rich?.157:.264)), steps=rich?5:3
    function ridgePoint(a,t,side){
      const u=a*w*(.412+.088*t), v=t*side*d*.5
      const h=rise*(Math.max(0,1-t)**1.74+Math.abs(a)**5*(.081+.26*t*t))
      return [x+(turn?v:u),y+h,z+(turn?-u:v)]
    }
    for(const side of sides){
      for(let i=0;i<rows;i++){
        const u=i*2/rows-1,v=(i+1)*2/rows-1, tint=range(.83,1.14)
        for(let j=0;j<steps;j++){
          const a=ridgePoint(u,j/steps,side),b=ridgePoint(v,j/steps,side)
          const c=ridgePoint(v,(j+1)/steps,side),e=ridgePoint(u,(j+1)/steps,side)
          quad(a,b,c,e,tone,tint*range(.97,1.03))
          if(rich&&i%2===0)rod(0x867d74,a,e,.03)
          if(j===steps-1) {
            rod(roofEdge,e,c,.082)
            if(rich)rod(wood,[e[0],e[1]-.084,e[2]],[c[0],c[1]-.084,c[2]],.062)
          }
          if(i===0||i===rows-1){
            const p=i?b:a,q=i?c:e
            quad(p,q,[q[0],y-.062,q[2]],[p[0],y-.062,p[2]],wood)
            rod(roofEdge,p,q,.092)
          }
        }
      }
      for(const end of sides){
        const tip=ridgePoint(end*1.04,1.05,side)
        tip[1]+=.094
        rod(roofEdge,ridgePoint(end,1,side),tip,.085)
      }
    }
    rod(roofEdge,ridgePoint(-1,0,1),ridgePoint(1,0,1),.129)
    for(const sign of sides){
      const tip=ridgePoint(sign*1.082,0,1)
      tip[1]+=.11
      rod(roofEdge,ridgePoint(sign,0,1),tip,.1)
    }
  }
  function house(label,x,z,w,d,{floors=1,turn=false,rich=false,kind='house',smoke=false}={}){
    mark(kind,x,z,w+.53,d+.53,label)
    const height=rich?1.63:range(1.34,1.54), tint=pick(clay)
    shade(x-.16,z+.14,w*1.53,d*1.66)
    box(stone,x,.12,z,w+.22,.245,d+.22)
    for(let level=0;level<floors;level++){
      const floor=.12+height*level
      box(tint,x,floor+height/2,z,w,height,d)
      box(wood,x,floor+.17,z,w+.097,.083,d+.103)
      box(beam,x,floor+height-.08,z,w+.28,.157,d+.28)
      for(const side of [0,1]){
        const width=side?d:w, depth=side?w:d
        const sign=side?(x>0?-1:1):1
        const n=Math.max(3,Math.floor(width/.96))
        function trim(c,u,y,b,h,thick=.058,off=.017){
          const t=sign*(depth*.5+off)
          box(c,x+(side?t:u),floor+y,z+(side?u:t),side?thick:b,h,side?b:thick)
        }
        for(let j=0;j<=n;j++){
          let a=(j/n-.5)*width
          trim(wood,a,height/2,.096,height,.09)
          if(j===n)break
          a+=width/(2*n)
          const door=!level&&j===Math.floor(n/2)
          const unit=width/n
          trim(door?0x6a4835:beam,a,height*(door?.45:.56),unit*.73,height*(door?.82:.46))
          if(rich){
            for(let k=-2;k<=2;k++)trim(0xb18254,a+k*.116*unit,height*.56,.028,height*.445,.028,.057)
            trim(0xc49265,a,height*.583,unit*.75,.042,.03,.065)
            trim(wood,a,height*.91,.17,.23,.3)
            if(level){
              trim(oak,a,.44,unit,.07,.065,.27)
              for(let k=-2;k<=2;k++)trim(oak,a+k*unit*.19,.22,.04,.44,.04,.27)
            }
          }
        }
      }
    }
    const top=.12+floors*height
    roof(x,top,z,(turn?d:w)+.79,(turn?w:d)+.79,turn,rich)
    if(rich)for(const side of sides){
      lantern(x+side*w*.39,top-.46,z+d*.5+.29)
      lantern(x-Math.sign(x)*(w*.5+.27),top-.44,z+side*d*.37)
    }
    if(smoke){
      box(0xb69069,x+.65,top+.64,z-.4,.285,1.45,.29)
      box(beam,x+.65,top+1.33,z-.4,.35,.096,.358)
      chimneys.push([x+.65,top+1.41,z-.4])
    }
  }

  // 南门茶坊、脚店。摊棚退在官道外，布面下垂，以楹柱、陶瓮和筐货补近景。
  function booth(side,z,dye){
    const x=3*side
    mark('shop',x,z,1.55,2.78,'南关茶摊')
    shade(x,z,2.2,3.5)
    const pt=(t,v)=>[side*(2.23+1.64*t),1.38+.51*t-.17*sin(t*Math.PI)+.078*v*v,z+1.35*v]
    for(let i=0;i<5;i++)for(let j=0;j<8;j++){
      const a=i/5,b=(i+1)/5,c=j/4-1,d=c+.25
      quad(pt(a,c),pt(a,d),pt(b,d),pt(b,c),dye,j%2?1:.84)
    }
    for(const k of sides){
      rod(wood,[2.32*side,.02,z+1.24*k],pt(0,k),.065)
      rod(wood,pt(0,k),pt(1,k),.065)
    }
    rod(beam,pt(0,-1),pt(0,1),.054)
    box(wood,x,.24,z,.75,.42,1.79)
    box(oak,x,.46,z,.85,.08,1.91)
    for(let j=-1;j<=1;j++){
      part(log,straw,x,.55,z+.54*j,.47,.11,.47)
      for(let k=0;k<6;k++){
        const r=k?.137:0
        part(orb,[0xca6734,0xd1a04c,0x949961][j+1],x+cos(k*1.256)*r,k?.67:.74,z+.54*j+r*sin(k*1.256),.145,.15,.144)
      }
    }
    lantern(2.31*side,1.09,z-1.04,.125)
    for(const k of sides){
      const a=x+side*.25, b=z+k*1.17
      ball(0xa16b42,a,.285,b,.41,.52,.41)
      part(log,beam,a,.529,b,.27,.06,.27)
      part(log,oak,a,.561,b,.205,.02,.205)
    }
  }
  for(const side of sides){
    house(side<0?'安边脚店':'南关茶楼',side*5.39,23.71,3.28,3.47,{rich:true,turn:true,floors:side>0?2:1,kind:'shop'})
    house('行商邸店',side*5.43,28.52,3.38,3.54,{turn:true,rich:true,kind:'shop'})
    house('南关里',side*10.18,23.58,3.43,3.03,{turn:true})
    house('南关里',side*14.65,23.82,3.31,3.36,{smoke:true})
    booth(side,side===1?23.78:24.29,side>0?slate:0x8b7956)
    booth(side,side===1?28.6:29.14,side>0?0x9f593b:0x54777a)
    tree(side*7.92,25.55,1.08,true)
    tree(side*3.05,side>0?26.31:27.07,.82,true)
    tree(side*17.1,24.94,1.15)
    tree(side*3.22,31.62,1.03,true)
  }
  house('南关驿舍',-10.65,28.83,3.7,3.4,{smoke:true})
  house('南关驿舍',-15.31,28.5,3.34,3.23,{turn:true})
  tree(-2.92,21.99,1.06,true)
  tree(-12.91,30.74,.92)

  function well(x,z){
    mark('house',x,z,2.76,2.25,'榆泉老井')
    shade(x,z,3.5,3.2)
    part(log,stone,x,.16,z,1.72,.29,1.72)
    part(log,0x4b5e59,x,.34,z,1.21,.12,1.21)
    for(let j=0;j<12;j++){
      const a=tau*j/12
      box(j%2?0xc7b08f:stone,x+.7*sin(a),.429,z+.7*cos(a),.36,.24,.219,a)
    }
    for(const side of sides)box(wood,x+side*.97,.94,z,.124,1.86,.124)
    rod(beam,[x-1.25,1.3,z],[x+1.25,1.3,z],.16)
    rod(straw,[x,1.3,z],[x,.46,z],.033)
    roof(x,1.83,z,2.79,1.86,false,false)
  }
  function villager(x,z,tone){
    shade(x,z,.51,.4)
    part(cone,tone,x,.385,z,.357,.74,.32)
    ball(tone,x,.475,z,.263,.235,.22)
    ball(0xc9956c,x,.641,z,.163,.187,.147)
    part(cone,straw,x,.747,z,.424,.172,.424)
    for(const side of sides)rod(tone,[x+side*.092,.526,z],[x+side*.131,.372,z+.146],.077)
  }
  function village(name,x,z){
    road(name+'村街',x,z,18.9,2.32)
    for(const side of sides){
      for(const dir of sides){
        const a=x+side*3.68,b=z+dir*range(3.45,3.94)
        const inn=name==='桥头村' && dir<0 && side===1
        house(inn?'桥头货栈':name+'民宅',a,b,range(3.14,3.47),range(2.81,3.23),
          {turn:side===dir,smoke:dir<0&&!inn,rich:inn,floors:inn?2:1,kind:inn?'shop':'house'})
        const outer=x+side*8.01
        if(name==='榆泉村' && dir===1 && side===1) {
          well(outer,b)
          tree(outer-1.95,b+.29,.91)
          villager(outer-1.47,b-1.02,slate)
        } else if(name==='柳湾村' && dir<0 && side<0) {
          field(outer,b,3.35,2.98)
        } else {
          house(name+'院落',outer,z+dir*range(3.35,3.97),3.11,2.88,{turn:rand()<.56})
        }
        tree(x+side*5.9,b+dir*1.47,range(.7,1.13))
        const cx=x+side*8.11,cz=z+dir*5.9
        box(0xc6986b,cx,.43,cz,3.2,.86,.17)
        box(roofEdge,cx,.86,cz,3.28,.076,.23)
        mark('house',cx,cz,3.28,.3,name+'院墙')
        for(let i=-1;i<=1;i++) {
          const px=cx+i*.74,pz=cz+.61*dir
          part(log,straw,px,.37,pz,.61,.72,.61)
          part(cone,0xc29048,px,.91,pz,.75,.46,.75)
          part(log,wood,px,.54,pz,.627,.066,.627)
        }
        mark('house',cx,cz+.61*dir,2.42,.74,name+'谷垛')
      }
      const post=x+side*1.69
      box(wood,post,.848,z-1.59,.086,1.69,.086)
      box(oak,post,1.61,z-1.42,.085,.09,.47)
      lantern(post,1.33,z-1.27)
      villager(x+side*range(2.78,5.62),z+.59,pick([0x905541,0x79908b,slate]))
      villager(x+side*.66,z+range(-4.88,-2.41),pick([0xa07745,0x64634e,0x7c5650]))
    }
  }
  road('桥头村道',49,-11,2.4,18)
  road('榆泉村道',-43,-19.5,2.4,35)
  road('柳湾村道',17,47,2.4,14)
  road('柳湾村道',4.76,47,5.52,2.32)
  village('桥头村',49,-12)
  village('榆泉村',-43,-28)
  village('柳湾村',17,47)

  // 东岸水磨。轴心平行东西，桨板绕轴转动。
  const millZ=14, axleX=riverX(millZ)+1.87
  house('祁连水磨',axleX+2.62,millZ,3.78,3.74,{turn:true,kind:'mill',rich:true,smoke:true})
  wheel.position.set(axleX,1.21,millZ)
  box(beam,axleX+.58,1.21,millZ,2.58,.163,.16)
  for(const side of sides)rod(wood,[axleX-.6,0,millZ+side*.59],[axleX-.6,1.24,millZ],.127)
  for(let j=0;j<20;j++){
    const angle=j*tau/20, c=cos(angle), s=sin(angle)
    for(const side of sides){
      box(beam,side*.31,1.036*c,1.036*s,.083,.093,.356,0,angle,0,wheel)
      if(!(j%2))box(wood,side*.31,.521*c,.521*s,.082,1.06,.071,0,angle,0,wheel)
    }
    box(j%2?oak:wood,0,1.08*c,1.08*s,.76,.249,.063,0,angle+.3,0,wheel)
  }
  tree(axleX+5.49,12.67,1.02)
  tree(axleX+5.17,16.11,.95)

  function canal(x1,x2,z){
    const x=(x1+x2)/2, w=x2-x1
    mark('canal',x,z,w,.84,'引水支渠')
    flat(x,z,w,.84,.037,0x7eaba4)
    for(const side of sides)box(0xb29e81,x,.063,z+side*.414,w,.127,.119)
    for(let i=x1+.5;i<x2-.4;i+=range(.7,1.4))flat(i,z+range(-.24,.24),.43,.038,.041,0xb9cfc0)
  }
  function field(x,z,w,d){
    mark('field',x,z,w,d,'灌田')
    const tone=pick([0x8caa68,0xa8b36c,0x819860,0xbaaa59,0xc7af61,0x9ba358])
    const vertical=rand()>.45, count=Math.floor((vertical?w:d)*3.54)
    flat(x,z,w,d,.023,0xaa935d)
    for(let j=0;j<count;j++){
      const f=(j+.5)/count-.5
      flat(x+(vertical?f*w:0),z+(vertical?0:f*d),vertical?.225:w-.18,vertical?d-.18:.225,.068,tone,range(.88,1.12))
    }
    for(const side of sides){
      box(0xb79d72,x+w*.5*side,.053,z,.142,.11,d)
      box(0xd0ae77,x,.054,z+d*.5*side,w,.11,.151)
    }
    for(let i=0;i<20;i++)part(orb,tone,x+range(.33,w-.33)-w/2,.111,z+range(.33,d-.33)-d/2,.34,.244,.36)
  }
  canal(5,riverX(-28)-2.29,-28)
  canal(5,riverX(-45)-2.29,-45)
  canal(riverX(23)+2.29,66,23)
  canal(riverX(42)+2.29,66,42)
  for(let i=0;i<3;i++){
    for(const z of [-32.53,-40.43])field(8.62+7.47*i,z,6.97,7.36)
    field(47.03+i*7.56,27.19,7.1,6.77)
    field(49.92+i*6.35,46.83,5.84,7.72)
  }
  for(let i=0;i<2;i++)for(let j=0;j<2;j++)field(53.84+i*8.16,9.37+j*8.35,7.76,7.82)

  // 木栏低草，牲畜分布沿食槽和饮水槽错开。
  function pasture(x,z){
    const w=19,d=12
    mark('pasture',x,z,w,d,'郊野牧场')
    flat(x,z,w,d,.022,0xbebb77)
    for(const side of sides){
      for(let i=0;i<=12;i++)box(wood,x+(i/12-.5)*w,.364,z+side*d/2,.1,.735,.1)
      for(let i=1;i<8;i++)box(wood,x+side*w/2,.364,z+(i/8-.5)*d,.1,.735,.1)
      for(const y of [.27,.57]){
        box(oak,x,y,z+side*d/2,w,.073,.082)
        box(oak,x+side*w/2,y,z,.082,.073,d)
      }
    }
    for(let i=0;i<195;i++) {
      part(orb,pick([0xacaa61,0xb1b875,0x98995a]),x+range(-9.2,9.2),.052,z+range(-5.74,5.74),.38,.145,.31)
    }
    for(let i=0;i<18;i++){
      const a=x+(i%6-2.5)*2.87+range(-.67,.67),b=z+(Math.floor(i/6)-1)*3.36+range(-.89,.89)
      const cow=i%4===0,s=cow?1.33:.86,c=cow?pick([0x996344,0x9c7e60,0x754832]):pick([linen,0xefe2c6,0xf6eacf])
      const yaw=rand()*tau, face=cow?c:0x796052
      const local=(u,v,h)=>[a+s*(u*cos(yaw)+v*sin(yaw)),h*s,b+s*(-u*sin(yaw)+v*cos(yaw))]
      shade(a,b,.98*s,.78*s)
      ball(c,a,.43*s,b,.49*s,.46*s,.85*s,yaw)
      ball(face,...local(0,.416,.51),.254*s,.333*s,.315*s,yaw,.6)
      ball(beam,...local(0,.535,.432),.201*s,.125*s,.148*s,yaw)
      for(const k of sides){
        for(const l of sides)box(beam,...local(k*.149,l*.241,.188),.072*s,.342*s,.072*s,yaw)
        ball(face,...local(.133*k,.421,.581),.163*s,.088*s,.074*s,yaw)
        if(cow)rod(linen,local(k*.09,.398,.59),local(k*.229,.39,.756),.039)
      }
    }
  }
  pasture(-41,32)
  pasture(56,-40)

  // 溪岸两处保留平滩，给玩家另择桥位。南关以东、西郊驿道以南保持连片空地。
  for(const z of [-56,-50,-41,-25,-19,-13,-7,6,9,16,20,26,29,39,46,51,56]){
    tree(riverX(z)-3.35,z,range(.77,1.23))
    if(z!==16)tree(riverX(z)+3.54,z+.65,range(.81,1.15))
  }
  function grove(x,z,n,m){
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      if(rand()<.16)continue
      tree(x+i*2.17+range(-.6,.6),z+j*2.34+range(-.53,.53),range(.76,1.27))
    }
  }
  grove(-65,-18,6,6)
  grove(-66,20,5,8)
  grove(-36,-50,7,5)
  grove(-18,-34,4,4)
  grove(-21,36,5,4)
  grove(51,-27,6,3)
  grove(57,35,4,3)
  grove(24,29,2,4)
  for(const [x,z] of [[-29,-7],[-48,5],[-27,13],[-49,20],[-33,19],[29,13],[29,-11],[-24,27],[-6,35],[7,42]]){
    tree(x,z,range(.94,1.18))
    tree(x+1.89,z+.9,range(.71,.89))
  }
  for(const [x,z] of [[-56,-39],[-16,51],[-56,10],[18,-51],[62,-6],[-57,46]]){
    mark('rock',x,z,6.9,4.7,'戈壁砾岩')
    for(let i=0;i<32;i++){
      const k=range(.11,1), r=(1-k)*1.81+.44, a=rand()*tau
      part(orb,pick([0xba9979,0xbca189,0xa69181,0xc4ab8b]),x+cos(a)*k*3.1,.12,z+sin(a)*k*1.94,r*1.24,r*1.12,r,rand())
    }
  }
  // 每种静态几何只提交一次，水轮随父节点转动。
  const solid=new T.MeshLambertMaterial()
  const shadow=new T.MeshBasicMaterial({transparent:true,opacity:.166,depthWrite:false})
  for(const [parent,shapes] of batches){
    for(const [geo,rows] of shapes){
      const mesh=new T.InstancedMesh(geo,geo===disk?shadow:solid,rows.length)
      rows.forEach(([matrix,tint],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint)})
      if(geo!==disk){
        mesh.receiveShadow=true
        mesh.castShadow=parent!==wheel
      }
      parent.add(mesh)
    }
  }
  const faces=new T.BufferGeometry()
  faces.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  faces.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  faces.computeVertexNormals()
  const painted=new T.Mesh(faces,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  painted.receiveShadow=true
  root.add(painted)
  const leafGeo=new T.BufferGeometry()
  leafGeo.setAttribute('position',new T.Float32BufferAttribute(leaves,3))
  leafGeo.setAttribute('tint',new T.Float32BufferAttribute(pigments,3))
  leafGeo.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
  const leafInk=new T.ShaderMaterial({
    uniforms:{px:{value:42}},
    vertexShader:'uniform float px;attribute vec3 tint;attribute float size;varying vec3 c;void main(){c=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,px*size);}',
    fragmentShader:'varying vec3 c;void main(){vec2 q=gl_PointCoord-.5;if(abs(q.x+q.y*.34)+.78*abs(q.y)>.46)discard;gl_FragColor=vec4(c,1.);}'
  })
  root.add(new T.Points(leafGeo,leafInk))
  const smoke=new T.BufferGeometry()
  const wisps=[]
  for(const [x,y,z] of chimneys)for(let j=0;j<11;j++)wisps.push(x,y,z)
  smoke.setAttribute('position',new T.Float32BufferAttribute(wisps,3))
  smoke.setAttribute('delay',new T.Float32BufferAttribute(wisps.filter((_,i)=>i%3===0).map((_,i)=>i/11),1))
  const vapour=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0},px:leafInk.uniforms.px},
    vertexShader:'uniform float time,px;attribute float delay;varying float fade;void main(){float f=fract(delay+time*.19);vec3 p=position+vec3(f*f*1.23+sin(f*9.+position.z)*.092,f*2.53,.26*f);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=max(1.,px*(.36+f*.91));fade=.26*(1.-f);}',
    fragmentShader:'varying float fade;void main(){gl_FragColor=vec4(.96,.90,.79,fade*(1.-smoothstep(.06,.5,length(gl_PointCoord-.5))));}'
  })
  root.add(new T.Points(smoke,vapour))
  return function updateLand(seconds,pixelsPerUnit){
    wheel.rotation.x=seconds*.53
    leafInk.uniforms.px.value=pixelsPerUnit
    vapour.uniforms.time.value=seconds
    stream(seconds)
  }
}
