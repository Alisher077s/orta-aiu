'use client';

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { campusDate } from '@/lib/campus-date';
import {
  navigateWorkspace,
  useWords,
  Status,
} from './workspace-shared';

type Period = 7 | 30 | 90;

type StudentData = {
  kind: 'student';
  period: number;
  dates: string[];
  counts: {
    projects: number;
    tasks: number;
    unread: number;
    xp: number;
  };
  activity: {
    xp: number[];
    posts: number[];
  };
  tasks: {
    id: string;
    title: string;
    status: string;
    due: string | null;
    project_id: string;
    project_title: string;
  }[];
  meetings: {
    id: string;
    title: string;
    starts: string;
    status: string;
  }[];
};

type AdminData = {
  kind: 'admin';
  period: number;
  dates: string[];
  counts: {
    students: number;
    pending: number;
    projects: number;
    reports: number;
  };
  activity: {
    registrations: number[];
    posts: number[];
    agents: number[];
  };
  ai: {
    total: number;
    errors: number;
    inputTokens: number;
    outputTokens: number;
    toolCalls: number;
    averageDurationMs: number;
    successRate: number;
    byAgent: { agent: string; total: number; errors: number }[];
  };
  statuses: {
    status: string;
    total: number;
  }[];
  payments: {
    status: string;
    total: number;
    amount: number;
  }[];
};

type DashboardData = StudentData | AdminData;

function Metric({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="orta-dash-metric">
      <span>{label}</span>
      <strong>{value.toLocaleString()}</strong>
    </div>
  );
}

function Series({
  title,
  dates,
  values,
  accent,
}: {
  title: string;
  dates: string[];
  values: number[];
  accent?: boolean;
}) {
  const t = useWords();

  const total = values.reduce((sum, value) => sum + value, 0);
  const max = Math.max(1, ...values);

  return (
    <section className="orta-dash-card">
      <h3>{title}</h3>

      <strong className="orta-dash-total">
        {total.toLocaleString()}
      </strong>

      <div
        className={'orta-dash-bars' + (accent ? ' accent' : '')}
        aria-hidden="true"
      >
        {values.map((value, index) => (
          <div
            key={dates[index]}
            className="orta-dash-bar-slot"
            title={dates[index] + ': ' + value}
          >
            <div
              className="orta-dash-bar"
              style={{ height: (value / max * 100) + '%' }}
            />
          </div>
        ))}
      </div>

      <div className="orta-dash-axis">
        <span>{dates[0]}</span>
        <span>{dates.at(-1)}</span>
      </div>

      {total === 0 && (
        <p className="muted">
          {t('За этот период записей нет.', 'Бұл кезеңде жазбалар жоқ.')}
        </p>
      )}

      <details className="orta-dash-details">
        <summary>
          {t('Значения по дням (UTC)', 'Күндер бойынша мәндер (UTC)')}
        </summary>

        <table>
          <thead>
            <tr>
              <th>{t('Дата', 'Күні')}</th>
              <th>{title}</th>
            </tr>
          </thead>

          <tbody>
            {dates.map((day, index) => (
              <tr key={day}>
                <td>{day}</td>
                <td>{values[index]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

export function DashboardPanel({
  kind,
}: {
  kind: 'student' | 'admin';
}) {
  const t = useWords();

  const [period, setPeriod] = useState<Period>(30);
  const [refresh, setRefresh] = useState(0);

  const [result, setResult] = useState<{
    key: string;
    data: DashboardData | null;
    error: string;
  } | null>(null);

  const requestUrl =
    '/api/dashboard?kind=' + kind + '&period=' + period;

  const requestKey = requestUrl + ':' + refresh;
  const current = result?.key === requestKey ? result : null;

  const data = current?.data ?? null;
  const loading = current === null;
  const error = current?.error ?? '';

  useEffect(() => {
    const controller = new AbortController();

    fetch(requestUrl, { signal: controller.signal })
      .then(async res => {
        const body = await res.json() as DashboardData & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(
            body.error || 'Не удалось загрузить аналитику'
          );
        }

        return body;
      })
      .then(body => {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            data: body,
            error: '',
          });
        }
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            data: null,
            error: err instanceof Error
              ? err.message
              : 'Не удалось загрузить аналитику',
          });
        }
      });

    return () => controller.abort();
  }, [requestUrl, requestKey]);

  const statusLabels: Record<string, string> = {
    approved: t('Подтверждены', 'Расталған'),
    pending: t('Ожидают', 'Күтуде'),
    rejected: t('Требуют исправления', 'Түзету қажет'),
    paid: t('Оплачено тестово', 'Сынақ төлемі'),
    refunded: t('Возвращено тестово', 'Сынақ қайтарымы'),
  };

  const statusLabel = (status: string) =>
    statusLabels[status] || status;

  return (
    <section className="orta-dash">
      <header className="orta-dash-header">
        <div>
          <h1>
            {kind === 'admin'
              ? t('Аналитика ORTA', 'ORTA талдауы')
              : t('Мой дашборд', 'Менің бақылау тақтам')}
          </h1>

          <p>
            {kind === 'admin'
              ? t(
                  'Активность сообщества и текущие показатели.',
                  'Қауымдастық белсенділігі және ағымдағы көрсеткіштер.'
                )
              : t(
                  'Задачи, встречи и твой вклад в сообщество.',
                  'Тапсырмалар, кездесулер және қауымдастыққа үлесің.'
                )}
          </p>
        </div>

        <div className="orta-dash-controls">
          <div className="segmented" aria-label={t('Период', 'Кезең')}>
            {([7, 30, 90] as Period[]).map(days => (
              <button
                key={days}
                type="button"
                aria-pressed={period === days}
                className={period === days ? 'selected' : ''}
                onClick={() => setPeriod(days)}
              >
                {days} {t('дн.', 'күн')}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="button secondary"
            onClick={() => setRefresh(count => count + 1)}
            disabled={loading}
          >
            <RefreshCw size={16} />
            {t('Обновить', 'Жаңарту')}
          </button>
        </div>
      </header>

      {loading && (
        <p role="status" className="muted">
          {t('Загрузка аналитики…', 'Талдау жүктелуде…')}
        </p>
      )}

      <Status error={error} />

      {data?.kind === 'student' && (
        <>
          <div className="orta-dash-metrics">
            <Metric
              label={t('Мои проекты', 'Менің жобаларым')}
              value={data.counts.projects}
            />

            <Metric
              label={t('Открытые задачи', 'Ашық тапсырмалар')}
              value={data.counts.tasks}
            />

            <Metric
              label={t('Новые уведомления', 'Жаңа хабарландырулар')}
              value={data.counts.unread}
            />

            <Metric
              label={t('Всего XP', 'Барлық XP')}
              value={data.counts.xp}
            />
          </div>

          <div className="orta-dash-grid">
            <Series
              title={t('Начислено XP', 'Жиналған XP')}
              dates={data.dates}
              values={data.activity.xp}
            />

            <Series
              title={t('Мои публикации', 'Менің жарияланымдарым')}
              dates={data.dates}
              values={data.activity.posts}
              accent
            />

            <section className="orta-dash-card">
              <h3>
                {t('Мои ближайшие задачи', 'Жақын тапсырмаларым')}
              </h3>

              {data.tasks.length === 0 && (
                <p className="muted">
                  {t(
                    'Назначенных открытых задач нет.',
                    'Тағайындалған ашық тапсырма жоқ.'
                  )}
                </p>
              )}

              {data.tasks.map(task => (
                <button
                  key={task.id}
                  type="button"
                  className="orta-dash-row"
                  onClick={() =>
                    navigateWorkspace('workspace', task.project_id)
                  }
                >
                  <span>
                    <b>{task.title}</b>
                    <small>{task.project_title}</small>
                  </span>

                  <small>
                    {task.due || t('Без срока', 'Мерзімсіз')}
                  </small>
                </button>
              ))}

              <button
                type="button"
                className="text-button"
                onClick={() => navigateWorkspace('teams')}
              >
                {t('Открыть команды', 'Командаларды ашу')}
              </button>
            </section>

            <section className="orta-dash-card">
              <h3>
                {t('Предстоящие встречи', 'Алдағы кездесулер')}
              </h3>

              {data.meetings.length === 0 && (
                <p className="muted">
                  {t('Предстоящих встреч нет.', 'Алдағы кездесу жоқ.')}
                </p>
              )}

              {data.meetings.map(meeting => (
                <div className="orta-dash-row" key={meeting.id}>
                  <b>{meeting.title}</b>

                  <small>
                    {campusDate(
                      meeting.starts,
                      t('ru', 'kk'),
                      { time: true }
                    )}
                  </small>
                </div>
              ))}

              <button
                type="button"
                className="text-button"
                onClick={() => navigateWorkspace('meetings')}
              >
                {t('Открыть встречи', 'Кездесулерді ашу')}
              </button>
            </section>
          </div>
        </>
      )}

      {data?.kind === 'admin' && (
        <>
          <div className="orta-dash-metrics">
            <Metric
              label={t('Подтверждённые студенты', 'Расталған студенттер')}
              value={data.counts.students}
            />

            <Metric
              label={t('Ждут проверки', 'Тексеруді күтуде')}
              value={data.counts.pending}
            />

            <Metric
              label={t('Открытые проекты', 'Ашық жобалар')}
              value={data.counts.projects}
            />

            <Metric
              label={t('Открытые жалобы', 'Ашық шағымдар')}
              value={data.counts.reports}
            />
          </div>

          <div className="orta-dash-grid">
            <Series
              title={t('Новые регистрации', 'Жаңа тіркелімдер')}
              dates={data.dates}
              values={data.activity.registrations}
            />

            <Series
              title={t('Публикации сообщества', 'Қауымдастық жазбалары')}
              dates={data.dates}
              values={data.activity.posts}
              accent
            />

            <Series
              title={t('Запуски ИИ-агентов', 'ЖИ агенттерінің іске қосылуы')}
              dates={data.dates}
              values={data.activity.agents}
            />

            <section className="orta-dash-card">
              <h3>
                {t('Использование Claude агентами', 'Агенттердің Claude пайдалануы')}
              </h3>
              {[
                [t('Запуски', 'Іске қосулар'), data.ai.total],
                [t('Ошибки', 'Қателер'), data.ai.errors],
                [t('Успешные запросы', 'Сәтті сұраныстар'), data.ai.total ? data.ai.successRate + '%' : '—'],
                [t('Среднее время ответа', 'Орташа жауап уақыты'), data.ai.total ? (data.ai.averageDurationMs / 1000).toFixed(1) + ' ' + t('с', 'с') : '—'],
                [t('Вызовы инструментов', 'Құрал шақырулары'), data.ai.toolCalls],
                [t('Входные токены', 'Кіріс токендері'), data.ai.inputTokens],
                [t('Выходные токены', 'Шығыс токендері'), data.ai.outputTokens],
              ].map(([label, value]) => (
                <div key={label} className="orta-dash-row">
                  <span>{label}</span>
                  <b>{value.toLocaleString()}</b>
                </div>
              ))}
            </section>

            <section className="orta-dash-card">
              <h3>{t('Запуски по агентам', 'Агенттер бойынша іске қосулар')}</h3>
              {data.ai.byAgent.length === 0 && (
                <p className="muted">{t('За этот период запусков нет.', 'Бұл кезеңде іске қосулар жоқ.')}</p>
              )}
              {data.ai.byAgent.map(row => (
                <div key={row.agent} className="orta-dash-row">
                  <span>{row.agent === 'campus' ? t('Кампус', 'Кампус') : row.agent === 'projects' ? t('Проекты', 'Жобалар') : t('Учёба', 'Оқу')}</span>
                  <b>{row.total} ({row.errors} {t('ошибок', 'қате')})</b>
                </div>
              ))}
            </section>

            <section className="orta-dash-card">
              <h3>
                {t('Статусы студентов', 'Студент мәртебелері')}
              </h3>

              {data.statuses.length === 0 && (
                <p className="muted">
                  {t('Студентов пока нет.', 'Әзірге студент жоқ.')}
                </p>
              )}

              {data.statuses.map(row => (
                <div key={row.status} className="orta-dash-row">
                  <span>{statusLabel(row.status)}</span>
                  <b>{row.total}</b>
                </div>
              ))}
            </section>

            <section className="orta-dash-card">
              <h3>
                {t(
                  'Тестовые платежи за период',
                  'Кезеңдегі сынақ төлемдері'
                )}
              </h3>

              {data.payments.length === 0 && (
                <p className="muted">
                  {t('Операций за период нет.', 'Бұл кезеңде операция жоқ.')}
                </p>
              )}

              {data.payments.map(row => (
                <div key={row.status} className="orta-dash-row">
                  <span>
                    {statusLabel(row.status)} ({row.total})
                  </span>

                  <b>{row.amount.toLocaleString()} ₸</b>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </section>
  );
}