'use strict';

const assert = require('node:assert/strict');
require('./水案.js');
const { createCounty, countyChoices, waterChoices, canalRoutes } = globalThis;

assert.deepEqual(countyChoices.map(x => x.id), ['hire', 'labor', 'delegate']);
assert.deepEqual(waterChoices.map(x => x.id), ['fair', 'mills']);
assert.deepEqual(canalRoutes.map(x => x.id), ['original', 'bypass']);

function checkWater(s) {
  const { willow, bridge, other } = s.fields;
  assert([willow, bridge, other].every(Number.isInteger));
  assert(willow >= 0 && willow <= 24);
  assert(bridge >= 0 && bridge <= 18);
  assert(other >= 38 && other <= 78);
  assert.equal(willow + bridge + other, s.irrigated);
  assert.equal(s.irrigated, Math.round(120 * s.flow / 100));
}

function play(work, order, daily, route) {
  const { state: s, act, tick, report, preview, forecast } = createCounty();
  const bypass = route.id === 'bypass';
  const money = work.money + (bypass ? 36 : 0);
  const grain = work.grain + (bypass ? 8 : 0);
  const days = work.days + (bypass ? 3 : 0);
  const capacity = Math.min(100, work.capacity + (bypass ? 4 : 0));
  function advance(duration) {
    const step = daily ? 1 : duration;
    for (let i = 0; i < duration; i += step) {
      assert(tick(step));
      checkWater(s);
    }
  }

  assert.equal(s.day, 1);
  assert.equal(s.irrigated, 38);
  checkWater(s);
  const initial = structuredClone(s);
  const draft = preview(work.id, route.id);
  assert.deepEqual([draft.money, draft.grain, draft.days, draft.finish], [money, grain, days, 1 + days]);
  assert.equal(draft.route.borrowed, bypass ? 0 : 6);
  assert.equal(draft.route.first, bypass ? 'bridge' : 'willow');
  assert.equal(draft.completion.flow, capacity - 12);
  assert.equal(forecast(order.id), null);
  assert(!act(order.id));
  assert.deepEqual(s, initial);
  // 保留原六条路线的单参数调用，同时验证显式选原线与默认选线等价。
  if (!bypass && !daily) assert(act(work.id));
  else assert(act(work.id, route.id));
  assert.equal(s.route, route.id);
  assert.equal(s.money, 1280 - money);
  assert.equal(s.grain, 860 - grain);
  assert(s.log.at(-1).text.includes(route.title));
  const sealed = structuredClone(s);
  assert(!act(work.id, route.id));
  assert(!act(work.id, bypass ? 'original' : 'bypass'));
  assert.deepEqual(s, sealed);
  advance(days - 1);
  assert(!s.resolved);
  assert(!act(order.id));
  advance(1);
  assert(s.resolved);
  assert.equal(s.day, s.finish);
  assert.equal(s.day, 1 + days);
  assert.deepEqual({ flow: s.flow, irrigated: s.irrigated, fields: s.fields }, draft.completion);
  assert.equal(s.fields[draft.route.first], bypass ? 18 : 24);
  const complete = structuredClone(s);
  const estimate = forecast(order.id);
  assert.deepEqual(s, complete);
  assert(act(order.id));
  const issued = structuredClone(s);
  assert(!act(order.id));
  assert.deepEqual(s, issued);
  assert.deepEqual({ flow: s.flow, irrigated: s.irrigated, fields: s.fields }, estimate);
  assert.equal(s.flow, capacity - order.diverted);
  checkWater(s);
  if (order.id === 'mills') {
    assert.deepEqual([s.fields.willow, s.fields.bridge], bypass ? [0, 18] : [24, 0]);
  }
  assert.equal(s.revenue, 0);
  advance(59 - s.day);
  assert(!s.ended);
  assert(tick(daily ? 1 : 1000));
  checkWater(s);
  assert.equal(s.day, 60);
  assert(s.ended);
  assert.equal(s.revenue, order.tax * (60 - s.finish));
  assert.equal(s.money, 1280 - money + s.revenue);
  assert.equal(s.grain, 860 - grain - s.relief);
  assert.equal(s.log.filter(item => item.text.startsWith('旬报')).length, 6);
  assert.match(s.log.at(-1).text, /^二月末结案/);
  assert.match(report(), /^二月末/);
  const result = JSON.parse(JSON.stringify(s));
  assert(!tick());
  assert(!act(work.id));
  assert.deepEqual(s, result);
  return result;
}

for (const route of canalRoutes) {
  for (const work of countyChoices) {
    const [fair, mills] = waterChoices.map(order => {
      const result = play(work, order, false, route);
      assert.deepEqual(play(work, order, true, route), result);
      return result;
    });
    assert(fair.irrigated > mills.irrigated);
    assert(fair.trust > mills.trust);
    assert(fair.grain > mills.grain);
    assert(mills.money > fair.money);
    if (route.id === 'original' && work.id === 'hire') {
      assert.deepEqual([fair.irrigated, fair.money, fair.grain, fair.trust], [118, 1091, 838, 83]);
    }
    if (route.id === 'original' && work.id === 'delegate') {
      assert.deepEqual([mills.irrigated, mills.money, mills.grain, mills.trust], [82, 1316, 769, 60]);
    }
  }
}

// 改拟或放弃只丢弃草案。无效线路、银粮不足、改写报价均不能篡改账目。
const county = createCounty();
const opening = structuredClone(county.state);
county.preview('hire', 'original');
const discarded = county.preview('hire', 'bypass');
discarded.money = discarded.route.money = 0;
discarded.grain = discarded.route.grain = 0;
discarded.days = discarded.route.days = 1;
assert.equal(county.preview('hire', 'invalid'), null);
assert(!county.act('hire', 'invalid'));
assert.deepEqual(county.state, opening);
for (const [money, grain] of [[275, 24], [276, 23]]) {
  Object.assign(county.state, { money, grain });
  const before = structuredClone(county.state);
  assert(!county.preview('hire', 'bypass').affordable);
  assert(!county.act('hire', 'bypass'));
  assert.deepEqual(county.state, before);
}
Object.assign(county.state, { money: 276, grain: 24 });
assert(county.preview('hire', 'bypass').affordable);
assert(county.act('hire', 'bypass'));
assert.deepEqual([county.state.money, county.state.grain, county.state.finish], [0, 0, 12]);

const idle = createCounty();
idle.tick(18);
assert.equal(idle.state.choice, null);
idle.preview('labor', 'bypass');
idle.tick();
assert.equal(idle.state.choice, 'delegate');
assert.equal(idle.state.route, 'original');
idle.tick(idle.state.finish + 6 - idle.state.day);
assert.equal(idle.state.water, null);
idle.tick();
assert.equal(idle.state.water, 'fair');
idle.tick(60);
const skip = createCounty();
skip.tick(60);
assert.deepEqual(skip.state, idle.state);
console.log('通过 12 条路线（原线 6 条、绕行 6 条），以及勘线预览、预算、盖印、分田供水、按日与快进、自动委托和结案测试。');
