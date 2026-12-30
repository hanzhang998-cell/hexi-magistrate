// 玩家建设层。原有河道、街坊和地物均由外部只读查询，拆建只改这一层。
(function (root) {
  'use strict';

  const tool = (name, desc, w = 1, d = 1) => Object.freeze({ name, desc, w, d });
  const tools = Object.freeze({
    road: tool('石板路', '在空地铺路，可拖动连铺。'),
    canal: tool('引水渠', '沿空地开渠，相邻渠段自动接通。'),
    bridge: tool('木桥', '架在河道或水渠上，拖动可连成一座长桥。'),
    wall: tool('夯土墙', '沿空地筑墙，建成后可加设门楼。'),
    gate: tool('城门楼', '可跨自建城墙与道路，拆除后恢复原貌。', 5, 3),
    house: tool('民居', '在空地建一座灰瓦民居。', 3, 3),
    shop: tool('商铺', '带布篷的临街店铺，转向可调整门面。', 5, 3),
    farm: tool('农田', '开垦田畴，转向可调整田垄方向。', 5, 3),
    tree: tool('胡杨', '栽种胡杨，可拖动连植。'),
    erase: tool('拆除', '拆除自建地物，保留原有城镇和水系。')
  });

  const isWater = kind => kind === 'river' || kind === 'canal';
  const canCover = (upper, lower) => upper === 'gate' ? lower === 'road' || lower === 'wall' :
    upper === 'bridge' && lower === 'canal';
  const inCounty = (x,z) => Math.abs(x) <= 68 && Math.abs(z) <= 55;
  const key = (x,z) => (z + 55) * 137 + x + 68;
  const position = (x,z) => Number.isInteger(x) && Number.isInteger(z) && inCounty(x,z);

  function eachCell(item, visit) {
    const dx = (item.w-1)/2, dz = (item.d-1)/2;
    for (let z = item.z-dz; z <= item.z+dz; z++) {
      for (let x = item.x-dx; x <= item.x+dx; x++) {
        if (visit(x,z) === false) return false;
      }
    }
    return true;
  }

  function create(terrainAt) {
    // 一座建筑只保留一份不可变记录。覆盖层随建筑一同进入历史快照。
    let cells = new Map(), buildings = new Set();
    const at = (x,z) => position(x,z) ? cells.get(key(x,z)) || null : null;
    const items = () => Array.from(buildings);

    function plan(tool, x, z, rotation = 0) {
      const type = typeof tool === 'string' && Object.hasOwn(tools,tool) ? tools[tool] : null;
      const rotated = Number.isInteger(rotation) && rotation % 2 === 1;
      const w = type ? (rotated ? type.d : type.w) : 1;
      const d = type ? (rotated ? type.w : type.d) : 1;
      const result = { ok:false, reason:'', x, z, w, d, tool, rotation };
      const fail = reason => ({ ...result, reason });
      if (!type) return fail('请先选择营造项目');
      if (!Number.isInteger(rotation) || rotation < 0 || rotation > 3) return fail('朝向无效');
      if (!position(x,z) || Math.abs(x)+(w-1)/2 > 68 || Math.abs(z)+(d-1)/2 > 55) return fail('超出本县营造范围');
      if (tool === 'erase') {
        const target = at(x,z);
        if (!target) return fail('此处没有自建地物');
        return { ...result, ok:true, x:target.x, z:target.z, w:target.w, d:target.d, rotation:target.rotation };
      }

      const clear = eachCell(result, (cx,cz) => {
        const old = at(cx,cz), ground = terrainAt(cx,cz);
        if (old && !canCover(tool,old.tool)) result.reason = '已有' + tools[old.tool].name + '，请先拆除';
        else if (tool === 'bridge') {
          if (!old && !isWater(ground)) result.reason = '木桥只能架在河道或水渠上';
        } else if (ground != null) result.reason = isWater(ground) ? '此处有水，请改架木桥' : '请避开原有地物';
        return !result.reason;
      });
      result.ok = clear;
      return result;
    }

    function add(item) {
      buildings.add(item);
      eachCell(item, (x,z) => cells.set(key(x,z),item));
    }
    function remove(item) {
      buildings.delete(item);
      eachCell(item, (x,z) => cells.delete(key(x,z)));
    }
    function apply(proposal) {
      if (!proposal || proposal.ok !== true) return false;
      // 落笔前复查，拖动过程中较早落成的地物同样会占地。
      const p = plan(proposal.tool,proposal.x,proposal.z,proposal.rotation);
      if (!p.ok) return false;
      if (p.tool === 'erase') {
        const target = at(p.x,p.z);
        remove(target);
        if (target.under) target.under.forEach(add);
        return true;
      }
      const item = { tool:p.tool, x:p.x, z:p.z, rotation:p.rotation, w:p.w, d:p.d };
      const under = [];
      eachCell(item,(x,z) => {
        const old = at(x,z);
        if (old) { under.push(old); remove(old); }
      });
      if (under.length) item.under = Object.freeze(under);
      add(Object.freeze(item));
      return true;
    }

    // 用相同规则在临时索引上重建。拒绝越界、重叠和伪造的下层，失败时保留当前城市。
    function restore(records) {
      if (!Array.isArray(records) || records.length > 137*111) return false;
      const next = create(terrainAt);
      function check(item) {
        if (!item || !Number.isInteger(item.rotation) || item.rotation < 0 || item.rotation > 3 ||
          !position(item.x,item.z) || item.tool === 'erase') return null;
        const p = next.plan(item.tool,item.x,item.z,item.rotation);
        // 自掘渠道要先于桥恢复，待下层恢复后再校验桥面。
        const overCanal = item.tool === 'bridge' && Array.isArray(item.under);
        return (p.ok || overCanal) && (item.w === undefined || item.w === p.w) &&
          (item.d === undefined || item.d === p.d) ? p : null;
      }
      for (const item of records) {
        const p = check(item);
        if (!p || !eachCell(p,(x,z) => !next.at(x,z))) return false;
        if (item.under !== undefined) {
          if (!Array.isArray(item.under) || !item.under.length || item.under.length > p.w*p.d) return false;
          for (const lower of item.under) {
            const below = check(lower);
            if (!below || lower.under !== undefined || !canCover(item.tool,below.tool) ||
              Math.abs(below.x-p.x) > (p.w-1)/2 || Math.abs(below.z-p.z) > (p.d-1)/2 ||
              !next.apply(below)) return false;
          }
        }
        if (!next.apply(next.plan(p.tool,p.x,p.z,p.rotation))) return false;
      }
      cells = new Map();
      buildings = new Set();
      next.items().forEach(add);
      return true;
    }
    return { plan, apply, at, items, restore };
  }

  // 每种外观只生成一份顶点着色的几何体，多座同类建筑复用实例矩阵。
  function renderer(T, group, terrainAt = () => null) {
    const cube = new T.BoxGeometry().toNonIndexed();
    const post = new T.CylinderGeometry(.5,.5,1,6).toNonIndexed();
    const lump = new T.IcosahedronGeometry(.5);
    const material = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide });
    const pose = new T.Object3D(), point = new T.Vector3(), up = new T.Vector3(0,1,0);
    const color = new T.Color(), batches = new Map();
    const wood = 0x80523c, dark = 0x58413a, tile = 0x666369, rock = 0xb49b81;
    const amber = 0xd9ac63, red = 0xbe4b2e, clay = 0xe1b17b;
    let vertices, colors;

    function vertex(x,y,z) {
      vertices.push(x,y,z);
      colors.push(color.r,color.g,color.b);
    }
    function quad(c,a,b,d,e,light=1) {
      color.set(c).multiplyScalar(light);
      for (const p of [a,b,d,d,e,a]) vertex(...p);
    }
    function part(geo,c,x,y,z,w,h,d,axis) {
      pose.position.set(x,y,z);
      pose.scale.set(w,h,d);
      if (axis) pose.quaternion.setFromUnitVectors(up,axis);
      else pose.rotation.set(0,0,0);
      pose.updateMatrix();
      color.set(c);
      const pos = geo.attributes.position;
      for (let i=0; i<pos.count; i++) {
        point.fromBufferAttribute(pos,i).applyMatrix4(pose.matrix);
        vertex(point.x,point.y,point.z);
      }
    }
    const box = (...a) => part(cube,...a);
    const ball = (...a) => part(lump,...a);
    function beam(c,a,b,r) {
      const axis = new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      const len = axis.length();
      box(c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,axis.normalize());
    }
    function lantern(x,y,z) {
      box(dark,x,y+.11,z,.019,.28,.019);
      ball(red,x,y,z,.21,.28,.21);
      box(amber,x,y-.13,z,.064,.04,.064);
      box(red,x,y-.20,z,.018,.12,.018);
    }

    // 悬山瓦面在檐角挑起，两端用封山板收边。逐垄微调瓦色。
    function roof(y,z,w,d,h) {
      const n = Math.ceil(w/.18);
      const at = (u,v,side) => [
        u*w*(.393+.107*v),
        y+h*((1-v)**1.7 + Math.abs(u)**5*(.08+.27*v*v)),
        z+side*v*d/2
      ];
      for (const side of [-1,1]) {
        for (let i=0; i<n; i++) {
          const u = 2*i/n-1, v = 2*(i+1)/n-1;
          for (let k=0; k<4; k++) {
            const a=at(u,k/4,side), b=at(v,k/4,side);
            const c=at(v,(k+1)/4,side), e=at(u,(k+1)/4,side);
            quad(tile,a,b,c,e,.97+.135*Math.cos(i*4.3+side));
            if (k===3) beam(dark,e,c,.062);
            if (i===0 || i===n-1) {
              const p = i ? b : a, q = i ? c : e;
              quad(wood,p,q,[q[0],y-.04,q[2]],[p[0],y-.04,p[2]]);
              beam(dark,p,q,.056);
            }
          }
        }
        const end=at(side,0,1);
        beam(dark,end,[end[0]*1.08,end[1]+.11,z],.082);
      }
      beam(dark,at(-1,0,1),at(1,0,1),.107);
    }

    function dwelling(shop) {
      const w = shop ? 4.09 : 2.20, z = shop ? -.34 : -.14;
      const depth = shop ? 1.55 : 1.88, y = shop ? 1.61 : 1.45;
      const front = z+depth/2, count = shop ? 5 : 3, span=w/count;
      box(rock,0,.096,z,w+.24,.19,depth+.24);
      box(shop ? 0xe4bb8f : 0xebc99a,0,y/2,z,w,y-.03,depth);
      box(wood,0,y-.1,z,w+.22,.15,depth+.20);
      box(wood,0,.25,z,w+.1,.09,depth+.11);
      for (const side of [1,-1]) {
        const face = z+side*depth/2;
        for (let i=0; i<=count; i++) {
          const edge = i*span-w/2;
          box(wood,edge,y/2,face,.084,y,.09);
          if (i===count) break;
          const x=edge+span/2, door=side===1 && i===Math.floor(count/2);
          box(dark,x,door ? .69 : .88,face,span*.77,door ? 1.18 : .53,.067);
          for (let j=-1; j<=1; j++) box(0xb38a62,x+span*j*.195,.88,face+side*.044,.022,.5,.027);
          box(wood,x,.81,face+side*.049,span*.78,.038,.032);
        }
        box(dark,side*w/2,.86,z,.07,.54,.73);
        for (let j=-2; j<=2; j++) box(0xb38a62,side*(w/2+.05),.86,z+j*.13,.03,.52,.03);
      }
      roof(y,z,w+.68,depth+.54,.39*depth+.11);
      box(0xc1a98d,0,.067,front+.32,1.03,.133,.52);
      if (!shop) {
        lantern(-w*.36,y-.39,front+.18);
        return;
      }
      // 靛青布篷、竹竿与柜上货筐。
      for (let i=-2; i<=2; i++) {
        const x=i*.8;
        quad(i%2 ? 0x607e80 : 0x748e8e,[x-.4,1.36,.47],[x+.4,1.36,.47],
          [x+.4,1.05,1.36],[x-.4,1.05,1.36]);
        box(0x476365,x,1,1.36,.80,.103,.025);
      }
      for (const side of [-1,1]) {
        part(post,wood,side*1.92,.55,1.32,.067,1.1,.067);
        lantern(side*1.81,.79,1.40);
        box(wood,side*1.34,.21,1.03,1.29,.42,.56);
        box(0xb3855a,side*1.34,.44,1.03,1.36,.07,.61);
        for (let j=0; j<4; j++) ball(j%2 ? amber : 0xbd7138,side*(.87+j*.31),.56,1.04,.31,.27,.42);
      }
    }

    function gate() {
      // 门洞贯通，前后券石与内壁共用拱弧。
      box(0xd8bb96,0,.025,0,1.46,.05,3);
      const arch = (angle,r,z) => [Math.cos(angle)*r,1.20+Math.sin(angle)*r,z];
      for (const side of [-1,1]) {
        box(clay,side*1.61,1.15,0,1.78,2.30,1.52);
        box(rock,side*1.637,.15,0,1.72,.30,1.63);
        for (let j=0;j<5;j++) box(rock,side*.827,.12+j*.24,0,.216,.228,1.59);
        for (let i=0;i<15;i++) {
          const a=i*Math.PI/15, b=(i+1)*Math.PI/15;
          const lo=arch(a,.72,side*.76), hi=arch(b,.72,side*.76);
          quad(clay,lo,hi,[hi[0],2.30,hi[2]],[lo[0],2.30,lo[2]]);
          quad(i%2 ? 0xb29171 : 0xc7a482,arch(a,.72,side*.79),arch(b,.72,side*.79),
            arch(b,.932,side*.79),arch(a,.932,side*.79));
          if (side===1) quad(0x755640,lo,hi,arch(b,.72,-.76),arch(a,.72,-.76));
        }
        lantern(side*1.06,1.53,.92);
        box(wood,side*1.06,1.79,.858,.062,.062,.26);
      }
      box(dark,0,2.32,0,4.98,.13,1.91);
      box(0xc38d60,0,2.90,0,3.49,1.1,1.42);
      for (const side of [-1,1]) {
        for (let i=-2;i<=2;i++) {
          box(wood,.864*i,2.92,.71*side,.125,1.2,.14);
          if (i!==2) box(dark,.864*(i+.5),3,.723*side,.59,.48,.041);
        }
        box(dark,0,2.28,side*.993,1.25,.35,.094);
        box(amber,0,2.28,side*1.043,.93,.075,.013);
      }
      roof(3.48,0,4.56,2.52,.95);
    }

    function wall() {
      box(clay,0,1.12,0,1,2.24,.84);
      box(rock,0,.18,0,1,.36,.95);
      box(0xab825e,0,2.27,0,1,.12,.98);
      for (const side of [-1,1]) {
        box(0xdeae76,0,2.48,side*.338,.58,.31,.25);
        box(0x906e59,0,2.65,side*.338,.63,.058,.29);
        box(0xd8a574,0,.81,side*.42,1,.047,.012);
        box(0xe6b884,-.21,1.54,side*.42,.29,.12,.012);
      }
    }
    function farm() {
      box(0xb29565,0,.024,0,5,.048,3);
      for (const side of [-1,1]) {
        box(0xd5b781,side*2.43,.079,0,.14,.112,3);
        box(0xc9ae7e,0,.079,side*1.43,4.72,.112,.14);
      }
      for (let j=-8;j<=8;j++) {
        const x=j*.27;
        box(j%2 ? 0x89975f : 0x9ca467,x,.096,0,.22,.115,2.60);
        for (let i=-2;i<=2;i++) {
          const z=(i+.41*Math.sin(7*i+3*j))*.49;
          ball(i%2 ? 0xa7b175 : 0x99ac62,x,.161,z,.16,.10+.06*Math.cos(j+2*i),.20);
        }
      }
    }
    function tree() {
      part(post,wood,0,.73,0,.131,1.46,.122);
      for (let i=0;i<8;i++) {
        const a=i*2.39, r=.25-i*.018, x=r*Math.sin(a), z=r*Math.cos(a), y=1.3+i*.148;
        beam(wood,[0,.80+i*.077,0],[x,y,z],.052);
        for (let j=0;j<6;j++) {
          const t=2.4*j+i;
          ball([0xd89c43,0xeab254,0xf0c87d,0xb9a165][(i+j)%4],
            x+.116*Math.cos(t),y+.178*Math.sin(j+i),z+.116*Math.sin(t),.20,.28,.216);
        }
      }
    }
    function road() {
      box(0xc9ae88,0,.012,0,1,.024,1);
      for (let i=0;i<3;i++) {
        const z=(i-1)/3, cut=i===1 ? .36 : .58;
        box(0xdcc4a4,cut/2-.5,.021,z,cut-.014,.023,.317);
        box(0xe4caab,cut/2,.021,z,.986-cut,.023,.317);
      }
    }
    function canal(banks) {
      box(0x78a9a7,0,.017,0,1,.034,1);
      box(0xb9d2bf,-.21,.035,.15,.226,.003,.029);
      box(0x619294,.12,.035,-.2,.308,.003,.04);
      for (let i=0;i<4;i++) {
        if (!(banks & (1<<i))) continue;
        for (let j=-1;j<=1;j++) {
          const edge = i<2 ? -.44 : .44;
          box(j===0 ? 0xc6af8c : 0xae997c,i%2 ? edge : j/3,.079,i%2 ? j/3 : edge,
            i%2 ? .12 : .316,.151,i%2 ? .316 : .12);
        }
      }
    }
    function bridge() {
      for (let i=-2;i<=2;i++) box(i%2 ? 0x9b7250 : 0xb58760,0,.155,i*.2,.977,.113,.192);
      for (const side of [-1,1]) {
        box(dark,side*.324,.068,0,.088,.133,1);
        box(wood,side*.434,.718,0,.065,.071,1);
        box(wood,side*.434,.456,0,.046,.042,1);
        box(wood,side*.434,.493,0,.092,.677,.092);
        box(amber,side*.434,.846,0,.118,.065,.118);
      }
    }
    function geometry(kind,banks) {
      vertices=[]; colors=[];
      if (kind==='house' || kind==='shop') dwelling(kind==='shop');
      else if (kind==='canal') canal(banks);
      else ({ gate, wall, farm, tree, road, bridge })[kind]();
      const geo = new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.computeVertexNormals();
      vertices = colors = null;
      return geo;
    }

    // 邻接水面不砌渠岸。桥架在自掘渠道上时，下层水面也参加合批。
    const dirs = [[0,-1],[-1,0],[0,1],[1,0]];
    function sync(items) {
      const links = new Map(items.map(item => [key(item.x,item.z),item.tool]));
      function neighbor(x,z) {
        return inCounty(x,z) ? links.get(key(x,z)) || terrainAt(x,z) : null;
      }
      function queue(item) {
        const { tool:kind, x, z } = item;
        let rotation = item.rotation, banks = 0;
        if (kind==='canal' || kind==='bridge' || kind==='wall') {
          const adjacent = dirs.map(([dx,dz]) => neighbor(x+dx,z+dz));
          if (kind==='canal') {
            rotation=0;
            adjacent.forEach((type,i) => { if (!isWater(type) && type!=='bridge') banks |= 1<<i; });
          } else {
            const link = type => type===kind || (kind==='wall' && type==='gate');
            const alongX=link(adjacent[1]) || link(adjacent[3]);
            const alongZ=link(adjacent[0]) || link(adjacent[2]);
            if (alongX!==alongZ) rotation=(kind==='bridge' ? alongX : alongZ) ? 1 : 0;
          }
        }
        const id=kind+banks;
        if (!batches.has(id)) batches.set(id,{geo:geometry(kind,banks),rows:[],mesh:null});
        batches.get(id).rows.push({x,z,rotation});
      }
      for (const item of items) {
        if (item.tool==='bridge' && item.under) queue(item.under[0]);
        queue(item);
      }
      for (const batch of batches.values()) {
        const rows=batch.rows;
        let mesh=batch.mesh;
        if (!mesh || mesh.instanceMatrix.count<rows.length) {
          if (mesh) { group.remove(mesh); mesh.dispose(); }
          const capacity=2**Math.ceil(Math.log2(rows.length));
          mesh=batch.mesh=new T.InstancedMesh(batch.geo,material,capacity);
          mesh.castShadow=mesh.receiveShadow=true;
          group.add(mesh);
        }
        mesh.count=rows.length;
        mesh.visible=mesh.count>0;
        if (!mesh.visible) continue;
        rows.forEach(({x,z,rotation},index)=>{
          pose.matrix.makeRotationY(rotation*Math.PI/2).setPosition(x,0,z);
          mesh.setMatrixAt(index,pose.matrix);
          mesh.setColorAt(index,color.setScalar(1+.082*Math.sin(31*x+19*z)));
        });
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor.needsUpdate=true;
        mesh.boundingSphere=null;
        rows.length=0;
      }
    }
    return { sync };
  }

  root.CountyBuild = { tools, create, renderer };
})(globalThis);
