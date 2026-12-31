// 城镇以在住户号为根。家人记亲属、年龄与课业，银钱、租住、工契仍只在原三册入账。
(function(root){
  'use strict';
  const traits=['好学','顾家','勤俭','进取'];
  const families='石邓范钱周赵冯陶程孟陆梁姜韩邵白';
  const given='启承子思清怀长秉文嘉景亦守云修安';
  const ends=['明山和川平远德信宁策义松章昭康成','华兰荷春梅青云秀英真玉桃宁芳燕秋'];
  const now=s=>(s.year-1)*12+Math.ceil(s.day/30);
  const stamp=s=>s.year+'年'+Math.ceil(s.day/30)+'月';
  const who=(h,id)=>h.people[id-1];
  const alive=h=>h.people.reduce((n,m)=>n+Number(!m.died),0);
  const age=(m,n)=>Math.floor((n-m.born)/12);
  const heir=(h,id)=>h.people.find(m=>!m.died&&m.parent===id&&m.line);
  const home=(s,id)=>s.living.people.find(p=>p.id===id);
  function record(s,h,text){
    h.events.unshift(stamp(s)+'　'+text);
    if(h.events.length>24)h.events.pop();
  }
  function learn(h,c){
    const m=who(h,h.pupil);
    m.qualification=c.qualification;m.completed=c.completed;m.raise=c.raise;m.score=c.score;
  }
  function member(h,born,gen,parent,sex,name='',line=false){
    const id=h.people.length+1,seed=h.id*7+id*3+gen;
    if(!name){
      const kin=h.people[0].name[0];
      let family=parent?kin:families[seed%16];
      if(!parent&&family===kin)family=families[(seed+1)%16];
      name=family+given[(gen*3+Math.floor(seed/11))%16]+ends[sex][(seed+gen)%16];
    }
    const end=born+(66+seed%13)*12+1+(h.id+id*3+gen)%11;
    const m={id,name,gen,sex,parent,mate:0,born,died:0,line,wed:0,
      end:end<=h.opened?h.opened+1+seed%12:end,
      trait:traits[(seed+Math.floor(seed/17))%4],qualification:'',raise:0,completed:0,score:null};
    h.people.push(m);
    return m;
  }
  function pair(h,m,n){
    // 夫妻双方登记时均已满二十。既有婚姻按长子女生辰回溯，婚入者不另占房契。
    const born=Math.min(n-240,m.born+((h.id+m.id)%5-2)*12);
    const partner=member(h,born,m.gen,0,1-m.sex);
    partner.mate=m.id;m.mate=partner.id;partner.wed=m.wed=n;
    return partner;
  }
  function child(h,m,n,name='',line=true){
    return member(h,n,m.gen+1,m.id,(h.id+m.gen+1)%2,name,line);
  }
  function register(s,p,full=false){
    const n=now(s),c=s.education.children[p.id],born=(c.birth-1)*12+1;
    const h={id:p.id,opened:n,people:[],head:1,pupil:0,events:[],inheritance:[]};
    // 原学籍从来不是待婚名簿。有些院户三代同住，有些另有成年长子女。
    const young=n-born<240,three=young&&p.id%6===2,elder=young&&!three&&p.id%4===1;
    const first=elder?n-(20+p.id*7%5)*12-p.id%12:born;
    const head=member(h,three?born-54*12:first-25*12,1,0,p.id%2,p.name,true);
    let parent=head;
    if(three){
      pair(h,head,born-26*12-11);
      parent=child(h,head,born-26*12);
    }
    pair(h,parent,first-11);
    if(elder){
      const adult=child(h,parent,first);
      // 有些长子女立册前刚刚成婚；婚礼已过，不在开册时支取家银。
      if(p.id%8===5&&age(adult,n)>=21)pair(h,adult,n-2-p.id%9);
    }
    const pupil=child(h,parent,born,c.name,!elder);
    h.pupil=pupil.id;learn(h,c);
    // 新任与新迁入的人家按原子女的出生月份登记同辈。旧档开分册时不补造人口。
    if(full&&young&&p.id%3===1){
      const younger=child(h,parent,born+36,'',false);
      younger.sex=1-pupil.sex;
    }
    // 晚年接续旧任时子弟可能早已成年。补记已有后代，不追扣婚仪，也不重算旧课业。
    let adult=pupil;
    while(n-adult.born>=24*12){
      const birthday=adult.born+24*12;
      pair(h,adult,birthday-11);
      adult=child(h,adult,birthday);
    }
    return h;
  }
  function init(s,full=false){
    if(!s.society||s.society.town||!s.living||!s.education)return false;
    const t=s.society.town={opened:now(s),last:now(s)-1,rows:{},archive:{},population:0,initial:0,
      arrivals:0,departures:0,births:0,deaths:0,marriages:0,guardians:0,successions:0,ceremony:0};
    for(const p of s.living.people){
      const h=register(s,p,full);
      t.rows[p.id]=h;t.initial+=h.people.length;
    }
    t.population=t.initial;
    return true;
  }
  function sync(s){
    const t=s.society?.town;
    if(!t)return;
    const seen=new Set();
    for(const p of s.living.people){
      seen.add(p.id);
      if(t.rows[p.id])continue;
      const h=register(s,p,!!t.family),count=h.people.length;
      t.rows[h.id]=h;t.population+=count;t.arrivals+=count;
      record(s,h,'举家迁入，'+count+' 人登记在籍。');
    }
    for(const id in t.rows)if(!seen.has(+id)){
      const h=t.rows[id],count=alive(h);
      // 迁出不再领薪、占学额或参与生育。原契仍能按户号查最后一任户主。
      t.archive[id]={id:h.id,n:now(s),turn:s.turn,name:who(h,h.head).name,count,inheritance:h.inheritance};
      t.departures+=count;t.population-=count;
      delete t.rows[id];
    }
  }
  function offer(s,h,p){
    const n=now(s),m=h.people.find(a=>a.line&&!a.mate&&!a.died&&age(a,n)>=20);
    if(!m)return null;
    const cost=age(m,n)>=26?0:30;
    const reason=Math.round(p.money*100)<cost?'家银不足三钱':'';
    return {id:m.id,name:m.name,age:age(m,n),cost,reason};
  }
  function proposal(s,id){
    const h=s.society?.town?.rows[id];
    if(!h||s.review||s.ending)return null;
    const p=home(s,h.id);
    return p?offer(s,h,p):null;
  }
  function marry(s,h,p,q){
    const t=s.society.town,m=who(h,q.id),partner=pair(h,m,now(s));
    p.money=(Math.round(p.money*100)-q.cost)/100;
    t.ceremony+=q.cost;t.marriages++;t.population++;
    const text=m.name+'与邻县'+partner.name+'成婚，'+(q.cost?'户银支礼三钱。':'免礼从简。');
    record(s,h,text);
    return text;
  }
  function act(s,id){
    if(!s.society?.town||s.ending||s.review||typeof id!=='string')return false;
    const match=/^match:([1-9]\d*)$/.exec(id);
    if(!match||match[0]!==id)return false;
    const h=s.society.town.rows[match[1]];
    if(!h)return false;
    const q=proposal(s,h.id);
    if(!q||q.reason)return false;
    return '城镇第 '+h.id+' 户 · '+marry(s,h,home(s,h.id),q);
  }
  function succeed(s,h,p,n){
    const t=s.society.town,old=who(h,h.head);
    let next=heir(h,old.id);
    if(!next||age(next,n)<18)next=h.people.find(m=>m.line&&!m.died&&age(m,n)>=18)||
      h.people.find(m=>!m.died&&age(m,n)>=18);
    if(!next){
      // 保留旧户档和少者的家产，另记入籍代管人；不凭空开第二份财产。
      next=member(h,n-30*12,old.gen+1,old.id,0,'',true);
      next.guardian=true;t.population++;t.guardians++;
    }
    h.head=next.id;p.name=next.name;t.successions++;
    const contract=s.employment.workers[t.family?p.id+'.'+next.id:p.id];
    h.inheritance.push({n,turn:s.turn,from:old.id,to:next.id,fromName:old.name,toName:next.name,
      money:p.money,income:p.income,address:p.address,job:t.family?contract?.job||p.job:p.job,site:contract?.site||null});
    record(s,h,next.name+'承'+old.name+'家业，'+(t.family?'工契按人保留，原址及家银 ':'原址、工契及家银 ')+p.money.toFixed(2)+' 两随户。');
  }
  function pupil(s,h,p,n){
    const c=s.education.children[p.id],old=who(h,h.pupil);
    if(!old.died&&(c.school||age(old,n)<(c.qualification?18:24)))return;
    // 原生仍在读时继续修课。年满七岁的下一代才另立新籍，避免婴儿顶替在读者。
    const list=h.people.filter(m=>!m.died&&m.line&&m.gen>old.gen&&m.id!==h.head);
    const next=list.find(m=>age(m,n)>=7&&age(m,n)<=23)||
      (old.died&&(list.at(-1)||who(h,h.head)));
    if(next&&ReignEducation.successor(s,p,next)){
      record(s,h,old.name+'课业入谱，改由'+next.name+'另立学籍。');
    }
  }
  function month(s){
    const t=s.society?.town,n=now(s);
    if(!t||s.day%30||t.last>=n)return;
    t.last=n;
    const {marriages,births,deaths,successions}=t;
    for(const p of s.living.people){
      const h=t.rows[p.id];
      for(const m of h.people){
        if(m.died||m.end>n)continue;
        m.died=n;t.population--;t.deaths++;
        record(s,h,m.name+'寿终，享年 '+age(m,n)+' 岁。');
      }
      if(who(h,h.head).died)succeed(s,h,p,n);
      const q=offer(s,h,p);
      if(q&&!q.reason&&n>=h.opened+2+h.id%9&&q.age>=21+(h.id+q.id)%4)marry(s,h,p,q);
      for(const m of h.people){
        if(!m.line||m.died||!m.mate||who(h,m.mate).died||n-m.wed<11)continue;
        // 每代一名直系承业人，另有部分家庭在三年后添次子女。旧档仍按原规则生育。
        const first=h.people.find(v=>v.parent===m.id&&v.line);
        if(first&&(!t.family||(h.id+m.id)%3===0||n-first.born!==36||
          h.people.some(v=>v.parent===m.id&&!v.line)))continue;
        const baby=child(h,m,n,'',!first);
        t.births++;t.population++;
        record(s,h,m.name+'与'+who(h,m.mate).name+'添'+(baby.sex?'女':'子')+'，名'+baby.name+'。');
      }
      if(!t.family)pupil(s,h,p,n);
    }
    const items=[[t.marriages-marriages,'桩婚事'],[t.births-births,'人出生'],
      [t.deaths-deaths,'人故去'],[t.successions-successions,'户承业']].filter(([v])=>v);
    if(items.length&&s.society.events)root.ReignSociety?.note?.(s,'town','坊里月录 · '+items.map(([v,label])=>v+' '+label).join('，')+'。');
  }
  root.SocietyTownKin={init,sync,month,proposal,act,record,learn};
})(globalThis);
