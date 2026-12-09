import { hashPassword } from 'better-auth/crypto';
import type { UserRole } from '../db/schema.js';
import { getGameConfig } from '../config/games.js';
import { sendNewsletterBatch, type NewsletterBatchResult } from '../lib/email.js';
import { AppError } from '../lib/errors.js';
import { createUnsubscribeToken } from '../lib/unsubscribe.js';
import { nicknameSchema } from '../lib/validation.js';
import type { AdminActorContext } from '../middleware/auth.js';
import {
	adminRepository as defaultAdminRepository,
	type AdminAuditLogRecord,
	type AdminRepository,
	type AdminUserDetail,
	type AdminUsersQuery,
	type AdminUserSummary,
	type AnalyticsOverview,
	type NewsletterCampaignRecord
} from '../repositories/adminRepository.js';
import {
	userRepository as defaultUserRepository,
	type UserProfile,
	type UserRepository
} from '../repositories/userRepository.js';

export type CreateOrPromoteAdminInput =
	| {
			mode: 'create';
			email: string;
			password: string;
			nickname: string;
			role: 'admin' | 'super_admin';
	  }
	| {
			mode: 'promote';
			email: string;
			role: 'admin' | 'super_admin';
	  };

export interface CreateCampaignPayload {
	subject: string;
	previewText?: string | null;
	bodyHtml: string;
	bodyText: string;
	audienceFilter: string;
}

export interface SendCampaignOutcome {
	campaign: NewsletterCampaignRecord;
	batch: NewsletterBatchResult;
}

export interface AdminServiceDeps {
	adminRepo?: AdminRepository;
	userRepo?: UserRepository;
	getUnsubscribeSecret?: () => string;
	hashPasswordFn?: (password: string) => Promise<string>;
	sendNewsletterFn?: typeof sendNewsletterBatch;
}

export interface AdminService {
	getAnalyticsOverview(): Promise<AnalyticsOverview>;
	listUsers(query: AdminUsersQuery): Promise<{ total: number; users: AdminUserSummary[] }>;
	getUserDetail(userId: string): Promise<AdminUserDetail>;
	deleteUser(actor: AdminActorContext, userId: string): Promise<void>;
	deleteScore(actor: AdminActorContext, entryId: string): Promise<void>;
	listAdmins(): Promise<UserProfile[]>;
	createOrPromoteAdmin(
		actor: AdminActorContext,
		input: CreateOrPromoteAdminInput
	): Promise<UserProfile>;
	updateAdminRole(
		actor: AdminActorContext,
		targetUserId: string,
		role: UserRole
	): Promise<UserProfile>;
	listAuditLogs(limit?: number): Promise<AdminAuditLogRecord[]>;
	listCampaigns(): Promise<NewsletterCampaignRecord[]>;
	createCampaign(
		actor: AdminActorContext,
		input: CreateCampaignPayload
	): Promise<NewsletterCampaignRecord>;
	sendTestCampaign(
		actor: AdminActorContext,
		campaignId: string,
		testEmail: string,
		baseUrl: string
	): Promise<NewsletterBatchResult>;
	sendCampaign(
		actor: AdminActorContext,
		campaignId: string,
		baseUrl: string
	): Promise<SendCampaignOutcome>;
}

function validateAudienceFilter(filter: string): string {
	const trimmed = filter.trim();
	if (trimmed === 'all_verified_opt_in') {
		return trimmed;
	}
	if (trimmed.startsWith('game:')) {
		const gameId = trimmed.slice(5).trim();
		if (!getGameConfig(gameId)) {
			throw new AppError(400, 'VALIDATION_ERROR', `Gioco audience non valido: ${gameId}`);
		}
		return `game:${gameId}`;
	}
	throw new AppError(400, 'VALIDATION_ERROR', 'Filtro audience non valido');
}

function buildUnsubscribeUrl(baseUrl: string, token: string): string {
	const cleanBase = baseUrl.replace(/\/+$/, '');
	return `${cleanBase}/api/v1/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function createAdminService(deps: AdminServiceDeps = {}): AdminService {
	const adminRepo = deps.adminRepo ?? defaultAdminRepository;
	const userRepo = deps.userRepo ?? defaultUserRepository;
	const hashPasswordFn = deps.hashPasswordFn ?? hashPassword;
	const sendNewsletterFn = deps.sendNewsletterFn ?? sendNewsletterBatch;
	const getSecret =
		deps.getUnsubscribeSecret ??
		(() => {
			throw new Error('Unsubscribe secret not configured');
		});

	async function audit(
		actor: AdminActorContext,
		action: string,
		targetType: string,
		targetId: string | null,
		metadata?: Record<string, unknown>
	): Promise<void> {
		await adminRepo.insertAuditLog({
			actorUserId: actor.userId,
			actorLabel: actor.email,
			action,
			targetType,
			targetId,
			metadata: metadata ?? null
		});
	}

	return {
		async getAnalyticsOverview(): Promise<AnalyticsOverview> {
			return adminRepo.getAnalyticsOverview();
		},

		async listUsers(query: AdminUsersQuery): Promise<{ total: number; users: AdminUserSummary[] }> {
			return adminRepo.listUsers(query);
		},

		async getUserDetail(userId: string): Promise<AdminUserDetail> {
			const detail = await adminRepo.getUserDetail(userId);
			if (!detail) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
			}
			return detail;
		},

		async deleteUser(actor: AdminActorContext, userId: string): Promise<void> {
			if (actor.userId && actor.userId === userId) {
				throw new AppError(
					400,
					'VALIDATION_ERROR',
					'Non puoi eliminare il tuo stesso account admin'
				);
			}
			const target = await userRepo.findById(userId);
			if (!target) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
			}
			if (target.role === 'super_admin') {
				const superAdmins = await adminRepo.countSuperAdmins();
				if (superAdmins <= 1) {
					throw new AppError(
						409,
						'LAST_SUPER_ADMIN',
						'Impossibile eliminare l’unico Super Admin rimasto'
					);
				}
			}

			const deleted = await userRepo.deleteById(userId);
			if (!deleted) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
			}
			await audit(actor, 'user.delete', 'user', userId, { email: target.email, role: target.role });
		},

		async deleteScore(actor: AdminActorContext, entryId: string): Promise<void> {
			const deleted = await adminRepo.deleteLeaderboardEntry(entryId);
			if (!deleted) {
				throw new AppError(404, 'SCORE_NOT_FOUND', 'Punteggio non trovato');
			}
			await audit(actor, 'score.delete', 'leaderboard_entry', entryId);
		},

		async listAdmins(): Promise<UserProfile[]> {
			return adminRepo.listAdmins();
		},

		async createOrPromoteAdmin(
			actor: AdminActorContext,
			input: CreateOrPromoteAdminInput
		): Promise<UserProfile> {
			const email = input.email.trim().toLowerCase();

			if (input.mode === 'promote') {
				const existing = await adminRepo.findUserByEmail(email);
				if (!existing) {
					throw new AppError(404, 'USER_NOT_FOUND', `Nessun utente trovato con email ${email}`);
				}
				const updated = await adminRepo.updateUserRole(existing.id, input.role);
				if (!updated) {
					throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
				}
				await audit(actor, 'admin.promote', 'user', updated.id, {
					email: updated.email,
					role: input.role
				});
				return updated;
			}

			const existing = await adminRepo.findUserByEmail(email);
			if (existing) {
				throw new AppError(409, 'EMAIL_EXISTS', 'Esiste già un account con questa email');
			}

			const nick = nicknameSchema.parse(input.nickname.trim());
			if (await userRepo.isNicknameTaken(nick)) {
				throw new AppError(409, 'NICKNAME_TAKEN', 'Questo nickname è già in uso');
			}

			const passwordHash = await hashPasswordFn(input.password);
			const created = await adminRepo.createAdminUser({
				email,
				passwordHash,
				nickname: nick,
				role: input.role
			});

			await audit(actor, 'admin.create', 'user', created.id, {
				email: created.email,
				role: input.role
			});
			return created;
		},

		async updateAdminRole(
			actor: AdminActorContext,
			targetUserId: string,
			role: UserRole
		): Promise<UserProfile> {
			if (actor.userId && actor.userId === targetUserId && role !== 'super_admin') {
				throw new AppError(
					400,
					'VALIDATION_ERROR',
					'Non puoi declassare autonomamente il tuo ruolo Super Admin'
				);
			}
			const existing = await userRepo.findById(targetUserId);
			if (!existing) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
			}
			if (existing.role === 'super_admin' && role !== 'super_admin') {
				const superAdmins = await adminRepo.countSuperAdmins();
				if (superAdmins <= 1) {
					throw new AppError(409, 'LAST_SUPER_ADMIN', 'Deve rimanere almeno un Super Admin attivo');
				}
			}

			const updated = await adminRepo.updateUserRole(targetUserId, role);
			if (!updated) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
			}
			await audit(actor, 'admin.role_update', 'user', updated.id, {
				email: updated.email,
				fromRole: existing.role,
				toRole: role
			});
			return updated;
		},

		async listAuditLogs(limit = 50): Promise<AdminAuditLogRecord[]> {
			return adminRepo.listAuditLogs(limit);
		},

		async listCampaigns(): Promise<NewsletterCampaignRecord[]> {
			return adminRepo.listCampaigns();
		},

		async createCampaign(
			actor: AdminActorContext,
			input: CreateCampaignPayload
		): Promise<NewsletterCampaignRecord> {
			const audienceFilter = validateAudienceFilter(input.audienceFilter);
			const campaign = await adminRepo.createCampaign({
				subject: input.subject.trim(),
				previewText: input.previewText?.trim() || null,
				bodyHtml: input.bodyHtml.trim(),
				bodyText: input.bodyText.trim(),
				audienceFilter,
				createdByUserId: actor.userId
			});
			await audit(actor, 'campaign.create', 'newsletter_campaign', campaign.id, {
				subject: campaign.subject,
				audienceFilter
			});
			return campaign;
		},

		async sendTestCampaign(
			actor: AdminActorContext,
			campaignId: string,
			testEmail: string,
			baseUrl: string
		): Promise<NewsletterBatchResult> {
			const campaign = await adminRepo.getCampaignById(campaignId);
			if (!campaign) {
				throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campagna non trovata');
			}
			const cleanTestEmail = testEmail.trim();
			const token = createUnsubscribeToken(actor.userId ?? 'preview', cleanTestEmail, getSecret());
			const result = await sendNewsletterFn([
				{
					to: cleanTestEmail,
					subject: `[TEST] ${campaign.subject}`,
					previewText: campaign.previewText,
					bodyHtml: campaign.bodyHtml,
					bodyText: campaign.bodyText,
					nickname: actor.email.split('@')[0] || 'Admin',
					unsubscribeUrl: buildUnsubscribeUrl(baseUrl, token)
				}
			]);
			await audit(actor, 'campaign.test_send', 'newsletter_campaign', campaign.id, {
				to: cleanTestEmail,
				sentCount: result.sentCount
			});
			return result;
		},

		async sendCampaign(
			actor: AdminActorContext,
			campaignId: string,
			baseUrl: string
		): Promise<SendCampaignOutcome> {
			const campaign = await adminRepo.getCampaignById(campaignId);
			if (!campaign) {
				throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campagna non trovata');
			}
			if (campaign.status === 'sent' || campaign.status === 'sending') {
				throw new AppError(409, 'CAMPAIGN_ALREADY_SENT', 'Questa campagna è già stata inviata');
			}

			const recipients = await adminRepo.listCampaignRecipients(campaign.audienceFilter);
			if (recipients.length === 0) {
				throw new AppError(
					400,
					'NO_RECIPIENTS',
					'Nessun destinatario verificato con opt-in marketing trovato per questa audience'
				);
			}

			await adminRepo.updateCampaignStatus(campaign.id, {
				status: 'sending',
				recipientCount: recipients.length
			});

			const secret = getSecret();
			const messages = recipients.map((r) => ({
				to: r.email,
				subject: campaign.subject,
				previewText: campaign.previewText,
				bodyHtml: campaign.bodyHtml,
				bodyText: campaign.bodyText,
				nickname: r.nickname,
				unsubscribeUrl: buildUnsubscribeUrl(
					baseUrl,
					createUnsubscribeToken(r.userId, r.email, secret)
				)
			}));

			const batch = await sendNewsletterFn(messages);
			const nextStatus = batch.sentCount > 0 ? 'sent' : 'failed';
			const updated = await adminRepo.updateCampaignStatus(campaign.id, {
				status: nextStatus,
				recipientCount: recipients.length,
				sentCount: batch.sentCount,
				failedCount: batch.failedCount,
				errorSummary: batch.errors.length > 0 ? batch.errors.join('; ') : null,
				sentAt: batch.sentCount > 0 ? new Date() : null
			});

			await audit(actor, 'campaign.send', 'newsletter_campaign', campaign.id, {
				recipientCount: recipients.length,
				sentCount: batch.sentCount,
				failedCount: batch.failedCount
			});

			return { campaign: updated!, batch };
		}
	};
}
