'use strict';
// 仅检查交付游戏的依赖。原型参考图、材质与开发用截图不进入运行页面。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../public'),county=path.join(root,'county');
const read=f=>fs.readFileSync(f,'utf8');
const index=read(path.join(county,'index.html')),license=read(path.join(root,'demo/LICENSE'));
const assets=Array.from(index.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g),m=>m[1]);
assert.equal(new Set(assets).size,assets.length);
assert(assets.includes('../demo/three.min.js'));
assert.match(license,/Permission is hereby granted/);
for(const file of assets){
  assert(/^(?:(?:\.\.\/reign\/)?[a-z-]+\.(?:js|css)|\.\.\/demo\/three\.min\.js)$/.test(file),file);
  const text=read(path.resolve(county,file));
  if(file.endsWith('three.min.js')){
    assert(text.includes('SPDX-License-Identifier: MIT')&&text.includes('="160"'));
  }else{
    assert(!/(?:@import\s|\burl\(\s*["']?(?!data:|#)[^)]*\)|\b(?:fetch|import)\s*\(|new\s+(?:XMLHttpRequest|WebSocket|Audio|Image)\b)/.test(text),file);
  }
}
assert(!/<(?:audio|video|object|embed|img|iframe|source|track)\b/i.test(index));
console.log('运行入口',assets.filter(f=>f.endsWith('.js')).length,'份脚本，',assets.filter(f=>f.endsWith('.css')).length,'份样式，Three.js r160 MIT 通知在库。');
if(process.argv.includes('--dist')){
  for(const name of ['河西守令','河西守令-县城与郊野']){
    const html=read(path.join(__dirname,'../dist',name+'.html'));
    assert(html.includes(license)&&!/<script\s+src=|<link rel="stylesheet"/.test(html));
    assert.equal(html.includes('ReignDomainSamples'),name==='河西守令');
    assert.equal(html.includes('ReignSocietySamples'),name==='河西守令');
    assert.equal(html.includes('ReignTownSamples'),name==='河西守令');
  }
  console.log('双入口已内嵌资源及许可。');
}
