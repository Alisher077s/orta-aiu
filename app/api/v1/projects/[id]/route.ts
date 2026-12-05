import { env } from 'cloudflare:workers';
import { Repository } from '@/lib/server/repository';
import { handleProjectRequest } from '@/lib/server/rest-projects';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

async function handle(req: Request, context: Context) {
  const { id } = await context.params;
  return handleProjectRequest(req, new Repository(env.DB!), id);
}

export const GET = handle;
export const PUT = handle;
export const DELETE = handle;
