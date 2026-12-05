'use client';
import {campusDate} from '@/lib/campus-date';
import { L, LanguageProvider, LanguageSwitch, useLanguage } from '@/lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { X, ArrowUpRight, Code2, Leaf, Sparkles, Palette, Users, CalendarDays } from 'lucide-react';
// Legacy UI record boundary; dedicated panels use typed responses.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Item=Record<string,any>;
export function Logo(){return <L tag="span" className="logo"><svg viewBox="0 0 44 44" aria-hidden="true"><path d="M25 7A15 15 0 1 0 25 37" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round"/><path d="M19 7A15 15 0 1 1 19 37" fill="none" stroke="#B69AFA" strokeWidth="9" strokeLinecap="round"/></svg><L tag="b">orta<L tag="span">•</L></L></L>}
function AvatarPicture({name,src}:{name:string;src?:string|null}){
 const [failed,setFailed]=useState(false);
 return src&&!failed?<img src={src} alt="" onError={()=>setFailed(true)}/>:name.split(' ').map(n=>n[0]).slice(0,2).join('');
}
export function Avatar({name,src,size='normal',index=0}:{name:string,src?:string|null,size?:string,index?:number}){
 return <L tag="span" className={`avatar ${size} a${index%5}`} aria-label={name}><AvatarPicture key={src||''} name={name} src={src}/></L>
}

export function Tags({text}:{text:string}){return <L tag="div" className="tags">{text.split(',').filter(Boolean).slice(0,5).map(t=><L tag="span" key={t}>{t.trim()}</L>)}</L>}
export function Empty({title,description,action}:{title:string,description:string,action?:React.ReactNode}){return <L tag="div" className="empty"><Sparkles size={30}/><L tag="h3">{title}</L><L tag="p">{description}</L>{action}</L>}
export function SectionTitle({title,subtitle,action}:{title:string,subtitle?:string,action?:React.ReactNode}){return <L tag="div" className="section-title"><L tag="div"><L tag="h2">{title}</L>{subtitle&&<L tag="p">{subtitle}</L>}</L>{action}</L>}
export function ProjectCard({p,onOpen,index=0}:{p:Item,onOpen:()=>void,index?:number}){const {lang}=useLanguage();const kind=['Разработка','Социальные проекты','Исследования','Дизайн'].indexOf(p.category);const Icon=[Code2,Leaf,Sparkles,Palette][kind]||Code2;return <L tag="button" className="project-card" onClick={onOpen}><L tag="div" className={`project-art art${Math.max(kind,0)}`}>{p.media&&p.media!=='[]'&&<img className="project-cover" src={'/api/media?id='+JSON.parse(p.media)[0]} alt="" loading="lazy"/>}<L tag="span" className="category-badge">{p.category}</L><L tag="div" className="art-main"><Icon size={44}/><L tag="span">{kind===0?'build something great.':kind===1?'make a little change.':kind===2?'ideas into impact.':'create your own way.'}</L></L><L tag="span" className="art-orbit"/><L tag="span" className="art-orbit second"/><L tag="span" className="card-arrow"><ArrowUpRight size={17}/></L></L><L tag="div" className="project-body"><L tag="div" className="card-title"><L tag="h3">{p.title}</L><L tag="span" className="open-dot" title="Набор открыт"/></L><L tag="p">{p.description}</L><Tags text={p.skills}/><L tag="div" className="project-footer"><L tag="span"><Users size={15}/>{p.member_count} / {p.capacity} в команде</L><L tag="span">до {campusDate(p.deadline,lang)}</L></L></L></L>}
export function OfferCard({o,index=0,onOpen}:{o:Item,index?:number,onOpen:()=>void}){return <L tag="button" className="offer-card" onClick={onOpen}><L tag="div" className="offer-top"><Avatar name={o.owner_name} index={index} size="large"/><L tag="span" className="mini-badge">{o.category}</L></L><L tag="h3">{o.title}</L><L tag="p" className="mentor-name">{o.owner_name} <L tag="span">· {o.course} курс</L></L><L tag="p" className="offer-description">{o.description}</L><L tag="div" className="offer-bottom"><L tag="span"><L tag="span" className="green-dot"/>{o.price>0?`${o.price} ₸ · SANDBOX`:'Бесплатно · 60 мин'}</L><ArrowUpRight size={18}/></L></L>}
export function Modal({title,onClose,children}:{title:string,onClose:()=>void,children:React.ReactNode}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);return <L tag="dialog" ref={ref} className="modal" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose()}}><L tag="header"><L tag="h2">{title}</L><L tag="button" className="icon-button" onClick={onClose} aria-label="Закрыть"><X/></L></L><L tag="div" className="modal-content">{children}</L></L>}
export function Field({label,children}:{label:string,children:React.ReactNode}){return <L tag="label" className="field"><L tag="span">{label}</L>{children}</L>}
export function DateLabel({value}:{value:string}){const {lang}=useLanguage();return <L tag="span" className="date-label"><CalendarDays size={15}/>{new Date(value).toLocaleString(lang==='kk'?'kk-KZ':'ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'})} · Астана</L>}
