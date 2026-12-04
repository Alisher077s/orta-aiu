export type Row=Record<string,any>;
export class Repository {
 db:D1Database;
 constructor(db:D1Database){if(!db)throw new Error('DB binding missing');this.db=db}
 stmt(sql:string,params:unknown[]=[]){return this.db.prepare(sql).bind(...params)}
 async one(sql:string,params:unknown[]=[]):Promise<Row|null>{return this.stmt(sql,params).first()}
 async all(sql:string,params:unknown[]=[]):Promise<Row[]>{return (await this.stmt(sql,params).all()).results as Row[]}
 async run(sql:string,params:unknown[]=[]){return this.stmt(sql,params).run()}
 async batch(items:{sql:string,params?:unknown[]}[]){return this.db.batch(items.map(i=>this.stmt(i.sql,i.params)))}
 log(actor:string,action:string,target:string){return {sql:'INSERT INTO audit(id,actor_id,action,target) VALUES(?,?,?,?)',params:[crypto.randomUUID(),actor,action,target]}}
 notify(user:string,message:string){return {sql:'INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)',params:[crypto.randomUUID(),user,message]}}
}
export const safeUser=(u:Row):Row=>({...Object.fromEntries(Object.entries(u).filter(([k])=>k!=='password'&&k!=='avatar'&&k!=='search_text')),avatar_url:u.avatar_version?'/api/avatar?id='+encodeURIComponent(u.id)+'&v='+encodeURIComponent(u.avatar_version):null});
