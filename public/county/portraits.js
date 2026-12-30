'use strict';
// 营造图册直接从实际模型投影。软件深度缓冲让平面设备也可阅览同一幅小样。
function countyPortraits(){
  const cache=new Map();
  const group=new THREE.Group(),preview=CountyBuild.renderer(THREE,group);
  function project(geo){
    const w=368,h=230;
    const page=document.createElement('canvas');page.width=w;page.height=h;
    const brush=page.getContext('2d'),image=brush.createImageData(w,h);
    const {position,normal,color}=geo.attributes;
    const depth=new Float32Array(w*h).fill(-Infinity),xy=new Float32Array(position.array.length);
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    const yaw=.58,pitch=.53,C=Math.cos(yaw),S=Math.sin(yaw),A=Math.sin(pitch),B=Math.cos(pitch);
    for(let i=0;i<xy.length;i+=3){
      const x=position.array[i],y=position.array[i+1],z=position.array[i+2];
      const u=C*x-S*z,v=(S*x+C*z)*A-B*y;
      xy[i]=u;xy[i+1]=v;xy[i+2]=(S*x+C*z)*B+A*y;
      l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
    }
    const k=Math.min((w-20)/(r-l),(h-22)/(b-t));
    for(let i=0;i<xy.length;i+=3){
      xy[i]=(xy[i]-(l+r)/2)*k+w/2;
      xy[i+1]=(xy[i+1]-(t+b)/2)*k+h/2;
    }
    for(let i=0;i<xy.length;i+=9){
      const x=xy[i],y=xy[i+1],z=xy[i+2],dx=xy[i+3]-x,dy=xy[i+4]-y,ex=xy[i+6]-x,ey=xy[i+7]-y;
      const det=dx*ey-dy*ex;
      if(Math.abs(det)<.001)continue;
      const x0=Math.ceil(x+Math.min(0,dx,ex)),x1=Math.floor(x+Math.max(0,dx,ex));
      const y0=Math.ceil(y+Math.min(0,dy,ey)),y1=Math.floor(y+Math.max(0,dy,ey));
      const n=normal.array,light=.93+(.45*n[i]+.75*n[i+1]+.4*n[i+2])*.26*(det<0?1:-1);
      const shade=j=>12+Math.pow(Math.max(0,color.array[i+j]),1/2.2)*238*light;
      const red=shade(0),green=shade(1),blue=shade(2);
      for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
        const f=((u-x)*ey-(v-y)*ex)/det,g=((v-y)*dx-(u-x)*dy)/det;
        if(f<0||g<0||f+g>1)continue;
        const m=v*w+u,d=z*(1-f-g)+xy[i+5]*f+xy[i+8]*g;
        if(depth[m]>d)continue;
        depth[m]=d;
        const j=m*4;
        image.data[j]=red;image.data[j+1]=green;image.data[j+2]=blue;image.data[j+3]=255;
      }
    }
    for(let i=w;i<depth.length-w;i++){
      if(!isFinite(depth[i]))continue;
      if(depth[i]-Math.min(depth[i-1],depth[i+1],depth[i-w],depth[i+w])<6/k)continue;
      for(let q=0;q<3;q++)image.data[4*i+q]*=.71;
    }
    brush.putImageData(image,0,0);
    return page;
  }
  function draw(canvas,tool,look){
    const key=look?[tool,look.level,look.occupied===0,!!look.private].join('/'):tool;
    if(!cache.has(key)){
      preview.sync([{tool,x:0,z:0,rotation:0,...look}]);
      cache.set(key,project(group.children.find(m=>m.visible).geometry));
    }
    const source=cache.get(key);
    canvas.width=source.width;canvas.height=source.height;
    canvas.getContext('2d').drawImage(source,0,0);
  }
  return draw;
}
