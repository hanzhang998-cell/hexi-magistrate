// 河西县城。场景坐标与占地共用同一套局部坐标，+z 朝向建筑正门。
// 木构、瓦片、石道等不逐屋提交。全城按几何合批，动态物件仅有旗面与点叶。
window.makeCountyTown = function makeCountyTown(T, scene, mark, districts) {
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
  const cube=new T.BoxGeometry(), rod=new T.CylinderGeometry(.5,.5,1,districts?4:5,1,true)
  const orb=districts ? new T.SphereGeometry(.5,5,4) : new T.SphereGeometry(.5,6,5)
  const verts=[], colors=[], course=[], leafPositions=[], leafColors=[], leafSizes=[]
  const flags=[], signsList=[]
  const cos=[1,0,-1,0], sin=[0,1,0,-1]
  let ox=0, oz=0, turn=0
  let frame=null
  // 新县每块地各有朝向、标高和缩尺。只变换这一地块刚写入的顶点，仍与其他院落合批。
  function parcel(x,y,z,side,sx,sy,sz,draw) {
    const start=verts.length, first=signsList.length
    frame=new T.Matrix4().makeRotationY(side*pi/2)
    frame.scale(v.set(sx,sy,sz)).setPosition(x,y,z)
    draw()
    for(let j=start;j<verts.length;j+=3)v.fromArray(verts,j).applyMatrix4(frame).toArray(verts,j)
    for(let i=first;i<signsList.length;i++)for(const p of signsList[i].corners)
      v.fromArray(p).applyMatrix4(frame).toArray(p)
    frame=null
  }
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
    if(frame)pose.matrix.premultiply(frame)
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
  function quad(a,b,c,d,tone,light=1,uv=null) {
    if(uv){
      const [l,r,t,bottom]=uv
      course.push(l,t,r,t,r,bottom,r,bottom,l,bottom,l,t)
    }else course.push(0,0,0,0,0,0,0,0,0,0,0,0)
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
    ball(0xdc4624,x,y,z,1.82*r,2*r)
    for(const k of signs){
      box(gold,x,y+k*r*.93,z,.67*r,.24*r,.67*r)
      box(ink,x,y+k*r*1.057,z,.85*r,.082*r,.85*r)
      for(const s of signs){
        const band=(a,b)=>[x+s*a*r,y+b*r,z+k*.78*r]
        beam(0xfca352,band(.22,.51),band(.35,0),r*.072)
        beam(0xd58337,band(.35,0),band(.22,-.5),r*.062)
      }
    }
    ball(gold,x,y-1.27*r,z,.32*r,.31*r)
    box(red,x,y-1.77*r,z,.24*r,.71*r,.24*r)
  }
  function banner(x,y,z,s) {
    beam(ink,[x,y,z],[x,y+2.45*s,z],.061*s)
    ball(gold,x,y+2.46*s,z,.12,.14)
    flags.push({base:point(x,y+2.35*s,z),s,frame})
  }
  function jar(x,z,s) {
    ball(pick([0x97603d,0xb77f56,0x895c45]),x,s*.45,z,.79*s,.9*s)
    beam(wood,[x,.79*s,z],[x,.96*s,z],.5*s)
    ball(ink,x,.96*s,z,.35*s,.014*s)
  }
  function leaf(x,y,z,tone,size) {
    v.set(...point(x,y,z))
    if(frame)v.applyMatrix4(frame)
    leafPositions.push(v.x,v.y,v.z)
    leafColors.push(...color.set(tone).toArray())
    leafSizes.push(size)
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
  // 正脊两端的鸱尾与垂脊。单独勾勒轮廓，转至山面也有厚度。
  function finial(p,side,strength) {
    const tip=(a,b)=>[p[0]+a*side*strength,p[1]+b*strength,p[2]]
    const arc=[[0,-.035],[.128,.018],[.211,.133],[.215,.245],[.15,.33],[.049,.315],[.018,.252],[.067,.211]]
    for(let i=1;i<arc.length;i++)
      beam(ink,tip(...arc[i-1]),tip(...arc[i]),(.146-i*.01)*strength)
    for(const k of signs){
      const at=(a,b)=>{const v=tip(a,b);v[2]+=k*.071*strength;return v}
      quad(at(-.135,-.056),at(.061,.21),at(.184,.093),at(.125,-.02),0x5e5043)
      const bead=at(.071,.067)
      ball(0xc59c63,...bead,.075*strength,.079*strength,.046*strength)
    }
  }
  function roof(y,w,d,h,tone,rich=false,kind) {
    // 四坡屋面共享一条翼角曲线；民宅保留两坡悬山和外露山花。
    const official=kind==='gate'||kind==='temple'||kind==='yamen'
    const hip=official||kind==='wall'
    const W=w*.5,D=d*.5,N=Math.ceil(w/(rich ? .17 : .245)),K=rich?5:3
    const run=hip?Math.min(W*.72,D*.82):d*.157
    const rise=h*(kind==='gate'?1.17:1)
    const fall=t=>Math.max(0,1-t)**1.69
    const curl=t=>.085+(official?.34:.283)*t*t
    const height=(u,t)=>y+rise*(fall(t)+Math.abs(u)**5*curl(t))
    const sample=(u,t,k)=>[u*(W-run*(1-t)),height(u,t),k*t*D]
    const end=(k,u,t)=>[k*(W-run*(1-t)),y+rise*(fall(t)+curl(t)*(1-t+t*Math.abs(u)**4)),u*t*D]
    const lower=(p,dy)=>[p[0],p[1]-dy,p[2]]
    const flutes=rich?1:2, rows=Math.round(Math.hypot(D,rise)/.217)
    function eave(a,b,facing,i,across=false) {
      quad(a,b,lower(b,.095),lower(a,.095),ink)
      if(!rich)return
      const step=(p,f,dy)=>[p[0]+(across?facing*f:0),p[1]+dy,p[2]+(across?0:facing*f)]
      const mid=a.map((v,k)=>(v+b[k])*.5)
      beam(wood,step(a,-.044,-.127),step(b,-.044,-.127),.071)
      if(official||i%2===0){
        // 筒瓦端头与椽头各自沿飞檐抬升，形成有虚实的檐口。
        beam(0x564e44,step(a,-.098,-.02),step(a,.044,-.01),.084)
        beam(i%2?pine:0x997456,step(mid,-.26,-.166),step(mid,-.015,-.15),.065)
        if(official)beam(0xb89e73,step(a,.039,-.012),step(a,.052,-.012),.039)
      }
    }
    for(const k of signs) {
      for(let i=0;i<N;i++) {
        const u=2*i/N-1,v=2*(i+1)/N-1, shade=between(.76,1.28)
        for(let j=0;j<K;j++) {
          const t=j/K,s=(j+1)/K
          const a=sample(u,t,k),b=sample(v,t,k),c=sample(v,s,k),e=sample(u,s,k)
          quad(a,b,c,e,tone,shade*between(.965,1.055),[i*flutes,(i+1)*flutes,1+t*rows,1+s*rows])
          if(rich && i%2===0) {
            const f=sample(u+.39/N,t,k),g=sample(u+.39/N,s,k)
            quad(a,lower(f,-.027),lower(g,-.027),e,tone,1.54)
            quad(lower(f,-.027),sample(u+.61/N,t,k),sample(u+.61/N,s,k),lower(g,-.027),tone,.52)
          }
          if(j===K-1)eave(e,c,k,i)
        }
      }
      if(hip){
        const count=Math.ceil(d/.158)
        for(let i=0;i<count;i++)for(let j=0;j<K;j++){
          const u=2*i/count-1,v=2*(i+1)/count-1,t=j/K,s=(j+1)/K
          const a=end(k,u,t),b=end(k,v,t),c=end(k,v,s),e=end(k,u,s)
          quad(a,b,c,e,tone,.99+.112*Math.sin(23*i),[i,i+1,1+t*rows,1+s*rows])
          if(j===K-1)eave(e,c,k,i,true)
        }
      }
      for(const side of signs) {
        for(let i=0;i<K;i++) {
          const a=sample(side,i/K,k),b=sample(side,(i+1)/K,k)
          beam(ink,a,b,hip?.128:.078)
          if(!hip){
            quad(a,b,[b[0],y-.048,b[2]],[a[0],y-.048,a[2]],0xad7e59)
            if(i%2===0)beam(wood,a,[a[0],y-.045,a[2]],.058)
          }else{
            beam(0x978271,lower(a,-.046),lower(b,-.046),.048)
            if(official&&i>1&&i<K-1){
              const p=a.map((c,j)=>(c+b[j])*.5)
              beam(ink,p,lower(p,-.103),.083)
              ball(ink,p[0]+side*.03,p[1]+.107,p[2]+k*.025,.112,.112)
            }
          }
        }
        if(!hip){
          // 山墙横枋和立柱，封住悬山底部，避免只看到光秃的三角板。
          beam(wood,[side*W,y-.052,k*D],[side*(W-run),y-.052,0],.104)
          beam(wood,[side*(W-run),y,0],[side*(W-run),height(1,0),0],.102)
          beam(0x976747,sample(side,.5,k),[side*W,y-.074,k*D],.076)
        }
        const foot=sample(side,1,k),tip=sample(side*1.031,1.047,k)
        tip[1]+=.104*rise
        beam(ink,foot,tip,rich?.106:.078)
        if(rich){
          beam(ink,tip,[tip[0]-side*.052,tip[1]+.085,tip[2]],.068)
          if(official){
            const p=lower(foot,.279)
            beam(ink,foot,p,.018)
            ball(0xae7d42,...p,.121,.151)
            beam(0x8d4a25,p,lower(p,.129),.041)
          }
        }
      }
    }
    const left=sample(-1,0,1),right=sample(1,0,1)
    // 反曲的正脊。两层深浅脊瓦压在屋面交线上。
    const ridge=u=>[u*(W-run),height(u,0)+.026,0]
    for(let j=0;j<8;j++){
      const a=ridge(j/4-1),b=ridge((j+1)/4-1)
      beam(ink,a,b,official?.197:.132)
      if(rich)beam(0x958271,lower(a,-.09),lower(b,-.09),.067)
    }
    for(const k of signs) {
      const p=k<0?left:right, q=sample(k*1.055,0,1)
      q[1]+=.128
      beam(ink,p,q,.109)
      if(hip||rich)finial(p,k,official?1.04:.69)
    }
  }

  // 窗纸、格心、门板共用一片实例几何。槛、抱框、梁头等挑出墙面的木构保留厚度。
  const panel=new T.PlaneGeometry(1,1)
  const wallTurns=[0,1,2,3].map(i=>new T.Quaternion().setFromAxisAngle(up,i*pi/2))
  function facingPanel(tone,x,y,z,w,h) {
    part(panel,tone,point(x,y,z),w,h,1,wallTurns[turn])
  }
  function entrance(x,y,z,w,h,frame,official,raised) {
    const head=y+h-.22, sill=y+.216, middle=(head+sill)/2
    const leaf=official ? 0x973e2a : 0x855038
    facingPanel(ink,x,middle,z+.012,w,head-sill)
    box(frame,x,head,z+.054,w+.12,.09,.12)
    box(pine,x,sill+.057,z+.067,w+.07,.11,.132)
    if(!raised)box(stone,x,y+.058,z+.206,w+.21,.116,.22)
    for(const k of signs) {
      const jamb=x+k*w*.49, cx=x+k*w*.225
      box(frame,jamb,middle,z+.057,.071,head-sill,.086)
      box(0x968574,jamb,sill+.008,z+.122,.134,.173,.223)
      facingPanel(leaf,cx,middle,z+.024,w*.427,head-sill-.086)
      for(const side of signs) {
        facingPanel(wood,cx+side*w*.076,middle,z+.034,.012,head-sill-.094)
        facingPanel(ink,cx,middle+side*(head-sill)*.304,z+.044,w*.419,.044)
      }
      facingPanel(ink,x+k*.074,middle,z+.052,.094,.124)
      ball(gold,x+k*.074,middle+.018,z+.071,.052,.065,.047)
      if(official) {
        // 院门铺首下悬铜环，保留镂空，远望仍读成一对铜饰。
        const ring=(j,r)=>[x+k*.074+r*Math.cos(j*pi/4),middle-.04+r*Math.sin(j*pi/4),z+.09]
        for(let j=0;j<8;j++)
          quad(ring(j,.044),ring(j+1,.044),ring(j+1,.028),ring(j,.028),gold)
        for(let j=0;j<3;j++)for(const side of signs)
          facingPanel(gold,cx+(j-1)*w*.131,middle+side*(head-sill)*.304,z+.057,.029,.029)
      }
    }
  }
  function lattice(x,y,z,w,h,frame,tall,dark,temple) {
    const paper=dark ? 0x564538 : temple ? 0xcaa36b : 0xb99978
    const bar=dark ? 0xb88e65 : frame
    facingPanel(frame,x,y,z+.012,w,h)
    facingPanel(paper,x,y,z+.024,w-.07,h-.073)
    const count=tall ? 5 : 3
    for(let i=1;i<=count;i++) {
      const center=i===(count+1)/2
      facingPanel(center?frame:bar,x+w*(i/(count+1)-.5),y,z+.036,center ? .041 : .022,h-.055)
    }
    if(tall) {
      for(const k of signs) {
        facingPanel(bar,x,y+k*h*.254,z+.044,w-.071,.029)
        facingPanel(temple?gold:pine,x,y+k*h*.39,z+.046,w-.071,.019)
      }
      if(temple) {
        const diamond=(r,c,d)=>quad([x-r,y,z+d],[x,y-r,z+d],[x+r,y,z+d],[x,y+r,z+d],c)
        diamond(.119,frame,.052)
        diamond(.081,gold,.06)
      }
      box(frame,x,y-h/2,z+.05,w+.052,.055,.101)
    } else facingPanel(bar,x,y+.058,z+.044,w-.054,.026)
  }
  function awning(w,z,tone,h,label,upper) {
    const width=w*.82, top=h-.084, edge=top-.201
    for(const k of signs) {
      const x=k*width*.5
      box(wood,x,edge*.5,z+.78,.054,edge+.186,.054)
      beam(pine,[x,edge-.29,z+.78],[x,edge+.016,z+.37],.047)
      beam(ink,[x,top,z+.084],[x,edge,z+.878],.044)
      if(!upper) {
        box(ink,x+k*.104,edge,z+.78,.255,.045,.042)
        lantern(x+k*.172,edge-.206,z+.78,.102)
      }
    }
    const a=(x,t)=>[x,top-.201*t-.065*Math.sin(pi*t),z+.103+t*.743]
    for(let i=0;i<7;i++) {
      const x=width*(i/7-.5), x1=x+width/7
      for(let j=0;j<3;j++) {
        const v=j/3,v1=v+1/3
        quad(a(x,v),a(x1,v),a(x1,v1),a(x,v1),tone,between(.85,1.11))
      }
      // 布檐收边留一线未染的麻布，接缝稍短。
      const hem=edge-.112+.016*Math.sin(i*3.8)
      quad(a(x,1),a(x1,1),[x1-.009,hem+.014,z+.861],[x+.009,hem,z+.861],tone,.92)
      facingPanel(0xe7c999,(x+x1)/2,hem+.027,z+.866,width/7-.019,.018)
    }
    box(wood,0,edge-.026,z+.816,width+.12,.053,.058)
    if(!upper) {
      box(wood,0,edge-.037,z+.861,1.044,.254,.04)
      plaque(label,0,edge-.037,z+.889,1.02,.237)
    }
    // 柜台留出一侧走人。货色随铺号，仍按每铺三个货位取色。
    const length=width*.69, center=-width*.089, counter=z+.652
    box(wood,center,.213,counter,length,.426,.392)
    box(pine,center,.456,counter,length+.092,.071,.458)
    for(let i=0;i<3;i++) {
      const x=center+(i-1)*length/3
      const c=pick([0xb88343,0xcb9247,0x808967])
      facingPanel(0xa66f47,x,.21,counter+.204,length/3-.046,.33)
      if(/[绸绢布纸墨]/.test(label)) {
        for(let j=0;j<3;j++)box([tone,0xe6be8a,i===1?red:c][j],x,.525+.067*j,counter,
          length/3-.074,.063,.335-.027*j)
      } else if(/[茶陶药酒客]/.test(label)) {
        const r=i===1 ? .248 : .19
        ball(i===1?0x784b36:c,x,.49+.42*r,counter,r,r)
        box(wood,x,.49+.87*r,counter,.64*r,.046,.64*r)
        box(i===1?red:ink,x,.513+.87*r,counter,.52*r,.025,.52*r)
      } else {
        box(0x8d603f,x,.54,counter,length/3-.046,.111,.334)
        for(let j=-1;j<=1;j++)
          ball(i===1?0xbb5837:c,x+j*.105,.605+(j?0:.052),counter+.032,.139,.124,.19)
      }
    }
  }
  function house(kind,label,x,z,w,d,side=0,storeys=1,rich=false,baseY=0) {
    at(x,z,side,()=>{
      const shop=kind==='shop'||kind==='inn'
      const wall=pick(walls), height=rich?1.63:between(1.28,1.52)
      const temple=kind==='temple', official=temple||kind==='yamen'
      const frame=official ? 0x8e422f : shop ? 0x704733 : wood
      const frieze=temple ? 0x446b62 : kind==='yamen' ? 0x4e5d66 : 0x81533a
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
          const street=facing===0, doorway=street&&!level&&!baseY
          // 正面开间取奇数，让仪门、正堂、台阶对齐同一中轴。
          const bays=Math.max(2,Math.floor(W/(rich ? .9 : 1.13)))
          const n=street&&!baseY&&bays%2===0?bays+1:bays, span=W/n
          if(official || rich) {
            facingPanel(frieze,0,y+height-.134,front+.096,W,.102)
            facingPanel(official?gold:pine,0,y+height-.177,front+.103,W,.018)
          }
          for(let j=0;j<=n;j++) {
            const post=j*span-W*.5
            if(facing%2===0 || (j>0&&j<n))box(frame,post,y+height*.5,front,.097,height,.097)
            if(rich) {
              box(frame,post,y+height-.135,front+.08,.16,.16,.33)
              if(level===storeys-1)box(frame,post,y+height-.052,front+.226,.33,.091,.272)
              if(street || baseY) {
                beam(frame,[post,y+height-.331,front+.02],[post,y+height-.116,front+.205],.073)
                facingPanel(official?gold:pine,post,y+height-.14,front+.251,.091,.064)
              }
            }
            if(j===n)break
            const px=post+span*.5
            if(doorway && j===Math.floor(n/2)) {
              entrance(px,y,front,Math.min(1.16,span-.098),height,frame,official,kind==='yamen'&&rich)
            } else if(kind==='store' || (kind==='house'&&!street && !level)) {
              // 仓房只留通风气窗，里坊民宅背街墙以素面为主。
              if(kind==='store'||j===0)
                lattice(px,y+height*.67,front,span*.55,.305,frame,false,true,false)
            } else {
              const tall=rich||level>0||official&&street
              lattice(px,y+height*.579,front,span*(tall ? .86 : .728),
                height*(tall ? .487 : .39),frame,tall,!!baseY||shop||kind==='camp',temple)
              if(tall && (street||level||baseY)) {
                facingPanel(frame,px,y+.364,front+.014,span*.85,.192)
                facingPanel(temple?frieze:0xaa7653,px,y+.364,front+.025,span*.85-.067,.128)
              }
            }
          }
          if((level||baseY) && rich) {
            box(wood,0,y+.42,front+.208,W+.5,.08,.079)
            for(let ax=-W/2;ax<=W/2;ax+=.27)box(wood,ax,y+.245,front+.21,.041,.34,.041)
          }
        })
      }
      const y=baseY+height*storeys
      roof(y,w+overhang*2,d+overhang*2,Math.min(1.67,d*.37+.14),pick(roofTones),rich,kind)
      if(shop)awning(w,d*.5,pick([0x537783,0x69878a,0xb3835a,0xb89362]),height,label,rich)
      if(!baseY && rich) {
        for(const k of signs)lantern(k*w*.404,y-.46,d*.5+.25,.156)
        const width=Math.min(w*.65,1.84)
        box(ink,0,y-.345,d*.5+.373,width,.421,.071)
        plaque(label,0,y-.345,d*.5+.419,width,.421)
      }
    })
  }

  // 夯土城墙收分，正反两面均有石券与敌楼。四面沿同一轴旋转。
  // 包砖按墙面收分逐皮错缝，门墩和角台也共用这一砌法。
  function bond(a,b,y0,y1,z0,z1) {
    const rows=Math.round((y1-y0)/.254), cols=Math.ceil((b-a)/.635)
    const tones=[0x7b7f80,0x797977,0x737675,0x828483,0x716e6a]
    const at=(x,t)=>[x,y0+(y1-y0)*t,z0+(z1-z0)*t]
    for(let i=0;i<rows;i++) {
      const shift=i%2*.5
      for(let j=0;j<cols+shift;j++) {
        const l=a+Math.max(0,j-shift)*(b-a)/cols+.009
        const r=a+Math.min(cols,j+1-shift)*(b-a)/cols-.009
        const top=(i+.93)/rows,t=i/rows
        quad(at(l,t),at(r,t),at(r,top),at(l,top),tones[(i+j*3+i*j)%tones.length])
      }
    }
  }
  function curtain(a,b,label,brick=false) {
    const w=b-a, x=(a+b)/2
    occupy('wall',x,0,w,2.02,label)
    box(brick?0x524f50:0x916c52,x,.238,0,w,.476,2.02)
    box(brick?0x636266:0x99795f,x,3.82,0,w,.17,1.9)
    for(const k of signs) {
      quad([a,.46,k],[b,.46,k],[b,3.75,k*.84],[a,3.75,k*.84],brick?0xb5ac9e:clay,1.09,brick?null:[a,b,-1,-4.29])
      if(brick)bond(a,b,.47,3.74,k*1.007,k*.847)
      // 两层错缝包脚石，灰缝压在夯土墙脚，顶部女墙另有压顶、泄水口。
      const stones=Math.ceil(w/.63)
      for(let row=0;row<2;row++)for(let i=0;i<stones+row;i++){
        const l=a+Math.max(0,i-row*.5)*w/stones+.009,r=a+Math.min(stones,i+1-row*.5)*w/stones-.009
        const y=.238*row+.008
        quad([l,y,k*1.016],[r,y,k*1.016],[r,y+.222,k*1.016],[l,y+.222,k*1.016],
          (brick?[0x908b81,0x8c8880,0x938d83,0x95918b]:[0xb5987f,0xb49a84,0xc3a587,0xb99b7c])[(i+row*3)%4])
      }
      box(brick?0x575456:0x87654b,x,3.71,k*.86,w,.074,.11)
      box(brick?0xa49e95:0xd4ad83,x,3.785,k*.935,w,.087,.085)
      for(let i=0;!brick&&i<Math.ceil(w*4);i++) {
        const h=between(.57,3.6), l=between(.08,.54), x0=between(a,b-l)
        const face=(1.006-(h-.46)*.16/3.29)*k, dy=between(.045,.157)
        quad([x0,h,face],[x0+l,h,face],[x0+l*.85,h+dy,face-.008*k],[x0+.05,h+dy,face-.008*k],
          pick([0xdaac79,0xe2b989,0xcea274]))
      }
      // 版筑土层和冲蚀斑块顺着城墙斜面铺开，避免平铺纹理重复。
      const pore=(x,y)=>[x,y,k*(1.011-(y-.46)*.16/3.29)]
      for(let i=0;!brick&&i<Math.floor(w/2);i++) {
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
      const n=frame&&w<1.5?1:Math.ceil(w/1.04)
      for(let i=0;i<n;i++) {
        const u=a+(i+.5)*w/n
        box(brick?0x868789:0xe1b687,u,4.115,k*.712,.65,.45,.359)
        box(brick?0x4c4948:0x82624b,u,4.334,k*.712,.704,.06,.411)
        box(brick?0x67676b:0xb49773,u,4.384,k*.712,.748,.06,.45)
        if(i%3===1){
          box(0x876a51,u,3.67,k*.958,.186,.09,.293)
          box(0x483924,u,3.683,k*1.107,.121,.05,.011)
        }
      }
    }
  }
  function cityGate(label,brick=false) {
    occupy('gate',0,0,6.8,3.46,label)
    const r=2, center=1.48, n=25, deep=1.54
    const arch=(u,r,z)=>[Math.cos(u)*r,center+Math.sin(u)*r,z]
    for(const k of signs) {
      box(brick?0x81817f:0xd9a878,k*2.7,1.94,0,1.4,3.88,deep*2)
      box(brick?0x999388:0xbb906a,k*2.7,.241,0,1.42,.48,deep*2+.03)
      if(!frame)banner(k*4.44,3.86,0,1.065)
      // 木门向内收在券洞两侧，门闩和铁钉不侵入大道。
      box(0x613d30,1.944*k,1.083,-.254,.091,2.08,1.79)
      for(let j=0;j<8;j++){
        const z=-1.031+j*.221
        box(j%2?0x844633:0x945139,1.883*k,1.087,z,.045,2.038,.212)
        for(let m=0;m<4;m++)box(0xd3a262,1.804*k,.298+m*.517,z,.042,.049,.049)
      }
      for(let j=0;j<4;j++)box(0x523b31,1.843*k,.298+j*.517,-.254,.06,.129,1.8)
      box(0x4e3c30,1.838*k,1.072,.618,.076,2.11,.074)
      for(let i=0;i<6;i++)box(brick?(i%2?0xb3a897:0xaca296):(i%2?0xc39e76:0xb49071),2.165*k,(i+.5)*center/6,0,.335,center/6-.009,deep*2+.24)
      for(const face of signs) {
        const z=face*(deep+.011)
        if(brick){
          quad([2*k,.466,z],[3.397*k,.466,z],[3.397*k,3.88,z],[2*k,3.88,z],0xb5ac9e)
          bond(k>0?2:-3.397,k>0?3.397:-2,.472,3.88,z+face*.009,z+face*.009)
        }else quad([2*k,.494,z],[3.397*k,.494,z],[3.397*k,3.88,z],[2*k,3.88,z],clay,1.065,[2*k,3.4*k,-1,-4.386])
        for(let j=0;j<4;j++){
          box(brick?0x918d85:0xcaa780,(frame?3.14:3.186)*k,.69+j*.39,1.565*face,j%2?.38:.51,.37,.072)
        }
        // 斜撑托起门灯，悬臂与墙体之间留出阴影。
        box(0x6a4935,2.78*k,2.53,face*1.621,.149,.697,.126)
        box(wood,2.78*k,2.814,face*1.84,.107,.102,.655)
        beam(wood,[2.78*k,2.413,face*1.63],[2.78*k,2.79,face*2.07],.082)
        beam(ink,[2.78*k,2.79,face*2.082],[2.78*k,2.34,face*2.082],.024)
        lantern(2.78*k,2.225,face*2.082,.208)
      }
    }
    for(let i=0;i<n;i++) {
      const u=pi*i/n,v=pi*(i+1)/n
      for(let j=0;j<4;j++){
        const z=deep*(j*.5-1)
        quad(arch(u,r,z),arch(v,r,z),arch(v,r,z+.77),arch(u,r,z+.77),j%3?0x674936:0x795642)
      }
      for(const k of signs) {
        const a=arch(u,r,k*deep),b=arch(v,r,k*deep)
        quad(a,b,[b[0],3.9,b[2]],[a[0],3.9,a[2]],brick?0x777675:0xdfb080,1,brick?null:[a[0],b[0],-1,-4.4])
        const z=k*(deep+.087)
        quad(arch(u,r-.01,z),arch(v,r-.01,z),arch(v,r+.32,z),
          arch(u,r+.32,z),pick(brick?[0xb9ad9c,0xb3a898,0xc2b9ab]:[0xb38c6a,0xcaa27b,0xc7a889]))
        const seam=k*(deep+.094)
        quad(arch(u,r,seam),arch(u+.009,r,seam),arch(u+.009,r+.32,seam),
          arch(u,r+.32,seam),brick?0x625d55:0x82614e)
        beam(0x674d3a,arch(u,r,z),arch(v,r,z),.047)
        beam(brick?0x968f87:0xb49273,arch(u,r+.327,z),arch(v,r+.327,z),.077)
        beam(brick?0x504e50:0x926f59,arch(u,r+.379,z),arch(v,r+.379,z),.033)
        // 拱券内沿封口，近看可见每块券石的厚度。
        quad(arch(u,r,z),arch(v,r,z),b,a,0x8c6e52)
      }
    }
    if(!frame)gateTower(label)
  }
  function gateTower(label,brick=false) {
    box(ink,0,3.93,0,6.96,.162,3.45)
    house('gate',label,0,0,5.97,2.75,0,1,true,4.01)
    for(const k of signs)at(0,0,k===1?0:2,()=>{
      if(brick){
        box(0x9d3d2c,0,5.474,1.604,6.34,.14,.123)
        for(const x of [-3,-2,-1,1,2,3]){
          box(0x963c2c,x,4.765,1.611,.121,1.46,.142)
          box(gold,x,5.343,1.615,.145,.049,.158)
        }
      }
      box(0x523d30,0,3.989,1.743,2.52,.687,.122)
      box(0xaf8047,0,3.988,1.811,2.399,.606,.03)
      for(const s of signs) {
        box(wood,s*1.29,4.012,1.729,.117,.64,.152)
        box(gold,s*1.29,4.012,1.812,.08,.076,.038)
      }
      plaque(label,0,3.988,1.836,2.324,.55)
      for(const s of signs)lantern(2.39*s,5.13,1.566,.155)
    })
  }
  function classicWalls() {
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
  function classicStreets() {
  road('南北大街',0,0,4,36.54,true)
  for(const k of signs) {
    road('东西大街',k*12.135,0,20.27,4,true)
    at(0,k*19.635,0,()=>road('城门石道',0,0,3.98,2.73,true))
    at(k*23.635,0,1,()=>road('城门石道',0,0,3.98,2.73,true))
  }
  }
  function fence(kind,label,x,z,w,side=0,h=.97) {
    at(x,z,side,()=>{
      occupy(kind,0,0,w,.29,label)
      box(0xe3bb8b,0,h/2,0,w,h,.194)
      box(0xad8768,0,.076,0,w,.152,.233)
      box(ink,0,h,0,w+.04,.06,.29)
      for(const k of signs){
        const half=w/2+.042
        quad([-half,h+.134,0],[half,h+.134,0],[half,h+.023,k*.176],[-half,h+.023,k*.176],
          slate,1.25,[0,Math.round(w/.13),1,2])
        for(let i=0;i<Math.ceil(w/3.45);i++){
          const px=k*(w-.152)/2-k*i*w/Math.ceil(w/3.45)
          box(0xcfa681,px,h/2,0,.176,h+.14,.259)
          box(0x8d7c69,px,.088,0,.224,.176,.276)
          box(0x726b64,px,h+.082,0,.246,.136,.328)
        }
      }
      box(0x64584d,0,h+.145,0,w+.092,.053,.061)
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
    for(const k of signs){
      const u=x+k*(w/2-.045)
      box(0x9c8c7c,u,.147,z-.154,.212,.294,.498)
      beam(0xc6b293,[u,.229,z+.063],[u,.396,z-.383],.199)
      box(stone,u,.267,z-.38,.205,.53,.196)
      box(0xb69f85,u,.534,z-.38,.247,.077,.222)
      ball(0xc4ab90,u,.632,z-.38,.185,.189)
    }
  }

  function classicCourt() {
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
    box(0x968571,x,.377,-3.18,.608,.071,.548)
    box(0xb4a18d,x,.09,-3.18,.615,.18,.577)
    ball(0x928777,x,.637,-3.18,.39,.453)
    ball(0xa39b8c,x,.882,-3.062,.307,.277)
    ball(0x776e60,x,.868,-2.935,.108,.071)
    for(let j=0;j<10;j++){
      const angle=j*pi*.2
      ball(j%2?0x928675:0x847362,x+.155*Math.sin(angle),.877+.161*Math.cos(angle),-3.135,.113,.119)
    }
    for(const side of signs) {
      box(stone,x+side*.116,.542,-3.001,.105,.22,.154)
      ball(stone,x+side*.107,.963,-3.077,.116,.121)
      ball(0x514a40,x+side*.072,.923,-2.949,.035,.026)
    }
  }
  // 仪门侧的鸣冤鼓，木架、蒙皮、铜钉和悬槌均在原门楼地块内。
  at(-9.37,-3.125,0,()=>{
    const ring=new T.CylinderGeometry(.5,.5,1,20)
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),pi/2)
    for(const side of signs){
      box(wood,side*.368,.581,0,.064,1.099,.062)
      box(wood,side*.368,.07,0,.134,.105,.433)
      beam(wood,[side*.368,.31,.17],[side*.368,.677,0],.056)
      part(ring,0xe8c18b,point(0,.77,side*.172),.541,.02,.541,q)
      for(let j=0;j<14;j++){
        const a=pi*j/7
        ball(gold,.282*Math.sin(a),.77+.282*Math.cos(a),side*.167,.028,.028)
      }
    }
    part(ring,0x973728,point(0,.77,0),.609,.335,.609,q)
    box(ink,0,1.102,0,.959,.088,.119)
    box(wood,0,.356,0,.714,.06,.059)
    beam(pine,[.33,.514,.212],[.14,.843,.212],.024)
    ball(0xa23721,.133,.855,.216,.084,.09)
  })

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
      box(0x958472,0,.21,0,3.734,.074,3.734)
      box(0xc4ad91,0,.328,0,3.746,.074,3.746)
      let y=.31
      for(let layer=0;layer<5;layer++) {
        const r=1.36-layer*.135, top=y+(layer===0?1.48:1.045)
        for(let i=0;i<8;i++) {
          quad(p(i,r,y),p(i+1,r,y),p(i+1,r,top),p(i,r,top),0xe0b985)
          quad(p(i+.22,r*.96,y+.21),p(i+.78,r*.96,y+.21),p(i+.78,r*.96,top-.11),p(i+.22,r*.96,top-.11),ink)
          beam(red,p(i,r,y),p(i,r,top),.103)
          beam(wood,p(i,r,top-.089),p(i+1,r,top-.089),.12)
          for(const step of [.34,.5,.66])beam(0xb2844c,p(i+step,r*.973,y+.21),p(i+step,r*.973,top-.105),.027)
          beam(0x957747,p(i+.22,r*.973,y+.52),p(i+.78,r*.973,y+.52),.033)
          // 每层平座、红栏和斗拱，层层向上收窄。
          if(layer){
            beam(0x4f4439,p(i,r+.31,y+.048),p(i+1,r+.31,y+.048),.122)
            beam(0xa54e33,p(i,r+.253,y+.272),p(i+1,r+.253,y+.272),.063)
            for(let j=0;j<4;j++){
              const a=i+j/4
              beam(wood,p(a,r+.227,y),p(a,r+.227,y+.284),.042)
            }
          }
          beam(0x7e4938,p(i,r,top-.38),p(i,r+.403,top+.046),.081)
          beam(0xb3844b,p(i,r+.337,top-.082),p(i,r+.57,top+.014),.083)
          const tip=p(i,r+.73,top+.142)
          for(let j=0;j<4;j++) {
            const a=i+j/4,b=a+.25
            const eave=(u)=>p(u,r+.73,top+.14*Math.cos(2*pi*u))
            quad(eave(a),eave(b),p(b,r+.24,top+.153),p(a,r+.24,top+.153),slate,between(.87,1.18),[j*2,j*2+2,6,4])
            quad(p(a,r+.24,top+.153),p(b,r+.24,top+.153),p(b,r*.56,top+.518),p(a,r*.56,top+.518),slate,1,[j*2,j*2+2,4,1])
            beam(ink,eave(a),eave(b),.069)
            beam(0x895b43,p(a,r+.61,eave(a)[1]-.09),p(b,r+.61,eave(b)[1]-.09),.051)
          }
          beam(ink,p(i,r*.56,top+.5),tip,.077)
          beam(ink,tip,p(i,r+.836,top+.267),.072)
          beam(wood,tip,[tip[0],tip[1]-.173,tip[2]],.018)
          ball(gold,tip[0],tip[1]-.222,tip[2],.118,.151)
          beam(gold,[tip[0],tip[1]-.265,tip[2]],[tip[0],tip[1]-.342,tip[2]],.023)
          if(layer===4)quad(p(i,r*.56,top+.51),p(i+1,r*.56,top+.51),[0,top+.98,0],[0,top+.98,0],ink)
        }
        y=top+.282
      }
      beam(gold,[0,y+.56,0],[0,y+1.87,0],.078)
      ball(0x97683b,0,y+.638,0,.683,.374)
      for(let i=0;i<6;i++)ball(gold,0,y+.82+i*.128,0,.617-i*.067,.088)
      ball(0xd5ac66,0,y+1.633,0,.179,.282)
    })
  }
  function classicBlocks() {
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
  box(0x665642,15,1.735,-6.18,2.31,.067,.297)
  box(ink,15,1.711,-5.992,1.23,.361,.081)
  plaque('慈恩寺',15,1.711,-5.943,1.176,.317)
  for(const k of signs){
    box(stone,15+k*.91,.127,-6.18,.296,.254,.308)
    beam(wood,[15+k*.91,1.372,-6.18],[15+k*1.27,1.839,-6.18],.086)
    lantern(15+k*1.254,1.503,-6.04,.122)
  }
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

  }
  if(districts){
    districts({parcel,at,box,ball,beam,quad,paving,plaque,lantern,banner,jar,leaf,house,curtain,bond,cityGate,gateTower,
      fence,stairs,pagoda,lattice,signs,ink,wood,pine,clay,stone,slate,red,
      reseed:value=>{seed=value}})
  }else{
    classicWalls()
    classicStreets()
    classicCourt()
    classicBlocks()
  }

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
  surfaces.setAttribute('course',new T.Float32BufferAttribute(course,2))
  surfaces.computeVertexNormals()
  scene.add(new T.Mesh(surfaces,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})))

  // 一张匾额图集供所有门楼、商号使用，离线时取系统字库。
  if(signsList.length&&typeof document!=='undefined') {
    const atlas=document.createElement('canvas')
    atlas.width=1024; atlas.height=64*Math.ceil(signsList.length/4)
    const ctx=atlas.getContext('2d'), points=[],uv=[]
    ctx.font='bold 44px KaiTi,STKaiti,"Noto Serif CJK SC",serif'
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
    texture.anisotropy=4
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
  if(leafPositions.length)scene.add(new T.Points(leaves,leafInk))

  const cloth=new T.BufferGeometry(), count=12, index=[], vtx=new T.Vector3()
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
  if(flags.length)scene.add(flagMesh)
  function animate(seconds,pixelsPerUnit) {
    leafInk.uniforms.px.value=pixelsPerUnit
    let j=0
    for(const {base:[x,y,z],s,frame} of flags) {
      for(let i=0;i<=count;i++) {
        const u=i/count, v=seconds*3.1-u*6.8+x*.19+z*.147
        const dy=s*u*(.105*Math.sin(v)-.038), dz=s*u*.257*Math.cos(v)
        const length=s*u*1.61, height=s*(.741-.177*u)
        position.setXYZ(j++,x+length,y+dy,z+dz)
        position.setXYZ(j++,x+length-.34*s*u**3,y+dy-.5*height,z+dz+.067*u*s)
        position.setXYZ(j++,x+length*.976,y+dy-height,z+dz-.032)
        if(frame)for(let k=j-3;k<j;k++){
          vtx.fromBufferAttribute(position,k).applyMatrix4(frame)
          position.setXYZ(k,vtx.x,vtx.y,vtx.z)
        }
      }
    }
    position.needsUpdate=true
  }
  animate(0,44)
  return animate
}
