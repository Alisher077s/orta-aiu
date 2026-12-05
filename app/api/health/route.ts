import { env } from 'cloudflare:workers';
import { Repository } from '@/lib/server/repository';

export const dynamic = 'force-dynamic';

/** Public readiness probe: no account data, configuration values or error details. */
export async function GET() {
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  try {
    const repository = new Repository(env.DB!);
    await Promise.all([
      repository.one('SELECT 1 FROM users LIMIT 1'),
      repository.one('SELECT 1 FROM ai_runs LIMIT 1'),
    ]);
    return Response.json({ status: 'ok', database: 'ready' }, { headers });
  } catch {
    return Response.json(
      { status: 'unavailable', database: 'unavailable' },
      { status: 503, headers },
    );
  }
}
