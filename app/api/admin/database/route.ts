import {env} from 'cloudflare:workers';
import {Repository} from '@/lib/server/repository';
import {AuthService} from '@/lib/server/auth';
import {AppError} from '@/lib/server/security';
import {DatabaseBrowser} from '@/lib/server/database-browser';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
 try{
  const repository=new Repository(env.DB!),auth=new AuthService(repository);
  auth.require(await auth.current(req),true);
  const browser=new DatabaseBrowser(repository),params=new URL(req.url).searchParams;
  const table=params.get('table');
  return Response.json(table?await browser.page(table,Number(params.get('page')||1)):{tables:await browser.tables()},{headers});
 }catch(error){return Response.json({error:error instanceof AppError?error.message:'Не удалось прочитать базу данных'},{status:error instanceof AppError?error.status:500,headers})}
}
