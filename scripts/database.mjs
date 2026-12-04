import {readdirSync,mkdirSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {DatabaseSync,backup} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
const action=process.argv[2]||'info';
if(!['info','backup','open','shell','users'].includes(action))throw Error('Команды: info, backup, open, shell, users');
const root='.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
if(!existsSync(root))throw Error('Сначала запустите npm run local для создания базы.');
const matches=readdirSync(root).filter(f=>f.endsWith('.sqlite')&&f!=='metadata.sqlite').filter(f=>{
 const d=new DatabaseSync(join(root,f),{readOnly:true});
 try{return !!d.prepare("SELECT name FROM sqlite_master WHERE name='users'").get()}finally{d.close()}
});
if(matches.length!==1)throw Error('Нужна ровно одна база ORTA; найдено: '+matches.length);
const file=resolve(root,matches[0]);
console.log('Рабочая локальная база SQLite:',file);
console.log('Это база локального сайта. Публичный сайт использует отдельную базу.');
const db=new DatabaseSync(file,{readOnly:true});
try{
 if(action==='info'){
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all();
  console.table(tables.map(t=>({table:t.name,rows:db.prepare('SELECT count(*) AS n FROM "'+t.name.replaceAll('"','""')+'"').get().n})));
 }
 if(action==='users')console.table(db.prepare('SELECT id,name,email,role,status,created_at FROM users ORDER BY created_at DESC LIMIT 100').all());
 if(action==='backup'||action==='open'){
  mkdirSync('backups',{recursive:true});
  const out=resolve('backups','orta-'+new Date().toISOString().replaceAll(':','-')+'.sqlite');
  await backup(db,out);
  console.log('Согласованная копия всей базы:',out);
  if(action==='open'){
   console.log('Открой этот файл в SQLiteStudio / DB Browser for SQLite. Копия не обновляется автоматически.');
   const command=process.platform==='darwin'?'open':process.platform==='win32'?'explorer':'xdg-open';
   const args=process.platform==='darwin'?['-R',out]:process.platform==='win32'?['/select,'+out]:[resolve('backups')];
   const result=spawnSync(command,args,{stdio:'inherit'});if(result.error)console.log('Открой папку backups вручную.');
  }
 }
}finally{db.close()}
if(action==='shell'){
 console.log('Режим только чтения. Команды: .tables, SELECT name,email,status FROM users; , .quit');
 const result=spawnSync('sqlite3',['-readonly','-header','-column',file],{stdio:'inherit'});
 if(result.error){console.error('Команда sqlite3 не найдена. Используй npm run db:users или SQLiteStudio.');process.exitCode=1}
 else process.exitCode=result.status||0;
}
