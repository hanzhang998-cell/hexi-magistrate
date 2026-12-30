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
    let vertices, colors, courses;

    function vertex(x,y,z,column=0,row=0) {
      vertices.push(x,y,z);
      colors.push(color.r,color.g,color.b);
      courses.push(column,row);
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
    // 浅浮雕只留朝外一面。门板、格心、彩绘额枋随构件一次合批。
    function panel(c,x,y,z,w,h) {
      quad(c,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]);
    }
    function lattice(x,y,z,w,h,side) {
      box(0x704631,x,y,z,w,h,.077);
      const pane=(c,offset,u,v,a,b)=>panel(c,x+u,y+v,z+side*offset,a,b);
      pane(0x493932,.040,0,0,w-.06,h-.06);
      for (let i=-2;i<=2;i++) {
        const dx=i*w*.163;
        pane(0xcfb080,.042,dx,0,w*.135,h*.40);
        pane(0x99714c,.044,dx,h*.326,w*.127,h*.094);
        pane(0xb89262,.044,dx,-h*.326,w*.127,h*.094);
      }
      for (const k of [-1,1]) pane(0xb68a5d,.046,0,k*h*.238,w-.073,.018);
      box(wood,x,y-h/2,z,w+.073,.056,.146);
    }
    function lintel(x,y,z,side) {
      box(dark,x,y-.195,z+.044*side,.126,.118,.147);
      box(0xae764d,x,y-.132,z+.088*side,.229,.062,.218);
      box(wood,x,y-.071,z+.145*side,.109,.069,.286);
      box(0xb99260,x,y-.069,z+.29*side,.075,.039,.019);
    }
    function lantern(x,y,z) {
      box(dark,x,y+.173,z,.018,.117,.018);
      ball(red,x,y,z,.216,.267,.216);
      for (const k of [-1,1]) part(post,0xc69748,x,y+k*.113,z,.12,.029,.12);
      box(red,x,y-.191,z,.025,.128,.025);
    }
    function urn(x,y,z,s) {
      ball(0x9b6246,x,y+.427*s,z,.81*s,s,.81*s);
      part(post,0x77412d,x,y+.847*s,z,.49*s,.135*s,.49*s);
      part(post,0x48332a,x,y+.922*s,z,.347*s,.023*s,.347*s);
    }

    // 悬山瓦面在檐角挑起，两端用封山板收边。逐垄微调瓦色。
    function roof(y,z,w,d,h) {
      const n = Math.ceil(w/.18);
      const rows = Math.ceil(Math.hypot(d/2,h)/.23);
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
            const t=1+rows*k/4, s=1+rows*(k+1)/4;
            quad(tile,[...a,i,t],[...b,i+1,t],[...c,i+1,s],[...e,i,s],.97+.135*Math.cos(i*4.3+side));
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
      box(rock,0,.092,z,w+.24,.184,depth+.24);
      box(0xcbb292,0,.172,z,w+.29,.067,depth+.285);
      box(shop ? 0xe4bb8f : 0xebc99a,0,y/2,z,w,y-.03,depth);
      box(wood,0,y-.115,z,w+.14,.147,depth+.118);
      box(wood,0,.25,z,w+.10,.09,depth+.11);
      for (const side of [1,-1]) {
        const face = z+side*depth/2;
        box(dark,0,y-.047,face+.176*side,w+.31,.068,.076);
        box(0xbb8f5e,0,y-.174,face+.069*side,w,.029,.022);
        for (let i=0; i<=count; i++) {
          const edge = i*span-w/2;
          box(wood,edge,y/2,face,.087,y,.096);
          box(0xa58b71,edge,.262,face,.143,.139,.171);
          lintel(edge,y,face,side);
          if (i===count) break;
          const x=edge+span/2;
          if (side===1 && i===Math.floor(count/2)) {
            // 对开门有独立裙板、门钉和门槛。
            box(dark,x,.72,face,span-.082,1.066,.112);
            for (const k of [-1,1]) {
              const leaf=x+k*span*.207;
              panel(wood,leaf,.698,face+.058,span*.377,.944);
              panel(0x623c2c,leaf,.43,face+.061,span*.29,.272);
              panel(0x512f24,leaf,.913,face+.061,span*.29,.357);
              for(let j=-1;j<=1;j++) panel(0xb08256,leaf+j*.054,.913,face+.065,.024,.325);
              ball(amber,leaf-k*.068,.65,face+.093,.059,.059,.051);
            }
            box(0xa47142,x,.239,face+.078,span-.11,.066,.095);
          } else lattice(x,.875,face,span*.737,.542,side);
        }
        // 两侧山墙木框与挑檐下的撑木。
        box(wood,side*w/2,y*.558,z,.078,y*.862,.086);
        for(const k of [-1,1]) {
          const zz=z+k*depth*.244;
          box(dark,side*w/2,.87,zz,.05,.49,depth*.316);
          for(let j=-2;j<=2;j++) box(0xc29c68,side*(w/2+.04),.87,zz+j*depth*.054,.027,.416,.026);
          box(wood,side*w/2,.63,zz,.115,.049,depth*.369);
        }
      }
      roof(y,z,w+.68,depth+.54,.39*depth+.11);
      box(0xb39c83,0,.043,front+.36,1.055,.086,.515);
      box(0xc7b093,0,.128,front+.263,.953,.085,.331);
      if (!shop) {
        for(const side of [-1,1]) lantern(side*span*.54,y-.31,front+.227);
        urn(.797,0,front+.379,.364);
        urn(1.064,0,front+.332,.254);
        return;
      }
      // 两幅竹撑靛青布篷在门前分开，布面下垂，前缘缀以浅色布条。
      for (const k of [-1,1]) {
        const center=k*1.279;
        for (let i=0;i<5;i++) {
          const l=center+(i-2.5)*.32,r=l+.32;
          const sag=x=>.059*(1-((x-center)/.8)**2);
          const point=(x,t)=>[x,1.426-.364*t-.072*Math.sin(t*Math.PI)-sag(x)*t,.509+.855*t];
          const cloth=i%2 ? 0x55797d : 0x6b8d8b;
          for(let j=0;j<3;j++) quad(cloth,point(l,j/3),point(r,j/3),point(r,(j+1)/3),point(l,(j+1)/3));
          const a=point(l,1),b=point(r,1);
          quad(0x486266,a,b,[r,b[1]-.105,b[2]],[l,a[1]-.105,a[2]]);
          panel(0xd5bb87,(l+r)/2,(a[1]+b[1])/2-.077,1.37,.317,.019);
        }
        for (const x of [k*.532,k*2.022]) {
          part(post,wood,x,.539,1.32,.067,1.078,.067);
          box(rock,x,.063,1.32,.11,.126,.11);
          beam(wood,[x,.736,1.32],[x,1.058,1.002],.044);
        }
        lantern(k*1.84,.76,1.398);
        box(wood,center,.209,1.052,1.318,.415,.515);
        box(0xb3855a,center,.433,1.052,1.364,.072,.567);
        for (let i=-2;i<=2;i++) {
          panel(0x623f31,center+i*.24,.222,1.312,.204,.278);
          panel(0x966340,center+i*.24,.222,1.316,.159,.231);
        }
        if (k>0) {
          for(let i=-1;i<=1;i++) urn(center+i*.344,.469,1.037,.36-(i+1)*.044);
        } else {
          for(let i=-1;i<=1;i++) {
            const x=center+i*.41;
            part(post,0xaa7649,x,.52,1.046,.399,.117,.399);
            part(post,0xd2a566,x,.567,1.046,.414,.036,.414);
            for(let j=0;j<6;j++) {
              const c=[0xe1ac4a,0xbe673e,0x9a9e53][i+1];
              ball(c,x+.109*Math.cos(j*1.26),j===5?.674:.604,1.046+.109*Math.sin(j*1.26),.122,.118,.122);
            }
          }
        }
      }
    }
    function gate() {
      // 贯通门洞。前后共用拱弧，券石由拱脚逐块排至拱顶的锁石。
      const arch = (angle,r,z) => [Math.cos(angle)*r,1.20+Math.sin(angle)*r,z];
      box(0xd8bb96,0,.025,0,1.46,.05,3);
      for (const side of [-1,1]) {
        box(clay,side*1.61,1.15,0,1.78,2.30,1.52);
        box(rock,side*1.637,.15,0,1.72,.30,1.63);
        box(0xc5a588,side*1.653,.335,0,1.69,.069,1.69);
        for (let j=0;j<5;j++) box(j%2 ? 0xae8970 : 0xc19d7c,side*.833,.12+j*.24,0,.232,.228,1.66);
        // 门扇向内开启，铁箍与门钉在门洞内侧。
        box(wood,side*.686,.757,0,.055,1.41,1.26);
        for(const y of [.264,.706,1.23]) {
          box(dark,side*.655,y,0,.041,.072,1.28);
          for(let j=-2;j<=2;j++) ball(amber,side*.628,y,j*.237,.046,.046,.046);
        }
        const face=side*.835;
        for (let i=0;i<15;i++) {
          const a=i*Math.PI/15, b=(i+1)*Math.PI/15;
          const lo=arch(a,.72,side*.76), hi=arch(b,.72,side*.76);
          quad(clay,lo,hi,[hi[0],2.30,hi[2]],[lo[0],2.30,lo[2]]);
          const radius=i===7 ? .987 : .955;
          const c=arch(a+.006,radius,face), d=arch(b-.006,radius,face);
          quad(i%2 ? 0xaf9277 : 0xc7a482,arch(a+.006,.717,face),arch(b-.006,.717,face),d,c);
          quad(0x987463,c,d,arch(b,radius,side*.76),arch(a,radius,side*.76));
          if (side===1) quad(0x755640,arch(a,.716,.835),arch(b,.716,.835),arch(b,.716,-.835),arch(a,.716,-.835));
        }
        box(0xcdb08c,0,2.17,side*.753,5,.092,.148);
        box(dark,0,2.275,side*.815,4.96,.068,.157);
        for(const k of [-1,1]) {
          const x=k*1.19;
          box(wood,x,1.824,side*.899,.064,.074,.357);
          beam(wood,[x,1.595,side*.76],[x,1.81,side*.958],.045);
          lantern(x,1.568,side*1.023);
          for(let j=0;j<4;j++) box(wood,k*(.981+j*.405),2.245,side*.84,.125,.139,.289);
        }
      }
      // 门楼出挑一圈木廊，柱头斗拱承托檐口，赭红小旗挂在两翼。
      box(dark,0,2.336,0,4.98,.116,2.043);
      box(0xb17951,0,2.406,0,4.94,.044,2.016);
      box(0xc38d60,0,2.90,0,3.49,1.1,1.42);
      for (const side of [-1,1]) {
        box(wood,0,3.291,.731*side,3.637,.107,.091);
        box(0xc99d61,0,3.245,.782*side,3.596,.029,.022);
        box(dark,0,3.435,.982*side,3.892,.09,.126);
        for (let i=-2;i<=2;i++) {
          const x=.864*i;
          box(wood,x,2.92,.71*side,.125,1.17,.14);
          lintel(x,3.48,.761*side,side);
          if (i!==2) lattice(x+.432,2.982,.721*side,.62,.461,side);
        }
        for(const h of [2.531,2.717]) box(wood,0,h,.947*side,4.641,.043,.049);
        for(let j=-6;j<=6;j++) box(dark,j*.378,2.596,.945*side,.046,.358,.05);
        box(dark,0,2.306,side*1.055,1.206,.326,.096);
        panel(amber,0,2.306,side*1.108,1.12,.257);
        panel(0x3a4037,0,2.306,side*1.114,1.079,.219);
        // 菱形铜饰与两旁刻纹。
        for (const k of [-1,1]) {
          for(const j of [-1,1]) {
            beam(amber,[0,2.306+j*.085,side*1.129],[k*.15,2.306,side*1.129],.024);
            panel(amber,k*.324,2.306+j*.027,side*1.121,.232,.018);
          }
        }
        const x=side*2.267;
        box(wood,x,2.96,0,.061,1.096,.061);
        ball(amber,x,3.542,0,.105,.127,.105);
        quad(red,[x,3.45,0],[x,3.36,.567],[x,3.046,.537],[x,3.115,0]);
      }
      roof(3.48,0,4.56,2.52,.95);
    }

    function wall() {
      // 墙脚宽、墙头收分。面层沿夯筑层次变色，城垛的射孔留空。
      box(rock,0,.143,0,1,.286,.947);
      box(0xc6a98a,0,.315,0,1,.067,.982);
      box(0xb18b68,0,2.199,0,1,.193,.854);
      box(0x99785f,0,2.295,0,1,.056,.924);
      const edge = (x,y,side)=>[x,y,side*(.485-y*.049)];
      for (const side of [-1,1]) {
        const x=side*.5;
        quad(clay,edge(x,.338,1),edge(x,.338,-1),edge(x,2.12,-1),edge(x,2.12,1));
        for(let i=0;i<7;i++) {
          const a=.338+.253*i, b=a+.253;
          quad(clay,edge(-.5,a,side),edge(.5,a,side),edge(.5,b,side),edge(-.5,b,side),.969+.041*Math.sin(5*i));
        }
        const z=side*.317;
        box(0xdeae76,0,2.369,z,1,.103,.195);
        for(const k of [-1,1]) box(clay,k*.182,2.519,z,.248,.204,.202);
        box(0x966f50,0,2.625,z,.631,.05,.251);
        box(0xb4977a,0,2.661,z,.662,.036,.284);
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
      // 桥板间留缝，钉头落在纵梁上。斜撑与扶手到格界相接，长桥不加中间堵板。
      for (let i=-2;i<=2;i++) {
        box(i%2 ? 0x9b7250 : 0xb58760,0,.155,i*.2,.977,.113,.192);
        for (const side of [-1,1]) {
          const x=side*.324, z=i*.2;
          quad(dark,[x-.017,.215,z-.017],[x+.017,.215,z-.017],[x+.017,.215,z+.017],[x-.017,.215,z+.017]);
        }
      }
      for (const side of [-1,1]) {
        const x=side*.424;
        box(dark,side*.324,.068,0,.088,.133,1);
        box(0x68422d,x,.703,0,.074,.067,1);
        box(0xb47c4e,x,.743,0,.083,.028,1);
        box(wood,x,.398,0,.054,.051,1);
        box(wood,x,.493,0,.092,.677,.092);
        box(dark,x,.234,0,.134,.108,.151);
        box(dark,x,.815,0,.125,.043,.125);
        ball(amber,x,.853,0,.106,.089,.106);
        for(const k of [-1,1]) {
          beam(wood,[x,.424,0],[x,.689,.446*k],.038);
          box(wood,x,.536,.444*k,.046,.282,.049);
          box(0xc28b54,x,.39+k*.037,0,.109,.022,.118);
        }
      }
    }
    function geometry(kind,banks) {
      vertices=[]; colors=[]; courses=[];
      if (kind==='house' || kind==='shop') dwelling(kind==='shop');
      else if (kind==='canal') canal(banks);
      else ({ gate, wall, farm, tree, road, bridge })[kind]();
      const geo = new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.setAttribute('course',new T.Float32BufferAttribute(courses,2));
      geo.computeVertexNormals();
      vertices = colors = courses = null;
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
