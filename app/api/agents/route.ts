import { env } from 'cloudflare:workers';
import { AgentService } from '@/lib/server/ai/agent-service';
import type { ClaudeConfig } from '@/lib/server/ai/claude';
import { AuthService } from '@/lib/server/auth';
import { Repository } from '@/lib/server/repository';
import { AppError, assert, sameOrigin } from '@/lib/server/security';

export const dynamic = 'force-dynamic';

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function handle(req: Request) {
  try {
    const repository = new Repository(env.DB!);
    const auth = new AuthService(repository);
    const user = auth.approved(await auth.current(req));
    const service = new AgentService(repository, env as ClaudeConfig);
    if (req.method === 'GET') return json({ configured: service.configured });
    sameOrigin(req);
    const raw = await req.text();
    assert(raw.length <= 6000, 'Запрос слишком большой', 413);
    let body;
    try { body = JSON.parse(raw); } catch { throw new AppError('Неверный JSON'); }
    assert(body && typeof body === 'object' && !Array.isArray(body), 'Неверный запрос');
    await auth.throttle('agents:short:' + user.id, 6, 900000);
    await auth.throttle('agents:daily:' + user.id, 25, 86400000);
    return json(await service.run(user, body));
  } catch (error) {
    if (error instanceof AppError) return json({ error: error.message }, error.status);
    console.error('agents.request.failed', { type: error instanceof Error ? error.name : 'Unknown' });
    return json({ error:'Не удалось выполнить запрос агента' }, 500);
  }
}

export const GET = handle;
export const POST = handle;
