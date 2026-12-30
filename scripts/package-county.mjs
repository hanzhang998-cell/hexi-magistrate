import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../public/county/',import.meta.url));
const read=name=>readFileSync(resolve(root,name),'utf8');
const governing=process.argv[2]==='--reign';
const output=resolve(process.argv[governing?3:2] || (governing?'dist/河西守令.html':'dist/河西守令-县城与郊野.html'));
const license=read('../demo/LICENSE');
const html=read('index.html')
  .replace('<body>',governing?'<body data-reign>':'<body>')
  .replace(/^.*(?:href|src)="\.\.\/reign\/.*$/gm,line=>governing?line:'')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,src)=>'<style>\n'+read(src)+'\n</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>{
    const notice=src.endsWith('/three.min.js')?'/*\n'+license+'*/\n':'';
    return '<script>\n'+notice+read(src).replace(/<\/script/gi,'<\\/script')+'\n</script>';
  });
if(/<script src=|<link rel="stylesheet"/.test(html)||!html.includes(license))throw Error('仍有外部依赖或缺少 Three.js 许可');
mkdirSync(dirname(output),{recursive:true});
writeFileSync(output,html);
console.log('离线试玩文件已生成 '+output);
