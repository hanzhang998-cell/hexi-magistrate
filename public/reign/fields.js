'use strict';

// 田号按灌区、再按所在行从西向东排。只接管原有灌田，玩家后来开垦的田仍按营造物查验。
function reignFields(terrain,cam,canvas) {
  let lastRev=-1,rows=[],ids=new Map();
  const district=p=>terrain.isV3&&p.area?({willow:0,bridge:1,other:2}[p.area]??2):p.z>38?0:p.z>0&&p.z<21?1:2;
  function syncRows(){
    if(lastRev===terrain.revision&&rows.length)return;
    lastRev=terrain.revision;
    rows=terrain.marks.filter(m=>m.kind==='field')
      .sort((a,b)=>terrain.isV3&&(a.fieldId||b.fieldId)?(a.fieldId||99)-(b.fieldId||99):district(a)-district(b)||a.z-b.z||a.x-b.x);
    ids=new Map(rows.map((p,i)=>[p,p.fieldId||i+1]));
  }
  syncRows();
  const g=canvas.getContext('2d');
  function find(mark) {syncRows();return ids.get(mark)||0}
  function place(id) {
    if(!Number.isInteger(id)||id<1)return null;
    syncRows();
    const m=rows.find(p=>p.fieldId===id)||rows[id-1];
    if(!m)return null;
    const region=district(m);
    const name=['柳湾村','桥头村','东渠沿岸'][region]+'第'+(id-[0,4,8][region])+'田';
    return [name,m.x,m.z,m.w<4?11:17,region===1?-.28:.28,m.w<4?1.13:.92];
  }

  // 沿田埂内缘铺一层薄色，保留实景原有的起垄和投影。半灌田的青黄分界按本田得水户数移动。
  function tint(at,l,r,wet,drought,detail) {
    if(l>=r)return;
    const gradient=g.createLinearGradient(...at(l,0),...at(r,1));
    const shades=wet?['#528a5b8a','#869d428f']:drought?['#a25e32bf','#e6b264cb']:['#be8d4683','#edbf6199'];
    gradient.addColorStop(0,shades[0]);
    gradient.addColorStop(1,shades[1]);
    g.beginPath();
    g.moveTo(...at(l,0));g.lineTo(...at(r,0));g.lineTo(...at(r,1));g.lineTo(...at(l,1));
    g.closePath();g.fillStyle=gradient;g.fill();
    if(!detail)return;
    if(wet){
      g.beginPath();
      g.moveTo(...at(l,.94));g.lineTo(...at(l,.025));g.lineTo(...at(r,.025));
      g.strokeStyle='#347a778f';g.lineWidth=2.7;g.stroke();
      g.strokeStyle='#e5eed69c';g.lineWidth=.85;g.stroke();
    }else if(drought){
      g.beginPath();
      for(let j=0;j<9;j++){
        const u=l+(r-l)*(.15+.35*(j%3)+.035*Math.cos(j*5)),v=.18+.31*Math.floor(j/3)+.1*Math.sin(j);
        const du=(r-l)*.036;
        g.moveTo(...at(u-du,v-.025));g.lineTo(...at(u,v));g.lineTo(...at(u+du,v-.015));
        g.moveTo(...at(u,v));g.lineTo(...at(u+du*.23,v+.039));
      }
      g.strokeStyle='#8c52285c';g.lineWidth=.91;g.stroke();
    }
  }

  function badge(row,x,y,width) {
    const wet=row.water>0;
    const ink=wet?'#234a3fe6':'#744326e6';
    const text=row.field+'号  '+row.water+'/'+row.homes;
    g.font='bold 12px serif';
    const w=Math.ceil(g.measureText(text).width+30);
    if(width<w+5)return;
    g.save();
    g.translate(Math.round(x),Math.round(y));
    g.beginPath();
    g.moveTo(-w/2,-11);g.lineTo(w/2,-11);g.lineTo(w/2,10);
    g.lineTo(4,10);g.lineTo(0,14);g.lineTo(-4,10);g.lineTo(-w/2,10);
    g.closePath();g.fillStyle=ink;g.fill();
    g.strokeStyle='#e9d4a3';g.lineWidth=1;g.stroke();
    g.fillStyle='#fff3d1';g.textAlign='center';g.textBaseline='middle';
    g.fillText(text,7,0);
    g.translate(11-w/2,0);
    g.beginPath();
    g.moveTo(0,-6);g.bezierCurveTo(-2,-2,-4,-1,-4,1);
    g.bezierCurveTo(-4,6,4,6,4,1);g.bezierCurveTo(4,-1,2,-2,0,-6);
    if(wet){g.fillStyle='#95dabd';g.fill()}
    else {g.moveTo(-5,5);g.lineTo(5,-5);g.strokeStyle='#f4c995';g.stroke()}
    g.restore();
  }

  function draw(s) {
    syncRows();
    const scale=cam.scale(), show=cam.view.size<34;
    const ratio=g.getTransform().a, width=canvas.width/ratio, height=canvas.height/ratio;
    let ledger,occupied;
    g.save();
    g.lineJoin='round';
    for(const [i,m] of rows.entries()){
      const [x,y]=cam.screen(m.x,m.z,.07);
      const radius=Math.hypot(m.w,m.d)*scale*.5;
      if(x<-radius||y<-radius||x>width+radius||y>height+radius)continue;
      ledger??=ReignEconomy.register(s);
      const row=ledger[i];
      if(!row)continue;
      const at=(a,b)=>cam.screen(m.x+(a-.5)*(m.w-.14),m.z+(b-.5)*(m.d-.14),.07);
      const share=row.water/row.homes;
      tint(at,0,share,true,s.drought,show);
      tint(at,share,1,false,s.drought,show);
      if(!show||x<42||x>width-42||y<36||y>height-42)continue;
      // 避开书案卡片和控制栏的半遮挡。仅在近景确有可见田签时读取一次布局。
      occupied??=Array.from(canvas.ownerDocument?.querySelectorAll(
        '#brief,#stores,#council,#mini,#orient,#location,#hud header,#hud nav')||[],e=>e.getBoundingClientRect());
      if(occupied.some(r=>r.width&&x+42>r.left&&x-42<r.right&&y+14>r.top&&y-18<r.bottom))continue;
      badge(row,x,y-5,Math.min(m.w,m.d)*scale*Math.sqrt(Math.sin(cam.view.p)));
    }
    g.restore();
  }
  return {draw,find,place};
}
