 'use client';
import {useEffect,useState} from 'react';
import {useLanguage} from '@/lib/i18n';
type Page={total:number;page:number;pageSize:number;columns:{name:string;type:string;primaryKey:boolean}[];hiddenColumns:string[];rows:Record<string,unknown>[]};
export function DatabasePanel(){
 const {lang}=useLanguage(),kk=lang==='kk';
 const [tables,setTables]=useState<string[]>([]),[table,setTable]=useState('users'),[page,setPage]=useState(1),[result,setResult]=useState<{key:string;data:Page|null;error:string}|null>(null),[tableError,setTableError]=useState(''),[version,setVersion]=useState(0);
 const requestKey=table+':'+page+':'+version,current=result?.key===requestKey?result:null;
 const data=current?.data??null,error=current?.error||tableError,loading=current===null;
 useEffect(()=>{const controller=new AbortController();fetch('/api/admin/database',{signal:controller.signal}).then(async r=>{const d=await r.json() as {error?:string;tables:{name:string}[]};if(!r.ok)throw Error(d.error||"Ошибка");setTables(d.tables.map((t:{name:string})=>t.name))}).catch(e=>{if(!controller.signal.aborted)setTableError(e.message)});return()=>controller.abort()},[]);
 useEffect(()=>{const controller=new AbortController();fetch('/api/admin/database?'+new URLSearchParams({table,page:String(page)}),{signal:controller.signal}).then(async r=>{const d=await r.json() as Page & {error?:string};if(!r.ok)throw Error(d.error||"Ошибка");if(!controller.signal.aborted)setResult({key:requestKey,data:d,error:''})}).catch(e=>{if(!controller.signal.aborted)setResult({key:requestKey,data:null,error:e.message})});return()=>controller.abort()},[table,page,requestKey]);
 return <section className="database-panel">
 <h2>{kk?'Деректер базасы':'База данных'}</h2>
 <p>{kk?'Осы сайттың серверіндегі деректер. Кестелерді көру үшін таңдаңыз.':'Данные с сервера этого сайта. Выбери таблицу для просмотра.'}</p>
 <div className="button-row"><label>{kk?'Кесте':'Таблица'} <select aria-label={kk?'Кесте':'Таблица'} value={table} onChange={e=>{setTable(e.target.value);setPage(1)}}>{tables.map(t=><option key={t}>{t}</option>)}</select></label><button className="button secondary small" disabled={loading} onClick={()=>setVersion(v=>v+1)}>{kk?'Жаңарту':'Обновить'}</button></div>
 <p className="muted">{kk?'Құпиясөз хештері, токендер және фотосурет деректері көрсетілмейді. Өзгерістерді әкімшілік формалар арқылы енгізіңіз.':'Хеши паролей, токены и содержимое фотографий скрыты. Изменяй записи через формы админки.'}</p>
 {error&&<p role="alert">{kk?'Деректерді жүктеу мүмкін болмады. Қайталап көріңіз.':error}</p>}
 {loading&&<p role="status">{kk?'Жүктелуде…':'Загрузка…'}</p>}
 {data&&<><p>{kk?'Жазбалар саны':'Всего записей'}: <b>{data.total}</b></p><div className="table-wrap" tabIndex={0} role="region" aria-label={table}><table><thead><tr>{data.columns.map(c=><th key={c.name}>{c.name}{c.primaryKey?' · PK':''}<small className="db-column-type">{c.type}</small></th>)}</tr></thead><tbody>{data.rows.map((row,i)=><tr key={i}>{data.columns.map(c=><td key={c.name}><span className="db-cell">{row[c.name]===null?'NULL':String(row[c.name])}</span></td>)}</tr>)}</tbody></table></div>{!data.rows.length&&<p>{kk?'Жазбалар жоқ':'Записей нет'}</p>}<div className="button-row"><button className="button secondary small" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>{kk?'Артқа':'Назад'}</button><span>{page} / {Math.max(1,Math.ceil(data.total/data.pageSize))}</span><button className="button secondary small" disabled={page*data.pageSize>=data.total} onClick={()=>setPage(p=>p+1)}>{kk?'Келесі':'Далее'}</button></div></>}
 </section>
}
