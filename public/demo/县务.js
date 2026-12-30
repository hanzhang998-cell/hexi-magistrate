(() => {
  'use strict'
  const $=id=>document.getElementById(id), dialog=$('dialog'),main=dialog.querySelector('main')
  let game=createCounty(),s=game.state,map,speed=0,clock=0,old=performance.now(),lastDay=0,toastTimer
  let view='town'
  const survey=createSurvey($,date,visit)
  const chinese='零一二三四五六七八九'
  function date(day){
    const d=1+(day-1)%30
    return (day<=30?'正月':'二月')+(d<10?'初'+chinese[d]:d===10?'初十':d<20?'十'+chinese[d-10]:d===20?'二十':d<30?'廿'+chinese[d-20]:'三十')
  }
  function notice(str){
    clearTimeout(toastTimer)
    $('notice').textContent=str;$('notice').hidden=false
    toastTimer=setTimeout(()=>$('notice').hidden=true,2700)
  }
  function focus(name){
    view=name
    map?.focus(name)
    const near=name==='canal'||name==='field'
    $('marker').hidden=!near
    $('town').classList.toggle('active',!near);$('canal').classList.toggle('active',near)
    survey.showFields(s,name==='field')
  }
  function setSpeed(n){
    speed=s.ended?0:n
    for (const el of document.querySelectorAll('[data-v]'))el.classList.toggle('selected',Number(el.dataset.v)===speed)
  }
  function refresh(){
    for(const [field,n] of Object.entries({silver:s.money,rice:s.grain,families:s.homes,people:s.trust})){
      $(field).textContent=n.toLocaleString('en-US')
    }
    $('date').textContent='元年 · '+date(s.day)
    $('flow').textContent='下游供水 '+s.flow+'%　'+s.irrigated+'/120 户'
    survey.showFields(s,view==='field')
    const data=s.ended?['县志','结案','东渠春水','这两个月，东渠从 38 户供到 '+s.irrigated+' 户。','查阅结案录']:
      !s.choice?['工房呈报','待批','城东灌渠失修','春耕将至，下游尚有 82 户农家无水灌田。','批阅公文']:
      !s.resolved?['工地呈报','在建','东渠疏浚中',game.report(),'快进至完工']:
      !s.water?['乡民请愿','待批','东渠如何分水',getRoute().title+'已完工。'+game.fieldReport(),'签发分水令']:
      ['工房旬报','施行中','东渠水情','农田得水 '+s.irrigated+' 户，磨坊缴银 '+s.revenue+' 两。二月末结案。','快进至结案']
    ;['from','status','caseTitle','summary'].forEach((id,i)=>$(id).textContent=data[i])
    $('review').textContent=data[4]
    lastDay=s.day
  }
  function show(kicker,title,content){
    main.innerHTML='<div class="kicker">'+kicker+'</div><h2>'+title+'</h2>'+content
    if(!dialog.open)dialog.showModal()
    dialog.scrollTop=0
  }
  const button=(id,label,primary=false)=>'<button class="'+(primary?'primary':'secondary')+'" data-action="'+id+'">'+label+'</button>'
  const pair=(a,b)=>'<div class="actions">'+a+b+'</div>'
  const getRoute=()=>game.project().route
  const getWater=()=>waterChoices.find(w=>w.id===s.water)
  function decree(){
    const first=!s.choice
    const options=first?countyChoices:waterChoices
    show(first?'工房 · 请修城东灌渠':'东渠 · 两方请愿',first?'春水未至':'一渠水，两家用',
      (first?'<p>下游一百二十户，只有三十八户引到了水。请先定修法，再到田间选线。钱粮、工期暂按原线估算。</p>':
       '<p>「渠已通了。下游农户求按时轮灌，磨坊掌柜却想昼夜开磨，愿多缴银钱。请大人定下放水时辰。」</p>')+
      options.map(w=>'<button class="option" data-draft="'+w.id+'"><em>'+
        (first?w.money+' 两 · '+w.grain+' 石 · '+w.days+' 日':'预计 '+game.forecast(w.id).irrigated+' 户获水')+
        '</em><strong>'+w.title+'</strong><span>'+w.desc+'</span></button>').join('')+
      pair(button('inspect','实地察看'),button('dismiss','暂缓批复'))+
      '<p style="font-size:12px;color:#7b6043">'+(first?'正月二十前若未批复，县丞将依原线修复。':'若搁置七日，乡老将先行轮灌。')+'</p>')
  }
  function draft(id){
    if(!s.choice){
      dialog.close()
      $('notice').hidden=true
      return survey.open(game,id)
    }
    const item=waterChoices.find(w=>w.id===id),expected=game.forecast(id)
    const msg='执行后下游约有 <b>'+expected.irrigated+' 户</b> 得水，磨坊每日缴银 <b>'+item.tax+' 两</b>。<br>'+
      '柳湾田 '+expected.fields.willow+' 户，桥头田 '+expected.fields.bridge+' 户，其余各村 '+expected.fields.other+' 户。'
    show('河西县 · 拟令',item.title,'<p>'+item.desc+'</p><div class="badge">'+msg+'</div><p>盖印后即刻施行，县志将记下本次批复。</p>'+
      pair(button('back','改拟'),button('seal-'+id,'盖印施行',true)))
  }
  function visit(id){
    const plot=canalPlots[id],work=game.project(),route=work.route
    const last=route.first==='willow'?'bridge':'willow'
    const land=route.borrowed?'柳湾 '+route.borrowed+' 户借出田边堆料，'+(s.resolved?'已如期归还。':'完工即还。'):'沿驿道施工，未借民田。'
    const order=s.water?getWater().title:s.resolved?'暂按旧例分水':'分段疏浚中'
    show('田间回访　·　'+date(s.day),plot.title+' · '+order,
      '<p>本地 '+plot.homes+' 户，已有 <b>'+s.fields[id]+' 户</b> 引水入田。'+
        (s.fields[id]<plot.homes?'还有 '+(plot.homes-s.fields[id])+' 户缺水。':'这片田已全部得水。')+'</p>'+
      '<div class="badge">下游 '+s.irrigated+' 户得水。保住原有 38 户后，先灌<b>'+canalPlots[route.first].title+
        '</b>，再供其余各村，最后才到'+canalPlots[last].title+'。<br>'+game.fieldReport()+'其余各村 '+s.fields.other+' 户获水。</div>'+
      '<p>'+date(s.start)+'签发「'+work.title+' · '+route.title+'」，已拨 '+work.money+' 两、'+work.grain+' 石。'+land+'</p>'+
      pair(button('book','查阅县志'),button('dismiss','返回田间',true)))
  }
  function archive(){
    show('河西县 · '+date(s.day),'县志 · 东渠记',
      '<p>下游获水 '+s.irrigated+' 户　·　累计赈粮 '+s.relief+' 石</p>'+
      s.log.slice().reverse().map(r=>'<div class="record"><b>'+date(r.day)+'</b><span>'+r.text+'</span></div>').join('')+
      pair(button('inspect','查看东渠'),button('dismiss','合卷',true)))
  }
  function ending(){
    const surplus=s.money-1280,work=game.project()
    show('元年 · 二月末　案卷一','东渠春水 · 结案',
      '<p>本案采用<b>'+work.title+' · '+work.route.title+'</b>，分水依「'+getWater().title+'」执行。'+game.report()+'</p>'+
      '<p>'+game.fieldReport()+'</p>'+
      '<div class="badge">渠尾农田得水　38 户 → <b>'+s.irrigated+' 户</b><br>府库净变动　　<b>'+(surplus>0?'+':'')+surplus+' 两</b>　含磨坊缴银 '+s.revenue+' 两<br>官仓粮食　　　860 石 → <b>'+s.grain+' 石</b><br>民心　　　　　68 → <b>'+s.trust+'</b></div>'+
      '<p>'+(s.flow>=90?'农户捎来一袋新磨的面粉，说是全村凑的谢礼。':s.water==='mills'?'水轮一夜未歇，渠尾的乡老又带着请愿书进了城。':'田里缓过来了，还有几户在等下一轮水。')+'</p>'+
      pair(button('book','追溯决策'),button('reset','换一种治法',true)))
  }
  function menu(){
    show('河西守令 · 试玩','初任县令',
      '<p>本案从正月初一至二月末。选定修法后，点田牌或渠线改拟，盖印才支钱粮。完工后签发分水令，点田牌可回访。按旬发放赈粮，每四户缺水农家需一石粮，不足四户按四户计。</p>'+
      '<div class="badge">左键拖动平移，右键拖动转向，滚轮缩放。<br>空格暂停或继续。按 Esc 退回地图。<br>常速一日 20 秒，可加速或直接快进到下个节点。批阅期间暂停计时。<br>本次试玩不存档，刷新后重新开始。</div>'+
      pair(button('restart','重新开局'),button('dismiss','返回县城',true)))
  }
  function advance(days){
    const done=s.resolved,oldChoice=s.choice,oldWater=s.water
    game.tick(days)
    if(!done&&s.resolved||s.ended||oldChoice!==s.choice||oldWater!==s.water){
      setSpeed(0);clock=0
      if(s.ended)ending()
      else if(s.resolved&&!s.water){focus('field');notice('东渠通水，乡民与磨坊递来请愿书')}
      else notice(s.water?'乡老议定轮灌':'县丞已依旧例代办')
    }
    refresh()
  }
  function reset(){
    survey.close()
    game=createCounty();s=game.state;setSpeed(0);clock=0;focus('town');refresh()
    $('notice').hidden=true;dialog.close()
  }
  function seal(id,route){
    if(!game.act(id,route))return
    survey.close();dialog.close();focus('field');refresh();setSpeed(5);clock=0
    old=performance.now()
    notice(s.water?'分水令已发 · 明日起收缴磨坊税银':getRoute().title+' · 东渠即日开工')
  }
  function cancelPlan(){
    survey.close()
    old=performance.now()
    $('review').focus()
  }
  $('cancelPlan').onclick=cancelPlan
  $('amend').onclick=()=>{survey.close();decree()}
  $('approve').onclick=()=>{
    const plan=survey.draft
    if(plan)seal(plan.id,plan.route.id)
  }
  main.onclick=e=>{
    const el=e.target.closest('button')
    if(!el)return
    if(el.dataset.draft)return draft(el.dataset.draft)
    const a=el.dataset.action
    if(a.startsWith('seal-'))seal(a.slice(5))
    else if(a==='dismiss')dialog.close()
    else if(a==='inspect'){dialog.close();focus(s.choice?'field':'canal')}
    else if(a==='book')archive()
    else if(a==='back')decree()
    else if(a==='reset')reset()
    else if(a==='restart')show('河西县','重新开局？','<p>本次治水记录将清空。</p>'+pair(button('dismiss','取消'),button('reset','重新开局',true)))
  }
  $('close').onclick=()=>dialog.close()
  $('review').onclick=()=>{
    if(s.ended)return ending()
    if(!s.choice||(s.resolved&&!s.water))return decree()
    advance((s.water?60:s.finish)-s.day)
  }
  $('town').onclick=()=>focus('town')
  $('canal').onclick=()=>focus(s.choice?'field':'canal')
  $('bookBtn').onclick=archive
  $('menuBtn').onclick=menu
  $('plus').onclick=()=>map?.zoom(.81)
  $('minus').onclick=()=>map?.zoom(1.22)
  $('fs').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{notice('浏览器未允许全屏，可使用 F11')}
  }
  document.querySelectorAll('[data-v]').forEach(el=>el.onclick=()=>setSpeed(+el.dataset.v))
  document.onkeydown=e=>{
    if(dialog.open||e.ctrlKey||e.metaKey||e.altKey)return
    if(survey.draft){
      if(e.key==='Escape')cancelPlan()
      return
    }
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)setSpeed(speed?0:1)}
    if(e.key==='Escape')menu()
  }
  function frame(now){
    const elapsed=Math.max(0,now-old);old=now
    if(!document.hidden&&!dialog.open&&!survey.draft&&speed&&!s.ended){
      clock+=elapsed*speed/20000
      while(clock>=1&&speed){clock--;advance(1)}
    }
    if(s.day!==lastDay)refresh()
    if(!dialog.open&&(!map||map.draw(now,s,survey.draft?$('surveyArea'):null)))survey.align(map)
    requestAnimationFrame(frame)
  }
  document.addEventListener('visibilitychange',()=>{old=performance.now()})
  refresh()
  try{
    map=createLandscape(THREE,$('world'));map.draw(performance.now()+34,s)
  }catch(err){
    console.error(err);map=null;document.body.classList.add('flat');$('fallback').hidden=false
  }
  $('loading').hidden=true
  requestAnimationFrame(frame)
})()
