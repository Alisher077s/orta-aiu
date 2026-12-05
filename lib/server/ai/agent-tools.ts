import { z } from 'zod';
import { type DataRepository, type Row } from '../repository';
import type { ClaudeTool } from './claude';

export type AgentId = 'campus' | 'projects' | 'study';
export type AgentSource = { id: string; title: string; url: string };
type ToolOutput = { records: Row[]; sources: AgentSource[] };
type Tool = { schema: ClaudeTool; run: (input: unknown) => Promise<ToolOutput> };

const querySchema = z.object({ query: z.string().trim().min(2).max(120) }).strict();
const emptySchema = z.object({}).strict();
const queryInput = {
  type: 'object', properties: { query: { type: 'string', minLength: 2, maxLength: 120 } },
  required: ['query'], additionalProperties: false,
};
const emptyInput = { type: 'object', properties: {}, additionalProperties: false };

function ranked(rows: Row[], query: string, fields: string[]) {
  const words = query.normalize('NFKC').toLocaleLowerCase('ru').split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= 2);
  return rows.map(row => {
    const text = fields.map(field => String(row[field] ?? '')).join(' ').normalize('NFKC').toLocaleLowerCase('ru');
    return { row, score: words.filter(word => text.includes(word)).length };
  }).filter(item => item.score > 0).sort((a,b) => b.score - a.score).slice(0,5).map(item => item.row);
}

function boardUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.href;
  } catch { /* The local board is the source when no external URL exists. */ }
  return '/#board';
}

export function agentTools(agent: AgentId, repository: DataRepository, user: Row): Tool[] {
  if (agent === 'campus') return [{
    schema: { name: 'search_campus', description: 'Search published ORTA campus materials by keyword. Returns matching source titles and URLs.', input_schema: queryInput },
    async run(input) {
      const { query } = querySchema.parse(input);
      const rows = await repository.all("SELECT id,title,body,title_kk,body_kk,kind,starts,source_url FROM board WHERE status='published' ORDER BY pinned DESC,created_at DESC LIMIT 300");
      const matches = ranked(rows, query, ['title','body','title_kk','body_kk']);
      return {
        records: matches.map(row => ({ title: row.title, title_kk: row.title_kk, body: row.body.slice(0,650), body_kk: String(row.body_kk || '').slice(0,650), kind: row.kind, starts: row.starts, url: boardUrl(row.source_url) })),
        sources: matches.map(row => ({ id: row.id, title: row.title, url: boardUrl(row.source_url) })),
      };
    },
  }];
  if (agent === 'projects') return [{
    schema: { name: 'search_projects', description: 'Search published open ORTA projects accepting participants by keywords or skills.', input_schema: queryInput },
    async run(input) {
      const { query } = querySchema.parse(input);
      const rows = await repository.all(`SELECT p.id,p.title,p.description,p.category,p.skills,p.deadline
        FROM projects p JOIN users u ON u.id=p.owner_id
        WHERE p.status='open' AND p.deadline>=date('now') AND u.status='approved' AND u.suspended=0
        AND (SELECT count(*) FROM members WHERE project_id=p.id)<p.capacity
        ORDER BY p.deadline LIMIT 300`);
      const matches = ranked(rows, query, ['title','description','category','skills']);
      return {
        records: matches.map(row => ({ title: row.title, description: row.description.slice(0,650), category: row.category, skills: row.skills, deadline: row.deadline })),
        sources: matches.map(row => ({ id: row.id, title: row.title, url: '/#projects' })),
      };
    },
  }];
  return [
    {
      schema: { name: 'my_tasks', description: 'Read open tasks assigned to the requesting student. Requires the student’s opt-in.', input_schema: emptyInput },
      async run(input) {
        emptySchema.parse(input);
        const rows = await repository.all(`SELECT t.id,t.title,t.status,t.due,p.title project_title
          FROM project_tasks t JOIN members m ON m.project_id=t.project_id JOIN projects p ON p.id=t.project_id
          WHERE t.assignee_id=? AND m.user_id=? AND p.status!='hidden' AND t.status!='done'
          ORDER BY t.due IS NULL,t.due LIMIT 10`, [user.id,user.id]);
        return {
          records: rows.map(row => ({ title: row.title, project_title: row.project_title, status: row.status, due: row.due })),
          sources: rows.map(row => ({ id: 'task:'+row.id, title: row.title, url: '/#dashboard' })),
        };
      },
    },
    {
      schema: { name: 'my_meetings', description: 'Read upcoming meetings of the requesting student. Requires the student’s opt-in.', input_schema: emptyInput },
      async run(input) {
        emptySchema.parse(input);
        const rows = await repository.all(`SELECT m.id,o.title,m.starts,m.status FROM meetings m JOIN offers o ON o.id=m.offer_id
          WHERE (m.host_id=? OR m.guest_id=?) AND m.status IN ('pending','confirmed') AND m.starts>=?
          ORDER BY m.starts LIMIT 10`, [user.id,user.id,new Date().toISOString()]);
        return {
          records: rows.map(row => ({ title: row.title, starts: row.starts, status: row.status })),
          sources: rows.map(row => ({ id: 'meeting:'+row.id, title: row.title, url: '/#meetings' })),
        };
      },
    },
  ];
}
