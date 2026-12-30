'use strict';

// 在一套世界坐标中装配城、郊、行旅。底图登记不依赖浏览器的立体渲染能力。
function countyGraphics(canvas,terrain,cam) {
  const T=THREE, scene=new T.Scene();
  const land=new T.Group(), town=new T.Group(), works=new T.Group(), street=new T.Group();
  scene.add(land,town,works,street);
  const wild=makeCountyLand(T,land,terrain.mark), city=makeCountyTown(T,town,terrain.mark);
  const life=countyStreet(T,street);
  const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'}) ||
    canvas.getContext('webgl',{alpha:false,antialias:false});
  if(!context)return countyIllustration(canvas,terrain,cam);
  const renderer=new T.WebGLRenderer({canvas,context});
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
  function sync(items) {
    built.sync(items);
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
    uniforms:{pigment:{value:target.texture},stepPx:{value:new T.Vector2()}},
    vertexShader:'varying vec2 loc;void main(){loc=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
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
        vec2 uv=loc+stepPx*(vec2(f,grain)-.5)*1.05;
        vec2 a=vec2(stepPx.x,0.),b=vec2(0.,stepPx.y);
        vec3 c=paint(uv),l=paint(uv-a),r=paint(uv+a),u=paint(uv+b),d=paint(uv-b);
        float edge=length(l-r)+length(u-d);
        c=mix(c,(l+r+u+d)*.25,.26);
        float lum=dot(c,vec3(.28,.61,.11));
        c=mix(vec3(lum),c,.84);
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
  function draw(t,moving,plan) {
    const {x,z,a,p}=cam.view, unit=cam.scale();
    const factor=resize(moving);
    camera.right=innerWidth/(2*unit);
    camera.top=innerHeight/(2*unit);
    camera.left=-camera.right; camera.bottom=-camera.top;
    const distance=360;
    camera.position.set(x+distance*Math.sin(a)*Math.cos(p),distance*Math.sin(p),z+distance*Math.cos(a)*Math.cos(p));
    camera.lookAt(x,0,z);
    camera.updateProjectionMatrix();
    city(t,unit*factor);
    wild(t,unit*factor);
    const rough=low&&moving&&!renderer.shadowMap.needsUpdate;
    for(const {block,fine,rough:count} of groups)block.count=rough?count:fine;
    street.visible=!rough;
    if(street.visible)life(t);
    ghostAt(plan);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    renderer.setRenderTarget(null);renderer.render(paper,lens);
  }
  return {sync,draw,low};
}
