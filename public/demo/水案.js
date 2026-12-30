(function (root) {
  'use strict';

  const works = [
    { id: 'hire', title: '拨银雇工', desc: '请石匠砌渠，不误农时。完工后供水可达九成八。', money: 240, grain: 16, days: 8, capacity: 98, trust: 4 },
    { id: 'labor', title: '征调民夫', desc: '就地征夫，省银耗粮。误了春耕，农户会有怨言。', money: 72, grain: 60, days: 14, capacity: 86, trust: -7 },
    { id: 'delegate', title: '委托县丞', desc: '县丞调配乡匠，分段疏浚。工期、开支适中。', money: 156, grain: 32, days: 11, capacity: 92, trust: 1 }
  ];
  const orders = [
    { id: 'fair', title: '上下游轮灌', desc: '农田足额分水，磨坊夜间开磨，每日缴银 1 两。', diverted: 0, tax: 1, trust: 5 },
    { id: 'mills', title: '磨坊优先', desc: '磨坊每日缴银 4 两，下游供水率减 24 个百分点。', diverted: 24, tax: 4, trust: -4 }
  ];
  root.countyChoices = works;
  root.waterChoices = orders;

  root.createCounty = function () {
    const state = {
      day: 1, money: 1280, grain: 860, homes: 436, trust: 68,
      flow: 32, irrigated: 38, revenue: 0, relief: 0,
      choice: null, start: 0, finish: 0, resolved: false,
      water: null, ended: false, log: []
    };
    const s = state;
    const record = text => s.log.push({ day: s.day, text });
    const project = () => works.find(item => item.id === s.choice);
    const order = () => orders.find(item => item.id === s.water);
    const setFlow = percent => {
      s.flow = percent;
      s.irrigated = Math.round(120 * percent / 100);
    };
    record('城东灌渠积淤。下游 120 户中，仅 38 户田里有水。');

    function act(id) {
      if (s.ended) return false;
      if (!s.choice) {
        const work = works.find(item => item.id === id);
        if (!work || work.money > s.money || work.grain > s.grain) return false;
        s.choice = id;
        s.start = s.day;
        s.finish = s.day + work.days;
        s.money -= work.money;
        s.grain -= work.grain;
        s.trust += work.trust;
        record(work.title + '，拨银 ' + work.money + ' 两、粮 ' + work.grain + ' 石，限 ' + work.days + ' 日完工。');
        return true;
      }
      if (!s.resolved || s.water) return false;
      const policy = orders.find(item => item.id === id);
      if (!policy) return false;
      s.water = id;
      setFlow(project().capacity - policy.diverted);
      s.trust += policy.trust;
      record(policy.title + '，下游 ' + s.irrigated + ' 户获水，磨坊自明日起每日缴银 ' + policy.tax + ' 两。');
      return true;
    }

    function advanceDay() {
      s.day++;
      // The previous day's order settles before any new order is issued.
      if (s.water) {
        const tax = order().tax;
        s.money += tax;
        s.revenue += tax;
      }
      if (!s.choice && s.day >= 20) {
        record('春耕将误，县丞依旧例代办。');
        act('delegate');
      }
      if (s.choice && !s.resolved) {
        const work = project();
        // Until the sluice order arrives, both villages use their old shares.
        const progress = (s.day - s.start) / work.days;
        setFlow(32 + Math.round((work.capacity - 12 - 32) * progress));
        if (s.day >= s.finish) {
          s.resolved = true;
          record('东渠通水，暂依旧例分水。下游农户与磨坊各有请愿。');
        }
      }
      if (s.resolved && !s.water && s.day >= s.finish + 7) {
        record('分水待批已过七日，乡老议定先行轮灌。');
        act('fair');
      }
      // On each tenth day the granary releases one shi per four dry farms.
      if (s.day % 10 === 0) {
        const aid = Math.ceil((120 - s.irrigated) / 4);
        s.grain -= aid;
        s.relief += aid;
        if (s.flow >= 90) s.trust++;
        if (s.flow < 70) s.trust--;
        record('旬报 · ' + s.irrigated + ' 户得水，发赈粮 ' + aid + ' 石，磨坊累计缴银 ' + s.revenue + ' 两。');
      }
      if (s.day === 60) {
        s.ended = true;
        record('二月末结案，东渠修治始末已录入县志。');
      }
    }

    function tick(days = 1) {
      if (s.ended || !Number.isFinite(days) || days < 1) return false;
      const until = Math.min(60, s.day + Math.floor(days));
      while (s.day < until) advanceDay();
      return true;
    }

    function report() {
      if (!s.choice) return '东渠淤塞，下游 82 户尚未引水入田。春耕在即，请定修渠之策。';
      if (!s.resolved) return project().title + '修渠，尚需 ' + (s.finish - s.day) + ' 日。已有 ' + s.irrigated + ' 户引水入田。';
      if (!s.water) return '东渠已通。下游农户盼水灌田，上游磨坊也请开闸。请定分水之法。';
      const effect = s.water === 'fair' ? '下游按时轮灌，磨坊改在夜里开工。' : '磨坊昼夜开工，渠尾农户仍在等水。';
      return (s.ended ? '二月末，' : '') + effect + '获水农户由 38 户增至 ' + s.irrigated +
        ' 户。磨坊共缴银 ' + s.revenue + ' 两，官仓累计赈粮 ' + s.relief + ' 石。';
    }

    return { state, act, tick, report };
  };
})(typeof window === 'undefined' ? globalThis : window);
