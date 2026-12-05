import {type DataRepository} from './repository';
import {assert} from './security';

export const normalizeSearch=(value:string)=>value.normalize('NFKC').toLocaleLowerCase('ru');
export function searchQuery(params:URLSearchParams){const q=normalizeSearch((params.get('q')||'').trim());assert(q.length<=100,'Поисковый запрос слишком длинный');return q}
// SQLite lower() only handles ASCII. Keep a Unicode-normalized projection for RU/KZ.
// Old rows are upgraded in bounded batches; ordinary edits invalidate their projection.
export async function ensureSearchIndex(r:DataRepository,table:'posts'|'board'|'projects'|'offers'|'users'){
 const columns={posts:'title,body',board:'title,body,location,title_kk,body_kk',projects:'title,description,skills',offers:'title,description',users:'name,skills,bio,program'}[table];
 for(;;){const rows=await r.all(`SELECT id,${columns} FROM ${table} WHERE search_text='' LIMIT 100`);if(!rows.length)return;
 await r.batch(rows.map(row=>({sql:`UPDATE ${table} SET search_text=? WHERE id=? AND search_text=''`,params:[normalizeSearch(columns.split(',').map(c=>row[c]).join(' '))||' ',row.id]})));}
}
