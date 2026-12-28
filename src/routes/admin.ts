import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { USER_ROLES, type UserRole } from '../db/schema.js';
import { formatMarketingContactsCsv } from '../lib/csv.js';
import { AppError } from '../lib/errors.js';
import {
	ACHIEVEMENT_CATEGORIES,
	ACHIEVEMENT_RULE_TYPES,
	ACHIEVEMENT_TIERS
} from '../lib/gamificationRules.js';
import { nicknameSchema, parseJsonBody } from '../lib/validation.js';
import { getRequiredAdminActor, type AuthMiddlewareEnv } from '../middleware/auth.js';
import type { AdminService } from '../services/adminService.js';
import {
	gameContentService as defaultGameContentService,
	type GameContentService
} from '../services/gameContentService.js';
import {
	gamificationService as defaultGamificationService,
	type GamificationService
} from '../services/gamificationService.js';
import type { UserService } from '../services/userService.js';

export interface AdminRouteDeps {
	userService: UserService;
	adminService: AdminService;
	gameContentService?: GameContentService;
	gamificationService?: GamificationService;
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

const createEmailTemplateSchema = z.object({
	name: z.string().trim().min(2, 'Nome template obbligatorio').max(120),
	filename: z.string().trim().min(1).max(160).default('template.html'),
	description: z.string().trim().max(400).optional(),
	defaultSubject: z.string().trim().min(2, 'Oggetto predefinito obbligatorio').max(180),
	defaultPreviewText: z.string().trim().max(240).optional(),
	htmlContent: z.string().trim().min(10, 'Contenuto HTML obbligatorio').max(250_000)
});

const updateEmailTemplateSchema = z.object({
	name: z.string().trim().min(2).max(120).optional(),
	filename: z.string().trim().min(1).max(160).optional(),
	description: z.string().trim().max(400).nullable().optional(),
	defaultSubject: z.string().trim().min(2).max(180).optional(),
	defaultPreviewText: z.string().trim().max(240).nullable().optional(),
	htmlContent: z.string().trim().min(10).max(250_000).optional()
});

const previewEmailTemplateSchema = z
	.object({
		nickname: z.string().trim().max(40).optional(),
		name: z.string().trim().max(60).optional(),
		email: z.string().trim().email().optional()
	})
	.optional();

const createCampaignSchema = z
	.object({
		templateId: z.string().trim().uuid('Template ID non valido').optional().nullable(),
		subject: z.string().trim().min(2, 'Oggetto obbligatorio').max(180).optional(),
		previewText: z.string().trim().max(240).optional().nullable(),
		bodyHtml: z.string().trim().min(5, 'Corpo HTML obbligatorio').max(250_000).optional(),
		bodyText: z.string().trim().min(2, 'Corpo testo obbligatorio').max(250_000).optional(),
		audienceFilter: z.string().trim().min(1).default('all_verified_opt_in'),
		scheduledAt: z.string().datetime({ offset: true }).optional().nullable()
	})
	.refine((data) => Boolean(data.templateId || (data.subject && data.bodyHtml && data.bodyText)), {
		message: 'Specifica un template HTML oppure compila oggetto, corpo HTML e testo'
	});

const sendTestCampaignSchema = z.object({
	testEmail: z.string().trim().email('Email di test non valida')
});

const toggleContentActiveSchema = z.object({
	isActive: z.boolean(),
	gameId: z.string().trim().min(1).optional()
});

const createAchievementSchema = z.object({
	slug: z
		.string()
		.trim()
		.min(2)
		.max(80)
		.regex(/^[a-z0-9-]+$/, 'Lo slug può contenere solo lettere minuscole, numeri e trattini'),
	category: z.enum(ACHIEVEMENT_CATEGORIES),
	tier: z.enum(ACHIEVEMENT_TIERS).default('bronze'),
	points: z.number().int().min(0).max(5000).default(10),
	gameId: z.string().trim().min(1).nullable().default(null),
	mode: z.string().trim().min(1).nullable().default(null),
	ruleType: z.enum(ACHIEVEMENT_RULE_TYPES),
	threshold: z.number().finite().min(1).default(1),
	titleIt: z.string().trim().min(2).max(120),
	titleEn: z.string().trim().min(2).max(120),
	descriptionIt: z.string().trim().min(2).max(400),
	descriptionEn: z.string().trim().min(2).max(400),
	iconKey: z.string().trim().min(1).max(40).default('trophy'),
	rewardAvatarId: z.string().trim().min(1).max(64).nullable().default(null),
	isSecret: z.boolean().default(false),
	isActive: z.boolean().default(true),
	sortOrder: z.number().int().min(0).max(100_000).default(100)
});

const updateAchievementSchema = z.object({
	category: z.enum(ACHIEVEMENT_CATEGORIES).optional(),
	tier: z.enum(ACHIEVEMENT_TIERS).optional(),
	points: z.number().int().min(0).max(5000).optional(),
	gameId: z.string().trim().min(1).nullable().optional(),
	mode: z.string().trim().min(1).nullable().optional(),
	ruleType: z.enum(ACHIEVEMENT_RULE_TYPES).optional(),
	threshold: z.number().finite().min(1).optional(),
	titleIt: z.string().trim().min(2).max(120).optional(),
	titleEn: z.string().trim().min(2).max(120).optional(),
	descriptionIt: z.string().trim().min(2).max(400).optional(),
	descriptionEn: z.string().trim().min(2).max(400).optional(),
	iconKey: z.string().trim().min(1).max(40).optional(),
	rewardAvatarId: z.string().trim().min(1).max(64).nullable().optional(),
	isSecret: z.boolean().optional(),
	isActive: z.boolean().optional(),
	sortOrder: z.number().int().min(0).max(100_000).optional()
});

const updateAvatarSchema = z.object({
	nameIt: z.string().trim().min(2).max(80).optional(),
	nameEn: z.string().trim().min(2).max(80).optional(),
	stereotypeIt: z.string().trim().min(2).max(200).optional(),
	stereotypeEn: z.string().trim().min(2).max(200).optional(),
	accentColor: z
		.string()
		.trim()
		.regex(/^#[0-9a-fA-F]{6}$/, 'Colore esadecimale non valido')
		.optional(),
	unlockAchievementSlug: z.string().trim().min(1).max(80).nullable().optional(),
	isActive: z.boolean().optional(),
	sortOrder: z.number().int().min(0).max(100_000).optional()
});

const grantAchievementSchema = z.object({
	achievementId: z.string().trim().uuid('ID trofeo non valido')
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

	const gamificationSvc = deps.gamificationService ?? defaultGamificationService;

	router.get('/users/:id', deps.requireAdmin, async (c) => {
		const userId = c.req.param('id');
		const detail = await deps.adminService.getUserDetail(userId);
		let gamification: {
			streaks: unknown;
			unlockedAchievements: unknown[];
		} | null;
		try {
			gamification = await gamificationSvc.getAdminUserGamification(userId);
		} catch {
			gamification = null;
		}
		c.header('Cache-Control', 'no-store');
		return c.json({
			...detail,
			...(gamification ? { gamification } : {})
		});
	});

	router.post('/users/:id/achievements', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, grantAchievementSchema);
		await gamificationSvc.grantAchievementToUser(actor, c.req.param('id'), payload.achievementId);
		return c.json({ granted: true }, 201);
	});

	router.delete('/users/:id/achievements/:achievementId', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		await gamificationSvc.revokeAchievementFromUser(
			actor,
			c.req.param('id'),
			c.req.param('achievementId')
		);
		return c.json({ revoked: true });
	});

	router.post('/users/:id/streaks/reset', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const streaks = await gamificationSvc.resetUserStreaks(actor, c.req.param('id'));
		return c.json({ streaks });
	});

	// --- Gamification Management ---
	router.get('/gamification/overview', deps.requireAdmin, async (c) => {
		const overview = await gamificationSvc.getAdminOverview();
		c.header('Cache-Control', 'no-store');
		return c.json(overview);
	});

	router.get('/gamification/achievements', deps.requireAdmin, async (c) => {
		const achievements = await gamificationSvc.listAdminAchievements();
		c.header('Cache-Control', 'no-store');
		return c.json({ achievements });
	});

	router.post('/gamification/achievements', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, createAchievementSchema);
		const achievement = await gamificationSvc.createAchievement(actor, payload);
		return c.json({ achievement }, 201);
	});

	router.patch('/gamification/achievements/:id', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, updateAchievementSchema);
		const patch = Object.fromEntries(
			Object.entries(payload).filter(([, value]) => value !== undefined)
		);
		const achievement = await gamificationSvc.updateAchievement(actor, c.req.param('id'), patch);
		return c.json({ achievement });
	});

	router.delete('/gamification/achievements/:id', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		await gamificationSvc.deleteAchievement(actor, c.req.param('id'));
		return c.json({ deleted: true });
	});

	router.get('/gamification/avatars', deps.requireAdmin, async (c) => {
		const avatars = await gamificationSvc.listAdminAvatars();
		c.header('Cache-Control', 'no-store');
		return c.json({ avatars });
	});

	router.patch('/gamification/avatars/:slug', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, updateAvatarSchema);
		const patch = Object.fromEntries(
			Object.entries(payload).filter(([, value]) => value !== undefined)
		);
		const avatar = await gamificationSvc.updateAvatar(actor, c.req.param('slug'), patch);
		return c.json({ avatar });
	});

	router.post('/gamification/backfill', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const result = await gamificationSvc.backfillAllUsers();
		return c.json({ ...result, triggeredBy: actor.email });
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

	// --- HTML Email Templates ---
	router.get('/email-templates', deps.requireAdmin, async (c) => {
		const templates = await deps.adminService.listEmailTemplates();
		c.header('Cache-Control', 'no-store');
		return c.json({ templates });
	});

	router.post('/email-templates', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, createEmailTemplateSchema);
		const template = await deps.adminService.createEmailTemplate(actor, {
			name: payload.name,
			filename: payload.filename,
			defaultSubject: payload.defaultSubject,
			htmlContent: payload.htmlContent,
			...(payload.description !== undefined ? { description: payload.description } : {}),
			...(payload.defaultPreviewText !== undefined
				? { defaultPreviewText: payload.defaultPreviewText }
				: {})
		});
		return c.json({ template }, 201);
	});

	router.patch('/email-templates/:id', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, updateEmailTemplateSchema);
		const template = await deps.adminService.updateEmailTemplate(actor, c.req.param('id'), {
			...(payload.name !== undefined ? { name: payload.name } : {}),
			...(payload.filename !== undefined ? { filename: payload.filename } : {}),
			...(payload.description !== undefined ? { description: payload.description } : {}),
			...(payload.defaultSubject !== undefined ? { defaultSubject: payload.defaultSubject } : {}),
			...(payload.defaultPreviewText !== undefined
				? { defaultPreviewText: payload.defaultPreviewText }
				: {}),
			...(payload.htmlContent !== undefined ? { htmlContent: payload.htmlContent } : {})
		});
		return c.json({ template });
	});

	router.delete('/email-templates/:id', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		await deps.adminService.deleteEmailTemplate(actor, c.req.param('id'));
		return c.json({ deleted: true });
	});

	router.post('/email-templates/:id/preview', deps.requireAdmin, async (c) => {
		let sample: { nickname?: string; name?: string; email?: string } = {};
		const rawText = await c.req.text();
		if (rawText.trim().length > 0) {
			let parsedJson: unknown;
			try {
				parsedJson = JSON.parse(rawText);
			} catch {
				throw new AppError(400, 'INVALID_JSON', 'Body JSON non valido');
			}
			const parsed = previewEmailTemplateSchema.safeParse(parsedJson);
			if (!parsed.success) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Parametri anteprima non validi');
			}
			if (parsed.data) {
				sample = {
					...(parsed.data.nickname !== undefined ? { nickname: parsed.data.nickname } : {}),
					...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
					...(parsed.data.email !== undefined ? { email: parsed.data.email } : {})
				};
			}
		}
		const preview = await deps.adminService.previewEmailTemplate(c.req.param('id'), sample);
		c.header('Cache-Control', 'no-store');
		return c.json(preview);
	});

	// --- Newsletter Campaigns ---
	router.get('/campaigns', deps.requireAdmin, async (c) => {
		const campaigns = await deps.adminService.listCampaigns();
		c.header('Cache-Control', 'no-store');
		return c.json({ campaigns });
	});

	router.post('/campaigns', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, createCampaignSchema);
		const campaign = await deps.adminService.createCampaign(actor, {
			audienceFilter: payload.audienceFilter,
			...(payload.templateId !== undefined ? { templateId: payload.templateId } : {}),
			...(payload.subject !== undefined ? { subject: payload.subject } : {}),
			...(payload.previewText !== undefined ? { previewText: payload.previewText } : {}),
			...(payload.bodyHtml !== undefined ? { bodyHtml: payload.bodyHtml } : {}),
			...(payload.bodyText !== undefined ? { bodyText: payload.bodyText } : {}),
			...(payload.scheduledAt !== undefined ? { scheduledAt: payload.scheduledAt } : {})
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

	router.post('/campaigns/:id/cancel', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const campaign = await deps.adminService.cancelScheduledCampaign(actor, c.req.param('id'));
		return c.json({ campaign });
	});

	// --- Extensible Game Data Insights ---
	router.get('/game-insights/survey', deps.requireAdmin, async (c) => {
		const questions = await deps.adminService.getSurveyInsights();
		const totalVotes = questions.reduce((sum, q) => sum + q.totalVotes, 0);
		c.header('Cache-Control', 'no-store');
		return c.json({
			generatedAt: new Date().toISOString(),
			totalQuestions: questions.length,
			totalVotes,
			questions
		});
	});

	router.delete('/game-insights/survey/:bucketId', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		await deps.adminService.deleteSurveyBucket(actor, c.req.param('bucketId'));
		return c.json({ deleted: true });
	});

	// --- Game Content DB Management & Analytics ---
	const contentService = deps.gameContentService ?? defaultGameContentService;

	router.get('/game-content/schemas', deps.requireAdmin, (c) => {
		c.header('Cache-Control', 'no-store');
		return c.json({ schemas: contentService.listSchemas() });
	});

	router.get('/game-content/:gameId', deps.requireAdmin, async (c) => {
		const gameId = c.req.param('gameId');
		const langParam = c.req.query('lang');
		const lang =
			langParam === 'it' || langParam === 'en' || langParam === 'all' ? langParam : undefined;
		const search = c.req.query('search')?.trim() || undefined;
		const sortParam = c.req.query('sortBy');
		const sortBy =
			sortParam === 'least_played' ||
			sortParam === 'most_played' ||
			sortParam === 'win_rate_desc' ||
			sortParam === 'avg_turns_desc' ||
			sortParam === 'newest'
				? sortParam
				: 'least_played';
		const page = Math.max(1, Number.parseInt(c.req.query('page') ?? '1', 10) || 1);
		const pageSize = Math.min(
			100,
			Math.max(5, Number.parseInt(c.req.query('pageSize') ?? '25', 10) || 25)
		);

		const result = await contentService.getAdminStats(gameId, {
			...(lang ? { lang } : {}),
			...(search ? { search } : {}),
			sortBy,
			page,
			pageSize
		});
		c.header('Cache-Control', 'no-store');
		return c.json(result);
	});

	router.post('/game-content/:gameId/import', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const gameId = c.req.param('gameId');
		const defaultLang = c.req.query('lang') === 'en' ? 'en' : 'it';
		let rawBody: unknown;
		try {
			rawBody = await c.req.json();
		} catch {
			throw new AppError(400, 'INVALID_JSON', 'Il file o testo JSON non è valido');
		}
		const outcome = await contentService.importContentAppend(actor, gameId, rawBody, defaultLang);
		return c.json(outcome, 201);
	});

	router.patch('/game-content/item/:id', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const payload = await parseJsonBody(c, toggleContentActiveSchema);
		await contentService.setItemActive(actor, c.req.param('id'), payload.isActive, payload.gameId);
		return c.json({ ok: true, isActive: payload.isActive });
	});

	router.delete('/game-content/item/:id', deps.requireAdmin, async (c) => {
		const actor = getRequiredAdminActor(c);
		const gameId = c.req.query('gameId')?.trim() || undefined;
		await contentService.deleteItem(actor, c.req.param('id'), gameId);
		return c.json({ deleted: true });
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
