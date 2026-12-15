import { timingSafeEqual } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { AppError } from '../lib/errors.js';
import type { AdminService } from '../services/adminService.js';

export interface InternalRouteDeps {
	adminService: AdminService;
	cronSecret?: string | undefined;
}

function constantTimeEquals(a: string, b: string): boolean {
	const bufA = Buffer.from(a);
	const bufB = Buffer.from(b);
	if (bufA.length !== bufB.length) return false;
	return timingSafeEqual(bufA, bufB);
}

function resolvePublicBaseUrl(requestUrl: string): string {
	try {
		return new URL(requestUrl).origin;
	} catch {
		return 'https://be-eureka2100.vercel.app';
	}
}

export function createInternalRouter(deps: InternalRouteDeps): Hono {
	const router = new Hono();

	async function handleDispatch(c: Context) {
		const expected = deps.cronSecret?.trim();
		if (!expected) {
			throw new AppError(503, 'CRON_NOT_CONFIGURED', 'CRON_SECRET non configurato sul server');
		}
		const authHeader = c.req.header('authorization') ?? '';
		const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
		if (!token || !constantTimeEquals(token, expected)) {
			throw new AppError(401, 'UNAUTHORIZED', 'Token cron non valido');
		}

		const result = await deps.adminService.dispatchDueCampaigns(resolvePublicBaseUrl(c.req.url));
		c.header('Cache-Control', 'no-store');
		return c.json({ ok: true, ...result });
	}

	router.get('/dispatch-campaigns', handleDispatch);
	router.post('/dispatch-campaigns', handleDispatch);

	return router;
}
