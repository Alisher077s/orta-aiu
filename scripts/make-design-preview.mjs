import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));const board={items:db.prepare('SELECT *,0 attendees,0 going FROM board').all(),hasMore:false,page:1};db.close();
mkdirSync('outputs',{recursive:true});
const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import Orta from './app/page';import {demoState} from './lib/demo';
window.fetch=async(url,options)=>{const mutation=options?.method==='POST';return {ok:!mutation,json:async()=>mutation?{error:'Это автономный просмотр дизайна. Регистрация и база данных работают только при запуске сервера ORTA.'}:String(url).includes('/api/community')?${JSON.stringify(board)}:demoState}};
createRoot(document.getElementById('root')).render(React.createElement(Orta));`;
const result=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'iife',platform:'browser',write:false,minify:true,define:{'process.env.NODE_ENV':'"production"'}});
let js=result.outputFiles[0].text.replaceAll('/images/community.png','data:image/png;base64,'+readFileSync('public/images/community.png').toString('base64'));
for(let n=1;n<=4;n++)js=js.replaceAll('/images/campus-'+n+'.webp','data:image/webp;base64,'+readFileSync('public/images/campus-'+n+'.webp').toString('base64'));
// Dynamic carousel paths are handled by static asset map.
const assets=Object.fromEntries([1,2,3,4].map(n=>['/images/campus-'+n+'.webp','data:image/webp;base64,'+readFileSync('public/images/campus-'+n+'.webp').toString('base64')]));
js='window.__ortaPreviewAssets='+JSON.stringify(assets)+';'+js;
const css=readFileSync('app/globals.css','utf8').replace("@import 'tailwindcss';",'');
writeFileSync('outputs/ORTA-design-preview.html',`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ORTA · просмотр дизайна RU / KZ</title><style>${css}body{padding-bottom:48px}.offline-preview-notice{position:fixed;z-index:150;bottom:0;left:0;right:0;background:#382447;color:#e5d7f0;text-align:center;padding:10px 20px;font:11px/1.5 Arial,sans-serif;box-shadow:0 -3px 20px #0001}.offline-preview-notice b{color:white}</style></head><body><div id="root"></div><aside class="offline-preview-notice"><b>Просмотр дизайна / Дизайн көрінісі.</b> Регистрация и база данных требуют запуска сервера ORTA. Тіркелу мен дерекқор үшін ORTA серверін іске қосу қажет.</aside><script>${js.replaceAll('</script','<\\/script')}</script></body></html>`);
console.log('Design-only preview created; backend actions explicitly disabled.');
