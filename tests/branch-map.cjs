'use strict';

// 直接使用离线包的几何与 Three.js，检查水面是否被渠岸、田埂或石料截断。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
context.window = context;
for (const name of ['three.min.js', '水案.js', '东渠.js']) {
  const filename = path.join(__dirname, '..', 'public', 'demo', name);
  vm.runInContext(fs.readFileSync(filename, 'utf8'), context, {filename});
}
const { THREE, createCounty, addCanal, canalRoutes } = context;
const paths = vm.runInContext('branchPlan.paths', context);
const scene = new THREE.Scene();
const update = addCanal(THREE, scene);
const layer = name => scene.getObjectByName(name);
const draw = state => {
  update(0, state);
  scene.updateMatrixWorld(true);
};
const colors = () => layer('陇亩').children[0].instanceColor.array.slice();
const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
let samples = 0;

function checkChannel(id) {
  const channel = layer(id + '·支渠');
  const obstacles = [channel, layer('渠岸石砌'), layer('田埂与磨坊'), layer('陇亩')];
  const points = [[11.75,9], ...paths[id], [23.2,9]];
  for (let i = 1; i < points.length; i++) {
    const [x,z] = points[i-1], [endX,endZ] = points[i];
    const count = Math.ceil(Math.hypot(endX-x, endZ-z) / .07);
    for (let j = 0; j < count; j++) {
      const t = j/count;
      ray.ray.origin.set(x+(endX-x)*t, 2, z+(endZ-z)*t);
      const hits = ray.intersectObjects(obstacles, true);
      const top = hits.find(hit => hit.object.geometry.type !== 'CircleGeometry');
      // 水面高度约 0.064。过高说明碰到了石砌护坡。
      assert(top && top.object.parent === channel && top.point.y < .07,
        id + ' 水面中断于 ' + ray.ray.origin.toArray().join(', '));
      samples++;
    }
  }
}

const start = createCounty().state;
draw(start);
const dry = colors();
for (const route of canalRoutes) {
  const county = createCounty();
  assert(county.act('hire', route.id));
  for (const complete of [false, true]) {
    if (complete) county.tick(county.state.finish - county.state.day);
    draw(county.state);
    for (const {id} of canalRoutes) {
      assert.equal(layer(id+'·测桩').visible, route.id === id && !complete);
      assert.equal(layer(id+'·支渠').visible, route.id === id && complete);
    }
  }
  checkChannel(route.id);
}

// 不改变总流量，仅对调先灌地块。田色缓存也应刷新。
const state = { ...start, resolved: true, flow: 74, irrigated: 89, route: 'original', fields: {bridge: 0, willow: 24, other: 65} };
draw(state);
const original = colors();
state.route = 'bypass';
state.fields = {bridge: 18, willow: 0, other: 71};
draw(state);
assert.notDeepEqual(colors(), original);
draw(start);
assert.deepEqual(colors(), dry);
console.log('通过两案施工与完工、水面连通（' + samples + ' 个采样点）、同流量改线和重开田色测试。');
