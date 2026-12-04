import { AchievementService } from '@/lib/server/achievements';
import { env } from 'cloudflare:workers';
import { ZodError } from 'zod';
import { Repository } from '@/lib/server/repository';
import { AuthService } from '@/lib/server/auth';
import { CommunityService } from '@/lib/server/community';
import { AdminService } from '@/lib/server/admin';
import { AppError, assert, digest, sameOrigin } from '@/lib/server/security';
import { ProfileService } from '@/lib/server/profiles';
import { demoState } from '@/lib/demo';
export const dynamic='force-dynamic';
const response=(data:unknown,status=200,headers:Record<string,string>={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
function cookie(req:Request,token:string){return `orta_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token?604800:0}${new URL(req.url).protocol==='https:'?'; Secure':''}`}
async function handle(req:Request){try{
 const r=new Repository(env.DB!),auth=new AuthService(r),community=new CommunityService(r),admin=new AdminService(r),profiles=new ProfileService(r);
 if(req.method==='GET'){const action=new URL(req.url).searchParams.get('action');if(action==='demo')return response(demoState);const user=await auth.current(req);if(action==='students'){auth.approved(user);return response(await profiles.search(new URL(req.url).searchParams))}if(action==='person'){const viewer=auth.require(user);const id=new URL(req.url).searchParams.get('id')||viewer.id;if(id!==viewer.id)auth.approved(viewer);return response(await profiles.detail(viewer,id))}if(action==='admin'){auth.require(user,true);return response(await admin.overview())}const setupAvailable=!!(env as any).ORTA_SETUP_TOKEN&&!await r.one("SELECT key FROM settings WHERE key='admin_initialized'");return response(user?await community.state(user):{...demoState,setupAvailable})}
 sameOrigin(req);assert(+(req.headers.get('content-length')||0)<190000,'Запрос слишком большой',413);const raw=await req.text();assert(raw.length<190000,'Запрос слишком большой',413);let b;try{b=JSON.parse(raw)}catch{throw new AppError('Неверный JSON')};assert(b&&typeof b==='object'&&!Array.isArray(b),'Неверный запрос');const action=b.action;const ip=req.headers.get('cf-connecting-ip')||'local';
 if(['login','register','setup'].includes(action)){
 let token:string;
 if(action==='login')token=await auth.login(b,ip);
 else if(action==='setup'){await auth.throttle('setup:'+await digest(ip));const secret=(env as any).ORTA_SETUP_TOKEN;assert(secret&&typeof b.setupToken==='string'&&await digest(b.setupToken)===await digest(secret),'Неверный ключ настройки',403);assert(!await r.one("SELECT key FROM settings WHERE key='admin_initialized'"),'Администратор уже создан',409);token=await auth.register(b,ip,true)}
 else token=await auth.register(b,ip);
 return response({message:action==='login'?'Добро пожаловать в ORTA':'Аккаунт создан'},200,{'Set-Cookie':cookie(req,token)})}
 const user=auth.require(await auth.current(req));
 if(action==='logout'){const t=req.headers.get('cookie')?.match(/(?:^|;\s*)orta_session=([^;]+)/)?.[1];if(t)await r.run('DELETE FROM sessions WHERE token=?',[await digest(t)]);return response({message:'Ты вышел из аккаунта'},200,{'Set-Cookie':cookie(req,'')})}
 if(action==='avatar.save')return response(await profiles.saveAvatar(user,b.avatar));
 if(action==='profile')return response(await community.saveProfile(user,b));
 if(action==='revoke'){await r.batch([{sql:'DELETE FROM sessions WHERE user_id=?',params:[user.id]},r.log(user.id,'sessions.revoked',user.id)]);return response({message:'Все сеансы завершены'},200,{'Set-Cookie':cookie(req,'')})}
 if(action==='read-notifications'){await r.run('UPDATE notifications SET read=1 WHERE user_id=?',[user.id]);return response({message:'Уведомления прочитаны'})}
 if(action==='password'){const {credentials}=await import('@/lib/server/validation');const {verifyPassword,hashPassword}=await import('@/lib/server/security');const current=await r.one('SELECT password FROM users WHERE id=?',[user.id]);assert(typeof b.oldPassword==='string'&&await verifyPassword(b.oldPassword,current!.password),'Текущий пароль неверен');credentials.parse({email:user.email,password:b.password});await r.batch([{sql:'UPDATE users SET password=? WHERE id=?',params:[await hashPassword(b.password),user.id]},{sql:'DELETE FROM sessions WHERE user_id=?',params:[user.id]},r.log(user.id,'password.changed',user.id)]);return response({message:'Пароль изменён. Войди заново.'},200,{'Set-Cookie':cookie(req,'')})}
 if(typeof action==='string'&&action.startsWith('admin.')){auth.require(user,true);switch(action){case 'admin.complete-project':return response(await new AchievementService(r).complete(user,b));case 'admin.verify':return response(await admin.verify(user,b));case 'admin.suspend':return response(await admin.suspend(user,b));case 'admin.invite':return response(await admin.invite(user,b));case 'admin.moderate':return response(await admin.moderate(user,b));default:throw new AppError('Неизвестное действие',404)}}
 auth.approved(user);
 switch(action){case 'post.save':return response(await profiles.savePost(user,b));case 'post.delete':return response(await profiles.deletePost(user,b.id));case 'project.save':return response(await community.saveProject(user,b));case 'project.delete':return response(await community.deleteProject(user,b));case 'project.apply':return response(await community.apply(user,b));case 'application.decide':return response(await community.decide(user,b));case 'team.leave':return response(await community.leave(user,b));case 'offer.save':return response(await community.saveOffer(user,b));case 'meeting.book':return response(await community.book(user,b));case 'meeting.update':return response(await community.meeting(user,b));case 'review.save':return response(await community.review(user,b));default:throw new AppError('Неизвестное действие',404)}
 }catch(e){if(e instanceof ZodError)return response({error:(/[А-Яа-я]/.test(e.issues[0]?.message||'')?e.issues[0].message:'Проверь поля формы')},400);if(e instanceof AppError)return response({error:e.message},e.status);const message=e instanceof Error?e.message:'';if(message.includes('UNIQUE'))return response({error:'Такая запись уже существует. Обнови страницу.'},409);console.error('orta.request.failed',{type:e instanceof Error?e.name:'Unknown'});return response({error:'Не удалось выполнить действие. Попробуй ещё раз.'},500)}}
export const GET=handle;
export const POST=handle;
