import { env } from 'cloudflare:workers';
import { Repository } from '@/lib/server/repository';
import { handleProjectRequest } from '@/lib/server/rest-projects';

export const dynamic = 'force-dynamic';

function handle(req: Request) {
  return handleProjectRequest(req, new Repository(env.DB!));
}

export const GET = handle;
export const POST = handle;
