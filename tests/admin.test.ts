import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/createApp.js';
import type { UserRole } from '../src/db/schema.js';
import type { NewsletterEmailMessage } from '../src/lib/email.js';
import type {
	AdminAuditLogRecord,
	AdminRepository,
	NewsletterCampaignRecord
} from '../src/repositories/adminRepository.js';
import type {
	EmailTemplateRecord,
	EmailTemplateRepository
} from '../src/repositories/emailTemplateRepository.js';
import type { SurveyRepository } from '../src/repositories/surveyRepository.js';
import type { UserProfile, UserRepository } from '../src/repositories/userRepository.js';
import { createAdminService } from '../src/services/adminService.js';

function createAdminTestContext() {
	const nowIso = '2026-12-09T09:00:00.000Z';
	const usersMap = new Map<string, UserProfile>([
		[
			'super-1',
			{
				id: 'super-1',
				email: 'owner@eureka2100.com',
				name: 'Owner',
				nickname: 'Owner',
				nicknameConfirmed: true,
				role: 'super_admin',
				emailVerified: true,
				image: null,
				avatarId: null,
				profilePublic: true,
				pinnedAchievementIds: [],
				privacyAccepted: true,
				privacyAcceptedAt: nowIso,
				privacyVersion: '2026-12-09',
				marketingOptIn: false,
				marketingOptInUpdatedAt: null,
				createdAt: nowIso
			}
		],
		[
			'admin-1',
			{
				id: 'admin-1',
				email: 'mod@eureka2100.com',
				name: 'Moderator',
				nickname: 'Mod_2100',
				nicknameConfirmed: true,
				role: 'admin',
				emailVerified: true,
				image: null,
				avatarId: null,
				profilePublic: true,
				pinnedAchievementIds: [],
				privacyAccepted: true,
				privacyAcceptedAt: nowIso,
				privacyVersion: '2026-12-09',
				marketingOptIn: true,
				marketingOptInUpdatedAt: nowIso,
				createdAt: nowIso
			}
		],
		[
			'user-1',
			{
				id: 'user-1',
				email: 'player@example.com',
				name: 'Player',
				nickname: 'PlayerOne',
				nicknameConfirmed: true,
				role: 'user',
				emailVerified: true,
				image: null,
				avatarId: null,
				profilePublic: true,
				pinnedAchievementIds: [],
				privacyAccepted: true,
				privacyAcceptedAt: nowIso,
				privacyVersion: '2026-12-09',
				marketingOptIn: true,
				marketingOptInUpdatedAt: nowIso,
				createdAt: nowIso
			}
		]
	]);

	const scores = [
		{
			id: '11111111-1111-4111-8111-111111111111',
			userId: 'user-1',
			gameId: 'tetromix',
			mode: 'marathon',
			score: 25000,
			attemptsCount: 2,
			achievedAt: nowIso
		}
	];

	const templates: EmailTemplateRecord[] = [];
	const campaigns: NewsletterCampaignRecord[] = [];
	const auditLogs: AdminAuditLogRecord[] = [];
	const sentBatches: NewsletterEmailMessage[][] = [];
	const surveyBuckets = [
		{
			id: '22222222-2222-4222-8222-222222222222',
			questionId: 'sv-01',
			canonicalKey: 'ombrellone',
			displayLabel: 'Ombrellone',
			votesCount: 12,
			gameplayVotes: 7,
			postgameVotes: 5,
			percent: 100,
			aliases: ['ombrelloni']
		}
	];

	const userRepo: UserRepository = {
		async findById(userId) {
			return usersMap.get(userId) ?? null;
		},
		async findByEmail(email) {
			const lower = email.trim().toLowerCase();
			for (const u of usersMap.values()) {
				if (u.email.toLowerCase() === lower) return u;
			}
			return null;
		},
		async isNicknameTaken(nickname, excludeUserId) {
			for (const u of usersMap.values()) {
				if (u.id !== excludeUserId && u.nickname.toLowerCase() === nickname.toLowerCase()) {
					return true;
				}
			}
			return false;
		},
		async updateNickname(userId, nickname) {
			const existing = usersMap.get(userId);
			if (!existing) return null;
			const updated = { ...existing, nickname };
			usersMap.set(userId, updated);
			return updated;
		},
		async updatePreferences(userId, input) {
			const existing = usersMap.get(userId);
			if (!existing) return null;
			const updated = {
				...existing,
				...(input.marketingOptIn !== undefined ? { marketingOptIn: input.marketingOptIn } : {})
			};
			usersMap.set(userId, updated);
			return updated;
		},
		async listMarketingContacts() {
			return [];
		},
		async deleteById(userId) {
			return usersMap.delete(userId);
		}
	};

	const emailTemplateRepo: EmailTemplateRepository = {
		async list() {
			return [...templates];
		},
		async getById(id) {
			return templates.find((t) => t.id === id) ?? null;
		},
		async create(input) {
			const rec: EmailTemplateRecord = {
				id: `33333333-3333-4333-8333-33333333333${templates.length + 1}`,
				name: input.name,
				slug: input.slug,
				filename: input.filename,
				description: input.description ?? null,
				defaultSubject: input.defaultSubject,
				defaultPreviewText: input.defaultPreviewText ?? null,
				htmlContent: input.htmlContent,
				variables: input.variables,
				createdByUserId: input.createdByUserId,
				createdAt: nowIso,
				updatedAt: nowIso
			};
			templates.push(rec);
			return rec;
		},
		async update(id, input) {
			const tpl = templates.find((t) => t.id === id);
			if (!tpl) return null;
			if (input.name !== undefined) tpl.name = input.name;
			if (input.filename !== undefined) tpl.filename = input.filename;
			if (input.description !== undefined) tpl.description = input.description;
			if (input.defaultSubject !== undefined) tpl.defaultSubject = input.defaultSubject;
			if (input.defaultPreviewText !== undefined) tpl.defaultPreviewText = input.defaultPreviewText;
			if (input.htmlContent !== undefined) tpl.htmlContent = input.htmlContent;
			if (input.variables !== undefined) tpl.variables = input.variables;
			return tpl;
		},
		async delete(id) {
			const idx = templates.findIndex((t) => t.id === id);
			if (idx === -1) return false;
			templates.splice(idx, 1);
			return true;
		}
	};

	const surveyRepo: SurveyRepository = {
		async recordResponse() {
			return { accepted: false, reason: 'not_implemented' };
		},
		async getQuestionStats(questionId) {
			const answers = surveyBuckets.filter((b) => b.questionId === questionId);
			return {
				questionId,
				totalVotes: answers.reduce((s, e) => s + e.votesCount, 0),
				gameplayVotes: answers.reduce((s, e) => s + e.gameplayVotes, 0),
				postgameVotes: answers.reduce((s, e) => s + e.postgameVotes, 0),
				uniqueAnswers: answers.length,
				answers
			};
		},
		async exportAllStats() {
			const ids = [...new Set(surveyBuckets.map((b) => b.questionId))];
			return Promise.all(ids.map((id) => this.getQuestionStats(id)));
		},
		async deleteBucket(bucketId) {
			const idx = surveyBuckets.findIndex((b) => b.id === bucketId);
			if (idx === -1) return false;
			surveyBuckets.splice(idx, 1);
			return true;
		}
	};

	const adminRepo: AdminRepository = {
		async getAnalyticsOverview() {
			const all = [...usersMap.values()];
			return {
				users: {
					total: all.length,
					verified: all.filter((u) => u.emailVerified).length,
					marketingOptIn: all.filter((u) => u.marketingOptIn).length,
					marketingOptInVerified: all.filter((u) => u.marketingOptIn && u.emailVerified).length,
					adminsCount: all.filter((u) => u.role === 'admin' || u.role === 'super_admin').length,
					signupsLast7Days: all.length,
					signupsLast30Days: all.length,
					dailySignups: [{ date: '2026-12-09', count: all.length }]
				},
				games: {
					totalScoresCount: scores.length,
					totalAttemptsCount: scores.reduce((acc, s) => acc + s.attemptsCount, 0),
					totalPlaysCount: 15,
					byGame: [],
					byMode: []
				},
				survey: {
					totalVotes: surveyBuckets.reduce((s, b) => s + b.votesCount, 0),
					questionsCount: 1,
					uniqueBuckets: surveyBuckets.length
				},
				campaigns: {
					total: campaigns.length,
					sent: campaigns.filter((c) => c.status === 'sent').length,
					scheduled: campaigns.filter(
						(c) => c.status === 'scheduled' || c.status === 'scheduled_provider'
					).length
				}
			};
		},
		async listUsers(query) {
			const filtered = [...usersMap.values()].filter((u) => {
				if (query.role && u.role !== query.role) return false;
				if (query.marketingOptIn !== undefined && u.marketingOptIn !== query.marketingOptIn) {
					return false;
				}
				return true;
			});
			return {
				total: filtered.length,
				users: filtered.map((u) => ({
					...u,
					scoresCount: scores.filter((s) => s.userId === u.id).length
				}))
			};
		},
		async getUserDetail(userId) {
			const u = usersMap.get(userId);
			if (!u) return null;
			return {
				user: u,
				scores: scores.filter((s) => s.userId === userId)
			};
		},
		async deleteLeaderboardEntry(entryId) {
			const idx = scores.findIndex((s) => s.id === entryId);
			if (idx === -1) return false;
			scores.splice(idx, 1);
			return true;
		},
		async listAdmins() {
			return [...usersMap.values()].filter((u) => u.role === 'admin' || u.role === 'super_admin');
		},
		async findUserByEmail(email) {
			for (const u of usersMap.values()) {
				if (u.email.toLowerCase() === email.toLowerCase()) return u;
			}
			return null;
		},
		async updateUserRole(userId, role: UserRole) {
			const existing = usersMap.get(userId);
			if (!existing) return null;
			const updated = { ...existing, role };
			usersMap.set(userId, updated);
			return updated;
		},
		async countSuperAdmins() {
			return [...usersMap.values()].filter((u) => u.role === 'super_admin').length;
		},
		async createAdminUser(input) {
			const id = `created-${usersMap.size + 1}`;
			const profile: UserProfile = {
				id,
				email: input.email,
				name: input.nickname,
				nickname: input.nickname,
				nicknameConfirmed: true,
				role: input.role,
				emailVerified: true,
				image: null,
				avatarId: null,
				profilePublic: true,
				pinnedAchievementIds: [],
				privacyAccepted: true,
				privacyAcceptedAt: nowIso,
				privacyVersion: '2026-12-09',
				marketingOptIn: false,
				marketingOptInUpdatedAt: null,
				createdAt: nowIso
			};
			usersMap.set(id, profile);
			return profile;
		},
		async createCampaign(input) {
			const record: NewsletterCampaignRecord = {
				id: `camp-${campaigns.length + 1}`,
				templateId: input.templateId ?? null,
				subject: input.subject,
				previewText: input.previewText ?? null,
				bodyHtml: input.bodyHtml,
				bodyText: input.bodyText,
				audienceFilter: input.audienceFilter,
				status: input.status ?? 'draft',
				scheduledAt: input.scheduledAt ? input.scheduledAt.toISOString() : null,
				resendBatchIds: null,
				recipientCount: 0,
				sentCount: 0,
				failedCount: 0,
				errorSummary: null,
				createdByUserId: input.createdByUserId,
				sentAt: null,
				createdAt: nowIso,
				updatedAt: nowIso
			};
			campaigns.push(record);
			return record;
		},
		async listCampaigns() {
			return [...campaigns];
		},
		async listDueScheduledCampaigns(now) {
			return campaigns.filter(
				(c) => c.status === 'scheduled' && c.scheduledAt !== null && new Date(c.scheduledAt) <= now
			);
		},
		async getCampaignById(id) {
			return campaigns.find((c) => c.id === id) ?? null;
		},
		async updateCampaignStatus(id, input) {
			const c = campaigns.find((item) => item.id === id);
			if (!c) return null;
			c.status = input.status;
			if (input.recipientCount !== undefined) c.recipientCount = input.recipientCount;
			if (input.sentCount !== undefined) c.sentCount = input.sentCount;
			if (input.failedCount !== undefined) c.failedCount = input.failedCount;
			if (input.errorSummary !== undefined) c.errorSummary = input.errorSummary;
			if (input.sentAt !== undefined) c.sentAt = input.sentAt ? input.sentAt.toISOString() : null;
			if (input.scheduledAt !== undefined) {
				c.scheduledAt = input.scheduledAt ? input.scheduledAt.toISOString() : null;
			}
			if (input.resendBatchIds !== undefined) c.resendBatchIds = input.resendBatchIds;
			return c;
		},
		async listCampaignRecipients(audienceFilter) {
			const optedIn = [...usersMap.values()].filter((u) => u.marketingOptIn && u.emailVerified);
			if (audienceFilter.startsWith('emails:')) {
				const allowed = new Set(
					audienceFilter
						.slice(7)
						.split(',')
						.map((e) => e.trim().toLowerCase())
				);
				return optedIn
					.filter((u) => allowed.has(u.email.toLowerCase()))
					.map((u) => ({ userId: u.id, email: u.email, nickname: u.nickname }));
			}
			return optedIn.map((u) => ({ userId: u.id, email: u.email, nickname: u.nickname }));
		},
		async insertAuditLog(input) {
			auditLogs.push({
				id: `log-${auditLogs.length + 1}`,
				actorUserId: input.actorUserId,
				actorLabel: input.actorLabel,
				action: input.action,
				targetType: input.targetType,
				targetId: input.targetId ?? null,
				metadata: input.metadata ?? null,
				createdAt: nowIso
			});
		},
		async listAuditLogs() {
			return [...auditLogs];
		}
	};

	const adminService = createAdminService({
		adminRepo,
		userRepo,
		emailTemplateRepo,
		surveyRepo,
		getFrontendUrl: () => 'https://www.console-eureka-2100.com',
		getUnsubscribeSecret: () => 'test-secret-0123456789abcdef',
		hashPasswordFn: vi.fn(async (pw) => `hashed:${pw}`),
		sendNewsletterFn: vi.fn(async (messages) => {
			sentBatches.push(messages);
			return { sentCount: messages.length, failedCount: 0, errors: [], batchIds: ['re_batch_1'] };
		})
	});

	const app = createApp({
		corsOrigins: ['http://localhost:5174'],
		isGoogleOAuthConfigured: false,
		cronSecret: 'super-secret-cron-token-2026',
		frontendUrl: 'https://www.console-eureka-2100.com',
		checkDbHealth: async () => true,
		resolveSession: async (c) => usersMap.get(c.req.header('x-test-user') ?? '') ?? null,
		userRepository: userRepo,
		emailTemplateRepository: emailTemplateRepo,
		surveyRepository: surveyRepo,
		adminService
	});

	return { app, usersMap, auditLogs, sentBatches, campaigns };
}

describe('Admin CRM API routes', () => {
	it('enforces admin vs super_admin RBAC, manages admins, and logs audit events', async () => {
		const { app, auditLogs } = createAdminTestContext();

		const overviewRes = await app.request('/api/v1/admin/analytics/overview', {
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(overviewRes.status).toBe(200);
		expect(await overviewRes.json()).toMatchObject({
			users: { total: 3, marketingOptInVerified: 2, adminsCount: 2 },
			survey: { totalVotes: 12, questionsCount: 1, uniqueBuckets: 1 }
		});

		const modCreateAdmin = await app.request('/api/v1/admin/admins', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
			body: JSON.stringify({
				mode: 'create',
				email: 'newadmin@eureka2100.com',
				password: 'Password123!',
				nickname: 'NewAdmin',
				role: 'admin'
			})
		});
		expect(modCreateAdmin.status).toBe(403);

		const superCreateAdmin = await app.request('/api/v1/admin/admins', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'super-1' },
			body: JSON.stringify({
				mode: 'create',
				email: 'newadmin@eureka2100.com',
				password: 'Password123!',
				nickname: 'NewAdmin',
				role: 'admin'
			})
		});
		expect(superCreateAdmin.status).toBe(201);
		expect(await superCreateAdmin.json()).toMatchObject({
			admin: { email: 'newadmin@eureka2100.com', role: 'admin' }
		});

		const demoteOnlySuper = await app.request('/api/v1/admin/admins/super-1/role', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'super-1' },
			body: JSON.stringify({ role: 'admin' })
		});
		expect(demoteOnlySuper.status).toBe(400);

		const promoteUser = await app.request('/api/v1/admin/admins', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'super-1' },
			body: JSON.stringify({
				mode: 'promote',
				email: 'player@example.com',
				role: 'admin'
			})
		});
		expect(promoteUser.status).toBe(200);
		expect(auditLogs.map((l) => l.action)).toContain('admin.create');
		expect(auditLogs.map((l) => l.action)).toContain('admin.promote');
	});

	it('creates, test-sends, and broadcasts newsletter campaigns with signed unsubscribe URLs', async () => {
		const { app, sentBatches } = createAdminTestContext();

		const createRes = await app.request('/api/v1/admin/campaigns', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
			body: JSON.stringify({
				subject: 'Nuova Stagione Eureka 2100!',
				previewText: 'Scopri i nuovi record',
				bodyHtml: '<p>Ciao a tutti, nuovo torneo live!</p>',
				bodyText: 'Ciao a tutti, nuovo torneo live!',
				audienceFilter: 'all_verified_opt_in'
			})
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as { campaign: { id: string } };

		const testRes = await app.request(`/api/v1/admin/campaigns/${created.campaign.id}/test`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
			body: JSON.stringify({ testEmail: 'qa@eureka2100.com' })
		});
		expect(testRes.status).toBe(200);
		expect(sentBatches[0]?.[0]?.subject).toBe('[TEST] Nuova Stagione Eureka 2100!');

		const sendRes = await app.request(`/api/v1/admin/campaigns/${created.campaign.id}/send`, {
			method: 'POST',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(sendRes.status).toBe(200);
		expect(await sendRes.json()).toMatchObject({
			campaign: { status: 'sent', recipientCount: 2, sentCount: 2, failedCount: 0 }
		});
		expect(sentBatches[1]?.[0]?.unsubscribeUrl).toContain('/disiscrizione?token=');
		expect(sentBatches[1]?.[0]?.listUnsubscribeUrl).toContain('/api/v1/unsubscribe?token=');

		const duplicateSend = await app.request(`/api/v1/admin/campaigns/${created.campaign.id}/send`, {
			method: 'POST',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(duplicateSend.status).toBe(409);
	});

	it('manages HTML email templates, preview, hybrid scheduling, cancel, and cron dispatch', async () => {
		const { app, sentBatches, campaigns } = createAdminTestContext();

		// 1. Upload HTML template
		const createTpl = await app.request('/api/v1/admin/email-templates', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
			body: JSON.stringify({
				name: 'Promo Nuovi Giochi',
				filename: 'promo.html',
				defaultSubject: '3 nuovi giochi ti aspettano!',
				htmlContent:
					'<html><body><h1>Ciao {{nickname}}</h1><script>alert(1)</script><p>Gioca su {{site_url}}</p></body></html>'
			})
		});
		expect(createTpl.status).toBe(201);
		const tplBody = (await createTpl.json()) as {
			template: { id: string; variables: string[]; htmlContent: string };
		};
		expect(tplBody.template.variables).toEqual(['nickname', 'site_url']);
		expect(tplBody.template.htmlContent).not.toContain('<script>');

		// 2. Preview template (auto-injects GDPR unsubscribe button)
		const previewRes = await app.request(
			`/api/v1/admin/email-templates/${tplBody.template.id}/preview`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
				body: JSON.stringify({ nickname: 'Giulia' })
			}
		);
		expect(previewRes.status).toBe(200);
		const previewBody = (await previewRes.json()) as {
			html: string;
			injectedUnsubscribeFooter: boolean;
		};
		expect(previewBody.injectedUnsubscribeFooter).toBe(true);
		expect(previewBody.html).toContain('Ciao Giulia');
		expect(previewBody.html).toContain('Disiscriviti');

		// 3. Schedule campaign within 72h -> Resend native scheduled_provider
		const in2Hours = new Date(Date.now() + 2 * 3600_000).toISOString();
		const nearCampRes = await app.request('/api/v1/admin/campaigns', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
			body: JSON.stringify({
				templateId: tplBody.template.id,
				audienceFilter: 'emails:player@example.com',
				scheduledAt: in2Hours
			})
		});
		expect(nearCampRes.status).toBe(201);
		const nearCamp = (await nearCampRes.json()) as { campaign: { id: string } };

		const sendNear = await app.request(`/api/v1/admin/campaigns/${nearCamp.campaign.id}/send`, {
			method: 'POST',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(sendNear.status).toBe(200);
		expect(await sendNear.json()).toMatchObject({
			campaign: { status: 'scheduled_provider', recipientCount: 1, sentCount: 1 }
		});
		expect(sentBatches[0]?.[0]?.scheduledAt).toBe(in2Hours);

		// 4. Schedule campaign beyond 72h -> DB queued status='scheduled', then cancel & cron test
		const in5Days = new Date(Date.now() + 5 * 24 * 3600_000).toISOString();
		const farCampRes = await app.request('/api/v1/admin/campaigns', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
			body: JSON.stringify({
				templateId: tplBody.template.id,
				audienceFilter: 'all_verified_opt_in',
				scheduledAt: in5Days
			})
		});
		expect(farCampRes.status).toBe(201);
		const farCamp = (await farCampRes.json()) as { campaign: { id: string } };

		const queueFar = await app.request(`/api/v1/admin/campaigns/${farCamp.campaign.id}/send`, {
			method: 'POST',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(queueFar.status).toBe(200);
		expect(await queueFar.json()).toMatchObject({
			campaign: { status: 'scheduled', recipientCount: 2, sentCount: 0 }
		});

		// Cron unauthorized fails with 401
		const badCron = await app.request('/api/v1/internal/cron/dispatch-campaigns', {
			headers: { Authorization: 'Bearer wrong' }
		});
		expect(badCron.status).toBe(401);

		// Move scheduledAt to the past and run cron dispatch
		const storedFar = campaigns.find((c) => c.id === farCamp.campaign.id)!;
		storedFar.scheduledAt = new Date(Date.now() - 10_000).toISOString();

		const okCron = await app.request('/api/v1/internal/cron/dispatch-campaigns', {
			headers: { Authorization: 'Bearer super-secret-cron-token-2026' }
		});
		expect(okCron.status).toBe(200);
		expect(await okCron.json()).toMatchObject({ ok: true, processed: 1, sent: 1, failed: 0 });
		expect(storedFar.status).toBe('sent');

		// Create another >72h campaign and test cancel
		const cancelCampRes = await app.request('/api/v1/admin/campaigns', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'admin-1' },
			body: JSON.stringify({
				templateId: tplBody.template.id,
				audienceFilter: 'all_verified_opt_in',
				scheduledAt: in5Days
			})
		});
		const cancelCamp = (await cancelCampRes.json()) as { campaign: { id: string } };
		await app.request(`/api/v1/admin/campaigns/${cancelCamp.campaign.id}/send`, {
			method: 'POST',
			headers: { 'x-test-user': 'admin-1' }
		});
		const cancelled = await app.request(
			`/api/v1/admin/campaigns/${cancelCamp.campaign.id}/cancel`,
			{
				method: 'POST',
				headers: { 'x-test-user': 'admin-1' }
			}
		);
		expect(cancelled.status).toBe(200);
		expect(await cancelled.json()).toMatchObject({ campaign: { status: 'cancelled' } });

		// Delete template
		const delTpl = await app.request(`/api/v1/admin/email-templates/${tplBody.template.id}`, {
			method: 'DELETE',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(delTpl.status).toBe(200);
	});

	it('returns survey game insights and allows moderating survey buckets', async () => {
		const { app } = createAdminTestContext();

		const insightsRes = await app.request('/api/v1/admin/game-insights/survey', {
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(insightsRes.status).toBe(200);
		expect(await insightsRes.json()).toMatchObject({
			totalQuestions: 1,
			totalVotes: 12,
			questions: [
				{
					questionId: 'sv-01',
					gameplayVotes: 7,
					postgameVotes: 5
				}
			]
		});

		const delBucket = await app.request(
			'/api/v1/admin/game-insights/survey/22222222-2222-4222-8222-222222222222',
			{
				method: 'DELETE',
				headers: { 'x-test-user': 'admin-1' }
			}
		);
		expect(delBucket.status).toBe(200);
	});

	it('moderates user scores and deletes users cleanly', async () => {
		const { app } = createAdminTestContext();

		const delScore = await app.request(
			'/api/v1/admin/scores/11111111-1111-4111-8111-111111111111',
			{
				method: 'DELETE',
				headers: { 'x-test-user': 'admin-1' }
			}
		);
		expect(delScore.status).toBe(200);

		const selfDelete = await app.request('/api/v1/admin/users/admin-1', {
			method: 'DELETE',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(selfDelete.status).toBe(400);

		const delUser = await app.request('/api/v1/admin/users/user-1', {
			method: 'DELETE',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(delUser.status).toBe(200);
	});
});
