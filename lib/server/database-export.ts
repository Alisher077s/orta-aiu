import { Repository } from './repository';
const identifier=(s:string)=>'"'+s.replaceAll('"','""')+'"';

// One D1 batch reads all application tables in a single transaction.
// Restore triggers only AFTER rows, so importing cannot award XP twice.
export async function exportDatabase(r:Repository){
 const schema=await r.all("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND type IN ('table','index','trigger','view') ORDER BY type,name");
 const tables=schema.filter(s=>s.type==='table');
 const columns=await Promise.all(tables.map(t=>r.all(`PRAGMA table_info(${identifier(t.name)})`)));
 const statements=tables.map((t,i)=>{
  const names=columns[i].map(c=>identifier(c.name));
  const values=names.map(c=>`CASE typeof(${c}) WHEN 'text' THEN 'CAST(X''' || hex(${c}) || ''' AS TEXT)' ELSE quote(${c}) END`).join(" || ',' || ");
  const prefix=`INSERT INTO ${identifier(t.name)} (${names.join(',')}) VALUES (`;
  return r.stmt(`SELECT ? || ${values} || ');' AS statement FROM ${identifier(t.name)}`,[prefix]);
 });
 const results=await r.db.batch<{statement:string}>(statements);
 const parts=['-- ORTA full application database export '+new Date().toISOString(),'-- Private backup: includes password hashes, sessions and personal data.','-- Import into a NEW empty SQLite database.','PRAGMA foreign_keys=OFF;','BEGIN TRANSACTION;',...tables.map(t=>t.sql+';')];
 for(const result of results){if(!result.success)throw Error('Export failed');for(const row of result.results)parts.push(row.statement)}
 parts.push(...schema.filter(s=>s.type!=='table').map(s=>s.sql+';'),'COMMIT;','PRAGMA foreign_keys=ON;');
 return parts.join('\n')+'\n';
}
