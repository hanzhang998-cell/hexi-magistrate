// 勘线图、施工桩、完工水面共用一组舆图坐标 [x, z]。
const branchPlan = {
  paths: {
    original: [[12.9,9], [22.74,9]],
    bypass: [[12.9,9], [12.9,6.04], [22.74,6.04], [22.74,9]]
  },
  centers: { bridge: [17.8,7.48], willow: [17.8,12.05] }
};

// 东渠。所有地块、石纹都用固定种子，读档和复盘时不会移动。
window.addCanal = function addCanal(T, scene) {
  const landscape = new T.Group();
  landscape.name = '东渠与城外田亩';
  scene.add(landscape);
  const clamp = v => Math.max(0,Math.min(1,v));
  let seed = 6733;
  const rnd = () => ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const pick = a => a[Math.floor(rnd()*a.length)];
  const cube = new T.BoxGeometry();
  const stone = new T.DodecahedronGeometry(.5,0);
  const cane = new T.CylinderGeometry(.5,.5,1,8);
  const cone = new T.ConeGeometry(.5,1,10);
  const disc = new T.CircleGeometry(.5,10).rotateX(-Math.PI/2);
  const brush = new T.MeshLambertMaterial();
  const transparent = new T.MeshBasicMaterial({transparent:true,opacity:.17,depthWrite:false});
  const oak=0x865e43, umber=0x614534, pine=0xaa7a50, straw=0xd5ae6d, ink=0x534039,
        slate=0x586770, blue=0x657a83, wall=0xe3bf8b, brick=0xa08971, red=0xab513f;
  const layers = {};
  function layer(name, parent=landscape) {
    const group = new T.Group();
    group.name=name;
    parent.add(group);
    const b={group,parts:new Map()};
    layers[name]=b;
    return b;
  }
  const land=layer('田埂与磨坊'), wheel=layer('提水木轮'), mud=layer('淤泥'),
        site=layer('工地'), finished=layer('渠岸石砌'), sprouts=layer('陇亩'),
        ripples=layer('水纹'), boards=layer('闸板');
  const pose=new T.Object3D();
  function draw(b,geo,c,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    pose.position.set(x,y,z);
    pose.rotation.set(rx,ry,rz);
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    if (!b.parts.has(geo)) b.parts.set(geo,[]);
    const obj={matrix:pose.matrix.clone(),c:new T.Color(c)};
    b.parts.get(geo).push(obj);
    return obj;
  }
  const box=(...a)=>draw(land,cube,...a);
  const shadow=(x,z,w,d)=>draw(land,disc,0x4b3426,x,.012,z,w,1,d);
  function beam(b,c,from,to,r) {
    const v=new T.Vector3(...to), p=new T.Vector3(...from), mid=p.clone().lerp(v,.5);
    const delta=v.sub(p), len=delta.length();
    const o=draw(b,cube,c,mid.x,mid.y,mid.z,r,len,r);
    o.matrix.compose(mid,new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()),
      new T.Vector3(r,len,r));
  }
  // 渠床、水岸、鹅卵石。薄层水纹随河宽变化，岸线留有不规则浅滩。
  box(0xab9273,11,-.006,4,2.87,.029,64);
  for (const k of [-1,1]) {
    const x=11+k*1.446;
    // 东岸给支渠留出进水口，不能让整条土堤横穿水面。
    const banks=k===1 ? [[-28,8.7],[9.3,36]] : [[-28,36]];
    for(const [start,end] of banks)box(0xc5aa86,x,.02,(start+end)/2,.23,.132,end-start);
    for (let j=0;j<104;j++) {
      const z=-27.67+j*.617;
      const gap=k===1 && [-16,-4,9,22].some(q=>Math.abs(z-q)<.48);
      if (!gap) {
        draw(land,stone,pick([0x978572,0xc3ae91,0xb8a481,0xab9171]),x,.068,z,
          .24+rnd()*.23,.19+rnd()*.21,.61+rnd()*.42,.04,rnd()*.24-.12);
        draw(finished,cube,pick([0xbdad94,0xb5a48c,0xc4b194]),x,.218,z,.36,.159,.59);
      }
      for(let p=0;p<3;p++) {
        const r=rnd()*.19+.065;
        const tint=pick([0x8f8069,0xc8b28b,0xae9c7f,0xb59b7a]), px=x-k*(.12+rnd()*.81), pz=z+rnd()*.5;
        const y=k===1 && Math.abs(pz-9)<.32 ? -.04 : .005;
        draw(land,stone,tint,px,y,pz,r,.045+rnd()*.058,r*1.08);
      }
    }
  }
  const channel=new T.BufferGeometry(), pts=[], ids=[], colors=[];
  const waterColors=[0x78a7a4,0x86b4b2,0x66969b,0x78a8a9,0x8cbab4];
  const segments=192;
  for(let i=0;i<=segments;i++) {
    for(let j=0;j<5;j++) {
      pts.push(0,0,-28+i*64/segments);
      const tint=new T.Color(waterColors[j]).multiplyScalar(.95+.05*Math.sin(.65*i+j)+.082*rnd());
      colors.push(tint.r,tint.g,tint.b);
      if(i<segments && j<4) {
        const a=i*5+j;
        ids.push(a,a+5,a+6,a+6,a+1,a);
      }
    }
  }
  const pos=new T.Float32BufferAttribute(pts,3);
  channel.setAttribute('position',pos);
  channel.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  channel.setIndex(ids);
  const surface=new T.Mesh(channel,new T.MeshLambertMaterial({vertexColors:true}));
  surface.frustumCulled=false;
  landscape.add(surface);
  const widthAt=(z,flow)=>1.367*(.205+flow*.795) +
      (1-flow)*(.18*Math.sin(z*1.3)+.064*Math.sin(z*4.5)+.147*Math.cos(z*.34));
  const bend=(z,flow)=>(1-flow)*.22*Math.sin(z*.77);
  function wet(flow) {
    const y=.033+.053*flow;
    for(let i=0;i<=segments;i++) {
      const z=pos.getZ(i*5);
      for(let j=0;j<5;j++) {
        pos.setXYZ(i*5+j,11+bend(z,flow)+(j-2)*.5*widthAt(z,flow),y,z);
      }
    }
    pos.needsUpdate=true;
    channel.computeVertexNormals();
  }
  for(let n=0;n<178;n++) {
    const o=draw(ripples,disc,pick([0xd8e3cd,0xc5dcd7,0xb1cfbf,0x679596]),
      0,0,0,.018+rnd()*.052,1,.098+rnd()*.42);
    o.t=rnd()*64; o.x=rnd()*1.66-.83; o.speed=.4+rnd()*.6;
  }
  // 闸门与堵塞的沙洲，修治时添设木架、料石和工匠。
  for(let i=0;i<52;i++) {
    const k=i%2===0?1:-1;
    const z=(i<38?7.5:-6.5)+rnd()*1.8;
    const x=11+k*(.24+rnd()*.97);
    draw(mud,stone,pick([0xb29263,0x977c59,0xa08f70,0x89745b]),x,.065,z,
      rnd()*.64+.38,.19+rnd()*.53,.33+rnd()*.53,.13,rnd(),.12);
    if(i%4===1) beam(mud,umber,[x-.32,.25,z],[x+.2,.51,z+.24],.063);
  }
  for(const x of [9.58,12.42]) {
    box(umber,x,.85,7.18,.181,1.84,.215);
    box(ink,x,1.61,7.18,.213,.126,.247);
    box(brick,x,.26,7.18,.448,.49,.57);
    beam(land,oak,[x,.14,6.53],[x,1.26,7.18],.098);
  }
  box(ink,11,1.52,7.18,3.38,.147,.226);
  for(let h=0;h<4;h++) draw(boards,cube,h%2?oak:pine,11,.13+.146*h,7.18,2.79,.136,.099);
  for(const k of [-1,1]) draw(boards,cube,umber,11+.75*k,.58,7.18,.067,1.18,.158);
  for(let i=0;i<10;i++) {
    draw(site,cube,pick([0xae9e83,0xbba28b]),13.12+(i%2)*.32,.116+Math.floor(i/4)*.22,
       6.58+(i%4<2?0:.61),.302,.214,.57);
  }
  for(let i=0;i<3;i++)draw(site,cube,pine,11,.31,8.64+.15*i,3.61,.09,.137);
  for(const x of [9.46,10.51,11.49,12.54]) {
    draw(site,cane,oak,x,.53,9.07,.073,1.06,.073);
    draw(site,cane,oak,x,.53,8.55,.073,1.06,.073);
  }
  for(const [i,x,z,y] of [[0,11.93,8.8,.36],[1,10.22,8.78,.36],[2,13.12,7.42,0],[3,9.19,8.12,0]]) {
    draw(site,cane,slate,x,y+.144,z,.172,.29,.17);
    draw(site,cane,i%2?blue:0x925645,x,y+.383,z,.252,.281,.244);
    draw(site,cane,0xb57a57,x,y+.578,z,.16,.147,.16);
    draw(site,cone,straw,x,y+.697,z,.399,.138,.399);
    beam(site,oak,[x-.25,y-.27,z-.34],[x+.22,y+.75,z+.04],.04);
  }
  // 石墩木拱桥。桥拱和桥栏共用一条抛物线。
  const arch=f=>.087+1.84*f*(1-f);
  const span=4.37, side=8.89;
  box(0xba9d73,23.79,-.007,5,21.47,.031,1.86);
  for(let j=0;j<26;j++) {
    const f=(j+.5)/26;
    box(pick([0xb58859,0xb2855d,0x986c49]),side+span*f,arch(f),5,span/26+.003,.096,1.89,
      0,0,Math.atan((1-2*f)*1.84/span));
  }
  for(const k of [-1,1]) {
    const z=5+k*.904;
    for(let j=0;j<=8;j++) {
      const f=j/8, x=side+span*f,y=arch(f);
      const end=j===0||j===8;
      box(umber,x,y+.177,z,.097,end?1.05:.806,.108);
      box(pine,x,y+(end?.661:.581),z,.153,.115,.148);
      if(j<8) {
        for(const u of [-.088,.297,.497]) {
          beam(land,u<0?ink:oak,[x,y+u,z],[x+span/8,arch(f+.125)+u,z],u<0?.157:.059);
        }
      }
    }
  }
  // 每排筒瓦从正脊连至檐口，檐角外挑。瓦垄、封山板共用采样点。
  const roofPos=[], roofColors=[], roofTint=new T.Color();
  function quad(a,b,c,d,tint,gain) {
    roofPos.push(...a,...b,...c,...a,...c,...d);
    roofTint.set(tint).multiplyScalar(gain);
    for(let n=0;n<6;n++) roofColors.push(roofTint.r,roofTint.g,roofTint.b);
  }
  function tileRoof(x,z,e,l,h,main) {
    const base=h+.118, rise=e*.524, rows=main?32:21, spans=main?8:6;
    function point(u,t,k) {
      const lift=Math.abs(u)**5*(.086+.269*t*t);
      return [x+e*t*k,base+rise*(Math.max(0,1-t)**1.7+lift),z+l*u*(.424+.076*t)];
    }
    const down=(v,dy)=>[v[0],v[1]-dy,v[2]];
    const foot=v=>[v[0],h-.05,v[2]];
    for(const k of [-1,1]) {
      for(let j=0;j<rows;j++) {
        const u=j*2/rows-1,v=(j+1)*2/rows-1;
        const gain=.94+.141*Math.sin(j*43.6+k*13.7);
        for(let i=0;i<spans;i++) {
          const t=i/spans,s=(i+1)/spans;
          const a=point(u,t,k),b=point(v,t,k),c=point(v,s,k),d=point(u,s,k);
          if(k>0) quad(a,b,c,d,slate,gain);
          else quad(d,c,b,a,slate,gain);
          if(main && j>0) beam(land,0x788186,a,d,.027);
          if(i===spans-1) {
            beam(land,ink,d,c,.096);
            beam(land,oak,down(d,.101),down(c,.101),.067);
            quad(d,c,foot(c),foot(d),umber,.98);
          }
        }
      }
      for(const end of [-1,1]) {
        for(let i=0;i<spans;i++) {
          const a=point(end,i/spans,k),b=point(end,(i+1)/spans,k);
          quad(a,b,foot(b),foot(a),0x976742,1);
          beam(land,ink,a,b,.099);
          beam(land,umber,foot(a),foot(b),.1);
        }
        const edge=point(end,1,k), cap=point(end*1.025,1.044,k);
        cap[1]+=.084;
        beam(land,ink,edge,cap,.09);
      }
    }
    for(let i=0;i<rows;i++) {
      const a=point(i*2/rows-1,0,1),b=point((i+1)*2/rows-1,0,1);
      beam(land,ink,a,b,.137);
    }
    for(const end of [-1,1]) {
      const cap=point(end*1.07,0,1);
      cap[1]+=.144;
      beam(land,ink,point(end,0,1),cap,.137);
    }
  }
  // 水磨坊与田间农舍。
  function millHouse(x,z,w,d,h,main) {
    const e=w*.5+.37, l=d+.73;
    shadow(x,z,w+1.5,d+1.5);
    box(brick,x,.14,z,w+.28,.307,d+.257);
    box(wall,x,h*.5,z,w,h,d);
    for(const k of [-1,1]) {
      for(const face of [-1,1]) box(umber,x+k*w*.5,h*.5,z+face*d*.5,.15,h,.15);
      for(const y of [.33,h-.15,h]) {
        box(oak,x+k*w*.5,y,z,.123,.108,d+.24);
        box(oak,x,y,z+k*d*.5,w+.24,.108,.123);
      }
    }
    tileRoof(x,z,e,l,h,main);
    for(const k of [-1,1]) {
      const sx=x+k*w*.312;
      box(ink,sx,h*.535,z+d*.5+.03,w*.233,h*.37,.102);
      for(let j=-2;j<3;j++)box(pine,sx+j*w*.04,h*.535,z+d*.5+.102,.035,h*.381,.041);
      box(oak,sx,h*.535,z+d*.5+.118,w*.244,.052,.037);
    }
    box(ink,x,h*.356,z+d*.5+.037,w*.242,h*.715,.116);
    if(main) {
      box(pine,x,.323,z+d*.5+.429,w+.03,.096,.81);
      for(let j=0;j<4;j++)draw(land,stone,j%2?straw:0xc69a67,x+.58+(j%2)*.4,
        .609,z+d*.5+.24+(j<2?0:.346),.497,.61,.379);
      box(oak,x-.95,h*.826,z+d*.5+.367,.072,.077,.754);
      draw(land,stone,red,x-.95,h*.826-.327,z+d*.5+.675,.34,.465,.338);
      for(const k of [-1,1]) box(umber,x-.95,h*.826-.327+k*.214,z+d*.5+.675,.19,.078,.19);
    }
  }
  millHouse(14.5,1,3.48,3.74,2.22,true);
  const axle=1.136;
  wheel.group.position.set(11.87,axle,1);
  box(ink,12.22,axle,1,1.978,.136,.137);
  for(const z of [.38,1.62]) {
    beam(land,umber,[11.42,.035,z],[11.42,axle,1],.114);
    box(oak,11.42,.362,z,.12,.715,.124);
  }
  for(let i=0;i<18;i++) {
    const angle=2*Math.PI*i/18;
    const a=Math.cos(angle), b=Math.sin(angle);
    for(const sign of [-1,1]) {
      draw(wheel,cube,umber,.264*sign,.967*a,.967*b,.068,.099,.378,angle);
      if (i%2===0) draw(wheel,cube,oak,.264*sign,.472*a,.472*b,.065,.947,.07,angle);
    }
    draw(wheel,cube,i%2?oak:pine,0,1.025*a,1.025*b,.658,.247,.05,angle+.32);
  }
  draw(wheel,cane,ink,0,0,0,.305,.811,.305,0,0,Math.PI/2);
  // 地块和引水支渠。每块地按距渠和取水顺序由干黄转为青绿。
  function field(x,z,w,d,threshold,plot) {
    box(pick([0xb69c73,0xbaa274,0xc2a46f,0xb39361]),x,-.012,z,w,.043,d);
    for(const k of [-1,1]) {
      box(0xc8ac7f,x+k*w*.5,.044,z,.118,.104,d);
      box(0xd6b884,x,.045,z+k*d*.5,w,.112,.133);
    }
    const dir=rnd()>.46;
    const len=dir?w:d, breadth=dir?d:w, count=Math.floor(breadth/.25);
    const green=pick([0x719159,0x8da665,0x95ab65,0x93a04d,0x88a579,0x80905a]);
    const dried=pick([0xb49a62,0xbaa46d,0xb69762,0x977d55]);
    for(let n=0;n<count;n++) {
      const lateral=(n+.5)*breadth/count-breadth*.5;
      const variation=.94+rnd()*.13;
      const o=draw(sprouts,cube,dried,x+(dir?0:lateral),.044,z+(dir?lateral:0),
        dir?len-.176:.19,.09,dir ? .19 : len-.176);
      o.c.multiplyScalar(variation);
      o.green=new T.Color(green).multiplyScalar(variation);
      o.threshold=threshold+rnd()*.045;
      o.plot=plot;
      o.share=(n+.5)/count;
    }
    for(let i=0;i<18;i++) {
      const px=x+(rnd()-.5)*(w-.25), pz=z+(rnd()-.5)*(d-.25);
      const o=draw(sprouts,stone,dried,px,.041,pz,.223+rnd()*.24,.16,.231+rnd()*.17);
      o.green=new T.Color(green).multiplyScalar(.88+rnd()*.34);
      o.threshold=threshold+rnd()*.079;
      o.plot=plot;
      o.share=.5+(dir?(pz-z)/d:(px-x)/w);
    }
  }
  const plots=[[-27.9,-16.44],[-15.65,-4.46],[-3.55,3.84],[6.13,8.65],[9.4,21.59],[22.46,35.8]];
  for(let p=0;p<plots.length;p++) {
    const [start,end]=plots[p];
    for(let col=0;col<4;col++) {
      if(p===2 && col===0)continue;
      const a=[13.21,17.37,22.74,27.76,33.82];
      const rows=end-start>9?2:1;
      const cut=(end+start)/2+rnd()*2-1;
      for(let r=0;r<rows;r++) {
        if ((p===1 && col===1 && r===1)||(p===4 && col===2 && r===0))continue;
        const z0=r===0?start:cut, z1=r===rows-1?end:cut;
        const need=p===3 && col===0 ? .53 : .12+col*.091+rnd()*.483;
        const plot=col<2 && r===0 && (p===3?'bridge':p===4?'willow':null);
        field((a[col]+a[col+1])/2,(z0+z1)/2,a[col+1]-a[col]-.29,z1-z0-.33,need,plot);
      }
    }
  }
  for(const z of [-16,-4,9,22]) {
    box(0xb09873,22.6,-.002,z,22.4,.033,.511);
    for(let j=0;j<10;j++) {
      // 两个渠口之间保留干床，由实际签发的线路接通。
      if(z===9 && j<5)continue;
      const o=draw(sprouts,cube,0xb19b73,12.56+2.232*j,.033,z,2.234,.02,.395);
      o.green=new T.Color(0x74a69e);
      o.threshold=.12+j*.079;
      o.downstream=z===9 && j>=5;
    }
  }
  // 施工时在实际渠线上打桩。完工后露出青石护坡和连续的水面。
  const branches=Object.entries(branchPlan.paths).map(([id,path])=>{
    const stakes=layer(id+'·测桩'), channel=layer(id+'·支渠');
    // 首尾各接一段共用水路。直角转弯时，内岸缩短、外岸延长，避免石块封住渠口。
    const course=[[11.45,9],...path,[23.4,9]];
    const normals=course.slice(1).map(([x,z],i)=>[Math.sign(z-course[i][1]),Math.sign(course[i][0]-x)]);
    const width=id==='original'?.38:.29;
    for(let i=1;i<course.length;i++) {
      const [x,z]=course[i-1], [endX,endZ]=course[i];
      const dx=endX-x, dz=endZ-z, length=Math.hypot(dx,dz);
      const [nx,nz]=normals[i-1], angle=Math.atan2(-dz,dx);
      const count=Math.ceil(length/.46);
      draw(channel,cube,0x579695,x+dx/2,dz ? .044 : .043,z+dz/2,length+(dz?width:0),.04,width,0,angle);
      for(const side of [-1,1]){
        const offset=side*(width+.092)/2;
        const joint=([a,b]=[0,0])=>offset*(b*nx-a*nz);
        const start=i===1 ? .74 : joint(normals[i-2]);
        const step=(length+joint(normals[i])-start)/count;
        for(let j=0;j<count;j++){
          const dist=start+(j+.5)*step;
          draw(channel,cube,j%3?0xac987c:0xc5b399,x-nz*dist+nx*offset,.07,z+nx*dist+nz*offset,
            step-.012,.134,.105,0,angle);
        }
      }
      for(let j=0;j<count;j++){
        const t=(j+.5)/count, px=x+t*dx, pz=z+t*dz;
        const offset=.064*Math.sin(j*4);
        draw(channel,disc,0xbad6bf,px+nx*offset,.066,pz+nz*offset,.17+.08*Math.cos(j),1,.019,0,angle);
        if(i>1 && i<course.length-1 && j%4===0){
          draw(stakes,cane,umber,px,.315,pz,.064,.63,.064);
          draw(stakes,cube,red,px+.119,.52,pz,.25,.14,.028,0,.23,-.08);
          draw(stakes,stone,brick,px,.074,pz,.36,.22,.32);
        }
      }
    }
    // 原线按借地户数分堆放置料石和木方，随测桩一并撤场。
    const borrowed=canalRoutes.find(r=>r.id===id).borrowed;
    for(let i=0;i<borrowed;i++){
      const x=15+i*1.4, z=9.93+.12*Math.sin(i*5);
      for(const offset of [-.16,.16])draw(stakes,cube,umber,x,.116,z+offset,.95,.143,.094);
      for(let j=0;j<3;j++){
        draw(stakes,cube,j===2?0xb4a28d:brick,x+(j-1)*.28,.305,z,.269,.24,.49,0,.06);
      }
      draw(stakes,cube,i%2?oak:pine,x-.05,.472,z,.91,.105,.16,0,.21);
    }
    return {id, stakes:stakes.group, channel:channel.group};
  });
  millHouse(19.94,-7.02,3.16,3.3,1.729,false);
  millHouse(25.25,12.32,3.63,2.93,1.74,false);
  const roofs=new T.BufferGeometry();
  roofs.setAttribute('position',new T.Float32BufferAttribute(roofPos,3));
  roofs.setAttribute('color',new T.Float32BufferAttribute(roofColors,3));
  roofs.computeVertexNormals();
  landscape.add(new T.Mesh(roofs,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})));
  // 岸上杨树、低灌木和芦苇。
  const foliage=[], pigments=[], sizes=[];
  function poplar(x,z,h) {
    shadow(x,z,h*.56,h*.57);
    draw(land,cane,umber,x,h*.276,z,h*.049,h*.55,h*.048);
    const tint=pick([[0x849264,0xc5c28d,0x929967],[0xbf934c,0xf3c35e,0xe7aa4b],
      [0x849174,0xa6b989,0x738272]]);
    for(let j=0;j<8;j++) {
      const a=j*2.4,r=(.09+rnd()*.077)*h;
      const y=h*(.406+.059*j);
      const xx=x+Math.cos(a)*r, zz=z+Math.sin(a)*r;
      beam(land,oak,[x,h*.294,z],[xx,y,zz],h*.018);
      for(let n=0;n<46;n++) {
        foliage.push(xx+h*(rnd()-.5)*.29,y+h*(rnd()-.5)*.36,zz+h*(rnd()-.5)*.29);
        pigments.push(...new T.Color(pick(tint)).toArray());
        sizes.push(h*(.026+rnd()*.064));
      }
    }
  }
  for(const [x,z,h] of [[16.98,.7,3.24],[16.91,3.38,2.59],[13,-2.7,2.83],[13.04,-9,3.52],
    [13.02,13.9,3.57],[13.13,14.9,2.91],[9.26,-12.8,2.74],[9.16,15.37,2.91],[17.49,-5.2,2.72],
    [22.87,14.3,3.11],[13,28,2.43],[13.11,-21.67,3.64],[17.28,8.13,2.47]])poplar(x,z,h);
  for(let j=0;j<97;j++) {
    const z=-27+rnd()*62;
    if (z>-2 && z<9.6) continue;
    const x=rnd()>.5?12.68:9.28;
    draw(land,stone,pick([0xb8ac60,0x87955f,0xbab262]),x,.15,z,.27+rnd()*.32,.23+rnd()*.46,.42+rnd()*.39);
    for(let k=0;k<4;k++)draw(land,cone,pick([0xdab25e,0x999e58,0xaf984d]),
        x+(x<11 ? .59 : -.59),.213,z+k*.082,.096,.24+rnd()*.413,.08,0,0,rnd()*.6-.3);
  }
  // 和城里胡杨相同的点叶笔触，按镜头正交投影调整叶片尺寸。
  const leaves=new T.BufferGeometry();
  leaves.setAttribute('position',new T.Float32BufferAttribute(foliage,3));
  leaves.setAttribute('pigment',new T.Float32BufferAttribute(pigments,3));
  leaves.setAttribute('diameter',new T.Float32BufferAttribute(sizes,1));
  const leafInk=new T.ShaderMaterial({
    uniforms:{height:{value:720}},
    vertexShader:'uniform float height;attribute float diameter;attribute vec3 pigment;varying vec3 tint;void main(){tint=pigment;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,diameter*height*.5*projectionMatrix[1][1]/gl_Position.w);}',
    fragmentShader:'varying vec3 tint;void main(){vec2 q=gl_PointCoord-.5;if(abs(q.x+.34*q.y)+abs(q.y)*.78>.46)discard;gl_FragColor=vec4(tint,1.);}'
  });
  const canopy=new T.Points(leaves,leafInk), size=new T.Vector2();
  canopy.onBeforeRender=renderer=>{
    const target=renderer.getRenderTarget();
    leafInk.uniforms.height.value=target ? target.height : renderer.getDrawingBufferSize(size).y;
  };
  landscape.add(canopy);
  // 同材质同几何合批。静态景物只提交一次，只有水纹按帧移动。
  for(const b of Object.values(layers)) {
    for(const [geo,parts] of b.parts) {
      const mesh=parts.mesh=new T.InstancedMesh(geo,geo===disc && b===land?transparent:brush,parts.length);
      parts.forEach((o,i)=>{
        mesh.setMatrixAt(i,o.matrix);
        mesh.setColorAt(i,o.c);
      });
      if(b===ripples) {
        mesh.frustumCulled=false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      }
      b.group.add(mesh);
    }
  }
  const color=new T.Color();
  function grow(flow,s) {
    for(const parts of sprouts.parts.values()) {
      parts.forEach((o,i)=>{
        let amount=clamp((flow-o.threshold+.126)*4.94);
        if(o.plot) {
          const share=s.fields[o.plot]/canalPlots[o.plot].homes;
          amount=clamp((share-o.share)*18+.5);
        }
        if(o.downstream && !s.resolved)amount=0;
        parts.mesh.setColorAt(i,color.copy(o.c).lerp(o.green,amount));
        if(o.matrix.elements[5]>.021) {
          o.matrix.elements[5]=.069+amount*.121;
          o.matrix.elements[13]=.037+amount*.062;
          parts.mesh.setMatrixAt(i,o.matrix);
        }
      });
      parts.mesh.instanceColor.needsUpdate=true;
      parts.mesh.instanceMatrix.needsUpdate=true;
    }
  }
  let last=0, previous=-1, travel=0, previousBridge, previousWillow, previousResolved;
  function update(seconds,s) {
    const dt=Math.max(0,seconds-last);
    last=seconds;
    const flow=clamp(s.flow*.01);
    if(flow!==previous)wet(flow);
    if(flow!==previous || previousBridge!==s.fields.bridge || previousWillow!==s.fields.willow || previousResolved!==s.resolved) {
      grow(flow,s);
      previous=flow;
      previousBridge=s.fields.bridge;
      previousWillow=s.fields.willow;
      previousResolved=s.resolved;
    }
    const stage=s.resolved?1:s.choice?clamp((s.day-s.start)/(s.finish-s.start)):0;
    mud.group.visible=!s.resolved;
    mud.group.scale.y=1-.93*stage;
    site.group.visible=Boolean(s.choice && !s.resolved);
    for(const branch of branches){
      branch.stakes.visible=s.route===branch.id && !s.resolved;
      branch.channel.visible=s.route===branch.id && s.resolved;
    }
    finished.group.visible=!!s.resolved;
    boards.group.position.y=.697*stage;
    wheel.group.rotation.x-=dt*(s.water==='mills' ? .91 : s.water==='fair' ? .201 : .537*flow);
    travel+=dt*(.26+1.33*flow);
    const lines=ripples.parts.get(disc);
    lines.forEach((o,i)=>{
      const z=(o.t+travel*o.speed)%64-28;
      o.matrix.setPosition(11+bend(z,flow)+widthAt(z,flow)*o.x,.039+flow*.053,z);
      lines.mesh.setMatrixAt(i,o.matrix);
    });
    lines.mesh.instanceMatrix.needsUpdate=true;
  }
  return update;
};
