import {env} from 'cloudflare:workers';
import {ZodError} from 'zod';
import {Repository} from '@/lib/server/repository';
import {AuthService} from '@/lib/server/auth';
import {ProfileService} from '@/lib/server/profiles';
import {SocialService} from '@/lib/server/social';
import {EmailService} from '@/lib/server/email';
import {AppError,assert,sameOrigin} from '@/lib/server/security';
export const dynamic='force-dynamic';
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function handle(req:Request){try{const r=new Repository(env.DB!),auth=new AuthService(r),s=new SocialService(r),mail=new EmailService(r,env as any);const user=await auth.current(req);const p=new URL(req.url).searchParams;
 if(req.method==='GET'){if(p.get('view')==='board')return json(await s.board(user,p));const u=auth.require(user);if(p.get('view')==='email')return json({configured:mail.configured,verified:!!u.email_verified_at});auth.approved(u);if(p.get('view')==='comments')return json(await s.comments(p.get('id')||'',Number(p.get('page')||1)));return json(await s.feed(u,p));}
 sameOrigin(req);const raw=await req.text();assert(raw.length<20000,'Запрос слишком большой',413);let b;try{b=JSON.parse(raw)}catch{throw new AppError('Неверный JSON')};assert(b&&typeof b==='object'&&!Array.isArray(b),'Неверный запрос');const u=auth.require(user);
 if(b.action==='email.request'){await auth.throttle('email-send:'+u.id);return json(await mail.request(u))}if(b.action==='email.confirm'){await auth.throttle('email-confirm:'+u.id);return json(await mail.confirm(u,b.code))}
 auth.approved(u);if(b.action==='comment.add'||b.action==='post.save'||['like','follow','bookmark'].includes(b.action))await auth.throttle(b.action+':'+u.id);
 switch(b.action){case 'bookmark':return json(await s.bookmark(u,b));case 'follow':return json(await s.follow(u,b));case 'like':return json(await s.like(u,b));case 'comment.add':return json(await s.comment(u,b));case 'comment.delete':return json(await s.deleteComment(u,b));case 'board.save':return json(await s.saveBoard(u,b));case 'attend':return json(await s.attend(u,b));case 'post.save':return json(await new ProfileService(r).savePost(u,b));case 'post.delete':return json(await new ProfileService(r).deletePost(u,b.id));default:throw new AppError('Неизвестное действие',404)}
 }catch(e){if(e instanceof AppError)return json({error:e.message},e.status);if(e instanceof ZodError)return json({error:(/[А-Яа-я]/.test(e.issues[0]?.message||'')?e.issues[0].message:'Проверь поля')},400);console.error('community.request.failed',{type:e instanceof Error?e.name:'Unknown'});return json({error:'Не удалось выполнить действие'},500)}}
export const GET=handle;export const POST=handle;
