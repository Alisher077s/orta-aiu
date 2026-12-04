const encode = new TextEncoder();
export const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export async function hashPassword(password:string,salt=randomToken()) {
 const key=await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveBits']);
 const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encode.encode(salt),iterations:100000,hash:'SHA-256'},key,256);
 return `pbkdf2:100000:${salt}:${Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}`;
}
export async function verifyPassword(password:string,stored:string){const computed=await hashPassword(password,stored.split(':')[2]);let diff=computed.length^stored.length;for(let i=0;i<computed.length;i++)diff|=computed.charCodeAt(i)^stored.charCodeAt(i);return diff===0;}
export class AppError extends Error {constructor(message:string,public status=400){super(message)}}
export function assert(condition:unknown,message:string,status=400):asserts condition{if(!condition)throw new AppError(message,status)}
export function sameOrigin(req:Request){const origin=req.headers.get('origin');assert(origin===new URL(req.url).origin,'Запрос с другого сайта отклонён',403)}
