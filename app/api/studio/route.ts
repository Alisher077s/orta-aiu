import {StudioService} from '@/lib/server/studio';
import {env} from 'cloudflare:workers';
import {Repository} from '@/lib/server/repository';
import {AuthService} from '@/lib/server/auth';
import {ProfileService} from '@/lib/server/profiles';
import {CommunityService} from '@/lib/server/community';
import {PaymentService} from '@/lib/server/payments';
import {sameOrigin,assert,AppError} from '@/lib/server/security';
import {ZodError} from 'zod';
export const dynamic='force-dynamic';
async function handle(req:Request){const headers={'Cache-Control':'private, no-store'};try{
 const r=new Repository(env.DB!),auth=new AuthService(r),u=auth.require(await auth.current(req)),payments=new PaymentService(r);
 if(req.method==='GET'){
 if(new URL(req.url).searchParams.get('view')==='payments')return Response.json({items:await payments.list(u)},{headers});
 if(new URL(req.url).searchParams.get('view')==='wallet')return Response.json(await payments.wallet(u,new URL(req.url).searchParams),{headers});
 auth.require(u,true);return Response.json(await new StudioService(r).list(new URL(req.url).searchParams),{headers});
 }
 sameOrigin(req);const raw=await req.text();assert(raw.length<20000,'Запрос слишком большой',413);let b;try{b=JSON.parse(raw)}catch{throw new AppError('Неверный JSON')};assert(b&&typeof b==='object','Неверный запрос');
 if(b.action==='payment.test'){auth.approved(u);return Response.json(await payments.pay(u,b.id),{headers})}
 auth.require(u,true);
 if(b.action==='user.create'){await auth.register({...b,consent:true},'admin:'+u.id);return Response.json({message:'Студент добавлен. Анкету можно подтвердить в админке.'},{headers})}
 if(b.action==='payment.refund'){const payment=await r.one("SELECT * FROM payments WHERE id=? AND status='paid'",[b.id]);assert(payment,'Оплата не найдена',404);await r.batch([{sql:"UPDATE payments SET status='refunded' WHERE id=?",params:[b.id]},{sql:"UPDATE meetings SET status='cancelled' WHERE id=? AND status IN ('pending','confirmed')",params:[payment.meeting_id]},r.log(u.id,'payment.sandbox.refunded',b.id)]);}
 else if(b.action==='post.delete')await new ProfileService(r).deletePost(u,b.id);
 else if(b.action==='project.delete')await new CommunityService(r).deleteProject(u,b);
 else if(b.action==='board.delete')await r.batch([{sql:'DELETE FROM board WHERE id=?',params:[b.id]},r.log(u.id,'board.deleted',b.id)]);
 else if(b.action==='offer.hide')await r.batch([{sql:"UPDATE offers SET status='hidden' WHERE id=?",params:[b.id]},r.log(u.id,'offer.hidden',b.id)]);
 else if(b.action==='user.archive'){
 const target=await r.one("SELECT id FROM users WHERE id=? AND role='student'",[b.id]);assert(target,'Студент не найден',404);
 await r.batch([{sql:"UPDATE users SET suspended=1,status='rejected',password=NULL,avatar=NULL,avatar_version=NULL,name='Удалённый участник',email=?,bio='',skills='',learning='',portfolio='',interests='',availability='flexible',search_text='',program='',group_name='',reason='' WHERE id=?",params:['deleted-'+target.id+'@invalid.local',target.id]},{sql:'DELETE FROM sessions WHERE user_id=?',params:[target.id]},{sql:'DELETE FROM posts WHERE author_id=?',params:[target.id]},{sql:'DELETE FROM comments WHERE author_id=?',params:[target.id]},{sql:"UPDATE projects SET status='hidden' WHERE owner_id=?",params:[target.id]},{sql:"UPDATE offers SET status='hidden' WHERE owner_id=?",params:[target.id]},r.log(u.id,'user.archived',target.id)]);
 }else throw new AppError('Неизвестное действие');
 return Response.json({message:'Изменения сохранены'},{headers});
 }catch(e){return Response.json({error:e instanceof AppError?e.message:e instanceof ZodError?'Проверь поля формы':'Не удалось выполнить действие'},{status:e instanceof AppError?e.status:e instanceof ZodError?400:500,headers})}}
export const GET=handle;export const POST=handle;
