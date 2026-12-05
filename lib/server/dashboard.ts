import { type DataRepository, type Row } from './repository';
import { assert } from './security';

export function dashboardPeriod(value: string | null): number {
  if (value === null) return 30;

  const period = Number(value);

  assert(
    [7, 30, 90].includes(period),
    'Выбери 7, 30 или 90 дней'
  );

  return period;
}

function daysInPeriod(period: number, now: Date) {
  const end = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );

  const day = 86400000;

  const days = Array.from({ length: period }, (_, index) =>
    new Date(end - (period - 1 - index) * day)
      .toISOString()
      .slice(0, 10)
  );

  return {
    days,
    from: days[0],
    to: new Date(end + day).toISOString().slice(0, 10),
  };
}

function number(row: Row | null, key: string) {
  return Number(row?.[key] ?? 0);
}

function series(
  days: string[],
  records: Row[],
  field = 'total'
) {
  const byDay = new Map(
    records.map(row => [row.day, number(row, field)])
  );

  return days.map(day => byDay.get(day) ?? 0);
}

export class DashboardService {
  constructor(private r: DataRepository) {}

  async student(user: Row, period: number, now = new Date()) {
    assert(
      user.status === 'approved' && !user.suspended,
      'Требуется подтверждённый аккаунт',
      403
    );

    const { days, from, to } = daysInPeriod(period, now);

    const [countRows, xp, posts, tasks, meetings] =
      await this.r.readBatch([
        {
          sql: `SELECT
            (SELECT count(*) FROM members m
             JOIN projects p ON p.id=m.project_id
             WHERE m.user_id=? AND p.status!='hidden') AS projects,

            (SELECT count(*) FROM project_tasks t
             JOIN members m ON m.project_id=t.project_id
             JOIN projects p ON p.id=t.project_id
             WHERE t.assignee_id=? AND m.user_id=?
             AND p.status!='hidden' AND t.status!='done') AS tasks,

            (SELECT count(*) FROM notifications
             WHERE user_id=? AND read=0) AS unread,

            (SELECT coalesce(sum(points),0)
             FROM experience WHERE user_id=?) AS xp`,
          params: [user.id, user.id, user.id, user.id, user.id],
        },

        {
          sql: `SELECT date(created_at) day, sum(points) total
           FROM experience
           WHERE user_id=? AND created_at>=? AND created_at<?
           GROUP BY day`,
          params: [user.id, from, to],
        },

        {
          sql: `SELECT date(created_at) day, count(*) total
           FROM posts
           WHERE author_id=? AND created_at>=? AND created_at<?
           GROUP BY day`,
          params: [user.id, from, to],
        },

        {
          sql: `SELECT t.id,t.title,t.status,t.due,t.project_id,
                  p.title project_title
           FROM project_tasks t
           JOIN members m ON m.project_id=t.project_id
           JOIN projects p ON p.id=t.project_id
           WHERE t.assignee_id=? AND m.user_id=?
           AND p.status!='hidden' AND t.status!='done'
           ORDER BY t.due IS NULL,t.due,t.created_at
           LIMIT 8`,
          params: [user.id, user.id],
        },

        {
          sql: `SELECT m.id,o.title,m.starts,m.status
           FROM meetings m
           JOIN offers o ON o.id=m.offer_id
           WHERE (m.host_id=? OR m.guest_id=?)
           AND m.status IN ('pending','confirmed')
           AND m.starts>=?
           ORDER BY m.starts
           LIMIT 5`,
          params: [user.id, user.id, now.toISOString()],
        },
      ]);
    const counts = countRows[0] ?? null;

    return {
      kind: 'student',
      period,
      dates: days,
      counts: {
        projects: number(counts, 'projects'),
        tasks: number(counts, 'tasks'),
        unread: number(counts, 'unread'),
        xp: number(counts, 'xp'),
      },
      activity: {
        xp: series(days, xp),
        posts: series(days, posts),
      },
      tasks,
      meetings,
    };
  }

  async admin(user: Row, period: number, now = new Date()) {
    assert(
      user.role === 'admin' &&
      user.status === 'approved' &&
      !user.suspended,
      'Доступ только для администратора',
      403
    );

    const { days, from, to } = daysInPeriod(period, now);

    const [countRows, registrations, posts, statuses, payments, aiRuns, usageRows, aiAgents] =
      await this.r.readBatch([
        {
          sql: `SELECT
            (SELECT count(*) FROM users
             WHERE role='student' AND status='approved'
             AND suspended=0) AS students,

            (SELECT count(*) FROM users
             WHERE role='student' AND status='pending'
             AND suspended=0) AS pending,

            (SELECT count(*) FROM projects
             WHERE status='open') AS projects,

            (SELECT count(*) FROM reports
             WHERE status='open') AS reports`,
        },

        {
          sql: `SELECT date(created_at) day,count(*) total
           FROM users
           WHERE role='student'
           AND created_at>=? AND created_at<?
           GROUP BY day`,
          params: [from, to],
        },

        {
          sql: `SELECT date(created_at) day,count(*) total
           FROM posts
           WHERE created_at>=? AND created_at<?
           GROUP BY day`,
          params: [from, to],
        },

        {
          sql: `SELECT status,count(*) total
           FROM users
           WHERE role='student' AND suspended=0
           GROUP BY status`,
        },

        {
          sql: `SELECT status,count(*) total,
                  coalesce(sum(amount),0) amount
           FROM payments
           WHERE mode='sandbox'
           AND created_at>=? AND created_at<?
           GROUP BY status`,
          params: [from, to],
        },

        {
          sql: `SELECT date(created_at) day, count(*) total
           FROM ai_runs
           WHERE created_at>=? AND created_at<?
           GROUP BY day`,
          params: [from, to],
        },

        {
          sql: `SELECT count(*) total,
                  coalesce(sum(CASE WHEN status='error' THEN 1 ELSE 0 END),0) errors,
                  coalesce(sum(input_tokens),0) input_tokens,
                  coalesce(sum(output_tokens),0) output_tokens,
                  coalesce(sum(tool_calls),0) tool_calls,
                  coalesce(round(avg(duration_ms)),0) avg_duration_ms
           FROM ai_runs
           WHERE created_at>=? AND created_at<?`,
          params: [from, to],
        },

        {
          sql: `SELECT agent, count(*) total,
                  coalesce(sum(CASE WHEN status='error' THEN 1 ELSE 0 END),0) errors
           FROM ai_runs
           WHERE created_at>=? AND created_at<?
           GROUP BY agent ORDER BY agent`,
          params: [from, to],
        },
      ]);
    const counts = countRows[0] ?? null;
    const aiUsage = usageRows[0] ?? null;

    const total = number(aiUsage, 'total');
    const errors = number(aiUsage, 'errors');

    return {
      kind: 'admin',
      period,
      dates: days,
      counts: {
        students: number(counts, 'students'),
        pending: number(counts, 'pending'),
        projects: number(counts, 'projects'),
        reports: number(counts, 'reports'),
      },
      activity: {
        registrations: series(days, registrations),
        posts: series(days, posts),
        agents: series(days, aiRuns),
      },
      ai: {
        total,
        errors,
        inputTokens: number(aiUsage, 'input_tokens'),
        outputTokens: number(aiUsage, 'output_tokens'),
        toolCalls: number(aiUsage, 'tool_calls'),
        averageDurationMs: number(aiUsage, 'avg_duration_ms'),
        successRate: total ? Math.round((total-errors)/total*100) : 0,
        byAgent: aiAgents.map(row => ({
          agent: String(row.agent),
          total: number(row, 'total'),
          errors: number(row, 'errors'),
        })),
      },
      statuses,
      payments,
    };
  }
}