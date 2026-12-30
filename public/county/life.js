// 河西县 · 街市。朝向为局部 +Z，所有行人共享模型几何与材质。
window.countyStreet = function addStreetLife(T, scene, frontier=false) {
  const group = new T.Group();
  group.name = '街市与驮队';
  scene.add(group);
  const shape = {
    slab: new T.BoxGeometry(),
    ball: new T.SphereGeometry(.5, 8, 5),
    post: new T.CylinderGeometry(.5, .5, 1, 8),
    flare: new T.CylinderGeometry(.29, .5, 1, 10),
    hat: new T.ConeGeometry(.5, 1, 12),
    shade: new T.CircleGeometry(.5, 12).rotateX(-Math.PI / 2)
  };
  const cloth = new T.MeshLambertMaterial();
  const shade = new T.MeshBasicMaterial({
    transparent: true, opacity: .17, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  });
  const ink = 0x493d37, tea = 0xa3764e, straw = 0xd8b376, ivory = 0xeddbb9;
  const skin = 0xd2a179, vermilion = 0xac5745, slate = 0x546672;
  const dyes = [0x60838c, 0xaf704c, 0xa75441, 0xc59c54, 0x74816d, 0x716570, 0x8d9ca0, 0x776c59];
  const batches = {}, movers = [];
  const pose = new T.Object3D();
  const local = new T.Matrix4();
  const fixed = {matrix: new T.Matrix4(), fixed: true};
  let root = fixed;
  function part(kind, color, x,y,z, w,h,d, pitch=0, roll=0, frame=root) {
    pose.position.set(x,y,z);
    pose.scale.set(w,h,d);
    pose.rotation.set(pitch, 0, roll);
    pose.updateMatrix();
    const key = kind + (frame.fixed ? '_fixed' : '_walking');
    const parts = batches[key] || (batches[key]={kind, fixed:frame.fixed, pieces:[]});
    parts.pieces.push({color, matrix:pose.matrix.clone(), frame});
  }
  // 以真实行走距离采样带半圆回转的街道路线，避免到达端点后瞬移。
  function route(axis, center, min, max, r, offset, speed, step, size) {
    root = {matrix:new T.Matrix4()};
    const body = root, arc = Math.PI*r, len = max-min, run = len+arc;
    const joints = [];
    const world = new T.Matrix4();
    movers.push(t => {
      const dist = speed*t + offset*run*2;
      const s = dist%(2*run), k = s < run ? 1 : -1;
      const u = s % run, a = Math.max(0,u-len)/r;
      const along = (k===1?min:max) + k*(Math.min(u,len)+r*Math.sin(a));
      const side = center + k*r*Math.cos(a);
      const yaw = (axis==='z'?0:Math.PI/2)+(k===1?0:Math.PI)-a;
      world.makeRotationY(yaw);
      world.setPosition(axis==='z'?side:along, .052, axis==='z'?along:2*center-side);
      world.scale(scale.setScalar(size));
      const stride = Math.sin(dist*step);
      body.matrix.copy(world);
      body.matrix.elements[13] += .012*Math.abs(stride);
      for (const j of joints) {
        local.makeRotationX(stride*j.swing).setPosition(j.x,j.y,j.z);
        j.matrix.multiplyMatrices(world, local);
      }
    });
    return (x,y,z,swing) => {
      const joint={x,y,z,swing,matrix:new T.Matrix4()};
      joints.push(joint);
      return joint;
    };
  }
  const scale = new T.Vector3();
  function person(i, joint) {
    const dye=dyes[i%dyes.length], robe=i%3===1, bamboo=i%4===0;
    const hem=robe ? .085 : .175;
    part('shade',ink,0,.002,0,.37,1,.26);
    part('flare',dye,0,.41-(.41-hem)/2,0,.265,.41-hem,.215);
    part('ball',dye,0,.445,0,.23,.247,.192);
    part('post',ink,0,.376,0,.182,.034,.159);
    part('slab',ivory,0,.512,.07,.026,.125,.02,0,.62);
    part('ball',skin,0,.61,.008,.152,.18,.153);
    part('ball',ink,0,.655,-.015,.176,.127,.176);
    if (bamboo) {
      part('hat',straw,0,.71,0,.359,.133,.359);
    } else {
      part('ball',ink,0,.716,-.03,.084,.087,.083);
      if (robe) part('post',vermilion,0,.69,-.03,.088,.018,.087);
    }
    for (const k of [-1,1]) {
      const leg=joint(k*.058,.22,0,k*.48), arm=joint(k*.118,.5,0,-k*.37);
      part('post',slate,0,-.093,0,.074,.192,.074,0,0,leg);
      part('ball',ink,0,-.197,.024,.076,.055,.14,0,0,leg);
      part('flare',dye,0,-.082,.017,.112,.194,.12,-.1,0,arm);
      part('ball',skin,0,-.192,.035,.059,.069,.061,0,0,arm);
    }
    if (i%4===2) {
      part('slab',tea,0,.396,-.128,.225,.231,.145);
      part('slab',straw,0,.439,-.13,.235,.023,.152);
    }
  }
  function mule(i,joint) {
    const coat=[0x9c7154,0xb7a18c,0x806459][i];
    part('shade',ink,0,.002,0,.55,1,1.03);
    part('ball',coat,0,.468,0,.377,.377,.848);
    part('ball',coat,0,.64,.34,.22,.53,.262,.38);
    part('ball',ink,0,.688,.257,.14,.413,.093,.38);
    part('ball',coat,0,.806,.487,.188,.222,.343,.42);
    part('ball',ink,0,.751,.63,.138,.138,.134);
    part('slab',vermilion,0,.768,.585,.16,.166,.025,.34);
    part('ball',ink,0,.343,-.43,.069,.439,.114,.25);
    part('slab',i===1?slate:vermilion,0,.621,-.04,.427,.095,.398);
    for (const k of [-1,1]) {
      part('ball',coat,.062*k,.934,.396,.062,.188,.07,-.31,-k*.18);
      part('ball',ink,k*.09,.828,.516,.025,.031,.033);
      part('slab',straw,k*.229,.501,-.037,.158,.267,.391);
      for (const z of [-.15,.081]) part('slab',tea,k*.229,.501,z,.17,.283,.031);
      for (const s of [-1,1]) {
        const leg=joint(.101*k,.399,s*.237,.33*k*s);
        part('post',coat,0,-.173,0,.079,.34,.076,0,0,leg);
        part('post',ink,0,-.36,.007,.085,.072,.103,0,0,leg);
      }
    }
  }
  // 残村只留少量行旅和一头驮畜，行进路线仍沿两条老路。
  const alongZ=frontier?12:46, alongX=frontier?9:32;
  for (let i=0; i<alongZ; i++) {
    person(i,route('z',0,-45,49,.965,
      (i+.23*Math.cos(7*i))/alongZ,.567,11,.91+.074*Math.cos(4*i)));
  }
  for (let i=0; i<alongX; i++) {
    person(i+3,route('x',0,-56,65,.67,
      (i+.18*Math.sin(4*i))/alongX,.478,12,.96));
  }
  person(0,route('z',0,-33,44,.423,.364,.41,11,1));
  for (let i=0; i<(frontier?1:3); i++) {
    mule(i,route('z',0,-33,44,.423,.355-i*.01,.41,7,1));
  }
  if(!frontier){
    person(1,route('x',0,-57,62,.32,.31,.63,11,1))
    for(let i=0;i<3;i++)mule(i,route('x',0,-57,62,.32,.304-i*.006,.63,7,1))
  }
  // 沿街铺子：双坡布篷、挑檐、红灯、竹筐与瓜果。
  root=fixed;
  const stalls=frontier?[]:[3.4,6.2,9.1,14.4,-5,-12,23.8,28,4.3,9.55,7.13,12.1,-7,-15,22.7,25.8];
  stalls.forEach((z,i)=>{
    const k=i<8?1:-1, x=k*1.78;
    const dye=[slate,0x9d553c,0xc69d70,0x7e8e86][i%4];
    part('shade',ink,x,.041,z,.76,1,1.92);
    part('slab',tea,x,.193,z,.512,.365,1.45);
    part('slab',dye,x,.349,z,.567,.135,1.492);
    for (const s of [-1,1]) {
      part('post',ink,x,.558,z+s*.748,.046,1.116,.046);
      part('slab',dye,x+s*.18,.991,z,.46,.051,1.825,0,-s*.45);
      part('slab',ivory,x+s*.37,.88,z,.04,.119,1.827);
    }
    part('ball',vermilion,x-.314*k,.707,z+.703,.157,.223,.158);
    for(let j=-1;j<2;j++) {
      const q=z+.44*j;
      part('flare',straw,x,.451,q,.408,.109,.405,Math.PI);
      for(let n=0;n<5;n++) {
        const c=[0xb96a42,0xa5a258,0xd8b462][(i+j+1)%3];
        part('ball',c,x+.108*Math.cos(n*1.64),.525+(n===4 ? .071 : 0),q+.105*Math.sin(n*1.64),.126,.122,.13);
      }
    }
  });
  const chunks=Object.values(batches);
  function sync(batch) {
    batch.pieces.forEach((p,i)=>{
      batch.mesh.setMatrixAt(i,p.frame.fixed?p.matrix:local.multiplyMatrices(p.frame.matrix,p.matrix));
    });
    batch.mesh.instanceMatrix.needsUpdate=true;
  }
  for (const batch of chunks) {
    const mesh=batch.mesh=new T.InstancedMesh(shape[batch.kind],batch.kind==='shade'?shade:cloth,batch.pieces.length);
    batch.pieces.forEach((p,i)=>mesh.setColorAt(i,new T.Color(p.color)));
    mesh.frustumCulled=batch.fixed;
    if (!batch.fixed) mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    else sync(batch);
    group.add(mesh);
  }
  function update(seconds,flow) {
    for (const move of movers) move(seconds);
    for (const batch of chunks) if (!batch.fixed) sync(batch);
  }
  update(0);
  return update;
};
