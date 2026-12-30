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
  const vertices=[],colors=[],course=[]
  function quad(a,b,c,d,tone,gain=1,tile=null) {
    ink.set(tone).multiplyScalar(gain)
    for(const p of [a,b,c,c,d,a]){
      vertices.push(...p)
      colors.push(ink.r,ink.g,ink.b)
    }
    if(tile){
      const [l,r,t,bottom]=tile
      course.push(l,t,r,t,r,bottom,r,bottom,l,bottom,l,t)
    }else course.push(0,0,0,0,0,0,0,0,0,0,0,0)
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
    // 每段的瓦垄数与材质坐标分开，保留旧地图的随机序列和地块边界。
    const courses=d*.5/(steps*.23), flutes=rich?1:2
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
          quad(a,b,c,e,tone,tint*range(.97,1.03),[i*flutes,(i+1)*flutes,1+j*courses,1+(j+1)*courses])
          if(j===steps-1) {
            const below=(p,h)=>[p[0],p[1]-h,p[2]]
            quad(e,c,below(c,.084),below(e,.084),roofEdge)
            quad(below(e,.084),below(c,.084),below(c,.129),below(e,.129),rich?oak:wood)
            if(rich||i%2===0)rod(roofEdge,e,c,.059)
          }
          if(i===0||i===rows-1){
            const p=i?b:a,q=i?c:e
            quad(p,q,[q[0],y-.062,q[2]],[p[0],y-.062,p[2]],rich?0xb78460:0xd2a678)
            rod(roofEdge,p,q,.092)
          }
        }
      }
      for(const end of sides){
        const tip=ridgePoint(end*1.04,1.05,side)
        tip[1]+=.094
        rod(roofEdge,ridgePoint(end,1,side),tip,.085)
        // 山花露梁，梁头随山墙斜面收进，檐角上挑。
        const gable=(t,h)=>{
          const p=ridgePoint(end,t,side)
          p[turn?2:0]+=end*(turn?-.025:.025)
          p[1]=y+h
          return p
        }
        rod(beam,gable(0,.014),gable(1,.014),.092)
        rod(wood,gable(0,.07),gable(.59,.07+rise*.218),.059)
        for(const t of [.32,.65,.94]){
          rod(wood,gable(t,.028),gable(t,ridgePoint(end,t,side)[1]-y-.016),.058)
        }
        if(rich)rod(roofEdge,tip,[tip[0],tip[1]+.096,tip[2]],.084)
      }
    }
    for(const sign of sides){
      for(const [a,b] of [[0,.73],[.73,1]])rod(roofEdge,ridgePoint(a*sign,0,1),ridgePoint(b*sign,0,1),.157)
      const center=ridgePoint(sign,0,1)
      const foot=[...center]
      foot[1]=y
      rod(beam,foot,center,.114)
      const tip=ridgePoint(sign*1.082,0,1)
      tip[1]+=.11
      rod(roofEdge,center,tip,.13)
      if(rich){
        const crest=ridgePoint(sign*1.061,0,1)
        crest[1]+=.265
        rod(roofEdge,tip,crest,.117)
        rod(roofEdge,center,crest,.102)
      }
    }
  }
  // 门扇、花棂和各店匾额共用一张彩绘图集。门框、窗台、挑梁另用实体木料。
  const panels=new Map()
  function panel(id,corners){
    if(!panels.has(id))panels.set(id,[])
    panels.get(id).push(corners)
  }
  function paintPanels(){
    if(typeof document==='undefined')return
    const atlas=document.createElement('canvas')
    atlas.width=1024
    atlas.height=256*Math.ceil(panels.size/4)
    const ctx=atlas.getContext('2d'), points=[], uv=[]
    function rect(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
    function frame(c,x,y,w,h,t){ctx.strokeStyle=c;ctx.lineWidth=t;ctx.strokeRect(x,y,w,h)}
    function disc(c,x,y,r){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()}
    let n=0
    for(const [id,items] of panels){
      const x=n%4*256,y=Math.floor(n/4)*256
      ctx.save()
      ctx.translate(x,y)
      const dark='#49332a',pine='#a16d42',gold='#efc780'
      rect(dark,0,0,256,256)
      if(id==='榫门'||id==='朱门'){
        for(const offset of [10,132]){
          const colored=id==='朱门'
          for(let i=0;i<4;i++)rect(colored?'#963d28':i%2?'#855234':'#78472f',offset+29*i,10,27,236)
          for(const h of [29,207])rect(dark,offset,h,114,16)
          for(const h of [37,215])for(const k of [15,98])disc('#d39f56',offset+k,h,4)
          const cx=offset+(offset===10?82:30)
          disc(dark,cx,109,15);disc(gold,cx,109,6)
          disc('#d4994e',cx,123,11);disc(dark,cx,123,7)
          frame(pine,offset,10,114,236,5)
        }
      }else if(id.startsWith('窗')){
        const rich=id==='窗阁', paper=id==='窗纸'
        const trim=rich?'#ba8651':paper?'#72452e':'#a6734b'
        rect(paper?'#e8c289':rich?'#563a2e':'#4f4033',12,12,232,232)
        for(let i=1;i<6;i++)rect(trim,40*i+2,12,11,232)
        for(const j of rich?[43,82,170,209]:[57,190])rect(trim,12,j,232,11)
        if(rich)for(const i of [28,107,188])frame('#e5b56f',i,105,39,39,7)
        frame(trim,15,15,226,226,14)
      }else{
        const banner=id.length===1
        rect(banner?'#9b3e2e':'#43392e',0,0,256,256)
        ctx.scale(1,banner?1:3.72)
        frame(gold,6,5,244,banner?246:58,banner?7:2)
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.fillStyle='#ffe3a0'
        ctx.font='bold '+(banner?167:48)+'px KaiTi,STKaiti,serif'
        ctx.fillText(id,128,banner?134:36,220)
      }
      ctx.restore()
      for(const corners of items)for(const i of [0,1,2,0,2,3]){
        points.push(...corners[i])
        uv.push((x+(i===1||i===2?253:3))/atlas.width,1-(y+(i<2?253:3))/atlas.height)
      }
      n++
    }
    const tex=new T.CanvasTexture(atlas)
    tex.colorSpace=T.SRGBColorSpace
    tex.anisotropy=8
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.computeVertexNormals()
    root.add(new T.Mesh(geo,new T.MeshLambertMaterial({map:tex})))
  }
  // 瓮、木柴、粮袋和檐下晾物都靠墙放置。只用房址选样，不额外消耗地貌的随机数。
  function furnish(point,trim,style,unit,rich){
    const side=style%2?1:-1
    const a=unit*side
    if(rich){
      for(const k of sides){
        const b=a+k*.194
        trim(0xb68d60,b,.226,.366,.335,.295,.144)
        for(const h of [.117,.337])trim(wood,b,h,.373,.056,.312,.144)
        part(orb,linen,...point(b,.497,.15),.319,.365,.309)
        part(log,straw,...point(b,.684,.15),.138,.078,.138)
      }
    }else if(style<2){
      for(const k of sides){
        const s=k>0?.36:.265, u=a+k*.192
        part(orb,k>0?0xa3613e:0x82775f,...point(u,.115+.55*s,.163),s,s*1.24,s)
        part(log,wood,...point(u,.115+1.111*s,.163),.63*s,.083,.63*s)
        part(log,beam,...point(u,.161+1.111*s,.163),.434*s,.01,.434*s)
      }
    }else{
      for(let j=0;j<3;j++){
        trim(j%2?oak:wood,a,.161+j*.087,.71-j*.047,.086,.172,.173)
      }
      for(const k of sides)trim(straw,a+.173*k,.243,.037,.281,.195,.171)
    }
    if(style===3){
      for(const k of sides)rod(wood,point(-a+k*.29,.098,.236),point(-a+k*.29,1.24,.096),.036)
      for(let j=0;j<6;j++)trim(oak,-a,.24+j*.174,.63,.043,.047,.213-j*.021)
    }else{
      trim(wood,-a,1.189,.868,.049,.061,.205)
      for(const k of sides)rod(beam,point(-a+k*.38,1.189,.205),point(-a+k*.38,1.322,.041),.044)
      for(let j=0;j<3;j++){
        const u=-a+(j-1)*.241
        if(style===0){
          trim([0x718383,0xe6c993,0xa65d47][j],u,.966,.203,.449,.039,.213)
          trim(linen,u,.815,.207,.039,.044,.214)
        }else{
          rod(straw,point(u,1.19,.21),point(u,.87,.21),.023)
          for(let i=0;i<3;i++)part(orb,i===2?straw:0xca8c3c,...point(u+.038*(i%2),1.098-i*.093,.223),.117,.148,.107)
        }
      }
    }
  }
  function house(label,x,z,w,d,{floors=1,turn=false,rich=false,kind='house',smoke=false,front=1}={}){
    mark(kind,x,z,w+.53,d+.53,label)
    const height=rich?1.63:range(1.34,1.54), tint=pick(clay)
    shade(x-.16,z+.14,w*1.53,d*1.66)
    box(stone,x,.12,z,w+.22,.245,d+.22)
    for(let level=0;level<floors;level++){
      const floor=.12+height*level
      box(tint,x,floor+height/2,z,w,height,d)
      box(wood,x,floor+.17,z,w+.097,.083,d+.103)
      box(beam,x,floor+height-.08,z,w+.28,.157,d+.28)
      if(level)box(beam,x,floor+.014,z,w+.67,.102,d+.67)
      for(const side of [0,1])for(const sign of sides){
        const width=side?d:w, depth=side?w:d
        const street=side?kind==='shop'&&sign===-Math.sign(x):sign===front
        const n=street||rich?3:2, unit=width/n
        const style=Math.abs(Math.round(x*31+z*17))%4
        function point(u,y,off){
          const t=depth*.5+off
          return [x+sign*(side?t:u),floor+y,z+sign*(side?-u:t)]
        }
        function trim(c,u,y,b,h,thick=.058,off=.017){
          box(c,...point(u,y,off),side?thick:b,h,side?b:thick)
        }
        function paint(id,u,y,w,h,off){
          panel(id,[point(u-w*.5,y-h*.5,off),point(u+w*.5,y-h*.5,off),
            point(u+w*.5,y+h*.5,off),point(u-w*.5,y+h*.5,off)])
        }
        for(let j=0;j<=n;j++){
          const post=(j/n-.5)*width
          if(!side||j>0&&j<n)trim(wood,post,height/2,.112,height,.112,0)
          if(street||rich){
            trim(wood,post,height-.093,.126,.133,.391,.134)
            rod(oak,point(post,height-.359,.042),point(post,height-.143,.277),.081)
            if(!level)trim(stone,post,.12,.157,.238,.164,.012)
          }
          if(j===n)break
          const a=post+unit/2
          if(!level&&street&&j===1){
            trim(beam,a,height*.46,unit*.83,height*.81,.085)
            paint(rich?'朱门':'榫门',a,height*.46,unit*.83,height*.81,.066)
            trim(oak,a,height*.88,unit*.97,.087,.138,.055)
            trim(0xb8a48c,a,.018,unit*1.09,.121,.37,.102)
          }else{
            const small=!rich&&!street, width=small?.68:unit*.75, h=height*(small?.33:.457), cy=height*(small?.65:.566)
            trim(beam,a,cy,width,h,.067)
            paint(rich?'窗阁':style%2?'窗纸':'窗木',a,cy,width,h,.058)
            trim(wood,a,cy-h*.5,width+.1,.063,.129,.05)
          }
        }
        if(level){
          trim(wood,0,.465,width+.56,.071,.084,.273)
          trim(oak,0,.15,width+.56,.052,.059,.273)
          for(let j=0;j<=16;j++)trim(j%4?oak:beam,(j/16-.5)*(width+.54),.254,j%4?.039:.076,.421,.048,.273)
        }
        const shopFront=label==='南关茶楼'?1:0
        if(rich&&street&&side===shopFront&&level===floors-1){
          const b=Math.min(1.88,width*.54)
          trim(beam,0,height-.272,b+.075,.45,.065,.336)
          paint(label,0,height-.272,b,.417,.382)
        }
        if(!level&&!side&&sign===front)furnish(point,trim,style,unit,rich)
      }
    }
    const top=.12+floors*height
    roof(x,top,z,(turn?d:w)+.79,(turn?w:d)+.79,turn,rich)
    if(rich)for(const side of sides){
      lantern(x+side*w*.39,top-.46,z+front*(d*.5+.29))
      lantern(x-Math.sign(x)*(w*.5+.27),top-.44,z+side*d*.37)
    }
    if(smoke){
      box(0xb69069,x+.65,top+.64,z-.4,.285,1.45,.29)
      box(wood,x+.65,top+1.23,z-.4,.3,.061,.304)
      box(roofEdge,x+.65,top+1.33,z-.4,.35,.096,.358)
      flat(x+.65,z-.4,.213,.22,top+1.381,0x493b34)
      chimneys.push([x+.65,top+1.41,z-.4])
    }
  }

  // 南门茶坊、脚店。摊棚退在官道外，布面下垂，以楹柱、陶瓮和筐货补近景。
  function booth(side,z,dye){
    const x=3*side
    const goods=side===1?(z<26?'茶':'布'):(z<26?'枣':'陶')
    mark('shop',x,z,1.55,2.78,'南关茶摊')
    shade(x,z,2.2,3.5)
    // 单层店的棚布系在檐口之下，茶楼则系在楼板下方。
    const pitch=goods==='茶'?.314:.158
    const pt=(t,v)=>[side*(2.23+1.44*t),1.38+pitch*t-.081*sin(t*Math.PI)+.058*v*v,z+1.35*v]
    for(let i=0;i<5;i++)for(let j=0;j<8;j++){
      const a=i/5,b=(i+1)/5,c=j/4-1,d=c+.25
      quad(pt(a,c),pt(a,d),pt(b,d),pt(b,c),dye,j%2?1:.84)
    }
    for(const k of sides){
      rod(wood,[2.32*side,.02,z+1.24*k],pt(0,k),.065)
      rod(wood,pt(0,k),pt(1,k),.065)
      rod(oak,[2.32*side,.93,z+1.24*k],pt(.36,k),.055)
      rod(wood,[2.32*side,.997,z+1.24*k],pt(0,k*.726),.04)
    }
    rod(beam,pt(0,-1),pt(0,1),.054)
    for(let i=0;i<8;i++){
      const a=pt(0,i/4-1),b=pt(0,(i+1)/4-1)
      const trim=(p,h)=>[p[0],p[1]-h,p[2]]
      quad(a,b,trim(b,.133),trim(a,.133),dye,i%2?.9:1.1)
      quad(trim(a,.133),trim(b,.133),trim(b,.161),trim(a,.161),linen)
    }
    const tag=(u,y)=>[side*2.19,y,z+.918+side*u]
    rod(wood,tag(-.238,1.218),tag(.238,1.218),.036)
    panel(goods,[tag(-.21,.794),tag(.21,.794),tag(.21,1.218),tag(-.21,1.218)])
    for(const k of sides)rod(straw,tag(k*.162,1.219),[side*2.25,1.385,z+.918+side*k*.162],.02)
    box(wood,x,.24,z,.75,.42,1.79)
    box(oak,x,.46,z,.85,.08,1.91)
    box(dye,side*2.609,.264,z,.039,.303,1.72)
    for(const k of sides)box(straw,side*2.588,.264+k*.107,z,.022,.025,1.68)
    for(let j=-1;j<=1;j++){
      const b=z+.551*j
      if(goods==='布'){
        for(let i=0;i<3;i++){
          const a=x+(i-1)*.224
          const hue=[0xd5a460,0x647973,0x91452f,0xb8ad80,0x586780][i+j+1]
          part(log,hue,a,.626,b,.232,.504,.232,0,Math.PI/2)
          part(log,straw,a,.626,b,.241,.044,.241,0,Math.PI/2)
        }
      }else if(goods==='茶'){
        if(!j){
          ball(0x996340,x,.685,b,.372,.337,.372)
          part(log,beam,x,.852,b,.187,.052,.187)
          rod(wood,[x,.622,b+.087],[x-.204,.826,b+.211],.097)
        }else for(const k of sides){
          part(log,linen,x+k*.142,.583,b,.213,.167,.213)
          part(log,wood,x+k*.142,.669,b,.179,.017,.179)
        }
      }else if(goods==='陶'){
        const h=j?.364:.513
        ball(j===-1?0xb58654:j?0x896044:0x698281,x,.5+h*.48,b,.348,h,.348)
        part(log,wood,x,.51+h*.91,b,.229,.094,.229)
        part(log,beam,x,.561+h*.91,b,.161,.015,.161)
      }else{
        part(log,straw,x,.55,b,.47,.11,.47)
        for(let k=0;k<6;k++){
          const r=k?.137:0
          part(orb,[0xca6734,0xd1a04c,0x949961][j+1],x+cos(k*1.256)*r,k?.67:.74,b+r*sin(k*1.256),.145,.15,.144)
        }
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
    for(const side of sides){
      const post=x+side*.97
      box(wood,post,.94,z,.124,1.86,.124)
      box(stone,post,.144,z,.24,.294,.236)
      box(wood,post,1.769,z,.143,.12,1.63)
      for(const k of sides)rod(oak,[post,1.329,z],[post,1.752,z+k*.58],.071)
    }
    rod(beam,[x-1.25,1.3,z],[x+1.25,1.3,z],.16)
    for(let i=-3;i<=3;i++)rod(straw,[x+i*.064,1.3,z],[x+i*.064+.058,1.3,z],.239)
    rod(wood,[x+1.19,1.3,z],[x+1.19,1.01,z+.133],.084)
    rod(beam,[x+1.16,1.01,z+.133],[x+1.416,1.01,z+.133],.068)
    rod(straw,[x,1.3,z+.099],[x,.834,z+.096],.033)
    for(const k of sides)rod(oak,[x,.841,z+.096],[x+.159*k,.665,z+.096],.037)
    part(log,wood,x,.546,z+.096,.328,.302,.328)
    for(const h of [.457,.625])part(log,beam,x,h,z+.096,.344,.042,.344)
    part(log,0x84a3a2,x,.697,z+.096,.287,.014,.287)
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
          {turn:side===dir,smoke:dir<0&&!inn,rich:inn,floors:inn?2:1,kind:inn?'shop':'house',front:-dir})
        const outer=x+side*8.01
        if(name==='榆泉村' && dir===1 && side===1) {
          well(outer,b)
          tree(outer-1.95,b+.29,.91)
          villager(outer-1.47,b-1.02,slate)
        } else if(name==='柳湾村' && dir<0 && side<0) {
          field(outer,b,3.35,2.98)
        } else {
          house(name+'院落',outer,z+dir*range(3.35,3.97),3.11,2.88,{turn:rand()<.56,front:-dir})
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
  box(beam,axleX+.53,1.21,millZ,2.67,.163,.16)
  // 水车以石脚承托人字木架。内外箍同桨板共用轮轴，转动时避开固定木枕。
  for(const side of sides){
    const pivot=axleX+side*.568
    for(const k of sides){
      const a=millZ+k*.788
      box(stone,pivot,.084,a,.287,.243,.421)
      box(wood,pivot,.224,a,.239,.073,.285)
      rod(wood,[pivot,.223,a],[pivot,1.228,millZ],.153)
    }
    box(beam,pivot,.647,millZ,.118,.101,1.048)
    box(oak,pivot,1.18,millZ,.152,.202,.434)
    part(log,oak,side*.298,0,0,.446,.153,.446,0,0,Math.PI/2,wheel)
    part(log,beam,side*.382,0,0,.291,.065,.291,0,0,Math.PI/2,wheel)
  }
  part(log,oak,axleX-.742,1.21,millZ,.309,.162,.309,0,0,Math.PI/2)
  for(let i=0;i<12;i++){
    const z=millZ-1.773+i*.319
    box(i%2?0xa58d74:0xc2aa8c,axleX+.645,.115,z,.198,.245,.307)
    if(i<2||i>9)box(wood,axleX+.529,.307,z,.37,.085,.294)
  }
  for(let j=0;j<20;j++){
    const angle=j*tau/20, c=cos(angle), s=sin(angle)
    for(const side of sides){
      box(beam,side*.31,1.036*c,1.036*s,.083,.093,.356,0,angle,0,wheel)
      box(oak,side*.31,.846*c,.846*s,.074,.061,.283,0,angle,0,wheel)
      if(!(j%2)){
        box(wood,side*.31,.521*c,.521*s,.082,1.06,.071,0,angle,0,wheel)
        box(straw,side*.31,.957*c,.957*s,.106,.085,.096,0,angle,0,wheel)
      }
    }
    box(j%2?oak:wood,0,1.08*c,1.08*s,.76,.249,.063,0,angle+.3,0,wheel)
    box(0xbe8857,0,1.177*c,1.177*s,.786,.044,.086,0,angle+.3,0,wheel)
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
  paintPanels()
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
  faces.setAttribute('course',new T.Float32BufferAttribute(course,2))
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
