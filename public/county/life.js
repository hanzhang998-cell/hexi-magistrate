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
  let entityState = null;
  let lastTime = 0;

  function hashIdx(n) {
    let h = Math.imul((n | 0) + 1, 2654435761) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    return h >>> 0;
  }

  function caravanDir(c) {
    if (Number.isFinite(c.dx) || Number.isFinite(c.dz)) {
      const len = Math.hypot(c.dx || 0, c.dz || 0);
      if (len > 1e-4) return [(c.dx || 0) / len, (c.dz || 0) / len];
    }
    const rev = c.rerouted ? -1 : 1;
    if (c.source === 'industry') {
      if (c.route === 1) return [1, 0];
      if (c.route === 2) return [0, 1];
      return [-1, 0];
    }
    if (c.isPublic || c.route === 1) return [0, -rev];
    return [rev, 0];
  }

  function sampleWalkerAt(w, i, t) {
    const point=w.path&&InkPaths.sample(w,i,t);
    if(point)return point;
    const hx = Number(w.homeX) || 0, hz = Number(w.homeZ) || 0;
    const wx = Number(w.workX) || hx, wz = Number(w.workZ) || hz;
    const dx = wx - hx, dz = wz - hz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.2) {
      return { x: hx, z: hz, yaw: (hashIdx(i) % 628) / 100, stride: 0 };
    }
    const phase = (hashIdx(i) % 1000) / 1000;
    const speed = 0.72 + (i % 5) * 0.08;
    const cycle = (((t * speed) / (dist * 2) + phase) % 1 + 1) % 1;
    const going = cycle < 0.5;
    const u = going ? cycle * 2 : (1 - cycle) * 2;
    return {
      x: hx + dx * u,
      z: hz + dz * u,
      yaw: Math.atan2(going ? dx : -dx, going ? dz : -dz),
      stride: t === 0 ? 0 : Math.sin(t * 7 + i * 1.7)
    };
  }

  function sampleCaravanAt(c, i, t) {
    const point=c.path&&InkPaths.sample(c,i,t,true);
    if(point)return point;
    const [dx, dz] = caravanDir(c);
    const drift = t === 0 ? 0 : Math.sin(t * 0.18 + i * 1.1) * 1.8;
    const x = (Number(c.x) || 0) + dx * drift;
    const z = (Number(c.z) || 0) + dz * drift;
    const movingDir = t === 0 || Math.cos(t * 0.18 + i * 1.1) >= 0 ? 1 : -1;
    return {
      x, z,
      dx: dx * movingDir,
      dz: dz * movingDir,
      angle: Math.atan2(dx, dz)
    };
  }

  function disposeEntities() {
    if (!entityState) return;
    const st = entityState;
    entityState = null;
    if (st.caravanCtrl && typeof st.caravanCtrl.dispose === 'function') {
      st.caravanCtrl.dispose();
    }
    for (const m of st.instanced) {
      if (typeof m.dispose === 'function') m.dispose();
    }
    if (st.walkerPickGeo) st.walkerPickGeo.dispose();
    if (st.caravanPickGeo) st.caravanPickGeo.dispose();
    if (st.pickMat) st.pickMat.dispose();
    if (st.group) group.remove(st.group);
  }

  function buildEntityList(t) {
    if (!entityState) return [];
    const st = entityState;
    const out = [];
    for (let i = 0; i < st.walkers.length; i++) {
      const w = st.walkers[i];
      const s = sampleWalkerAt(w, i, t);
      const y = Math.max(s.y||0,st.heightAt ? (Number(st.heightAt(s.x, s.z)) || 0) : 0);
      out.push({ x: s.x, z: s.z, y, yaw: s.yaw, stride: s.stride, entity: st.walkerMeta[i] });
    }
    for (let i = 0; i < st.caravans.length; i++) {
      const c = st.caravans[i];
      const s = sampleCaravanAt(c, i, t);
      const y = Math.max(s.y||0,st.heightAt ? (Number(st.heightAt(s.x, s.z)) || 0) : 0);
      out.push({ x: s.x, z: s.z, y, angle: s.angle, dx: s.dx, dz: s.dz, entity: st.caravanMeta[i] });
    }
    return out;
  }

  function updateDynamicEntities(t) {
    if (!entityState) return;
    const st = entityState;
    const list = buildEntityList(t);
    st.activeList = list;
    const wn = st.walkers.length;
    if (wn > 0) {
      for (let i = 0; i < wn; i++) {
        const p = list[i];
        const bob = Math.abs(p.stride) * 0.03;
        const baseY = p.y + 0.04;
        // Shadow
        pose.position.set(p.x, baseY + 0.01, p.z);
        pose.rotation.set(0, 0, 0);
        pose.scale.set(0.42, 1, 0.34);
        pose.updateMatrix();
        st.walkerShade.setMatrixAt(i, pose.matrix);
        // Body robe
        pose.position.set(p.x, baseY + 0.28 + bob, p.z);
        pose.rotation.set(0, p.yaw, p.stride * 0.05);
        pose.scale.set(0.28, 0.44, 0.22);
        pose.updateMatrix();
        st.walkerBody.setMatrixAt(i, pose.matrix);
        // Head
        pose.position.set(p.x, baseY + 0.58 + bob, p.z);
        pose.rotation.set(0, p.yaw, 0);
        pose.scale.set(0.16, 0.19, 0.16);
        pose.updateMatrix();
        st.walkerHead.setMatrixAt(i, pose.matrix);
        // Hair/hat cap
        pose.position.set(p.x, baseY + 0.67 + bob, p.z);
        pose.rotation.set(0, p.yaw, 0);
        if(st.walkers[i].isFarmer)pose.scale.set(.316,.074,.316);
        else pose.scale.set(.18,.1,.18);
        pose.updateMatrix();
        st.walkerCap.setMatrixAt(i, pose.matrix);
        const sideX=Math.cos(p.yaw),sideZ=-Math.sin(p.yaw);
        pose.position.set(p.x,baseY+.328+bob,p.z);
        pose.scale.set(.227,.034,.182);
        pose.updateMatrix();
        st.walkerBelts.setMatrixAt(i,pose.matrix);
        for(let j=0;j<2;j++){
          const side=j*2-1,swing=side*p.stride;
          pose.position.set(p.x+sideX*.124*side-sideZ*.04*swing,baseY+.385+bob,p.z+sideZ*.124*side+sideX*.04*swing);
          pose.rotation.set(-swing*.45,p.yaw,side*.12,'YXZ');
          pose.scale.set(.106,.206,.114);
          pose.updateMatrix();st.walkerSleeves.setMatrixAt(2*i+j,pose.matrix);
          pose.position.set(p.x+sideX*.054*side+sideZ*.044*swing,baseY+.088,p.z+sideZ*.054*side-sideX*.044*swing);
          pose.rotation.set(swing*.54,p.yaw,0,'YXZ');
          pose.scale.set(.068,.166,.083);
          pose.updateMatrix();st.walkerFeet.setMatrixAt(2*i+j,pose.matrix);
        }
        // Picker proxy
        st.walkerPickers[i].position.set(p.x, baseY + 0.45, p.z);
      }
      st.walkerShade.instanceMatrix.needsUpdate = true;
      st.walkerBody.instanceMatrix.needsUpdate = true;
      st.walkerHead.instanceMatrix.needsUpdate = true;
      st.walkerCap.instanceMatrix.needsUpdate = true;
      st.walkerFeet.instanceMatrix.needsUpdate = true;
      st.walkerSleeves.instanceMatrix.needsUpdate = true;
      st.walkerBelts.instanceMatrix.needsUpdate = true;
    }
    const cn = st.caravans.length;
    if (cn > 0) {
      const cvItems = [];
      for (let i = 0; i < cn; i++) {
        const p = list[wn + i];
        const c = st.caravans[i];
        const isCart = !!(c.isPublic || c.good === '粮');
        cvItems.push({
          x: p.x, y: p.y, z: p.z,
          angle: p.angle, dx: p.dx, dz: p.dz,
          kind: isCart ? 'cart' : 'camel',
          count: isCart ? 1 : 2,
          scale: 1
        });
        st.caravanPickers[i].position.set(p.x, p.y + 0.65, p.z);
      }
      if (st.caravanCtrl && typeof st.caravanCtrl.update === 'function') {
        st.caravanCtrl.update(t, cvItems);
      } else if (st.caravanFallback) {
        for (let i = 0; i < cn; i++) {
          const item = cvItems[i];
          const bounce = t === 0 ? 0 : Math.abs(Math.sin(t * 3.8 + i)) * 0.03;
          pose.position.set(item.x, item.y + 0.44 + bounce, item.z);
          pose.rotation.set(0, item.angle, 0);
          pose.scale.set(item.kind === 'cart' ? 0.68 : 0.44, 0.42, item.kind === 'cart' ? 1.05 : 0.92);
          pose.updateMatrix();
          st.caravanFallback.setMatrixAt(i, pose.matrix);
          pose.position.set(item.x, item.y + 0.72 + bounce, item.z);
          pose.rotation.set(0, item.angle, 0);
          pose.scale.set(0.36, 0.24, 0.44);
          pose.updateMatrix();
          st.caravanPack.setMatrixAt(i, pose.matrix);
        }
        st.caravanFallback.instanceMatrix.needsUpdate = true;
        st.caravanPack.instanceMatrix.needsUpdate = true;
      }
    }
  }

  function setEntities(entities, heightAt, county=false) {
    // 经典版两条轴线上的固定摊位与闲游行人不能混入程序生成的街坊。
    for(const batch of chunks)batch.mesh.visible=!county;
    disposeEntities();
    const walkers = Array.isArray(entities?.walkers) ? entities.walkers : [];
    const caravans = Array.isArray(entities?.caravans) ? entities.caravans : [];
    if (!walkers.length && !caravans.length) return;

    const entityGroup = new T.Group();
    entityGroup.name = '县民与商队';
    const pickGroup = new T.Group();
    pickGroup.name = '实体拾取';
    pickGroup.visible = false;
    entityGroup.add(pickGroup);

    const instanced = [];
    const walkerMeta = walkers.map(w => ({ kind: 'walker', ...w }));
    const caravanMeta = caravans.map(c => ({ kind: 'caravan', ...c }));
    const walkerPickers = [];
    const caravanPickers = [];
    const pickMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false });
    const walkerPickGeo = walkers.length ? new T.SphereGeometry(0.75, 6, 4) : null;
    const caravanPickGeo = caravans.length ? new T.SphereGeometry(1.55, 6, 4) : null;

    let walkerSleeves,walkerFeet,walkerBelts;
    let walkerShade = null, walkerBody = null, walkerHead = null, walkerCap = null;
    if (walkers.length) {
      walkerShade = new T.InstancedMesh(shape.shade, shade, walkers.length);
      walkerBody = new T.InstancedMesh(shape.flare, cloth, walkers.length);
      walkerHead = new T.InstancedMesh(shape.ball, cloth, walkers.length);
      walkerCap = new T.InstancedMesh(shape.ball, cloth, walkers.length);
      const col = new T.Color();
      for (let i = 0; i < walkers.length; i++) {
        const w = walkers[i];
        walkerShade.setColorAt(i, col.set(ink));
        walkerBody.setColorAt(i, col.set(w.color ?? 0x74816d));
        walkerHead.setColorAt(i, col.set(skin));
        walkerCap.setColorAt(i, col.set(w.isFarmer ? straw : ink));
        const pm = new T.Mesh(walkerPickGeo, pickMat);
        pm.userData = { entity: walkerMeta[i] };
        pickGroup.add(pm);
        walkerPickers.push(pm);
      }
      // 衣袖、小腿和束带同一套实例随脚步摆动。每类只增加一个绘制批次。
      walkerSleeves=new T.InstancedMesh(shape.flare,cloth,2*walkers.length);
      walkerFeet=new T.InstancedMesh(shape.post,cloth,2*walkers.length);
      walkerBelts=new T.InstancedMesh(shape.post,cloth,walkers.length);
      walkers.forEach((w,i)=>{
        for(let k=0;k<2;k++){
          walkerSleeves.setColorAt(i*2+k,col.set(w.color??0x74816d).multiplyScalar(.89));
          walkerFeet.setColorAt(i*2+k,col.set(0x483b36));
        }
        walkerBelts.setColorAt(i,col.set(i%3===0?0x954735:0x5f483b));
      });
      for (const m of [walkerShade, walkerBody, walkerHead, walkerCap,walkerSleeves,walkerFeet,walkerBelts]) {
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        entityGroup.add(m);
        instanced.push(m);
      }
    }

    let caravanCtrl = null, caravanFallback = null, caravanPack = null;
    if (caravans.length) {
      const makeCaravan = globalThis.countyVariantArt?.makeCaravanGroup;
      if (typeof makeCaravan === 'function') {
        const res = makeCaravan(T);
        if (res && res.group && typeof res.update === 'function') {
          caravanCtrl = res;
          entityGroup.add(res.group);
        }
      }
      if (!caravanCtrl) {
        caravanFallback = new T.InstancedMesh(shape.slab, cloth, caravans.length);
        caravanPack = new T.InstancedMesh(shape.ball, cloth, caravans.length);
        const col = new T.Color();
        for (let i = 0; i < caravans.length; i++) {
          const isCart = !!(caravans[i].isPublic || caravans[i].good === '粮');
          caravanFallback.setColorAt(i, col.set(isCart ? tea : 0xba8d5c));
          caravanPack.setColorAt(i, col.set(isCart ? straw : 0x557b79));
        }
        for (const m of [caravanFallback, caravanPack]) {
          m.frustumCulled = false;
          m.instanceMatrix.setUsage(T.DynamicDrawUsage);
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
          entityGroup.add(m);
          instanced.push(m);
        }
      }
      for (let i = 0; i < caravans.length; i++) {
        const pm = new T.Mesh(caravanPickGeo, pickMat);
        pm.userData = { entity: caravanMeta[i] };
        pickGroup.add(pm);
        caravanPickers.push(pm);
      }
    }

    group.add(entityGroup);
    entityState = {
      group: entityGroup,
      pickGroup,
      instanced,
      walkers,
      caravans,
      walkerMeta,
      caravanMeta,
      walkerPickers,
      caravanPickers,
      walkerShade,
      walkerBody,
      walkerHead,
      walkerCap,walkerSleeves,walkerFeet,walkerBelts,
      caravanCtrl,
      caravanFallback,
      caravanPack,
      walkerPickGeo,
      caravanPickGeo,
      pickMat,
      heightAt: typeof heightAt === 'function' ? heightAt : null,
      activeList: []
    };
    updateDynamicEntities(lastTime);
  }

  function pickEntity(raycaster) {
    if (!entityState || !raycaster || !entityState.pickGroup.children.length) return null;
    const pg = entityState.pickGroup;
    pg.visible = true;
    entityState.group.updateMatrixWorld(true);
    let hits;
    try {
      hits = raycaster.intersectObjects(pg.children, false);
    } finally {
      pg.visible = false;
    }
    if (!hits || !hits.length) return null;
    const target = hits[0].object;
    const ent = target?.userData?.entity;
    if (!ent) return null;
    const found = entityState.activeList.find(item => item.entity === ent);
    return found ? { x: found.x, z: found.z, entity: ent } : { x: target.position.x, z: target.position.z, entity: ent };
  }

  function listEntities(t) {
    if (!entityState) return [];
    const list = t === undefined ? (entityState.activeList.length ? entityState.activeList : buildEntityList(lastTime)) : buildEntityList(t);
    return list.map(item => ({ x: item.x, z: item.z, entity: item.entity }));
  }

  function update(seconds, flow) {
    lastTime = Number(seconds) || 0;
    if(chunks[0]?.mesh.visible){
      for (const move of movers) move(seconds);
      for (const batch of chunks) if (!batch.fixed) sync(batch);
    }
    if (entityState) updateDynamicEntities(lastTime);
  }
  update.setEntities = setEntities;
  update.pickEntity = pickEntity;
  update.listEntities = listEntities;
  update(0);
  return update;
};
