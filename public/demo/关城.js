// 河西县城。静态构件合批，庭院围绕贯穿城门的石道展开。
window.makeTown = function (T, scene) {
  let seed=1453
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const pick=a=>a[Math.floor(rand()*a.length)], between=(a,b)=>a+(b-a)*rand()
  const color=new T.Color(), v=new T.Vector3(), end=new T.Vector3(),up=new T.Vector3(0,1,0)
  const o=new T.Object3D(), batches={}, flags=[], leaves=[], shadows=[]
  const boxGeo=new T.BoxGeometry(),rodGeo=new T.CylinderGeometry(.5,.5,1,6),ballGeo=new T.SphereGeometry(.5,9,6)
  const base=new T.MeshLambertMaterial()
  const wood=0x754937, stone=0xbba387, ink=0x433931, tile=0x59565a
  function part(key,g,c,x,y,z,w,h,d,q,light=1){
    if(!batches[key])batches[key]={g,rows:[]}
    o.position.set(x,y,z);o.scale.set(w,h,d);if(q)o.quaternion.copy(q);else o.rotation.set(0,0,0)
    o.updateMatrix()
    batches[key].rows.push([o.matrix.clone(),color.set(c).multiplyScalar(light).clone()])
  }
  const box=(c,x,y,z,w,h,d,light=1)=>part('box',boxGeo,c,x,y,z,w,h,d,null,light)
  const ball=(c,x,y,z,w,h,d)=>part('ball',ballGeo,c,x,y,z,w,h,d)
  const q=new T.Quaternion()
  function rod(c,a,b,t){
    v.set(...a);end.set(...b).sub(v)
    const h=end.length();if(h<.0001)return
    v.addScaledVector(end,.5);q.setFromUnitVectors(up,end.normalize())
    part('rod',rodGeo,c,v.x,v.y,v.z,t,h,t,q)
  }
  const verts=[],colors=[]
  function quad(a,b,c,d,tone,light=1){
    color.set(tone).multiplyScalar(light)
    for(const p of [a,b,c,c,d,a]){
      verts.push(...p);colors.push(color.r,color.g,color.b)
    }
  }
  function shadow(x,z,w,d,opacity=.24){shadows.push([x,z,w,d,opacity])}
  const ground=new T.PlaneGeometry(160,155)
  ground.rotateX(-Math.PI/2)
  const floor=new T.Mesh(ground,new T.MeshLambertMaterial({color:0xe5c69f}))
  floor.position.y=-.02;scene.add(floor)
  // 轻微错位的石板与沿街石阶
  for(let j=-60;j<69;j++)for(let i=-3;i<3;i++){
    const z=j*.49,x=(i+.5+(j%2)*.22)*.68
    box(pick([0xd7bfa4,0xe4cfb5,0xd8bea2,0xe7cfac,0xceb59c]),x,-.04,z,.664,.081,.473,between(.93,1.08))
  }
  for(let j=-3;j<3;j++)for(let i=-24;i<14;i++){
    let x=i*.70+(j%2)*.2
    if(Math.abs(x)>2.15)box(0xdac2a6,x,-.04,5+j*.46+.23,.686,.082,.444,between(.84,1.14))
  }
  function lantern(x,y,z,r){
    box(ink,x,y+r,z,.021,r*1.8,.021)
    ball(0xce4022,x,y,z,1.7*r,2*r,1.7*r)
    box(0xdb9036,x,y-r,z,.4*r,.22*r,.4*r)
    box(0xa52914,x,y-1.6*r,z,.2*r,r,.2*r)
  }
  function flag(x,y,z,s){
    rod(ink,[x,y,z],[x,y+2.45*s,z],.06*s);ball(0xc3985e,x,y+2.45*s,z,.12,.12,.12)
    const g=new T.PlaneGeometry(s*1.6,s*.7,12,3),m=new T.MeshBasicMaterial({color:0xb9361d,side:T.DoubleSide})
    g.translate(s*.8,-s*.35,0)
    const f=new T.Mesh(g,m)
    f.position.set(x,y+2.29*s,z);scene.add(f)
    flags.push([g.attributes.position,g.attributes.position.array.slice(),s])
  }
  // 用两片悬山曲面、瓦垄、垂脊与起翘檐角搭屋顶。
  function roof(x,y,z,w,d,h,tone,rich=false,turn=false){
    const W=w*.5,D=d*.5,N=Math.ceil(w/(rich?.145:.22)),K=rich?8:4
    function at(u,v,sign){
      const px=u*(W-(1-v)*w*.115),pz=sign*v*D
      const py=h*(1-v)**1.65+Math.pow(Math.abs(u),5)*(.095+.28*v*v)*h
      return [x+(turn?pz:px),y+py,z+(turn?-px:pz)]
    }
    for(const sign of [-1,1]){
      for(let i=0;i<N;i++){
        const a=i*2/N-1,b=(i+1)*2/N-1,shade=between(.78,1.25)
        for(let k=0;k<K;k++){
          const t=k/K,s=(k+1)/K,A=at(a,t,sign),B=at(b,t,sign),C=at(b,s,sign),D=at(a,s,sign)
          if(sign<0)quad(A,B,C,D,tone,shade*between(.95,1.07))
          else quad(D,C,B,A,tone,shade*between(.95,1.07))
          if(rich)rod(0x82766a,A,D,.032)
          if(i===0||i===N-1)rod(ink,i?B:A,i?C:D,.085)
          if(k===K-1){
            rod(ink,D,C,.075)
            if(rich)rod(wood,[D[0],D[1]-.10,D[2]],[C[0],C[1]-.10,C[2]],.07)
          }
        }
      }
      for(const side of [-1,1]){
        const a=at(side,1,sign),b=at(side*1.035,1.045,sign)
        b[1]+=.13*h;rod(ink,a,b,.084)
        for(let k=0;k<K;k++){
          let A=at(side,k/K,sign),B=at(side,(k+1)/K,sign)
          quad(A,B,[B[0],y-.06,B[2]],[A[0],y-.06,A[2]],0x795440)
        }
      }
    }
    const a=at(-1,0,1),b=at(1,0,1)
    a[1]-=.065*h;b[1]-=.065*h
    rod(ink,a,b,rich?.16:.115)
    for(const side of [-1,1]){
      let p=at(side,0,1),tip=at(side*1.055,0,1)
      tip[1]+=.16;rod(ink,p,tip,.1)
      if(rich)ball(ink,...tip,.14,.20,.14)
    }
  }
  function house(x,z,w,d,n=1,turn=false,rich=false,baseY=0){
    const wall=pick([0xeac994,0xf0d5ad,0xe4bb8f,0xe4ceab,0xe8b77f])
    const height=rich?1.63:between(1.22,1.56)
    let y=baseY
    if(!baseY)shadow(x-.3,z+.25,w*1.66,d*1.84,.38)
    box(stone,x,y+.12,z,w+.18,.24,d+.18)
    for(let j=0;j<n;j++){
      const top=y+height
      box(wall,x,y+height*.51,z,w,height*.95,d)
      box(wood,x,top-.11,z,w+.22,.16,d+.22)
      box(wood,x,y+.25,z,w+.08,.1,d+.08)
      if(j)box(ink,x,y+.06,z,w+.4,.125,d+.4)
      for(const side of [0,1]){
        const W=side?d:w,D=side?w:d,count=Math.max(2,Math.floor(W/(rich?.87:1.1)))
        function trim(c,a,dy,b,h,t=.045,offset=.018){
          const front=(D*.5+offset)*(side?-1:1)
          box(c,x+(side?front:a),y+dy,z+(side?a:front),side?t:b,h,side?b:t)
        }
        for(let i=0;i<=count;i++){
          let a=(i/count-.5)*W
          trim(wood,a,height*.5,.093,height,.095)
          if(i===count)break
          a+=W/(2*count)
          let door=j===0&&i===Math.floor(count/2)
          trim(door?0x69412e:0x57453a,a,height*(door?.47:.57),W/count*.74,height*(door?.76:.45))
          if(rich||n>1){
            for(let k=-2;k<=2;k++)trim(0xc29669,a+k*W/count*.113,height*.57,.023,height*.4,.026,.055)
            trim(0xb68a61,a,height*.58,W/count*.72,.034,.02,.06)
            trim(wood,a,height*.91,.16,.2,.34)
          }
        }
        if(j&&rich){
          trim(wood,0,.39,W+.4,.08,.08,.23)
          for(let a=-W/2;a<=W/2;a+=.22)trim(wood,a,.24,.035,.31,.035,.23)
        }
      }
      y=top
    }
    const [u,v]=turn?[d,w]:[w,d]
    roof(x,y,z,u+.87,v+.87,Math.min(1.74,v*.38+.16),pick([0x686568,0x6e6b68,0x656267,0x77736d,0x807772]),rich,turn)
    if(rich||rand()<.26)for(let side of [-1,1]){
      lantern(x+side*w*.39,y-.46,z+d*.5+.28,rich?.151:.10)
    }
  }
  function tree(x,z,s){
    shadow(x,z,3.9*s,3.1*s,.25)
    const trunk=[x+.11*s,1.45*s,z],tone=pick([[0xe5a139,0xe9af52,0xf3c35e,0xffd989],[0x969268,0xbbb176,0xb6aa6b,0xd6b772],[0xda8136,0xe8a044,0xf4b554,0xffcd67]])
    rod(wood,[x,0,z],trunk,.164*s)
    for(let i=0;i<9;i++){
      const a=i*2.39,r=between(.5,1.15)*s,dx=Math.sin(a)*r,dz=Math.cos(a)*r
      const Y=between(1.9,3.55)*s
      const joint=[x+dx*.67,1.66*s,z+dz*.65]
      rod(wood,[x+.07*s,s*between(.84,1.39),z],joint,.072*s)
      rod(wood,joint,[x+dx,Y,z+dz],.047*s)
      for(let k=0;k<35;k++){
        const px=dx+between(-.59,.59)*s,pz=dz+between(-.54,.54)*s,py=Y+between(-.43,.45)*s
        leaves.push([x+px,py,z+pz,pick(tone),between(.064,.28)*s])
      }
    }
  }
  // 夯土关墙和石券门洞
  function wall(a,b){
    const L=b-a,x=(a+b)/2
    box(0xe1ae78,x,1.91,-3,L,3.82,2.12)
    box(0xbc926d,x,.25,-3,L,.5,2.24)
    box(0xab825f,x,3.77,-3,L,.16,2.23)
    for(let i=a+.33;i<b;i+=1.04){
      box(0xe2b585,i,4.055,-2.13,.68,.47,.4)
      box(0x886f57,i,4.3,-2.13,.75,.075,.46)
      box(0xdcb186,i,3.99,-3.86,.69,.43,.38)
    }
    for(let j=0;j<34*L/12;j++){
      box(pick([0xe6b47f,0xcf996e,0xe9bd89]),between(a,b),between(.6,3.65),-1.938,between(.05,.45),between(.05,.18),.013)
    }
    shadow(x,-1.86,L*1.5,4.8,.33)
  }
  wall(-34,-1.65);wall(1.65,8.75)
  function arch(t,r,z){return [Math.cos(t)*r,1.63+Math.sin(t)*r,z]}
  for(let i=0;i<27;i++){
    let a=i*Math.PI/27,b=(i+1)*Math.PI/27
    const A=arch(a,1.65,-1.94),B=arch(b,1.65,-1.94)
    quad(A,B,[B[0],3.85,B[2]],[A[0],3.85,A[2]],0xe3b17e)
    quad(A,B,arch(b,1.65,-4.06),arch(a,1.65,-4.06),0x765b48)
    quad(arch(a,1.63,-1.9),arch(b,1.63,-1.9),arch(b,1.95,-1.9),arch(a,1.95,-1.9),pick([0xae8868,0xc49d7e,0xb99578]))
    rod(0x674d3a,arch(a,1.63,-1.88),arch(b,1.63,-1.88),.052)
  }
  for(let i=-1;i<=1;i+=2){
    for(let j=0;j<6;j++)box(j%2?0xc7a17a:0xb79473,1.795*i,j*.275+.137,-1.91,.325,.264,.15)
    box(wood,i*2.28,2.81,-1.78,.067,.65,.113)
    lantern(i*2.28,2.41,-1.69,.22)
    flag(i*4.35,3.82,-2.6,1.03)
  }
  shadow(0,-3,6.8,4.6,.4)
  box(ink,0,3.86,-3,6.21,.19,3.1)
  house(0,-3,5.81,2.76,1,false,true,3.97)
  for(let i of [-7.8,7.16,-18.6,-27]) house(i,-3,2.6,2.19,1,false,false,3.82)
  // 门楼匾额
  const label=document.createElement('canvas');label.width=384;label.height=108
  const ctx=label.getContext('2d');ctx.fillStyle='#403327';ctx.fillRect(0,0,384,108);ctx.strokeStyle=ctx.fillStyle='#efcc8b'
  ctx.lineWidth=4;ctx.strokeRect(6,6,372,96);ctx.font='bold 78px KaiTi,serif';ctx.textAlign='center';ctx.fillText('河 西 門',192,79)
  const tex=new T.CanvasTexture(label);tex.colorSpace=T.SRGBColorSpace
  const plaque=new T.Mesh(new T.PlaneGeometry(1.95,.55),new T.MeshBasicMaterial({map:tex}))
  plaque.position.set(0,3.81,-1.39);scene.add(plaque)
  // 村落沿街错落，远处减少细节
  for(let row=-6;row<=7;row++){
    let z=row*4.65+.86
    if(row===-1)continue
    if(row===1)continue
    if(row===0)z=1.68
    for(let i=-6;i<=1;i++){
      const x=(i<0?i*4.43:4.49+i*3.6)+between(-.32,.32)
      const close=Math.abs(x)<10&&Math.abs(z)<14
      if(i===1&&row>=0)continue
      let w=i===1?2.1:between(2.7,3.59),d=between(2.55,3.28)
      if(i===-1&&row===2)w=3.04
      const n=close&&rand()<.52?2:1
      house(x,z+between(-.16,.16),w,d,n,rand()<.46,close&&Math.abs(x)<6)
      if(close&&rand()<.76)tree(x+between(-1.34,1.22),z+d*.55+.44,between(.7,1.1))
      else if(!close&&rand()<.29)tree(x+1.88,z+1.34,.96)
    }
  }
  for(let j=0;j<7;j++){
    const x=7.06,z=1.44+4.6*j
    if(j===1)continue
    tree(x+.4,j===2?12.2:z,between(.72,1.21))
    box(0xd9af7c,8.48,.38,z,.18,.76,3.46)
    box(0x736553,8.48,.77,z,.31,.09,3.54)
  }
  tree(-3.04,-.66,.96);tree(3.38,-.79,.82);tree(-2.44,7.76,1.04)
  tree(-7.7,6.82,1.34);tree(2.65,6.77,.86);tree(-7.7,3.18,.81)
  for(const x of [-12,-8]){
    box(0xd1ab83,x,.49,3.31,3.85,.98,.21)
    box(0x716464,x,1,3.31,3.85,.1,.29)
  }
  for(const {g,rows} of Object.values(batches)){
    const mesh=new T.InstancedMesh(g,base,rows.length)
    rows.forEach(([mat,col],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,col)})
    scene.add(mesh)
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geom.computeVertexNormals()
  scene.add(new T.Mesh(geom,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})))
  // 胡杨树冠由细碎的点叶组成，正交镜头下叶片随建筑等比缩放。
  const leafGeo=new T.BufferGeometry()
  leafGeo.setAttribute('position',new T.Float32BufferAttribute(leaves.flatMap(p=>p.slice(0,3)),3))
  leafGeo.setAttribute('tint',new T.Float32BufferAttribute(leaves.flatMap(p=>color.set(p[3]).toArray()),3))
  leafGeo.setAttribute('diameter',new T.Float32BufferAttribute(leaves.map(p=>p[4]),1))
  const lm=new T.ShaderMaterial({
    uniforms:{px:{value:44}},
    vertexShader:'uniform float px;attribute vec3 tint;attribute float diameter;varying vec3 pigment;void main(){pigment=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,diameter*px);}',
    fragmentShader:'varying vec3 pigment;void main(){vec2 p=gl_PointCoord-0.5; if(abs(p.x+0.34*p.y)+abs(p.y)*0.78>0.46)discard;gl_FragColor=vec4(pigment,1.);}'
  })
  scene.add(new T.Points(leafGeo,lm))
  const sg=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const sm=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 loc;varying float alpha;void main(){loc=uv-.5;alpha=instanceMatrix[1][1];gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 loc;varying float alpha;void main(){gl_FragColor=vec4(.105,.061,.035,(1.-smoothstep(.15,.5,length(loc)))*alpha);}'})
  const sh=new T.InstancedMesh(sg,sm,shadows.length)
  shadows.forEach(([x,z,w,d,a],i)=>{o.rotation.set(0,0,0);o.scale.set(w,a,d);o.position.set(x,.012,z);o.updateMatrix();sh.setMatrixAt(i,o.matrix)})
  scene.add(sh)
  return function(t,px){
    lm.uniforms.px.value=px
    for(const [pos,raw,s] of flags){
      for(let i=0;i<pos.count;i++){
        const u=raw[i*3]/s
        pos.setZ(i,s*.16*u*Math.sin(u*5-t*3))
        pos.setY(i,raw[i*3+1]+s*.08*u*(Math.sin(u*4-t*4)-1))
      }
      pos.needsUpdate=true
    }
  }
}
