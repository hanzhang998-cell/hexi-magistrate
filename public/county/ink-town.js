// 县域旧有街坊。每次只向原有地籍内落一座建筑，地形、树木、道路和在建工程另绘。
(function(root){
  'use strict'
  const kinds=new Set(['house','hut','shop','inn','stall','well','temple','yamen','store','camp','tent'])
  function inkTownHandles(m){
    if(!m)return false
    if(m.kind==='wall'||m.kind==='gate'||m.kind==='corner')return (m.stage??2)>=2
    return kinds.has(m.kind)
  }

  function makeInkTown(T,scene,layout,cleared=[]){
    const omitted=new Set(cleared)
    const marks=layout.marks.filter(m=>inkTownHandles(m)&&!omitted.has(m.id))
    if(!marks.length)return ()=>{}
    const gates=marks.filter(m=>m.kind==='gate')
    // 只有新卷读繁荣等级，旧卷及早期地图无需补写阶段。
    const growing=layout.config?.ink===true,stage=layout.growthStage||0
    const rural=growing&&!layout.config.walled&&stage<2,prosperous=growing&&stage>=4
    return root.makeCountyTown(T,scene,()=>{},draw)

    function draw(tools){
      const {parcel,at,box,ball,beam,quad,paving,plaque,lantern,banner,jar,leaf,house,curtain,bond,cityGate,gateTower,
        fence,stairs,pagoda,lattice,signs,ink,wood,pine,clay,stone,slate,red,reseed}=tools

      // 墙与门共用的高度取自经典城楼。券脚承在门墩上，旌旗另立于相邻女墙内。
      function defence(m,y,side,w,d){
        const scale=.75,brick=m.stage===3
        if(m.kind==='gate'){
          const name=m.label?.length===2?'河西'+m.label:m.label||'河西关'
          // 门墩收在门籍内，楼阁和屋面有独立进深，兼容旧地图只有一格厚的城门。
          parcel(m.x,y,m.z,side,w/6.8,scale,d/4.62,()=>cityGate(name,brick))
          parcel(m.x,y,m.z,side,w/6.82,scale,d>=3?.812:.62,()=>gateTower(name,brick))
          return
        }
        if(m.corner||m.kind==='corner'){
          parcel(m.x,y,m.z,side,w/3.08,scale,d/3.08,()=>{
            box(brick?0xb5ac9e:clay,0,1.91,0,3,3.82,3)
            if(brick)for(let k=0;k<4;k++)at(0,0,k,()=>bond(-1.5,1.5,.433,3.751,1.516,1.516))
            box(brick?0x8c8780:stone,0,.22,0,3.04,.44,3.04)
            box(ink,0,3.822,0,3.08,.176,3.08)
          })
          parcel(m.x,y,m.z,side,w/2.495,scale,d/2.495,()=>{
            house('wall','戍城角楼',0,0,2.28,2.28,0,1,false,3.91)
          })
          return
        }
        const length=w/scale
        parcel(m.x,y,m.z,side,scale,scale,d/2.24,()=>{
          curtain(-length/2,length/2,m.label,brick)
          for(const gate of gates){
            const dist=(side%2?m.z-gate.z:gate.x-m.x)*(side>=2?-1:1)
            const cross=side%2?gate.x-m.x:gate.z-m.z
            if(cross||Math.abs(dist)!==(w+Math.max(gate.w,gate.d))/2||length<3)continue
            const offset=Math.sign(dist)*(length*.5-1.16)
            banner(offset,3.86,0,dist>0?.69:.97)
          }
        })
      }

      function smallCourt(w,d){
        for(const k of signs){
          fence('house','院墙',k*(w/2-.21),d/2-.82,1.18,1,.78)
          fence('house','门墙',k*(w*.25+.26),d/2-.21,w*.5-.82,0,.71)
        }
      }

      // 院角栽一株小树，枝叶收在院籍内，不占用院外林木格。叶子和门楼共用经典城的点叶批次。
      function planter(x,z,key){
        jar(x,z,.648)
        const tone=key%2?[0xc5772d,0xe39a35,0xf3bc54,0xffda85]:[0x697655,0x969053,0xa99855,0xd6b661]
        beam(wood,[x,.539,z],[x-.077,1.645,z],.082)
        for(let i=0;i<7;i++){
          const a=2.39*i+key%5,u=x+.358*Math.cos(a),v=z+.252*Math.sin(a)
          const y=1.63+.122*i
          beam(wood,[x-.053,1.126+i*.081,z],[u,y,v],.038)
          for(let j=0;j<15;j++){
            const r=.27*Math.sqrt(j/15),phi=j*2.407
            leaf(u+Math.cos(phi)*r,y+.21*Math.sin(i+j*4.33),v+Math.sin(phi)*r*.71,
              tone[(j+i*3)%4],.061+(j%7)*.016)
          }
        }
      }

      function yard(w,d,key){
        const z=d*.5-.784,mode=key%5
        // 进门的石板留缝，前院尺度较小的房子只留两块。
        for(let i=0;i<3;i++)paving(0,d*.5-.283-i*.397,.772,.372,.024,i===1?0xdac3a6:0xd3b795)
        if(mode===0||mode===3)smallCourt(w,d)
        if(mode===2){
          const a=-w*.5+.307,b=a+1.32
          for(const x of [a,b])beam(wood,[x,.017,z+.209],[x,1.269,z+.209],.058)
          beam(pine,[a-.063,1.241,z+.209],[b+.07,1.241,z+.209],.064)
          for(let i=0;i<2;i++){
            const x=a+.11+.573*i,f=z+.24
            quad([x,1.261,f],[x+.491,1.261,f],[x+.475,.48+i*.126,f+.067],[x,.44+i*.126,f+.04],
              i?0xcf9b73:0x637b78)
          }
        }else jar(-w*.5+.777,z-.147,.54)
        if(mode===0||mode===1||mode===2)planter(w*.5-.985,z,key)
        else {
          const x=w*.5-.864
          for(const k of signs)box(stone,x+k*.266,.174,z,.134,.348,.388)
          box(0xb09677,x,.381,z,.867,.122,.483)
          jar(x-.636,z+.213,.415)
        }
      }

      function granary(w,d,name){
        house('store',name,0,-.54,w-1,d-2)
        const front=d*.5-.62
        for(const k of signs){
          const x=(w/2-.79)*k
          box(wood,x,.126,front,.91,.25,.74)
          for(let i=0;i<3;i++){
            const u=x+k*(i===2?0:i*.42-.21)
            const y=i===2?.65:.39
            ball(i===1?0xc49254:0xd7b276,u,y,front,.54,.343,.69)
            beam(wood,[u-.167,y+.108,front+.072],[u+.167,y+.108,front+.072],.041)
          }
        }
        box(ink,0,1.15,d*.5-1.39,1.02,.31,.051)
        plaque(name,0,1.15,d*.5-1.352,.99,.28)
      }

      function garrison(w,d){
        house('camp','西营',-.15,-.54,w-1.26,d-2.09)
        const z=d/2-.57
        banner(-w/2+.46,0,z,.82)
        for(const x of [.54,1.52]){
          box(wood,x,.405,z,.095,.81,.096)
          beam(wood,[x,.304,z],[x,.018,z+.304],.081)
          beam(wood,[x,.304,z],[x,.018,z-.304],.081)
        }
        for(const y of [.23,.65])box(ink,1.03,y,z,1.24,.097,.09)
        for(let i=0;i<5;i++){
          const x=.659+i*.19,h=1.32+i%2*.09
          beam(pine,[x,0,z-.13],[x,h,z+.141],.047)
          quad([x-.081,h-.146,z+.12],[x,h+.151,z+.189],[x+.081,h-.146,z+.12],
            [x,h-.074,z+.06],slate)
          box(red,x,h-.174,z+.108,.066,.108,.053)
        }
      }

      // 草堂与土坯屋保留低矮的茅檐。草束顺坡搭接，在明暗两侧留出露木、墙脚和门槛。
      function cottage(w,d,office,key){
        const a=w*.5-.55,b=d*.5-.99,z=-.47,h=office?1.62:1.27
        box(0xb79570,0,.113,z,a*2+.17,.226,b*2+.13)
        box(office?0xe1bf90:0xd3a571,0,h*.5,z,a*2,h,b*2)
        box(wood,0,h-.094,z,a*2+.16,.124,b*2+.18)
        for(const k of signs){
          for(const j of signs)box(wood,k*a,h*.5,z+j*b,.123,h,.136)
          const edge=a+.32,depth=b+.34
          const start=(x,t)=>[x,h+.718*(1-t),z+k*depth*t]
          quad(start(-edge,0),start(edge,0),start(edge,1),start(-edge,1),0x936439)
          const n=Math.ceil(edge*2/.135)
          for(let i=0;i<n;i++){
            const x=(i/n-.5)*2*edge
            const tip=1.012+((i*7+key)%9)*.007
            const tone=[0xc49659,0xd9af69,0xd0a461,0xcb9c5b][(key+i*3)%4]
            const t=(dx,u)=>[x+dx,h+.052+.722*(1-u),z+k*depth*u]
            quad(t(0,0),t(.14,0),t(.154,tip),t(.008,tip),tone)
            if(i%4===0)beam(wood,t(.04,0),t(.053,tip-.13),.05)
          }
          for(const t of [.37,.81])beam(0x997448,start(-edge,t),start(edge,t),.14)
          const gable=(v,u)=>[k*a,h+u,z+v]
          quad(gable(-b,0),gable(-.035,.704),gable(.035,.704),gable(b,0),clay)
          beam(wood,gable(-b,0),gable(0,.69),.078)
          beam(wood,gable(b,0),gable(0,.69),.078)
          lattice(k*(a*.628),h*.537,z+b,.625,.52,wood,false,true,false)
        }
        box(0x97643c,0,h+.745,z,2*a+.92,.145,.17)
        const f=z+b
        box(ink,0,h*.48,f+.023,.747,h*.901,.071)
        for(const k of signs){
          box(wood,k*.174,h*.46,f+.071,.327,h*.813,.042)
          box(pine,k*.368,h*.5,f+.075,.073,h,.135)
        }
        box(stone,0,.093,f+.229,1.02,.161,.34)
        if(office){
          box(ink,0,h-.161,f+.168,1.27,.37,.081)
          plaque('里正草堂',0,h-.161,f+.217,1.21,.333)
          for(const k of signs)lantern(k*.89,h-.258,f+.237,.131)
          banner(-a+.22,0,f+.83,.769)
          box(wood,a-.49,.55,f+.787,1.09,.092,.52)
          for(const k of signs)box(wood,a-.49+k*.43,.26,f+.787,.071,.52,.406)
          box(0xf0d8ac,a-.49,.601,f+.784,.636,.025,.36)
        }else{
          jar(-a+.265,f+.627,.513)
          jar(-a+.826,f+.731,.698)
          for(let i=0;i<6;i++)beam(i%2?wood:pine,[a-.691,.087+.142*(i/2|0),f+.496+i%2*.219],
            [a+.08,.087+.142*(i/2|0),f+.496+i%2*.219],.176)
        }
      }

      function tent(){
        const p=(i,r,y)=>[Math.sin(i*Math.PI/9)*r,y,Math.cos(i*Math.PI/9)*r-.295]
        for(let i=0;i<18;i++){
          const j=i+1
          const felt=(r1,y1,r2,y2,tone)=>quad(p(i,r1,y1),p(j,r1,y1),p(j,r2,y2),p(i,r2,y2),tone,i%2?1.04:.95)
          felt(1.416,.018,1.371,1.207,0xd6c3a2)
          felt(1.438,.03,1.435,.19,0xa58565)
          felt(1.441,1.171,.364,2.005,0xd4b78d)
          felt(1.442,1.036,1.441,1.177,0x704433)
          felt(1.45,1.091,1.45,1.135,0xd09b61)
          felt(.379,1.994,.376,2.125,wood)
          quad(p(i,.376,2.119),p(j,.376,2.119),p(j,.02,2.119),p(i,.02,2.119),ink)
          beam(0xa18767,p(i,.36,2.018),p(i,1.45,1.181),.024)
          if(i%3===1||i===17){
            beam(wood,p(i,1.42,1.163),p(i,1.633,.037),.041)
            beam(wood,p(i,1.633,0),p(i,1.633,.182),.096)
          }
        }
        box(ink,0,.552,1.116,.891,1.104,.121)
        for(const k of signs){
          box(wood,k*.425,.554,1.176,.072,1.108,.088)
          box(0x90573b,k*.191,.539,1.185,.372,1.017,.051)
        }
        box(pine,0,1.123,1.214,1.021,.093,.17)
        box(0x8e5946,0,.05,1.448,.836,.09,.433)
        jar(1.11,1.107,.643)
      }

      function stall(){
        const cloth=0x648183
        for(const k of signs){
          box(wood,k*1.31,.86,.21,.09,1.72,.097)
          beam(wood,[1.38*k,1.53,1.01],[1.38*k,1.89,-.63],.088)
          beam(wood,[1.31*k,1.27,.21],[1.38*k,1.57,.756],.077)
        }
        for(let i=0;i<9;i++){
          const x=i*.322-1.45,y=1.301+.06*(i%2)
          quad([x,1.89,-.63],[x+.322,1.89,-.63],[x+.322,1.53,1.01],[x,1.53,1.01],cloth,.96+.048*(i%3))
          quad([x,1.53,1.01],[x+.322,1.53,1.01],[x+.312,y,1.01],[x,y,1.01],cloth)
          box(pine,x+.157,.31,.446,.299,.62,.67)
          for(let j=0;j<3;j++)ball([0xc56634,0xe9aa45,0x849555][i/3|0],x+.149,.746,.24+j*.21,.204,.209)
        }
        box(wood,0,.636,.43,2.946,.079,.821)
        jar(-1.573,-.41,.636)
      }

      function well(){
        const p=(i,r,y)=>[r*Math.cos(i*Math.PI/8),y,r*Math.sin(i*Math.PI/8)]
        for(let i=0;i<16;i++){
          const a=i+.012,b=i+.988,r=1.49+.077*Math.cos(i*4)
          quad(p(a,.763,.022),p(b,.763,.022),p(b,r,.022),p(a,r,.022),i%3?0xd5bda1:0xdac3aa)
          const c=i%2?0xa68f74:stone
          quad(p(i,.81,.01),p(i+1,.81,.01),p(i+1,.81,.69),p(i,.81,.69),c)
          quad(p(i,.81,.69),p(i+1,.81,.69),p(i+1,.615,.69),p(i,.615,.69),0xceb799)
          quad(p(i,.615,.69),p(i+1,.615,.69),p(i+1,.615,.16),p(i,.615,.16),0x544d43)
        }
        paving(0,0,1.265,1.265,.17,0x577c79)
        for(const k of signs){
          box(wood,k*.929,.82,0,.127,1.64,.146)
          box(stone,k*.929,.155,0,.27,.31,.286)
          beam(wood,[k*.929,1.22,0],[k*.929,.04,.581],.062)
        }
        beam(wood,[-1.06,1.467,0],[1.213,1.467,0],.18)
        beam(wood,[1.168,1.467,0],[1.168,1.074,0],.079)
        beam(wood,[1.168,1.074,0],[1.427,1.074,0],.071)
        beam(0xad875a,[-.223,1.467,0],[.213,1.467,0],.254)
        beam(ink,[0,1.47,.102],[0,.222,.102],.03)
        jar(.93,1.078,.741)
      }

      for(const m of marks){
        const side=m.rotation??((m.kind==='gate'||m.kind==='wall')&&m.d>m.w?1:0)
        const w=side%2?m.d:m.w,d=side%2?m.w:m.d
        const y=layout.heightAt?.(m.x,m.z)??0
        const key=(Math.abs(Math.imul(m.x+147,2767)^Math.imul(m.z+157,32833)^(layout.config?.seed||0))%2147483646)+1
        reseed(key)
        const name=m.label||'河西'
        if(m.kind==='gate'||m.kind==='wall'||m.kind==='corner'){
          defence(m,y,side,w,d)
          continue
        }
        if(m.kind==='temple'){
          parcel(m.x,y,m.z,side,w/4.34,.729,d/4.34,()=>pagoda(0,0))
          continue
        }
        const scale=.75,W=w/scale,D=d/scale
        parcel(m.x,y,m.z,side,scale,scale,scale,()=>{
          switch(m.kind){
            case 'shop':
            case 'inn':{
              const upper=!rural&&(m.kind==='inn'||m.landmark||w>=5||key%(prosperous?2:4)===0)
              house(m.kind,name,0,-.241,W-1.281,D-1.66,0,upper?2:1,upper)
              if(!rural&&(w>=5||upper))jar(W*.5-.488,D*.5-.534,.59)
              if(prosperous&&upper)jar(-W*.5+.534,D*.5-.518,.49)
              break
            }
            case 'house':{
              if(rural&&((key>>>8)%4!==0)){cottage(W,D,false,key);break}
              const upper=!rural&&key%(prosperous?3:6)===0
              house('house',name,0,-.53,W-1.003,D-2.058,0,upper?2:1)
              yard(W,D,key)
              break
            }
            case 'yamen':
              if(name==='里正草堂')cottage(W,D,true,key)
              else {
                house('yamen',name,0,-.393,W-1.298,D-2.007,0,1,true)
                stairs(0,D*.5-.506,1.555)
                smallCourt(W,D)
                for(const k of signs)planter(k*(W*.5-.98),D*.5-.81,key)
              }
              break
            case 'camp':garrison(W,D);break
            case 'store':granary(W,D,name);break
            case 'tent':tent();break
            case 'hut':cottage(W,D,false,key);break
            case 'stall':stall();break
            case 'well':well();break
          }
        })
      }
    }
  }
  root.inkTownHandles=inkTownHandles
  root.makeInkTown=makeInkTown
})(window)
