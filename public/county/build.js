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
    well: tool('水井', '石栏井台设木辘轳，供附近人家汲水。', 3, 3),
    clinic: tool('医馆', '门悬葫芦，檐下摆有药柜和晒药匾。', 3, 3),
    school: tool('乡学', '围院设讲堂，廊下可见学童的书案。', 5, 5),
    workshop: tool('工坊', '临街设作棚，院内备有炉窑和木料。', 5, 3),
    watch: tool('鼓楼', '重檐高楼，楼上置大鼓报时。', 3, 3),
    granary: tool('义仓', '架高仓底，存放乡里备荒的粮食。', 5, 3),
    post: tool('驿站', '驿舍旁设马厩与饮马槽。', 5, 5),
    guild: tool('行会馆', '商人议事的楼馆，前设彩灯门坊。', 5, 5),
    bazaar: tool('西域大市', '彩篷连市，商贩在此交易货物。', 7, 5),
    academy: tool('州学', '讲堂和两侧斋舍围合成院。', 7, 5),
    depot: tool('转运仓', '双仓并列，前设装卸货台。', 7, 5),
    court: tool('府衙', '正堂前设仪门和两列公廨。', 7, 7),
    inspect: tool('巡察院', '院内有藏卷楼和阅卷堂。', 7, 7),
    customs: tool('互市关', '关楼两侧设验货棚，商路从中穿行。', 7, 5),
    fort: tool('都护军堡', '四隅设角楼，堡内设将台与军帐。', 9, 7),
    erase: tool('拆除', '拆除自建地物，保留原有城镇和水系。')
  });

  const isWater = kind => kind === 'river' || kind === 'canal';
  const canCover = (upper, lower) => upper === 'gate' ? lower === 'road' || lower === 'wall' :
    upper === 'bridge' && lower === 'canal';

  function boundsOf(terrainAt) {
    const b = terrainAt?.bounds;
    const x = b ? (b.halfX ?? b.x ?? 68) : 68;
    const z = b ? (b.halfZ ?? b.z ?? 55) : 55;
    return { x, z, w: x * 2 + 1, d: z * 2 + 1 };
  }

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
    // 动态边界只在 V3 全县图下改变；经典与 V2 仍为 137×111。
    const bounds = () => boundsOf(terrainAt);
    const inCounty = (x,z) => { const b = bounds(); return Math.abs(x) <= b.x && Math.abs(z) <= b.z; };
    const key = (x,z) => { const b = bounds(); return (z + b.z) * b.w + x + b.x; };
    const position = (x,z) => Number.isInteger(x) && Number.isInteger(z) && inCounty(x,z);
    // 一座建筑只保留一份不可变记录。覆盖层随建筑一同进入历史快照。
    let cells = new Map(), buildings = new Set();
    const at = (x,z) => position(x,z) ? cells.get(key(x,z)) || null : null;
    const items = () => Array.from(buildings);

    function plan(tool, x, z, rotation = 0) {
      const b = bounds();
      const type = typeof tool === 'string' && Object.hasOwn(tools,tool) ? tools[tool] : null;
      const rotated = Number.isInteger(rotation) && rotation % 2 === 1;
      const w = type ? (rotated ? type.d : type.w) : 1;
      const d = type ? (rotated ? type.w : type.d) : 1;
      const result = { ok:false, reason:'', x, z, w, d, tool, rotation };
      const fail = reason => ({ ...result, reason });
      if (!type) return fail('请先选择营造项目');
      if (!Number.isInteger(rotation) || rotation < 0 || rotation > 3) return fail('朝向无效');
      if (!position(x,z) || Math.abs(x)+(w-1)/2 > b.x || Math.abs(z)+(d-1)/2 > b.z) return fail('超出本县营造范围');
      if (tool === 'erase') {
        const target = at(x,z);
        if (!target) return fail('此处没有自建地物');
        return { ...result, ok:true, x:target.x, z:target.z, w:target.w, d:target.d, rotation:target.rotation };
      }

      if (terrainAt?.isV3 && terrainAt?.slopeOk && !['road','canal','bridge','wall','gate'].includes(tool)) {
        if (!terrainAt.slopeOk(x, z, w, d)) return fail('地势陡峭，请择平缓台地');
      }
      const clear = eachCell(result, (cx,cz) => {
        const old = at(cx,cz), ground = terrainAt(cx,cz);
        if (terrainAt?.isV3 && terrainAt?.tierAt && terrainAt.tierAt(cx,cz) >= 4 && tool !== 'bridge') {
          result.reason = '此处山势险峻，无法营建';
        } else if (old && !canCover(tool,old.tool)) result.reason = '已有' + tools[old.tool].name + '，请先拆除';
        else if (tool === 'bridge') {
          if (!old && !isWater(ground)) result.reason = '木桥只能架在河道或水渠上';
        } else if (tool === 'gate' && terrainAt?.isV3 && ground === 'road') {
          return true;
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
      const b = bounds();
      if (!Array.isArray(records) || records.length > b.w * b.d) return false;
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
    return { plan, apply, at, items, restore, get bounds() { return bounds(); } };
  }

  // 每种外观只生成一份顶点着色的几何体，多座同类建筑复用实例矩阵。
  function renderer(T, group, terrainAt = () => null) {
    const cube = new T.BoxGeometry().toNonIndexed();
    const post = new T.CylinderGeometry(.5,.5,1,6).toNonIndexed();
    const round = new T.CylinderGeometry(.5,.5,1,16).toNonIndexed();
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
    function triangle(c,a,b,d,light=1) {
      color.set(c).multiplyScalar(light);
      for(const p of [a,b,d])vertex(...p);
    }
    // 夯土立面写入 course.y < 0，使同一三角形顶点符号一致并衔接县域晕染着色器。
    function adobeQuad(c,a,b,d,e,light=1) {
      color.set(c).multiplyScalar(light);
      for (const p of [a,b,d,d,e,a]) vertex(p[0],p[1],p[2],p[3]??0,-1-p[1]);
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
    const propCtx = {
      ink:0x473c36, dark, wood, oak:0xae7950, clay:0xd09f6c, pale:0xedd2a8, paper:0xf5e1b8,
      teal:0x477a77, blue:0x526974, red:0xa04530, brick:0xa44931, amber, gold:0xcfa04c,
      stone:rock, ash:0xc7b196, rope:0xd1af72, slate:0x565961,
      box:(c,x,y,z,w,h,d,axis)=>{ if(w>1e-4&&h>1e-4&&d>1e-4) box(c,x,y,z,w,h,d,axis); },
      ball:(c,x,y,z,w,h,d=w)=>{ if(w>1e-4&&h>1e-4&&d>1e-4) ball(c,x,y,z,w,h,d); },
      cylinder:(c,x,y,z,w,h,d=w,axis)=>{ if(w>1e-4&&h>1e-4&&d>1e-4) part(post,c,x,y,z,w,h,d,axis); },
      beam:(c,a,b,r)=>{
        const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
        const len=axis.length();
        if(len<1e-4||r<1e-4)return;
        part(post,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,axis.normalize());
      },
      panel:(c,x,y,z,w,h)=>{ if(w>1e-4&&h>1e-4) panel(c,x,y,z,w,h); },
      urn
    };

    // 悬山瓦面在檐角挑起，两端用封山板收边。逐垄微调瓦色。
    function roof(y,z,w,d,h,tone=tile) {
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
            quad(tone,[...a,i,t],[...b,i+1,t],[...c,i+1,s],[...e,i,s],.97+.135*Math.cos(i*4.3+side));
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

    function dwelling(shop,look) {
      const hasVar = Number.isInteger(look?.variant) && !!root.countyVariantArt;
      const v = hasVar ? ((look.variant % 3) + 3) % 3 : -1;
      const w = shop ? 4.09 : 2.20, z = shop ? -.34 : -.14;
      const depth = shop ? 1.55 : 1.88, y = shop ? 1.61 : 1.45;
      const front = z+depth/2, count = shop ? 5 : 3, span=w/count;
      const wallTone = shop ? 0xe4bb8f : (hasVar ? [0xebc99a, 0xe6c192, 0xecd2a8][v] : 0xebc99a);
      const roofTone = hasVar ? [tile, 0x5c626a, 0x676168][v] : tile;
      box(rock,0,.092,z,w+.24,.184,depth+.24);
      box(0xcbb292,0,.172,z,w+.29,.067,depth+.285);
      box(wallTone,0,y/2,z,w,y-.03,depth);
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
      roof(y,z,w+.68,depth+.54,.39*depth+.11,roofTone);
      box(0xb39c83,0,.043,front+.36,1.055,.086,.515);
      box(0xc7b093,0,.128,front+.263,.953,.085,.331);
      if (!shop) {
        if (look?.vacant) {
          doorBar(front+.136);
          return;
        }
        for(const side of [-1,1]) lantern(side*span*.54,y-.31,front+.227);
        if (hasVar && root.countyVariantArt.houseProps) {
          root.countyVariantArt.houseProps(propCtx,{variant:v,vacant:false,baseY:0});
          return;
        }
        urn(.797,0,front+.379,.364);
        urn(1.064,0,front+.332,.254);
        if (look) {
          // 晾架上搭两块染布，给有人居住的灰瓦房留一笔亮色。
          for(const x of [-1.048,-.496]) box(oak,x,.352,1.217,.038,.704,.038);
          box(wood,-.772,.663,1.217,.697,.037,.037);
          for(const k of sides){
            const x=-.772+k*.119;
            box(k<0?teal:amber,x,.483,1.217,.211,.413,.068);
            panel(paper,x,.326,1.255,.211,.031);
          }
        }
        return;
      }
      // 两幅竹撑布篷在门前分开，布面下垂，前缘缀以浅色布条。
      const shopAwning = hasVar ? [
        [0x55797d,0x6b8d8b,0x486266],
        [0xa4513b,0xbc6a46,0x8e4936],
        [0x5f747e,0x9b8662,0x4c5d66]
      ][v] : [0x55797d,0x6b8d8b,0x486266];
      const useShopProps = hasVar && !!root.countyVariantArt.shopProps;
      for (const k of [-1,1]) {
        const center=k*1.279;
        for (let i=0;i<5;i++) {
          const l=center+(i-2.5)*.32,r=l+.32;
          const sag=x=>.059*(1-((x-center)/.8)**2);
          const point=(x,t)=>[x,1.426-.364*t-.072*Math.sin(t*Math.PI)-sag(x)*t,.509+.855*t];
          const cloth=look?.private ? (i%2 ? 0x9f4e38 : 0xbe6f45) : (i%2 ? shopAwning[0] : shopAwning[1]);
          for(let j=0;j<3;j++) quad(cloth,point(l,j/3),point(r,j/3),point(r,(j+1)/3),point(l,(j+1)/3));
          const a=point(l,1),b=point(r,1);
          quad(look?.private?0x8e4936:shopAwning[2],a,b,[r,b[1]-.105,b[2]],[l,a[1]-.105,a[2]]);
          panel(0xd5bb87,(l+r)/2,(a[1]+b[1])/2-.077,1.37,.317,.019);
        }
        for (const x of [k*.532,k*2.022]) {
          part(post,wood,x,.539,1.32,.067,1.078,.067);
          box(rock,x,.063,1.32,.11,.126,.11);
          beam(wood,[x,.736,1.32],[x,1.058,1.002],.044);
        }
        lantern(k*1.84,.76,look?.private?1.373:1.398);
        if (useShopProps) {
          const cx=k*.90;
          box(wood,cx,.209,1.052,.72,.415,.515);
          box(0xb3855a,cx,.433,1.052,.76,.072,.567);
          for (let i=-1;i<=1;i++) {
            panel(0x623f31,cx+i*.21,.222,1.312,.176,.278);
            panel(0x966340,cx+i*.21,.222,1.316,.132,.231);
          }
          continue;
        }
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
      if (useShopProps) root.countyVariantArt.shopProps(propCtx,{variant:v,baseY:0});
    }
    function gate(look) {
      const stage = look?.wallStage || 0;
      if (stage === 1) {
        // 木栅寨门：粗木立柱、横梁绑绳与双坡木檐，门洞保持宽敞净空。
        box(0xd8bb96,0,.025,0,1.46,.05,1.64);
        for (const side of [-1,1]) {
          part(post,0x644536,side*.92,1.42,0,.28,2.84,.28);
          box(rock,side*.92,.14,0,.40,.28,.40);
          part(post,amber,side*.92,2.88,0,.32,.08,.32);
          for (let i=0;i<5;i++) {
            const px=side*(1.22+i*.28);
            const ph=1.22+(i%3)*.12;
            part(post,i%2?wood:0xa67449,px,ph*.5,0,.19,ph,.19);
            if (i===4) part(post,0x644536,px,ph*.5+.09,0,.23,ph+.18,.23);
          }
          for (const hy of [.34,.88]) {
            box(dark,side*1.70,hy,0,1.50,.11,.22);
            for (const bx of [1.22,1.78,2.34]) box(0xd1af72,side*bx,hy,0,.10,.14,.25);
          }
          beam(wood,[side*.92,1.85,0],[side*1.36,2.34,0],.075);
          lantern(side*1.08,1.92,.58);
          lantern(side*1.08,1.92,-.58);
        }
        box(dark,0,2.44,0,4.96,.22,.56);
        box(wood,0,2.62,0,4.68,.12,.68);
        for (const side of [-1,1]) {
          quad(0x76513c,[-2.38,2.66,side*.76],[2.38,2.66,side*.76],[2.28,3.04,0],[-2.28,3.04,0],side>0?1.02:.86);
        }
        box(dark,0,3.06,0,4.6,.08,.12);
        flag(2.14,2.66,0,1.25,red,-1);
        return;
      }
      if (stage === 3) {
        // 包砖城门楼：青灰条石底座、券石门洞与重檐城楼，保留完整通行净空。
        const brickA=0x6d7179, brickB=0x7c8086, coping=0xb3aca0, stoneBase=0x9c968b;
        const arch = (angle,r,z) => [Math.cos(angle)*r,1.42+Math.sin(angle)*r,z];
        box(0xc9b9a0,0,.025,0,1.56,.05,3);
        for (const side of [-1,1]) {
          box(stoneBase,side*1.63,.21,0,1.74,.42,1.68);
          box(coping,side*1.64,.45,0,1.72,.08,1.72);
          box(brickA,side*1.61,1.64,0,1.78,2.36,1.56);
          for (let j=0;j<6;j++) box(j%2?brickB:0x8c8a85,side*.85,.14+j*.22,0,.22,.20,1.68);
          // 朱褐包铁门扇向内开启。
          box(0x6b3a2e,side*.74,.86,0,.055,1.62,1.32);
          for (const y of [.32,.84,1.42]) {
            box(dark,side*.71,y,0,.041,.072,1.34);
            for (let j=-2;j<=2;j++) ball(brass,side*.68,y,j*.24,.046,.046,.046);
          }
          const face=side*.845;
          for (let i=0;i<15;i++) {
            const a=i*Math.PI/15, b=(i+1)*Math.PI/15;
            const lo=arch(a,.78,side*.78), hi=arch(b,.78,side*.78);
            quad(brickA,lo,hi,[hi[0],2.82,hi[2]],[lo[0],2.82,lo[2]]);
            const radius=i===7?1.08:1.02;
            const c=arch(a+.006,radius,face), d=arch(b-.006,radius,face);
            quad(i%2?0x949088:0xb5aea2,arch(a+.006,.775,face),arch(b-.006,.775,face),d,c);
            quad(0x6c6e72,c,d,arch(b,radius,side*.78),arch(a,radius,side*.78));
            if (side===1) quad(0x52555c,arch(a,.775,.845),arch(b,.775,.845),arch(b,.775,-.845),arch(a,.775,-.845));
          }
          box(coping,0,2.76,side*.78,5,.12,.18);
          box(dark,0,2.87,side*.84,4.96,.08,.18);
          for (const k of [-1,1]) {
            const x=k*1.22;
            box(brick,x,2.14,side*.92,.064,.074,.34);
            lantern(x,1.88,side*1.04);
          }
        }
        // 上层城楼与重檐歇山屋顶。
        box(dark,0,2.93,0,4.98,.12,2.08);
        railing(4.68,1.92,2.98,.32,brick);
        box(0xc99665,0,3.44,0,3.42,1.02,1.38);
        for (const side of [-1,1]) {
          for (let i=-2;i<=2;i++) {
            const x=i*.84;
            box(brick,x,3.44,.70*side,.12,1.04,.13);
            lintel(x,3.92,.74*side,side);
            if (i!==2) lattice(x+.42,3.48,.70*side,.58,.40,side);
          }
          plaque(0,2.84,side*1.08,1.22,ink);
          flag(side*2.26,2.98,0,1.28,red,-side);
        }
        // 下层挑檐裙瓦 + 上层重檐歇山顶。
        for (const side of [-1,1]) {
          for (const end of [false,true]) {
            const hw=2.34, hd=1.18, iw=1.74, id=.72, y0=3.74, y1=4.06;
            const p0=end?[side*hw,y0,-hd]:[-hw,y0,side*hd];
            const p1=end?[side*hw,y0,hd]:[hw,y0,side*hd];
            const p2=end?[side*iw,y1,id]:[iw,y1,side*id];
            const p3=end?[side*iw,y1,-id]:[-iw,y1,side*id];
            color.set(tile).multiplyScalar(end?.92:1.02);
            const uMax=(end?hd:hw)*2/.36;
            for (const q of [p0,p1,p2,p2,p3,p0]) {
              const isTop=q===p2||q===p3;
              vertex(q[0],q[1],q[2],q===p0||q===p3?0:uMax,isTop?1:2.2);
            }
          }
        }
        box(0xc99665,0,4.18,0,2.96,.52,1.16);
        for (const side of [-1,1]) for (let i=-1;i<=1;i++) {
          box(brick,i*.92,4.18,.59*side,.10,.52,.11);
        }
        hip(4.42,3.84,2.04,.82,tile);
        return;
      }
      const emitWall = stage === 2 ? adobeQuad : quad;
      // 贯通门洞。前后共用拱弧，券石由拱脚逐块排至拱顶的锁石。
      const arch = (angle,r,z) => [Math.cos(angle)*r,1.20+Math.sin(angle)*r,z];
      box(0xd8bb96,0,.025,0,1.46,.05,3);
      for (const side of [-1,1]) {
        if (stage === 2) {
          const x0=side*1.61-.89, x1=side*1.61+.89, z0=-.76, z1=.76;
          emitWall(clay,[x0,0,z1],[x1,0,z1],[x1,2.30,z1],[x0,2.30,z1]);
          emitWall(clay,[x1,0,z0],[x0,0,z0],[x0,2.30,z0],[x1,2.30,z0]);
          emitWall(clay,[x1,0,z1],[x1,0,z0],[x1,2.30,z0],[x1,2.30,z1]);
          emitWall(clay,[x0,0,z0],[x0,0,z1],[x0,2.30,z1],[x0,2.30,z0]);
          quad(clay,[x0,2.30,z0],[x0,2.30,z1],[x1,2.30,z1],[x1,2.30,z0]);
        } else {
          box(clay,side*1.61,1.15,0,1.78,2.30,1.52);
        }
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
          emitWall(clay,lo,hi,[hi[0],2.30,hi[2]],[lo[0],2.30,lo[2]]);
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

    function wall(look) {
      const stage = look?.wallStage || 0;
      const isCorner = !!look?.corner;
      if (stage === 1) {
        // 木栅：原木尖桩、双层横枋与麻绳绑扎，course.y 保持为 0。
        for (let i=0;i<5;i++) {
          const u=-.40+i*.20;
          const h=1.08+(i%2)*.14+(i===2?.06:0);
          part(post,i%2?wood:0xa67449,u,h*.5,0,.17,h,.17);
          part(post,0x644536,u,h+.04,0,.11,.08,.11);
        }
        if (isCorner) {
          part(post,0x644536,0,.71,0,.36,1.42,.36);
          part(post,amber,0,1.44,0,.28,.06,.28);
        }
        for (const hy of [.34,.86]) {
          box(dark,0,hy,0,1,.11,.20);
          for (const u of [-.34,.0,.34]) box(0xd1af72,u,hy,0,.09,.14,.23);
        }
        return;
      }
      if (stage === 3) {
        // 包砖城墙：青灰砖砌墙体、条石压顶与深垛口；转角附设小型角楼亭。
        const brickA=0x6d7179, brickB=0x7c8086, coping=0xb3aca0, stoneBase=0x9c968b;
        box(stoneBase,0,.16,0,1,.32,.96);
        box(coping,0,.35,0,1,.06,.98);
        const edge = (x,y,side)=>[x,y,side*(.48-y*.024)];
        for (const side of [-1,1]) {
          const x=side*.5;
          quad(brickA,edge(x,.38,1),edge(x,.38,-1),edge(x,2.82,-1),edge(x,2.82,1));
          for (let i=0;i<8;i++) {
            const a=.38+.305*i, b=a+.305;
            quad(i%2?brickA:brickB,edge(-.5,a,side),edge(.5,a,side),edge(.5,b,side),edge(-.5,b,side),.96+.05*Math.sin(i*3));
          }
        }
        quad(coping,edge(-.5,2.82,-1),edge(-.5,2.82,1),edge(.5,2.82,1),edge(.5,2.82,-1));
        box(coping,0,2.86,0,1,.08,.90);
        for (const side of [-1,1]) {
          const z=side*.33;
          box(brickA,0,2.97,z,1,.14,.20);
          for (const k of [-1,1]) box(brickB,k*.22,3.18,z,.26,.28,.21);
          box(0x646870,0,3.33,z,.68,.06,.24);
          box(coping,0,3.37,z,.72,.04,.27);
        }
        if (isCorner) {
          box(brickA,0,1.72,0,.92,3.44,.92);
          box(coping,0,3.46,0,.96,.08,.96);
          box(0x3f3936,0,3.66,0,.62,.36,.62);
          for (const kx of [-1,1]) for (const kz of [-1,1]) {
            box(brick,kx*.31,3.68,kz*.31,.09,.44,.09);
          }
          hip(3.88,.80,.80,.48,tile);
        }
        return;
      }
      // 墙脚宽、墙头收分。面层沿夯筑层次变色，城垛的射孔留空。
      const emitWall = stage === 2 ? adobeQuad : quad;
      box(rock,0,.143,0,1,.286,.947);
      box(0xc6a98a,0,.315,0,1,.067,.982);
      box(0xb18b68,0,2.199,0,1,.193,.854);
      box(0x99785f,0,2.295,0,1,.056,.924);
      const edge = (x,y,side)=>[x,y,side*(.485-y*.049)];
      for (const side of [-1,1]) {
        const x=side*.5;
        emitWall(clay,edge(x,.338,1),edge(x,.338,-1),edge(x,2.12,-1),edge(x,2.12,1));
        for(let i=0;i<7;i++) {
          const a=.338+.253*i, b=a+.253;
          emitWall(clay,edge(-.5,a,side),edge(.5,a,side),edge(.5,b,side),edge(-.5,b,side),.969+.041*Math.sin(5*i));
        }
        const z=side*.317;
        box(0xdeae76,0,2.369,z,1,.103,.195);
        for(const k of [-1,1]) box(clay,k*.182,2.519,z,.248,.204,.202);
        box(0x966f50,0,2.625,z,.631,.05,.251);
        box(0xb4977a,0,2.661,z,.662,.036,.284);
      }
      if (isCorner && stage === 2) {
        for (const side of [-1,1]) {
          emitWall(clay,[-.46,.34,side*.46],[.46,.34,side*.46],[.46,2.68,side*.46],[-.46,2.68,side*.46]);
          emitWall(clay,[side*.46,.34,-.46],[side*.46,.34,.46],[side*.46,2.68,.46],[side*.46,2.68,-.46]);
        }
        quad(0xb4977a,[-.46,2.68,-.46],[-.46,2.68,.46],[.46,2.68,.46],[.46,2.68,-.46]);
      }
    }

    function farm(look) {
      box(0xb29565,0,.024,0,5,.048,3);
      for (const side of [-1,1]) {
        box(0xd5b781,side*2.43,.079,0,.14,.112,3);
        box(0xc9ae7e,0,.079,side*1.43,4.72,.112,.14);
      }
      if (Number.isInteger(look?.variant) && root.countyVariantArt?.farmProps) {
        root.countyVariantArt.farmProps(propCtx,{variant:look.variant,baseY:0});
        return;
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
    function tree(look) {
      if (Number.isInteger(look?.variant) && root.countyVariantArt?.treeProps) {
        const start=vertices.length;
        root.countyVariantArt.treeProps(propCtx,look.variant);
        for (let i=start+1;i<vertices.length;i+=3) if (vertices[i]<0) vertices[i]=0;
        return;
      }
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
    // 新建公署、作坊和城防共用的木构。局部坐标只在生成模型时折入顶点，
    // 多进院落、转角楼阁仍按建筑类型各提交一个实例批次。
    const sides=[-1,1], pi=Math.PI, tau=pi*2;
    const ink=0x473c36, oak=0xae7950, pale=0xedd2a8, paper=0xf5e1b8;
    const blue=0x526974, teal=0x477a77, brick=0xa44931, brass=0xe1b35f;
    const slate=0x565961, ash=0xc7b196, cream=0xe4c393, lime=0xe9dbc1;
    const cylinder=(...args)=>part(post,...args);
    function local(x,y,z,angle,draw) {
      const start=vertices.length, c=Math.cos(angle),s=Math.sin(angle);
      draw();
      for(let i=start;i<vertices.length;i+=3) {
        const u=vertices[i],v=vertices[i+2];
        vertices[i]=x+u*c+v*s;
        vertices[i+1]+=y;
        vertices[i+2]=z+v*c-u*s;
      }
    }
    function pole(c,a,b,r) {
      const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      const len=axis.length();
      cylinder(c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,axis.normalize());
    }
    // 台地、院墙与门前台阶。所有自建院落的出入口均朝局部 +z。
    function yard(w,d,hue=0xd4b590) {
      box(hue,0,.032,0,w-.09,.064,d-.09);
      for(const k of sides) {
        box(rock,k*(w*.5-.11),.065,0,.095,.046,d-.1);
        box(rock,0,.065,k*(d*.5-.11),w-.19,.046,.095);
      }
    }
    function enclosure(w,d,gap,h=.65,hue=0xd7ae7b) {
      const a=w*.5-.19, b=d*.5-.19;
      function run(x,z,len,axis){
        const strip=(c,y,r,t)=>box(c,x,y,z,axis?t:len,r,axis?len:t);
        strip(hue,h/2,h,.133);
        strip(rock,.128,.142,.156);
        strip(slate,h,.099,.182);
        strip(dark,h+.057,.042,.094);
      }
      for(const k of sides){
        run(a*k,0,2*b,true);
        run((a+gap*.5)*.5*k,b,a-gap*.5,false);
        box(wood,gap*.5*k,h*.64,b,.124,h*1.17,.151);
      }
      run(0,-b,2*a,false);
      const steps=Math.ceil(d*.58);
      for(let j=0;j<steps;j++)box(j%2?ash:0xd9c3a6,0,.073,(j+.5)*b/steps,gap*.75,.034,b/steps-.024);
    }
    function stairs(x,z,w,h=.28) {
      for(let i=0;i<3;i++)box(i===2?rock:ash,x,.055+h*(3-i)/6,z+i*.132,w,h*(3-i)/3,.19);
    }
    function flag(x,y,z,h,tone=red,dir=1) {
      cylinder(wood,x,y+h/2,z,.056,h,.056);
      ball(brass,x,y+h,z,.104,.151,.104);
      const p=(u,v)=>[x+dir*u*.79,y+h-.117+.068*Math.sin(u*7)-v*(.419-.232*u**5),z+.103*Math.sin(u*4.2)];
      for(let i=0;i<6;i++){
        const a=i/6,b=a+1/6;
        quad(tone,p(a,0),p(b,0),p(b,.87),p(a,.87),.96+.1*Math.sin(i));
        quad(amber,p(a,.87),p(b,.87),p(b,1),p(a,1));
      }
    }

    // 四坡瓦顶。将瓦垄坐标写入原有 course，脊和挑檐用实体包边，瓦片由材质细绘。
    function hip(y,w,d,h,tone=slate) {
      const ridge=Math.max(.032,(w-d)*.5);
      for(const side of sides) {
        for(const end of [false,true]){
          const width=end?d:w, n=Math.max(4,Math.ceil(width/.51));
          const p=(a,t)=>[
            end?side*(ridge*(1-t)+t*w/2):a*(ridge*(1-t)+t*w/2),
            y+h*((1-t)**1.65+.287*t*t*Math.abs(a)**4),
            end?a*t*d*.5:side*t*d*.5
          ];
          const uv=(a,t)=>[...p(a,t),(1+a)*width/.34,1+t*Math.ceil(d/.425)];
          for(let i=0;i<n;i++) {
            const a=i*2/n-1,b=(i+1)*2/n-1;
            for(let j=0;j<4;j++){
              const t=j/4,r=t+.25;
              const shade=1+.08*Math.cos(i*7+side);
              if(end&&!j)triangle(tone,uv((a+b)*.5,0),uv(b,r),uv(a,r),shade);
              else quad(tone,uv(a,t),uv(b,t),uv(b,r),uv(a,r),shade);
              if(!end&&(i===0||i===n-1)){
                const u=i?b:a;
                beam(dark,p(u,t),p(u,r),.063);
              }
            }
            const low=q=>[q[0],q[1]-.088,q[2]], left=p(a,1),right=p(b,1);
            quad(ink,left,right,low(right),low(left));
            triangle(wood,low(left),low(right),[0,y-.09,0]);
          }
        }
        for(const k of sides){
          const a=side*w/2,b=k*d/2;
          beam(ink,[a,y+.28*h,b],[a+side*.06,y+.28*h+.103,b+k*.06],.064);
        }
      }
      if(ridge>.09) {
        box(ink,0,y+h,0,ridge*2+.148,.107,.121);
        for(const k of sides)beam(ink,[ridge*k,y+h,0],[(ridge+.107)*k,y+h+.161,0],.082);
      } else {
        cylinder(dark,0,y+h+.052,0,.192,.162,.192);
        ball(brass,0,y+h+.193,0,.151,.192,.151);
      }
    }
    function railing(w,d,y,h=.324,hue=wood) {
      for(const k of sides) {
        const a=w/2,b=d/2;
        for(const r of [.11,h]){
          box(hue,0,y+r,k*b,w,.042,.054);
          box(hue,k*a,y+r,0,.054,.042,d);
        }
        const n=Math.ceil(w/.336),m=Math.ceil(d/.336);
        for(let j=0;j<=n;j++)box(hue,w*(j/n-.5),y+h*.57,k*b,.051,h*1.14,.051);
        for(let j=1;j<m;j++)box(hue,k*a,y+h*.57,d*(j/m-.5),.051,h*1.14,.051);
      }
    }
    function plaque(x,y,z,w,base=ink){
      box(dark,x,y,z,w+.03,.274,.062);
      panel(brass,x,y,z+.034,w,.237);
      panel(base,x,y,z+.038,w-.044,.204);
      for(const k of sides)for(const t of sides){
        beam(amber,[x,y+t*.069,z+.049],[x+.117*k,y,z+.049],.019);
        panel(amber,x+w*.303*k,y+t*.025,z+.045,w*.176,.014);
      }
    }
    function hall(w,d,h,{wall=pale,frame=wood,tone=tile,bays=3,lights=false,roofHeight=.785,raised=false}={}) {
      const span=w/bays;
      box(rock,0,.133,0,w+.218,.241,d+.228);
      box(ash,0,.245,0,w+.262,.058,d+.255);
      box(wall,0,h/2+.115,0,w,h-.192,d);
      box(frame,0,h-.121,0,w+.217,.146,d+.182);
      box(oak,0,h-.187,0,w+.219,.035,d+.185);
      for(const k of sides) {
        const z=d*.5*k;
        for(let j=0;j<=bays;j++){
          const x=(j/bays-.5)*w;
          box(frame,x,h*.564,z,.094,h*.871,.101);
          if(k>0)lintel(x,h,z,k);
          if(j===bays)break;
          const u=x+span*.5;
          if(j===Math.floor(bays/2)&&k>0){
            box(dark,u,h*.481,z,span*.83,h*.743,.088);
            for(const sign of sides){
              const leaf=u+span*.207*sign;
              panel(frame,leaf,h*.482,z+.048,span*.381,h*.665);
              panel(0x57372b,leaf,h*.367,z+.052,span*.286,h*.157);
              panel(ink,leaf,h*.647,z+.052,span*.282,h*.221);
              for(let i=-1;i<=1;i++)panel(oak,leaf+.076*span*i,h*.647,z+.057,.022,h*.213);
              ball(brass,leaf-sign*span*.103,h*.486,z+.07,.065,.061,.063);
            }
          }else if(k>0)lattice(u,h*.554,z,span*.774,h*.398,k);
          else{
            panel(dark,u,h*.593,z-.016,span*.728,h*.368);
            for(let i=-2;i<=2;i++)panel(0xbb9566,u+i*span*.126,h*.593,z-.021,span*.084,h*.292);
          }
        }
        box(frame,k*w/2,h*.548,0,.093,h*.802,.087);
        for(const t of sides){
          const z=t*d*.232;
          box(dark,k*w/2,h*.547,z,.039,h*.31,d*.317);
          for(let i=-1;i<=1;i++)box(oak,k*(w/2+.024),h*.547,z+i*d*.078,.021,h*.259,.032);
        }
        if(lights)lantern(w*.391*k,h-.389,d/2+.21);
      }
      if(raised)hip(h,w+.607,d+.62,roofHeight,tone);
      else roof(h,0,w+.61,d+.571,roofHeight,tone);
    }
    function entry(w,z,frame=brick) {
      local(0,.06,z,0,()=>{
        for(const k of sides){
          box(rock,k*w*.356,.161,0,.25,.329,.24);
          box(frame,k*w*.356,.738,0,.162,1.426,.165);
          lintel(k*w*.356,1.486,0,1);
        }
        box(frame,0,1.294,0,w-.298,.253,.196);
        plaque(0,1.29,.123,.927);
        hip(1.501,w,.863,.424);
      });
    }
    function crate(x,y,z,w=.51) {
      box(oak,x,y+.401*w,z,w,.797*w,w);
      for(const k of sides){
        box(wood,x,y+w*(.396+.283*k),z,w+.02,.058,w+.023);
        box(0xd5ad76,x+k*w*.24,y+.407*w,z,.037,w*.847,w+.02);
      }
    }
    function desk(x,z) {
      box(wood,x,.326,z,.743,.072,.349);
      for(const k of sides)box(dark,x+.265*k,.197,z,.068,.285,.289);
      box(blue,x,.374,z,.361,.034,.237);
      box(paper,x,.402,z,.327,.022,.216);
      box(ink,x,.415,z,.018,.014,.199);
      box(wood,x,.137,z+.298,.277,.143,.198);
    }
    function garden(x,z,r) {
      cylinder(wood,x,.685*r,z,.127*r,1.29*r,.129*r);
      for(let i=0;i<6;i++) {
        const u=x+Math.sin(i*2.4)*.374*r,v=z+Math.cos(i*2.4)*.361*r,y=r*(1.035+i*.109);
        beam(wood,[x,.683*r,z],[u,y,v],.055*r);
        for(let j=0;j<4;j++)ball([0x858956,0xaaa05e,0xd5ac51,0xe2bb69][j],
          u+.132*r*Math.sin(j*2),y+j*.061*r,v+.137*r*Math.cos(j*2),.438*r,.392*r,.363*r);
      }
    }

    // 新政局的住家只在绘制时分级。封门的木闩、民营的菱纹幌子均随屋体旋转。
    function doorBar(z) {
      box(oak,0,.695,z,.776,.113,.063);
      for(const k of sides)box(ink,.222*k,.694,z,.052,.171,.104);
      box(ink,0,.613,z+.047,.077,.133,.038);
      box(brass,0,.571,z+.049,.137,.087,.061);
    }
    function privateSign(shop) {
      const x=shop?2.241:-1.21,z=shop?1.162:1.399,h=shop?1.902:1.134;
      const poleX=x+(shop?-.194:.194);
      cylinder(wood,poleX,h/2,z,.048,h,.048);
      box(rock,poleX,.094,z,.128,.188,.134);
      box(wood,x,h-.056,z,.516,.047,.053);
      const y=h-.341;
      box(teal,x,y,z,.293,.547,.034);
      for(const k of sides){
        box(brass,x,y+.213*k,z,.294,.022,.039);
        for(const i of sides)beam(amber,[x+k*.101,y,z],[x,y+.146*i,z],.042);
      }
    }
    function residence({level,vacant}) {
      const tower=level===3,frame=tower?brick:wood;
      yard(3,3);
      enclosure(3,3,.81,tower?.638:.513,tower?lime:cream);
      if(tower){
        // 绣楼的朱栏挑出下檐，楼上留出一圈走马廊。
        local(0,.056,-.412,0,()=>{
          hall(2.046,1.153,1.505,{raised:true,frame,wall:lime,roofHeight:.574});
          box(wood,0,1.8,0,1.727,.73,1.116);
          box(ink,0,2.024,0,2.4,.12,1.65);
          local(0,1.918,0,0,()=>hall(1.806,1.132,1.489,{raised:true,frame,tone:teal,wall:lime,roofHeight:.829}));
          railing(2.36,1.56,2.074,.317,frame);
          for(const k of sides){
            for(const j of sides) {
              const x=k*1.071,z=j*.713;
              box(frame,x,2.721,z,.075,1.305,.077);
              box(oak,x,3.287,z,.154,.112,.123);
              box(brass,x,2.192,z,.089,.049,.089);
            }
            if(!vacant){
              lantern(k*1.041,3.02,.814);
              const x=k*.633;
              panel(red,x,2.062,.853,.354,.558);
              for(const j of sides){
                panel(amber,x,2.062+j*.209,.856,.354,.031);
                for(const i of sides)beam(amber,[x+.115*i,2.062,.861],[x,2.062+.134*j,.861],.024);
              }
              for(let j=-1;j<=1;j++)box(brass,x+j*.113,1.751,.854,.028,.089,.027);
            }
          }
        });
        stairs(0,.274,.747);
        garden(.875,.824,.627);
      }else{
        // 正房靠北，左右两厢的门相对，三片瓦顶之间能望见天井。
        local(0,.063,-.752,0,()=>hall(2.127,.719,1.627,{wall:cream,roofHeight:.823}));
        for(const k of sides)local(k*.942,.065,.527,-k*pi*.5,()=>
          hall(.89,.397,1.116,{wall:lime,tone:slate,bays:1,roofHeight:.419}));
        stairs(0,-.296,.67);
      }
      // 门罩和两侧柱脚按小院尺度单做，空置时关上门扇、落锁。
      const h=tower?1.297:1.101;
      for(const k of sides){
        box(frame,k*.403,h*.5,1.29,.112,h,.123);
        box(rock,k*.403,.133,1.29,.167,.264,.174);
        if(vacant)box(wood,k*.175,h*.495,1.295,.343,h-.157,.063);
        else lantern(k*.438,h-.292,1.375);
      }
      box(frame,0,h-.107,1.295,1.041,.152,.147);
      box(amber,0,h-.138,1.375,.872,.028,.014);
      roof(h,1.237,1.214,.419,.284,tower?teal:tile);
      if(vacant)doorBar(1.363);
      else {
        urn(-.473,.064,.674,.297);
        urn(-.492,.064,.927,.216);
      }
    }
    function well() {
      yard(3,3,0xdbc39f);
      cylinder(rock,0,.135,0,2.21,.146,2.21);
      for(let j=0;j<12;j++)local(0,0,0,j*tau/12,()=>{
        box(j%2?0xc8ae8e:rock,0,.39,.719,.373,.398,.207);
        box(ash,0,.599,.719,.393,.082,.263);
      });
      cylinder(0x668e8c,0,.31,0,1.369,.041,1.369);
      for(const k of sides){
        box(wood,.966*k,1.034,0,.149,1.955,.145);
        box(rock,.966*k,.247,0,.253,.345,.283);
        box(dark,.966*k,1.846,0,.135,.142,1.168);
        for(const j of sides)beam(oak,[.966*k,1.496,0],[.966*k,1.848,j*.524],.079);
      }
      pole(dark,[-1.19,1.343,0],[1.17,1.343,0],.157);
      for(let i=-3;i<=3;i++)pole(amber,[i*.066,1.343,0],[i*.066+.057,1.343,0],.246);
      beam(wood,[1.16,1.338,0],[1.16,1.013,.17],.09);
      pole(oak,[1.151,1.013,.17],[1.389,1.013,.17],.08);
      beam(amber,[0,1.377,.09],[0,.979,.09],.031);
      for(const k of sides)beam(oak,[0,.979,.09],[.152*k,.815,.09],.036);
      cylinder(wood,0,.681,.09,.324,.299,.324);
      cylinder(0x71a4a2,0,.833,.09,.291,.011,.291);
      roof(1.929,0,2.71,1.57,.548,blue);
      urn(-.869,.065,.984,.487);urn(-.451,.065,1.152,.343);
    }
    function clinic(){
      yard(3,3);
      local(0,.071,-.414,0,()=>hall(2.15,1.39,1.573,{wall:lime,tone:teal,roofHeight:.634}));
      stairs(0,.464,.596,.207);
      // 青布药幌、悬壶和抽屉药柜。
      for(const k of sides){
        box(wood,k*.921,.774,.853,.054,1.402,.054);
        beam(oak,[k*.921,1.104,.853],[k*.921,1.528,.437],.047);
      }
      for(let i=0;i<7;i++){
        const x=(i-3.5)*.3,b=x+.3,c=i%2?teal:0x658d86;
        quad(c,[x,1.538,.364],[b,1.538,.364],[b,1.369,.952],[x,1.369,.952]);
        panel(c,x+.15,1.289,.952,.295,.16);
        panel(paper,x+.15,1.239,.955,.294,.014);
      }
      box(wood,-.706,.358,.663,.724,.595,.369);
      for(let i=0;i<3;i++)for(let j=0;j<4;j++){
        const x=-.963+j*.172,y=.167+i*.176;
        panel(oak,x,y,.852,.148,.142);
        panel(pale,x,y,.856,.074,.052);
      }
      for(const k of sides){
        const x=.747+k*.406;
        cylinder(oak,x,.192,1.19,.431,.248,.431);
        cylinder(amber,x,.331,1.19,.467,.061,.467);
        for(let j=0;j<5;j++)ball(k<0?0x7e8a4d:0xaa6038,x+.114*Math.cos(1.25*j),.382,1.19+.105*Math.sin(1.25*j),.132,.111,.109);
      }
      box(wood,1.181,1.173,.928,.059,2.185,.059);
      box(dark,.994,2.181,.927,.494,.064,.064);
      ball(0xd59639,.832,1.79,.927,.381,.376,.377);
      ball(amber,.832,2.014,.927,.247,.249,.236);
      box(red,.832,1.913,.927,.142,.052,.157);
      urn(-.901,.067,1.178,.361);
    }
    function school(){
      yard(5,5);enclosure(5,5,1.49,.467);
      local(0,.074,-1.173,0,()=>hall(3.301,1.474,1.458,{roofHeight:.745}));
      stairs(0,-.302,1.17);
      for(const k of [-1,0,1])for(const t of [.468,1.369])desk(k*.973,t);
      garden(-1.838,.775,.88);
      box(rock,1.818,.187,1.289,.537,.195,.335);
      box(slate,1.818,.718,1.289,.371,.993,.155);
      for(const k of [-1,0,1])panel(ash,1.818+.08*k,.752,1.373,.034,.542);
      for(const k of sides)box(wood,k*.745,.645,2.31,.121,.363,.148);
      box(dark,0,.742,2.31,1.594,.071,.128);
      roof(.798,2.291,1.667,.306,.14);
    }
    function workshop() {
      yard(5,3);
      local(-.689,0,-.297,0,()=>{
        box(cream,0,.787,-.617,2.565,1.436,.137);
        for(const k of sides){
          for(const t of sides)box(wood,k*1.175,.754,t*.596,.121,1.481,.122);
          box(dark,0,1.421,k*.596,2.611,.165,.123);
          beam(oak,[1.17*k,1.029,.596],[.773*k,1.424,.596],.093);
        }
        roof(1.539,0,3.054,1.713,.627);
        for(let j=-3;j<=3;j++){
          const x=j*.291;
          box(wood,x,.929,-.509,.043,.696,.049);
          box(0x636263,x,.649,-.509,.167,.197,.057);
        }
        box(wood,0,.347,0,1.805,.451,.45);
        box(oak,0,.603,0,1.981,.082,.547);
        box(ink,.291,.755,0,.353,.219,.103);
      });
      cylinder(0xae7050,1.532,.599,-.446,1.339,1.083,1.329);
      ball(0xbd8055,1.532,1.107,-.446,1.406,1.163,1.411);
      box(0x98533d,1.54,1.956,-.528,.455,1.12,.455);
      for(const h of [1.62,2.272,2.477])box(ink,1.54,h,-.528,.521,.079,.521);
      box(ink,1.532,.57,.225,.651,.668,.171);
      panel(0xd65828,1.532,.493,.314,.488,.425);
      panel(0xf8b748,1.532,.396,.318,.311,.195);
      for(let i=0;i<5;i++) {
        const y=i<3?.185:.361,z=.76+(i%3)*.188+(i<3?0:.096);
        pole(i%2?oak:wood,[-2.095,y,z],[-.437,y,z],.194);
      }
      crate(.642,.068,.923,.608);crate(1.354,.068,.982);
      urn(2.015,.068,.976,.512);
    }
    function drum(x,y,z,size){
      const face=new T.Vector3(0,0,1);
      const disc=(c,dz,r,d)=>part(round,c,x,y,z+dz*size,r*size,d*size,r*size,face);
      disc(brick,0,1,.614);
      for(const k of sides){
        disc(dark,k*.324,1.037,.048);
        disc(cream,k*.365,.94,.036);
        disc(oak,k*.385,.243,.009);
        for(let i=0;i<12;i++){
          panel(oak,x+Math.cos(i*pi/6)*.394*size,y+Math.sin(i*pi/6)*.394*size,z+k*.389*size,.045*size,.045*size);
        }
      }
    }
    function watch(){
      yard(3,3);
      local(0,.075,0,0,()=>hall(1.822,1.75,1.539,{frame:brick,wall:cream,raised:true,roofHeight:.676}));
      stairs(0,1.009,.907,.199);
      box(wood,0,2.002,0,1.483,1.127,1.412);
      box(dark,0,2.42,0,2.321,.158,2.293);
      box(oak,0,2.521,0,2.265,.051,2.258);
      railing(2.197,2.163,2.499,.328,brick);
      for(const k of sides)for(const t of sides){
        box(brick,k*.854,3.376,t*.827,.136,1.732,.133);
        lintel(k*.854,4.256,t*.827,t);
        box(brass,k*.854,2.685,t*.827,.162,.157,.156);
      }
      for(const k of sides){
        box(wood,0,4.093,k*.829,2.059,.159,.158);
        box(oak,k*.649,3.159,0,.099,1.189,.11);
        lantern(k*.856,3.739,1.038);
      }
      drum(0,3.376,0,1.323);
      hip(4.269,2.728,2.716,.887,blue);
    }
    function silo(x,z,r,y){
      cylinder(rock,x,.168,z,2*r+.112,.254,2*r+.112);
      cylinder(0xc39855,x,.215+y*.5,z,r*2,y,r*2);
      for(const t of [.1,.57,.96])cylinder(wood,x,.217+t*y,z,r*2+.04,.063,r*2+.04);
      for(let i=0;i<10;i++){
        const at=(a,t)=>[x+Math.sin(a)*r*1.24*(1-.9*t),.213+y+t*r*1.065,z+Math.cos(a)*r*1.24*(1-.9*t)];
        const a=i*tau/10,b=(i+1)*tau/10;
        quad(i%2?0xe0b565:0xcf994b,at(a,0),at(b,0),at(b,1),at(a,1));
      }
      ball(oak,x,y+.21+r*1.065,z,.163,.177,.163);
    }
    function granary(){
      yard(5,3);
      for(const k of sides){
        for(const i of [-1,0,1])box(rock,i*.963,.315,-.439+k*.506,.211,.551,.226);
        silo(k*1.752,.515,.471,1.253);
      }
      local(0,.419,-.452,0,()=>hall(2.225,1.264,1.133,{wall:0xc69861,roofHeight:.532}));
      stairs(0,.311,.875,.61);
      for(let j=0;j<4;j++)ball(j%2?pale:amber,.964,.217+.316*(j>=2),.711+(j%2)*.366,.467,.401,.457);
      cylinder(oak,-.82,.153,.964,.769,.167,.761);
      ball(amber,-.82,.249,.964,.698,.151,.692);
    }
    function horse(x,z,coat){
      local(x,.074,z,0,()=>{
        ball(coat,0,.625,0,.463,.474,.908);
        for(const k of sides)for(const t of sides){
          const a=[k*.139,.54,t*.284],b=[k*.147,.261,t*.286-.052],c=[k*.148,.046,t*.301+.021*k];
          beam(coat,a,b,.114);beam(wood,b,c,.074);
          box(ink,c[0],.041,c[2],.096,.081,.128);
        }
        pole(coat,[0,.594,.234],[0,1.043,.472],.25);
        ball(coat,0,1.04,.536,.244,.28,.358);
        ball(ink,0,.969,.678,.2,.171,.204);
        for(const k of sides){
          beam(ink,[.061*k,1.129,.493],[.087*k,1.246,.451],.063);
          ball(ink,.103*k,1.058,.557,.051,.046,.044);
        }
        beam(ink,[0,.714,-.325],[0,.289,-.564],.085);
        box(brick,0,.726,0,.468,.163,.401);
        box(wood,0,.833,0,.381,.094,.321);
      });
    }
    function postHouse(){
      yard(5,5);
      local(0,.07,-1.267,0,()=>hall(3.685,1.287,1.339,{wall:cream,lights:true,roofHeight:.632}));
      for(const k of sides){
        box(dark,1.967*k,.451,1.448,.126,.817,.123);
        box(wood,1.967*k,.404,.469,.094,.691,.092);
        box(oak,1.967*k,.643,.504,.085,.087,1.96);
      }
      horse(-1.346,.486,0x945f43);horse(-.608,.649,0xc69363);
      box(wood,-1.007,.656,1.558,1.9,.071,.077);
      for(const k of sides)box(wood,-1.009+k*.848,.481,1.558,.089,.816,.091);
      box(oak,-1.011,.218,1.864,1.364,.278,.311);
      box(0x6f9390,-1.011,.362,1.864,1.292,.013,.233);
      flag(1.783,.07,1.681,2.365,brick,-1);
      crate(1.255,.064,.393,.713);crate(1.317,.064,1.126,.526);
      urn(.752,.064,.924,.401);
    }
    function guild(){
      yard(5,5);
      enclosure(5,5,1.936,.626);
      local(0,.068,-.855,0,()=>{
        hall(3.553,1.747,1.569,{frame:brick,raised:true,lights:true,bays:5,roofHeight:.717});
        box(wood,0,1.952,0,2.768,.79,1.381);
        local(0,1.98,0,0,()=>hall(2.822,1.406,1.511,{wall:cream,frame:brick,tone:teal,lights:true,raised:true}));
        box(ink,0,2.097,0,3.603,.129,2.048);
        railing(3.494,1.936,2.16,.294,brick);
      });
      stairs(0,.231,1.065);
      entry(2.538,1.927);
      for(const k of sides){
        const x=k*1.583;
        box(brick,x,1.007,1.541,.086,1.918,.089);
        box(amber,x,1.931,1.541,.175,.088,.167);
        for(let i=0;i<3;i++)lantern(x,1.659-i*.441,1.628);
        urn(x,.073,.456,.566);
      }
    }

    // 市篷按条幅分色，布面向两侧下垂。棚下逐摊陈列食物、布匹和陶器。
    function stall(x,z,tone,goods,back=false){
      local(x,.067,z,back?pi:0,()=>{
        const p=(u,t)=>[u,1.658-.267*Math.abs(t)-.11*Math.sin(pi*Math.abs(t))+.063*u*u,t*.776];
        for(let i=0;i<6;i++){
          const a=-.954+.318*i,b=a+.318;
          for(let j=-3;j<3;j++)
            quad(tone,p(a,j/3),p(b,j/3),p(b,(j+1)/3),p(a,(j+1)/3),i%2?1.16:.882);
          for(const k of sides){
            const l=p(a,k),r=p(b,k);
            const lower=(p,dy)=>[p[0],p[1]-dy,p[2]];
            quad(tone,l,r,lower(r,.172),lower(l,.172));
            quad(cream,lower(l,.093),lower(r,.093),lower(r,.124),lower(l,.124));
          }
        }
        for(const k of sides){
          for(const t of sides)box(wood,k*.848,.693,.677*t,.058,1.392,.057);
          beam(oak,[k*.848,1.694,0],[k*.848,1.362,.753],.042);
        }
        box(wood,0,.251,.311,1.519,.489,.524);
        box(oak,0,.514,.311,1.594,.068,.565);
        panel(tone,0,.282,.58,1.447,.342);
        for(const k of sides)panel(amber,0,.281+k*.133,.585,1.441,.017);
        for(let j=-1;j<=1;j++){
          const x=j*.453;
          if(goods===0)urn(x,.548,.317,.325+.072*(1-j));
          if(goods===1)for(const i of [-1,0,1])
            box([slate,pale,brick,teal,amber][j+i+2],x,.592+i*.072+.071,.333,.391,.071,.441);
          if(goods===2){
            cylinder(oak,x,.588,.33,.414,.098,.42);
            ball([amber,red,0x9b9f55][j+1],x,.707,.334,.347,.227,.337);
          }
        }
        lantern(.749,1.093,.681);
      });
    }
    function bazaar(){
      yard(7,5,0xd3af7f);
      for(const i of [-1,0,1]){
        stall(i*2.126,-1.357,[teal,0x9a543d,0xbb8f4b][i+1],i+1);
        stall(i*2.126,1.361,[0xae7043,blue,0x99615c][i+1],1-i,true);
      }
      for(const k of sides) {
        flag(k*3.252,.065,0,2.561,k>0?teal:brick,-k);
        box(wood,k*3.252,.347,0,.127,.604,.159);
      }
    }
    function academy(){
      yard(7,5);enclosure(7,5,1.763,.488,cream);
      local(0,.068,-1.321,0,()=>hall(4.615,1.276,1.575,{wall:lime,frame:wood,tone:blue,raised:true,bays:5}));
      stairs(0,-.503,1.308);
      for(const k of sides){
        local(k*2.507,.067,.797,-k*pi*.5,()=>hall(2.077,.934,1.191,{wall:lime,tone:blue,roofHeight:.495}));
        desk(k*.857,.446);desk(k*.857,1.149);
      }
      box(rock,0,.152,1.723,.878,.162,.397);
      box(ash,0,.66,1.725,.667,.883,.21);
      box(ink,0,1.113,1.725,.772,.088,.287);
      panel(slate,0,.68,1.837,.542,.639);
      for(const i of [-1,0,1])panel(amber,i*.136,.68,1.843,.034,i===1?.372:.472);
      for(const k of sides)garden(k*1.429,1.793,.791);
    }
    function cart(x,z){
      local(x,.064,z,0,()=>{
        box(wood,0,.421,0,1.131,.119,.911);
        for(const k of sides){
          for(let i=0;i<8;i++){
            const at=j=>[.601*k,.34+.294*Math.cos(j*pi/4),.292*Math.sin(j*pi/4)];
            beam(ink,at(i),at(i+1),.071);
            if(i%2===0)beam(oak,at(i),at(i+4),.045);
          }
          beam(wood,[k*.427,.393,.19],[k*.414,.129,1.141],.059);
          crate(k*.244,.483,-.079,.471);
        }
      });
    }
    function depot(){
      yard(7,5);
      for(const k of sides){
        local(k*1.583,.19,-.969,0,()=>hall(2.315,1.993,1.522,{wall:0xcb9d6a,roofHeight:.726}));
        box(rock,k*1.596,.185,-.379,2.864,.263,3.302);
        for(let i=0;i<10;i++)box(i%2?wood:oak,k*1.596,.359,.217+i*.1,2.853,.084,.095);
        for(let j=0;j<3;j++)crate(k*(.561+.488*j),.401,.688,.476);
        crate(k*.789,.782,.719,.434);
        for(const i of [-1,0,1])beam(oak,[k*2.374+i*.197,.368,1.21],[k*2.374+i*.197,.106,1.927],.191);
      }
      cart(0,1.182);
    }
    function court(){
      yard(7,7);enclosure(7,7,1.779,.844,clay);
      // 丹陛与正堂中轴对齐，侧厢朝向公堂。
      box(rock,0,.285,-1.706,5.829,.439,2.671);
      box(ash,0,.521,-1.706,5.893,.071,2.714);
      local(0,.517,-1.831,0,()=>hall(4.838,1.796,1.954,{frame:brick,tone:0x576560,wall:cream,bays:5,raised:true,lights:true,roofHeight:1.037}));
      plaque(0,2.139,-.677,1.35);
      stairs(0,-.29,1.668,.482);
      for(const k of sides){
        local(k*2.443,.071,1.214,-k*pi*.5,()=>hall(2.143,1.059,1.267,{wall:cream,frame:brick,roofHeight:.554}));
        for(let i=0;i<4;i++)box(ash,k*(1.078+.463*i),.732,-.454,.123,.449,.12);
        box(ash,k*1.794,.871,-.454,1.604,.095,.098);
        flag(k*1.577,.073,.286,2.342,red,-k);
      }
      entry(2.748,2.792);
      box(wood,-1.48,.468,2.521,.676,.784,.564);
      drum(-1.48,1.132,2.536,.722);
      urn(1.494,.066,2.582,.741);
    }
    function inspect(){
      yard(7,7);enclosure(7,7,1.641,1.033,lime);
      local(-1.736,.072,-1.689,0,()=>{
        hall(2.13,1.995,1.529,{frame:ink,wall:lime,raised:true,tone:slate});
        box(ink,0,1.796,0,1.971,.711,1.805);
        local(0,2.106,0,0,()=>hall(1.81,1.578,1.426,{frame:ink,wall:lime,tone:blue,raised:true}));
        railing(2.308,2.036,2.029,.278,ink);
      });
      local(1.402,.067,-1.544,0,()=>hall(2.673,1.864,1.724,{frame:ink,wall:lime,lights:true,roofHeight:.793}));
      stairs(1.402,-.412,1.272);
      local(-2.515,.066,1.597,pi/2,()=>hall(2.178,.91,1.19,{frame:ink,wall:lime,roofHeight:.477}));
      // 照壁与阅卷石案。
      box(ink,0,.138,1.365,2.249,.181,.369);
      box(lime,0,.749,1.365,2.032,1.091,.216);
      panel(slate,0,.764,1.481,1.871,.934);
      panel(lime,0,.764,1.491,1.753,.811);
      cylinder(rock,0,.764,1.532,.68,.069,.68,new T.Vector3(0,0,1));
      for(const k of sides)for(const j of sides)
        beam(ink,[0,.764+j*.229,1.575],[k*.216,.764,1.575],.042);
      roof(1.32,1.365,2.387,.506,.251,slate);
      garden(2.311,1.783,1.123);
      flag(1.161,.069,2.745,2.054,blue,1);
      entry(2.394,2.92,ink);
    }
    function customs(){
      yard(7,5);
      for(let i=0;i<9;i++)box(i%2?ash:0xdfc294,0,.087,(i-4)*.538,1.356,.047,.525);
      for(const k of sides){
        // 关楼两边各留一排验货棚，中间是连续的驮道。
        const x=k*1.133;
        box(clay,x,1.171,-.139,.812,2.278,1.611);
        for(let i=0;i<6;i++)box(i%2?rock:ash,x,.233+i*.303,-.138,.859,.286,1.647);
        for(const j of sides)box(brick,x+k*.256,1.228,-.139+j*.853,.157,2.292,.158);
        flag(k*1.986,.063,-.723,3.536,k>0?blue:red,k);
        local(k*2.496,.078,.817,0,()=>{
          for(const t of sides)for(const i of sides)box(wood,t*.584,.738,i*.519,.113,1.467,.111);
          roof(1.514,0,1.847,1.599,.593,blue);
          box(oak,0,.369,.196,1.189,.162,.624);
          for(const t of sides)box(wood,t*.435,.16,.196,.084,.32,.509);
          crate(-.291,.45,.159,.411);
          urn(.328,.45,.247,.453);
        });
        crate(2.611*k,.069,-1.169,.726);
        crate(2.056*k,.066,-1.787,.466);
      }
      box(wood,0,2.11,-.139,3.164,.471,1.877);
      box(ink,0,2.334,-.139,3.562,.139,2.044);
      plaque(0,2.119,.835,1.139);
      local(0,2.343,-.139,0,()=>hall(2.816,1.359,1.391,{lights:true,frame:brick,raised:true,roofHeight:.789}));
    }
    function fort(){
      yard(9,7,0xc5a77c);
      function rampart(length){
        box(clay,0,.866,0,length,1.616,.448);
        box(rock,0,.222,0,length,.311,.504);
        box(0x916c53,0,1.702,0,length,.121,.503);
        const merlons=Math.ceil(length/.603);
        for(let i=0;i<merlons;i++){
          const x=length*((i+.5)/merlons-.5);
          box(clay,x,1.882,0,.351,.299,.309);
          box(0xb18f6e,x,2.043,0,.384,.037,.327);
        }
      }
      local(0,0,-2.88,0,()=>rampart(7.61));
      for(const k of sides){
        local(k*3.755,0,0,pi*.5,()=>rampart(5.511));
        local(k*2.237,0,2.88,0,()=>rampart(3.028));
        for(const t of sides){
          local(k*3.585,.067,t*2.596,0,()=>{
            box(clay,0,1.063,0,1.222,2.126,1.276);
            box(rock,0,.262,0,1.292,.485,1.304);
            box(ink,0,2.157,0,1.371,.104,1.359);
            for(const a of sides){
              box(ink,a*.617,1.54,0,.033,.374,.124);
              box(ink,0,1.54,a*.641,.124,.374,.033);
              for(const b of sides)box(wood,a*.507,2.618,b*.507,.102,.866,.102);
            }
            hip(3.058,1.544,1.534,.586);
          });
        }
        box(wood,k*.808,.971,2.893,.16,1.803,.621);
        flag(1.473*k,.079,-.152,3.677,brick,k);
        // 双列军帐，帐顶收束在木脊，开口对着中间操场。
        for(const z of [-.628,.983])local(k*2.38,.064,z,-k*pi*.5,()=>{
          for(const t of sides){
            quad(t>0?cream:0xcca778,[0,1.164,-.618],[0,1.164,.618],[.63*t,.031,.688],[.63*t,.031,-.688]);
            quad(pale,[-.629,.032,.683*t],[.629,.032,.683*t],[.034,1.158,.616*t],[-.034,1.158,.616*t]);
            beam(wood,[0,1.151,.632],[.647*t,.035,.716],.05);
          }
          box(wood,0,1.15,0,.052,.07,1.385);
          quad(dark,[-.227,.017,.694],[.227,.017,.694],[.05,.768,.661],[-.05,.768,.661]);
        });
      }
      box(wood,0,1.892,2.882,1.741,.309,.668);
      plaque(0,1.904,3.259,.928);
      local(0,0,2.882,0,()=>hip(2.093,2.403,.993,.461));
      box(rock,0,.316,-1.653,3.925,.524,1.656);
      local(0,.556,-1.673,0,()=>hall(3.172,1.121,1.328,{frame:brick,raised:true,tone:blue,roofHeight:.766}));
      stairs(0,-.749,1.208,.492);
    }

    function geometry(kind,banks,look) {
      vertices=[]; colors=[]; courses=[];
      if (kind==='house' && look?.level>1) residence(look);
      else if (kind==='house' || kind==='shop') dwelling(kind==='shop',look);
      else if (kind==='canal') canal(banks);
      else if (kind==='wall') wall(look);
      else if (kind==='gate') gate(look);
      else if (kind==='farm') farm(look);
      else if (kind==='tree') tree(look);
      else ({ road, bridge,
        well, clinic, school, workshop, watch, granary, post:postHouse, guild,
        bazaar, academy, depot, court, inspect, customs, fort })[kind]();
      if (look?.private) privateSign(kind==='shop');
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
      const b = boundsOf(terrainAt);
      const inCounty = (x,z) => Math.abs(x) <= b.x && Math.abs(z) <= b.z;
      const key = (x,z) => (z + b.z) * b.w + x + b.x;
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
        // 只按外观分批，入住 1 户和 8 户共用一份几何。旧图册无住户字段，沿用旧模型。
        let look,id=kind+banks;
        const useVariants=!!root.countyVariantArt;
        const vOf=()=>Number.isInteger(item.variant)?((item.variant%3)+3)%3:root.countyVariantArt.variantFor(kind,x,z);
        if (kind==='house' && (item.level!=null || item.occupied!=null || item.private)) {
          const level=item.level===3?3:item.level===2?2:1;
          look={level,vacant:item.occupied===0,private:!!item.private};
          id+=':'+level+(look.vacant?':empty':'')+(look.private?':private':'');
          if (useVariants && level===1) { look.variant=vOf(); id+=':v'+look.variant; }
        } else if (kind==='house' && useVariants) {
          look={variant:vOf()};
          id+=':v'+look.variant;
        } else if (kind==='shop' && (item.private || useVariants)) {
          look={};
          if (item.private) { look.private=true; id+=':private'; }
          if (useVariants) { look.variant=vOf(); id+=':v'+look.variant; }
        } else if ((kind==='farm' || kind==='tree') && useVariants) {
          look={variant:vOf()};
          id+=':v'+look.variant;
        } else if (kind==='wall' || kind==='gate') {
          const stage=item.wallStage===1||item.wallStage===2||item.wallStage===3?item.wallStage:0;
          const corner=kind==='wall'&&!!item.corner;
          if (stage || corner) {
            look={wallStage:stage,corner};
            if (stage) id+=':s'+stage;
            if (corner) id+=':c';
          }
        }
        if (!batches.has(id)) batches.set(id,{geo:geometry(kind,banks,look),rows:[],mesh:null});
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
          const elev = terrainAt?.isV3 && terrainAt?.heightAt ? Math.max(0, terrainAt.heightAt(x,z)) : 0;
          pose.matrix.makeRotationY(rotation*Math.PI/2).setPosition(x,elev,z);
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
