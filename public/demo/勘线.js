// 勘线只保留拟令。盖印时由县务交给水案重新核价，撤回无需回滚账目。
function createSurvey($, date, visit) {
  const sheet = $('survey'), fields = $('fields'), lines = $('routeLines');
  let draft = null, county, lastProjection = '';
  $('routes').innerHTML = canalRoutes.map(r =>
    '<button data-route="' + r.id + '">' + r.title + '</button>').join('');
  lines.innerHTML = canalRoutes.map(r => {
    const points = branchPlan.paths[r.id].map(point => point.join(',')).join(' ');
    return '<g data-route="' + r.id + '">' +
      ['edge', 'ink', 'track', 'hit'].map(cls =>
        '<polyline class="' + cls + '" points="' + points + '"/>').join('') + '</g>';
  }).join('');

  function select(routeId, workId = draft.id) {
    const work = county.preview(workId, routeId);
    draft = work;
    const { route, completion, money, grain, days } = work;
    const first = canalPlots[route.first];
    const state = county.state;
    $('method').textContent = '工房勘呈　·　' + work.title;
    $('routeNote').textContent = route.desc;
    $('costs').innerHTML = [['拨银',money,'两'],['支粮',grain,'石'],['工期',days,'日']].map(
      ([name, value, unit]) => '<div>' + name + '<span><b>' + value + '</b> ' + unit + '</span></div>'
    ).join('');
    $('impact').innerHTML = '暂借田地 <b>' + route.borrowed + ' 户</b>　先灌' + first.title + ' <b>' + first.homes +
      ' 户</b><br>预计' + date(work.finish) + '通水，依旧例可灌 <b>' + completion.irrigated + '/120 户</b>。';
    $('balance').textContent = work.affordable ?
      '盖印后余银 ' + (state.money-money) + ' 两、粮 ' + (state.grain-grain) + ' 石' : '钱粮不足，请改拟。';
    $('approve').disabled = !work.affordable;
    for (const button of $('routes').children)
      button.setAttribute('aria-pressed', button.dataset.route === routeId);
    showFields(state, true);
  }

  function showFields(s, visible) {
    fields.hidden = !visible;
    if (!visible) return;
    const route = draft ? draft.route.id : s.route;
    for (const group of lines.children)
      group.classList.toggle('chosen', group.dataset.route === route);
    for (const [id, plot] of Object.entries(canalPlots)) {
      const tag = $(id), first = tag.dataset.route === route;
      $(id+'Wet').setAttribute('width', 9.3*s.fields[id]/plot.homes);
      tag.title = draft ? '点选此处优先引水' : '查看' + plot.title + '用水与修渠记录';
      tag.classList.toggle('first', first);
      tag.textContent = plot.title + '　' + (draft
        ? plot.homes + ' 户' + (first ? '先灌' : '')
        : s.fields[id] + '/' + plot.homes + ' 户获水');
    }
  }

  function open(game, id) {
    county = game;
    sheet.hidden = false;
    $('proposal').scrollTop = 0;
    document.body.classList.add('planning');
    select('original', id);
    $('routes').firstElementChild.focus();
  }

  function close() {
    draft = null;
    sheet.hidden = true;
    fields.hidden = true;
    document.body.classList.remove('planning');
  }

  // 使用舆图相机的地面投影，转向、缩放时田牌跟随地块。静态模式使用平面田图。
  function align(map) {
    if (fields.hidden) return;
    let project;
    if (map) project = map.project;
    else {
      const area = draft ? $('surveyArea').getBoundingClientRect() :
        {width: innerWidth, height: innerHeight*.45, left: 0, top: innerHeight*.2};
      const unit = Math.min(area.width/18, area.height/13, 46);
      project = (x,z) => [area.left+area.width/2+(x-17.5)*unit,area.top+area.height/2+(z-10)*unit];
    }
    const [x,y] = project(0,0), [u,v] = project(1,0), [w,h] = project(0,1);
    const matrix = [u-x,v-y,w-x,h-y,x,y].map(n => n.toFixed(4)).join(' ');
    if (matrix === lastProjection) return;
    lastProjection = matrix;
    for (const group of [$('landPlan'), lines])
      group.setAttribute('transform', 'matrix(' + matrix + ')');
    for (const [id, center] of Object.entries(branchPlan.centers)) {
      const [left,top] = project(...center);
      $(id).style.left = left + 'px';
      $(id).style.top = top + 'px';
    }
  }

  fields.onclick = $('routes').onclick = e => {
    const route = e.target.closest('[data-route]');
    if (draft && route) select(route.dataset.route);
    else if (!draft && route?.classList.contains('plotTag')) visit(route.id);
  };
  return { open, close, align, showFields, get draft() { return draft; } };
}
