// 东渠的户数和分水顺序沿用六十日水案。官库、私账由全县日历统一记流水。
(function (root) {
  'use strict';

  const agents = {
    self:    { name:'县令亲办', money:240, grain:16, days:8, flow:98, note:'亲点石匠，赶在春耕前通水。' },
    honest:  { name:'县丞沈衡', money:156, grain:32, days:11, flow:92, note:'清廉能干，善用乡匠，工期稍长。' },
    corrupt: { name:'工房秦茂', money:184, grain:24, days:9, flow:97, note:'精于营造，历次领料单都由亲信签字。' }
  };
  const routes = {
    original: { name:'原线疏浚', money:0, grain:0, days:0, flow:0, first:'willow', borrowed:6 },
    bypass:   { name:'沿驿道绕行', money:36, grain:8, days:3, flow:4, first:'bridge', borrowed:0 }
  };
  const policies = {
    fair:  { name:'上下游轮灌', tax:1, diverted:0 },
    mills: { name:'磨坊优先', tax:4, diverted:24 }
  };
  const plots = { willow:24, bridge:18, other:78 };
  const noop = () => {};

  function openCase(s, first) {
    const w = s.water;
    // 大灾开局另开三里深渠。历年修复保留旧线、旧经办人与已履行的契约。
    Object.assign(w, {
      year:s.year, status:'draft', page:'main', repair:!first, severe:first && s.scenario==='drought',
      base:first?38:Math.min(68,w.intake), oldRoute:w.route, deadline:s.turn+19,
      phased:false, paid:0, balance:0, start:0, finish:0, worked:0, policy:'', tax:0,
      borrowed:0, rotateUntil:0, grantAt:0, grant:0, donated:0, audit:false, missing:0, recovered:0, patched:false
    });
    refresh(s);
  }

  function init(s) {
    if(s.water)return;
    s.cut??=0;
    s.water={
      agent:'honest', agentName:agents.honest.name, route:'original', lastDay:0, cases:0,
      guild:'open', gift:'open', gifts:0, sponsorship:0, donations:0, grants:0,
      revenue:0, totalPaid:0, grainSpent:0, recoveredTotal:0, lastWork:0, history:[]
    };
    openCase(s,true);
  }

  // 其余村原有的 38 户先保水，然后引入近田、其余村新田、远田。截水扣在总闸。
  function supply(s, intake, route) {
    const cut=Math.max(0,Math.floor(s.cut || 0));
    const irrigated=Math.max(0,Math.min(120,intake)-cut);
    const first=routes[route].first, last=first==='willow'?'bridge':'willow';
    const fields={willow:0,bridge:0,other:0};
    fields[first]=Math.min(plots[first],Math.max(0,irrigated-38));
    fields.other=Math.min(plots.other,irrigated-fields[first]);
    fields[last]=irrigated-fields[first]-fields.other;
    return {fields,irrigated};
  }
  const report = f => '柳湾 '+f.willow+'/24 户，桥头 '+f.bridge+'/18 户，其余各村 '+f.other+'/78 户';
  const capacity = (agent,route) => Math.min(100,agents[agent].flow+routes[route].flow);
  const loss = w => w.agent==='corrupt'&&!w.patched ? 16 : 0;
  const intake = (w,diverted) => Math.round(1.2*(capacity(w.agent,w.route)-loss(w)-diverted));

  function estimate(w,agent,route) {
    const a=agents[agent], r=routes[route];
    const money=(w.repair?Math.ceil(a.money*.6):a.money)+r.money+(w.severe?760:0);
    const grain=(w.repair?Math.ceil(a.grain*.65):a.grain)+r.grain;
    const days=a.days+r.days+(w.phased?4:0);
    return {money,grain,days,borrowed:r.borrowed};
  }

  // 拟令按吏员呈报的图样估算，不能在盖印前从预览反查隐蔽的工料缺口。
  function quote(s,agent=s.water.agent,route=s.water.route) {
    if(!Object.hasOwn(agents,agent)||!Object.hasOwn(routes,route))return null;
    const w=s.water, q=estimate(w,agent,route);
    const due=w.phased?Math.ceil(q.money/2):q.money;
    return {...q,agent,route,due,balance:q.money-due,finish:s.turn+q.days,
      affordable:s.money>=due&&s.grain>=q.grain,
      ...supply(s,Math.round(1.2*capacity(agent,route)),route)};
  }
  function forecast(s,id) {
    if(!Object.hasOwn(policies,id))return null;
    const w=s.water, policy=policies[id];
    const flow=w.status==='draft'?capacity(w.agent,w.route):capacity(w.agent,w.route)-loss(w);
    const result=supply(s,Math.round(1.2*(flow-policy.diverted)),w.route);
    return {...result,tax:result.irrigated?policy.tax:0};
  }
  function refresh(s,turn=s.turn) {
    const w=s.water;
    let amount=w.base;
    if(w.status==='settled')amount=intake(w,policies[w.policy].diverted);
    else if(w.status==='divide')amount=intake(w,12);
    else if(w.status==='building'||w.status==='balance'){
      const q=estimate(w,w.agent,w.route);
      amount+=Math.round((intake(w,12)-w.base)*w.worked/q.days);
    }
    if(turn<w.rotateUntil)amount=Math.max(amount,w.base+21);
    w.intake=amount;
    const base=supply(s,amount,w.status==='draft'?w.oldRoute:w.route);
    Object.assign(s,s.domains&&s.watershed?ReignWatershed.allocate(s,base):base);
    w.tax=w.policy&&s.irrigated?policies[w.policy].tax:0;
  }

  // 商会出资只在首案出现，州拨每案最多一次。两项合计不超过最便宜的修法。
  function funding(s) {
    const w=s.water, minimum=estimate(w,'honest','original').money;
    return {
      subsidy:Math.min(180,Math.floor(minimum*.58)),
      sponsor:Math.min(210,Math.floor(minimum*.42)),
      donation:Math.min(80,s.privateMoney)
    };
  }
  function pay(s,money) {
    s.money-=money;
    s.water.paid+=money;
    s.water.totalPaid+=money;
  }
  function seal(s,turn,log) {
    const w=s.water,q=quote(s);
    if(!q.affordable)return false;
    pay(s,q.due);
    s.grain-=q.grain;
    w.grainSpent+=q.grain;
    Object.assign(w,{status:'building',start:turn,finish:turn+q.days,balance:q.balance,
      page:'main',borrowed:q.borrowed,deadline:0});
    if(w.guild==='open')w.guild='declined';
    if(w.gift==='open')w.gift='declined';
    if(q.borrowed)s.trust-=2;
    log(w.agentName+'奉印'+routes[w.route].name+'，限 '+q.days+' 日。拨 '+q.due+' 两、粮 '+q.grain+' 石。'+
      (q.balance?'后段待付 '+q.balance+' 两。':'')+(q.borrowed?'暂借柳湾 6 户田边。':'免借民田。'));
    refresh(s,turn);
    return true;
  }
  function resume(s,turn,log) {
    const w=s.water;
    if(s.money<w.balance)return false;
    pay(s,w.balance);
    log('支付尾款 '+w.balance+' 两，'+w.agentName+'接续后段。');
    w.balance=0;
    w.deadline=0;
    w.status='building';
    w.page='main';
    w.finish=turn+estimate(w,w.agent,w.route).days-w.worked;
    return true;
  }
  function distribute(s,id,turn,log) {
    const w=s.water;
    if(w.status==='divide'){
      s.trust+=id==='fair'?5:-4;
      w.cases++;
    }
    w.status='settled';
    w.deadline=0;
    w.policy=id;
    w.changed=turn;
    refresh(s,turn);
    log(policies[id].name+'，'+report(s.fields)+'。磨坊每日缴银 '+w.tax+' 两。');
    return true;
  }

  function act(s,id,log=noop) {
    if(s.ending || typeof id!=='string')return false;
    const w=s.water, draft=w.status==='draft', balance=w.status==='balance';
    const done=w.status==='settled', divide=w.status==='divide';
    if(draft||balance){
      if(id==='back'||id==='funds'||id==='edit'&&draft){
        const page=id==='back'?'main':id;
        if(w.page===page)return false;
        w.page=page;
        return true;
      }
      if(id==='donate'&&s.privateMoney>0&&!w.donated){
        const amount=funding(s).donation;
        s.privateMoney-=amount;
        s.money+=amount;
        w.donated=amount;
        w.donations+=amount;
        log('私账捐银 '+amount+' 两，府库同额收讫，列入东渠筹款。');
        return true;
      }
      if(id==='grant'&&!w.grantAt&&!w.grant){
        w.grantAt=s.turn+6;
        log('上书请拨修渠银 '+funding(s).subsidy+' 两，六日后回文。');
        return true;
      }
      if(id==='pay'&&balance)return resume(s,s.turn,log);
      if(!draft)return false;
      if(Object.hasOwn(agents,id)&&id!==w.agent){
        w.agent=id;
        w.agentName=agents[id].name;
        return true;
      }
      if(Object.hasOwn(routes,id)&&id!==w.route){w.route=id;return true;}
      if(id==='phase'){w.phased=!w.phased;return true;}
      if(id==='seal')return seal(s,s.turn,log);
      if(id==='rotate'&&s.grain>=8&&s.turn>=w.rotateUntil){
        s.grain-=8;
        w.grainSpent+=8;
        w.rotateUntil=s.turn+20;
        w.deadline=w.rotateUntil;
        w.page='main';
        refresh(s);
        log('拨粮 8 石，乡老轮班汲水二十日。'+report(s.fields)+'。');
        return true;
      }
      if(w.guild==='open'&&(id==='guild'||id==='declineguild')){
        w.guild=id==='guild'?'accepted':'declined';
        if(id==='guild'){
          w.sponsorship=funding(s).sponsor;
          s.money+=w.sponsorship;
          log('商会出资 '+w.sponsorship+' 两入府库，沿渠货栈得优先购地权。');
        }else log('驳回商会修渠契约，沿渠土地照旧发卖。');
        return true;
      }
      if(w.gift==='open'&&(id==='gift'||id==='declinegift')){
        w.gift=id==='gift'?'accepted':'declined';
        if(id==='gift'){
          s.privateMoney+=60;
          w.gifts+=60;
          log('私账收下商会私礼 60 两。会首留有往来书信。');
        }else log('退还商会私礼，未动公帑。');
        return true;
      }
    }
    if(divide||done){
      if(Object.hasOwn(policies,id)&&id!==w.policy&&(divide||s.turn>=w.changed+30))
        return distribute(s,id,s.turn,log);
      if(id==='audit'&&!w.audit){
        w.audit=true;
        w.missing=loss(w)?Math.floor(w.paid/4):0;
        log(w.missing?'核对料票与渠尺，秦茂虚列石料 '+w.missing+' 两，渠床渗漏。':'料票、渠尺和支银相符。');
        return true;
      }
      if(id==='recover'&&w.audit&&w.missing>w.recovered){
        const amount=w.missing-w.recovered;
        s.money+=amount;
        w.recovered+=amount;
        w.recoveredTotal+=amount;
        log('追缴秦茂侵吞的 '+amount+' 两入府库，渠床仍待补砌。');
        return true;
      }
      if(id==='patch'&&w.recovered&&!w.patched&&s.money>=w.recovered){
        s.money-=w.recovered;
        w.totalPaid+=w.recovered;
        w.patched=true;
        refresh(s);
        log('县丞按验单补砌漏段，支银 '+w.recovered+' 两。'+report(s.fields)+'。');
        return true;
      }
    }
    return false;
  }

  const byRule=w=>w.agent==='honest'&&w.route==='original'&&!w.phased;
  function draftTerm(s) {
    const w=s.water, remaining=w.deadline-s.turn;
    if(remaining<=0)return (w.rotateUntil?'临时轮灌已停':'春耕之期已过')+'，东渠仍待亲批。可另筹钱粮或再议轮灌。';
    return (w.rotateUntil?'临时轮灌还剩 ':'距春耕 ')+remaining+' 日。'+
      (byRule(w)?'届时钱粮足够，县丞将按旧例代办。':'此案已改拟，须亲自盖印。');
  }

  function daily(s,log=noop) {
    const w=s.water;
    if(s.ending||w.lastDay>=s.turn)return;
    w.lastDay=s.turn;
    const next=s.turn+1;
    refresh(s);
    if(w.tax){
      s.money+=w.tax;
      w.revenue+=w.tax;
    }
    if(w.grantAt&&next>=w.grantAt){
      w.grant=funding(s).subsidy;
      w.grants+=w.grant;
      w.grantAt=0;
      s.money+=w.grant;
      log('州衙批复，拨到修渠银 '+w.grant+' 两，已入府库。');
    }
    const draftDue=w.status==='draft'&&w.deadline>0&&next>=w.deadline;
    if(draftDue){
      // 逾期只按原线清廉县丞的旧例代办，不代签商会契约或未经批准的改线。
      w.deadline=0;
      if(byRule(w)&&quote(s).affordable){
        log((w.rotateUntil?'临时轮灌期满':'春耕在即')+'，县丞按旧例代办。');
        seal(s,next,log);
      }else log(draftTerm(s));
    }else if(w.status==='building'){
      const q=estimate(w,w.agent,w.route);
      w.lastWork=s.turn;
      w.worked++;
      if(w.balance&&w.worked>=Math.ceil(q.days/2)){
        w.status='balance';
        w.deadline=next+7;
        log('前段已通，尾款 '+w.balance+' 两待拨。七日后余银充足则依原契续建。');
      }else if(w.worked>=q.days){
        w.status='divide';
        w.deadline=next+7;
        w.finish=next;
        if(w.borrowed)s.trust+=2;
        w.borrowed=0;
        w.rotateUntil=0;
        refresh(s,next);
        log(w.agentName+'报东渠完工，借地已清，暂按旧例分水。'+report(s.fields)+'。');
      }
    }else if(w.status==='balance'&&next>=w.deadline&&s.money>=w.balance){
      resume(s,next,log);
    }else if(w.status==='divide'&&next>=w.deadline){
      log('分水已待七日，乡老依次开闸。');
      distribute(s,'fair',next,log);
    }
    refresh(s,next);
    if(!draftDue&&next===w.rotateUntil)log('临时轮灌已停，按已修渠段供水。'+report(s.fields)+'。');
  }

  function newYear(s,log=noop) {
    const w=s.water;
    if(s.ending)return;
    if(s.drought&&w.status==='settled'&&w.year<s.year){
      w.history.push({year:w.year,agent:w.agentName,route:w.route,policy:w.policy,paid:w.paid,
        audit:w.audit,missing:w.missing,recovered:w.recovered,patched:w.patched});
      openCase(s,false);
      log('旱季再临，东渠积沙，旧案移入水册。'+w.agentName+'呈请复修。');
    }else refresh(s);
  }

  function shortfall(s,due,grain=0) {
    const gaps=[];
    if(s.money<due)gaps.push('缺银 '+(due-s.money)+' 两');
    if(s.grain<grain)gaps.push('缺粮 '+(grain-s.grain)+' 石');
    return gaps.join('，');
  }
  function price(q) {
    return q.money+' 两、'+q.grain+' 石，'+q.days+' 日，轮灌预计 '+q.irrigated+' 户。';
  }
  function options(s) {
    const w=s.water;
    if(s.ending||w.status==='building')return [];
    const rows=[];
    function add(group,id,title,desc,disabled='') {
      rows.push({group,id,title,desc,disabled});
    }
    if(w.status==='draft'||w.status==='balance'){
      const q=quote(s),draft=w.status==='draft';
      const sealOption=()=>{
        if(draft)add('签发','seal','盖印开工',w.agentName+' · '+routes[w.route].name+'。今拨 '+q.due+
          ' 两、'+q.grain+' 石，限 '+q.days+' 日。'+(q.balance?'尾款 '+q.balance+' 两。':''),
          shortfall(s,q.due,q.grain));
        else add('续建','pay','拨付尾款','付 '+w.balance+' 两，余下 '+(q.days-w.worked)+' 日完工。',shortfall(s,w.balance));
      };
      if(w.page==='main')sealOption();
      if(w.page==='edit'){
        for(const [id,r] of Object.entries(routes)){
          const plan=quote(s,w.agent,id);
          add('支渠选线',id,r.name,(r.borrowed?'柳湾先得水，借 6 户田边。':'桥头先得水，免借民田。')+
            price(plan),w.route===id?'已选':'');
        }
        for(const [id,a] of Object.entries(agents)){
          add('经办人',id,a.name,a.note+price(quote(s,id)),w.agent===id?'已选':'');
        }
      }else if(draft)add('修渠','edit','改拟修渠令','选择路线、经办人、分期施工或先行轮灌。');

      if(w.page==='funds'){
        const f=funding(s);
        if(w.guild==='open'){
          add('商会契约','guild','接受公助','收 '+f.sponsor+' 两进府库，许货栈沿渠优先购地。商会可能抬价。');
          add('商会契约','declineguild','拒绝公助','不让出沿地购置权，另筹渠款。');
        }
        if(w.gift==='open'){
          add('商会私礼','gift','收下私礼','私账入银 60 两，商家握有书信。与公助分开议决。');
          add('商会私礼','declinegift','退回私礼','不入私账，商会公助的决定不变。');
        }
        if(!w.grant&&!w.grantAt)add('另筹银两','grant','上书请拨','州府六日后拨银 '+f.subsidy+' 两，本案仅一次。');
        if(!w.donated)add('另筹银两','donate','捐俸济工','从私账划 '+f.donation+' 两给府库，本案仅一次。',f.donation?'':'私账无银');
      }else if(w.guild==='open'||w.gift==='open'){
        add('修渠','funds','筹款与商会','分议商会契约和私礼，或申请拨款、捐俸济工。');
      }else{
        const methods=[!w.grant&&!w.grantAt&&'上书请拨',!w.donated&&'捐俸济工'].filter(Boolean);
        if(methods.length)add('修渠','funds',draft?'另筹渠款':'筹措尾款',methods.join('，或')+'。');
        else add('修渠','funds','核对筹款','本案已请拨并捐俸。查看筹款进度。');
      }
      if(w.page!=='main'){
        if(draft){
          add('缓急','phase',w.phased?'改为一次付清':'分两期施工',w.phased?'缩短四日，开工付全款。':
            '首付 '+Math.ceil(q.money/2)+' 两和全部工粮。工期加四日，半程等尾款。');
          add('缓急','rotate','临时轮灌','用粮 8 石，乡老汲水二十日，另保 21 户。其间仍可开工。',
            w.rotateUntil>s.turn?'正在汲水':shortfall(s,0,8));
        }
        sealOption();
        add('文书','back','回到案首','保留当前拟令与已办款项。');
      }
      return rows;
    }
    if(w.status==='divide'||s.turn>=w.changed+30){
      for(const [id,policy] of Object.entries(policies)){
        if(w.policy===id)continue;
        const q=forecast(s,id);
        add('分水',id,policy.name,'实灌 '+q.irrigated+' 户，'+report(q.fields)+'。磨坊日税 '+q.tax+' 两。');
      }
    }
    if(!w.audit)add('稽核','audit','核对料票与渠尺','比对领银名册、实铺石料和农户水簿。');
    if(w.audit&&w.missing>w.recovered)add('稽核','recover','追缴侵银','据实追还 '+(w.missing-w.recovered)+' 两，记入府库。');
    if(w.recovered&&!w.patched)add('稽核','patch','补砌漏段','交沈衡补渠，用银 '+w.recovered+' 两，恢复图定水量。',
      shortfall(s,w.recovered));
    return rows;
  }

  function summary(s) {
    const w=s.water;
    const fields=s.irrigated+'/120 户获水';
    if(w.status==='draft')return (w.repair?'旱季复修':'东渠淤塞')+' · '+fields;
    if(w.status==='building')return w.agentName+'督工 · 余 '+Math.max(0,w.finish-s.turn)+' 日 · '+fields;
    if(w.status==='balance')return '前段已通 · 待拨尾款 '+w.balance+' 两';
    if(w.status==='divide')return '东渠已通 · 待批分水 · '+fields;
    return policies[w.policy].name+' · '+fields+' · 磨坊日税 '+w.tax+' 两';
  }
  function details(s) {
    const w=s.water,q=quote(s);
    const lines=[report(s.fields)+'。'+(s.cut?'上游截水，减供 '+s.cut+' 户。':'')];
    if(s.domains&&s.watershed)lines.push('东渠估算按旧例分水。乡簿按节候、闸令、支渠和汲井实记，可在「水土灾荒」核查。');
    if(w.status==='draft'){
      lines[0]+=' '+draftTerm(s);
      lines.push(w.agentName+' · '+routes[w.route].name+' · '+price(q)+
        (q.borrowed?'借柳湾 6 户田边，完工即还。':'不借民田。'));
      lines.push('预计分水后'+report(q.fields)+'。'+(q.affordable?'拨款后府库余 '+(s.money-q.due)+' 两。':
        shortfall(s,q.due,q.grain)+'。可改拟、分期或另筹。'));
      if(w.guild==='open'||w.gift==='open')lines.push('商会愿出资换沿渠货栈优先购地权，另送私礼。两事可分别议决，未议即盖印视为婉拒。');
    }else{
      lines.push(w.agentName+' · '+routes[w.route].name+'，已付 '+w.paid+' 两、'+q.grain+' 石。'+
        (w.borrowed?'柳湾 6 户暂借田边。':'民田无占借。'));
      if(w.status==='building')lines.push('按工期还需 '+(q.days-w.worked)+' 日。'+
        (w.balance?'前段完工后须再拨 '+w.balance+' 两。':''));
      if(w.status==='balance')lines.push('已通渠段继续供水。'+(w.deadline>s.turn?
        '尾款宽限还剩 '+(w.deadline-s.turn)+' 日，期满后府库足银即自动续建。':'尾款宽限已过，府库足银即自动续建。'));
      if(w.status==='divide')lines.push('暂按旧例放水。'+Math.max(0,w.deadline-s.turn)+' 日后未批则乡老轮灌。');
      if(w.status==='settled')lines.push('磨坊累计缴银 '+w.revenue+' 两。'+
        (s.turn<w.changed+30?'再过 '+(w.changed+30-s.turn)+' 日可改分水。':'可按农时改分水。'));
      if(w.audit)lines.push(w.missing?'核出虚报 '+w.missing+' 两，已追缴 '+w.recovered+' 两。'+
        (w.patched?'漏段已补砌。':'渠水仍有渗漏。'):'料票与渠尺相符。');
      else if(w.status==='settled'||w.status==='divide'){
        const expected=supply(s,Math.round(1.2*(capacity(w.agent,w.route)-(w.policy?policies[w.policy].diverted:12))),w.route);
        lines.push('工房报灌 '+expected.irrigated+' 户，乡簿实录 '+s.irrigated+' 户。'+
          (expected.irrigated>s.irrigated?'可查验料票。':''));
      }
    }
    if(w.page==='funds'&&(w.donated||w.grant))lines[0]+=' 本案已收州拨 '+w.grant+' 两、捐俸 '+w.donated+' 两。';
    if(w.grantAt)lines[0]+=' 州府回文还需 '+Math.max(0,w.grantAt-s.turn)+' 日。';
    if(w.sponsorship||w.gifts||w.grants||w.donations)
      lines.push('历次筹银，商会公助 '+w.sponsorship+' 两、州拨 '+w.grants+' 两、捐俸 '+w.donations+' 两。私礼 '+w.gifts+' 两另记。');
    return lines;
  }

  root.ReignWater={init,refresh,quote,forecast,act,daily,newYear,options,summary,details};
})(globalThis);
