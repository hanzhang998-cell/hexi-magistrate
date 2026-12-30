'use strict';

// 仅在查阅时重放所需的一段任职档。返回的账簿、田册和地籍均属于独立的一局。
(function(root) {
  function at(game,year,terrainAt) {
    if(!Number.isSafeInteger(year)||year<0)return null;
    const index=game.s.career.years.findIndex(row=>row.year===year);
    if(year!==0 && index<0)return null;
    const file=JSON.parse(game.file());
    if(year===0) {
      file.ticks=0;
      file.journal=[];
    } else {
      // 大灾剧本从第二年上任。按实历年考的顺序找换年命令，不能直接用纪年乘日数。
      // 定考、请留、换年和新岁第一笔开支可能在同一刻，必须保留命令次序。
      let crossed=0;
      const end=file.journal.findIndex(([,module,id])=>module==='career'&&id==='next'&&crossed++===index);
      if(end>=0) {
        file.ticks=file.journal[end][0];
        file.journal.length=end;
      }
      // 尚未开印或已经离任的末年，保留已作出的诏书答复。
    }
    return root.Reign.load(JSON.stringify(file),terrainAt);
  }
  root.ReignHistory={at};
})(globalThis);
