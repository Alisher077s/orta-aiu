import {conversationAccess} from '@/lib/server/chat';
import {env} from 'cloudflare:workers';
import {Repository} from '@/lib/server/repository';
import {AuthService} from '@/lib/server/auth';
import {assert,AppError,sameOrigin} from '@/lib/server/security';
import {detectMedia} from '@/lib/server/media';
export const dynamic='force-dynamic';
const error=(e:unknown)=>Response.json({error:e instanceof AppError?e.message:'Ошибка хранилища'},{status:e instanceof AppError?e.status:500,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){try{
 sameOrigin(req);const r=new Repository(env.DB!),auth=new AuthService(r),u=auth.approved(await auth.current(req));assert(env.BUCKET,'Хранилище файлов не настроено',503);await auth.throttle('media:'+u.id);
 assert(Number(req.headers.get('content-length')||0)<=21*1024*1024,'Файл слишком большой',413);
 const reader=req.body?.getReader();assert(reader,'Пустой файл');let size=0;const chunks:Uint8Array[]=[];while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>21*1024*1024){await reader.cancel();throw new AppError('Файл слишком большой',413)}chunks.push(v.value)}
 const body=await new Response(new Blob(chunks as BlobPart[]),{headers:{'Content-Type':req.headers.get('content-type')||''}}).formData();const file=body.get('file');assert(file instanceof File,'Выбери файл');const bytes=new Uint8Array(await file.arrayBuffer());const mime=detectMedia(bytes,file.type);
 const total=await r.one('SELECT coalesce(sum(size),0) total FROM media_files WHERE owner_id=?',[u.id]);assert(total!.total+bytes.length<=100*1024*1024,'Лимит файлов аккаунта — 100 МБ',413);
 const id=crypto.randomUUID(),key='media/'+id;
 const reserved=await r.run('INSERT INTO media_files(id,owner_id,object_key,mime,size) SELECT ?,?,?,?,? WHERE (SELECT coalesce(sum(size),0) FROM media_files WHERE owner_id=?)+?<=?', [id,u.id,key,mime,bytes.length,u.id,bytes.length,100*1024*1024]);assert(reserved.meta.changes,'Лимит файлов аккаунта — 100 МБ',413);
 try{await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime}})}catch(e){await r.run('DELETE FROM media_files WHERE id=?',[id]);throw e}
 return Response.json({id,mime,size:bytes.length},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return error(e)}}
export async function GET(req:Request){try{
 const r=new Repository(env.DB!),u=await new AuthService(r).current(req),id=new URL(req.url).searchParams.get('id');
 const f=await r.one('SELECT * FROM media_files WHERE id=?',[id]);assert(f&&env.BUCKET,'Файл не найден',404);
 const publicBoard=await r.one("SELECT b.id FROM board b,json_each(b.media) j WHERE j.value=? AND b.status='published' LIMIT 1",[id]);
 let visible=!!publicBoard||u?.role==='admin'||u?.id===f.owner_id;
 if(!visible&&u?.status==='approved')visible=!!await r.one("SELECT p.id FROM posts p JOIN users a ON a.id=p.author_id,json_each(p.media) j WHERE j.value=? AND a.status='approved' AND a.suspended=0 UNION ALL SELECT p.id FROM projects p JOIN users a ON a.id=p.owner_id,json_each(p.media) j WHERE j.value=? AND p.status<>'hidden' AND a.suspended=0 LIMIT 1",[id,id]);
 if(!visible&&u?.status==='approved')visible=!!await r.one(`SELECT m.id FROM messages m JOIN conversations c ON c.id=m.conversation_id,json_each(m.media) j WHERE j.value=? AND ${conversationAccess} LIMIT 1`,[id,u.id,u.id]);
 assert(visible,'Нет доступа к файлу',403);
 if(new URL(req.url).searchParams.has('meta'))return Response.json({mime:f.mime,size:f.size},{headers:{'Cache-Control':'private, no-store'}});
 const object=await env.BUCKET.get(f.object_key,{range:req.headers});assert(object,'Файл не найден',404);
 const headers=new Headers({'Content-Type':f.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes','Content-Disposition':'inline'});
 let status=200;if(object.range&&'offset' in object.range&&'length' in object.range){status=206;headers.set('Content-Range',`bytes ${object.range.offset}-${object.range.offset!+object.range.length!-1}/${object.size}`);headers.set('Content-Length',String(object.range.length))}else headers.set('Content-Length',String(object.size));return new Response(object.body,{status,headers});
 }catch(e){return error(e)}}
