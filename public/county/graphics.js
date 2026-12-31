'use strict';
// 共用一幅可缩小过滤的纹样。红通道是灰瓦的明暗，绿通道是夯土晕染。
// course 由屋面的局部参数生成，随翘檐弯曲，转动或平移镜头时不滑移。
function countySurfaces(T,renderer) {
  const size=512, image=new Uint8Array(size*size*4);
  const fract=x=>x-Math.floor(x),sat=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>sat(x)**2*(3-2*sat(x));
  const random=(x,y)=>fract(Math.sin(x*73.716+y*18.13)*43758.537);
  const grid=Float32Array.from({length:65536},(_,i)=>random(i%256,Math.floor(i/256)));
  function noise(x,y,n) {
    const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
    const sample=(i,j)=>grid[(i&(n-1))+256*(j&(n-1))];
    return (sample(a,b)*(1-u)+sample(a+1,b)*u)*(1-v)+(sample(a,b+1)*(1-u)+sample(a+1,b+1)*u)*v;
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/64,y=j/64, at=(j*size+i)*4;
    const fine=noise(x*16,y*16,128)-.5, grain=noise(x*3*8,y*4,256)-.5;
    const spread=noise(x,y,8)*.58+noise(x*2,y*2,16)*.24+noise(x*8,y*8,64)*.13+fine*.05;
    const u=fract(x+grain*.019+fine*.015);
    const v=fract(y+.048*Math.sin(6.283*u)+.032*fine);
    const band=(offset,width)=>smooth(1-Math.abs(u-offset)/width);
    // 筒瓦的左缘留一线浅釉，背面压墨，板瓦之间有搭接和排水凹槽。
    const groove=.39*band(.119,.132)-.43*band(.244,.106)-.23*band(.97,.069);
    const joint=(.34*smooth(1-v/.145)-.37*smooth((v-.902)/.098))*(.35+.65*smooth((u-.2)*16));
    const tint=grid[Math.floor(x)+Math.floor(y)*256]-.5;
    const tile=1+groove+joint+.25*tint+.18*grain+.09*fine+.25*(spread-.48);
    const course=fract(y*3+.16*spread+.031*fine);
    const clay=1.08+.40*(spread-.48)+fine*.085-.16*(1-smooth((spread-.25)*26))
      -.088*smooth(1-course*17)*smooth((spread-.28)*8);
    image[at]=Math.min(255,tile*142);image[at+1]=clay*150;
    image[at+2]=255*sat(spread);image[at+3]=255;
  }
  const paint=new T.DataTexture(image,size,size);
  paint.wrapS=paint.wrapT=T.RepeatWrapping;
  paint.minFilter=T.LinearMipMapLinearFilter;paint.magFilter=T.LinearFilter;
  paint.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  paint.generateMipmaps=true;paint.needsUpdate=true;
  function shade(o){
    if(!o.geometry?.hasAttribute('course')||!o.material.isMeshLambertMaterial||o.material.userData.glazed)return;
    const mat=o.material;
    mat.userData.glazed=true;
    mat.customProgramCacheKey=()=>'hexi-course-1';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.hexiPaint={value:paint};
      shader.vertexShader='attribute vec2 course; varying vec2 tileUV; varying float earthY;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n tileUV=course; earthY=position.y;');
      shader.fragmentShader='uniform sampler2D hexiPaint; varying vec2 tileUV; varying float earthY;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          // 负坐标分段，复用一幅可过滤的水墨纹理。远处逐渐淡去石缝。
          if (tileUV.y < -256.) {
            vec2 p = vec2(tileUV.x,mod(tileUV.y+256.,512.)-256.);
            vec3 pigment = texture2D(hexiPaint,p*vec2(.085,.098)).rgb;
            float stain = texture2D(hexiPaint,p*.021+pigment.bb*.034).b;
            float dry = pigment.b-.48;
            if(tileUV.y < -1792.){
              diffuseColor.rgb *= 1.02 + dry*.19 + (stain-.48)*.16;
            }else if(tileUV.y < -1280.){
              vec2 uv = p*vec2(1.88,2.57) + dry*.086;
              uv.x += .5*mod(floor(uv.y),2.);
              vec2 edge = abs(fract(uv)-.5);
              vec2 tile = floor(uv);
              float seam = smoothstep(.45,.5,max(edge.x,edge.y));
              float tone = texture2D(hexiPaint,tile*.079).b;
              float nearStone = 1.-smoothstep(.06,.31,length(fwidth(p)));
              diffuseColor.rgb *= .99 + dry*.16 + ((tone-.5)*.71-seam*.32)*nearStone;
            }else if(tileUV.y < -768.){
              float current = texture2D(hexiPaint,p*vec2(.54,.058)+dry*.07).b;
              diffuseColor.rgb *= .97 + .31*dry + (stain-.45)*.35;
              diffuseColor.rgb += vec3(.13,.17,.15)*smoothstep(.66,.87,current);
            }else{
              diffuseColor.rgb *= .99 + dry*.19 + (stain-.5)*.26;
              diffuseColor.gb *= .975 + pigment.b*.055;
              float ridge = smoothstep(.38,3.2,earthY+.54*dry);
              float grass = smoothstep(.51,.74,stain + dry*.45)*smoothstep(11.,33.,length(p));
              diffuseColor.rgb *= mix(vec3(1.),vec3(.72,.91,.69),grass);
              diffuseColor.rgb *= mix(vec3(1.),vec3(.67,.74,.82)+.22*dry,ridge);
              diffuseColor.rgb += vec3(.12,.14,.16)*smoothstep(3.5,8.,earthY+1.4*dry);
            }
          } else if(tileUV.y>0.) {
            vec3 brush=texture2D(hexiPaint,tileUV*.125).rgb;
            diffuseColor.rgb *= brush.r*1.80*(.84+.49*smoothstep(1.,7.,tileUV.y));
            diffuseColor.rgb += vec3(.029,.023,.016)*smoothstep(.51,.76,brush.b);
          } else if(tileUV.y<0.) {
            vec3 dust=texture2D(hexiPaint,tileUV*.125).rgb;
            diffuseColor.rgb *= dust.g*1.7;
            diffuseColor.gb *= .85+.15*smoothstep(.25,.46,dust.b);
          }`);
    };
  }
  return shade;
}

// 正交相机下，树冠与树脚可相差数格。只在松开察看时沿视线找最近的实景表面。
// 聚落和自建模型的顶点均约束在各自占地内，命中点可直接查地籍，无需拆分合批。
function countyFrontierPick(T,terrain,camera,settlement,works,u,v){
  if(!terrain.frontier&&!terrain.isV3)return null;
  const ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2(u*2/innerWidth-1,1-v*2/innerHeight),camera);
  const layers=[...settlement.children,...works.children.filter(m=>m.visible)].filter(m=>!m.userData?.ignorePick);
  if(!terrain.isV3){
    const hit=ray.intersectObjects(layers,false)[0];
    if(!hit)return null;
    return {x:Math.round(hit.point.x),z:Math.round(hit.point.z)};
  }
  const hits=ray.intersectObjects(layers,true);
  for(const h of hits){
    const o=h.object;
    if(!o.isMesh||!o.visible||o.isPoints||o.userData?.ignorePick||o.material?.transparent)continue;
    let skip=false;
    for(let p=o.parent;p;p=p.parent){
      if(!p.visible||p.name==='distant_ink_ridges'||p.userData?.ignorePick){skip=true;break;}
    }
    if(skip)continue;
    return {x:Math.round(h.point.x),z:Math.round(h.point.z)};
  }
  return null;
}

// 软件 WebGL 逐顶点处理成本高。将大批次的静态屋瓦、地面和树叶按格分区，
// 只改索引，保留原顶点、绘制顺序与材质。镜头跨过分区边缘时才重传可见索引。
function countyVisibleTiles(T,roots){
  const clips=[],clip=new T.Frustum(),matrix=new T.Matrix4(),v=new T.Vector3();
  for(const root of roots)root.traverse(obj=>{
    if(obj.isInstancedMesh||(!obj.isMesh&&!obj.isPoints)||obj.material.transparent)return;
    const geo=obj.geometry,pos=geo.attributes.position;
    if(pos.count<6000||pos.usage!==T.StaticDrawUsage)return;
    const stride=obj.isPoints?1:3;
    const all=geo.index?.array||Uint32Array.from({length:pos.count},(_,i)=>i);
    const cells=new Map(),spans=[];
    for(let i=0;i<all.length;i+=stride){
      v.fromBufferAttribute(pos,all[i]);
      const key=Math.floor(v.x/10)*1000+Math.floor(v.z/10);
      if(!cells.has(key))cells.set(key,{bounds:new T.Box3()});
      const cell=cells.get(key);
      for(let k=i;k<i+stride;k++)cell.bounds.expandByPoint(v.fromBufferAttribute(pos,all[k]));
      if(spans.at(-1)?.cell===cell)spans.at(-1).end+=stride;
      else spans.push({cell,start:i,end:i+stride});
    }
    const visible=new T.BufferAttribute(new all.constructor(all.length),1).setUsage(T.DynamicDrawUsage);
    geo.setIndex(visible);
    obj.updateWorldMatrix(true,false);
    for(const c of cells.values()){
      c.bounds.applyMatrix4(obj.matrixWorld);
      if(obj.isPoints)c.bounds.expandByScalar(2);
    }
    clips.push(shadow=>{
      let changed=false;
      for(const cell of cells.values()){
        const show=shadow&&obj.castShadow||clip.intersectsBox(cell.bounds);
        if(show!==cell.show){changed=true;cell.show=show}
      }
      if(!changed)return;
      let at=0;
      for(const {cell,start,end} of spans)if(cell.show){
        visible.array.set(all.subarray(start,end),at);at+=end-start;
      }
      geo.setDrawRange(0,at);
      visible.needsUpdate=true;
    });
  });
  return (camera,shadow)=>{
    camera.updateMatrixWorld();
    clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const c of clips)c(shadow);
  };
}

// M1 全县新图基础立体场景：分层台地与崖壁 + 河渠池塘 + 道路田牧桥 + E2 淡墨地标剪影。
function makeCountyBase3D(T,group,layout){
  const {halfX:bx,halfZ:bz}=layout.bounds;
  const pal=layout.biome.palette;
  const cTmp=new T.Color(),upAxis=new T.Vector3(0,1,0);
  const toRgb=(hex,gain=1)=>{cTmp.set(hex).multiplyScalar(gain);return [cTmp.r,cTmp.g,cTmp.b]};
  function makeBuf(){
    const pos=[],col=[];
    const quad=(a,b,c,d,rgb)=>{
      pos.push(...a,...b,...c,...a,...c,...d);
      col.push(...rgb,...rgb,...rgb,...rgb,...rgb,...rgb);
    };
    const tri=(a,b,c,rgb)=>{
      pos.push(...a,...b,...c);
      col.push(...rgb,...rgb,...rgb);
    };
    const top=(x0,z0,x1,z1,y,rgb)=>{
      if(x1<=x0||z1<=z0)return;
      quad([x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0],rgb);
    };
    const finish=(castShadow=false,receiveShadow=true,ignorePick=false)=>{
      if(!pos.length)return null;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
      geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
      mesh.castShadow=castShadow;
      mesh.receiveShadow=receiveShadow;
      if(ignorePick)mesh.userData.ignorePick=true;
      group.add(mesh);
      return mesh;
    };
    return {quad,tri,top,finish};
  }
  const gw=bx*2+1,gd=bz*2+1;
  const tiers=new Uint8Array(gw*gd),heights=new Float32Array(gw*gd);
  const idx=(x,z)=>(z+bz)*gw+(x+bx);
  const inB=(x,z)=>x>=-bx&&x<=bx&&z>=-bz&&z<=bz;
  for(let z=-bz;z<=bz;z++){
    for(let x=-bx;x<=bx;x++){
      const i=idx(x,z);
      const t=layout.tierAt(x,z);
      tiers[i]=t;
      heights[i]=t>=4?Math.round(layout.heightAt(x,z)*10)/10:t===0?-0.18:t===3?0.32:0;
    }
  }
  const ground=makeBuf(),cliff=makeBuf(),water=makeBuf(),flat=makeBuf(),apron=makeBuf();
  const tRgb=[toRgb(pal.bank,0.84),toRgb(pal.low),toRgb(pal.base),toRgb(pal.high),toRgb(pal.cliff,1.06)];
  const skirtBankN=toRgb(pal.bank,0.74),skirtBankS=toRgb(pal.bank,0.88),skirtBankE=toRgb(pal.bank,0.95),skirtBankW=toRgb(pal.bank,0.80);
  const skirtCliffN=toRgb(pal.cliff,0.72),skirtCliffS=toRgb(pal.cliff,0.90),skirtCliffE=toRgb(pal.cliff,0.96),skirtCliffW=toRgb(pal.cliff,0.78);
  const waterRgb=toRgb(pal.water,1.0);
  const bankRgb=toRgb(pal.bank,0.98);
  const roadRgb=toRgb(0xd8b888,1.0);
  const pastureRgb=toRgb(pal.grass,1.12);
  const fieldTones=[toRgb(0xa4ac68),toRgb(0xb6b26a),toRgb(0x97a466)];
  const furrowRgb=toRgb(0x7c8050,0.92);
  const plankRgb=toRgb(0x9c6e46,1.0);
  const curbRgb=toRgb(0x73503b,1.0);

  // 分层地形顶面按行游程合批，仅在相邻高差处生成垂直护坡。
  for(let z=-bz;z<=bz;z++){
    let x=-bx;
    while(x<=bx){
      const i=idx(x,z),t=tiers[i],h=heights[i];
      let xEnd=x;
      while(xEnd+1<=bx){
        const ni=idx(xEnd+1,z);
        if(tiers[ni]!==t||heights[ni]!==h)break;
        xEnd++;
      }
      const x0=x-0.5,x1=xEnd+0.5,z0=z-0.5,z1=z+0.5;
      const target=t>=4?cliff:ground;
      target.top(x0,z0,x1,z1,h,tRgb[t]||tRgb[2]);
      if(t===0)water.top(x0,z0,x1,z1,-0.06,waterRgb);
      x=xEnd+1;
    }
    for(let x2=-bx;x2<=bx;x2++){
      const i=idx(x2,z),t=tiers[i],h=heights[i];
      const hAt=(nx,nz)=>inB(nx,nz)?heights[idx(nx,nz)]:0;
      const target=t>=4?cliff:ground;
      const x0=x2-0.5,x1=x2+0.5,z0=z-0.5,z1=z+0.5;
      const hn=hAt(x2,z-1),hs=hAt(x2,z+1),he=hAt(x2+1,z),hw=hAt(x2-1,z);
      if(h>hs)target.quad([x0,h,z1],[x0,hs,z1],[x1,hs,z1],[x1,h,z1],t>=4?skirtCliffS:skirtBankS);
      if(h>hn)target.quad([x1,h,z0],[x1,hn,z0],[x0,hn,z0],[x0,h,z0],t>=4?skirtCliffN:skirtBankN);
      if(h>he)target.quad([x1,h,z1],[x1,he,z1],[x1,he,z0],[x1,h,z0],t>=4?skirtCliffE:skirtBankE);
      if(h>hw)target.quad([x0,h,z0],[x0,hw,z0],[x0,hw,z1],[x0,h,z1],t>=4?skirtCliffW:skirtBankW);
    }
  }
  // 县界外宣纸底衬，避免旋转拉远时边缘露底。
  const pad=140,ex=bx+0.5,ez=bz+0.5,apRgb=toRgb(pal.base,0.98);
  apron.top(-ex-pad,-ez-pad,ex+pad,-ez,-0.005,apRgb);
  apron.top(-ex-pad,ez,ex+pad,ez+pad,-0.005,apRgb);
  apron.top(-ex-pad,-ez,-ex,ez,-0.005,apRgb);
  apron.top(ex,-ez,ex+pad,ez,-0.005,apRgb);

  // 地物实例化批次，全部按 heightAt 落于台地或山巅。
  const boxGeo=new T.BoxGeometry(1,1,1);
  const cylGeo=new T.CylinderGeometry(0.5,0.5,1,8);
  const hipGeo=new T.ConeGeometry(0.71,1,4);
  hipGeo.rotateY(Math.PI/4);
  const coneGeo=new T.ConeGeometry(0.5,1,8);
  const orbGeo=new T.IcosahedronGeometry(0.5,0);
  const batches=new Map([[boxGeo,[]],[cylGeo,[]],[hipGeo,[]],[coneGeo,[]],[orbGeo,[]]]);
  const pose=new T.Object3D();
  const qRot=new T.Quaternion();
  function put(geo,hex,px,py,pz,sx,sy,sz,rotY=0,rotX=0,rotZ=0){
    pose.position.set(px,py,pz);
    pose.rotation.set(rotX,rotY,rotZ,'YXZ');
    pose.scale.set(sx,sy,sz);
    pose.updateMatrix();
    batches.get(geo).push([pose.matrix.clone(),hex]);
  }
  function putBeam(hex,ax,ay,az,bx2,by2,bz2,thick){
    const d=new T.Vector3(bx2-ax,by2-ay,bz2-az);
    const len=d.length();
    if(len<0.01)return;
    qRot.setFromUnitVectors(upAxis,d.normalize());
    pose.position.set(ax+(bx2-ax)*0.5,ay+(by2-ay)*0.5,az+(bz2-az)*0.5);
    pose.quaternion.copy(qRot);
    pose.scale.set(thick,len,thick);
    pose.updateMatrix();
    batches.get(cylGeo).push([pose.matrix.clone(),hex]);
  }
  const treeHex=new T.Color(pal.tree).getHex();
  const cliffHex=new T.Color(pal.cliff).getHex();
  const bankHex=new T.Color(pal.bank).getHex();
  const ink=0x483a32,wood=0x785038,clay=0xd2a472,pale=0xe6c89d,slate=0x565d65,jade=0x4b6a64,red=0x9c3a27,thatch=0xbc9150,stone=0xa6947c;

  function addPond(cx,cz,rx,rz,y,buf,rgb,segs=16){
    const pts=[];
    for(let i=0;i<segs;i++){
      const a=i*Math.PI*2/segs;
      pts.push([cx+Math.cos(a)*rx,y,cz+Math.sin(a)*rz]);
    }
    for(let i=1;i<segs-1;i++){
      buf.tri(pts[0],pts[i+1],pts[i],rgb);
    }
  }

  for(let mi=0;mi<layout.marks.length;mi++){
    const m=layout.marks[mi];
    const {kind,x,z,w,d,label=''}=m;
    if(kind==='river')continue;
    const rawH=layout.heightAt(x,z);
    const y=Math.max(0,rawH);
    const rot=(m.rotation||0)*Math.PI/2;
    const swap=(m.rotation||0)%2===1;
    const lw=swap?d:w,ld=swap?w:d;
    let hs=Math.imul(Math.round(x*2)+173,77329)^Math.imul(Math.round(z*2)+97,193939);
    const rng=()=>((hs=(Math.imul(hs,1664525)+1013904223)>>>0)/4294967296);

    if(kind==='canal'){
      flat.top(x-0.5,z-0.5,x+0.5,z+0.5,y+0.014,bankRgb);
      water.top(x-0.44,z-0.44,x+0.44,z+0.44,y+0.028,waterRgb);
      continue;
    }
    if(kind==='pond'){
      addPond(x,z,w*0.48,d*0.48,y+0.016,flat,bankRgb,14);
      addPond(x,z,w*0.40,d*0.40,y+0.028,water,waterRgb,14);
      continue;
    }
    if(kind==='road'){
      flat.top(x-w*0.5-0.015,z-d*0.5-0.015,x+w*0.5+0.015,z+d*0.5+0.015,y+0.022,roadRgb);
      continue;
    }
    if(kind==='field'){
      const ft=fieldTones[(m.fieldId||mi)%fieldTones.length];
      flat.top(x-w*0.5,z-d*0.5,x+w*0.5,z+d*0.5,y+0.02,ft);
      for(let fz=-d*0.5+0.6;fz<d*0.5-0.3;fz+=0.85){
        flat.top(x-w*0.46,z+fz-0.08,x+w*0.46,z+fz+0.08,y+0.026,furrowRgb);
      }
      continue;
    }
    if(kind==='pasture'){
      flat.top(x-w*0.5,z-d*0.5,x+w*0.5,z+d*0.5,y+0.018,pastureRgb);
      for(const sx of [-1,1])for(const sz of [-1,1]){
        put(cylGeo,wood,x+sx*(w*0.47),y+0.26,z+sz*(d*0.47),0.12,0.52,0.12);
      }
      continue;
    }
    if(kind==='bridge'){
      const by=Math.max(0,y)+0.08;
      flat.top(x-w*0.5,z-d*0.5,x+w*0.5,z+d*0.5,by,plankRgb);
      const horiz=w>d||(w===d&&swap);
      if(horiz){
        for(const sz of [-1,1]){
          const rz=z+sz*(d*0.5-0.12);
          put(boxGeo,curbRgb,x,by+0.22,rz,w,0.09,0.09);
          for(let px=-w*0.5+0.4;px<=w*0.5-0.3;px+=Math.max(1,w/Math.max(1,Math.round(w/1.6)))){
            put(boxGeo,ink,x+px,by+0.14,rz,0.11,0.34,0.11);
          }
        }
      }else{
        for(const sx of [-1,1]){
          const rx=x+sx*(w*0.5-0.12);
          put(boxGeo,curbRgb,rx,by+0.22,z,0.09,0.09,d);
          for(let pz=-d*0.5+0.4;pz<=d*0.5-0.3;pz+=Math.max(1,d/Math.max(1,Math.round(d/1.6)))){
            put(boxGeo,ink,rx,by+0.14,z+pz,0.11,0.34,0.11);
          }
        }
      }
      continue;
    }

    const lp=(u,v)=>{const c=Math.cos(rot),s=Math.sin(rot);return [x+u*c+v*s,z+v*c-u*s]};
    if(kind==='tree'){
      const h=1.8+rng()*0.9;
      put(cylGeo,wood,x,y+h*0.36,z,0.16,h*0.72,0.16);
      cTmp.setHex(treeHex).offsetHSL((rng()-0.5)*0.04,(rng()-0.5)*0.06,(rng()-0.5)*0.08);
      const c1=cTmp.getHex();
      cTmp.offsetHSL(0.01,0,0.05);
      const c2=cTmp.getHex();
      put(orbGeo,c1,x,y+h*0.86,z,1.15+rng()*0.3,0.95+rng()*0.25,1.1+rng()*0.3,rng()*3);
      put(orbGeo,c2,x+(rng()-0.5)*0.45,y+h*1.08,z+(rng()-0.5)*0.45,0.72,0.68,0.72,rng()*3);
      continue;
    }
    if(kind==='rock'||kind==='cliff'){
      const n=kind==='cliff'?2:Math.min(4,Math.max(2,Math.round(w*0.9)));
      const rad=kind==='cliff'?Math.max(w,d)*0.55:Math.min(w,d)*0.42;
      for(let i=0;i<n;i++){
        const ox=(rng()-0.5)*w*0.45,oz=(rng()-0.5)*d*0.45,s=rad*(0.7+rng()*0.55);
        put(orbGeo,i%2?cliffHex:stone,x+ox,y+s*(kind==='cliff'?0.55:0.32),z+oz,s*1.2,s*(kind==='cliff'?1.1:0.65),s,rng()*3);
      }
      continue;
    }
    if(kind==='hill'){
      put(orbGeo,cliffHex,x,y+0.25,z,w*0.95,Math.max(1.2,Math.min(w,d)*0.48),d*0.95,rng()*3);
      continue;
    }
    if(kind==='ruin'){
      put(boxGeo,clay,x-0.65,y+0.48,z-0.55,0.95,0.96,0.34,rot);
      put(boxGeo,clay,x+0.55,y+0.34,z-0.55,0.85,0.68,0.34,rot);
      put(boxGeo,bankHex,x-0.75,y+0.38,z+0.25,0.32,0.76,0.85,rot);
      putBeam(wood,x-0.9,y+0.88,z-0.5,x+0.6,y+0.12,z+0.65,0.13);
      put(orbGeo,stone,x+0.45,y+0.16,z+0.48,0.55,0.32,0.45,rng()*3);
      continue;
    }
    if(kind==='tent'){
      put(cylGeo,pale,x,y+0.52,z,2.05,1.04,2.05);
      put(coneGeo,clay,x,y+1.45,z,2.28,0.92,2.28);
      put(orbGeo,red,x,y+1.94,z,0.2,0.22,0.2);
      continue;
    }
    if(kind==='well'){
      put(cylGeo,stone,x,y+0.34,z,1.65,0.68,1.65);
      put(cylGeo,0x4e7e7a,x,y+0.69,z,1.12,0.06,1.12);
      for(const s of [-0.88,0.88])put(boxGeo,wood,x+s,y+0.86,z,0.13,1.72,0.13);
      put(boxGeo,ink,x,y+1.66,z,2.15,0.14,0.14);
      continue;
    }
    if(kind==='stall'){
      for(const sx of [-0.95,0.95])for(const sz of [-0.65,0.65]){
        const [px,pz]=lp(sx,sz);
        put(boxGeo,wood,px,y+0.78,pz,0.1,1.56,0.1,rot);
      }
      const [ax,az]=lp(0,0.28);
      put(boxGeo,wood,ax,y+0.34,az,1.88,0.68,0.62,rot);
      put(boxGeo,jade,x,y+1.54,z,2.42,0.14,1.85,rot,0.12);
      continue;
    }
    if(kind==='hut'){
      put(boxGeo,stone,x,y+0.11,z,2.2,0.22,1.65,rot);
      put(boxGeo,clay,x,y+0.82,z,2.05,1.22,1.48,rot);
      put(hipGeo,thatch,x,y+1.78,z,2.55,0.88,1.98,rot);
      continue;
    }
    if(kind==='house'){
      put(boxGeo,stone,x,y+0.12,z,2.35,0.24,1.85,rot);
      put(boxGeo,pale,x,y+0.92,z,2.18,1.38,1.65,rot);
      put(hipGeo,slate,x,y+1.98,z,2.68,0.92,2.18,rot);
      continue;
    }
    if(kind==='shop'||kind==='inn'||kind==='store'||kind==='camp'){
      const two=kind==='inn';
      const bh=two?2.55:1.58;
      put(boxGeo,stone,x,y+0.14,z,lw*0.92,0.28,ld*0.86,rot);
      put(boxGeo,kind==='camp'?clay:pale,x,y+0.28+bh*0.5,z,lw*0.86,bh,ld*0.72,rot);
      if(two)put(boxGeo,wood,x,y+1.52,z,lw*0.92,0.18,ld*0.82,rot);
      put(hipGeo,kind==='camp'?0x4f646b:slate,x,y+0.28+bh+0.52,z,lw*1.04,1.15,ld*0.96,rot);
      if(kind==='shop'||kind==='inn'){
        const [fx,fz]=lp(0,ld*0.42);
        put(boxGeo,kind==='inn'?red:jade,fx,y+1.18,fz,lw*0.78,0.12,0.75,rot,0.24);
      }
      if(kind==='camp'){
        const [fx,fz]=lp(lw*0.38,ld*0.35);
        put(cylGeo,ink,fx,y+1.75,fz,0.08,3.5,0.08);
        put(boxGeo,red,fx+0.35,y+3.05,fz,0.72,0.44,0.06);
      }
      continue;
    }
    if(kind==='yamen'){
      if(label==='里正草堂'||w<4){
        put(boxGeo,stone,x,y+0.12,z,2.6,0.24,1.8,rot);
        put(boxGeo,pale,x,y+0.92,z,2.4,1.38,1.62,rot);
        put(hipGeo,thatch,x,y+1.98,z,2.95,0.92,2.15,rot);
      }else{
        put(boxGeo,stone,x,y+0.18,z,4.55,0.36,2.55,rot);
        put(boxGeo,0xe8c494,x,y+1.18,z,4.05,1.68,2.05,rot);
        put(boxGeo,red,x,y+1.18,z,4.12,1.52,0.18,rot);
        put(hipGeo,slate,x,y+2.58,z,4.78,1.26,2.65,rot);
        const [fx,fz]=lp(-2.05,1.05);
        put(cylGeo,ink,fx,y+1.65,fz,0.09,3.3,0.09);
        put(boxGeo,red,fx+0.38,y+2.86,fz,0.75,0.46,0.06);
      }
      continue;
    }
    if(kind==='temple'){
      put(boxGeo,stone,x,y+0.18,z,2.8,0.36,2.4,rot);
      put(boxGeo,red,x,y+1.15,z,2.25,1.62,1.9,rot);
      put(hipGeo,jade,x,y+2.42,z,2.88,1.02,2.48,rot);
      const [px,pz]=lp(0.95,-0.85);
      for(let tier=0;tier<3;tier++){
        const ty=y+tier*0.95;
        put(boxGeo,pale,px,ty+0.48,pz,0.92-tier*0.18,0.85,0.92-tier*0.18);
        put(hipGeo,jade,px,ty+1.02,pz,1.25-tier*0.22,0.38,1.25-tier*0.22);
      }
      continue;
    }
    if(kind==='mill'){
      put(boxGeo,stone,x,y+0.16,z,2.45,0.32,2.25,rot);
      put(boxGeo,clay,x,y+1.05,z,2.15,1.48,1.88,rot);
      put(hipGeo,slate,x,y+2.18,z,2.65,0.92,2.32,rot);
      const [wx,wz]=lp(0,1.22);
      put(cylGeo,wood,wx,y+0.92,wz,1.72,0.28,1.72,0,0,Math.PI/2);
      put(cylGeo,ink,wx,y+0.92,wz,1.1,0.32,1.1,0,0,Math.PI/2);
      continue;
    }
    if(kind==='beacon'){
      put(boxGeo,stone,x,y+0.25,z,2.35,0.5,2.35);
      put(boxGeo,0xbe9567,x,y+1.65,z,1.82,2.35,1.82);
      put(boxGeo,0x8c775f,x,y+2.96,z,2.08,0.28,2.08);
      for(const sx of [-0.72,0.72])for(const sz of [-0.72,0.72]){
        put(boxGeo,clay,x+sx,y+3.28,z+sz,0.44,0.36,0.44);
      }
      put(cylGeo,ink,x,y+3.2,z,0.58,0.26,0.58);
      put(orbGeo,0xd85d2e,x,y+3.46,z,0.36,0.42,0.36);
      put(cylGeo,ink,x+0.78,y+3.95,z,0.07,1.8,0.07);
      put(boxGeo,red,x+1.12,y+4.45,z,0.68,0.38,0.06);
      continue;
    }
    if(kind==='wall'){
      put(boxGeo,stone,x,y+0.14,z,w,0.28,d);
      put(boxGeo,clay,x,y+1.12,z,w,1.98,d);
      const alongX=w>=d;
      const len=alongX?w:d,cnt=Math.max(1,Math.round(len/1.15));
      for(let i=0;i<cnt;i++){
        const off=(i+0.5-cnt/2)*(len/cnt);
        if(alongX)put(boxGeo,pale,x+off,y+2.28,z,Math.min(0.68,len/cnt*0.62),0.36,Math.min(0.75,d*0.72));
        else put(boxGeo,pale,x,y+2.28,z+off,Math.min(0.75,w*0.72),0.36,Math.min(0.68,len/cnt*0.62));
      }
      continue;
    }
    if(kind==='gate'){
      const alongX=w>=d;
      for(const s of [-1.95,1.95]){
        const px=alongX?x+s:x,pz=alongX?z:z+s;
        put(boxGeo,stone,px,y+0.18,pz,alongX?1.08:w,0.36,alongX?d:1.08);
        put(boxGeo,clay,px,y+1.32,pz,alongX?0.98:w*0.95,2.24,alongX?d*0.95:0.98);
      }
      put(boxGeo,clay,x,y+2.36,z,w,0.44,d);
      put(boxGeo,0xd4a472,x,y+3.28,z,alongX?3.8:0.86,1.38,alongX?0.86:3.8);
      put(hipGeo,slate,x,y+4.46,z,alongX?4.8:1.55,1.02,alongX?1.55:4.8);
      put(cylGeo,ink,x+(alongX?2.1:0),y+3.5,z+(alongX?0:2.1),0.08,1.9,0.08);
      put(boxGeo,red,x+(alongX?2.42:0),y+4.05,z+(alongX?0:2.42),alongX?0.65:0.06,0.42,alongX?0.06:0.65);
    }
  }

  ground.finish(false,true,false);
  cliff.finish(true,true,false);
  water.finish(false,true,false);
  flat.finish(false,true,false);
  apron.finish(false,true,true);

  const mat=new T.MeshLambertMaterial();
  for(const [geo,rows] of batches){
    if(!rows.length)continue;
    const mesh=new T.InstancedMesh(geo,mat,rows.length);
    for(let i=0;i<rows.length;i++){
      mesh.setMatrixAt(i,rows[i][0]);
      mesh.setColorAt(i,cTmp.setHex(rows[i][1]));
    }
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
}

// 在一套世界坐标中装配城、郊、行旅。底图登记不依赖浏览器的立体渲染能力。
function countyGraphics(canvas,terrain,cam) {
  const T=THREE, scene=new T.Scene();
  const land=new T.Group(), town=new T.Group(), works=new T.Group(), street=new T.Group();
  scene.add(land,town,works,street);
  const wild=makeCountyLand(T,land,terrain.mark);
  terrain.captureLand();
  const city=makeCountyTown(T,town,terrain.mark);
  const life=countyStreet(T,street);
  const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'}) ||
    canvas.getContext('webgl',{alpha:false,antialias:false});
  if(!context)return countyIllustration(canvas,terrain,cam);
  const renderer=new T.WebGLRenderer({canvas,context});
  const shade=countySurfaces(T,renderer);
  town.traverse(shade);land.traverse(shade);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,800);
  const sun=new T.DirectionalLight(0xfff0db,2.24);
  sun.position.set(62,96,54);
  const hemi=new T.HemisphereLight(0xfffbff,0xe3bc97,2.13);
  scene.add(sun,hemi);
  scene.background=new T.Color(0xf1d8ae);
  const rendererName=context.getExtension('WEBGL_debug_renderer_info');
  const low=rendererName && /SwiftShader|llvmpipe|Software/i.test(context.getParameter(rendererName.UNMASKED_RENDERER_WEBGL));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=low?T.PCFShadowMap:T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  sun.castShadow=true;
  const shadowSize=Math.min(low?2048:4096,renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(shadowSize,shadowSize);
  Object.assign(sun.shadow.camera,{left:-76,right:76,top:76,bottom:-76,near:1,far:228});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00016;
  sun.shadow.normalBias=.028;
  for(const group of [town,land])group.traverse(o=>{
    if(!o.isMesh || !o.material.isMeshLambertMaterial)return;
    o.receiveShadow=true;
    o.castShadow=o.geometry.type!=='PlaneGeometry' && o.geometry.type!=='CircleGeometry';
  });
  // 软件渲染时只提交当前画面附近的木构与树木。静态实例按区域重组，
  // 细小瓦当与栏杆排到每个批次末尾，拖动时减少提交，停下即恢复。
  const groups=[];
  const clip=low&&renderer.capabilities.isWebGL2?countyVisibleTiles(T,[town,land]):null;
  if(low) {
    const meshes=[];
    for(const root of [town,land])root.traverse(obj=>{
      if(obj.isInstancedMesh&&obj.count>300&&obj.instanceMatrix.usage===T.StaticDrawUsage)meshes.push(obj);
    });
    const m=new T.Matrix4(),c=new T.Color(),s=new T.Vector3();
    for(const mesh of meshes){
      const blocks=new Map();
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,m);s.setFromMatrixScale(m);
        const id=Math.floor(m.elements[12]/10)+Math.floor(m.elements[14]/10)*100;
        if(!blocks.has(id))blocks.set(id,[[],[]]);
        const small=Math.min(s.x,s.y,s.z)<.105 && s.x*s.y*s.z<.075;
        blocks.get(id)[Number(small)].push(i);
      }
      for(const [main,details] of blocks.values()){
        const ids=main.concat(details);
        const block=new T.InstancedMesh(mesh.geometry,mesh.material,ids.length);
        ids.forEach((id,index)=>{
          mesh.getMatrixAt(id,m);block.setMatrixAt(index,m);
          if(mesh.instanceColor){mesh.getColorAt(id,c);block.setColorAt(index,c)}
        });
        block.castShadow=mesh.castShadow;block.receiveShadow=mesh.receiveShadow;
        block.computeBoundingSphere();
        mesh.parent.add(block);
        groups.push({block,fine:ids.length,rough:main.length});
      }
      mesh.removeFromParent();mesh.dispose();
    }
  }
  const built=CountyBuild.renderer(T,works,terrain.kind);
  const preview=new T.Group();
  scene.add(preview);
  const ghost=CountyBuild.renderer(T,preview,terrain.kind);
  const previewInk=new T.MeshLambertMaterial({transparent:true,opacity:.54,depthWrite:false,color:0x539990,side:T.DoubleSide});
  let lastPreview='';
  const settlement=new T.Group(),travellers=new T.Group(),scaffolds=new T.Group();
  scene.add(settlement,travellers,scaffolds);
  const docEl=typeof document!=='undefined'?document.documentElement:null;
  let revision=0,walk,countyArt=null,lastCountyKey='',lastClearedKey='',lastArtEnv='';
  let scaffoldCtrl=null,lastScaffoldKey='',hasLifeEntities=false;
  const TOD_PRESETS={
    day:{sun:0xfff0db,sunI:2.24,hemiSky:0xfffbff,hemiGnd:0xe3bc97,hemiI:2.13,bg:0xf1d8ae,mode:0,mix:0},
    dusk:{sun:0xffbc78,sunI:1.65,hemiSky:0xffe0c4,hemiGnd:0xb87f5a,hemiI:1.48,bg:0xdcb084,mode:1,mix:1},
    night:{sun:0xb3c8ec,sunI:1.04,hemiSky:0x859bc0,hemiGnd:0x655e69,hemiI:1.16,bg:0x3e516a,mode:2,mix:1}
  };
  const lightState={
    sunC:new T.Color(0xfff0db),hemiSky:new T.Color(0xfffbff),hemiGnd:new T.Color(0xe3bc97),bg:new T.Color(0xf1d8ae),
    sunI:2.24,hemiI:2.13,mix:0,mode:0,tod:'day',lastT:null
  };
  const tmpC=new T.Color();
  function readEnv(season='',env){
    const rawTod=env?.tod||docEl?.dataset?.tod||'day';
    const tod=rawTod==='dusk'||rawTod==='night'?rawTod:'day';
    const weather=env?.weather||docEl?.dataset?.weather||'clear';
    const still=env?.still!==undefined?!!env.still:!!docEl?.hasAttribute?.('data-still');
    return {tod,weather,still,season:env?.season??season};
  }
  function disposeCountyArt(){
    if(!countyArt)return;
    settlement.remove(countyArt.group);
    countyArt.dispose();
    countyArt=null;
    lastCountyKey='';
    lastClearedKey='';
    lastArtEnv='';
  }
  function disposeScaffolds(){
    if(!scaffoldCtrl)return;
    scaffolds.remove(scaffoldCtrl.group);
    scaffoldCtrl.dispose();
    scaffoldCtrl=null;
    lastScaffoldKey='';
  }
  function refreshTown(meta){
    const isV3=!!(terrain.isV3&&terrain.countyMap);
    const clearedList=isV3?(Array.isArray(meta?.cleared)?meta.cleared:(Array.isArray(terrain.countyMap?.cleared)?terrain.countyMap.cleared:[])):[];
    const clearedKey=isV3?clearedList.join(','):'';
    const cfg=isV3?(terrain.countyMap.config||{}):null;
    const nextCountyKey=isV3?[cfg.biome||'',cfg.size||'',cfg.seed||0,cfg.walled?1:0,cfg.ink?1:0,meta?.stages?.join('')||'',meta?.growthStage||0].join('/'):'';
    if(isV3&&countyArt&&nextCountyKey===lastCountyKey&&typeof globalThis.makeCountyArt==='function'){
      if(clearedKey!==lastClearedKey){
        countyArt.rebuildCleared(clearedList);
        lastClearedKey=clearedKey;
      }
      if(terrain.revision!==revision){
        revision=terrain.revision;
        lastPreview='';
        preview.visible=false;
      }
      return;
    }
    if(!isV3&&terrain.revision===revision)return;
    revision=terrain.revision;
    disposeCountyArt();
    const geometries=new Set(),materials=new Set();
    settlement.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      if(o.geometry)geometries.add(o.geometry);
      if(o.material)materials.add(o.material);
    });
    settlement.clear();
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
    if(!isV3){hasLifeEntities=false;}
    land.visible=!terrain.isV3;
    town.visible=!terrain.frontier&&!terrain.isV3;
    const span=isV3?Math.max(76,(terrain.bounds?.halfX??68)+12,(terrain.bounds?.halfZ??55)+16):76;
    Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,far:isV3?Math.max(228,Math.ceil(span*2.5)):228});
    sun.shadow.camera.updateProjectionMatrix();
    if(isV3){
      if(typeof globalThis.makeCountyArt==='function'){
        const env=readEnv();
        const artSeason=env.season||'autumn';
        let layout=terrain.baseCountyMap||terrain.countyMap;
        if(layout.config.ink)layout={...layout,growthStage:meta?.growthStage||0};
        if(meta?.stages?.length){
          let wallIndex=0;
          layout={...layout,marks:layout.marks.map(m=>m.kind==='wall'||m.kind==='gate'?{...m,stage:meta.stages[wallIndex++]}:m)};
        }
        countyArt=globalThis.makeCountyArt(T,layout,{
          shade,cleared:clearedList,tod:env.tod,weather:env.weather,season:artSeason
        });
        countyArt.group.traverse(shade);
        settlement.add(countyArt.group);
        lastCountyKey=nextCountyKey;
        lastClearedKey=clearedKey;
        lastArtEnv=env.tod+'/'+env.weather+'/'+artSeason;
      }else{
        makeCountyBase3D(T,settlement,terrain.countyMap);
      }
    }else if(terrain.frontier){
      walk??=countyStreet(T,travellers,true);
      makeFrontierArt(T,settlement,terrain.parts);
      settlement.traverse(shade);
    }
    lastPreview='';
    preview.visible=false;
  }
  function sync(items,meta) {
    refreshTown(meta);
    built.sync(items);works.traverse(shade);
    const hAt=terrain.isV3&&terrain.countyMap?.heightAt?((x,z)=>Math.max(0,terrain.countyMap.heightAt(x,z))):()=>0;
    const scList=Array.isArray(meta?.scaffolds)?meta.scaffolds:[];
    const scKey=scList.length?terrain.revision+'/'+JSON.stringify(scList):'';
    if(scKey!==lastScaffoldKey){
      if(!scList.length||!globalThis.countyVariantArt?.makeScaffoldGroup){
        disposeScaffolds();
      }else{
        lastScaffoldKey=scKey;
        const elevated=scList.map(s=>({...s,y:Number.isFinite(s.y)?s.y:hAt(Number(s.x)||0,Number(s.z)||0)}));
        if(!scaffoldCtrl){
          scaffoldCtrl=globalThis.countyVariantArt.makeScaffoldGroup(T,elevated);
          scaffolds.add(scaffoldCtrl.group);
        }else{
          scaffoldCtrl.sync(elevated);
        }
      }
    }
    const isV3=terrain.isV3;
    if(meta&&meta.entities!==undefined){
      const ents=meta.entities;
      const nonEmpty=Array.isArray(ents)?ents.length>0:!!(ents&&typeof ents==='object'&&Object.values(ents).some(v=>Array.isArray(v)?v.length>0:!!v));
      if(typeof life?.setEntities==='function'){
        life.setEntities(terrain.frontier?null:ents,hAt,isV3);
        walk?.setEntities?.(terrain.frontier?ents:null,hAt);
        hasLifeEntities=isV3&&nonEmpty;
      }
    }
    renderer.shadowMap.needsUpdate=true;
  }
  function ghostAt(plan) {
    const valid=plan?.ok && plan.tool!=='erase';
    const key=valid?[plan.tool,plan.x,plan.z,plan.rotation].join(','):'';
    if(key===lastPreview)return;
    lastPreview=key;
    preview.visible=!!key;
    if(!key)return;
    ghost.sync([plan]);
    for(const mesh of preview.children){
      mesh.material=previewInk;
      mesh.castShadow=false;
    }
  }
  // 在纸上叠淡墨边、渗色和细纤维，远景向暖纸色过渡。
  const target=new T.WebGLRenderTarget(2,2,{samples:renderer.capabilities.isWebGL2&&!low?2:0});
  const paper=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,.1,10);
  lens.position.z=1;
  const brush=new T.ShaderMaterial({
    uniforms:{climate:{value:0},todMode:{value:0},todMix:{value:0},pigment:{value:target.texture},stepPx:{value:new T.Vector2()}},
    vertexShader:'varying vec2 loc;void main(){loc=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform float climate;
      uniform float todMode;
      uniform float todMix;
      uniform sampler2D pigment;
      uniform vec2 stepPx;
      varying vec2 loc;
      float h(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);
      }
      float wash(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1)),f.x),f.y);
      }
      vec3 paint(vec2 uv){return pow(texture2D(pigment,uv).rgb,vec3(.4545));}
      void main(){
        vec2 p=loc/stepPx;
        float grain=h(floor(p)),f=wash(p*.24),g=wash(p*.046);
        vec2 uv=loc+stepPx*(vec2(f,grain)-.5)*1.04;
        vec2 a=vec2(stepPx.x,0.),b=vec2(0.,stepPx.y);
        vec3 c=paint(uv),l=paint(uv-a),r=paint(uv+a),u=paint(uv+b),d=paint(uv-b);
        float edge=length(l-r)+length(u-d);
        c=mix(c,(l+r+u+d)*.25,.26);
        float lum=dot(c,vec3(.28,.61,.11));
        c=mix(vec3(lum),c,.84);
        // 根据原有颜料分出枝叶和明亮屋脊，四季仍保留墨线和瓦纹。
        float leaf=smoothstep(.06,.19,c.g-c.b)*smoothstep(-.16,.01,c.g-c.r);
        if(climate==1.) c=mix(c,vec3(.56,.64,.36)*(.53+lum),leaf*.47);
        if(climate==2.) c=mix(c,vec3(.27,.48,.31)*(.6+lum),leaf*.62);
        if(climate==3.) c=mix(c,vec3(.91,.56,.22)*(.5+lum),leaf*.8);
        if(climate==4.) {
          float snow=smoothstep(.51,.81,lum+g*.115);
          c=mix(c,vec3(.89,.92,.93),.09+snow*.58+leaf*.1);
        }
        vec3 paperColor=vec3(1.,.942,.854);
        if(todMix>.001){
          vec3 todPaper=todMode<1.5?vec3(.90,.71,.52):vec3(.20,.25,.35);
          paperColor=mix(paperColor,todPaper,todMix);
        }
        // 纸色透出墨线，赭石亮部留出淡洗的高光。
        c=mix(c,paperColor,.105+.29*smoothstep(.68,1.06,loc.y));
        c+=vec3(.037,.034,.029)*smoothstep(.32,.87,lum)*(1.-todMix);
        c=mix(c,vec3(.19,.15,.126),clamp((edge-.042)*.39,0.,.41)*(.48+.79*f));
        c+=(grain-.5)*.038+(f-.5)*.043+(g-.5)*.050;
        if(todMix>.001){
          vec3 warmSpot=vec3(1.,.76,.42);
          float glow=smoothstep(.60,.96,c.r)*smoothstep(.12,.48,c.r-c.b);
          if(todMode<1.5){
            vec3 duskC=c*vec3(1.06,.86,.70)+warmSpot*glow*.12;
            duskC=mix(duskC,vec3(.88,.68,.50),.08);
            c=mix(c,duskC,todMix);
          }else{
            vec3 nightC=c*vec3(.73,.82,.93);
            nightC=mix(nightC,vec3(.13,.17,.26),.16);
            nightC+=warmSpot*glow*.62;
            c=mix(c,nightC,todMix);
          }
        }
        c*=1.-.085*dot(loc-.5,loc-.5);
        gl_FragColor=vec4(c,1.);
      }
    `
  })
  paper.add(new T.Mesh(new T.PlaneGeometry(2,2),brush))
  function applyTodLight(tod,t,still){
    const p=TOD_PRESETS[tod]||TOD_PRESETS.day;
    const dt=lightState.lastT===null?1:Math.max(0,t-lightState.lastT);
    lightState.lastT=t;
    const k=still||lightState.tod===tod?1:Math.min(1,dt*3.5);
    // 首次或稳定为白昼时直接锁定精确基线，避免浮点插值漂移。
    if(k>=1||(tod==='day'&&lightState.mix<.002)){
      lightState.tod=tod;
      lightState.sunC.setHex(p.sun);lightState.hemiSky.setHex(p.hemiSky);
      lightState.hemiGnd.setHex(p.hemiGnd);lightState.bg.setHex(p.bg);
      lightState.sunI=p.sunI;lightState.hemiI=p.hemiI;
      lightState.mix=p.mix;lightState.mode=p.mode;
    }else{
      lightState.sunC.lerp(tmpC.setHex(p.sun),k);
      lightState.hemiSky.lerp(tmpC.setHex(p.hemiSky),k);
      lightState.hemiGnd.lerp(tmpC.setHex(p.hemiGnd),k);
      lightState.bg.lerp(tmpC.setHex(p.bg),k);
      lightState.sunI+=(p.sunI-lightState.sunI)*k;
      lightState.hemiI+=(p.hemiI-lightState.hemiI)*k;
      if(p.mode>0)lightState.mode=p.mode;
      lightState.mix+=(p.mix-lightState.mix)*k;
      if(Math.abs(p.mix-lightState.mix)<.004){
        lightState.tod=tod;lightState.mix=p.mix;lightState.mode=p.mode;
      }
    }
    sun.color.copy(lightState.sunC);sun.intensity=lightState.sunI;
    hemi.color.copy(lightState.hemiSky);hemi.groundColor.copy(lightState.hemiGnd);hemi.intensity=lightState.hemiI;
    scene.background.copy(lightState.bg);
    brush.uniforms.todMode.value=lightState.mode;
    brush.uniforms.todMix.value=lightState.mix;
  }
  let width=0,height=0;
  function resize(moving) {
    const limit=low ? (moving?180000:1080000) : (moving?1550000:2450000);
    const factor=Math.min(1.65,devicePixelRatio||1,Math.sqrt(limit/(innerWidth*innerHeight)));
    const w=Math.round(innerWidth*factor),h=Math.round(innerHeight*factor);
    if(w!==width || h!==height) {
      width=w;height=h;
      renderer.setSize(w,h,false);target.setSize(w,h);
      brush.uniforms.stepPx.value.set(1/w,1/h);
    }
    return factor;
  }
  function draw(t,moving,plan,season='',env) {
    const curEnv=readEnv(season,env);
    brush.uniforms.climate.value=({spring:1,summer:2,autumn:3,winter:4})[curEnv.season]||0;
    applyTodLight(curEnv.tod,t,curEnv.still);
    const {x,z,a,p}=cam.view, unit=cam.scale();
    const factor=resize(moving);
    camera.right=innerWidth/(2*unit);
    camera.top=innerHeight/(2*unit);
    camera.left=-camera.right; camera.bottom=-camera.top;
    const distance=360;
    camera.position.set(x+distance*Math.sin(a)*Math.cos(p),distance*Math.sin(p),z+distance*Math.cos(a)*Math.cos(p));
    camera.lookAt(x,0,z);
    camera.updateProjectionMatrix();
    if(land.visible||town.visible)clip?.(camera,renderer.shadowMap.needsUpdate);
    if(town.visible)city(t,unit*factor);
    if(land.visible)wild(t,unit*factor);
    if(countyArt){
      countyArt.setFrustum(camera,renderer.shadowMap.needsUpdate);
      countyArt.setLod(unit*factor<7?2:(low&&moving)||unit*factor<12?1:0);
      const artSeason=curEnv.season||'autumn';
      const envKey=curEnv.tod+'/'+curEnv.weather+'/'+artSeason;
      if(envKey!==lastArtEnv){countyArt.setLighting(curEnv.tod,curEnv.weather,artSeason);lastArtEnv=envKey;}
      countyArt.update(t,unit*factor,{still:curEnv.still});
    }
    if(scaffoldCtrl)scaffoldCtrl.update(curEnv.still?0:t);
    const rough=low&&moving&&!renderer.shadowMap.needsUpdate;
    for(const {block,fine,rough:count} of groups)block.count=rough?count:fine;
    street.visible=(town.visible||(!!terrain.isV3&&hasLifeEntities))&&!rough;
    travellers.visible=!!terrain.frontier&&!rough;
    if(travellers.visible&&walk)walk(t);
    if(street.visible)life(curEnv.still?0:t);
    ghostAt(plan);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    renderer.setRenderTarget(null);renderer.render(paper,lens);
  }
  function pick(u,v){
    if(typeof T.Raycaster==='function'&&(typeof life?.pickEntity==='function'||typeof walk?.pickEntity==='function')){
      const ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2(u*2/innerWidth-1,1-v*2/innerHeight),camera);
      const hit=(street.visible&&life?.pickEntity?.(ray,camera,u,v))||(travellers.visible&&walk?.pickEntity?.(ray,camera,u,v));
      if(hit){
        const ex=Number.isFinite(hit.x)?Math.round(hit.x):Math.round(hit.entity?.x??0);
        const ez=Number.isFinite(hit.z)?Math.round(hit.z):Math.round(hit.entity?.z??0);
        return {x:ex,z:ez,entity:hit.entity??hit};
      }
    }
    return countyFrontierPick(T,terrain,camera,settlement,works,u,v);
  }
  return {sync,draw,low,pick,countyArtStats:()=>countyArt?.stats?.()||null};
}
