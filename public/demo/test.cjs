'use strict';

const assert = require('node:assert/strict');
require('./水案.js');
const { createCounty, countyChoices, waterChoices } = globalThis;

assert.deepEqual(countyChoices.map(x => x.id), ['hire', 'labor', 'delegate']);
assert.deepEqual(waterChoices.map(x => x.id), ['fair', 'mills']);

function play(work, order, daily) {
  const { state: s, act, tick, report } = createCounty();
  function advance(days) {
    if (!daily) return assert(tick(days));
    for (let i = 0; i < days; i++) assert(tick());
  }

  assert.equal(s.day, 1);
  assert.equal(s.irrigated, 38);
  assert(!act(order.id));
  assert(act(work.id));
  assert(!act(work.id));
  assert.equal(s.money, 1280 - work.money);
  assert.equal(s.grain, 860 - work.grain);
  advance(work.days - 1);
  assert(!s.resolved);
  assert(!act(order.id));
  advance(1);
  assert(s.resolved);
  assert.equal(s.day, s.finish);
  assert.equal(s.day, 1 + work.days);
  assert(act(order.id));
  assert(!act(order.id));
  assert.equal(s.flow, work.capacity - order.diverted);
  assert.equal(s.irrigated, Math.round(120 * s.flow / 100));
  assert.equal(s.revenue, 0);
  advance(59 - s.day);
  assert(!s.ended);
  assert(tick(daily ? 1 : 1000));
  assert.equal(s.day, 60);
  assert(s.ended);
  assert.equal(s.revenue, order.tax * (60 - s.finish));
  assert.equal(s.money, 1280 - work.money + s.revenue);
  assert.equal(s.grain, 860 - work.grain - s.relief);
  assert.equal(s.log.filter(item => item.text.startsWith('旬报')).length, 6);
  assert.match(s.log.at(-1).text, /^二月末结案/);
  assert.match(report(), /^二月末/);
  const result = JSON.parse(JSON.stringify(s));
  assert(!tick());
  assert(!act(work.id));
  assert.deepEqual(s, result);
  return result;
}

for (const work of countyChoices) {
  const [fair, mills] = waterChoices.map(order => {
    const result = play(work, order, false);
    assert.deepEqual(play(work, order, true), result);
    return result;
  });
  assert(fair.irrigated > mills.irrigated);
  assert(fair.trust > mills.trust);
  assert(fair.grain > mills.grain);
  assert(mills.money > fair.money);
}

const idle = createCounty();
idle.tick(18);
assert.equal(idle.state.choice, null);
idle.tick();
assert.equal(idle.state.choice, 'delegate');
idle.tick(idle.state.finish + 6 - idle.state.day);
assert.equal(idle.state.water, null);
idle.tick();
assert.equal(idle.state.water, 'fair');
idle.tick(60);
const skip = createCounty();
skip.tick(60);
assert.deepEqual(skip.state, idle.state);
console.log('通过 6 条修渠与分水路线，以及按日推进、快进、收支核对、自动委托和二月末结案测试。');
