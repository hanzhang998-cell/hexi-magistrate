window.createLandscape=function(T,canvas){
  const render=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,140)
  scene.background=new T.Color(0xf3dfb9)
  const sun=new T.DirectionalLight(0xffefdf,2.45)
  sun.position.set(18,23,12)
  scene.add(new T.HemisphereLight(0xfffaff,0xe5bfa0,1.98),sun)
  const town=makeTown(T,scene),street=addStreetLife(T,scene),canal=addCanal(T,scene)
  render.shadowMap.enabled=true
  render.shadowMap.type=T.PCFSoftShadowMap
  render.shadowMap.autoUpdate=false
  render.shadowMap.needsUpdate=true
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:1,far:68})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00022;sun.shadow.normalBias=.023
  scene.traverse(obj=>{
    if(!obj.isMesh||!obj.material.isMeshLambertMaterial)return
    obj.receiveShadow=true
    if(obj.parent===scene&&!obj.geometry.isPlaneGeometry||obj.parent.name==='田埂与磨坊')obj.castShadow=true
  })
  const target=new T.WebGLRenderTarget(2,2,{samples:render.capabilities.isWebGL2?2:0})
  const paper=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  lens.position.z=1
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
        vec2 uv=loc+stepPx*(vec2(f,grain)-.5)*.85;
        vec2 a=vec2(stepPx.x,0.),b=vec2(0.,stepPx.y);
        vec3 c=paint(uv),l=paint(uv-a),r=paint(uv+a),u=paint(uv+b),d=paint(uv-b);
        float edge=length(l-r)+length(u-d);
        c=mix(c,(l+r+u+d)*.25,.20);
        float lum=dot(c,vec3(.28,.61,.11));
        c=mix(vec3(lum),c,.83);
        vec3 paperColor=vec3(1.,.942,.854);
        c=mix(c,paperColor,.13+.24*smoothstep(.73,1.06,loc.y));
        c=mix(c,vec3(.19,.15,.126),clamp((edge-.042)*.39,0.,.41)*(.58+.68*f));
        c+=(grain-.5)*.038+(f-.5)*.043+(g-.5)*.050;
        c*=1.-.21*pow(length(loc-.5),2.);
        gl_FragColor=vec4(c,1.);
      }
    `
  })
  paper.add(new T.Mesh(new T.PlaneGeometry(2,2),brush))
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
  const presets={town:[.65,-.6,16.6,-.69],canal:[11.45,4.05,14.5,-.53],field:[17,11.4,12.3,-.27],gate:[0,-1.1,10.6,-.49]}
  let view=presets.town.slice(),aim=view.slice(),wallTime=0,last=0,pixelHeight=0
  function resize(){
    const factor=Math.min(1.6,devicePixelRatio||1,Math.sqrt(2250000/(innerWidth*innerHeight)))
    const w=Math.round(innerWidth*factor),height=Math.round(innerHeight*factor)
    pixelHeight=height
    render.setSize(w,height,false);target.setSize(w,height);brush.uniforms.stepPx.value.set(1/w,1/height)
  }
  resize()
  window.addEventListener('resize',resize)
  function zoom(ratio){aim[2]=clamp(aim[2]*ratio,6,21)}
  function focus(name){aim=presets[name].slice()}
  function pan(dx,dy){
    const unit=aim[2]/innerHeight,sign=Math.sin(aim[3]),c=Math.cos(aim[3])
    aim[0]=clamp(aim[0]-unit*(c*dx+sign*dy/.568),-11,21)
    aim[1]=clamp(aim[1]-unit*(-sign*dx+c*dy/.568),-11,15)
  }
  let drag
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,e.button];canvas.setPointerCapture(e.pointerId)}
  canvas.onpointermove=e=>{
    if(!drag)return
    if(drag[2]===2)aim[3]=clamp(aim[3]+(drag[0]-e.clientX)*.005,-1.26,.72)
    else pan(e.clientX-drag[0],e.clientY-drag[1])
    drag[0]=e.clientX;drag[1]=e.clientY
  }
  canvas.onlostpointercapture=()=>drag=null
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.001,-.4,.4)))}
  const point=new T.Vector3()
  function project(x,z){
    point.set(x,.15,z).project(camera)
    return [(1+point.x)*innerWidth/2,(1-point.y)*innerHeight/2]
  }
  function draw(now,s,surveyArea){
    const elapsed=Math.min((now-last)/1000,.14)
    if(elapsed<.032)return
    last=now;wallTime+=elapsed
    view=view.map((n,i)=>n+(aim[i]-n)*(1-Math.exp(-elapsed*6.8)))
    const [x,z,size,angle]=view
    let span=size*Math.max(1,1.11*innerHeight/innerWidth)
    if(surveyArea){
      // 在案卷以外的可用区域居中勘线，保留玩家原有的漫游机位。
      const rect=surveyArea.getBoundingClientRect()
      const scale=Math.max(1,Math.min(rect.width/15.5,rect.height/8.4))
      span=innerHeight/scale
      camera.left=-(rect.left+rect.width/2)/scale
      camera.top=(rect.top+rect.height/2)/scale
      camera.position.set(5.4,47,55.5)
      camera.lookAt(17.4,0,9.5)
    }else{
      camera.top=span*.5;camera.left=-camera.top*innerWidth/innerHeight
      camera.position.set(x+Math.sin(angle)*48,34,z+Math.cos(angle)*48)
      camera.lookAt(x,1.21,z)
    }
    camera.bottom=camera.top-span;camera.right=camera.left+span*innerWidth/innerHeight
    camera.updateProjectionMatrix()
    town(wallTime,pixelHeight/span);street(wallTime,s.flow);canal(wallTime,s)
    render.setRenderTarget(target);render.render(scene,camera)
    render.setRenderTarget(null);render.render(paper,lens)
    return true
  }
  return {draw,zoom,pan,focus,project}
}
