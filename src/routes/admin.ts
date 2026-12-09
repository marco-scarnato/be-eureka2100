import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { USER_ROLES, type UserRole } from '../db/schema.js';
import { formatMarketingContactsCsv } from '../lib/csv.js';
import { AppError } from '../lib/errors.js';
import { nicknameSchema, parseJsonBody } from '../lib/validation.js';
import { getRequiredAdminActor, type AuthMiddlewareEnv } from '../middleware/auth.js';
import type { AdminService } from '../services/adminService.js';
import type { UserService } from '../services/userService.js';

export interface AdminRouteDeps {
	userService: UserService;
	adminService: AdminService;
	requireAdmin: MiddlewareHandler<AuthMiddlewareEnv>;
	requireSuperAdmin: MiddlewareHandler<AuthMiddlewareEnv>;
}

const adminActionSchema = z.discriminatedUnion('mode', [
	z.object({
		mode: z.literal('create'),
		email: z.string().trim().email('Email non valida'),
		password: z.string().min(8, 'La password deve avere almeno 8 caratteri'),
		nickname: nicknameSchema,
		role: z.enum(['admin', 'super_admin']).default('admin')
	}),
	z.object({
		mode: z.literal('promote'),
		email: z.string().trim().email('Email non valida'),
		role: z.enum(['admin', 'super_admin']).default('admin')
	})
]);

const updateRoleSchema = z.object({
	role: z.enum(USER_ROLES)
});

const createCampaignSchema = z.object({
	subject: z.string().trim().min(2, 'Oggetto obbligatorio').max(180),
	previewText: z.string().trim().max(240).optional(),
	bodyHtml: z.string().trim().min(5, 'Corpo HTML obbligatorio').max(50_000),
	bodyText: z.string().trim().min(5, 'Corpo testo obbligatorio').max(50_000),
	audienceFilter: z.string().trim().min(1).default('all_verified_opt_in')
});

const sendTestCampaignSchema = z.object({
	testEmail: z.string().trim().email('Email di test non valida')
});

function resolvePublicBaseUrl(requestUrl: string): string {
	try {
		return new URL(requestUrl).origin;
	} catch {
		return 'https://be-eureka2100.vercel.app';
	}
}

export function createAdminRouter(deps: AdminRouteDeps): Hono<AuthMiddlewareEnv> {
	const router = new Hono<AuthMiddlewareEnv>();

	router.get('/me', deps.requireAdmin, (c) => {
		const admin = getRequiredAdminActor(c);
		c.header('Cache-Control', 'no-store');
		return c.json({ admin });
	});

	router.get('/analytics/overview', deps.requireAdmin, async (c) => {
		const overview = await deps.adminService.getAnalyticsOverview();
		c.header('Cache-Control', 'no-store');
		return c.json(overview);
	});

	router.get('/users', deps.requireAdmin, async (c) => {
		const search = c.req.query('search')?.trim();
		const roleParam = c.req.query('role')?.trim();
		const verifiedParam = c.req.query('emailVerified');
		const marketingParam = c.req.query('marketingOptIn');
		const page = Math.max(1, Number.parseInt(c.req.query('page') ?? '1', 10) || 1);
		const pageSize = Math.min(
			100,
			Math.max(1, Number.parseInt(c.req.query('pageSize') ?? '25', 10) || 25)
		);

		const role: UserRole | undefined =
			roleParam === 'user' || roleParam === 'admin' || roleParam === 'super_admin'
				? roleParam
				: undefined;

		const result = await deps.adminService.listUsers({
			page,
			pageSize,
			...(search ? { search } : {}),
			...(role !== undefined ? { role } : {}),
			...(verifiedParam === 'true' || verifiedParam === 'false'
				? { emailVerified: verifiedParam === 'true' }
				: {}),
			...(marketingParam === 'true' || marketingParam === 'false'
				? { marketingOptIn: marketingParam === 'true' }
				: {})
		});
		c.header('Cache-Control', 'no-store');
		return c.json({
			page,
			pageSize,
			total: result.total,
			users: result.users
		});
	});

	router.get('/users/:id', deps.requireAdmin, async (c) => {
		const detail = await deps.adminService.getUserDetail(c.req.param('id'));
		c.header('Cache-Control', 'no-store');
		return c.json(detail);
	});

	router.delete('/users/:id', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		await deps.adminService.deleteUser(actor, c.req.param('id'));
		return c.json({ deleted: true });
	});

	router.delete('/scores/:entryId', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		await deps.adminService.deleteScore(actor, c.req.param('entryId'));
		return c.json({ deleted: true });
	});

	router.get('/admins', deps.requireAdmin, async (c) => {
		const admins = await deps.adminService.listAdmins();
		c.header('Cache-Control', 'no-store');
		return c.json({ admins });
	});

	router.post('/admins', deps.requireSuperAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, adminActionSchema);
		const admin = await deps.adminService.createOrPromoteAdmin(actor, payload);
		return c.json({ admin }, payload.mode === 'create' ? 201 : 200);
	});

	router.patch('/admins/:id/role', deps.requireSuperAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, updateRoleSchema);
		const admin = await deps.adminService.updateAdminRole(actor, c.req.param('id'), payload.role);
		return c.json({ admin });
	});

	router.get('/audit-logs', deps.requireAdmin, async (c) => {
		const limit = Math.min(
			200,
			Math.max(1, Number.parseInt(c.req.query('limit') ?? '50', 10) || 50)
		);
		const logs = await deps.adminService.listAuditLogs(limit);
		c.header('Cache-Control', 'no-store');
		return c.json({ logs });
	});

	router.get('/campaigns', deps.requireAdmin, async (c) => {
		const campaigns = await deps.adminService.listCampaigns();
		c.header('Cache-Control', 'no-store');
		return c.json({ campaigns });
	});

	router.post('/campaigns', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, createCampaignSchema);
		const campaign = await deps.adminService.createCampaign(actor, {
			subject: payload.subject,
			bodyHtml: payload.bodyHtml,
			bodyText: payload.bodyText,
			audienceFilter: payload.audienceFilter,
			...(payload.previewText !== undefined ? { previewText: payload.previewText } : {})
		});
		return c.json({ campaign }, 201);
	});

	router.post('/campaigns/:id/test', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, sendTestCampaignSchema);
		const result = await deps.adminService.sendTestCampaign(
			actor,
			c.req.param('id'),
			payload.testEmail,
			resolvePublicBaseUrl(c.req.url)
		);
		return c.json(result);
	});

	router.post('/campaigns/:id/send', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const outcome = await deps.adminService.sendCampaign(
			actor,
			c.req.param('id'),
			resolvePublicBaseUrl(c.req.url)
		);
		return c.json(outcome);
	});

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
