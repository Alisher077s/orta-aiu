'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Compass, FolderKanban, Sparkles } from 'lucide-react';
import { navigateWorkspace, PageIntro, Status, useWords } from './workspace-shared';

type AgentId = 'campus' | 'projects' | 'study';
type AgentResult = {
  runId: string; agent: AgentId; answer: string;
  sources: { id: string; title: string; url: string }[];
  tools: string[]; usage: { inputTokens: number; outputTokens: number }; truncated: boolean;
};

export function AgentsPanel() {
  const t = useWords();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [agent, setAgent] = useState<AgentId>('campus');
  const [question, setQuestion] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<AgentResult | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/agents', { signal:controller.signal }).then(async response => {
      const body = await response.json() as { configured?:boolean; error?:string };
      if (!response.ok) throw new Error(body.error || 'Ошибка подключения');
      if (!controller.signal.aborted) setConfigured(Boolean(body.configured));
    }).catch(err => { if (!controller.signal.aborted) setError(String(err.message)); });
    return () => controller.abort();
  }, []);

  const options = [
    { id:'campus' as const, Icon:Compass, label:t('Кампус', 'Кампус'), description:t('Найди афишу и полезные материалы ORTA.', 'ORTA афишасы мен пайдалы материалдарды тап.'), example:t('Найди мероприятия про искусственный интеллект', 'Жасанды интеллект туралы іс-шараларды тап') },
    { id:'projects' as const, Icon:FolderKanban, label:t('Проекты', 'Жобалар'), description:t('Подбери открытые проекты и подходящие роли.', 'Ашық жобалар мен сәйкес рөлдерді таңда.'), example:t('Найди проекты, в которых нужен React', 'React қажет жобаларды тап') },
    { id:'study' as const, Icon:BookOpen, label:t('Учёба', 'Оқу'), description:t('Расставь приоритеты по своим задачам и встречам.', 'Тапсырмалар мен кездесулеріңе басымдық бер.'), example:t('Составь план моей учебной недели', 'Менің оқу аптама жоспар жаса') },
  ];
  const tools: Record<string,string> = {
    search_campus:t('Поиск по афише', 'Афишадан іздеу'),
    search_projects:t('Поиск проектов', 'Жобаларды іздеу'),
    my_tasks:t('Мои задачи', 'Менің тапсырмаларым'),
    my_meetings:t('Мои встречи', 'Менің кездесулерім'),
    unknown_tool:t('Недоступный инструмент', 'Қолжетімсіз құрал'),
  };

  return <>
    <PageIntro label="ORTA AI" title={t('ИИ-агенты','ЖИ агенттері')} text={t('Три специализированных помощника с доступом к разрешённым данным ORTA через Claude API.','Claude API арқылы рұқсат етілген ORTA деректерін қолданатын үш көмекші.')}/>
    <div className="orta-agent-options">
      {options.map(({id,Icon,label,description}) => <button key={id} type="button"
        className={'orta-agent-option' + (agent===id?' selected':'')} aria-pressed={agent===id} disabled={busy}
        onClick={()=>{ setAgent(id); setQuestion(''); setConsent(false); setAnswer(null); setError(''); }}>
        <Icon size={23}/><strong>{label}</strong><span>{description}</span>
      </button>)}
    </div>
    <section className="assistant-card">
      <div className="assistant-mark"><Sparkles size={26}/></div>
      <h2>{options.find(option=>option.id===agent)?.label}</h2>
      <span className="mini-badge">{configured===null?t('Проверяем API…','API тексерілуде…'):configured?'Claude API':t('Claude API не настроен','Claude API бапталмаған')}</span>
      {configured===false&&<p className="alert">{t('Добавь ключ и модель Claude в серверное окружение.','Сервер ортасына Claude кілті мен моделін қос.')}</p>}
      <p>{t('Вопрос отправляется в Claude. Агент кампуса видит опубликованные материалы, агент проектов — открытые проекты. Все операции чтения ограничены.','Сұрақ Claude-қа жіберіледі. Кампус агенті жарияланған материалдарды, жобалар агенті ашық жобаларды көреді. Оқу операциялары шектелген.')}</p>
      <form onSubmit={async event=>{
        event.preventDefault();
        setBusy(true); setError(''); setAnswer(null);
        try {
          const response=await fetch('/api/agents',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({agent,question,lang:t('ru','kk'),allowPersonalContext:consent})});
          const body=await response.json() as AgentResult & {error?:string};
          if(!response.ok) throw new Error(body.error || 'Ошибка агента');
          setAnswer(body);
        } catch(err) { setError(err instanceof Error ? err.message : 'Ошибка агента'); }
        finally { setBusy(false); }
      }}>
        {agent==='study'&&<label className="orta-agent-consent">
          <input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)} required disabled={busy}/>
          {t('Разрешаю передать Claude названия, статусы и сроки моих задач и встреч для этого запроса.','Осы сұраныс үшін Claude-қа өз тапсырмаларым мен кездесулерімнің атауларын, күйлерін және мерзімдерін жіберуге рұқсат беремін.')}
        </label>}
        <textarea value={question} onChange={event=>setQuestion(event.target.value)} required minLength={3} maxLength={1500} rows={4}
          aria-label={t('Вопрос агенту','Агентке сұрақ')} placeholder={options.find(option=>option.id===agent)?.example} disabled={busy}/>
        <div className="button-row">
          <button type="submit" className="button" disabled={busy||configured!==true||(agent==='study'&&!consent)}>
            {busy?t('Агент работает…','Агент жұмыс істеуде…'):t('Запустить агента','Агентті іске қосу')}
          </button>
          <button type="button" className="button secondary" disabled={busy} onClick={()=>setQuestion(options.find(option=>option.id===agent)?.example||'')}>
            {t('Пример вопроса','Сұрақ үлгісі')}
          </button>
        </div>
      </form>
      <Status error={error} />
      {answer&&<div className="assistant-answer" aria-live="polite">
        <p className="post-body" style={{whiteSpace:'pre-wrap'}}>{answer.answer}</p>
        {answer.truncated&&<p className="muted">{t('Ответ достиг лимита длины.','Жауап ұзындық шегіне жетті.')}</p>}
        {answer.sources.length>0&&<><h3>{t('Источники ORTA','ORTA дереккөздері')}</h3>
          {answer.sources.map(source=><a key={source.id} href={source.url}
            target={source.url.startsWith('https:')?'_blank':undefined} rel="noopener noreferrer"
            onClick={source.url.startsWith('/#')?event=>{
              if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
              event.preventDefault();
              navigateWorkspace(source.url.slice(2));
            }:undefined}>{source.title}</a>)}</>}
        <details><summary>{t('Инструменты и использование','Құралдар және пайдалану')}</summary>
          <p>{answer.tools.length?answer.tools.map(name=>tools[name]||name).join(', '):t('Инструменты не вызваны','Құралдар шақырылмады')}</p>
          <p>{t('Токены: вход / выход','Токендер: кіріс / шығыс')} {answer.usage.inputTokens} / {answer.usage.outputTokens}</p>
          <small>{answer.runId}</small>
        </details>
      </div>}
    </section>
  </>;
}
