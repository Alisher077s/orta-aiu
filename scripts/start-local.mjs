import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
const run=(cmd,args)=>{const r=spawnSync(cmd,args,{stdio:'inherit',env:process.env});if(r.status!==0)process.exit(r.status||1)};
if(!existsSync('node_modules'))run('npm',['ci']);
if(!existsSync('.dev.vars')){writeFileSync('.dev.vars','ORTA_SETUP_TOKEN='+randomBytes(32).toString('hex')+'\n',{mode:0o600});console.log('Создан личный ключ настройки в .dev.vars. Не передавайте этот файл другим.');}
run('npm',['run','build']);
mkdirSync('.sites-runtime',{recursive:true});
const record='.sites-runtime/applied-migrations.json';
const done=existsSync(record)?JSON.parse(readFileSync(record,'utf8')):[];
for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())if(!done.includes(name)){run(process.execPath,['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state','--file','drizzle/'+name]);done.push(name);writeFileSync(record,JSON.stringify(done));}
console.log('Откройте адрес, который появится ниже. Админ-панель: /admin.');
run('npm',['run','dev']);
