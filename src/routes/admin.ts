import { Hono, type MiddlewareHandler } from 'hono';
import { formatMarketingContactsCsv } from '../lib/csv.js';
import { AppError } from '../lib/errors.js';
import type { UserService } from '../services/userService.js';

export interface AdminRouteDeps {
	userService: UserService;
	requireAdmin: MiddlewareHandler;
}

export function createAdminRouter(deps: AdminRouteDeps): Hono {
	const router = new Hono();

	router.get('/marketing-contacts', deps.requireAdmin, async (c) => {
		const format = (c.req.query('format') ?? 'json').toLowerCase();
		if (format !== 'json' && format !== 'csv') {
			throw new AppError(400, 'VALIDATION_ERROR', 'Formato non valido: usa "json" o "csv"');
		}

		const onlyVerified = c.req.query('includeUnverified') !== 'true';
		const contacts = await deps.userService.listMarketingContacts({ onlyVerified });

		c.header('Cache-Control', 'no-store');

		if (format === 'csv') {
			c.header('Content-Type', 'text/csv; charset=utf-8');
			c.header('Content-Disposition', 'attachment; filename="eureka2100-marketing-contacts.csv"');
			return c.body(formatMarketingContactsCsv(contacts), 200);
		}

		return c.json({
			total: contacts.length,
			onlyVerified,
			generatedAt: new Date().toISOString(),
			contacts
		});
	});

	return router;
}
