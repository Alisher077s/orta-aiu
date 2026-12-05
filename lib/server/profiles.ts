import {postTrashStatement} from './moderation';
import {validateMedia} from './media';
import { type DataRepository, type Row } from './repository';
import { assert } from './security';
import { AchievementService } from './achievements';
import { z } from 'zod';
const postSchema=z.object({title:z.string().trim().min(3,'Заголовок: от 3 до 120 символов').max(120),body:z.string().trim().min(10,'Текст: от 10 до 5000 символов').max(5000)});
const publicFields="u.id,u.name,u.status,u.program,u.course,u.group_name,u.bio,u.skills,u.learning,u.portfolio,CASE WHEN u.avatar_version IS NOT NULL THEN '/api/avatar?id='||u.id||'&v='||u.avatar_version ELSE NULL END avatar_url";
// The review recipient is always the other meeting participant; unfinished meetings never count.
const ratingJoin=`LEFT JOIN (SELECT CASE WHEN r.author_id=m.host_id THEN m.guest_id ELSE m.host_id END recipient,round(avg(r.rating),1) rating,count(*) review_count FROM reviews r JOIN meetings m ON m.id=r.meeting_id JOIN users a ON a.id=r.author_id WHERE m.status='completed' AND r.author_id IN(m.host_id,m.guest_id) AND a.suspended=0 GROUP BY recipient) scores ON scores.recipient=u.id`;
export function validateAvatar(data:unknown){
 assert(typeof data==='string'&&data.startsWith('data:image/jpeg;base64,'),'Выбери фотографию JPEG, PNG или WebP');
 const encoded=data.slice(23);assert(encoded.length>0&&encoded.length<=175000&&/^[A-Za-z0-9+/]+={0,2}$/.test(encoded),'Фотография слишком большая',413);
 let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))}catch{throw new Error('Invalid avatar encoding')}
 assert(bytes.length<=128*1024,'Фотография слишком большая',413);
 assert(bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217,'Некорректная фотография');
 let found=false;for(let i=2;i<bytes.length-3;){if(bytes[i]!==255)break;const marker=bytes[i+1];if(marker===218||marker===217)break;const length=(bytes[i+2]<<8)+bytes[i+3];assert(length>=2&&i+2+length<=bytes.length,'Некорректная фотография');if([192,193,194].includes(marker)){const h=(bytes[i+5]<<8)+bytes[i+6],w=(bytes[i+7]<<8)+bytes[i+8];assert(w>0&&h>0&&w<=1024&&h<=1024,'Максимальный размер аватарки — 1024 × 1024');found=true;break}i+=length+2}
 assert(found,'Некорректная фотография');return data;
}
export class ProfileService{
 constructor(public r:DataRepository){}
 async search(params:URLSearchParams){
 const q=(params.get('q')||'').trim().normalize('NFKC').toLocaleLowerCase('ru');assert(q.length<=100,'Поисковый запрос слишком длинный');
 const course=params.get('course')||'';assert(!course||/^[1-6]$/.test(course),'Неверный курс');
 const page=Number(params.get('page')||1);assert(Number.isInteger(page)&&page>=1&&page<=10000,'Неверная страница');
 const sort=params.get('sort')||'name';assert(['name','rating','reviews'].includes(sort),'Неверная сортировка');
 // Lazy backfill for existing accounts; newly edited profiles update the index in the same transaction.
 const missing=await this.r.all("SELECT id,name,skills,bio,program FROM users WHERE search_text='' LIMIT 1000");
 if(missing.length)await this.r.batch(missing.map(u=>({sql:"UPDATE users SET search_text=? WHERE id=? AND search_text=''",params:[[u.name,u.skills,u.bio,u.program].join(' ').normalize('NFKC').toLocaleLowerCase('ru'),u.id]})));
 const where="u.status='approved' AND u.suspended=0 AND u.role='student' AND (?='' OR instr(u.search_text,?)>0) AND (?='' OR u.course=?)";
 const args=[q,q,course,course];const count=await this.r.one('SELECT count(*) total FROM users u WHERE '+where,args);
 const order={name:'u.name COLLATE NOCASE ASC,u.id',rating:'scores.rating DESC,scores.review_count DESC,u.name,u.id',reviews:'scores.review_count DESC,scores.rating DESC,u.name,u.id'}[sort];
 const people=await this.r.all(`SELECT ${publicFields},scores.rating,coalesce(scores.review_count,0) review_count FROM users u ${ratingJoin} WHERE ${where} ORDER BY ${order} LIMIT 24 OFFSET ?`,[...args,(page-1)*24]);
 return {people,total:count!.total,page,pageSize:24};
 }
 async detail(viewer:Row,id:string){
 const person=await this.r.one(`SELECT ${publicFields},scores.rating,coalesce(scores.review_count,0) review_count FROM users u ${ratingJoin} WHERE u.id=? AND u.suspended=0 AND (u.status='approved' OR u.id=?)`,[id,viewer.id]);assert(person,'Профиль не найден',404);
 const [projects,posts,reviews]=await Promise.all([
 this.r.all("SELECT p.*,u.name owner_name,(SELECT count(*) FROM members m WHERE m.project_id=p.id) member_count FROM projects p JOIN users u ON u.id=p.owner_id WHERE p.status<>'hidden' AND EXISTS(SELECT 1 FROM members m WHERE m.project_id=p.id AND m.user_id=?) ORDER BY p.created_at DESC",[id]),
 this.feed(id),
 this.r.all(`SELECT r.id,r.rating,r.comment,a.name author_name,m.starts FROM reviews r JOIN meetings m ON m.id=r.meeting_id JOIN users a ON a.id=r.author_id WHERE m.status='completed' AND a.suspended=0 AND ((m.host_id=? AND r.author_id=m.guest_id) OR (m.guest_id=? AND r.author_id=m.host_id)) ORDER BY m.starts DESC LIMIT 30`,[id,id])]);
 const social=await this.r.one(`SELECT
 (SELECT count(*) FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.following_id=? AND u.suspended=0 AND u.status='approved') followers,
 (SELECT count(*) FROM follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=? AND u.suspended=0 AND u.status='approved') following_count,
 EXISTS(SELECT 1 FROM follows WHERE follower_id=? AND following_id=?) following,
 (SELECT count(*) FROM posts WHERE author_id=?) post_count`,[id,id,viewer.id,id,id]);
 return {...person,...social,projects,posts,reviews,passport:await new AchievementService(this.r).passport(id)};
 }
 async saveAvatar(u:Row,data:unknown){const avatar=data===null?null:validateAvatar(data);await this.r.batch([{sql:'UPDATE users SET avatar=?,avatar_version=? WHERE id=?',params:[avatar,avatar?crypto.randomUUID():null,u.id]},this.r.log(u.id,avatar?'avatar.updated':'avatar.removed',u.id)]);return {message:avatar?'Аватарка сохранена':'Аватарка удалена'}}
 async feed(author?:string){return this.r.all("SELECT p.*,u.name author_name,CASE WHEN u.avatar_version IS NOT NULL THEN '/api/avatar?id='||u.id||'&v='||u.avatar_version ELSE NULL END avatar_url FROM posts p JOIN users u ON u.id=p.author_id WHERE u.suspended=0 AND u.status='approved' AND (?='' OR p.author_id=?) ORDER BY p.created_at DESC,p.id LIMIT 100",[author||'',author||''])}
 async savePost(u:Row,b:Row){const p=postSchema.parse(b);const prior=b.id?await this.r.one('SELECT * FROM posts WHERE id=?',[b.id]):null;const media=await validateMedia(this.r,u,b.media,prior?.media||'[]');const format=b.format||prior?.format||'post';assert(['post','reel'].includes(format),'Неверный формат');if(format==='reel'){const ids=JSON.parse(media);assert(ids.length===1,'Для Reels нужно одно видео');assert((await this.r.one('SELECT mime FROM media_files WHERE id=?',[ids[0]]))?.mime?.startsWith('video/'),'Reels содержит только видео');}if(b.id){const old=await this.r.one('SELECT author_id FROM posts WHERE id=?',[b.id]);assert(old&&(old.author_id===u.id||u.role==='admin'),'Редактировать публикацию может только автор',403);await this.r.batch([{sql:"UPDATE posts SET search_text='',title=?,body=?,media=?,format=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",params:[p.title,p.body,media,format,b.id]},this.r.log(u.id,'post.updated',b.id)]);}else{const id=crypto.randomUUID();await this.r.batch([{sql:'INSERT INTO posts(id,author_id,title,body,media,format) VALUES(?,?,?,?,?,?)',params:[id,u.id,p.title,p.body,media,format]},this.r.log(u.id,'post.created',id)]);}return {message:'Публикация сохранена'}}
 async deletePost(u:Row,id:string){const p=await this.r.one('SELECT author_id FROM posts WHERE id=?',[id]);assert(p&&(p.author_id===u.id||u.role==='admin'),'Нет доступа к публикации',403);await this.r.batch([postTrashStatement(id,u.id),{sql:'DELETE FROM posts WHERE id=?',params:[id]},this.r.log(u.id,'post.deleted',id)]);return {message:'Публикация удалена'}}
}
