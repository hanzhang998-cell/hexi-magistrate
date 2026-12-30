// 边地旧聚落。地籍由主线提供，这里只把每个占地内的静态构件汇入场景。
globalThis.makeFrontierArt = function makeFrontierArt(T,group,marks) {
  'use strict';
  const pi=Math.PI, tau=2*pi, sides=[-1,1], cos=[1,0,-1,0], sin=[0,1,0,-1];
  const ink=0x483933, oak=0xa57449, wood=0x73503b, bark=0x654537, pine=0xc3945e;
  const tile=0x535862, gold=0xc79547, red=0x9f432d, rope=0xd3af70;
  const stone=0xb9a58b, grit=0x997e63, clay=0xcf9c69, pale=0xe1b980;
  const thatch=[0xb08448,0xa97d46,0xbd9151,0xbe935a,0xcc9e59,0xad8348];
  const rocks=[0x9e846f,0xc3a488,0xb69877,0x8a7566,0xa58971];
  const bricks=[0x827b72,0x736f68,0x736f6e,0x857e77,0x898072,0x716967];
  const block=new T.BoxGeometry(), orb=new T.IcosahedronGeometry(.5);
  const pole=new T.CylinderGeometry(.5,.5,1,6);
  const instances=new Map(), pose=new T.Object3D(), up=new T.Vector3(0,1,0);
  const pos=[],rgb=[],course=[],pigment=new T.Color();
  let ox=0,oz=0,C=1,S=0,seed=0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const between=(a,b)=>a+(b-a)*random();
  const pick=list=>list[Math.floor(random()*list.length)];
  function point(x,y,z){return [ox+x*C+z*S,y,oz+z*C-x*S]}
  function part(geo,c,position,w,h,d,axis){
    pose.position.set(...position);
    if(axis)pose.quaternion.setFromUnitVectors(up,axis);
    else pose.quaternion.identity();
    pose.scale.set(w,h,d);pose.updateMatrix();
    if(!instances.has(geo))instances.set(geo,[]);
    instances.get(geo).push([pose.matrix.clone(),c]);
  }
  const box=(c,x,y,z,w,h,d)=>part(block,c,point(x,y,z),S?d:w,h,S?w:d);
  const lump=(c,x,y,z,w,h,d=w)=>part(orb,c,point(x,y,z),S?d:w,h,S?w:d);
  function beam(c,a,b,t){
    const start=new T.Vector3(...point(...a)),delta=new T.Vector3(...point(...b)).sub(start);
    const length=delta.length();
    part(pole,c,start.addScaledVector(delta,.5).toArray(),t,length,t,delta.normalize());
  }
  // 屋瓦与土墙共用县城的 course 材质，第二个分量的正负区分瓦垄和夯层。
  function face(c,a,b,d,e,light=1){
    pigment.set(c).multiplyScalar(light);
    for(const p of e?[a,b,d,d,e,a]:[a,b,d]){
      pos.push(...point(p[0],p[1],p[2]));
      rgb.push(pigment.r,pigment.g,pigment.b);
      course.push(p[3]||0,p[4]||0);
    }
  }
  function panel(c,x,y,z,w,h){
    const a=x-w/2,b=x+w/2,l=y-h/2,r=y+h/2;
    face(c,[a,l,z],[b,l,z],[b,r,z],[a,r,z]);
  }
  function slab(c,x,y,z,w,d){
    const a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2;
    face(c,[a,y,l],[a,y,r],[b,y,r],[b,y,l]);
  }
  function adobe(c,x,z,w,d,base,top,taper){
    const corner=(u,v,y,k)=>[x+u*(w/2-k),y,z+v*(d/2-k)];
    for(const i of sides)for(const end of [true,false]){
      const p=(s,y,k)=>[...corner(end?i:s,end?s:i,y,k),s*(end?d:w)/2,-1-y];
      face(c,p(-1,base,0),p(1,base,0),p(1,top,taper),p(-1,top,taper));
    }
    slab(c,x,top,z,w-2*taper,d-2*taper);
  }
  function pot(x,z,h,c=0xa8613b,y=0){
    lump(c,x,y+.44*h,z,.83*h,.87*h);
    beam(wood,[x,y+h*.75,z],[x,y+h*.98,z],.52*h);
    beam(ink,[x,y+h*.965,z],[x,y+h,z],.379*h);
  }
  function tufts(x,z,h,wet=false){
    for(let i=0;i<7;i++){
      const x0=x+between(-.061,.061),z0=z+between(-.061,.061);
      const tip=[x0+between(-.27,.27)*h,h*between(.54,1.1),z0+between(-.19,.19)*h];
      const c=wet?pick([0x898b55,0x7d8151,0xb5984d]):pick([0xae8a50,0xc7a167,0xc3aa64]);
      face(c,[x0-.019,.014,z0],[x0+.018,.014,z0+.023],tip);
      if(wet&&i%3===1)beam(wood,tip,[tip[0],tip[1]+.125,tip[2]],.037);
    }
  }
  function stonePile(x,z,s){
    for(let i=0;i<5;i++){
      const u=x+between(-.23,.23)*s,v=z+between(-.21,.21)*s;
      const r=between(.12,.29)*s;
      lump(pick(rocks),u,r*.36,v,r*1.21,r*.72,r);
    }
  }
  function pennant(x,y,z,h,dir,c){
    beam(bark,[x,y,z],[x,y+h,z],.055);
    lump(gold,x,y+h,z,.104,.157);
    const p=(u,v)=>[x+dir*.739*u,y+h-.109+.043*Math.sin(u*7)-v*(.365-.215*u**4),z+.101*Math.sin(u*5)];
    for(let i=0;i<6;i++){
      const a=i/6,b=(i+1)/6;
      face(c,p(a,0),p(b,0),p(b,.91),p(a,.91),1+.12*Math.sin(i));
      face(gold,p(a,.91),p(b,.91),p(b,1),p(a,1));
    }
  }

  // 松垂的麦秸分上、下两层搭接。缺口露出挂草横木、断椽和黑色山花。
  function grassRoof(x,y,z,w,d,h,damaged){
    const n=Math.ceil(w/.146),hole=Math.floor(n*between(.25,.7));
    const ridge=u=>y+h+.077*u*u+.027*Math.sin(5*u)-.037;
    const at=(k,u,t,offset=0)=>[x+u*w/2,ridge(u)-h*(t+.112*Math.sin(pi*t))+offset,z+k*d*.5*t];
    for(const k of sides){
      for(const t of [.37,.84])beam(wood,at(k,-.966,t,-.062),at(k,.966,t,-.062),.072);
      for(let i=0;i<n;i++){
        const u=i*2/n-1,v=(i+1)*2/n-1;
        if(i%3===1)beam(pine,at(k,u,0,-.056),at(k,u,.985,-.084),.063);
        const tear=damaged&&k===1&&i>=hole&&i<hole+3;
        const end=between(.93,1.058)-(tear?between(.302,.471):0);
        const c=pick(thatch),edge=between(.51,.62);
        // 茅边做出参差的端面和草束，迎风面有修补的深色旧草。
        for(const [a,b,lift] of [[.379,end,0],[0,edge,.053]]){
          const t=at(k,u,b,lift),r=at(k,v,b,lift);
          face(c,at(k,u,a,lift),at(k,v,a,lift),r,t,a?1:1.085);
          const under=q=>[q[0],q[1]-.071,q[2]];
          face(c,t,r,under(r),under(t),.717);
          if(i===0||i===n-1){
            const side=i?v:u,l=at(k,side,a,lift),e=at(k,side,b,lift);
            face(0x966937,l,e,under(e),under(l));
          }
          for(let j=0;j<3;j++){
            const dx=u+(v-u)*between(.03,.78);
            const b0=at(k,dx,b-.022,lift+.01);
            face(pick(thatch),b0,[b0[0]+.038,b0[1],b0[2]],at(k,dx+.008,b+between(.019,.086),lift-.047));
          }
        }
      }
      for(const t of [.355,.759])for(let i=0;i<7;i++){
        const a=(i/7-.5)*1.927,b=((i+1)/7-.5)*1.927;
        beam(wood,at(k,a,t,t<.5 ? .074 : .021),at(k,b,t,t<.5 ? .074 : .021),.027);
      }
    }
    for(let i=0;i<6;i++){
      const u=i/3-1;
      beam(oak,at(1,u,0,.064),at(1,u+1/3,0,.064),.119);
    }
  }
  function lattice(x,y,z,w,h,side){
    box(bark,x,y,z,w,h,.071);
    panel(ink,x,y,z+side*.04,w-.063,h-.067);
    const n=Math.max(3,Math.floor(w/.113));
    for(let i=0;i<n;i++)panel(0xc29c69,x+(.5+i-n/2)*w/n,y,z+.046*side,w*.59/n,h*.777);
    panel(wood,x,y+.031,z+.052*side,w,.043);
    box(oak,x,y-h/2,z,w+.073,.054,.122);
  }
  function plate(x,y,z,w,side){
    box(wood,x,y,z,w,.328,.047);
    panel(gold,x,y,z+side*.029,w-.055,.284);
    panel(ink,x,y,z+side*.036,w-.084,.232);
    for(const k of sides){
      for(const t of sides){
        const v=z+side*.052;
        beam(gold,[x,y+.081*t,v],[x+k*.13,y,v],.02);
        panel(gold,x+w*.282*k,y+.029*t,v,w*.195,.019);
      }
    }
  }
  function lantern(x,y,z){
    beam(ink,[x,y,z],[x,y+.289,z],.02);
    lump(red,x,y,z,.227,.31);
    for(const k of sides)box(gold,x,y+.144*k,z,.103,.047,.111);
    box(red,x,y-.209,z,.039,.121,.047);
  }
  function cottage(office){
    const w=office?4.107:2.14,d=1.467,z=-.286,h=office?1.77:1.312;
    const f=z+d*.5,a=w*.5;
    box(grit,0,.111,z,w+.118,.222,d+.12);
    adobe(office?pale:clay,0,z,w,d,.172,h,.038);
    for(const k of sides){
      const g=k*(a-.031);
      face(0xbf9366,[g,h-.038,z-.709],[g,h-.038,z+.709],[g,h+(office ? .692 : .552),z]);
      box(bark,0,h-.064,z+k*.718,w+.102,.139,.127);
      for(const v of sides)box(wood,g,h*.48,z+v*.707,.117,h*.958,.118);
      for(let j=0;j<3;j++){
        const u=between(-.428,.418),y=between(.31,.738);
        face(0xb38358,[k*(a+.006),y,z+u],[k*(a+.006),y+.067,z+u-.044],
          [k*(a+.006),y+.081,z+u+.19],[k*(a+.006),y,z+u+.229]);
      }
    }
    grassRoof(0,h+.046,z,w+.527,1.963,office ? .777 : .615,!office);
    const door=office?0:-.286,b=office ? .884 : .593;
    box(ink,door,h*.427,f+.01,b,h*.854,.079);
    for(let j=0;j<6;j++){
      const x=door+b*((j+.5)/6-.5);
      panel(j%2?0x835138:0x8e6142,x,h*.454,f+.054,b*.145,h*.746);
    }
    for(const k of sides){
      const u=door+k*b*.5;
      box(bark,u,h*.43,f+.061,.089,h*.86,.104);
      box(wood,door,h*(.438+k*.227),f+.073,b,.064,.066);
      if(office)lattice(k*1.273,.9,f,.956,.634,1);
      else if(k>0)lattice(.589,.734,f,.534,.401,1);
      lattice(k*w*.267,h*.579,z-d*.5,.503,.293,-1);
    }
    box(wood,door,h*.84,f+.053,b+.224,.083,.148);
    box(stone,door,.105,f+.194,b+.209,.144,.362);
    if(office){
      for(const k of sides){
        box(wood,k*.884,.888,.679,.136,1.776,.142);
        box(stone,k*.884,.159,.679,.211,.318,.213);
        lantern(k*.872,1.386,.85);
      }
      box(wood,0,1.715,.681,3.915,.166,.127);
      plate(0,1.601,.782,1.123,1);
      pennant(-2.203,.01,1.04,2.432,1,red);
      box(wood,1.612,.398,1.035,1.029,.096,.358);
      for(const k of sides)box(bark,1.612+k*.39,.189,1.035,.059,.378,.296);
      for(let j=0;j<3;j++)box(j===1?tile:0xcbb798,1.581,.462+j*.036,1.041,.39,.044,.254);
      pot(-1.331,.93,.547);
    }else{
      for(let i=0;i<7;i++){
        const y=.093+Math.floor(i/3)*.14;
        const t=.762+i%3*.161+Math.floor(i/3)*.052;
        beam(i%2?wood:oak,[.524,y,t],[1.212,y,t+.042],.149);
      }
      for(const k of sides)beam(wood,[.817+k*.134,.028,1.334],[.817+k*.134,1.389,.415],.044);
      for(let j=0;j<5;j++)beam(pine,[.635,.186+j*.237,1.222-j*.162],[1.003,.186+j*.237,1.222-j*.162],.042);
      pot(-.963,.853,.466);pot(-1.202,1.124,.25);
      tufts(-.953,1.267,.36);
    }
    stonePile(1.068,-1.173,.772);
  }
  function ruin(){
    // 门边只剩两堵错落的土坯，挑梁滑落压在瓦砾上。
    for(let i=0;i<7;i++){
      const x=(i-3)*.348,h=between(.55,1.183);
      adobe(clay,x,-.882,.35,.317,0,h,.019);
      box(grit,x,h,-.881,.303,.075,.27);
      if(i<6)adobe(i%2?pale:clay,-1.04,-.568+i*.304,.326,.311,0,1.229-i*.16,.016);
      if(i<4)adobe(clay,1.041,-.568+i*.304,.326,.31,0,.761-i*.13,.017);
    }
    box(wood,-.477,.682,-.651,.132,1.364,.138);
    beam(bark,[-1.117,1.173,-.981],[.789,.119,1.01],.14);
    beam(oak,[-.792,.047,1.172],[-.412,1.191,-.676],.085);
    for(let j=0;j<4;j++){
      const p=(u,v)=>[-.97+u,.226+.587*v+.556*(.613-u),.636-v];
      const a=j*.154;
      face(pick(thatch),p(a,0),p(a+.155,0),p(a+.155,1),p(a,1));
    }
    for(let i=0;i<13;i++){
      const x=between(-.288,1.091),z=between(.08,1.17);
      if(i%3)box(pick([clay,grit,pale]),x,.094,z,.313,.188,.214);
      else stonePile(x,z,.791);
    }
    tufts(-.891,1.073,.462);tufts(1.008,-.289,.563);pot(.864,1.179,.235);
  }
  function tent(){
    const p=(k,t,u)=>[k*(.02+t*.991),1.692-1.536*t-.089*Math.sin(t*pi)+.102*u*u,1.067*u];
    for(const k of sides){
      for(let i=0;i<8;i++)for(let j=0;j<3;j++){
        const a=i/4-1,b=a+.25;
        face(i%3===0?0xc4a577:0xd8bc91,p(k,j/3,a),p(k,j/3,b),p(k,(j+1)/3,b),p(k,(j+1)/3,a));
      }
      // 入口帘布外翻，背面以麻绳缝合。
      face(0xb79769,p(k,0,1),p(k,1,1),[k*.367,.091,1.127]);
      face(0xe5c89a,p(k,0,1),[k*.367,.091,1.127],[k*.817,.232,1.088]);
      face(0xb8a27c,p(k,0,-1),p(k,1,-1),[0,.041,-1.068]);
      for(const v of sides){
        const z=1.127*v;
        beam(bark,[0,1.797,z],[k*1.072,.035,z],.067);
        const hook=[k*1.293,.126,v*1.232];
        beam(wood,p(k,.389,v),hook,.025);
        box(oak,hook[0],.096,hook[2],.067,.192,.067);
      }
      // 布面补丁与斜向针脚。
      const patch=(u,v)=>{const q=p(k,u,v);q[0]+=k*.069;return q};
      face(0x998667,patch(.53,-.462),patch(.523,.067),patch(.738,.051),patch(.775,-.443));
      for(let i=0;i<4;i++){
        const a=-.391+i*.114;
        beam(rope,patch(.483,a),patch(.571,a+.078),.019);
      }
    }
    beam(wood,[0,1.782,-1.26],[0,1.782,1.267],.085);
    face(0x554034,[0,1.729,1.059],[.396,.049,1.078],[-.387,.049,1.078]);
    pot(-.587,1.218,.408);
    stonePile(.658,1.204,.607);
  }
  function well(){
    const p=(i,r,h)=>[Math.sin(tau*i/12)*r,h,Math.cos(tau*i/12)*r];
    for(let i=0;i<12;i++){
      const x=i+.019,z=i+.981;
      const c=pick(rocks);
      face(0x507c74,[0,.306,0],p(i,.631,.306),p(i+1,.631,.306));
      face(c,p(x,.949,0),p(z,.949,0),p(z,.863,.62),p(x,.863,.62));
      face(stone,p(x,.863,.62),p(z,.863,.62),p(z,.563,.62),p(x,.563,.62));
      face(grit,p(x,.563,.62),p(z,.563,.62),p(z,.563,.21),p(x,.563,.21));
    }
    for(const k of sides){
      box(wood,k*.967,.829,0,.13,1.658,.141);
      beam(oak,[k*1.267,.068,.427],[k*.97,1.117,0],.086);
      box(ink,k*.967,1.419,0,.154,.198,.196);
    }
    beam(bark,[-1.233,1.402,0],[1.243,1.402,0],.161);
    beam(wood,[1.224,1.402,0],[1.224,1.066,.201],.079);
    beam(oak,[1.224,1.066,.201],[1.438,1.066,.201],.068);
    for(let j=-3;j<=3;j++)beam(rope,[j*.056,1.402,0],[j*.056+.048,1.402,0],.222);
    beam(rope,[.079,1.434,.097],[.079,.348,.097],.032);
    pot(-1.011,.819,.554);pot(-.574,1.191,.357);
    tufts(1.073,.893,.437);
  }
  function stall(){
    for(const k of sides){
      for(const j of sides)box(wood,k*1.056,.819,.705*j,.091,1.638,.087);
      beam(oak,[k*1.056,1.637,-.75],[k*1.056,1.401,.809],.066);
      box(wood,k*.831,.289,.438,.138,.577,.579);
    }
    const p=(x,t)=>[x,1.715-.303*t+.096*x*x-.063*Math.sin(t*pi),1.737*t-.911];
    for(let i=0;i<9;i++){
      const a=(i/9-.5)*2.546,b=a+2.546/9,c=i%2?0x63827d:0x668f87;
      face(c,p(a,0),p(b,0),p(b,.51),p(a,.51));
      const t=i===5 ? .832 : 1;
      face(c,p(a,.51),p(b,.51),p(b,t),p(a,t));
      const drop=q=>[q[0],q[1]-between(.102,.219),q[2]];
      face(c,p(a,t),p(b,t),drop(p(b,t)),drop(p(a,t)),.912);
    }
    box(oak,0,.611,.432,2.126,.121,.66);
    for(const i of [-1,0,1]){
      const x=i*.646;
      box(wood,x,.734,.422,.574,.126,.551);
      for(let j=0;j<8;j++)lump([0xba6036,0xe6b54b,0x989451][i+1],
        x+between(-.186,.186),.843+j*.009,.435+between(-.162,.15),.159,.174);
    }
    pot(-1.088,1.079,.461);pot(1.051,.994,.544);
    box(bark,0,.387,.689,1.773,.365,.066);
    for(let i=0;i<5;i++)panel(i%2?wood:oak,(i-2)*.327,.38,.734,.313,.309);
  }
  function poplar(){
    const h=between(1.88,2.39);
    beam(bark,[0,.007,0],[.061,h*.62,.032],.143);
    for(let j=0;j<9;j++){
      const y=h*(.46+j*.059),a=j*2.39;
      const x=.197*Math.sin(a),z=.194*Math.cos(a);
      beam(wood,[.044,y-.554,.019],[x,y,z],.046);
      for(let i=0;i<4;i++)lump(pick([0xaf8d41,0xcb9f4f,0xc39947,0xdcb759,0xb3a15c]),
        x+between(-.078,.078),y+i*.063,z+between(-.078,.078),.302,.349);
    }
  }
  function pond(w,d){
    const n=31,edge=[];
    for(let i=0;i<n;i++){
      const a=tau*i/n,r=.857+.077*Math.sin(a*3)+.043*Math.cos(a*7);
      edge.push([r*w*.5*Math.sin(a),r*d*.5*Math.cos(a)]);
    }
    for(let i=0;i<n;i++){
      const p=(v,lift)=>[edge[i][0]*v,lift,edge[i][1]*v];
      const q=(v,lift)=>[edge[(i+1)%n][0]*v,lift,edge[(i+1)%n][1]*v];
      face(0xb29467,p(1,.015),q(1,.015),q(.917,.086),p(.917,.086));
      face(0x88a293,p(.917,.086),q(.917,.086),q(.801,.052),p(.801,.052));
      face(0x67918c,p(.801,.052),q(.801,.052),[0,.052,0]);
      const [x,,z]=p(.869,0);
      if(i%4===0)tufts(x,z,between(.392,.772),true);
      if(i%5===2)stonePile(x,z,.61);
      if(i%3===0)slab(0xacc1a5,x*.67,.066,z*.616,.387,.036);
    }
  }
  function path(w,d){
    const y=S ? .021 : .016;
    slab(0xd9b582,0,y,0,w,d);
    for(const k of sides){
      const x=k*w*.234;
      slab(0xc7a170,x,y+.003,0,.076,d);
      for(let i=0;i<d;i++){
        const z=i-d*.5+.5;
        slab(0xb98d5c,x+.026*Math.sin(z),y+.007,z,.041,between(.31,.9));
        const dx=k*w*between(.31,.448);
        slab(pick([0xcda877,0xe2c393,0xc49b6c]),dx,y+.006,z+.168,.084,.204);
      }
    }
  }
  // 郊野官道从第一格格心起铺，旧聚落道路止于末格边缘。交界半格落在官道上，
  // 在这里把三格车道放宽到四格，衔接四段既有路面，沿线地籍保持不变。
  function approaches(){
    const roads=marks.filter(m=>m.kind==='road'&&(m.x===0||m.z===0));
    if(!roads.some(m=>m.w>m.d)||!roads.some(m=>m.d>m.w))return;
    ox=oz=0;C=1;S=0;
    for(const m of roads){
      const vertical=m.d>m.w;
      for(const k of sides){
        const end=vertical?m.z+k*m.d/2:m.x+k*m.w/2;
        if(Math.abs(end)!==(vertical?20.5:24.5))continue;
        const p=(u,t,y)=>{
          const v=end+k*t;
          return vertical?[u,y,v]:[v,y,u];
        };
        face(0xd6b58a,p(-1.5,0,.019),p(1.5,0,.019),p(2,.5,.021),p(-2,.5,.021));
        for(const s of sides)face(0xc39f72,p(.667*s,0,.027),p(.743*s,0,.027),
          p(.68*s,.5,.026),p(.61*s,.5,.026));
      }
    }
  }
  function stockade(x,w){
    const n=Math.ceil(w/.197),r=w/n*.472;
    for(let i=0;i<n;i++){
      const u=x+w*((i+.5)/n-.5),h=between(1.035,1.289);
      const edge=j=>[u+r*Math.sin(j*pi/3),h,r*Math.cos(j*pi/3)];
      beam(pick([wood,bark,oak,0x8e613d]),[u,0,0],[u,h,0],r*2);
      const top=[u,h+between(.132,.233),0];
      for(let j=0;j<6;j++)face(i%3?pine:oak,edge(j),edge(j+1),top);
    }
    for(const k of sides){
      for(const y of [.301,.873])box(wood,x,y,k*.104,w,.116,.077);
      const n=Math.max(1,Math.round(w/1.749));
      for(let i=0;i<n;i++){
        const u=x+w*((i+.5)/n-.5);
        beam(bark,[u,.034,k*.429],[u,1.056,k*.059],.106);
        box(rope,u,.872,k*.121,.066,.163,.076);
      }
    }
  }
  function stonework(a,b,y,h,depth,rows,tones){
    const n=Math.ceil((b-a)/.546),span=(b-a)/n;
    for(const k of sides)for(let i=0;i<rows;i++){
      const off=i%2/2,lo=y+h*i/rows,hi=lo+h/rows;
      for(let j=0;j<n+(i%2);j++){
        const l=a+Math.max(0,j-off)*span+.01,r=a+Math.min(n,j+1-off)*span-.01;
        const t=lo+.013,bot=k*depth(t),top=k*depth(hi);
        face(pick(tones),[l,t,bot],[r,t,bot],[r,hi,top],[l,hi,top]);
      }
    }
  }
  // 两条纵墙止于横墙内沿。角桩、包石台基收住最后一格，补齐斜壁转角。
  function corner(w,level){
    const k=Math.sign(ox),x=k*(w-1)/2;
    if(level===1){
      box(wood,x,.845,0,.233,1.69,.236);
      for(const t of sides){
        box(bark,x,.601,t*.295,.163,1.202,.41);
        for(const y of [.346,.882])box(oak,x,y,t*.312,.224,.109,.376);
      }
      box(rope,x,1.35,0,.261,.086,.267);
    }else{
      const brick=level===3,h=brick?3.59:2.527;
      box(brick?tile:clay,x,h/2,0,.968,h,1);
      box(grit,x,.159,0,.984,.318,1);
      box(brick?0x98928b:grit,x,h+.152,0,.984,.208,.983);
      box(ink,x,h,0,.977,.125,.97);
      if(brick){
        for(const i of sides)for(const j of sides)
          box(red,x+.323*i,h+.613,.322*j,.092,.81,.092);
        const apex=[x,h+1.487,0];
        for(const k of sides){
          const t=h+1.022;
          face(tile,[x-.489,t,k*.488,0,4],[x+.489,t,k*.488,6,4],[...apex,3,1]);
          face(tile,[x+k*.489,t,-.488,0,4],[x+k*.489,t,.488,6,4],[...apex,3,1]);
          for(const j of sides)beam(ink,apex,[x+k*.45,t,j*.449],.05);
        }
        lump(gold,x,h+1.541,0,.13,.173);
      }
    }
  }
  function curtain(w,level){
    if(!S&&ox&&w>=1)corner(w,level);
    if(level===1){stockade(0,w);return}
    const brick=level===3,h=brick?3.061:2.064;
    const thick=y=>.497-.081*y/h;
    // 收分只沿墙深，便于连续直墙与转角严丝合缝。
    box(grit,0,.159,0,w,.318,.99);
    for(const k of sides){
      const p=(x,y)=>[x,y,k*(thick(y)-.008),x,-1-y];
      face(brick?ink:clay,p(-w/2,0),p(w/2,0),p(w/2,h),p(-w/2,h));
      const cap=(y,t)=>[k*w/2,y,t*(thick(y)-.008)];
      face(brick?tile:clay,cap(.013,-1),cap(.013,1),cap(h,1),cap(h,-1));
    }
    if(brick)stonework(-w/2,w/2,0,h,thick,15,bricks);
    else{
      stonework(-w/2,w/2,0,.307,()=>.498,2,rocks);
      for(const k of sides)for(let j=0;j<w*2;j++){
        const x=between(-w/2+.229,w/2-.229),y=between(.481,h-.163);
        const at=(u,v)=>[x+u,y+v,k*thick(y+v)];
        face(pick([0xc89462,0xc28e62,0xe1ad75]),at(-.177,0),at(.138,-.029),at(.205,.105),at(-.123,.139));
        if(j%4===2)face(grit,at(0,.166),at(-.055,.107),at(.026,.081));
      }
    }
    box(brick?0x4f5054:0x926947,0,h,0,w,.132,.933);
    box(brick?0xaba298:0xc1976f,0,h+.09,0,w,.075,.967);
    const count=Math.round(w/(brick ? .855 : 1.037)),gap=w/count;
    for(let i=0;i<count;i++){
      const x=-w/2+gap*(i+.5);
      if(brick){
        // 砖包城垛留出箭孔，压顶石分出暗檐。
        for(const k of sides){
          box(pick(bricks),x+.147*k,h+.323,0,.211,.414,.634);
          box(0x595357,x+.147*k,h+.274,0,.216,.023,.643);
        }
        box(tile,x,h+.536,0,.529,.109,.676);
        box(0x988a7d,x,h+.614,0,.567,.054,.709);
      }else{
        const b=between(.409,.526);
        adobe(pale,x,0,gap*.631,.647,h+.1,h+b,.039);
        box(0xb48962,x,h+b,0,gap*.609,.07,.656);
      }
    }
  }
  // 关楼的深度只有一格，燕尾、挑檐、匾额和红灯都收在地籍内。
  function roof(y,w,d,h){
    const n=Math.ceil(w/.224);
    const ridge=w*.5-d*.404;
    for(const k of sides){
      for(const end of [false,true]){
        const N=end?6:n,width=end?d:w;
        const a=(u,t)=>{
          const x=ridge+(w*.5-ridge)*t;
          const rise=y+h*((1-t)**1.556+.29*t*t*u**4);
          return [end?k*x:u*x,rise,end?u*t*d*.5:k*t*d*.5,(1+u)*width/.337,1+t*4];
        };
        for(let i=0;i<N;i++){
          const l=i*2/N-1,r=(i+1)*2/N-1;
          for(let j=0;j<3;j++){
            const b=j/3,f=(j+1)/3;
            if(end&&!j)face(tile,a((l+r)/2,0),a(l,f),a(r,f));
            else face(tile,a(l,b),a(r,b),a(r,f),a(l,f));
            if(!end&&(i===0||i===N-1)){
              const u=i===0?l:r;
              beam(ink,a(u,b).slice(0,3),a(u,f).slice(0,3),.047);
            }
          }
          const x=a(l,1).slice(0,3),z=a(r,1).slice(0,3);
          const lip=p=>[p[0],p[1]-.077,p[2]];
          face(ink,x,z,lip(z),lip(x));
          face(wood,lip(x),lip(z),[0,y-.089,0]);
        }
      }
      const x=k*ridge;
      beam(ink,[x,y+h,0],[x+k*.167,y+h+.202,0],.071);
      lump(gold,x+k*.107,y+h+.096,0,.054,.067);
    }
    box(ink,0,y+h,0,2*ridge+.125,.105,.118);
  }
  function arch(h){
    const r=1.628,c=2.095,n=18;
    const p=(a,z,t=0)=>[(r+t)*Math.cos(a),c+(1.026+t)*Math.sin(a),z];
    for(let j=0;j<n;j++){
      const l=j*pi/n,u=(j+1)*pi/n;
      face(0x5d5147,p(l,-.424),p(l,.424),p(u,.424),p(u,-.424));
      for(const k of sides){
        const a=p(l,k*.419),b=p(u,k*.419);
        face(0x77716b,a,b,[b[0],h,b[2]],[a[0],h,a[2]]);
        face(ink,a,b,p(u,k*.482),p(l,k*.482));
        face(pick(rocks),p(l+.004,k*.485),p(u-.004,k*.485),p(u-.004,k*.485,.267),p(l+.004,k*.485,.267));
      }
    }
  }
  function gate(level){
    if(level===1){
      for(const k of sides){
        stockade(k*2.061,.876);
        for(const t of sides){
          box(bark,1.78*k,1.247,.186*t,.183,2.494,.188);
          beam(oak,[k*1.786,1.719,t*.182],[k*2.349,2.467,t*.182],.117);
          box(rope,k*1.78,2.379,t*.192,.204,.072,.21);
        }
        box(wood,0,2.332,k*.177,4.659,.179,.157);
      }
      box(oak,0,2.455,0,4.542,.11,.557);
      grassRoof(0,2.524,0,4.718,.766,.367,false);
      pennant(-2.043,2.334,-.126,1.604,1,red);
      return;
    }
    const brick=level===3,h=brick?3.397:2.365;
    for(const k of sides){
      const x=2.065*k;
      if(brick){
        box(0x564f48,x,h/2,0,.87,h,.843);
        stonework(x-.431,x+.431,0,h,()=>.433,15,bricks);
        for(let j=0;j<8;j++)box(pick(rocks),k*1.748,(j+.5)*.263,0,.268,.251,.958);
      }else{
        adobe(clay,x,0,.87,.919,0,h,.056);
        box(grit,x,.227,0,.87,.454,.943);
        for(let i=0;i<4;i++)box(pale,x,(i+.5)*.521+.14,0,.803,.076,.915-i*.022);
      }
      for(const t of sides){
        box(bark,k*1.653,1.05,t*.297,.121,2.1,.133);
        box(brick?red:wood,k*1.652,1.054,0,.143,2.108,.692);
        for(let j=0;j<4;j++)box(ink,k*1.637,.249+j*.507,0,.135,.076,.738);
        if(brick)lantern(k*1.803,h+.398,t*.341);
      }
    }
    if(brick)arch(h);
    else box(bark,0,2.237,0,4.38,.257,.846);
    box(ink,0,h+.039,0,4.978,.151,.981);
    box(brick?red:oak,0,h+.148,0,4.846,.084,.877);
    if(brick){
      // 红柱城楼，底层外廊和上层箭窗各有一重翘檐。
      box(0xd49d69,0,h+.849,0,3.613,1.356,.415);
      for(const k of sides){
        for(let i=-3;i<=3;i++){
          const u=i*.542;
          lattice(u,h+1.24,.218*k,.415,.422,k);
          if(i!==0)panel(0x5e3530,u,h+.46,k*.218,.426,.477);
        }
        for(let i=0;i<=7;i++){
          const x=(i-3.5)*.541;
          box(red,x,h+.879,k*.255,.111,1.449,.101);
          box(gold,x,h+1.471,k*.306,.139,.058,.069);
          box(wood,x,h+1.541,k*.317,.207,.063,.195);
        }
        plate(0,h+.465,.313*k,1.529,k);
      }
      roof(h+.747,4.643,.884,.242);
      roof(h+1.617,4.499,.876,.624);
      for(const k of sides)pennant(k*2.346,h+.143,-.078,1.73,-k,red);
    }else{
      for(let j=-2;j<=2;j++){
        const x=j*.915;
        for(const k of sides){
          box(wood,x,h+.622,k*.277,.113,.955,.121);
          if(j<2)beam(oak,[x,h+.332,k*.277],[x+.922,h+.871,k*.277],.072);
        }
      }
      for(const k of sides){
        for(const y of [.274,.545,.998])box(bark,0,h+y,k*.289,4.279,.106,.104);
        plate(0,h-.085,k*.429,1.237,k);
        lantern(k*1.863,h-.293,.349);
      }
      for(let j=0;j<22;j++){
        const x=(j-10.5)*.212;
        for(const k of sides)face(j%2?oak:wood,[x-.108,h+1.386,0],[x+.108,h+1.386,0],
          [x+.108,h+1.108,k*.462],[x-.108,h+1.108,k*.462]);
      }
      box(wood,0,h+1.389,0,4.763,.114,.09);
      pennant(1.681,h+.678,.046,1.678,-1,red);
    }
  }

  for(const m of marks){
    ox=m.x;oz=m.z;
    // 装饰变化只取地块自身坐标，邻地清理后保留原来的草束、木料和石块位置。
    seed=Math.imul(ox*2+173,77329)^Math.imul(oz*2+97,193939);
    let turn=m.rotation||0;
    if(m.kind==='road')turn=m.w>m.d?1:0;
    if(m.kind==='wall')turn=m.d>m.w?1:0;
    C=cos[turn];S=sin[turn];
    const w=S?m.d:m.w,d=S?m.w:m.d;
    switch(m.kind){
      case 'hut':case 'yamen':cottage(m.kind==='yamen');break;
      case 'tent':tent();break;
      case 'ruin':ruin();break;
      case 'well':well();break;
      case 'stall':stall();break;
      case 'tree':poplar();break;
      case 'rock':lump(0x947962,0,.249,0,.883,.579,.754);stonePile(.071,-.091,.835);break;
      case 'pond':pond(w,d);break;
      case 'road':path(w,d);break;
      case 'wall':curtain(w,m.stage);break;
      case 'gate':gate(m.stage);break;
    }
  }
  approaches();
  function add(mesh){
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  const timber=new T.MeshLambertMaterial();
  for(const [geo,rows] of instances){
    const mesh=new T.InstancedMesh(geo,timber,rows.length);
    rows.forEach(([m,c],i)=>{
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,pigment.set(c));
    });
    add(mesh);
  }
  if(pos.length){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geo.setAttribute('course',new T.Float32BufferAttribute(course,2));
    geo.computeVertexNormals();
    add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
  }
};
