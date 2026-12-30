(function (root) {
  'use strict';

  const works = [
    { id: 'hire', title: '拨银雇工', desc: '请石匠砌渠，工期最短，不误农时。', money: 240, grain: 16, days: 8, capacity: 98, trust: 4 },
    { id: 'labor', title: '征调民夫', desc: '就地征夫，省银耗粮。误了春耕，农户会有怨言。', money: 72, grain: 60, days: 14, capacity: 86, trust: -7 },
    { id: 'delegate', title: '委托县丞', desc: '县丞调配乡匠，分段疏浚。工期、开支适中。', money: 156, grain: 32, days: 11, capacity: 92, trust: 1 }
  ];
  const plots = {
    willow: { title: '柳湾田', homes: 24 },
    bridge: { title: '桥头田', homes: 18 }
  };
  // 支渠和干渠合为一令。下列为在修法定额上增列的工料与工期。
  const routes = [
    { id: 'original', title: '原线修复', first: 'willow', borrowed: 6,
      desc: '沿旧渠疏浚，省工省料。施工要借柳湾的田边堆料，完工即还。', money: 0, grain: 0, days: 0, capacity: 0 },
    { id: 'bypass', title: '沿路绕行', first: 'bridge', borrowed: 0,
      desc: '沿驿道新砌石渠，免借民田。工期稍长，渠水少渗漏，可多灌几户。', money: 36, grain: 8, days: 3, capacity: 4 }
  ];
  const orders = [
    { id: 'fair', title: '上下游轮灌', desc: '农田足额分水，磨坊夜间开磨，每日缴银 1 两。', diverted: 0, tax: 1, trust: 5 },
    { id: 'mills', title: '磨坊优先', desc: '磨坊每日缴银 4 两，下游供水率减 24 个百分点。', diverted: 24, tax: 4, trust: -4 }
  ];
  root.countyChoices = works;
  root.waterChoices = orders;
  root.canalRoutes = routes;
  root.canalPlots = plots;

  // 原有 38 户保水。新增供水先入沿线田，再供其余村户，最后到另一处田。
  function supply(flow, route) {
    const irrigated = Math.round(120 * flow / 100);
    const first = route.first, last = first === 'willow' ? 'bridge' : 'willow';
    const near = Math.min(plots[first].homes, irrigated - 38);
    const far = Math.max(0, irrigated - (120 - plots[last].homes));
    return { flow, irrigated, fields: { [first]: near, [last]: far, other: irrigated - near - far } };
  }

  root.createCounty = function () {
    const state = {
      day: 1, money: 1280, grain: 860, homes: 436, trust: 68,
      ...supply(32, routes[0]), revenue: 0, relief: 0,
      choice: null, route: null, start: 0, finish: 0, resolved: false,
      water: null, ended: false, log: []
    };
    const s = state;
    const record = text => s.log.push({ day: s.day, text });
    const project = () => quote(s.choice, s.route, s.start);
    const order = () => orders.find(item => item.id === s.water);
    const fieldReport = () => '柳湾田 ' + s.fields.willow + '/' + plots.willow.homes +
      ' 户、桥头田 ' + s.fields.bridge + '/' + plots.bridge.homes + ' 户获水。';
    record('城东灌渠积淤。下游 120 户中，仅 38 户田里有水。');

    function quote(id, routeId, start) {
      const work = works.find(item => item.id === id);
      const route = routes.find(item => item.id === routeId);
      if (!work || !route) return null;
      const money = work.money + route.money, grain = work.grain + route.grain;
      const days = work.days + route.days;
      const capacity = Math.min(100, work.capacity + route.capacity);
      return { ...work, route: { ...route }, money, grain, days, capacity, finish: start + days,
        completion: supply(capacity - 12, route) };
    }

    function preview(id, routeId = 'original') {
      if (s.choice || s.ended) return null;
      const draft = quote(id, routeId, s.day);
      if (draft) draft.affordable = draft.money <= s.money && draft.grain <= s.grain;
      return draft;
    }

    function forecast(id) {
      const policy = orders.find(item => item.id === id);
      if (!policy || !s.resolved) return null;
      const work = project();
      return supply(work.capacity - policy.diverted, work.route);
    }

    function act(id, routeId) {
      if (s.ended) return false;
      if (!s.choice) {
        const work = preview(id, routeId);
        if (!work || !work.affordable) return false;
        s.choice = id;
        s.route = work.route.id;
        s.start = s.day;
        s.finish = work.finish;
        s.money -= work.money;
        s.grain -= work.grain;
        s.trust += work.trust;
        record(work.title + '，支渠' + work.route.title + '，拨银 ' + work.money + ' 两、粮 ' + work.grain +
          ' 石，限 ' + work.days + ' 日完工。' + (work.route.borrowed ? '暂借 ' + work.route.borrowed + ' 户田边堆料。' : '不借民田。'));
        return true;
      }
      if (!s.resolved || s.water) return false;
      const policy = orders.find(item => item.id === id);
      if (!policy) return false;
      s.water = id;
      Object.assign(s, forecast(id));
      s.trust += policy.trust;
      record(policy.title + '，下游 ' + s.irrigated + ' 户获水，磨坊自明日起每日缴银 ' + policy.tax + ' 两。' + fieldReport());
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
        // Until the sluice order arrives, both villages use their old shares.
        const work = project();
        const progress = (s.day - s.start) / work.days;
        const flow = 32 + Math.round((work.completion.flow - 32) * progress);
        Object.assign(s, supply(flow, work.route));
        if (s.day >= s.finish) {
          s.resolved = true;
          record('支渠' + work.route.title + '完工，' + (work.route.borrowed ? '已归还借地，' : '') +
            '暂依旧例分水。' + fieldReport());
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
      if (!s.resolved) {
        const work = project();
        return work.title + '，' + work.route.title + '尚需 ' + (s.finish - s.day) + ' 日。已有 ' + s.irrigated + ' 户引水入田。';
      }
      if (!s.water) return '东渠已通。下游农户盼水灌田，上游磨坊也请开闸。请定分水之法。';
      const effect = s.water === 'fair' ? '下游按时轮灌，磨坊改在夜里开工。' : '磨坊昼夜开工，渠尾农户仍在等水。';
      return (s.ended ? '二月末，' : '') + effect + '获水农户由 38 户增至 ' + s.irrigated +
        ' 户。磨坊共缴银 ' + s.revenue + ' 两，官仓累计赈粮 ' + s.relief + ' 石。';
    }

    return { state, preview, project, forecast, act, tick, report, fieldReport };
  };
})(typeof window === 'undefined' ? globalThis : window);
