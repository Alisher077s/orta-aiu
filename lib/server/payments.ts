import {type DataRepository,type Row} from './repository';
import {assert} from './security';
import {ensureSearchIndex,searchQuery} from './search';
export class PaymentService{
 constructor(private r:DataRepository){}
 async wallet(u:Row,params:URLSearchParams){
  const q=searchQuery(params),direction=params.get('direction')||'all',status=params.get('status')||'',page=Number(params.get('page')||1);
  assert(['all','incoming','outgoing'].includes(direction)&&['','paid','refunded','unpaid','cancelled'].includes(status),'Неверный фильтр');assert(Number.isInteger(page)&&page>=1&&page<=10000,'Неверная страница');
  await ensureSearchIndex(this.r,'offers');await ensureSearchIndex(this.r,'users');
  const from='meetings m JOIN offers o ON o.id=m.offer_id JOIN users h ON h.id=m.host_id JOIN users g ON g.id=m.guest_id LEFT JOIN payments p ON p.meeting_id=m.id';
  const state="coalesce(p.status,CASE WHEN m.status='cancelled' OR datetime(m.starts)<=datetime('now') THEN 'cancelled' ELSE 'unpaid' END)";
  const where=`m.price>0 AND (m.guest_id=? OR m.host_id=?) AND (?='all' OR (?='incoming' AND m.host_id=?) OR (?='outgoing' AND m.guest_id=?)) AND (?='' OR instr(o.search_text||' '||h.search_text||' '||g.search_text,?)>0) AND (?='' OR ${state}=?)`;
  const args=[u.id,u.id,direction,direction,u.id,direction,u.id,q,q,status,status];
  const total=await this.r.one(`SELECT count(*) total FROM ${from} WHERE ${where}`,args);
  const items=await this.r.all(`SELECT m.id,m.starts,m.price,m.status meeting_status,o.title,p.id payment_id,${state} status,p.created_at,CASE WHEN m.guest_id=? THEN 'outgoing' ELSE 'incoming' END direction,CASE WHEN m.guest_id=? THEN h.name ELSE g.name END counterpart FROM ${from} WHERE ${where} ORDER BY coalesce(p.created_at,m.starts) DESC,m.id LIMIT 20 OFFSET ?`,[u.id,u.id,...args,(page-1)*20]);
  const summary=await this.r.one(`SELECT coalesce(sum(CASE WHEN p.status='paid' AND m.guest_id=? THEN p.amount ELSE 0 END),0) sent,coalesce(sum(CASE WHEN p.status='paid' AND m.host_id=? THEN p.amount ELSE 0 END),0) received,coalesce(sum(CASE WHEN p.status='refunded' AND m.guest_id=? THEN p.amount ELSE 0 END),0) refunded,coalesce(sum(CASE WHEN p.id IS NULL AND m.guest_id=? AND m.status IN ('pending','confirmed') AND datetime(m.starts)>datetime('now') THEN m.price ELSE 0 END),0) due FROM ${from} WHERE m.price>0 AND (m.guest_id=? OR m.host_id=?)`,[u.id,u.id,u.id,u.id,u.id,u.id]);
  return {items,summary,total:total!.total,page,pageSize:20,mode:'sandbox'};
 }
 async list(u:Row){return this.r.all(`SELECT m.id,m.price,m.status meeting_status,o.title,p.id payment_id,p.status,p.created_at FROM meetings m JOIN offers o ON o.id=m.offer_id LEFT JOIN payments p ON p.meeting_id=m.id WHERE m.price>0 AND m.guest_id=? ORDER BY m.starts DESC LIMIT 100`,[u.id])}
 async pay(u:Row,id:string){const m=await this.r.one('SELECT * FROM meetings WHERE id=?',[id]);assert(m&&m.guest_id===u.id,'Оплатить может только участник встречи',403);assert(m.price>0&&['pending','confirmed'].includes(m.status)&&new Date(m.starts).getTime()>Date.now(),'Встреча недоступна для оплаты');const result=await this.r.batch([{sql:"INSERT OR IGNORE INTO payments(id,meeting_id,payer_id,amount) SELECT ?,id,guest_id,price FROM meetings WHERE id=? AND guest_id=? AND price>0 AND status IN ('pending','confirmed') AND datetime(starts)>datetime('now')",params:[crypto.randomUUID(),id,u.id]},this.r.log(u.id,'payment.sandbox',id)]);assert(await this.r.one("SELECT id FROM payments WHERE meeting_id=? AND status='paid'",[id]),'Оплата не выполнена',409);return {message:'Тестовая оплата выполнена. Деньги не списывались.'}}
}
