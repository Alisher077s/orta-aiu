import {env} from 'cloudflare:workers';
import {Repository} from '@/lib/server/repository';
import {AuthService} from '@/lib/server/auth';
import {AppError,sameOrigin} from '@/lib/server/security';
import {exportDatabase} from '@/lib/server/database-export';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
 try{
  sameOrigin(req);
  const r=new Repository(env.DB!),auth=new AuthService(r);
  auth.require(await auth.current(req),true);
  const sql=await exportDatabase(r);
  return new Response(sql,{headers:{...headers,'Content-Type':'application/sql; charset=utf-8','Content-Disposition':`attachment; filename="ORTA-full-${new Date().toISOString().slice(0,10)}.sql"`}});
 }catch(e){return Response.json({error:e instanceof AppError?e.message:'Не удалось экспортировать базу'},{status:e instanceof AppError?e.status:500,headers})}
}
