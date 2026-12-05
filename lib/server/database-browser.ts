import {type DataRepository} from './repository';
import {assert} from './security';
const quote=(name:string)=>'"'+name.replaceAll('"','""')+'"';
const privateFields=new Set(['password','token','avatar']);
/** Read-only, bounded access. Identifiers must come from the database schema. */
export class DatabaseBrowser {
 constructor(private repository:DataRepository){}
 async tables(){return this.repository.all("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name")}
 async page(name:string,page=1){
  assert(Number.isSafeInteger(page)&&page>=1&&page<=100000,'Неверная страница');
  const tables=await this.tables();
  assert(tables.some(t=>t.name===name),'Таблица не найдена',404);
  const columns=await this.repository.all('PRAGMA table_info('+quote(name)+')');
  const visible=columns.filter(c=>!privateFields.has(c.name));
  const fields=visible.map(c=>quote(c.name)).join(',');
  const key=columns.filter(c=>c.pk).sort((a,b)=>a.pk-b.pk).map(c=>quote(c.name)).join(',')||'rowid';
  const total=await this.repository.one('SELECT count(*) AS total FROM '+quote(name));
  const rows=await this.repository.all('SELECT '+fields+' FROM '+quote(name)+' ORDER BY '+key+' LIMIT 25 OFFSET ?',[(page-1)*25]);
  return {table:name,page,pageSize:25,total:total?.total||0,columns:visible.map(c=>({name:c.name,type:c.type,primaryKey:!!c.pk,required:!!c.notnull})),hiddenColumns:columns.filter(c=>privateFields.has(c.name)).map(c=>c.name),rows};
 }
}
