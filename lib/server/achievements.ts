import {type DataRepository,type Row} from './repository';
import {assert} from './security';
export class AchievementService {
 constructor(public r:DataRepository){}
 async passport(id:string){
 const entries=await this.r.all('SELECT id,kind,source,points,created_at FROM experience WHERE user_id=? ORDER BY id DESC',[id]);
 const total=entries.reduce((n,e)=>n+e.points,0);
 const levels=[0,50,150,350,700];const level=levels.filter(n=>total>=n).length;
 return {total,level,next:levels[level]??null,entries,badges:['profile','help','project'].filter(k=>entries.some(e=>e.kind===k))};
 }
 async complete(u:Row,b:Row){
 assert(u.role==='admin'&&!u.suspended,'Только администратор подтверждает результат',403);
 assert(typeof b.evidence==='string'&&b.evidence.trim().length>=15&&b.evidence.length<=1000,'Опиши проверенный результат (15–1000 символов)');
 const p=await this.r.one("SELECT id FROM projects WHERE id=? AND status<>'hidden'",[b.id]);assert(p,'Проект не найден',404);
 assert(!await this.r.one('SELECT project_id FROM project_completions WHERE project_id=?',[b.id]),'Результат уже подтверждён',409);
 await this.r.batch([{sql:'INSERT INTO project_completions(project_id,approved_by,evidence) VALUES(?,?,?)',params:[b.id,u.id,b.evidence.trim()]},{sql:"UPDATE projects SET status='closed' WHERE id=?",params:[b.id]},this.r.log(u.id,'project.completed',b.id)]);
 return {message:'Результат подтверждён. Участникам начислено по 100 XP'};
 }
}
