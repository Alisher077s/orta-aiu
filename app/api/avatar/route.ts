import { env } from 'cloudflare:workers';
import { Repository } from '@/lib/server/repository';
import { AuthService } from '@/lib/server/auth';
export const dynamic='force-dynamic';
export async function GET(req:Request){const r=new Repository(env.DB!),auth=new AuthService(r);const u=await auth.current(req);if(!u)return new Response(null,{status:401});const id=new URL(req.url).searchParams.get('id')||u.id;if(id!==u.id&&u.status!=='approved')return new Response(null,{status:403});const target=await r.one("SELECT avatar FROM users WHERE id=? AND suspended=0 AND (status='approved' OR id=?)",[id,u.id]);if(!target?.avatar)return new Response(null,{status:404});const bytes=Uint8Array.from(atob(target.avatar.split(',')[1]),c=>c.charCodeAt(0));return new Response(bytes,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'"}})}
