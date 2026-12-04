import {env,waitUntil} from 'cloudflare:workers';
import {Repository} from '@/lib/server/repository';
import {AuthService} from '@/lib/server/auth';
import {RecoveryService} from '@/lib/server/recovery';
import {AppError,assert,digest,sameOrigin} from '@/lib/server/security';
export const dynamic='force-dynamic';
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(){return json({configured:new RecoveryService(new Repository(env.DB!),env as any).configured})}
export async function POST(req:Request){try{sameOrigin(req);const raw=await req.text();assert(raw.length<=3000,'Запрос слишком большой',413);let b;try{b=JSON.parse(raw)}catch{throw new AppError('Неверный JSON')}assert(b&&typeof b==='object','Неверный запрос');const r=new Repository(env.DB!),auth=new AuthService(r),service=new RecoveryService(r,env as any);await auth.throttle('recovery-ip:'+await digest(req.headers.get('cf-connecting-ip')||'local'));if(b.action==='reset')return json(await service.reset(b));assert(b.action==='request','Неизвестное действие',404);assert(service.configured,'Отправка писем пока не подключена администратором',503);const email=String(b.email||'').trim().toLowerCase();assert(email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Проверь почту');await auth.throttle('recovery-email:'+await digest(email));waitUntil(service.request(email).catch(()=>console.error('recovery.background.failed')));return json({message:'Если аккаунт существует, код придёт на почту. Проверь также папку «Спам».'})}catch(e){return json({error:e instanceof AppError?e.message:'Не удалось выполнить запрос'},e instanceof AppError?e.status:500)}}
