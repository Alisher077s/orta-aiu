import { env } from 'cloudflare:workers';
import { AuthService } from '@/lib/server/auth';
import {
  DashboardService,
  dashboardPeriod,
} from '@/lib/server/dashboard';
import { Repository } from '@/lib/server/repository';
import { AppError, assert } from '@/lib/server/security';

export const dynamic = 'force-dynamic';

function json(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET(req: Request) {
  try {
    const repository = new Repository(env.DB!);
    const auth = new AuthService(repository);

    const user = auth.approved(
      await auth.current(req)
    );

    const params = new URL(req.url).searchParams;
    const kind = params.get('kind') ?? 'student';

    assert(
      kind === 'student' || kind === 'admin',
      'Неизвестный дашборд',
      404
    );

    const period = dashboardPeriod(
      params.get('period')
    );

    const service = new DashboardService(repository);

    if (kind === 'admin') {
      auth.require(user, true);

      return json(
        await service.admin(user, period)
      );
    }

    return json(
      await service.student(user, period)
    );

  } catch (error) {
    if (error instanceof AppError) {
      return json(
        { error: error.message },
        error.status
      );
    }

    console.error('dashboard.request.failed', {
      type: error instanceof Error
        ? error.name
        : 'Unknown',
    });

    return json(
      { error: 'Не удалось загрузить аналитику' },
      500
    );
  }
}