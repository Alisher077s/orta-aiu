import { Repository, safeUser, type Row } from './repository';
import { AppError, assert, digest, hashPassword, randomToken, verifyPassword } from './security';
import { credentials } from './validation';
export class AuthService {
 constructor(public r:Repository){}
 async current(req:Request){const token=req.headers.get('cookie')?.match(/(?:^|;\s*)orta_session=([^;]+)/)?.[1];if(!token)return null;const u=await this.r.one('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?',[await digest(token),Date.now()]);return u&&!u.suspended?safeUser(u):null}
 async throttle(key:string,capacity=12,windowMs=900000){const now=Date.now();await this.r.run('INSERT INTO limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<? THEN ? ELSE expires END',[key,now+windowMs,now,now,now+windowMs]);const row=await this.r.one('SELECT count FROM limits WHERE key=?',[key]);assert(row!.count<=capacity,'Слишком много попыток. Попробуй позже.',429)}
 async login(body:Row,ip:string){const c=credentials.parse(body);await this.throttle('login:'+await digest(ip+':'+c.email));const u=await this.r.one('SELECT * FROM users WHERE email=?',[c.email]);const ok=await verifyPassword(c.password,u?.password||await hashPassword('dummy-password-never-accepted','0'.repeat(64)));assert(u&&ok,'Неверная почта или пароль',401);assert(!u.suspended,'Аккаунт приостановлен. Обратись к администратору.',403);return this.session(u.id)}
 async session(id:string){const token=randomToken();await this.r.batch([{sql:'DELETE FROM sessions WHERE expires<?',params:[Date.now()]},{sql:'INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)',params:[await digest(token),id,Date.now()+7*86400000]}]);return token}
 async register(body:Row,ip:string,admin=false){const c=credentials.parse(body);const name=String(body.name||'').trim();assert(name.length>=2&&name.length<=80,'Имя: от 2 до 80 символов');assert(body.consent===true,'Подтверди согласие на обработку анкеты');await this.throttle('register:'+await digest(ip));assert(!await this.r.one('SELECT id FROM users WHERE email=?',[c.email]),'Эта почта уже зарегистрирована',409);const id=crypto.randomUUID();let invite:Row|null=null;if(body.invite){invite=await this.r.one('SELECT * FROM invites WHERE token=? AND email=? AND used=0 AND expires>?',[await digest(body.invite),c.email,Date.now()]);assert(invite,'Приглашение недействительно или предназначено другой почте')}
 const statements:any[]=[];if(admin)statements.push({sql:"INSERT INTO settings(key,value) VALUES('admin_initialized','1')"});
 statements.push({sql:'INSERT INTO users(id,email,name,password,role,status) VALUES(?,?,?,?,?,?)',params:[id,c.email,name,await hashPassword(c.password),admin?'admin':'student',admin||invite?'approved':'pending']});
 if(invite) statements.push({sql:'UPDATE invites SET used=1 WHERE token=?',params:[invite.token]});
 statements.push(this.r.log(id,admin?'admin.created':'account.registered',id));await this.r.batch(statements);return this.session(id)}
 require(user:Row|null,admin=false){assert(user,'Сначала войди в аккаунт',401);assert(!admin||user.role==='admin','Доступ только для администратора',403);return user}
 approved(user:Row|null){const u=this.require(user);assert(u.status==='approved','Дождись подтверждения студента AIU',403);return u}
}
