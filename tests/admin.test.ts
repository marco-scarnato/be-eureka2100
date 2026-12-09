import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/createApp.js';
import type { UserRole } from '../src/db/schema.js';
import type { NewsletterEmailMessage } from '../src/lib/email.js';
import type {
	AdminAuditLogRecord,
	AdminRepository,
	NewsletterCampaignRecord
} from '../src/repositories/adminRepository.js';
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

	const campaigns: NewsletterCampaignRecord[] = [];
	const auditLogs: AdminAuditLogRecord[] = [];
	const sentBatches: NewsletterEmailMessage[][] = [];

	const userRepo: UserRepository = {
		async findById(userId) {
			return usersMap.get(userId) ?? null;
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
					byMode: []
				},
				campaigns: {
					total: campaigns.length,
					sent: campaigns.filter((c) => c.status === 'sent').length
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
				subject: input.subject,
				previewText: input.previewText ?? null,
				bodyHtml: input.bodyHtml,
				bodyText: input.bodyText,
				audienceFilter: input.audienceFilter,
				status: 'draft',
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
			return c;
		},
		async listCampaignRecipients() {
			return [...usersMap.values()]
				.filter((u) => u.marketingOptIn && u.emailVerified)
				.map((u) => ({ userId: u.id, email: u.email, nickname: u.nickname }));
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
		getUnsubscribeSecret: () => 'test-secret-0123456789abcdef',
		hashPasswordFn: vi.fn(async (pw) => `hashed:${pw}`),
		sendNewsletterFn: vi.fn(async (messages) => {
			sentBatches.push(messages);
			return { sentCount: messages.length, failedCount: 0, errors: [] };
		})
	});

	const app = createApp({
		corsOrigins: ['http://localhost:5174'],
		isGoogleOAuthConfigured: false,
		checkDbHealth: async () => true,
		resolveSession: async (c) => usersMap.get(c.req.header('x-test-user') ?? '') ?? null,
		userRepository: userRepo,
		adminService
	});

	return { app, usersMap, auditLogs, sentBatches };
}

describe('Admin CRM API routes', () => {
	it('enforces admin vs super_admin RBAC, manages admins, and logs audit events', async () => {
		const { app, auditLogs } = createAdminTestContext();

		const overviewRes = await app.request('/api/v1/admin/analytics/overview', {
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(overviewRes.status).toBe(200);
		expect(await overviewRes.json()).toMatchObject({
			users: { total: 3, marketingOptInVerified: 2, adminsCount: 2 }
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
		expect(sentBatches[1]?.[0]?.unsubscribeUrl).toContain('/api/v1/unsubscribe?token=');

		const duplicateSend = await app.request(`/api/v1/admin/campaigns/${created.campaign.id}/send`, {
			method: 'POST',
			headers: { 'x-test-user': 'admin-1' }
		});
		expect(duplicateSend.status).toBe(409);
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
