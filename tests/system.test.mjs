import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync,backup} from 'node:sqlite';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['tests/exports.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {AgentService,DashboardService,dashboardPeriod,campusDate,CircleService,PortfolioService,TicketService,SwapService,GithubService,ChatService,WorkspaceService,HelpService,MatchingService,CalendarService,calendarICS,matchScore,ModerationService,RecoveryService,AssistantService,validDay,StudioService,PaymentService,detectMedia,validateMedia,Repository,AuthService,CommunityService,AdminService,AchievementService,SocialService,EmailService,ProfileService,boardSchema,hashPassword,verifyPassword,digest,sameOrigin,profile,project,offer,booking,credentials}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const migration=readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().map(f=>readFileSync('drizzle/'+f,'utf8')).join('\n');
function adapter(db){
 return {
  prepare(sql){ return {bind(...p){return {
   async first(){return db.prepare(sql).get(...p)||null},
   async all(){return {results:db.prepare(sql).all(...p)}},
   run(){
    if(/^\s*(SELECT|PRAGMA)\b/i.test(sql))return {success:true,results:db.prepare(sql).all(...p),meta:{changes:0}};
    const r=db.prepare(sql).run(...p);return {success:true,results:[],meta:{changes:Number(r.changes)}}
   }
  }}}},
  async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const result=[];for(const s of stmts)result.push(s.run());db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
 }
}
function fixture(){const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');db.exec(migration);db.exec("DELETE FROM board WHERE id LIKE 'curated:%'");const r=new Repository(adapter(db));const community=new CommunityService(r),admin=new AdminService(r),auth=new AuthService(r);for(const [id,name,role,status]of [['a','Admin','admin','approved'],['b','Student B','student','approved'],['c','Student C','student','approved'],['p','Pending','student','pending']])db.prepare('INSERT INTO users(id,email,name,role,status,program,group_name) VALUES(?,?,?,?,?,?,?)').run(id,id+'@test.invalid',name,role,status,'ИС','ИС-23');const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id);return {db,r,community,admin,auth,user}}
const future=new Date(Date.now()+7*86400000).toISOString().slice(0,10),starts=new Date(Date.now()+2*86400000).toISOString();
const projectData={title:'Campus project',description:'A real project with a useful long description for our students.',category:'Разработка',skills:'React,SQL',capacity:3,deadline:future};
const offerData={title:'Learn SQL together',description:'Understand joins and transactions with practical examples.',category:'Программирование',level:'Начальный'};
const profileData={name:'Студент Тест',program:'Информационные системы',course:2,group_name:'ИС-23',bio:'Learning',skills:'SQL',learning:'React',portfolio:'https://example.com'};
async function projectFixture(){const f=fixture();await f.community.saveProject(f.user('a'),projectData);f.project=f.db.prepare('SELECT * FROM projects').get();return f}
async function meetingFixture(){const f=fixture();await f.community.saveOffer(f.user('a'),offerData);f.offer=f.db.prepare('SELECT * FROM offers').get();return f}
// Domain validation tests use valid baselines with one changed rule.
for(const [name,value]of [['short name',{name:'A'}],['empty program',{program:''}],['course zero',{course:0}],['course too high',{course:7}],['fractional course',{course:1.5}],['short group',{group_name:'X'}],['unsafe URL',{portfolio:'javascript:alert(1)'}],['non-https URL',{portfolio:'http://example.com'}],['oversized bio',{bio:'x'.repeat(1001)}],['oversized skills',{skills:'x'.repeat(201)}]])test('Domain profile rejects '+name,()=>assert.equal(profile.safeParse({...profileData,...value}).success,false));
for(const [name,value]of [['title too short',{title:'A'}],['description too short',{description:'short'}],['unknown category',{category:'Other'}],['team too small',{capacity:1}],['team too large',{capacity:21}],['fractional team',{capacity:2.5}],['past deadline',{deadline:'2020-01-01'}],['invalid deadline',{deadline:'tomorrow'}]])test('Domain project rejects '+name,()=>assert.equal(project.safeParse({...projectData,...value}).success,false));
test('Domain email normalized',()=>assert.equal(credentials.parse({email:' A@Test.com ',password:'long-password-123'}).email,'a@test.com'));
test('Domain rejects short password',()=>assert.equal(credentials.safeParse({email:'a@test.com',password:'123'}).success,false));
test('Domain valid profile accepts optional portfolio',()=>assert.equal(profile.safeParse({...profileData,portfolio:''}).success,true));
test('Domain booking rejects too soon',()=>assert.equal(booking.safeParse({offer_id:'1',starts:new Date().toISOString(),location:'Library'}).success,false));
test('Domain offer rejects invalid level',()=>assert.equal(offer.safeParse({...offerData,level:'expert'}).success,false));
// SQL integrity and CRUD.
test('DAL schema has forty-four application tables',()=>{const f=fixture();assert.equal(f.db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table' AND name<>'sqlite_sequence'").get().n,44)});
test('DAL unique email',()=>{const f=fixture();assert.throws(()=>f.db.prepare('INSERT INTO users(id,email,name) VALUES(?,?,?)').run('x','a@test.invalid','X'))});
test('DAL foreign keys prevent orphan project',()=>{const f=fixture();assert.throws(()=>f.db.prepare('INSERT INTO projects(id,owner_id,title,description,category,skills,capacity,deadline) VALUES(?,?,?,?,?,?,?,?)').run('p','missing','title','desc','cat','s',3,future))});
for(const [field,value]of [['role','superuser'],['status','unknown'],['course',7]])test('DAL checks '+field,()=>{const f=fixture();assert.throws(()=>f.db.prepare(`UPDATE users SET ${field}=? WHERE id='a'`).run(value))});
test('DAL not null',()=>{const f=fixture();assert.throws(()=>f.db.prepare('UPDATE users SET name=NULL WHERE id=?').run('a'))});
test('DAL create project includes owner membership atomically',async()=>{const f=await projectFixture();assert.equal(f.db.prepare('SELECT count(*) n FROM members').get().n,1);assert.equal(f.db.prepare('SELECT count(*) n FROM audit').get().n,1)});
test('DAL update project persists',async()=>{const f=await projectFixture();await f.community.saveProject(f.user('a'),{...projectData,id:f.project.id,title:'Updated campus project'});assert.equal(f.db.prepare('SELECT title FROM projects').get().title,'Updated campus project')});
test('DAL delete project cascades memberships and applications',async()=>{const f=await projectFixture();await f.community.apply(f.user('b'),{id:f.project.id,message:'I would like to build this with you.'});await f.community.deleteProject(f.user('a'),{id:f.project.id});assert.equal(f.db.prepare('SELECT count(*) n FROM members').get().n,0);assert.equal(f.db.prepare('SELECT count(*) n FROM applications').get().n,0)});
test('DAL transaction rolls back first write when second fails',async()=>{const f=fixture();await assert.rejects(()=>f.r.batch([{sql:'UPDATE users SET name=? WHERE id=?',params:['Changed','a']},{sql:'INSERT INTO users(id,email,name) VALUES(?,?,?)',params:['a','duplicate@test.invalid','Duplicate']} ]));assert.equal(f.user('a').name,'Admin')});
test('DAL parameter binding preserves injection as data',async()=>{const f=fixture();const value="Robert'); DROP TABLE users;--";await f.r.run('UPDATE users SET name=? WHERE id=?',[value,'b']);assert.equal(f.user('b').name,value);assert.equal(f.db.prepare('SELECT count(*) n FROM users').get().n,4)});
test('DAL persisted sessions use token digest',async()=>{const f=fixture();const t=await f.auth.session('a');const saved=f.db.prepare('SELECT token FROM sessions').get().token;assert.notEqual(t,saved);assert.equal(saved,await digest(t))});
test('DAL approval writes notification and audit',async()=>{const f=fixture();await f.admin.verify(f.user('a'),{id:'p',status:'approved',reason:'Student ID checked in person'});assert.equal(f.user('p').status,'approved');assert.equal(f.db.prepare("SELECT count(*) n FROM notifications WHERE user_id='p'").get().n,1)});
test('DAL aggregate dashboard counts',async()=>{const f=await projectFixture();const result=await f.admin.overview();assert.equal(result.stats.students,3);assert.equal(result.stats.projects,1);assert.equal(result.stats.pending,1);assert.equal(result.stats.completed,0)});
test('DAL public profiles do not contain passwords or email',async()=>{const f=fixture();const s=await f.community.state(f.user('a'));assert.ok(s.people.every(p=>!('password'in p)&&!('email'in p)))});
test('DAL hidden offers not returned',async()=>{const f=await meetingFixture();await f.admin.moderate(f.user('a'),{id:f.offer.id,type:'offer',hidden:true});assert.equal((await f.community.state(f.user('b'))).offers.length,0)});
test('DAL hidden projects not returned',async()=>{const f=await projectFixture();await f.admin.moderate(f.user('a'),{id:f.project.id,type:'project',hidden:true});assert.equal((await f.community.state(f.user('b'))).projects.length,0)});
test('DAL suspend revokes all sessions',async()=>{const f=fixture();await f.auth.session('b');await f.auth.session('b');await f.admin.suspend(f.user('a'),{id:'b',suspended:true});assert.equal(f.db.prepare("SELECT count(*) n FROM sessions WHERE user_id='b'").get().n,0)});
test('DAL one application per student per project',async()=>{const f=await projectFixture();await f.community.apply(f.user('b'),{id:f.project.id,message:'I would love to contribute to this.'});await assert.rejects(()=>f.community.apply(f.user('b'),{id:f.project.id,message:'A duplicate application for this.'}));assert.equal(f.db.prepare('SELECT count(*) n FROM applications').get().n,1)});
// Service integration / authorization scenarios.
test('Integration pending accounts only see own profile and notifications',async()=>{const f=await projectFixture();const s=await f.community.state(f.user('p'));assert.equal(s.projects.length,0);assert.equal(s.people.length,0)});
test('Integration rejected profile returns to pending after correction',async()=>{const f=fixture();await f.admin.verify(f.user('a'),{id:'p',status:'rejected',reason:'Please correct the group'});await f.community.saveProfile(f.user('p'),profileData);assert.equal(f.user('p').status,'pending')});
test('Integration cannot approve incomplete profile',async()=>{const f=fixture();f.db.exec("UPDATE users SET group_name='' WHERE id='p'");await assert.rejects(()=>f.admin.verify(f.user('a'),{id:'p',status:'approved',reason:'Checked personally'}))});
test('Integration applicant accepted into team',async()=>{const f=await projectFixture();await f.community.apply(f.user('b'),{id:f.project.id,message:'I can help with database design.'});const a=f.db.prepare('SELECT id FROM applications').get();await f.community.decide(f.user('a'),{id:a.id,status:'accepted'});assert.equal(f.db.prepare("SELECT count(*) n FROM members WHERE user_id='b'").get().n,1)});
test('Integration rejects acceptance when team full',async()=>{const f=await projectFixture();f.db.exec('UPDATE projects SET capacity=2');for(const id of ['b','c'])await f.community.apply(f.user(id),{id:f.project.id,message:'I can help with the implementation.'});const apps=f.db.prepare('SELECT * FROM applications').all();await f.community.decide(f.user('a'),{id:apps[0].id,status:'accepted'});await assert.rejects(()=>f.community.decide(f.user('a'),{id:apps[1].id,status:'accepted'}));assert.equal(f.db.prepare('SELECT count(*) n FROM members').get().n,2)});
test('Integration rejects repeat application decision',async()=>{const f=await projectFixture();await f.community.apply(f.user('b'),{id:f.project.id,message:'I can help with the implementation.'});const a=f.db.prepare('SELECT id FROM applications').get();await f.community.decide(f.user('a'),{id:a.id,status:'rejected'});await assert.rejects(()=>f.community.decide(f.user('a'),{id:a.id,status:'accepted'}))});
test('Integration membership can leave while owner remains',async()=>{const f=await projectFixture();f.db.prepare('INSERT INTO members(id,project_id,user_id) VALUES(?,?,?)').run('m',f.project.id,'b');await f.community.leave(f.user('b'),{id:f.project.id});assert.equal(f.db.prepare('SELECT count(*) n FROM members').get().n,1);await assert.rejects(()=>f.community.leave(f.user('a'),{id:f.project.id}))});
test('Integration meeting booking reserves both participants',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});await assert.rejects(()=>f.community.book(f.user('c'),{offer_id:f.offer.id,starts,location:'Library'}));assert.equal(f.db.prepare('SELECT count(*) n FROM meetings').get().n,1)});
test('Integration overlapping half-hour booking rejected',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});await assert.rejects(()=>f.community.book(f.user('c'),{offer_id:f.offer.id,starts:new Date(new Date(starts).getTime()+1800000).toISOString(),location:'Library'}))});
test('Integration adjacent meeting booking permitted',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});await f.community.book(f.user('c'),{offer_id:f.offer.id,starts:new Date(new Date(starts).getTime()+3600000).toISOString(),location:'Library'});assert.equal(f.db.prepare('SELECT count(*) n FROM meetings').get().n,2)});
test('Integration cancellation releases time',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});const m=f.db.prepare('SELECT id FROM meetings').get();await f.community.meeting(f.user('b'),{id:m.id,status:'cancelled'});await f.community.book(f.user('c'),{offer_id:f.offer.id,starts,location:'Library'})});
test('Integration guest cannot confirm meeting',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});const m=f.db.prepare('SELECT id FROM meetings').get();await assert.rejects(()=>f.community.meeting(f.user('b'),{id:m.id,status:'confirmed'}));await f.community.meeting(f.user('a'),{id:m.id,status:'confirmed'})});
test('Integration future meeting cannot complete early',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});const m=f.db.prepare('SELECT id FROM meetings').get();await f.community.meeting(f.user('a'),{id:m.id,status:'confirmed'});await assert.rejects(()=>f.community.meeting(f.user('a'),{id:m.id,status:'completed'}))});
test('Integration completed meeting review once per participant',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});f.db.exec("UPDATE meetings SET status='completed'");const m=f.db.prepare('SELECT id FROM meetings').get();await f.community.review(f.user('b'),{id:m.id,rating:5,comment:'Very helpful session'});await assert.rejects(()=>f.community.review(f.user('b'),{id:m.id,rating:4,comment:'A second review'}));await assert.rejects(()=>f.community.review(f.user('c'),{id:m.id,rating:5,comment:'Not a participant'}))});
test('Integration uncompleted meeting review rejected',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});const m=f.db.prepare('SELECT id FROM meetings').get();await assert.rejects(()=>f.community.review(f.user('b'),{id:m.id,rating:5,comment:'Too early'}))});
// Security tests.
test('Security password is salted and verifiable',async()=>{const a=await hashPassword('a-long-test-password'),b=await hashPassword('a-long-test-password');assert.notEqual(a,b);assert.equal(await verifyPassword('a-long-test-password',a),true);assert.equal(await verifyPassword('wrong-password',a),false)});
test('Security forged admin role cannot pass guard',()=>{const f=fixture();assert.throws(()=>f.auth.require(f.user('b'),true));assert.throws(()=>f.auth.require(null));assert.throws(()=>f.auth.approved(f.user('p')))});
test('Security CSRF rejects unrelated or absent origin',()=>{assert.throws(()=>sameOrigin(new Request('https://orta.test/api',{headers:{origin:'https://evil.test'}})));assert.throws(()=>sameOrigin(new Request('https://orta.test/api')));sameOrigin(new Request('https://orta.test/api',{headers:{origin:'https://orta.test'}}))});
test('Security non-owner cannot edit or delete project',async()=>{const f=await projectFixture();await assert.rejects(()=>f.community.saveProject(f.user('b'),{...projectData,id:f.project.id}));await assert.rejects(()=>f.community.deleteProject(f.user('b'),{id:f.project.id}))});
test('Security non-owner cannot decide applications',async()=>{const f=await projectFixture();await f.community.apply(f.user('b'),{id:f.project.id,message:'I want to build this project with you.'});const a=f.db.prepare('SELECT id FROM applications').get();await assert.rejects(()=>f.community.decide(f.user('b'),{id:a.id,status:'accepted'}))});
test('Security expired session does not authenticate',async()=>{const f=fixture();const token=await f.auth.session('b');f.db.exec('UPDATE sessions SET expires=0');assert.equal(await f.auth.current(new Request('https://orta.test',{headers:{cookie:'orta_session='+token}})),null)});
test('Security suspended session does not authenticate',async()=>{const f=fixture();const token=await f.auth.session('b');f.db.exec("UPDATE users SET suspended=1 WHERE id='b'");assert.equal(await f.auth.current(new Request('https://orta.test',{headers:{cookie:'orta_session='+token}})),null)});
test('Security account response does not leak password',async()=>{const f=fixture();const token=await f.auth.session('b');const user=await f.auth.current(new Request('https://orta.test',{headers:{cookie:'orta_session='+token}}));assert.ok(!('password'in user))});
test('Security rate limit blocks thirteenth attempt',async()=>{const f=fixture();for(let i=0;i<12;i++)await f.auth.throttle('key');await assert.rejects(()=>f.auth.throttle('key'))});
test('Security invite is bound to email and one-use',async()=>{const f=fixture();const {invite}=await f.admin.invite(f.user('a'),{email:'invited@test.invalid'});await assert.rejects(()=>f.auth.register({email:'other@test.invalid',password:'a-long-password-123',name:'Other Student',consent:true,invite},'ip'));await f.auth.register({email:'invited@test.invalid',password:'a-long-password-123',name:'Invited Student',consent:true,invite},'ip');assert.equal(f.db.prepare("SELECT status FROM users WHERE email='invited@test.invalid'").get().status,'approved');assert.equal(f.db.prepare('SELECT used FROM invites').get().used,1)});
test('Security setup may only initialize once transactionally',async()=>{const f=fixture();await f.auth.register({email:'owner@test.invalid',password:'a-long-password-123',name:'Owner',consent:true},'ip',true);await assert.rejects(()=>f.auth.register({email:'owner2@test.invalid',password:'a-long-password-123',name:'Owner Two',consent:true},'ip',true));assert.equal(f.db.prepare("SELECT count(*) n FROM users WHERE email='owner2@test.invalid'").get().n,0)});
test('Security suspended tutor cannot receive bookings',async()=>{const f=await meetingFixture();f.db.exec("UPDATE users SET suspended=1 WHERE id='a'");await assert.rejects(()=>f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'}))});
// Persistent SQLite fixture with 100+ rows and a real backup/restore.
test('System 120-record fixture survives backup and restore with five query measurements',async()=>{const dir=mkdtempSync(join(tmpdir(),'orta-test-'));try{const db=new DatabaseSync(join(dir,'original.sqlite'));db.exec('PRAGMA foreign_keys=ON');db.exec(migration);for(let i=0;i<120;i++)db.prepare('INSERT INTO users(id,email,name,skills,course,status) VALUES(?,?,?,?,?,?)').run('u'+i,`student${i}@fixture.invalid`,'Student '+i,i%2?'React,SQL':'Figma',i%4+1,i%3?'approved':'pending');const queries=['SELECT count(*) FROM users',"SELECT * FROM users WHERE status='pending'",'SELECT course,count(*) FROM users GROUP BY course',"SELECT * FROM users WHERE skills LIKE '%SQL%' ORDER BY name",'SELECT * FROM users ORDER BY created_at DESC LIMIT 20'];const timing=queries.map(q=>{const start=performance.now();const rows=db.prepare(q).all();return {query:q,rows:rows.length,ms:+(performance.now()-start).toFixed(3)}});await backup(db,join(dir,'backup.sqlite'));db.close();const restored=new DatabaseSync(join(dir,'backup.sqlite'));assert.equal(restored.prepare('SELECT count(*) n FROM users').get().n,120);assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(restored.prepare('PRAGMA foreign_key_check').all().length,0);restored.close();console.log('PERFORMANCE (local SQLite fixture, not production):',JSON.stringify(timing))}finally{rmSync(dir,{recursive:true,force:true})}});
test('Security changed university identity requires reapproval',async()=>{const f=fixture();await f.community.saveProfile(f.user('b'),profileData);assert.equal(f.user('b').status,'pending')});
// Exercise actual route handlers with the same SQL adapter; no network or real student data.
const routeBundle=await build({entryPoints:['app/api/orta/route.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'test-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'test-binding',namespace:'test-binding'}));b.onLoad({filter:/.*/,namespace:'test-binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}))}}]});
const route=await import('data:text/javascript;base64,'+Buffer.from(routeBundle.outputFiles[0].text).toString('base64'));
async function apiFixture(){const f=fixture();globalThis.__ortaTestEnv={DB:adapter(f.db),ORTA_SETUP_TOKEN:'fixture-setup-token'};f.token=await f.auth.session('a');f.studentToken=await f.auth.session('b');f.pendingToken=await f.auth.session('p');f.call=async(action,data={},token=f.token,origin='https://orta.test')=>route.POST(new Request('https://orta.test/api/orta',{method:'POST',headers:{'Content-Type':'application/json',origin,...(token?{cookie:'orta_session='+token}:{})},body:JSON.stringify({action,...data})}));return f}
test('HTTP anonymous state is explicitly demo',async()=>{await apiFixture();const res=await route.GET(new Request('https://orta.test/api/orta'));assert.equal(res.status,200);assert.equal((await res.json()).demo,true)});
test('HTTP administrator dashboard excludes passwords',async()=>{const f=await apiFixture();const res=await route.GET(new Request('https://orta.test/api/orta?action=admin',{headers:{cookie:'orta_session='+f.token}}));assert.equal(res.status,200);const body=await res.json();assert.ok(body.students.every(s=>!('password'in s)))});
test('HTTP student cannot load admin dashboard',async()=>{const f=await apiFixture();assert.equal((await route.GET(new Request('https://orta.test/api/orta?action=admin',{headers:{cookie:'orta_session='+f.studentToken}}))).status,403)});
test('HTTP anonymous mutation rejected',async()=>{const f=await apiFixture();assert.equal((await f.call('project.save',projectData,'')).status,401)});
test('HTTP pending account cannot create project',async()=>{const f=await apiFixture();assert.equal((await f.call('project.save',projectData,f.pendingToken)).status,403)});
test('HTTP student cannot approve another student',async()=>{const f=await apiFixture();assert.equal((await f.call('admin.verify',{id:'p',status:'approved',reason:'forged approval'},f.studentToken)).status,403)});
test('HTTP cross-origin mutation rejected',async()=>{const f=await apiFixture();assert.equal((await f.call('project.save',projectData,f.token,'https://evil.test')).status,403)});
test('HTTP invalid form returns validation message',async()=>{const f=await apiFixture();const res=await f.call('project.save',{...projectData,title:'x'});assert.equal(res.status,400);assert.ok((await res.json()).error)});
test('HTTP register creates pending account and secure HttpOnly session',async()=>{const f=await apiFixture();const res=await f.call('register',{email:'new@test.invalid',password:'a-long-password-123',name:'New Student',consent:true},'');assert.equal(res.status,200);assert.match(res.headers.get('set-cookie'),/HttpOnly/);assert.match(res.headers.get('set-cookie'),/Secure/);assert.match(res.headers.get('set-cookie'),/SameSite=Lax/);assert.equal(f.db.prepare("SELECT status FROM users WHERE email='new@test.invalid'").get().status,'pending')});
test('HTTP forged role in registration ignored',async()=>{const f=await apiFixture();const res=await f.call('register',{email:'forged@test.invalid',password:'a-long-password-123',name:'New Student',consent:true,role:'admin',status:'approved'},'');assert.equal(res.status,200);const u=f.db.prepare("SELECT role,status FROM users WHERE email='forged@test.invalid'").get();assert.equal(u.role,'student');assert.equal(u.status,'pending')});
test('HTTP full create/read/update/delete project cycle',async()=>{const f=await apiFixture();assert.equal((await f.call('project.save',projectData)).status,200);const p=f.db.prepare('SELECT id FROM projects').get();assert.equal((await f.call('project.save',{...projectData,id:p.id,title:'Updated real project'})).status,200);assert.equal(f.db.prepare('SELECT title FROM projects').get().title,'Updated real project');assert.equal((await f.call('project.delete',{id:p.id})).status,200);assert.equal(f.db.prepare('SELECT count(*) n FROM projects').get().n,0)});
test('HTTP wrong setup token cannot create administrator',async()=>{const f=await apiFixture();assert.equal((await f.call('setup',{email:'owner@test.invalid',password:'a-long-password-123',name:'Owner',consent:true,setupToken:'wrong'},'')).status,403)});
test('HTTP read notifications only affects current user',async()=>{const f=await apiFixture();await f.r.batch([f.r.notify('a','For admin'),f.r.notify('b','For student')]);await f.call('read-notifications');assert.equal(f.db.prepare("SELECT read FROM notifications WHERE user_id='a'").get().read,1);assert.equal(f.db.prepare("SELECT read FROM notifications WHERE user_id='b'").get().read,0)});
test('HTTP logout invalidates session',async()=>{const f=await apiFixture();const res=await f.call('logout');assert.equal(res.status,200);assert.match(res.headers.get('set-cookie'),/Max-Age=0/);assert.equal((await f.call('project.save',projectData)).status,401)});
test('HTTP API responses disable caching',async()=>{await apiFixture();const res=await route.GET(new Request('https://orta.test/api/orta'));assert.equal(res.headers.get('cache-control'),'no-store')});

test('XP profile awards once, only after approval and complete fields',async()=>{const f=fixture();const xp=new AchievementService(f.r);const p={...profileData,name:'Pending',bio:'A sufficiently long biography about learning',learning:'React',skills:'SQL'};await f.community.saveProfile(f.user('p'),p);assert.equal((await xp.passport('p')).total,0);await f.admin.verify(f.user('a'),{id:'p',status:'approved',reason:'Checked university student record'});assert.equal((await xp.passport('p')).total,10);await f.community.saveProfile(f.user('p'),p);assert.equal((await xp.passport('p')).total,10)});
test('XP project requires admin evidence and awards current members once',async()=>{const f=await projectFixture();const xp=new AchievementService(f.r);f.db.prepare('INSERT INTO members(id,project_id,user_id) VALUES(?,?,?)').run('mb',f.project.id,'b');await assert.rejects(()=>xp.complete(f.user('b'),{id:f.project.id,evidence:'Verified working demo'}));await assert.rejects(()=>xp.complete(f.user('a'),{id:f.project.id,evidence:'x'}));await xp.complete(f.user('a'),{id:f.project.id,evidence:'Verified working demo and team contributions'});assert.equal((await xp.passport('b')).total,100);assert.equal((await xp.passport('c')).total,0);assert.equal(f.db.prepare('SELECT status FROM projects WHERE id=?').get(f.project.id).status,'closed');await assert.rejects(()=>xp.complete(f.user('a'),{id:f.project.id,evidence:'Repeated working demo approval'}));assert.equal((await xp.passport('b')).total,100);assert.equal((await xp.passport('b')).level,2)});
test('XP help requires completed past meeting and guest review, independent of rating',async()=>{const f=await meetingFixture();const xp=new AchievementService(f.r);f.db.prepare("INSERT INTO meetings(id,offer_id,host_id,guest_id,starts,location,status) VALUES(?,?,?,?,?,?,'completed')").run('xpmeet',f.offer.id,'a','b','2020-01-01T12:00:00.000Z','Library');assert.equal((await xp.passport('a')).total,0);await f.community.review(f.user('a'),{id:'xpmeet',rating:5,comment:'My own review'});assert.equal((await xp.passport('a')).total,0);await f.community.review(f.user('b'),{id:'xpmeet',rating:1,comment:'Needs improvement'});assert.equal((await xp.passport('a')).total,20);await assert.rejects(()=>f.community.review(f.user('b'),{id:'xpmeet',rating:5,comment:'Duplicate review'}));assert.equal((await xp.passport('a')).total,20)});
test('XP ledger enforces allowed amounts and survives reconnect',()=>{const dir=mkdtempSync(join(tmpdir(),'orta-xp-'));try{const path=join(dir,'xp.sqlite');let db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON');db.exec(migration);db.prepare("INSERT INTO users(id,email,name,status,bio,skills,learning,program,group_name) VALUES('u','u@x.test','User','approved','A sufficiently long biography','SQL','React','IS','IS-1')").run();db.exec("UPDATE users SET bio=bio WHERE id='u'");assert.throws(()=>db.prepare("INSERT INTO experience(user_id,kind,source,points) VALUES('u','profile','bad',999)").run());db.close();db=new DatabaseSync(path);assert.equal(db.prepare('SELECT sum(points) total FROM experience').get().total,10);db.close()}finally{rmSync(dir,{recursive:true,force:true})}});
async function socialFixture(){const f=fixture();f.social=new SocialService(f.r);f.profiles=new ProfileService(f.r);await f.profiles.savePost(f.user('b'),{title:'My first publication',body:'A useful student project description'});f.post=f.db.prepare('SELECT * FROM posts').get();return f}
test('Social likes are idempotent and reversible',async()=>{const f=await socialFixture();await Promise.all([f.social.like(f.user('c'),{id:f.post.id,liked:true}),f.social.like(f.user('c'),{id:f.post.id,liked:true})]);let d=await f.social.feed(f.user('c'),new URLSearchParams());assert.equal(d.items[0].likes,1);assert.equal(d.items[0].liked,1);await f.social.like(f.user('c'),{id:f.post.id,liked:false});d=await f.social.feed(f.user('c'),new URLSearchParams());assert.equal(d.items[0].likes,0)});
test('Social comments notify author and enforce owner moderation',async()=>{const f=await socialFixture();await f.social.comment(f.user('c'),{id:f.post.id,body:'A useful comment'});const c=f.db.prepare('SELECT * FROM comments').get();assert.equal(f.db.prepare("SELECT count(*) n FROM notifications WHERE user_id='b'").get().n,1);await assert.rejects(()=>f.social.deleteComment(f.user('p'),{id:c.id}));await f.social.deleteComment(f.user('b'),{id:c.id});assert.equal((await f.social.comments(f.post.id)).items.length,0)});
test('Social deleting post cascades comments and likes',async()=>{const f=await socialFixture();await f.social.like(f.user('c'),{id:f.post.id,liked:true});await f.social.comment(f.user('c'),{id:f.post.id,body:'Comment text'});await f.profiles.deletePost(f.user('b'),f.post.id);for(const t of ['posts','comments','post_likes'])assert.equal(f.db.prepare('SELECT count(*) n FROM '+t).get().n,0)});
test('Social suspended authors are not visible',async()=>{const f=await socialFixture();await f.admin.suspend(f.user('a'),{id:'b',suspended:true});assert.equal((await f.social.feed(f.user('c'),new URLSearchParams())).items.length,0);await assert.rejects(()=>f.social.like(f.user('c'),{id:f.post.id,liked:true}));});
const eventData={kind:'hackathon',title:'Test future hackathon',body:'A test-only event description for our fixture',source_url:'https://example.com/event',starts,location:'Astana',status:'published',pinned:false};
test('Board validates dates and rejects unsafe external links',()=>{for(const link of ['javascript:alert(1)','http://bad.test','https://','https://user:pass@example.com'])assert.equal(boardSchema.safeParse({...eventData,source_url:link}).success,false);assert.equal(boardSchema.safeParse({...eventData,starts:'invalid'}).success,false);assert.equal(boardSchema.safeParse({...eventData,starts:null}).success,false)});
test('Board requires admin, hides drafts, supports attendance and archive',async()=>{const f=fixture(),s=new SocialService(f.r);await assert.rejects(()=>s.saveBoard(f.user('b'),eventData));await s.saveBoard(f.user('a'),{...eventData,status:'draft'});const p=f.db.prepare("SELECT * FROM board WHERE kind='hackathon'").get();assert.equal((await s.board(null,new URLSearchParams('kind=hackathon'))).items.length,0);await s.saveBoard(f.user('a'),{...eventData,id:p.id});await s.attend(f.user('b'),{id:p.id,going:true});await s.attend(f.user('b'),{id:p.id,going:true});assert.equal((await s.board(f.user('b'),new URLSearchParams('kind=hackathon'))).items[0].attendees,1);await s.attend(f.user('b'),{id:p.id,going:false});assert.equal((await s.board(f.user('b'),new URLSearchParams('kind=hackathon'))).items[0].going,0);await s.saveBoard(f.user('a'),{...eventData,id:p.id,status:'archived'});assert.equal((await s.board(null,new URLSearchParams('kind=hackathon'))).items.length,0);await assert.rejects(()=>s.attend(f.user('b'),{id:p.id,going:true}));await assert.rejects(()=>s.board(f.user('b'),new URLSearchParams('manage=1')))});
test('Board past events disappear from upcoming but remain accessible via archive filter',async()=>{const f=fixture(),s=new SocialService(f.r);await s.saveBoard(f.user('a'),{...eventData,starts:'2020-01-01T10:00:00Z'});assert.equal((await s.board(null,new URLSearchParams('kind=hackathon'))).items.length,0);assert.equal((await s.board(null,new URLSearchParams('kind=hackathon&archive=1'))).items.length,1)});
test('Email disabled configuration fails honestly',async()=>{const f=fixture();await assert.rejects(()=>new EmailService(f.r,{}).request(f.user('b')),/не настроена/);assert.equal(f.db.prepare('SELECT count(*) n FROM email_verifications').get().n,0)});
test('Email verification binds hashed token to user, consumes once and preserves approval status',async()=>{const f=fixture();let code='';const mail=new EmailService(f.r,{RESEND_API_KEY:'fixture',ORTA_MAIL_FROM:'test@example.com'},async(_url,opts)=>{const b=JSON.parse(opts.body);code=b.text.split('\n')[1];return new Response('{}',{status:200})});await mail.request(f.user('p'));assert.notEqual(f.db.prepare('SELECT token FROM email_verifications').get().token,code);await assert.rejects(()=>mail.confirm(f.user('b'),code));await mail.confirm(f.user('p'),code);assert.ok(f.user('p').email_verified_at);assert.equal(f.user('p').status,'pending');await assert.rejects(()=>mail.confirm(f.user('p'),code))});
test('Email failure removes unusable token and expiry is enforced',async()=>{const f=fixture();const mail=new EmailService(f.r,{RESEND_API_KEY:'fixture',ORTA_MAIL_FROM:'test@example.com'},async()=>new Response('{}',{status:500}));await assert.rejects(()=>mail.request(f.user('b')));assert.equal(f.db.prepare('SELECT count(*) n FROM email_verifications').get().n,0);f.db.prepare('INSERT INTO email_verifications VALUES(?,?,?)').run('b',await digest('expired-token-long-enough'),Date.now()-1);await assert.rejects(()=>mail.confirm(f.user('b'),'expired-token-long-enough'));assert.equal(f.user('b').email_verified_at,null)});
const socialBundle=await build({entryPoints:['app/api/community/route.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'test-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'test-binding',namespace:'test-binding'}));b.onLoad({filter:/.*/,namespace:'test-binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}))}}]});
const socialRoute=await import('data:text/javascript;base64,'+Buffer.from(socialBundle.outputFiles[0].text).toString('base64'));
async function socialHttpFixture(){const f=await apiFixture();f.send=(action,data={},token=f.studentToken,origin='https://orta.test')=>socialRoute.POST(new Request('https://orta.test/api/community',{method:'POST',headers:{origin,'Content-Type':'application/json',...(token?{cookie:'orta_session='+token}:{})},body:JSON.stringify({action,...data})}));return f}
test('HTTP social rejects anonymous, pending, forged admin, CSRF and malformed input',async()=>{const f=await socialHttpFixture();assert.equal((await f.send('like',{id:'x',liked:true},'')).status,401);assert.equal((await f.send('like',{id:'x',liked:true},f.pendingToken)).status,403);assert.equal((await f.send('board.save',eventData)).status,403);assert.equal((await f.send('post.save',{title:'Test',body:'Test body long'},f.studentToken,'https://evil.test')).status,403);assert.equal((await socialRoute.POST(new Request('https://orta.test/api/community',{method:'POST',headers:{origin:'https://orta.test',cookie:'orta_session='+f.studentToken},body:'broken'}))).status,400)});
test('HTTP social create, like, comment and feed persists through new service instances',async()=>{const f=await socialHttpFixture();assert.equal((await f.send('post.save',{title:'Student publication',body:'Persistent publication test body'})).status,200);const p=f.db.prepare('SELECT id FROM posts').get();assert.equal((await f.send('like',{id:p.id,liked:true})).status,200);assert.equal((await f.send('comment.add',{id:p.id,body:'Comment from author'})).status,200);const res=await socialRoute.GET(new Request('https://orta.test/api/community?view=feed',{headers:{cookie:'orta_session='+f.studentToken}}));assert.equal(res.status,200);const d=await res.json();assert.equal(d.items[0].likes,1);assert.equal(d.items[0].comments,1);assert.equal(res.headers.get('cache-control'),'no-store')});
test('HTTP social rate limits repetitive comments',async()=>{const f=await socialHttpFixture();await f.send('post.save',{title:'Publication',body:'A long publication body'});const p=f.db.prepare('SELECT id FROM posts').get();for(let i=0;i<12;i++)assert.equal((await f.send('comment.add',{id:p.id,body:'Comment '+i})).status,200);assert.equal((await f.send('comment.add',{id:p.id,body:'Blocked spam'})).status,429)});
test('SQLite scale fixture: 10000 students and 10000 posts, bounded page response',async()=>{const f=fixture();f.db.exec('BEGIN');const u=f.db.prepare("INSERT INTO users(id,email,name,status,program,group_name,search_text) VALUES(?,?,?,'approved','IS','IS-1',?)"),p=f.db.prepare('INSERT INTO posts(id,author_id,title,body) VALUES(?,?,?,?)');for(let i=0;i<10000;i++){u.run('scale'+i,`scale${i}@test.invalid`,'Student '+i,'student '+i);p.run('sp'+i,'scale'+i,'Project '+i,'A detailed student publication '+i)}f.db.exec('COMMIT');const s=new SocialService(f.r);const times=[];for(let i=0;i<20;i++){const start=performance.now();const d=await s.feed(f.user('b'),new URLSearchParams('page=1'));assert.equal(d.items.length,20);assert.ok(d.hasMore);times.push(performance.now()-start)}times.sort((a,b)=>a-b);console.log('SQLITE_SCALE_FIXTURE',JSON.stringify({students:10000,posts:10000,readSamples:20,p95ms:+times[18].toFixed(2),note:'in-memory SQLite, no HTTP concurrency; not a production capacity guarantee'}));});

const exportBundle=await build({entryPoints:['app/api/admin/export/route.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'export-test-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'test-binding',namespace:'test-binding'}));b.onLoad({filter:/.*/,namespace:'test-binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}))}}]});
const exportRoute=await import('data:text/javascript;base64,'+Buffer.from(exportBundle.outputFiles[0].text).toString('base64'));
test('Database export denies anonymous, student and cross-origin requests; admin receives full SQL',async()=>{
 const f=await apiFixture();const db=f.db;
 const readAdapter={prepare(sql){return {bind(...p){return {first:async()=>db.prepare(sql).get(...p)||null,all:async()=>({results:db.prepare(sql).all(...p)}),sql,p}}}},async batch(stmts){db.exec('BEGIN');try{const result=stmts.map(s=>({success:true,results:db.prepare(s.sql).all(...s.p)}));db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}};
 globalThis.__ortaTestEnv.DB=readAdapter;
 const call=(token,origin='https://orta.test')=>exportRoute.POST(new Request('https://orta.test/api/admin/export',{method:'POST',headers:{origin,...(token?{cookie:'orta_session='+token}:{})}}));
 assert.equal((await call(null)).status,401);assert.equal((await call(f.studentToken)).status,403);assert.equal((await call(f.token,'https://evil.test')).status,403);
 const res=await call(f.token);assert.equal(res.status,200);assert.match(res.headers.get('content-disposition'),/attachment/);assert.match(res.headers.get('cache-control'),/no-store/);const copy=new DatabaseSync(':memory:');copy.exec(await res.text());assert.equal(copy.prepare('SELECT COUNT(*) n FROM users').get().n,4);assert.deepEqual(copy.prepare('PRAGMA foreign_key_check').all(),[]);copy.close();db.close();
});

const databaseBundle=await build({entryPoints:['app/api/admin/database/route.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'test-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'binding',namespace:'binding'}));b.onLoad({filter:/.*/,namespace:'binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}))}}]});
const databaseRoute=await import('data:text/javascript;base64,'+Buffer.from(databaseBundle.outputFiles[0].text).toString('base64'));
const browse=(token,query='')=>databaseRoute.GET(new Request('https://orta.test/api/admin/database'+query,{headers:token?{cookie:'orta_session='+token}:{}}));
test('Database browser denies anonymous and student requests',async()=>{const f=await apiFixture();assert.equal((await browse('')).status,401);assert.equal((await browse(f.studentToken)).status,403)});
test('Database browser lists application tables and no provider tables',async()=>{const f=await apiFixture();f.db.exec('CREATE TABLE _cf_internal(secret TEXT)');const response=await browse(f.token);assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);const data=await response.json();assert.equal(data.tables.length,44);assert.ok(data.tables.some(t=>t.name==='users'))});
test('Database browser redacts credentials and avatar payloads',async()=>{const f=await apiFixture();for(const table of ['users','sessions','invites','email_verifications']){const response=await browse(f.token,'?table='+table);assert.equal(response.status,200);const data=await response.json();assert.ok(data.columns.every(c=>!['password','token','avatar'].includes(c.name)));assert.ok(data.rows.every(row=>!['password','token','avatar'].some(k=>k in row)))}});
test('Database browser rejects SQL identifiers and invalid pages without changes',async()=>{const f=await apiFixture();for(const table of ['users; DROP TABLE users;--','sqlite_schema','_cf_internal'])assert.equal((await browse(f.token,'?table='+encodeURIComponent(table))).status,404);for(const page of ['0','-1','NaN','1.5','100001'])assert.equal((await browse(f.token,'?table=users&page='+page)).status,400);assert.equal(f.db.prepare('SELECT count(*) n FROM users').get().n,4)});
test('Database browser paginates and observes newly registered records',async()=>{const f=await apiFixture();for(let i=0;i<30;i++)f.db.prepare('INSERT INTO users(id,email,name) VALUES(?,?,?)').run('page'+i,`page${i}@test.invalid`,'Demo');const first=await (await browse(f.token,'?table=users')).json(),second=await (await browse(f.token,'?table=users&page=2')).json();assert.equal(first.total,34);assert.equal(first.rows.length,25);assert.equal(second.rows.length,9);assert.equal(new Set([...first.rows,...second.rows].map(r=>r.id)).size,34)});

test('Media validates file signature and upload size',()=>{assert.equal(detectMedia(new Uint8Array([255,216,255,1]),'image/jpeg'),'image/jpeg');assert.throws(()=>detectMedia(new Uint8Array([60,115,99,114]),'image/jpeg'));assert.throws(()=>detectMedia(new Uint8Array([255,216,255]),'text/html'));const bytes=new Uint8Array(5*1024*1024+1);bytes.set([255,216,255]);assert.throws(()=>detectMedia(bytes,'image/jpeg'))});
test('Media attachment ownership, count and cover types enforced',async()=>{const f=fixture(),id=crypto.randomUUID();f.db.prepare('INSERT INTO media_files(id,owner_id,object_key,mime,size) VALUES(?,?,?,?,?)').run(id,'b','media/'+id,'video/mp4',100);assert.equal(await validateMedia(f.r,f.user('b'),[id]),JSON.stringify([id]));await assert.rejects(()=>validateMedia(f.r,f.user('c'),[id]));await assert.rejects(()=>validateMedia(f.r,f.user('b'),[id],'[]',true));await assert.rejects(()=>validateMedia(f.r,f.user('b'),[id,id]));await assert.rejects(()=>validateMedia(f.r,f.user('b'),Array.from({length:5},()=>crypto.randomUUID())))});
test('Project stores GitHub and demo and rejects unsafe links',async()=>{const f=fixture();await f.community.saveProject(f.user('b'),{...projectData,github_url:'https://github.com/orta/campus',demo_url:'https://example.com'});assert.equal(f.db.prepare('SELECT github_url FROM projects').get().github_url,'https://github.com/orta/campus');await assert.rejects(()=>f.community.saveProject(f.user('b'),{...projectData,github_url:'https://evil.example/repo'}));await assert.rejects(()=>f.community.saveProject(f.user('b'),{...projectData,demo_url:'javascript:alert(1)'}))});
test('Paid booking snapshots price, requires payment and refunds on cancellation',async()=>{const f=fixture();await f.community.saveOffer(f.user('a'),{...offerData,price:2500});const offer=f.db.prepare('SELECT id FROM offers').get();await f.community.book(f.user('b'),{offer_id:offer.id,starts,location:'Library'});const m=f.db.prepare('SELECT * FROM meetings').get();assert.equal(m.price,2500);f.db.prepare('UPDATE offers SET price=9000').run();await assert.rejects(()=>f.community.meeting(f.user('a'),{id:m.id,status:'confirmed'}));const pay=new PaymentService(f.r);await assert.rejects(()=>pay.pay(f.user('c'),m.id));await pay.pay(f.user('b'),m.id);await pay.pay(f.user('b'),m.id);assert.equal(f.db.prepare('SELECT count(*) n FROM payments').get().n,1);assert.equal(f.db.prepare('SELECT amount FROM payments').get().amount,2500);await f.community.meeting(f.user('a'),{id:m.id,status:'confirmed'});await f.community.meeting(f.user('b'),{id:m.id,status:'cancelled'});assert.equal(f.db.prepare('SELECT status FROM payments').get().status,'refunded');await assert.rejects(()=>pay.pay(f.user('b'),m.id))});
test('Free meeting cannot be charged and invalid prices rejected',async()=>{const f=await meetingFixture();await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});const m=f.db.prepare('SELECT id FROM meetings').get();await assert.rejects(()=>new PaymentService(f.r).pay(f.user('b'),m.id));for(const price of [-1,1.5,100001])await assert.rejects(()=>f.community.saveOffer(f.user('b'),{...offerData,price}))});
const mediaBundle=await build({entryPoints:['app/api/media/route.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'test-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'binding',namespace:'binding'}));b.onLoad({filter:/.*/,namespace:'binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}))}}]});
const mediaRoute=await import('data:text/javascript;base64,'+Buffer.from(mediaBundle.outputFiles[0].text).toString('base64'));
test('Media HTTP uploads into object storage and enforces attachment visibility',async()=>{const f=await apiFixture();const objects=new Map();globalThis.__ortaTestEnv.BUCKET={async put(k,b){objects.set(k,b)},async get(k){const b=objects.get(k);return b?{body:b,size:b.length}:null}};const body=new FormData();body.set('file',new File([new Uint8Array([255,216,255,1])],'test.jpg',{type:'image/jpeg'}));const upload=await mediaRoute.POST(new Request('https://orta.test/api/media',{method:'POST',headers:{origin:'https://orta.test',cookie:'orta_session='+f.studentToken},body}));assert.equal(upload.status,200);const {id}=await upload.json();const read=(token)=>mediaRoute.GET(new Request('https://orta.test/api/media?id='+id,{headers:token?{cookie:'orta_session='+token}:{}}));assert.equal((await read('')).status,403);assert.equal((await read(f.studentToken)).status,200);await new ProfileService(f.r).savePost(f.user('b'),{title:'Photo update',body:'Student publication with photo.',media:[id]});const third=await f.auth.session('c');assert.equal((await read(third)).status,200);f.db.prepare("UPDATE users SET suspended=1 WHERE id='b'").run();assert.equal((await read(third)).status,403)});
test('Media HTTP rejects unauthenticated, pending and cross-origin upload',async()=>{const f=await apiFixture();globalThis.__ortaTestEnv.BUCKET={};for(const [token,origin,status] of [['','https://orta.test',401],[f.pendingToken,'https://orta.test',403],[f.studentToken,'https://evil.test',403]]){const res=await mediaRoute.POST(new Request('https://orta.test/api/media',{method:'POST',headers:{origin,cookie:'orta_session='+token},body:'invalid'}));assert.equal(res.status,status)}});
const studioBundle=await build({entryPoints:['app/api/studio/route.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'test-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'binding',namespace:'binding'}));b.onLoad({filter:/.*/,namespace:'binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}))}}]});
const studioRoute=await import('data:text/javascript;base64,'+Buffer.from(studioBundle.outputFiles[0].text).toString('base64'));
const studioCall=(token,action,data={},origin='https://orta.test')=>studioRoute.POST(new Request('https://orta.test/api/studio',{method:'POST',headers:{origin,cookie:'orta_session='+token,'Content-Type':'application/json'},body:JSON.stringify({action,...data})}));
test('Studio rejects student moderation and foreign origins',async()=>{const f=await apiFixture();assert.equal((await studioCall(f.studentToken,'user.archive',{id:'c'})).status,403);assert.equal((await studioCall(f.token,'user.archive',{id:'c'},'https://evil.test')).status,403);assert.equal((await studioRoute.GET(new Request('https://orta.test/api/studio?kind=users',{headers:{cookie:'orta_session='+f.studentToken}}))).status,403);assert.equal(f.user('c').suspended,0)});
test('Studio administrator creates student without privilege escalation',async()=>{const f=await apiFixture();const response=await studioCall(f.token,'user.create',{name:'Added Student',email:'added@test.invalid',password:'a-good-long-password',role:'admin'});assert.equal(response.status,200);const u=f.db.prepare("SELECT * FROM users WHERE email='added@test.invalid'").get();assert.equal(u.role,'student');assert.equal(u.status,'pending');assert.notEqual(u.password,'a-good-long-password')});
test('Studio archives student and revokes sessions but protects administrators',async()=>{const f=await apiFixture();await new ProfileService(f.r).savePost(f.user('b'),{title:'Old post',body:'A student publication to be removed.'});assert.equal((await studioCall(f.token,'user.archive',{id:'a'})).status,404);assert.equal((await studioCall(f.token,'user.archive',{id:'b'})).status,200);assert.equal(f.user('b').password,null);assert.equal(f.user('b').suspended,1);assert.equal(f.db.prepare("SELECT count(*) n FROM sessions WHERE user_id='b'").get().n,0);assert.equal(f.db.prepare('SELECT count(*) n FROM posts').get().n,0);assert.equal(f.db.prepare('PRAGMA foreign_key_check').all().length,0)});

async function discoveryFixture(){const f=fixture();f.social=new SocialService(f.r);f.profiles=new ProfileService(f.r);await f.profiles.savePost(f.user('b'),{title:'Қазақша ЖОБА',body:'Команда создаёт полезный университетский проект.'});f.post=f.db.prepare('SELECT * FROM posts').get();return f}
test('Social bookmarks are private and idempotent',async()=>{const f=await discoveryFixture();await f.social.bookmark(f.user('c'),{id:f.post.id,saved:true});await f.social.bookmark(f.user('c'),{id:f.post.id,saved:true});assert.equal(f.db.prepare('SELECT count(*) n FROM post_bookmarks').get().n,1);assert.equal((await new SocialService(f.r).feed(f.user('c'),new URLSearchParams('scope=saved'))).items.length,1);assert.equal((await f.social.feed(f.user('b'),new URLSearchParams('scope=saved'))).items.length,0);await f.social.bookmark(f.user('c'),{id:f.post.id,saved:false});assert.equal((await f.social.feed(f.user('c'),new URLSearchParams('scope=saved'))).items.length,0)});
test('Social following feed and public follower counts',async()=>{const f=await discoveryFixture();await f.profiles.savePost(f.user('a'),{title:'Another post',body:'A different author with a real publication.'});await assert.rejects(()=>f.social.follow(f.user('c'),{id:'c',following:true}));await f.social.follow(f.user('c'),{id:'b',following:true});await f.social.follow(f.user('c'),{id:'b',following:true});assert.deepEqual((await f.social.feed(f.user('c'),new URLSearchParams('scope=following'))).items.map(p=>p.author_id),['b']);const detail=await f.profiles.detail(f.user('c'),'b');assert.equal(detail.followers,1);assert.equal(detail.following,1);await f.social.follow(f.user('c'),{id:'b',following:false});assert.equal((await f.social.feed(f.user('c'),new URLSearchParams('scope=following'))).items.length,0)});
test('Social hides suspended accounts and rejects pending follows',async()=>{const f=await discoveryFixture();await assert.rejects(()=>f.social.follow(f.user('c'),{id:'p',following:true}));f.db.exec("UPDATE users SET suspended=1 WHERE id='b'");await assert.rejects(()=>f.social.follow(f.user('c'),{id:'b',following:true}));await assert.rejects(()=>f.social.bookmark(f.user('c'),{id:f.post.id,saved:true}));assert.equal((await f.social.feed(f.user('c'),new URLSearchParams())).items.length,0)});
test('Social RU/KZ search refreshes after post edits',async()=>{const f=await discoveryFixture();assert.equal((await f.social.feed(f.user('c'),new URLSearchParams({q:'қАЗАҚША'}))).items.length,1);assert.equal((await f.social.feed(f.user('c'),new URLSearchParams({q:'КОМАНДА'}))).items.length,1);await f.profiles.savePost(f.user('b'),{id:f.post.id,title:'Updated title',body:'A completely different announcement.'});assert.equal((await f.social.feed(f.user('c'),new URLSearchParams({q:'қазақша'}))).items.length,0);assert.equal((await f.social.feed(f.user('c'),new URLSearchParams({q:'UPDATED'}))).items.length,1)});
test('Social validates filters and sorts by likes',async()=>{const f=await discoveryFixture();await f.profiles.savePost(f.user('a'),{title:'Popular post',body:'A second publication for a useful sorting test.'});const post=f.db.prepare("SELECT id FROM posts WHERE author_id='a'").get();await f.social.like(f.user('c'),{id:post.id,liked:true});assert.equal((await f.social.feed(f.user('c'),new URLSearchParams('sort=popular'))).items[0].id,post.id);for(const p of ['scope=invalid','sort=invalid','page=1.2','page=-1'])await assert.rejects(()=>f.social.feed(f.user('c'),new URLSearchParams(p)));await assert.rejects(()=>f.social.feed(f.user('c'),new URLSearchParams({q:'a'.repeat(101)})))});
test('Social deletion cascades bookmarks',async()=>{const f=await discoveryFixture();await f.social.bookmark(f.user('c'),{id:f.post.id,saved:true});await f.profiles.deletePost(f.user('b'),f.post.id);assert.equal(f.db.prepare('SELECT count(*) n FROM post_bookmarks').get().n,0);assert.equal(f.db.prepare('PRAGMA foreign_key_check').all().length,0)});
test('Board search hides drafts and refreshes edited content',async()=>{const f=fixture(),s=new SocialService(f.r);const board={kind:'course',title:'ҚАЗАҚША курс',body:'Новый курс для студентов университета.',source_url:'',starts:null,location:'Астана',status:'published',pinned:false};await s.saveBoard(f.user('a'),board);await s.saveBoard(f.user('a'),{...board,title:'Скрытый курс',status:'draft'});assert.equal((await s.board(null,new URLSearchParams({q:'қазақша'}))).items.length,1);assert.equal((await s.board(null,new URLSearchParams({q:'скрытый'}))).items.length,0);const p=f.db.prepare("SELECT id FROM board WHERE title='ҚАЗАҚША курс'").get();await s.saveBoard(f.user('a'),{...board,id:p.id,title:'Другая программа'});assert.equal((await s.board(null,new URLSearchParams({q:'қазақша'}))).items.length,0)});
test('Admin search reaches records beyond 200-row cap with pagination',async()=>{const f=fixture();for(let i=0;i<225;i++)f.db.prepare('INSERT INTO posts(id,author_id,title,body) VALUES(?,?,?,?)').run('search-'+String(i).padStart(3,'0'),'b',i===0?'Единственная запись':'Запись номер '+i,'Содержимое студенческой публикации.');const studio=new StudioService(f.r);const result=await studio.list(new URLSearchParams({kind:'posts',q:'ЕДИНСТВЕННАЯ'}));assert.equal(result.total,1);assert.equal(result.items[0].id,'search-000');const page=await studio.list(new URLSearchParams('kind=posts&page=12'));assert.equal(page.items.length,5);assert.equal(page.total,225);for(const params of ['kind=unknown','kind=__proto__','kind=users&status=paid','kind=users&page=0'])await assert.rejects(()=>studio.list(new URLSearchParams(params)))});
test('Admin student filter excludes passwords and session fields',async()=>{const f=fixture();f.db.exec("UPDATE users SET suspended=1 WHERE id='b'");const result=await new StudioService(f.r).list(new URLSearchParams('kind=users&status=suspended'));assert.equal(result.total,1);assert.equal(result.items[0].id,'b');assert.ok(!('password'in result.items[0]));assert.ok(!('token'in result.items[0]))});
async function paidFixture(){const f=fixture();await f.community.saveOffer(f.user('a'),{...offerData,price:3500});const offer=f.db.prepare('SELECT id FROM offers').get();await f.community.book(f.user('b'),{offer_id:offer.id,starts,location:'Library'});f.meeting=f.db.prepare('SELECT * FROM meetings').get();f.pay=new PaymentService(f.r);return f}
test('Wallet totals and directions scoped to participants',async()=>{const f=await paidFixture();let guest=await f.pay.wallet(f.user('b'),new URLSearchParams());assert.equal(guest.summary.due,3500);assert.equal(guest.items[0].direction,'outgoing');assert.equal(guest.items[0].counterpart,'Admin');assert.equal((await f.pay.wallet(f.user('c'),new URLSearchParams())).total,0);await f.pay.pay(f.user('b'),f.meeting.id);guest=await f.pay.wallet(f.user('b'),new URLSearchParams());const host=await f.pay.wallet(f.user('a'),new URLSearchParams());assert.equal(guest.summary.sent,3500);assert.equal(guest.summary.due,0);assert.equal(host.summary.received,3500);assert.equal(host.items[0].direction,'incoming');assert.equal(host.items[0].counterpart,'Student B');assert.equal((await f.pay.wallet(f.user('b'),new URLSearchParams('direction=incoming'))).total,0)});
test('Wallet refund corrects totals and retains history without a fake balance',async()=>{const f=await paidFixture();await f.pay.pay(f.user('b'),f.meeting.id);await f.community.meeting(f.user('b'),{id:f.meeting.id,status:'cancelled'});const guest=await f.pay.wallet(f.user('b'),new URLSearchParams('status=refunded'));assert.equal(guest.summary.sent,0);assert.equal(guest.summary.refunded,3500);assert.equal(guest.items[0].status,'refunded');assert.equal(guest.mode,'sandbox');assert.ok(!('balance'in guest.summary));assert.equal((await f.pay.wallet(f.user('a'),new URLSearchParams())).summary.received,0)});
test('Wallet expired meetings cannot be charged',async()=>{const f=await paidFixture();f.db.exec("UPDATE meetings SET starts='2020-01-01T00:00:00Z'");const wallet=await f.pay.wallet(f.user('b'),new URLSearchParams());assert.equal(wallet.items[0].status,'cancelled');assert.equal(wallet.summary.due,0);await assert.rejects(()=>f.pay.pay(f.user('b'),f.meeting.id))});
test('Wallet search and filters preserve participant restrictions',async()=>{const f=await paidFixture();assert.equal((await f.pay.wallet(f.user('b'),new URLSearchParams('q=SQL'))).total,1);assert.equal((await f.pay.wallet(f.user('c'),new URLSearchParams('q=SQL'))).total,0);for(const p of ['direction=other','status=other','page=0'])await assert.rejects(()=>f.pay.wallet(f.user('b'),new URLSearchParams(p)))});
test('Wallet HTTP rejects anonymous and ignores forged user id',async()=>{const f=await apiFixture();assert.equal((await studioRoute.GET(new Request('https://orta.test/api/studio?view=wallet'))).status,401);const res=await studioRoute.GET(new Request('https://orta.test/api/studio?view=wallet&user_id=a',{headers:{cookie:'orta_session='+f.studentToken}}));assert.equal(res.status,200);assert.equal((await res.json()).total,0)});

// Collaboration services: persistence, authorization, state transitions and external adapters.
test('Chat direct opens one shared conversation and is private even from administrators',async()=>{const f=fixture(),s=new ChatService(f.r),c=await s.open(f.user('b'),{user_id:'c'});assert.equal((await s.open(f.user('c'),{user_id:'b'})).id,c.id);assert.equal((await s.list(f.user('b'))).items.length,1);assert.equal((await s.list(f.user('a'))).items.length,0);await assert.rejects(()=>s.detail(f.user('a'),c.id),/Нет доступа/);await assert.rejects(()=>s.open(f.user('b'),{user_id:'b'}));await assert.rejects(()=>s.open(f.user('b'),{user_id:'p'}))});
test('Chat retries are idempotent and unread/read markers belong to recipient',async()=>{const f=fixture(),s=new ChatService(f.r),c=await s.open(f.user('b'),{user_id:'c'}),body={id:c.id,body:'Сәлем, команда!',client_id:'retry-test-1'};await s.send(f.user('b'),body);await s.send(f.user('b'),body);assert.equal((await s.detail(f.user('c'),c.id)).items.length,1);assert.equal((await s.list(f.user('b'))).unread,0);assert.equal((await s.list(f.user('c'))).unread,1);await s.read(f.user('c'),{id:c.id,last_read:99999});assert.equal((await s.list(f.user('c'))).unread,0);await s.send(f.user('b'),{...body,client_id:'retry-test-2'});assert.equal((await s.list(f.user('c'))).unread,1)});
test('Chat blocking works in both directions and unblocking preserves history',async()=>{const f=fixture(),s=new ChatService(f.r),c=await s.open(f.user('b'),{user_id:'c'});await s.block(f.user('c'),{user_id:'b',blocked:true});for(const id of ['b','c'])await assert.rejects(()=>s.send(f.user(id),{id:c.id,body:'blocked',client_id:'blocked-test'}));await assert.rejects(()=>s.open(f.user('b'),{user_id:'c'}));assert.equal((await s.detail(f.user('c'),c.id)).blockedByMe,true);await s.block(f.user('c'),{user_id:'b',blocked:false});await s.send(f.user('b'),{id:c.id,body:'works again',client_id:'allowed-test'});assert.equal((await s.detail(f.user('c'),c.id)).items.length,1)});
test('Project chat access follows membership removal and hidden state',async()=>{const f=await projectFixture(),s=new ChatService(f.r);f.db.prepare('INSERT INTO members(id,project_id,user_id) VALUES(?,?,?)').run('team-b',f.project.id,'b');const c=await s.open(f.user('b'),{project_id:f.project.id});await s.send(f.user('a'),{id:c.id,body:'team message',client_id:'team-test-1'});assert.equal((await s.detail(f.user('b'),c.id)).items.length,1);f.db.prepare("DELETE FROM members WHERE user_id='b'").run();await assert.rejects(()=>s.detail(f.user('b'),c.id));assert.equal((await s.list(f.user('b'))).items.length,0);f.db.prepare("UPDATE projects SET status='hidden'").run();await assert.rejects(()=>s.detail(f.user('a'),c.id))});
test('Chat validates message length, attachment ownership and pagination',async()=>{const f=fixture(),s=new ChatService(f.r),c=await s.open(f.user('b'),{user_id:'c'});for(const body of ['', 'x'.repeat(4001)])await assert.rejects(()=>s.send(f.user('b'),{id:c.id,body,client_id:'test-0000'}));const id=crypto.randomUUID();f.db.prepare('INSERT INTO media_files(id,owner_id,object_key,mime,size) VALUES(?,?,?,?,?)').run(id,'c',id,'image/jpeg',10);await assert.rejects(()=>s.send(f.user('b'),{id:c.id,body:'photo',client_id:'test-0000',media:[id]}));for(let i=0;i<55;i++)await s.send(f.user('b'),{id:c.id,body:'message '+i,client_id:'message-'+i});const latest=await s.detail(f.user('c'),c.id);assert.equal(latest.items.length,50);assert.equal(latest.hasMore,true);assert.equal((await s.detail(f.user('c'),c.id,latest.items[0].id)).items.length,5)});
test('Workspace owner manages tasks and member changes only assigned task status',async()=>{const f=await projectFixture(),s=new WorkspaceService(f.r);f.db.prepare('INSERT INTO members(id,project_id,user_id) VALUES(?,?,?)').run('team-b',f.project.id,'b');const {id}=await s.task(f.user('a'),{project_id:f.project.id,title:'Build project UI',description:'Implement layout',assignee_id:'b',due:future});await assert.rejects(()=>s.detail(f.user('c'),f.project.id));await s.task(f.user('b'),{project_id:f.project.id,id,version:1,title:'overwrite attempt',status:'doing',assignee_id:'c'});const task=(await s.detail(f.user('b'),f.project.id)).tasks[0];assert.equal(task.title,'Build project UI');assert.equal(task.assignee_id,'b');assert.equal(task.status,'doing');assert.equal(task.version,2);await assert.rejects(()=>s.task(f.user('b'),{project_id:f.project.id,id,version:2,remove:true}));await assert.rejects(()=>s.task(f.user('b'),{project_id:f.project.id,title:'New task'}));});
test('Workspace rejects stale version, invalid assignee and dates; roles persist',async()=>{const f=await projectFixture(),s=new WorkspaceService(f.r),base={project_id:f.project.id,title:'Test project task'};for(const b of [{assignee_id:'c'},{due:'2026-02-30'},{status:'invalid'}])await assert.rejects(()=>s.task(f.user('a'),{...base,...b}));const {id}=await s.task(f.user('a'),base);await s.task(f.user('a'),{...base,id,version:1,status:'done'});await assert.rejects(()=>s.task(f.user('a'),{...base,id,version:1,status:'todo'}),/изменилась/);await s.role(f.user('a'),{project_id:f.project.id,user_id:'a',role_name:'Project lead'});await s.schedule(f.user('a'),{project_id:f.project.id,availability:'evening'});const d=await s.detail(f.user('a'),f.project.id);assert.equal(d.members[0].role_name,'Project lead');assert.equal(d.project.availability,'evening');assert.equal(validDay('2026-02-30'),false)});
const helpBase={title:'Помогите с SQL',body:'Хочу разобраться с объединениями таблиц и транзакциями.',skills:'SQL',mode:'free',budget:0,deadline:future,availability:'evening'};
test('Help requests validate meaningful budget, barter and future deadline',async()=>{const f=fixture(),s=new HelpService(f.r);for(const b of [{mode:'paid',budget:0},{mode:'free',budget:100},{mode:'exchange',exchange_text:''},{deadline:'2020-01-01'},{title:'a'},{availability:'never'}])await assert.rejects(()=>s.create(f.user('b'),{...helpBase,...b}));await s.create(f.user('b'),{...helpBase,mode:'paid',budget:3500});assert.equal((await s.list(f.user('c'),new URLSearchParams('mode=paid&q=sql'))).items.length,1);assert.equal((await s.list(f.user('c'),new URLSearchParams('q=ПОМОГИТЕ'))).items.length,1)});
test('Help responders cannot see competitors, select themselves or change owner state',async()=>{const f=fixture(),s=new HelpService(f.r),{id}=await s.create(f.user('a'),helpBase);await s.reply(f.user('b'),{id,message:'I can help with SQL joins'});await s.reply(f.user('c'),{id,message:'I can also help with joins'});await assert.rejects(()=>s.reply(f.user('a'),{id,message:'Owner reply'}));await assert.rejects(()=>s.reply(f.user('b'),{id,message:'Duplicate response'}));assert.equal((await s.detail(f.user('b'),id)).responses.length,1);assert.equal((await s.detail(f.user('a'),id)).responses.length,2);await assert.rejects(async()=>s.choose(f.user('b'),{id,response_id:(await s.detail(f.user('b'),id)).responses[0].id}));await assert.rejects(()=>s.state(f.user('c'),{id,status:'cancelled'}))});
test('Help selects exactly one helper, completion has no accidental payment',async()=>{const f=fixture(),s=new HelpService(f.r),{id}=await s.create(f.user('a'),{...helpBase,mode:'paid',budget:2500});await s.reply(f.user('b'),{id,message:'I can help with joins'});await s.reply(f.user('c'),{id,message:'I can help with queries'});const d=await s.detail(f.user('a'),id);await s.choose(f.user('a'),{id,response_id:d.responses[0].id});await assert.rejects(()=>s.choose(f.user('a'),{id,response_id:d.responses[1].id}));assert.equal((await s.detail(f.user('a'),id)).responses.filter(r=>r.status==='accepted').length,1);await s.state(f.user('a'),{id,status:'completed'});assert.equal((await s.detail(f.user('a'),id)).item.status,'completed');assert.equal(f.db.prepare('SELECT count(*) n FROM payments').get().n,0)});
test('Matching explains normalized skills, interest, time and excludes full/member projects',async()=>{const f=await projectFixture(),s=new MatchingService(f.r);f.db.prepare("UPDATE users SET skills='react, SQL' WHERE id='b'").run();await s.preferences(f.user('b'),{interests:'Разработка',availability:'evening'});await new WorkspaceService(f.r).schedule(f.user('a'),{project_id:f.project.id,availability:'evening'});let d=await s.find(f.user('b'));assert.equal(d.items[0].score,85);assert.deepEqual(d.items[0].matchedSkills,['react','sql']);assert.equal(d.items[0].time,true);assert.equal((await s.find(f.user('a'))).items.length,0);f.db.prepare("UPDATE projects SET deadline='2020-01-01'").run();assert.equal((await s.find(f.user('b'))).items.length,0);assert.equal(matchScore({skills:'JS,SQL,React,Go',interests:'Design',availability:'day'},{skills:'js,sql,react,go',category:'Design',availability:'day'}).score,100)});
test('Calendar only returns own meetings and subscribed published events',async()=>{const f=await meetingFixture(),s=new CalendarService(f.r);await f.community.book(f.user('b'),{offer_id:f.offer.id,starts,location:'Library'});assert.equal((await s.list(f.user('c'))).items.length,0);assert.equal((await s.list(f.user('b'))).items.length,1);const social=new SocialService(f.r);await social.saveBoard(f.user('a'),eventData);const event=f.db.prepare("SELECT id FROM board WHERE kind='hackathon'").get();await social.attend(f.user('c'),{id:event.id,going:true});assert.equal((await s.list(f.user('c'))).items.length,1);f.db.prepare("UPDATE board SET status='archived' WHERE id=?").run(event.id);assert.equal((await s.list(f.user('c'))).items.length,0)});
test('Event directory requires explicit opt-in and excludes suspended profiles',async()=>{const f=fixture(),s=new CalendarService(f.r),social=new SocialService(f.r);await social.saveBoard(f.user('a'),eventData);const {id}=f.db.prepare("SELECT id FROM board WHERE kind='hackathon'").get();await social.attend(f.user('b'),{id,going:true});assert.equal((await s.attendees(f.user('c'),id)).items.length,0);await assert.rejects(()=>s.consent(f.user('c'),{id,visible:true}));await s.consent(f.user('b'),{id,visible:true});assert.equal((await s.attendees(f.user('c'),id)).items[0].id,'b');f.db.prepare("UPDATE users SET suspended=1 WHERE id='b'").run();assert.equal((await s.attendees(f.user('c'),id)).items.length,0)});
test('ICS escapes injected new lines, folds Unicode and includes UTC meeting end',()=>{const text=calendarICS([{id:'1',kind:'meeting',title:'Кездесу, маңызды;\nEND:VEVENT',starts:'2026-11-20T10:00:00Z',duration:60,location:'Астана '.repeat(30),status:'confirmed'}]);assert.match(text,/DTSTART:20261120T100000Z/);assert.match(text,/DTEND:20261120T110000Z/);assert.match(text,/\\nEND:VEVENT/);assert.equal(text.split('\r\n').filter(x=>x==='END:VEVENT').length,1);for(const line of text.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75)});
test('Moderation duplicate reports are rejected and private message evidence requires access',async()=>{const f=await socialFixture(),s=new ModerationService(f.r);await s.report(f.user('c'),{kind:'post',id:f.post.id,reason:'spam',details:'Review this'});await assert.rejects(()=>s.report(f.user('c'),{kind:'post',id:f.post.id,reason:'spam'}));await assert.rejects(()=>s.list(f.user('c')));const chat=new ChatService(f.r),c=await chat.open(f.user('b'),{user_id:'c'});await chat.send(f.user('b'),{id:c.id,body:'Private evidence',client_id:'report-test-1'});const m=f.db.prepare('SELECT id FROM messages').get();await assert.rejects(()=>s.report(f.user('a'),{kind:'message',id:m.id,reason:'abuse'}));await s.report(f.user('c'),{kind:'message',id:m.id,reason:'abuse'});const d=await s.list(f.user('a'));assert.ok(d.reports.some(x=>x.excerpt.includes('Private evidence')))});
test('Trash restores publication with likes, comments, bookmarks and media references',async()=>{const f=await socialFixture(),s=new ModerationService(f.r);await f.social.like(f.user('c'),{id:f.post.id,liked:true});await f.social.comment(f.user('c'),{id:f.post.id,body:'Keep my comment'});await f.social.bookmark(f.user('c'),{id:f.post.id,saved:true});await f.profiles.deletePost(f.user('b'),f.post.id);const trash=(await s.list(f.user('a'))).trash[0];await assert.rejects(()=>s.restore(f.user('b'),trash.id));await s.restore(f.user('a'),trash.id);assert.equal(f.db.prepare('SELECT body FROM posts WHERE id=?').get(f.post.id).body,f.post.body);for(const table of ['post_likes','comments','post_bookmarks'])assert.equal(f.db.prepare('SELECT count(*) n FROM '+table).get().n,1);assert.equal((await s.list(f.user('a'))).trash.length,0);await assert.rejects(()=>s.restore(f.user('a'),trash.id))});
test('Trash cannot restore suspended author and report decisions are audited',async()=>{const f=await socialFixture(),s=new ModerationService(f.r);await s.report(f.user('c'),{kind:'post',id:f.post.id,reason:'other'});const report=(await s.list(f.user('a'))).reports[0];await s.resolve(f.user('a'),{id:report.id,status:'dismissed',resolution:'No violation found'});assert.equal((await s.list(f.user('a'))).reports[0].status,'dismissed');await f.profiles.deletePost(f.user('b'),f.post.id);f.db.prepare("UPDATE users SET suspended=1 WHERE id='b'").run();await assert.rejects(()=>s.restore(f.user('a'),(f.db.prepare('SELECT id FROM trash').get()).id))});
test('Recovery stores only digest, resets password once and revokes sessions',async()=>{const f=fixture();let code='';const s=new RecoveryService(f.r,{RESEND_API_KEY:'test',ORTA_MAIL_FROM:'test@example.com'},async(url,opts)=>{code=JSON.parse(opts.body).text.split('\n')[1];return new Response('{}')});await f.auth.session('b');await f.auth.session('b');await s.request('b@test.invalid');assert.notEqual(f.db.prepare('SELECT token FROM password_resets').get().token,code);await s.reset({code,password:'new-password-12345'});assert.equal(await verifyPassword('new-password-12345',f.user('b').password),true);assert.equal(f.db.prepare("SELECT count(*) n FROM sessions WHERE user_id='b'").get().n,0);await assert.rejects(()=>s.reset({code,password:'different-password-123'}));assert.equal(f.db.prepare('SELECT count(*) n FROM password_resets').get().n,0)});
test('Recovery unknown accounts send nothing; failed delivery cleans token; expired token cannot reset',async()=>{const f=fixture();let calls=0;const s=new RecoveryService(f.r,{RESEND_API_KEY:'test',ORTA_MAIL_FROM:'test@example.com'},async()=>{calls++;return new Response('{}',{status:500})});await s.request('unknown@test.invalid');assert.equal(calls,0);await s.request('b@test.invalid');assert.equal(f.db.prepare('SELECT count(*) n FROM password_resets').get().n,0);f.db.prepare('INSERT INTO password_resets VALUES(?,?,?)').run('b',await digest('a'.repeat(64)),Date.now()-1);await assert.rejects(()=>s.reset({code:'a'.repeat(64),password:'new-password-12345'}));await assert.rejects(()=>new RecoveryService(f.r,{}).request('b@test.invalid'),/не подключена/)});
test('Assistant catalog mode is honest and does not expose drafts',async()=>{const f=fixture(),social=new SocialService(f.r);await social.saveBoard(f.user('a'),{...eventData,title:'Quantum campus hackathon'});await social.saveBoard(f.user('a'),{...eventData,title:'Quantum private draft',status:'draft'});let calls=0;const s=new AssistantService(f.r,{},async()=>{calls++;throw Error('must not call')});const d=await s.ask({question:'Quantum',mode:'find'});assert.equal(d.mode,'catalog');assert.equal(d.sources.length,1);assert.equal(d.sources[0].title,'Quantum campus hackathon');assert.equal(calls,0);assert.match((await s.ask({question:'Project description',mode:'draft'})).answer,/не подключена/)});
test('Assistant configured adapter bounds output, disables storage and sends only published catalog',async()=>{const f=fixture();let sent;const s=new AssistantService(f.r,{OPENAI_API_KEY:'fixture',OPENAI_MODEL:'configured-model'},async(url,opts)=>{sent=JSON.parse(opts.body);assert.equal(url,'https://api.openai.com/v1/responses');return Response.json({output:[{content:[{type:'output_text',text:'Test answer'}]}]})});const d=await s.ask({question:'How to start a project?',mode:'draft',lang:'kk'});assert.equal(d.answer,'Test answer');assert.equal(sent.store,false);assert.equal(sent.max_output_tokens,700);assert.match(sent.instructions,/Kazakh/);assert.equal(JSON.stringify(sent).includes('test.invalid'),false)});
const expansionPlugin={name:'expansion-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'binding',namespace:'binding'}));b.onLoad({filter:/.*/,namespace:'binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]}); export function waitUntil(p){globalThis.__ortaBackground=p}',loader:'js'}))}};
async function importRoute(path){const b=await build({entryPoints:[path],bundle:true,platform:'node',format:'esm',write:false,plugins:[expansionPlugin]});return import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'))}
const workspaceRoute=await importRoute('app/api/workspace/route.ts'),accountRoute=await importRoute('app/api/account/route.ts');
const workspaceRequest=(method,token,query='',data={},origin='https://orta.test')=>new Request('https://orta.test/api/workspace'+query,{method,headers:{cookie:'orta_session='+token,origin,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(data)}:{})});
test('Workspace HTTP requires login, approval and same-origin writes; admin queue stays private',async()=>{const f=await apiFixture();assert.equal((await workspaceRoute.GET(workspaceRequest('GET',''))).status,401);const pending=await f.auth.session('p');assert.equal((await workspaceRoute.GET(workspaceRequest('GET',pending,'?view=chats'))).status,403);assert.equal((await workspaceRoute.GET(workspaceRequest('GET',f.studentToken,'?view=moderation'))).status,403);assert.equal((await workspaceRoute.POST(workspaceRequest('POST',f.studentToken,'',{action:'chat.open',user_id:'c'},'https://other.test'))).status,403);assert.equal((await workspaceRoute.GET(workspaceRequest('GET',f.studentToken,'?view=calendar.ics'))).headers.get('content-type'),'text/calendar; charset=utf-8')});
test('Workspace HTTP sends persistent message and serves media only to participants',async()=>{const f=await apiFixture();const opened=await workspaceRoute.POST(workspaceRequest('POST',f.studentToken,'',{action:'chat.open',user_id:'c'}));assert.equal(opened.status,200);const {id}=await opened.json();const mediaId=crypto.randomUUID();f.db.prepare('INSERT INTO media_files(id,owner_id,object_key,mime,size) VALUES(?,?,?,?,?)').run(mediaId,'b',mediaId,'image/jpeg',4);globalThis.__ortaTestEnv.BUCKET={async get(){return {body:new Uint8Array([255,216,255,1]),size:4}}};assert.equal((await workspaceRoute.POST(workspaceRequest('POST',f.studentToken,'',{action:'chat.send',id,body:'Hello world',media:[mediaId],client_id:'http-message-1'}))).status,200);const third=await f.auth.session('c');const read=token=>mediaRoute.GET(new Request('https://orta.test/api/media?id='+mediaId,{headers:{cookie:'orta_session='+token}}));assert.equal((await read(third)).status,200);const outsider=await f.auth.register({email:'other@test.invalid',name:'Other Student',password:'password-123456789',consent:true},'other-ip');const outsiderUser=f.db.prepare("SELECT id FROM users WHERE email='other@test.invalid'").get();f.db.prepare("UPDATE users SET status='approved' WHERE id=?").run(outsiderUser.id);assert.equal((await read(outsider)).status,403)});
test('Recovery HTTP rejects cross-origin and disabled delivery without revealing account state',async()=>{await apiFixture();const send=(email,origin='https://orta.test')=>accountRoute.POST(new Request('https://orta.test/api/account',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({action:'request',email})}));assert.equal((await send('b@test.invalid','https://other.test')).status,403);const known=await send('b@test.invalid'),unknown=await send('missing@test.invalid');assert.equal(known.status,503);assert.deepEqual(await known.json(),await unknown.json())});
// Campus growth: real permissions, state transitions and persistence.
const circleData={kind:'club',title:'Developers AIU',body:'Build useful student projects together.',topic:'Software',join_policy:'approval'};
async function circleFixture(){const f=fixture();f.circles=new CircleService(f.r);f.circle=await f.circles.create(f.user('b'),circleData);return f}
test('Club creation saves owner and membership atomically',async()=>{const f=await circleFixture();const d=await f.circles.detail(f.user('b'),f.circle.id);assert.equal(d.group.owner_id,'b');assert.equal(d.members[0].role,'owner');assert.equal(d.canManage,true)});
test('Club pending member cannot read or create discussions',async()=>{const f=await circleFixture();await f.circles.post(f.user('b'),{id:f.circle.id,kind:'post',title:'Our first project',body:'The first useful project to work on.'});await f.circles.join(f.user('c'),{id:f.circle.id});assert.equal((await f.circles.detail(f.user('c'),f.circle.id)).items.length,0);await assert.rejects(()=>f.circles.post(f.user('c'),{id:f.circle.id,kind:'post',title:'Forbidden',body:'No access to this group yet.'}),/вступи/)});
test('Club approval exposes discussions, prevents duplicate join, owner cannot leave',async()=>{const f=await circleFixture();await f.circles.join(f.user('c'),{id:f.circle.id});await assert.rejects(()=>f.circles.join(f.user('c'),{id:f.circle.id}),/уже/);await f.circles.member(f.user('b'),{id:f.circle.id,user_id:'c',operation:'approve'});assert.equal((await f.circles.detail(f.user('c'),f.circle.id)).group.membership,'active');await assert.rejects(()=>f.circles.member(f.user('b'),{id:f.circle.id,user_id:'b',operation:'leave'}))});
test('Open study room joins immediately and retains real membership',async()=>{const f=fixture(),s=new CircleService(f.r),g=await s.create(f.user('b'),{...circleData,kind:'room',join_policy:'open'});await s.join(f.user('c'),{id:g.id});assert.equal((await s.detail(f.user('c'),g.id)).group.membership,'active')});
test('Student cannot approve self or assign moderator; leader can',async()=>{const f=await circleFixture();await f.circles.join(f.user('c'),{id:f.circle.id});await assert.rejects(()=>f.circles.member(f.user('c'),{id:f.circle.id,user_id:'c',operation:'approve'}));await f.circles.member(f.user('b'),{id:f.circle.id,user_id:'c',operation:'moderator'});assert.equal((await f.circles.detail(f.user('c'),f.circle.id)).canManage,true)});
test('Question accepted answer belongs to same question and only author or moderator selects',async()=>{const f=await circleFixture(),s=f.circles;await s.join(f.user('c'),{id:f.circle.id});await s.member(f.user('b'),{id:f.circle.id,user_id:'c',operation:'approve'});const q=await s.post(f.user('b'),{id:f.circle.id,kind:'question',title:'How does SQLite work?',body:'Can someone explain a transaction?'});await s.reply(f.user('c'),{id:q.id,body:'A transaction groups atomic operations.'});const reply=f.db.prepare('SELECT id FROM circle_replies').get();await assert.rejects(()=>s.answer(f.user('c'),{id:q.id,reply_id:reply.id}));await s.answer(f.user('b'),{id:q.id,reply_id:reply.id});assert.equal(f.db.prepare('SELECT accepted_reply FROM circle_items WHERE id=?').get(q.id).accepted_reply,reply.id);const other=await s.post(f.user('b'),{id:f.circle.id,kind:'question',title:'Another question',body:'This needs an entirely different answer.'});await assert.rejects(()=>s.answer(f.user('b'),{id:other.id,reply_id:reply.id}))});
test('Archived club stops posting; admin can reopen and inspect suspended owner',async()=>{const f=await circleFixture();await f.circles.state(f.user('b'),{id:f.circle.id,status:'archived'});await assert.rejects(()=>f.circles.post(f.user('b'),{id:f.circle.id,kind:'post',title:'New content',body:'Not allowed in an archived club.'}));f.db.exec("UPDATE users SET suspended=1 WHERE id='b'");const list=await f.circles.list(f.user('a'),new URLSearchParams('kind=club'));assert.equal(list.items.length,1);await f.circles.state(f.user('a'),{id:f.circle.id,status:'active'})});
test('Circle rejects script material links and past meetups',async()=>{const f=await circleFixture();for(const b of [{kind:'material',url:'javascript:alert(1)'},{kind:'event',starts:'2020-01-01'}])await assert.rejects(()=>f.circles.post(f.user('b'),{id:f.circle.id,title:'Useful material',body:'This material has useful content.',...b}))});
test('Circle moderator removes publication and its replies',async()=>{const f=await circleFixture(),p=await f.circles.post(f.user('b'),{id:f.circle.id,kind:'post',title:'Temporary note',body:'This will be deleted by the moderator.'});await f.circles.reply(f.user('b'),{id:p.id,body:'reply'});await f.circles.remove(f.user('a'),{id:p.id});assert.equal(f.db.prepare('SELECT count(*) n FROM circle_replies').get().n,0)});
test('Portfolio is opt-in, selectively public and immediately revocable',async()=>{const f=fixture(),s=new PortfolioService(f.r);await s.save(f.user('b'),{slug:'student-b',published:false,sections:['bio']});await assert.rejects(()=>s.public('student-b'));await s.save(f.user('b'),{slug:'student-b',published:true,sections:['bio']});const p=await s.public('student-b');assert.ok('bio'in p);for(const key of ['id','email','password','group_name','skills','projects','sections'])assert.equal(key in p,false);await s.save(f.user('b'),{slug:'student-b',published:false,sections:['bio']});await assert.rejects(()=>s.public('student-b'))});
test('Portfolio blocks duplicate slug, unsafe slug and private section requests',async()=>{const f=fixture(),s=new PortfolioService(f.r);await s.save(f.user('b'),{slug:'student-b',published:true,sections:[]});await assert.rejects(()=>s.save(f.user('c'),{slug:'student-b',published:true,sections:[]}));for(const b of [{slug:'../admin',sections:[]},{slug:'student-c',sections:['email']}])await assert.rejects(()=>s.save(f.user('c'),{published:true,...b}))});
test('Suspended or pending profile is not public even after prior publication',async()=>{const f=fixture(),s=new PortfolioService(f.r);await s.save(f.user('b'),{slug:'student-b',published:true,sections:[]});f.db.exec("UPDATE users SET suspended=1 WHERE id='b'");await assert.rejects(()=>s.public('student-b'));f.db.exec("UPDATE users SET suspended=0,status='pending' WHERE id='b'");await assert.rejects(()=>s.public('student-b'))});
test('Portfolio selected project data omits member IDs, deadlines and hidden projects',async()=>{const f=await projectFixture(),s=new PortfolioService(f.r);await s.save(f.user('a'),{slug:'project-admin',published:true,sections:['projects','achievements']});const d=await s.public('project-admin');assert.equal(d.projects.length,1);assert.equal('owner_id'in d.projects[0],false);assert.equal('deadline'in d.projects[0],false);f.db.exec("UPDATE projects SET status='hidden'");assert.equal((await s.public('project-admin')).projects.length,0)});
async function ticketFixture(){const f=fixture();f.tickets=new TicketService(f.r);f.db.prepare("INSERT INTO board(id,kind,title,body,starts,status,created_by,tickets_enabled,capacity) VALUES('internal','event','Campus meeting','A real internal campus meeting.',?,'published','a',1,1)").run(new Date(Date.now()+3600000).toISOString());return f}
test('Ticket reservation is idempotent and capacity is enforced atomically',async()=>{const f=await ticketFixture(),first=await f.tickets.reserve(f.user('b'),{id:'internal'}),again=await f.tickets.reserve(f.user('b'),{id:'internal'});assert.equal(first.id,again.id);await assert.rejects(()=>f.tickets.reserve(f.user('c'),{id:'internal'}),/мест/);assert.equal(f.db.prepare('SELECT count(*) n FROM event_tickets').get().n,1)});
test('Ticket cancellation releases capacity and invalidates old code on reissue',async()=>{const f=await ticketFixture(),t=await f.tickets.reserve(f.user('b'),{id:'internal'});await assert.rejects(()=>f.tickets.cancel(f.user('c'),{id:t.id}));await f.tickets.cancel(f.user('b'),{id:t.id});const fresh=await f.tickets.reserve(f.user('b'),{id:'internal'});assert.notEqual(fresh.id,t.id);await assert.rejects(()=>f.tickets.checkin(f.user('a'),{id:t.id}))});
test('Only organizer checks in valid ticket once; attendance reaches passport',async()=>{const f=await ticketFixture(),t=await f.tickets.reserve(f.user('b'),{id:'internal'});await assert.rejects(()=>f.tickets.checkin(f.user('b'),{id:t.id}));await f.tickets.checkin(f.user('a'),{id:t.id});await assert.rejects(()=>f.tickets.checkin(f.user('a'),{id:t.id}),/уже/);assert.equal((await f.tickets.passport(f.user('b'))).items.length,1);await assert.rejects(()=>f.tickets.cancel(f.user('b'),{id:t.id}))});
test('External event cannot issue tickets or be enabled by admin',async()=>{const f=await ticketFixture();f.db.exec("UPDATE board SET external_event=1 WHERE id='internal'");await assert.rejects(()=>f.tickets.reserve(f.user('b'),{id:'internal'}));await assert.rejects(()=>f.tickets.configure(f.user('a'),{id:'internal',enabled:true,capacity:10}),/Внешняя/)});
test('Ticket list privacy, capacity reduction and check-in time restrictions',async()=>{const f=await ticketFixture();f.db.exec("UPDATE board SET starts='2099-01-01T12:00:00Z'");const t=await f.tickets.reserve(f.user('b'),{id:'internal'});assert.equal((await f.tickets.detail(f.user('c'),'internal')).guests.length,0);assert.equal((await f.tickets.detail(f.user('a'),'internal')).guests.length,1);await assert.rejects(()=>f.tickets.checkin(f.user('a'),{id:t.id}),/час/);await assert.rejects(()=>f.tickets.configure(f.user('a'),{id:'internal',enabled:true,capacity:0}))});
const swapData={partner_id:'c',offer:'I will explain basic SQL queries.',request:'Help me practise spoken English.',minutes:60};
test('Time exchange needs other party acceptance and both confirmations',async()=>{const f=fixture(),s=new SwapService(f.r),swap=await s.create(f.user('b'),swapData);await assert.rejects(()=>s.action(f.user('b'),{id:swap.id,operation:'accept'}));await assert.rejects(()=>s.action(f.user('b'),{id:swap.id,operation:'confirm'}));await s.action(f.user('c'),{id:swap.id,operation:'accept'});await s.action(f.user('b'),{id:swap.id,operation:'confirm'});assert.equal((await s.list(f.user('b'))).items[0].status,'accepted');await s.action(f.user('c'),{id:swap.id,operation:'confirm'});assert.equal((await s.list(f.user('b'))).items[0].status,'completed');assert.equal(f.db.prepare('SELECT count(*) n FROM payments').get().n,0);assert.equal(f.db.prepare('SELECT count(*) n FROM experience').get().n,0)});
test('Time exchange disallows self, invalid minutes, blocked partner and outsiders',async()=>{const f=fixture(),s=new SwapService(f.r);for(const b of [{partner_id:'b'},{minutes:0},{minutes:30.5},{partner_id:'p'}])await assert.rejects(()=>s.create(f.user('b'),{...swapData,...b}));const swap=await s.create(f.user('b'),swapData);await assert.rejects(()=>s.action(f.user('a'),{id:swap.id,operation:'cancel'}));assert.equal((await s.list(f.user('a'))).items.length,0);f.db.exec("INSERT INTO user_blocks(blocker_id,blocked_id) VALUES('c','b')");await assert.rejects(()=>s.create(f.user('b'),swapData))});
test('Time exchange cannot cancel partially confirmed work or confirm twice',async()=>{const f=fixture(),s=new SwapService(f.r),swap=await s.create(f.user('b'),swapData);await s.action(f.user('c'),{id:swap.id,operation:'accept'});await s.action(f.user('b'),{id:swap.id,operation:'confirm'});await assert.rejects(()=>s.action(f.user('c'),{id:swap.id,operation:'cancel'}));await assert.rejects(()=>s.action(f.user('b'),{id:swap.id,operation:'confirm'}))});
test('Reels require one real owned video; feed separates formats and bookmarks',async()=>{const f=fixture(),s=new ProfileService(f.r),feed=new SocialService(f.r),id=crypto.randomUUID();f.db.prepare('INSERT INTO media_files(id,owner_id,object_key,mime,size) VALUES(?,?,?,?,?)').run(id,'b','media/'+id,'video/mp4',123);const post={title:'First campus reel',body:'A real campus moment shared with friends.',format:'reel'};await assert.rejects(()=>s.savePost(f.user('b'),{...post,media:[]}));await assert.rejects(()=>s.savePost(f.user('c'),{...post,media:[id]}));await s.savePost(f.user('b'),{...post,media:[id]});await s.savePost(f.user('b'),{title:'Regular publication',body:'This is a regular text publication.'});assert.equal((await feed.feed(f.user('c'),new URLSearchParams('format=reel'))).items.length,1);assert.equal((await feed.feed(f.user('c'),new URLSearchParams('format=post'))).items.length,1);const reel=f.db.prepare("SELECT * FROM posts WHERE format='reel'").get();await feed.bookmark(f.user('c'),{id:reel.id,saved:true});assert.equal((await feed.feed(f.user('c'),new URLSearchParams('format=reel&scope=saved'))).items[0].id,reel.id)});
test('Reels reject images and survive delete-restore with format intact',async()=>{const f=fixture(),s=new ProfileService(f.r),id=crypto.randomUUID();f.db.prepare('INSERT INTO media_files(id,owner_id,object_key,mime,size) VALUES(?,?,?,?,?)').run(id,'b','media/'+id,'image/jpeg',123);const post={title:'Campus reel test',body:'A test of our real reel validation.',format:'reel',media:[id]};await assert.rejects(()=>s.savePost(f.user('b'),post));f.db.exec("UPDATE media_files SET mime='video/mp4'");await s.savePost(f.user('b'),post);const p=f.db.prepare('SELECT id FROM posts').get();await s.deletePost(f.user('b'),p.id);const trash=f.db.prepare('SELECT id FROM trash').get();await new ModerationService(f.r).restore(f.user('a'),trash.id);assert.equal(f.db.prepare('SELECT format FROM posts').get().format,'reel')});
test('Migration keeps old posts, likes and comments while adding format',()=>{const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const file of readdirSync('drizzle').filter(x=>x.endsWith('.sql')&&x<'0007').sort())db.exec(readFileSync('drizzle/'+file,'utf8'));db.exec("INSERT INTO users(id,email,name) VALUES('legacy','legacy@test.invalid','Legacy');INSERT INTO posts(id,author_id,title,body) VALUES('old','legacy','Old publication','This content must be preserved');INSERT INTO comments(id,post_id,author_id,body) VALUES('old-comment','old','legacy','Keep me');INSERT INTO post_likes(post_id,user_id) VALUES('old','legacy')");db.exec(readFileSync('drizzle/0007_faithful_moon_knight.sql','utf8'));assert.equal(db.prepare('SELECT format FROM posts').get().format,'post');assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n,1);assert.equal(db.prepare('SELECT count(*) n FROM post_likes').get().n,1);assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0)});
test('Curated events have eleven real images, dates and source links; future/past split',async()=>{const f=fixture();f.db.exec('DELETE FROM board');f.db.exec(readFileSync('drizzle/0008_redundant_hemingway.sql','utf8').split('--> statement-breakpoint').slice(1).join(';'));const s=new SocialService(f.r),all=await s.board(null,new URLSearchParams('period=all'));assert.equal(all.items.length,11);assert.ok(all.items.every(e=>e.source_url.startsWith('https://')&&e.cover_url.startsWith('/images/events/')&&e.external_event===1));const past=await s.board(null,new URLSearchParams('period=past')),next=await s.board(null,new URLSearchParams('period=upcoming'));assert.equal(past.items.length+next.items.length,11);assert.equal(new Set([...past.items,...next.items].map(x=>x.id)).size,11)});
test('GitHub fixed-origin adapter renders public README, files, commits and uses cache',async()=>{const f=await projectFixture();f.db.exec("UPDATE projects SET github_url='https://github.com/openai/openai-node'");let calls=0;const fake=async url=>{calls++;assert.ok(url.startsWith('https://api.github.com/repos/openai/openai-node/'));return Response.json(url.endsWith('/readme')?{size:7,encoding:'base64',content:btoa('# Hello')}:url.includes('/commits')?[{sha:'abc123456',commit:{message:'Initial commit',author:{name:'Author',date:'2026-01-01'}}}]:[{name:'src',path:'src',type:'dir',size:0}])};const s=new GithubService(f.r,fake),d=await s.read(f.user('a'),f.project.id);assert.equal(d.readme,'# Hello');assert.equal(d.commits[0].sha,'abc1234');assert.equal(calls,3);await s.read(f.user('a'),f.project.id);assert.equal(calls,3);await assert.rejects(()=>s.read(f.user('b'),f.project.id));await assert.rejects(()=>s.read(f.user('a'),f.project.id,'../secrets'))});
test('GitHub rejects arbitrary hosts, binary files and unavailable repositories',async()=>{const f=await projectFixture();f.db.exec("UPDATE projects SET github_url='https://evil.invalid/openai/repo'");let called=false;const s=new GithubService(f.r,async()=>{called=true;return new Response('',{status:404})});await assert.rejects(()=>s.read(f.user('a'),f.project.id));assert.equal(called,false);f.db.exec("UPDATE projects SET github_url='https://github.com/openai/openai-node'");await assert.rejects(()=>s.read(f.user('a'),f.project.id),/публичные/);const binary=new GithubService(f.r,async()=>Response.json({type:'file',encoding:'base64',size:3,content:btoa('a\0b')}));await assert.rejects(()=>binary.read(f.user('a'),f.project.id,'binary'),/GitHub/)});
const growthBundle=await build({entryPoints:['app/api/growth/route.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'test-binding',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'binding',namespace:'binding'}));b.onLoad({filter:/.*/,namespace:'binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}))}}]});
const growthRoute=await import('data:text/javascript;base64,'+Buffer.from(growthBundle.outputFiles[0].text).toString('base64'));
const growth=(token,query='',body,origin='https://orta.test')=>growthRoute[body?'POST':'GET'](new Request('https://orta.test/api/growth'+query,{method:body?'POST':'GET',headers:{...(token?{cookie:'orta_session='+token}:{}),...(body?{origin,'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}));
test('Growth HTTP requires approved login and same origin, public portfolio is selected exception',async()=>{const f=await apiFixture();assert.equal((await growth('','?view=circles')).status,401);assert.equal((await growth(f.studentToken,'',{action:'circle.create',...circleData},'https://evil.invalid')).status,403);assert.equal((await growth('','?view=portfolio.public&slug=missing')).status,404);const d=await growth(f.studentToken,'',{action:'circle.create',...circleData});assert.equal(d.status,200);assert.ok((await d.json()).id);await new PortfolioService(f.r).save(f.user('b'),{slug:'public-student',published:true,sections:['skills']});const p=await growth('','?view=portfolio.public&slug=public-student');assert.equal(p.status,200);assert.match(p.headers.get('Cache-Control'),/no-store/);assert.equal('email'in await p.json(),false)});
test('PWA worker never caches API or private navigation responses',async()=>{const {runInNewContext}=await import('node:vm');const handlers={},calls=[];runInNewContext(readFileSync('public/sw.js','utf8'),{URL,self:{location:{origin:'https://orta.test'},addEventListener:(kind,cb)=>handlers[kind]=cb,skipWaiting(){},clients:{claim(){}}},caches:{match:async key=>{calls.push(['match',key]);return new Response('offline')},open:async()=>({addAll:async()=>{}}),keys:async()=>[]},fetch:async()=>{throw Error('offline')}});let response;handlers.fetch({request:{method:'GET',url:'https://orta.test/api/orta',mode:'cors'},respondWith(){throw Error('API must bypass cache')}});handlers.fetch({request:{method:'GET',url:'https://orta.test/p/test',mode:'navigate'},respondWith(p){response=p}});assert.equal(await (await response).text(),'offline');assert.deepEqual(calls,[['match','/offline.html']]);const manifest=JSON.parse(readFileSync('public/manifest.webmanifest'));assert.equal(manifest.display,'standalone');assert.ok(manifest.icons.some(i=>i.purpose==='maskable'))});

test('Kazakh dates do not depend on browser kk locale support',()=>{assert.equal(campusDate('2026-11-05T18:00:00Z','kk',{year:true,time:true}),'5 қараша 2026, 23:00');assert.equal(campusDate('2026-12-04','kk',{year:true}),'4 желтоқсан 2026');assert.equal(campusDate('invalid','kk'),'—')});
test('Board search finds uppercase Kazakh headline and rejects invalid end date',async()=>{const f=fixture(),s=new SocialService(f.r);await s.saveBoard(f.user('a'),{kind:'announcement',title:'Campus announcement',body:'News for everyone in the campus.',source_url:'',status:'published',title_kk:'ШЫҒАРМАШЫЛЫҚ КЕШ',body_kk:'Студенттерге арналған жаңа хабарландыру.'});assert.equal((await s.board(null,new URLSearchParams('q=шығармашылық'))).items.length,1);await assert.rejects(()=>s.saveBoard(f.user('a'),{kind:'event',title:'Campus event',body:'A new event for our campus community.',source_url:'',status:'published',starts:new Date(Date.now()+86400000).toISOString(),ends:'not-a-date'}),/дата/)});

test('Claude assistant sends bounded server-only requests with published context', async () => {
  const f = fixture();
  const social = new SocialService(f.r);

  await social.saveBoard(f.user('a'), {
    ...eventData,
    title: 'Quantum campus hackathon',
  });

  let request;

  const service = new AssistantService(
    f.r,
    {
      ANTHROPIC_API_KEY: 'fixture-key',
      ANTHROPIC_MODEL: 'fixture-model',
    },
    async (url, options) => {
      request = {
        url,
        options,
        body: JSON.parse(options.body),
      };

      return Response.json({
        content: [
          {
            type: 'text',
            text: 'Claude answer',
          },
        ],
        stop_reason: 'end_turn',
      });
    }
  );

  const result = await service.ask({
    question: 'Quantum',
    mode: 'find',
    lang: 'ru',
  });

  assert.equal(result.answer, 'Claude answer');
  assert.equal(result.provider, 'claude');
  assert.equal(request.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(request.options.headers.Authorization, 'Bearer fixture-key');
  assert.equal(request.body.model, 'fixture-model');
  assert.equal(request.body.max_tokens, 1600);

  assert.ok(
    request.body.messages[0].content.includes('Quantum campus hackathon')
  );

  assert.ok(
    !request.body.messages[0].content.includes('@test.invalid')
  );
});

test('Claude assistant reports rate limiting and does not expose provider errors', async () => {
  const f = fixture();

  const service = new AssistantService(
    f.r,
    {
      ANTHROPIC_API_KEY: 'fixture-key',
      ANTHROPIC_MODEL: 'fixture-model',
    },
    async () => new Response('private provider error', {
      status: 429,
    })
  );

  await assert.rejects(
    () => service.ask({
      question: 'Quantum',
      mode: 'find',
    }),
    error => error.status === 503 &&
      !error.message.includes('private')
  );
});
test('Dashboard periods are restricted to 7, 30 and 90 days', () => {
  assert.equal(dashboardPeriod(null), 30);
  assert.equal(dashboardPeriod('7'), 7);
  assert.throws(() => dashboardPeriod('1000'));
});

test('Student dashboard only shows own assigned tasks and XP', async () => {
  const f = await projectFixture();

  f.db.prepare(
    'INSERT INTO members(id,project_id,user_id) VALUES(?,?,?)'
  ).run('member-test', f.project.id, 'b');

  f.db.prepare(
    'INSERT INTO project_tasks(id,project_id,title,assignee_id,created_by) VALUES(?,?,?,?,?)'
  ).run('task-b', f.project.id, 'Assigned to B', 'b', 'a');

  f.db.prepare(
    'INSERT INTO project_tasks(id,project_id,title,assignee_id,created_by) VALUES(?,?,?,?,?)'
  ).run('task-c', f.project.id, 'Assigned to C', 'c', 'a');

  f.db.prepare(
    'INSERT INTO experience(user_id,kind,source,points) VALUES(?,?,?,?)'
  ).run('b', 'profile', 'dash-test', 10);

  const dashboard = new DashboardService(f.r);
  const result = await dashboard.student(f.user('b'), 7);

  assert.equal(result.dates.length, 7);
  assert.equal(result.counts.tasks, 1);
  assert.equal(result.counts.xp, 10);
  assert.equal(result.tasks[0].id, 'task-b');

  assert.equal(
    (await dashboard.student(f.user('c'), 7)).counts.tasks,
    0
  );

  await assert.rejects(
    () => dashboard.student(f.user('p'), 7),
    error => error.status === 403
  );
});

test('Admin analytics are available only to approved administrators', async () => {
  const f = fixture();
  const dashboard = new DashboardService(f.r);

  const result = await dashboard.admin(f.user('a'), 30);

  assert.equal(result.counts.students, 2);
  assert.equal(result.counts.pending, 1);
  assert.equal(result.activity.registrations.length, 30);

  await assert.rejects(
    () => dashboard.admin(f.user('b'), 30),
    error => error.status === 403
  );
});

const agentConfig = { ANTHROPIC_API_KEY:'fake-key', ANTHROPIC_MODEL:'fixture-model' };

test('Campus agent runs Claude tool cycle, returns actual sources, and logs metadata only', async () => {
  const f = fixture();
  const social = new SocialService(f.r);
  await social.saveBoard(f.user('a'), {...eventData, title:'Quantum public workshop'});
  await social.saveBoard(f.user('a'), {...eventData, title:'Quantum private draft', status:'draft'});
  let round=0;
  const service = new AgentService(f.r, agentConfig, async (_url, options) => {
    const sent=JSON.parse(options.body);
    assert.deepEqual(sent.tools.map(t=>t.name),['search_campus']);
    if (++round===1) return Response.json({stop_reason:'tool_use',content:[{type:'tool_use',id:'tool-1',name:'search_campus',input:{query:'Quantum'}}],usage:{input_tokens:12,output_tokens:5}});
    assert.equal(sent.messages[1].content[0].id,'tool-1');
    const tool=sent.messages[2].content[0];
    assert.equal(tool.tool_use_id,'tool-1');
    assert.match(tool.content,/Quantum public workshop/);
    assert.doesNotMatch(tool.content,/private draft|@test.invalid/);
    return Response.json({stop_reason:'end_turn',content:[{type:'text',text:'Real campus answer'}],usage:{input_tokens:23,output_tokens:8}});
  });
  const result=await service.run(f.user('b'),{agent:'campus',question:'Quantum',lang:'ru'});
  assert.equal(result.answer,'Real campus answer');
  assert.equal(result.sources.length,1);
  assert.deepEqual(result.tools,['search_campus']);
  assert.equal(result.usage.inputTokens,35);
  const run=f.db.prepare('SELECT * FROM ai_runs').get();
  assert.equal(run.status,'success');
  assert.equal(run.tool_calls,1);
  assert.ok(!Object.hasOwn(run,'question') && !Object.hasOwn(run,'answer'));
});

test('Study agent requires permission and cannot read another student task', async () => {
  const f=await projectFixture();
  f.db.prepare('INSERT INTO members(id,project_id,user_id) VALUES(?,?,?)').run('agent-member',f.project.id,'b');
  f.db.prepare('INSERT INTO project_tasks(id,project_id,title,assignee_id,created_by) VALUES(?,?,?,?,?)').run('agent-b',f.project.id,'Student B private task','b','a');
  f.db.prepare('INSERT INTO project_tasks(id,project_id,title,assignee_id,created_by) VALUES(?,?,?,?,?)').run('agent-a',f.project.id,'Admin private task','a','a');
  let round=0;
  const service=new AgentService(f.r,agentConfig,async (_url,options)=>{
    const sent=JSON.parse(options.body);
    if (++round===1) return Response.json({stop_reason:'tool_use',content:[{type:'tool_use',id:'tool-2',name:'my_tasks',input:{}}]});
    const result=sent.messages[2].content[0].content;
    assert.match(result,/Student B private task/);
    assert.doesNotMatch(result,/Admin private task|@test.invalid/);
    return Response.json({stop_reason:'end_turn',content:[{type:'text',text:'Study plan'}]});
  });
  await assert.rejects(()=>service.run(f.user('b'),{agent:'study',question:'Plan my work'}));
  assert.equal(round,0);
  const result=await service.run(f.user('b'),{agent:'study',question:'Plan my work',allowPersonalContext:true});
  assert.equal(result.sources[0].title,'Student B private task');
});

test('Project agent rejects unknown tools and bounds repeated calls', async () => {
  const f=fixture();
  let calls=0;
  const service=new AgentService(f.r,agentConfig,async (_url,options)=>{
    const sent=JSON.parse(options.body);
    if (calls>0) assert.equal(sent.messages.at(-1).content[0].is_error,true);
    calls++;
    return Response.json({stop_reason:'tool_use',content:[{type:'tool_use',id:'unknown-'+calls,name:'delete_users',input:{}}]});
  });
  await assert.rejects(()=>service.run(f.user('b'),{agent:'projects',question:'Find project'}),err=>err.status===502);
  assert.equal(calls,3);
  assert.equal(f.db.prepare('SELECT count(*) n FROM users').get().n,4);
  assert.equal(f.db.prepare('SELECT status FROM ai_runs').get().status,'error');
});

test('AI agents require an approved user and configured provider', async () => {
  const f=fixture();
  const service=new AgentService(f.r,{},async()=>{throw Error('must not call provider')});
  await assert.rejects(()=>service.run(f.user('p'),{agent:'campus',question:'Test'}),err=>err.status===403);
  await assert.rejects(()=>service.run(f.user('b'),{agent:'campus',question:'Test'}),err=>err.status===503);
});

test('Admin dashboard aggregates agent usage and duration without exposing personal records', async () => {
  const f=fixture();
  const insert=f.db.prepare("INSERT INTO ai_runs(id,user_id,agent,model,status,tool_calls,input_tokens,output_tokens,duration_ms,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)");
  insert.run('test-run','b','campus','fixture','success',2,30,12,500,'2026-12-05 10:00:00');
  insert.run('test-run-error','c','study','fixture','error',1,10,0,1000,'2026-12-04 10:00:00');
  insert.run('test-old','b','projects','fixture','success',5,300,100,10000,'2026-11-20 10:00:00');
  const now=new Date('2026-12-05T12:00:00Z');
  const dashboard=new DashboardService(f.r);
  const result=await dashboard.admin(f.user('a'),7,now);
  assert.equal(result.ai.total,2);
  assert.equal(result.ai.errors,1);
  assert.equal(result.ai.successRate,50);
  assert.equal(result.ai.averageDurationMs,750);
  assert.equal(result.ai.toolCalls,3);
  assert.equal(result.ai.inputTokens,40);
  assert.equal(result.ai.outputTokens,12);
  assert.equal(result.activity.agents.reduce((a,b)=>a+b,0),2);
  assert.deepEqual(result.ai.byAgent,[{agent:'campus',total:1,errors:0},{agent:'study',total:1,errors:1}]);
  assert.doesNotMatch(JSON.stringify(result),/test-run|fixture|user_id/);
  assert.equal('ai' in await dashboard.student(f.user('b'),7,now),false);
});

test('Dashboard and AI migrations preserve existing users and verify foreign keys', () => {
  const db=new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  const originals=readdirSync('drizzle').filter(name=>/^000[0-8]_.*\.sql$/.test(name)).sort();
  for (const name of originals) db.exec(readFileSync('drizzle/'+name,'utf8'));
  db.prepare('INSERT INTO users(id,email,name,status) VALUES(?,?,?,?)').run('old','old@test.invalid','Existing student','approved');
  db.prepare('INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)').run('old-msg','old','Existing notification');
  db.exec(readFileSync('drizzle/0009_dashboard_indexes.sql','utf8'));
  db.exec(readFileSync('drizzle/0010_ai_runs.sql','utf8'));
  assert.equal(db.prepare("SELECT name FROM users WHERE id='old'").get().name,'Existing student');
  assert.equal(db.prepare("SELECT message FROM notifications WHERE id='old-msg'").get().message,'Existing notification');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.throws(()=>db.prepare("INSERT INTO ai_runs(id,agent,model,status,duration_ms) VALUES('bad','unknown','model','success',5)").run());
  db.close();
});

test('SQLite query planner uses new notification, membership and post analytics indexes', () => {
  const f=fixture();
  const checks=[
    ["SELECT count(*) FROM notifications WHERE user_id=? AND read=0",['b'],'notifications_user_read'],
    ["SELECT project_id FROM members WHERE user_id=?",['b'],'members_user_project'],
    ["SELECT count(*) FROM posts WHERE created_at>=? AND created_at<?",['2026-01-01','2027-01-01'],'posts_created'],
  ];
  for (const [sql,params,index] of checks) {
    const plan=f.db.prepare('EXPLAIN QUERY PLAN '+sql).all(...params).map(row=>row.detail).join('\n');
    assert.ok(plan.includes(index),plan);
  }
  f.db.close();
});


test('Lab 8 database CRUD creates, reads, updates and deletes through the repository', async () => {
  const f=fixture();
  try {
    const id='lab8-crud';
    await f.r.run('INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)',[id,'b','Original notification']);
    const created=await f.r.one('SELECT message,read FROM notifications WHERE id=?',[id]);
    assert.equal(created.message,'Original notification');
    assert.equal(created.read,0);
    await f.r.run('UPDATE notifications SET message=?,read=? WHERE id=?',['Updated notification',1,id]);
    const updated=await f.r.one('SELECT message,read FROM notifications WHERE id=?',[id]);
    assert.equal(updated.message,'Updated notification');
    assert.equal(updated.read,1);
    await f.r.run('DELETE FROM notifications WHERE id=?',[id]);
    assert.equal(await f.r.one('SELECT id FROM notifications WHERE id=?',[id]),null);
    assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally {
    f.db.close();
  }
});

test('Lab 8 invalid transaction rolls back all writes after NOT NULL constraint failure', async () => {
  const f=fixture();
  try {
    await f.r.run('INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)',['lab8-original','b','Before transaction']);
    await assert.rejects(
      () => f.r.batch([
        {sql:'UPDATE notifications SET message=? WHERE id=?',params:['Uncommitted value','lab8-original']},
        {sql:'INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)',params:['lab8-invalid','b',null]},
      ]),
      /NOT NULL constraint failed: notifications.message/
    );
    assert.equal((await f.r.one('SELECT message FROM notifications WHERE id=?',['lab8-original'])).message,'Before transaction');
    assert.equal(await f.r.one('SELECT id FROM notifications WHERE id=?',['lab8-invalid']),null);
    assert.equal(f.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.deepEqual(f.db.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally {
    f.db.close();
  }
});

async function bundleRestRoute(entryPoint) {
  const result = await build({
    entryPoints:[entryPoint],bundle:true,platform:'node',format:'esm',write:false,
    plugins:[{name:'test-rest-binding',setup(b){
      b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'test-rest-binding',namespace:'test-rest-binding'}));
      b.onLoad({filter:/.*/,namespace:'test-rest-binding'},()=>({contents:'export const env=new Proxy({}, {get:(_,k)=>globalThis.__ortaTestEnv[k]});',loader:'js'}));
    }}],
  });
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const restCollection=await bundleRestRoute('app/api/v1/projects/route.ts');
const restItem=await bundleRestRoute('app/api/v1/projects/[id]/route.ts');

function callRest(method, {token='',id,body,raw,origin='https://orta.test',query='',contentType='application/json'}={}) {
  const request=new Request('https://orta.test/api/v1/projects'+(id?'/'+encodeURIComponent(id):'')+query,{
    method,
    headers:{...(token?{cookie:'orta_session='+token}:{}),...(method!=='GET'?{origin,'Content-Type':contentType}:{} )},
    ...(raw!==undefined?{body:raw}:body!==undefined?{body:JSON.stringify(body)}:{}),
  });
  return id===undefined?restCollection[method](request):restItem[method](request,{params:Promise.resolve({id})});
}

test('REST projects CRUD returns 201, 200, 200, 204 and 404 with transactional owner membership',async()=>{
  const f=await apiFixture();
  const token=f.studentToken;
  const create=await callRest('POST',{token,body:{...projectData,github_url:'https://github.com/example/project'}});
  assert.equal(create.status,201);
  const {project:p}=await create.json();
  assert.equal(create.headers.get('location'),'/api/v1/projects/'+p.id);
  assert.equal(p.owner_id,'b');
  assert.equal(f.db.prepare('SELECT count(*) n FROM members WHERE project_id=? AND user_id=?').get(p.id,'b').n,1);
  const list=await callRest('GET',{token,query:'?page=1&limit=5'});
  assert.equal(list.status,200);
  assert.equal((await list.json()).items[0].id,p.id);
  const read=await callRest('GET',{token,id:p.id});
  assert.equal(read.status,200);
  assert.equal((await read.json()).project.title,projectData.title);
  const update=await callRest('PUT',{token,id:p.id,body:{...projectData,title:'Updated API project'}});
  assert.equal(update.status,200);
  const updated=(await update.json()).project;
  assert.equal(updated.title,'Updated API project');
  assert.equal(updated.github_url,'https://github.com/example/project');
  const deleted=await callRest('DELETE',{token,id:p.id});
  assert.equal(deleted.status,204);
  assert.equal(await deleted.text(),'');
  assert.equal((await callRest('GET',{token,id:p.id})).status,404);
  assert.equal(f.db.prepare('SELECT count(*) n FROM members WHERE project_id=?').get(p.id).n,0);
});

test('REST projects rejects malformed JSON, missing fields, forged role and invalid input',async()=>{
  const f=await apiFixture();
  for (const raw of ['','{invalid','[]','null']) {
    const result=await callRest('POST',{token:f.studentToken,raw});
    assert.equal(result.status,400);
    assert.equal(typeof (await result.json()).error,'string');
  }
  for (const body of [{},{...projectData,capacity:'3'},{...projectData,title:'x'},{...projectData,owner_id:'a'},{...projectData,status:'hidden'}]) {
    assert.equal((await callRest('POST',{token:f.studentToken,body})).status,400);
  }
  assert.equal(f.db.prepare('SELECT count(*) n FROM projects').get().n,0);
});

test('REST projects returns 401 for anonymous, 403 for pending user and cross-origin mutation',async()=>{
  const f=await apiFixture();
  assert.equal((await callRest('GET')).status,401);
  assert.equal((await callRest('GET',{token:f.pendingToken})).status,403);
  assert.equal((await callRest('POST',{token:f.studentToken,origin:'https://foreign.invalid',body:projectData})).status,403);
  assert.equal(f.db.prepare('SELECT count(*) n FROM projects').get().n,0);
});

test('REST projects prevents ordinary student from updating or deleting another owner project',async()=>{
  const f=await apiFixture();
  const p=await f.community.saveProject(f.user('a'),projectData);
  assert.equal((await callRest('GET',{token:f.studentToken,id:p.id})).status,200);
  assert.equal((await callRest('PUT',{token:f.studentToken,id:p.id,body:{...projectData,title:'Forbidden modification'}})).status,403);
  assert.equal((await callRest('DELETE',{token:f.studentToken,id:p.id})).status,403);
  assert.equal(f.db.prepare('SELECT title FROM projects WHERE id=?').get(p.id).title,projectData.title);
});

test('REST projects hides moderated records from other users and validates IDs and page bounds',async()=>{
  const f=await apiFixture();
  const p=await f.community.saveProject(f.user('a'),projectData);
  f.db.prepare("UPDATE projects SET status='hidden' WHERE id=?").run(p.id);
  assert.equal((await callRest('GET',{token:f.studentToken,id:p.id})).status,404);
  assert.equal((await callRest('GET',{token:f.token,id:p.id})).status,200);
  const list=await callRest('GET',{token:f.studentToken});
  assert.equal((await list.json()).total,0);
  assert.equal((await callRest('GET',{token:f.studentToken,id:'missing-project'})).status,404);
  assert.equal((await callRest('GET',{token:f.studentToken,id:'bad$id'})).status,400);
  assert.equal((await callRest('GET',{token:f.studentToken,query:'?page=0&limit=999'})).status,400);
});

test('REST projects limits request size and content type and excludes credentials from responses',async()=>{
  const f=await apiFixture();
  const token=f.studentToken;
  assert.equal((await callRest('POST',{token,raw:'x'.repeat(17*1024)})).status,413);
  assert.equal((await callRest('POST',{token,body:projectData,contentType:'text/plain'})).status,415);
  const response=await callRest('POST',{token,body:projectData});
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  assert.doesNotMatch(await response.text(),/password|@test\.invalid|orta_session/);
});

const healthRoute=await bundleRestRoute('app/api/health/route.ts');
test('Health route proves database readiness and hides internal errors',async()=>{
  const f=await apiFixture();
  const ready=await healthRoute.GET();
  assert.equal(ready.status,200);
  assert.equal(ready.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await ready.json(),{status:'ok',database:'ready'});
  f.db.exec('DROP TABLE ai_runs');
  const failed=await healthRoute.GET();
  assert.equal(failed.status,503);
  assert.deepEqual(await failed.json(),{status:'unavailable',database:'unavailable'});
});


test('Dashboard and community read batches preserve results with fewer repository round trips',async()=>{
  const f=fixture();
  const sizes=[];
  const original=f.r.readBatch.bind(f.r);
  f.r.readBatch=async statements=>{sizes.push(statements.length);return original(statements)};
  const dashboard=new DashboardService(f.r);
  const student=await dashboard.student(f.user('b'),7);
  assert.equal(student.kind,'student');
  assert.equal(student.counts.tasks,0);
  const admin=await dashboard.admin(f.user('a'),7);
  assert.equal(admin.kind,'admin');
  assert.equal(admin.counts.students,2);
  await f.community.saveProject(f.user('b'),projectData);
  const state=await f.community.state(f.user('b'));
  assert.equal(state.projects.length,1);
  assert.deepEqual(sizes,[5,8,6]);
});

test('Session reads select safe profile fields without fetching password or avatar payloads',async()=>{
  const f=fixture();
  const token=await f.auth.session('b');
  const original=f.r.one.bind(f.r);
  let statement='';
  f.r.one=async(sql,params)=>{statement=sql;return original(sql,params)};
  const user=await f.auth.current(new Request('https://orta.test',{headers:{cookie:'orta_session='+token}}));
  assert.equal(user.id,'b');
  assert.equal(user.email,'b@test.invalid');
  assert.ok(!('password' in user)&&!('avatar' in user));
  assert.doesNotMatch(statement,/u\.\*|u\.password\b|u\.avatar\b/);
});
