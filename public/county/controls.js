'use strict';

function countyControls(canvas,cam,ui){
  const pointers=new Map(),keys=new Set(),pending=new Set();
  let mode='',down=null,last=null,hover=null,anchor=null,moved=false;
  function coords(ev){return {x:ev.clientX,y:ev.clientY}}
  function cell(pos){
    const p=cam.point(pos.x,pos.y);
    return {x:Math.round(p.x),z:Math.round(p.z)};
  }
  function preview(){
    return hover && ui.tool ? countyStroke(ui.model,ui.tool,ui.rotation,anchor,cell(hover)).map(ui.check) : [];
  }
  function clear(){hover=anchor=last=down=null;mode='';pointers.clear();canvas.classList.remove('grab');ui.dirty()}
  function reset(){clear();keys.clear();pending.clear()}
  function pair() {
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y),a:Math.atan2(a.y-b.y,a.x-b.x)};
  }
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    e.preventDefault();
    if(e.button>2)return;
    canvas.setPointerCapture(e.pointerId);
    ui.hideInfo();cam.stop();
    pointers.set(e.pointerId,coords(e));
    if(pointers.size>1){
      anchor=hover=null;mode='pinch';last=pair();ui.dirty();return;
    }
    down=last=coords(e);moved=false;
    mode=e.button===2?'orbit':e.button===1||e.shiftKey?'move':ui.tool?'build':'inspect';
    if(mode==='build'){
      hover=down;anchor=cell(down);ui.dirty();
    }else {
      hover=null;canvas.classList.add('grab');ui.dirty();
    }
  };
  canvas.onpointermove=e=>{
    const pos=coords(e);
    if(!pointers.has(e.pointerId)){
      if(e.pointerType!=='touch'&&!pointers.size){
        if(ui.tool){hover=pos;ui.dirty()}
        ui.onHover?.(cell(pos),pos);
      }
      return;
    }
    pointers.set(e.pointerId,pos);
    if(mode==='pinch'){
      if(pointers.size<2)return;
      const next=pair();
      cam.pan(next.x-last.x,next.y-last.y);
      if(last.d>6&&next.d>6)cam.adjust(last.d/next.d,next.a-last.a,0,next.x,next.y);
      last=next;ui.dirty(true);return;
    }
    if(!moved&&Math.hypot(pos.x-down.x,pos.y-down.y)<4)return;
    moved=true;
    const dx=pos.x-last.x,dy=pos.y-last.y;
    if(mode==='build'){hover=pos;ui.dirty()}
    else {
      if(mode==='orbit')cam.adjust(1,dx*.007,-dy*.005);
      else cam.pan(dx,dy);
      ui.dirty(true);
    }
    last=pos;
  };
  canvas.onpointerup=e=>{
    if(!pointers.delete(e.pointerId))return;
    if(mode==='pinch'&&pointers.size){if(pointers.size>=2)last=pair();return}
    const pos=coords(e);
    if(mode==='build'&&pos.x>=0&&pos.x<innerWidth&&pos.y>=0&&pos.y<innerHeight){
      hover=pos;
      if(document.elementFromPoint(pos.x,pos.y)===canvas)ui.build(preview());
    }
    if(!moved&&mode==='inspect')ui.inspect(ui.pick?.(pos.x,pos.y)??cell(pos),e.altKey);
    const exit=mode==='orbit'&&!moved;
    clear();
    if(exit)ui.select('');
  };
  canvas.onpointercancel=clear;
  canvas.onlostpointercapture=e=>{if(pointers.has(e.pointerId))clear()};
  canvas.onpointerleave=()=>{
    if(!pointers.size){
      ui.onHover?.(null,null);
      if(hover){hover=null;ui.dirty()}
    }
  };
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const dy=e.deltaY*(e.deltaMode===0?1:18);
    cam.adjust(Math.exp(Math.max(-.38,Math.min(.38,dy*.0013))),0,0,e.clientX,e.clientY);
    ui.dirty(true);
  },{passive:false});
  window.addEventListener('blur',reset);
  window.addEventListener('resize',()=>{clear();ui.dirty(true)});
  window.addEventListener('keydown',e=>{
    if(ui.blocked()||e.altKey)return;
    const k=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey){
      if(k==='z'||k==='y'){e.preventDefault();ui.history(k==='y'||e.shiftKey)}
      return;
    }
    if(['w','a','s','d','q','e','arrowleft','arrowright','arrowup','arrowdown','+','=','-','_'].includes(k)){
      e.preventDefault();
      if(!keys.has(k)){keys.add(k);pending.add(k)}
      return;
    }
    if(e.repeat)return;
    if(k==='escape')ui.select('');
    if(k==='r')ui.turn();
    if(k==='m')ui.atlas();
    if(k==='?')ui.help();
  });
  // 两次绘制之间可能经历完整的一次按下与松开。只补尚未被帧循环消费的键，
  // 不让同时按住的其他方向或已连续移动的长按多走一步。
  window.addEventListener('keyup',e=>{
    const k=e.key.toLowerCase();
    keys.delete(k);
    if(pending.delete(k)&&!ui.blocked())moveKeys(1/60,new Set([k]));
  });
  function step(dt) {
    if(!keys.size||ui.blocked())return;
    moveKeys(dt,keys);
    pending.clear();
  }
  function moveKeys(dt,held){
    const key=(a,b)=>Number(held.has(a)||held.has(b));
    const dx=key('a','arrowleft')-key('d','arrowright'),dy=key('w','arrowup')-key('s','arrowdown');
    const angle=key('e')-key('q'),zoom=key('-','_')-key('+','=');
    if(dx||dy)cam.pan(dx*innerHeight*.58*dt,dy*innerHeight*.58*dt);
    if(angle||zoom)cam.adjust(Math.exp(zoom*1.4*dt),angle*1.65*dt);
    ui.dirty(true);
  }
  return {step,preview,reset};
}
