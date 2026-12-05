import {type DataRepository} from './repository';
import {assert} from './security';
import {ensureSearchIndex,searchQuery} from './search';

export class StudioService{
 constructor(private r:DataRepository){}
 async list(params:URLSearchParams){
  const kind=params.get('kind')||'posts',q=searchQuery(params),status=params.get('status')||'',page=Number(params.get('page')||1);
  assert(Number.isInteger(page)&&page>=1&&page<=10000,'Неверная страница');
  const config:Record<string,{from:string;fields:string;where:string;search:string;status:string;date:string;states:string[]}>={
   posts:{from:'posts t JOIN users u ON u.id=t.author_id',fields:'t.*,u.name',where:'1=1',search:"t.search_text||' '||u.search_text",status:"'published'",date:'t.created_at',states:['published']},
   board:{from:'board t',fields:'t.*',where:'1=1',search:'t.search_text',status:'t.status',date:'t.created_at',states:['published','draft','archived']},
   users:{from:'users t',fields:'t.id,t.name,t.email,t.status,t.suspended,t.program,t.group_name,t.created_at',where:"t.role='student'",search:"t.search_text||' '||lower(t.email)||' '||t.group_name",status:"CASE WHEN t.suspended=1 THEN 'suspended' ELSE t.status END",date:'t.created_at',states:['pending','approved','rejected','suspended']},
   projects:{from:'projects t JOIN users u ON u.id=t.owner_id',fields:'t.*,u.name',where:'1=1',search:"t.search_text||' '||u.search_text",status:'t.status',date:'t.created_at',states:['open','closed','hidden']},
   offers:{from:'offers t JOIN users u ON u.id=t.owner_id',fields:'t.*,u.name',where:'1=1',search:"t.search_text||' '||u.search_text",status:'t.status',date:'t.created_at',states:['open','hidden']},
   payments:{from:'payments t JOIN users u ON u.id=t.payer_id JOIN meetings m ON m.id=t.meeting_id JOIN offers o ON o.id=m.offer_id',fields:'t.*,u.name,o.title',where:'1=1',search:"u.search_text||' '||o.search_text",status:'t.status',date:'t.created_at',states:['paid','refunded']},
  };
  assert(Object.hasOwn(config,kind),'Неизвестный раздел');const c=config[kind];assert(!status||c.states.includes(status),'Неверный статус');
  await ensureSearchIndex(this.r,'users');await ensureSearchIndex(this.r,kind==='payments'?'offers':kind as 'posts'|'board'|'users'|'projects'|'offers');
  const where=`${c.where} AND (?='' OR instr(${c.search},?)>0 OR instr(t.id,?)>0) AND (?='' OR ${c.status}=?)`,args=[q,q,q,status,status];
  const total=await this.r.one(`SELECT count(*) total FROM ${c.from} WHERE ${where}`,args);
  const items=await this.r.all(`SELECT ${c.fields},${c.status} display_status FROM ${c.from} WHERE ${where} ORDER BY ${c.date} DESC,t.id LIMIT 20 OFFSET ?`,[...args,(page-1)*20]);
  return {items,total:total!.total,page,pageSize:20};
 }
}
