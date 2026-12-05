'use client';
import React,{createContext,useContext,useEffect,useSyncExternalStore,createElement,type ReactNode} from 'react';
import { kk } from './translations';
type Lang='ru'|'kk';
const Context=createContext<{lang:Lang;setLang:(l:Lang)=>void}>({lang:'ru',setLang:()=>{}});
function subscribeLanguage(change:()=>void){
 window.addEventListener('storage',change);
 window.addEventListener('orta:language',change);
 return()=>{window.removeEventListener('storage',change);window.removeEventListener('orta:language',change)};
}
function readLanguage():Lang{
 try{return localStorage.getItem('orta.language')==='kk'?'kk':'ru'}catch{return 'ru'}
}
function serverLanguage():Lang{return 'ru'}
export function LanguageProvider({children}:{children:ReactNode}){
 const lang=useSyncExternalStore(subscribeLanguage,readLanguage,serverLanguage);
 useEffect(()=>{document.documentElement.lang=lang},[lang]);
 const setLang=(value:Lang)=>{localStorage.setItem('orta.language',value);window.dispatchEvent(new Event('orta:language'))};
 return <Context.Provider value={{lang,setLang}}>{children}</Context.Provider>
}
export const useLanguage=()=>useContext(Context);
export function translate(text:string,lang:Lang):string{if(lang==='ru')return text;const trimmed=text.trim();if(kk[trimmed])return text.replace(trimmed,kk[trimmed]);return text.replace(/: комментарий к «/g,': пікір — «').replace(/Заявка в «(.+)»: принята/g,'«$1» жобасына өтінім: қабылданды').replace(/Заявка в «(.+)»: отклонена/g,'«$1» жобасына өтінім: қабылданбады').replace(/: новая заявка в «/g,': жаңа өтінім — «').replace(/ хочет записаться: /g,' кездесуге жазылғысы келеді: ').replace(/Проверка анкеты: подтверждена\. /g,'Сауалнама тексерілді: расталды. ').replace(/Проверка анкеты: нужны исправления\. /g,'Сауалнама тексерілді: түзету қажет. ').replace(/Статус встречи изменён: подтверждена/g,'Кездесу мәртебесі өзгерді: расталды').replace(/Статус встречи изменён: отменена/g,'Кездесу мәртебесі өзгерді: бас тартылды').replace(/Статус встречи изменён: завершена/g,'Кездесу мәртебесі өзгерді: аяқталды').replace(/Минимум (\d+) символов/g,'Кемінде $1 таңба').replace(/Максимум (\d+) символов/g,'Ең көбі $1 таңба').replace(/(\d+) курс/g,'$1-курс').replace(/(\d+) участников/g,'$1 қатысушы').replace(/(\d+) проектов/g,'$1 жоба').replace(/(\d+) \/ (\d+) в команде/g,'Командада $1 / $2').replace(/(\d+) из (\d+) мест занято/g,'$2 орынның $1-і бос емес').replace(/Набор до /g,'Қабылдау мерзімі: ').replace(/до (\d)/g,'$1').replace(/ · Астана/g,' · Астана').replace(/ · Сделано для/g,' · Арналған');}
// Translate presentation text at React render time. Values, identifiers and user input remain untouched.
type LocalizedProps<T extends keyof React.JSX.IntrinsicElements> = React.JSX.IntrinsicElements[T] & {tag:T};
export function L<T extends keyof React.JSX.IntrinsicElements>({tag,children,...props}:LocalizedProps<T>){
 const {lang}=useLanguage();
 const translated:Record<string,unknown>={...props};
 for(const key of ['placeholder','title','aria-label','alt']){
  const value=translated[key];if(typeof value==='string')translated[key]=translate(value,lang)
 }
 if(tag==='option'&&translated.value===undefined&&typeof children==='string')translated.value=children;
 const render=(child:ReactNode):ReactNode=>typeof child==='string'?translate(child,lang):Array.isArray(child)?child.map(render):child;
 return createElement(tag,translated,render(children))
}
export function LanguageSwitch(){const {lang,setLang}=useLanguage();return <div className="language-switch" role="group" aria-label="Тіл / Язык"><button aria-pressed={lang==='kk'} className={lang==='kk'?'selected':''} onClick={()=>setLang('kk')}>ҚАЗ</button><button aria-pressed={lang==='ru'} className={lang==='ru'?'selected':''} onClick={()=>setLang('ru')}>РУС</button></div>}
