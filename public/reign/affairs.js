// 在各模块共用的县情上产生案卷。公文只存编号和证据，受理时重新校验职权及预算。
(function(root){
  'use strict';
  const posts={self:'亲自裁决',civil:'主簿杜蘅',marshal:'县尉韩峥'};
  const subjects={
    lease:['东市争契','market','东市牙人强收铺租，百姓持半张旧契来诉。里正却说早已议定新价。'],
    raid:['驼铃夜警','garrison','西营烽火两起，驼商请兵护送。守军若出关，城防便会空虚。'],
    flood:['北滩桥险','ford','融雪冲走了几段木板。商队正等着过河，沿岸工户盼县里发工钱。'],
    cut:['上游截水','mill','上游临泽县新筑土堰，本县渠尾断水。柳湾父老在衙前等候答复。'],
    famine:['仓前请粟','stores','粮行囤货，城外来了十几户背井离乡的人。仓吏请示是否开仓。'],
    levy:['秋赋催征','court','州里限期催缴秋赋。若把今年的缺额摊入里甲，各乡很难留够种粮。'],
    winter:['冬营缺衣','garrison','风雪封了西道。戍卒棉衣迟迟不到，守将将领粮凭据送到了县衙。'],
    migrant:['城东安家','plot','驿站有木匠和脚夫携眷前来。东坊能容多少人，要看县里已建成的屋舍。'],
    caravan:['商路新约','east','外地商队愿改走河西，要求县里派人巡护沿途水井。']
  };
  function init(s){
    Object.assign(s,{officer:'self',fund:0,salaryTotal:0,dividendTotal:0,petitions:[],reply:0,handled:0,missed:0,cut:0});
  }
  function docket(s){
    const dry=s.irrigated<85 || s.drought;
    return {35:s.scenario==='border'?'raid':'lease',77:s.year%2?'migrant':'flood',
      112:'cut',156:dry?'famine':'caravan',204:s.scenario==='border'?'lease':'raid',
      254:'levy',310:'winter'};
  }
  function plan(s,c){
    const list=[];
    function add(id,title,desc,effect={},extra={}){
      const disabled=Object.entries(effect).some(([k,n])=>['money','grain','privateMoney'].includes(k)&&s[k]+n<0);
      list.push({id,title,desc,effect,disabled:disabled?'钱粮不足':'',...extra});
    }
    switch(c.kind){
      case 'lease':
        if(!c.evidence)add('probe','调取税契','花 12 两核对官契和两名伙计的证言，再行审断。',{money:-12});
        else add('judge','按原契退租','县契盖印早于涨租，判牙人退还多收的租银。民心 +6，治安 +5。',{trust:6,order:5,merit:4});
        add('settle','劝和息诉','本季租银折中，东市暂时复业。治安 +3，民心 −2。',{order:3,trust:-2});
        add('favor','依牙人所言','商行承诺补税 72 两。民心 −9，治安 −4。',{money:72,trust:-9,order:-4});
        break;
      case 'cut':
        if(s.rank>=1)add('divide','敕令两县轮放','以州令开闸，本县复水。出巡堰银 45 两，民心 +6。',{money:-45,trust:6,merit:5});
        else add('report','报州请裁','送呈勘验册，12 日后州里开闸，期间仍受缺水之苦。',{merit:3});
        add('haul','汲井救田','支 92 两、20 石雇人引水，立即补足本县缺口。',{money:-92,grain:-20,trust:4});
        add('wait','忍至秋汛','不出钱粮。秋汛前田间缺水，民心 −6。',{trust:-6,merit:-6});break;
      case 'migrant': {
        const homes=Math.min(12,s.buildings.house*4);
        add('house','拨宅安置','每座自建民居接纳 4 户，至多 12 户。本次接纳 '+homes+' 户，支粮 '+homes*3+' 石，民心 +4。',{homes,grain:-homes*3,trust:4},{disabled:homes?(s.grain<homes*3?'存粮不足':''):'先到城东建民居'});
        add('inn','借宿会馆','支 32 两安置 3 户，民心 +2。',{money:-32,homes:3,trust:2});
        add('turn','发给路引','迁往他县，民心 −2。',{trust:-2});break;
      }
      case 'flood':
        add('bridge','修复便桥','用银 '+(s.buildings.bridge?22:80)+' 两，有自建木桥可借道分流。治安 +5。',{money:s.buildings.bridge?-22:-80,order:5,trust:3});
        add('ford','改用渡船','支粮 18 石，边军帮渡，边防 −4。',{grain:-18,defense:-4});break;
      case 'famine':
        add('feed','开仓收容','拨官粮 80 石，接纳 6 户，民心 +8。',{grain:-80,homes:6,trust:8});
        add('donate','解囊买粮','以私银 32 两接济，民心 +5。',{privateMoney:-32,trust:5});
        add('bar','闭仓守城','保留官粮，民心 −10，治安 −6。',{trust:-10,order:-6});break;
      case 'levy':
        add('remit','足额解送','解送 145 两、60 石。朝廷任务 +14。',{money:-145,grain:-60,merit:14});
        add('spread','加派里甲','不动县库，民心 −11，朝廷任务 +8。',{trust:-11,merit:8});
        add('waive','奏请蠲免','护住乡里种粮，民心 +5，朝廷任务 −10。',{trust:5,merit:-10});break;
      case 'winter':
        add('supply','拨饷制衣','支银 80 两、粮 32 石，边防 +12，朝廷任务 +6。',{money:-80,grain:-32,defense:12,merit:6});
        add('local','就地筹措','乡里代垫，边防 +5，民心 −6。',{defense:5,trust:-6});break;
      case 'caravan':
        add('escort','设驿护商','支 58 两，治安 +7，接纳商户 5 户。',{money:-58,order:7,homes:5,merit:3});
        add('tax','沿途设卡','收关银 86 两，治安 −6，民心 −4。',{money:86,order:-6,trust:-4});break;
      case 'raid': {
        const ready=s.defense+s.buildings.wall+4*s.buildings.gate+(s.frontier?ReignFrontier.bonus(s.frontier):0)>=65;
        add('sortie','出关接应','拨粮 40 石。'+(ready?'城防充足，护回商队，税银 +96，边防 +5。':'守备薄弱，城内失窃，治安 −9。'),ready?{grain:-40,money:96,defense:5,merit:8}:{grain:-40,order:-9,defense:-3});
        add('fort',s.frontier&&!s.frontier.stage?'固守村口':'固守城门','用银 55 两加固营防，边防 +10，治安 +3。',{money:-55,defense:10,order:3});
        add('pass','任商旅绕行','边防 −6，朝廷任务 −8。',{defense:-6,merit:-8});break;
      }
    }
    return list;
  }
  const apply=(s,e)=>{for(const [key,n] of Object.entries(e))s[key]+=n};
  function resolve(s,c,id,log,who='亲断'){
    const o=plan(s,c).find(v=>v.id===id&&!v.disabled);
    if(!o)return false;
    apply(s,o.effect);
    if(s.domains&&s.justice)ReignJustice.record(s,subjects[c.kind][0],who,o.title,-(o.effect.money||0),-(o.effect.grain||0));
    if(id==='probe'){c.evidence=true;log('东市原契及证言已收齐。牙人改过租银数目，官印仍在。');return true}
    if(id==='report')s.reply=s.turn+12;
    if(id==='haul'||id==='divide'){s.cut=0;ReignWater.refresh(s)}
    s.petitions.splice(s.petitions.indexOf(c),1);
    s.handled++;s.merit+=2;
    if(id==='judge'||id==='divide')s.influence++;
    log(who+' · '+subjects[c.kind][0]+' · '+o.title+'。'+o.desc);
    return true;
  }
  function daily(s,log){
    const kind=docket(s)[s.day];
    if(kind){
      if(kind==='cut'){s.cut=26;ReignWater.refresh(s)}
      const c={kind,deadline:s.turn+20,evidence:false};
      s.petitions.push(c);
      log('来报 · '+subjects[kind][0]+'。'+subjects[kind][2]);
      if(s.officer!=='self'&&kind!=='cut'){
        const first=plan(s,c).filter(x=>!x.disabled&&x.id!=='probe'&&(!x.effect.money||x.effect.money>=-80)&&!x.effect.privateMoney);
        const score=o=>Object.entries(o.effect).reduce((a,[k,n])=>a+n*({money:.04,grain:.04,trust:s.officer==='civil'?3:1,defense:s.officer==='marshal'?4:1,order:2}[k]??1),0);
        first.sort((a,b)=>score(b)-score(a));
        if(first.length)resolve(s,c,first[0].id,log,posts[s.officer]);
      }
    }
    for(const c of [...s.petitions]){
      if(s.turn<c.deadline)continue;
      s.petitions.splice(s.petitions.indexOf(c),1);
      s.missed++;s.trust-=6;s.order-=6;s.merit-=10;
      if(s.domains&&s.justice)ReignJustice.record(s,subjects[c.kind][0],posts[s.officer],'逾期未结');
      if(['raid','winter'].includes(c.kind))s.defense-=10;
      log(subjects[c.kind][0]+'逾期，民心、治安各减 6，朝廷任务减 10。');
    }
    if(s.reply&&s.turn+1>=s.reply){s.reply=0;s.cut=0;ReignWater.refresh(s);log('州府批回，临泽县撤堰，本县复水。')}
    if(s.day===241&&s.cut){s.cut=0;ReignWater.refresh(s);log('秋汛冲开上游土堰，东渠复水。')}
    if(s.day%30===0){
      s.order-=s.buildings.road>=6?0:1;
      s.defense-=s.frontier?.stage||s.buildings.wall+4*s.buildings.gate>=6?0:1;
      const salary=4+s.rank*2;
      const income=s.fund?(s.order>=60?6:-3):0;
      s.privateMoney+=salary+income;
      s.salaryTotal+=salary;s.dividendTotal+=income;
      log('家书 · 本月俸银 '+salary+' 两'+(s.fund?'，驼行'+(income>0?'分红 6':'亏损 3')+' 两':'')+'。');
    }
  }
  function options(s){
    const list=Object.entries(posts).filter(([id])=>id!==s.officer).map(([id,title])=>({id,title,desc:id==='self'?'每件新案亲自审断。':(id==='civil'?'优先安民。':'优先巩固边防。')+'代办新案，每案最多动用 80 两，不动私产。跨县水案留呈。'}));
    list.push(s.fund?{id:'sell',title:'收回股本',desc:'撤出驼行，收回私银 60 两。'}:{id:'invest',title:'入股驼行',desc:'锁定私银 60 两。月末治安达 60 时分红 6 两，否则亏损 3 两。',disabled:s.privateMoney<60?'私银不足':''});
    list.push({id:'patrol',title:'巡防街巷',desc:'拨银 36 两，治安 +6。每月一次。',disabled:s.patrol===Math.ceil(s.turn/30)?'本月已巡':s.money<36?'银两不足':''});
    if(s.rank>=2)list.push({id:'relay',title:'合修驿道',desc:'岁修用银 100 两、粮 30 石。商路护卫 120 天，治安 +6。',disabled:s.relay===s.year?'本年已修':s.money<100||s.grain<30?'钱粮不足':''});
    if(s.rank>=3)list.push({id:'inspect',title:'巡核属县',desc:'自理盘缠 20 两。朝廷任务 +8，人脉 +2。每年一次。',disabled:s.inspect===s.year?'本年已巡':s.privateMoney<20?'私银不足':''});
    if(s.rank>=4)list.push({id:'deploy',title:'调集边军',desc:'发军粮 100 石，边防 +15。每年一次。',disabled:s.deploy===s.year?'本年已调':s.grain<100?'官粮不足':''});
    return list;
  }
  function act(s,id,log){
    const o=options(s).find(x=>x.id===id&&!x.disabled);
    if(!o)return false;
    if(id==='patrol'){s.patrol=Math.ceil(s.turn/30);s.money-=36;s.order+=6}
    else if(id==='relay'){
      s.relay=s.year;s.money-=100;s.grain-=30;s.order+=6;
      s.market.guardUntil=Math.max(s.market.guardUntil,s.turn+120);
    }
    else if(id==='inspect'){s.inspect=s.year;s.privateMoney-=20;s.merit+=8;s.influence+=2}
    else if(id==='deploy'){s.deploy=s.year;s.grain-=100;s.defense+=15}
    else if(id==='invest'||id==='sell'){s.privateMoney+=s.fund?60:-60;s.fund=60-s.fund}
    else s.officer=id;
    log('官署 · '+o.title+'。'+o.desc);
    return true;
  }
  root.ReignAffairs={init,subjects,posts,plan,resolve,daily,options,act};
})(globalThis);
