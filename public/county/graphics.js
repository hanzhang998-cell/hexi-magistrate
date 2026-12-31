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
      shader.vertexShader='attribute vec2 course; varying vec2 tileUV;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n tileUV=course;');
      shader.fragmentShader='uniform sampler2D hexiPaint; varying vec2 tileUV;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          if(tileUV.y>0.) {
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
  if(!terrain.frontier)return null;
  const ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2(u*2/innerWidth-1,1-v*2/innerHeight),camera);
  const layers=[...settlement.children,...works.children.filter(m=>m.visible)];
  const hit=ray.intersectObjects(layers,false)[0];
  if(!hit)return null;
  return {x:Math.round(hit.point.x),z:Math.round(hit.point.z)};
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
  scene.add(sun,new T.HemisphereLight(0xfffbff,0xe3bc97,2.13));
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
  const settlement=new T.Group(),travellers=new T.Group();
  scene.add(settlement,travellers);
  let revision=0,walk;
  function refreshTown(){
    if(terrain.revision===revision)return;
    revision=terrain.revision;
    const geometries=new Set(),materials=new Set();
    settlement.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      if(o.geometry)geometries.add(o.geometry);
      if(o.material)materials.add(o.material);
    });
    settlement.clear();
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
    town.visible=!terrain.frontier;
    if(terrain.frontier){
      walk??=countyStreet(T,travellers,true);
      makeFrontierArt(T,settlement,terrain.parts);
      settlement.traverse(shade);
    }
    lastPreview='';
    preview.visible=false;
  }
  function sync(items) {
    refreshTown();
    built.sync(items);works.traverse(shade);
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
    uniforms:{climate:{value:0},pigment:{value:target.texture},stepPx:{value:new T.Vector2()}},
    vertexShader:'varying vec2 loc;void main(){loc=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform float climate;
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
        vec2 uv=loc+stepPx*(vec2(f,grain)-.5)*.85;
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
        c=mix(c,paperColor,.115+.26*smoothstep(.73,1.06,loc.y));
        c=mix(c,vec3(.19,.15,.126),clamp((edge-.042)*.39,0.,.41)*(.58+.68*f));
        c+=(grain-.5)*.038+(f-.5)*.043+(g-.5)*.050;
        c*=1.-.085*dot(loc-.5,loc-.5);
        gl_FragColor=vec4(c,1.);
      }
    `
  })
  paper.add(new T.Mesh(new T.PlaneGeometry(2,2),brush))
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
  function draw(t,moving,plan,season='') {
    brush.uniforms.climate.value=({spring:1,summer:2,autumn:3,winter:4})[season]||0;
    const {x,z,a,p}=cam.view, unit=cam.scale();
    const factor=resize(moving);
    camera.right=innerWidth/(2*unit);
    camera.top=innerHeight/(2*unit);
    camera.left=-camera.right; camera.bottom=-camera.top;
    const distance=360;
    camera.position.set(x+distance*Math.sin(a)*Math.cos(p),distance*Math.sin(p),z+distance*Math.cos(a)*Math.cos(p));
    camera.lookAt(x,0,z);
    camera.updateProjectionMatrix();
    clip?.(camera,renderer.shadowMap.needsUpdate);
    if(town.visible)city(t,unit*factor);
    wild(t,unit*factor);
    const rough=low&&moving&&!renderer.shadowMap.needsUpdate;
    for(const {block,fine,rough:count} of groups)block.count=rough?count:fine;
    street.visible=town.visible&&!rough;
    travellers.visible=!town.visible&&!rough;
    if(travellers.visible)walk(t);
    if(street.visible)life(t);
    ghostAt(plan);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    renderer.setRenderTarget(null);renderer.render(paper,lens);
  }
  return {sync,draw,low,pick:(u,v)=>countyFrontierPick(T,terrain,camera,settlement,works,u,v)};
}
