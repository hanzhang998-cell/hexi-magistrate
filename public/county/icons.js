'use strict';
function countyIcons(){
  const paths={
    domains:'M2 12h28L16 4zM4 15h24M6 15v10m5-10v10m10-10v10m5-10v10M3 26h26M1 29h30M16 4V1',
    civic:'M3 10 16 3l13 7-13 7zM9 14v6q7 5 14 0v-6M28 11v10M3 24l13 6 13-6M16 23v6',
    residents:'M4 5h24v22H4zM8 5v22M21 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12 22c0-7 12-7 12 0Zm-10-12h4m-4 6h4m-4 6h4',
    pin:'M16 29C12 23 6 18 6 12a10 10 0 1 1 20 0C26 18 20 23 16 29ZM20 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
    down:'m6 11 10 10 10-10',undo:'M12 6 4 14l8 8M4 14h15q9 0 9 11',redo:'m20 6 8 8-8 8M28 14H13q-9 0-9 11',
    book:'M16 8Q11 4 3 6v19q7-2 13 2 6-4 13-2V6Q21 4 16 8v19M8 11v9M20 12l5-1m-5 5 5-1',
    expand:'M4 12V4h8m8 0h8v8m0 8v8h-8m-8 0H4v-8',
    help:'M29 16a13 13 0 1 1-26 0 13 13 0 1 1 26 0ZM11.5 12a4.6 4.4 0 1 1 8 3Q16 17 16 20m0 4v-1',
    map:'m3 7 8-3 10 3 8-3v21l-8 3-10-3-8 3ZM11 4v21M21 7v21',
    north:'M16 2 6 29l10-7 10 7ZM16 2v20',
    plus:'M4 16h24M16 4v24',minus:'M4 16h24',go:'M5 16h22m-9-9 9 9-9 9',
    turn:'M5 15a11 11 0 1 1 3 9M4 6l1 9 9-1',close:'m7 7 18 18M25 7 7 25',
    view:'M2 16Q16-4 30 16 16 36 2 16ZM21.5 16a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0Z',
    road:'M13 4 3 28h26L19 4Zm-3 7h12M8 16h16M6 22h20M16 4v7m-3 0-1 5m7-5 1 5m-4 0v6m-6 0-1 6m13-6 1 6',
    canal:'M3 7Q19 13 29 4M3 27q8-6 26-4M3 16q3-3 7 0t7 0 7 0 6 0M7 5 3 3m20 25 6 1',
    bridge:'M2 20Q16 9 30 20M3 26q13-15 26 0M3 14Q16 4 29 14M5 11v8m7-12v8m8-8v8m7-4v8M10 28q3-2 6 0t6 0',
    wall:'M3 27V7h5v5h5V7h6v5h5V7h5v20ZM3 16h26M3 22h26M10 16v6m12-6v6m-6 0v5',
    gate:'M2 13q6 1 10-7h8q4 8 10 7l-3 3H5ZM12 6l-2-2m10 2 2-2M7 16v5m5-5v5m8-5v5m5-5v5M2 29l2-8h24l2 8H19v-2a3 3 0 0 0-6 0v2Z',
    house:'M2 14q6 0 9-8h10q3 8 9 8l-3 3H5ZM6 17v10h20V17M3 27h26M13 27v-7h6v7M9 20v4m14-4v4M10 4l1 2m10 0 1-2',
    shop:'M4 14 8 6h16l4 8H4Zm0 0v1q3 6 6 0 3 6 6 0 3 6 6 0 3 6 6 0v-1M6 18v9h20v-9m-16-4 2-8m4 8V6m6 8-2-8M10 27v-6h5v6m3-5h5',
    farm:'M2 20 16 13l14 7-14 8ZM8 23l13-7m-9 10 14-8M16 13V9q-6 0-7-5 7 0 7 5 2-6 7-6-1 6-7 6M7 15v-3l-3-2m3 2 2-2',
    tree:'M4 28h24M16 28V13m0 10-5-7m5 4 5-6M10 21a5 5 0 0 1-4-8q-1-6 5-6 4-8 10-1 6 0 5 7 6 8-6 9',
    erase:'M5 5q12-3 21 7l-6 6-4-5-11 15-3-3L13 10ZM17 23l10 6m-9 0 9-6'
  };
  for(const el of document.querySelectorAll('[data-icon]')){
    el.innerHTML='<svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+paths[el.dataset.icon]+'"/></svg>';
    if(el.title)el.setAttribute('aria-label',el.title);
  }
}
