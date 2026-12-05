import { z, ZodError } from 'zod';
import { AuthService } from './auth';
import { CommunityService } from './community';
import { mediaIds } from './media';
import type { DataRepository, Row } from './repository';
import { AppError, assert, sameOrigin } from './security';
import { project } from './validation';

const projectInput = project.extend({
  capacity: z.number().int().min(2).max(20),
  github_url: z.string().max(500).optional(),
  demo_url: z.string().max(500).optional(),
  media: z.array(z.string().uuid()).max(4).optional(),
}).strict();

const fields = 'p.id,p.owner_id,p.title,p.description,p.category,p.skills,p.capacity,p.deadline,p.status,p.created_at,p.github_url,p.demo_url,p.media';
const visibility = "(p.status<>'hidden' OR p.owner_id=? OR ?=1)";
const maxBody = 16 * 1024;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...headers, ...extra } });
}

function projectDto(row: Row) {
  return { ...row, media: mediaIds(row.media) };
}

function accessParams(user: Row) {
  return [user.id, user.role === 'admin' ? 1 : 0];
}

function integerParam(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  const number = Number(value);
  assert(/^\d+$/.test(value) && Number.isSafeInteger(number) && number >= 1 && number <= max, 'Некорректные параметры пагинации');
  return number;
}

async function readBody(req: Request) {
  assert(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json',
    'Требуется Content-Type: application/json', 415);
  const length = Number(req.headers.get('content-length') ?? 0);
  assert(Number.isSafeInteger(length) && length >= 0 && length <= maxBody, 'Запрос слишком большой', 413);
  const reader = req.body?.getReader();
  assert(reader, 'Требуется JSON');
  let size = 0;
  let raw = '';
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBody) {
        await reader.cancel();
        throw new AppError('Запрос слишком большой', 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  let value: unknown;
  try { value = JSON.parse(raw); }
  catch { throw new AppError('Неверный JSON'); }
  return projectInput.parse(value);
}

async function findProject(repository: DataRepository, user: Row, id: string) {
  assert(/^[A-Za-z0-9_-]{1,80}$/.test(id), 'Некорректный идентификатор проекта');
  const row = await repository.one(`SELECT ${fields} FROM projects p WHERE p.id=? AND ${visibility}`, [id, ...accessParams(user)]);
  assert(row, 'Проект не найден', 404);
  return row;
}

function editable(user: Row, row: Row) {
  assert(user.role === 'admin' || row.owner_id === user.id, 'Доступ только владельцу проекта или администратору', 403);
}

/** REST transport. All project mutations reuse application business rules and transactional writes. */
export async function handleProjectRequest(req: Request, repository: DataRepository, id?: string) {
  try {
    const auth = new AuthService(repository);
    const user = auth.approved(await auth.current(req));
    const community = new CommunityService(repository);

    if (req.method === 'GET') {
      if (id !== undefined) {
        return json({ project: projectDto(await findProject(repository, user, id)) });
      }
      const query = new URL(req.url).searchParams;
      const page = integerParam(query.get('page'), 1, 10000);
      const limit = integerParam(query.get('limit'), 20, 100);
      const access = accessParams(user);
      const [items, counts] = await repository.readBatch([
        {
          sql: `SELECT ${fields} FROM projects p WHERE ${visibility} ORDER BY p.created_at DESC,p.id DESC LIMIT ? OFFSET ?`,
          params: [...access, limit, (page - 1) * limit],
        },
        { sql: `SELECT count(*) total FROM projects p WHERE ${visibility}`, params: access },
      ]);
      return json({ items: items.map(projectDto), page, limit, total: Number(counts[0]?.total ?? 0) });
    }

    sameOrigin(req);
    if (req.method === 'POST' && id === undefined) {
      await auth.throttle('rest:projects:' + user.id, 40, 60000);
      const body = await readBody(req);
      const result = await community.saveProject(user, body);
      const created = await findProject(repository, user, result.id);
      return json({ project: projectDto(created) }, 201, { Location: '/api/v1/projects/' + encodeURIComponent(result.id) });
    }

    if (id !== undefined && (req.method === 'PUT' || req.method === 'DELETE')) {
      await auth.throttle('rest:projects:' + user.id, 40, 60000);
      const current = await findProject(repository, user, id);
      editable(user, current);
      if (req.method === 'DELETE') {
        await community.deleteProject(user, { id });
        return new Response(null, { status: 204, headers });
      }
      const body = await readBody(req);
      await community.saveProject(user, {
        ...body, id,
        github_url: body.github_url ?? current.github_url,
        demo_url: body.demo_url ?? current.demo_url,
        media: body.media ?? mediaIds(current.media),
      });
      return json({ project: projectDto(await findProject(repository, user, id)) });
    }

    return json({ error: 'Метод не поддерживается' }, 405,
      { Allow: id === undefined ? 'GET, POST' : 'GET, PUT, DELETE' });
  } catch (error) {
    if (error instanceof ZodError) return json({ error: 'Проверь поля проекта' }, 400);
    if (error instanceof AppError) return json({ error: error.message }, error.status);
    console.error('rest.projects.failed', { type: error instanceof Error ? error.name : 'Unknown' });
    return json({ error: 'Не удалось выполнить запрос' }, 500);
  }
}
