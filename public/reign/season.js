// 以任职日历驱动设色。货签直接读取在途批次，季节效果不参加日结和存档。
(function(root){
  'use strict';
  const key='hexi.preferences.1',prefs={sound:'off',motion:matchMedia('(prefers-reduced-motion: reduce)').matches?'off':'on',type:'base',scene:'on'};
  let audio,season=-1;
  function tone(kind){
    if(prefs.sound==='off'||!root.AudioContext)return;
    try{
      audio??=new AudioContext();
      if(audio.state==='suspended')audio.resume();
      // 自制非音乐音效。衙印为短促木击，纸页为滤波噪声。
      const press=kind==='seal',duration=press?.14:kind==='season'?.36:.065;
      const a=audio.createBuffer(1,Math.ceil(audio.sampleRate*duration),audio.sampleRate),samples=a.getChannelData(0);
      for(let i=0;i<samples.length;i++){
        const t=i/audio.sampleRate;
        samples[i]=(Math.random()-.5)*Math.exp(-t*5/duration)*(press?1:Math.sin(i/samples.length*Math.PI));
      }
      const src=audio.createBufferSource(),gain=audio.createGain(),b=audio.createBiquadFilter();
      src.buffer=a;b.type='bandpass';b.frequency.value=press?225:kind==='season'?580:3100;b.Q.value=press?2:.65;
      gain.gain.value=(prefs.sound==='soft'?.17:.42)*(press?4:1);
      src.connect(b).connect(gain).connect(audio.destination);src.start();
    }catch{/* 音频设备不可用时仍可完整操作 */}
  }
  function style(){
    const el=document.documentElement;
    el.dataset.font=prefs.type;el.toggleAttribute('data-still',prefs.motion==='off');
    el.toggleAttribute('data-original',prefs.scene==='off');
  }
  function set(k,v){
    if(!Object.hasOwn(prefs,k))return;
    prefs[k]=v;style();
    try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}
    if(k==='sound')tone('seal');
  }
  try{
    const prev=JSON.parse(localStorage.getItem(key));
    for(const k of Object.keys(prefs))if(typeof prev?.[k]==='string')prefs[k]=prev[k];
  }catch{}
  style();
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled||b.hasAttribute('data-d-act')||b.hasAttribute('data-d-pref'))return;
    tone(/盖印|核准|具结/.test(b.textContent)?'seal':'paper');
  },true);
  // 逐层山脊、小城、胡杨、飞雁与驮队，共用四季调色板。
  function scroll(n){
    const [sky,haze,leaf,sand,rock]=[
      ['#edd9aa','#d4cfad','#727843','#d5ba80','#727c69'],
      ['#c9d4c7','#ece0bb','#3c6753','#c1af71','#597168'],
      ['#ead5a4','#f8ddad','#b9692e','#d8aa6b','#806c55'],
      ['#ced9da','#f5edda','#697477','#eee6d5','#657781']][n];
    let a='<svg viewBox="0 0 1120 170" preserveAspectRatio="none" aria-hidden="true" style="stroke:none"><defs><linearGradient id="dm-sky" x2="0" y2="1"><stop stop-color="'+sky+'"/><stop offset="1" stop-color="'+haze+'"/></linearGradient></defs>'+
      '<path fill="url(#dm-sky)" d="M0 0H1120V170H0Z"/><circle cx="719" cy="44" r="24" fill="#b94f30" opacity=".78"/>';
    const rand=i=>Math.sin(i*71.91)*.5+.5;
    for(let j=0;j<3;j++){
      let path='M0 170';
      for(let x=0;x<1130;x+=6){
        const y=68+j*20+Math.sin(x*.014+j*15)*20+Math.cos(x*.038-j*20)*7-rand(x+j)*10;
        path+=' L'+x+' '+y.toFixed(1);
      }
      a+='<path d="'+path+'V170Z" fill="'+rock+'" opacity="'+(.19+j*.10)+'"/>';
    }
    a+='<path fill="'+sand+'" d="M0 125 Q250 98 490 110 T890 117 Q1020 121 1120 98V170H0Z"/><path fill="#edf0db" opacity=".7" d="M402 114Q694 130 599 138T480 170H708Q588 151 671 142T402 114"/>';
    const ink='#484639';
    function tower(x,y,scale){
      let h='<g transform="translate('+x+' '+y+') scale('+scale+')"><path fill="#846444" d="M-26 0l4-30H22L26 0Z"/><path fill="#594b37" d="M-7 0V-9a7 7 0 0 1 14 0V0Z"/>';
      for(let i=0;i<2;i++){
        const w=22-i*6,b=-29-i*15;
        h+='<path fill="#a55936" d="M-'+w+' '+b+'h'+2*w+'v-11h-'+2*w+'Z"/>';
        for(let j=4-w;j<w;j+=7)h+='<rect fill="#392e22" x="'+j+'" y="'+(b-9)+'" width="4" height="8"/>';
        h+='<path transform="translate(0 '+(b-10)+')" fill="'+ink+'" d="M-'+(w+11)+' -4Q-'+w+' 1 -12 -10H12Q'+w+' 1 '+(w+11)+' -4Q'+w+' 4 0 3T-'+(w+11)+' -4Z"/>';
      }
      return h+'<path stroke="'+ink+'" d="M0 -65V-82"/><path fill="#a83625" d="M0 -81q12 -4 16 1l-4 2 5 4q-7-3-17 0Z"/></g>';
    }
    a+='<path fill="#8e7653" d="M732 98L1119 91V115L732 118Z"/>';
    for(let i=0;i<55;i++)a+='<rect fill="#7e684c" x="'+(732+i*7.2)+'" y="'+(94-i*.13)+'" width="4" height="5"/>';
    a+=tower(767,118,.57)+tower(934,116,1.11)+tower(1080,113,.65);
    for(let i=0;i<40;i++){
      const x=(i<14?361:776)+rand(i)*(i<14?180:356),y=120+rand(i+11)*41;
      const h=12+rand(i+17)*36;
      a+='<path stroke="'+ink+'" d="M'+x+' '+y+'v-'+h+'"/><ellipse cx="'+x+'" cy="'+(y-h*.79)+'" rx="'+(h*.16)+'" ry="'+(h*.61)+'" fill="'+leaf+'" opacity=".88"/>';
    }
    for(let i=0;i<5;i++)a+='<path transform="translate('+(639+i*24)+' '+(155-i*3)+')" fill="'+ink+'" d="M0 0l1-8-3-7 4 4q3-10 6-2 4-8 7 0l3-6h5l-3 3-2 7-4 1 2 8h-2l-3-7H5L3 0Z"/>';
    for(let i=0;i<6;i++)a+='<path transform="translate('+(535+i*21)+' '+(31+rand(i+6)*15)+')" fill="none" stroke="#5b5242" stroke-width="1.2" d="M-7 -3Q-1 -2 0 2Q3 -3 8 -2"/>';
    if(n===3)for(let i=0;i<130;i++)a+='<circle cx="'+rand(i*4)*1120+'" cy="'+rand(i+74)*170+'" r="1.4" fill="#fffcf3"/>';
    return a+'</svg>';
  }
  function sync(s){
    const n=s?.domains?Math.floor((s.day-1)/90):-1;
    if(n!==season&&season>=0&&n>=0)tone('season');
    season=n;
    const el=document.documentElement;
    el.dataset.season=['spring','summer','autumn','winter'][n]||'';
    el.dataset.weather=s?.watershed?.weather||'';
  }
  function draw(s,cam,canvas){
    if(!s?.domains)return;
    const c=canvas.getContext('2d'),w=s.watershed,items=s.industry.transit;
    c.save();
    function marker(x,z,label,dye,height=1.5){
      const [u,v]=cam.screen(x,z,height);
      if(u<-70||v<0||u>innerWidth+70||v>innerHeight+35)return;
      c.font='bold 13px "Noto Serif CJK SC",serif';c.textAlign='center';
      const b=Math.ceil(c.measureText(label).width/2)+9;
      c.fillStyle=dye;c.strokeStyle='#eed8ac';c.lineWidth=1;
      c.beginPath();c.moveTo(u-b,v-29);c.lineTo(u+b,v-29);c.lineTo(u+b,v-6);c.lineTo(u+4,v-6);
      c.lineTo(u,v);c.lineTo(u-4,v-6);c.lineTo(u-b,v-6);c.closePath();c.fill();c.stroke();
      c.fillStyle='#fff0cd';c.fillText(label,u,v-13);
    }
    if(w.flood){
      // 从祁连河东岸漫入田埂，采用同一组世界坐标绘出潮线，缩放和转向后仍贴合田亩。
      const coast=s.mapLayout?.floodCoast||[[39,5],[44,5],[46,6],[51,3],[54,5],[60,4],[64,6],[62,10],[63,12],[59,14],
        [61,17],[58,19],[53,17],[50,19],[47,16],[49,13],[46,11],[45,9],[39,9]];
      const xs=coast.map(v=>v[0]),zs=coast.map(v=>v[1]);
      const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
      const mid=(a,b)=>cam.screen((a[0]+b[0])/2,(a[1]+b[1])/2);
      c.save();c.beginPath();c.moveTo(...mid(coast.at(-1),coast[0]));
      coast.forEach((v,i)=>c.quadraticCurveTo(...cam.screen(...v),...mid(v,coast[(i+1)%coast.length])));
      c.closePath();
      const tide=c.createLinearGradient(...cam.screen(minX,(minZ+maxZ)/2-2),...cam.screen(maxX,(minZ+maxZ)/2+2));
      tide.addColorStop(0,'#679c9f9c');tide.addColorStop(.6,'#60969ca1');tide.addColorStop(1,'#80aab162');
      c.fillStyle=tide;c.fill();c.strokeStyle='#efe4bae0';c.lineWidth=2;c.stroke();c.clip();
      c.strokeStyle='#e0f3e6a8';c.lineWidth=1.4;
      for(let i=0;i<160;i++){
        const x=minX+(maxX-minX)*(i*.618033%1),z=minZ+(maxZ-minZ)*(i*.48381%1);
        c.beginPath();c.moveTo(...cam.screen(x,z));
        c.quadraticCurveTo(...cam.screen(x+.22,z+.08),...cam.screen(x+.45+i%7*.08,z));c.stroke();
      }
      c.restore();marker(s.mapLayout?Math.round((minX+maxX)/2):49,s.mapLayout?Math.round((minZ+maxZ)/2):7,'受淹 · '+w.flood+' 户','#30555b');
    }
    const bridgeSpot=s.mapLayout?.villages?.find(v=>v.id==='bridge');
    if(w.sick)marker(bridgeSpot?bridgeSpot.x:48,bridgeSpot?bridgeSpot.z:-12,'疫病 · '+w.sick+' 户','#893e2d');
    const consignments=items.filter(x=>x.kind==='ship');
    const exits=s.mapLayout?.exits;
    for(const [i,p] of consignments.entries()){
      const t=Math.max(0,Math.min(1,(s.turn-p.from)/Math.max(1,p.until-p.from)));
      const westX=exits?.west?.x??-65,eastX=exits?.east?.x??65,southZ=exits?.south?.z??52;
      const x=p.route===2?0:(p.route===0?westX:eastX)*t,z=p.route===2?southZ*t:0;
      const [u,v]=cam.screen(x,z);
      c.fillStyle='#7e422a';
      for(let j=0;j<3;j++){c.fillRect(u-5+j*5,v-3,4,4)}
      marker(x,z,['敦煌','金城','祁连'][p.route]+' · '+({meal:'面食',horse:'马匹',brick:'建材'}[p.good]||'商货')+' × '+p.qty,'#774326',.6+i*.45);
    }
    c.restore();
  }
  root.ReignSeason={prefs,scroll,tone,set,sync,draw};
})(globalThis);
