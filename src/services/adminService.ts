import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import type { UserRole } from '../db/schema.js';
import { getGameConfig } from '../config/games.js';
import { sendNewsletterBatch, type NewsletterBatchResult } from '../lib/email.js';
import { AppError } from '../lib/errors.js';
import {
	extractTemplateVariables,
	htmlToPlainText,
	renderEmailTemplate,
	sanitizeUploadedEmailHtml,
	slugifyTemplateName
} from '../lib/templateRenderer.js';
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
	emailTemplateRepository as defaultEmailTemplateRepository,
	type EmailTemplateRecord,
	type EmailTemplateRepository
} from '../repositories/emailTemplateRepository.js';
import {
	surveyRepository as defaultSurveyRepository,
	type SurveyQuestionStats,
	type SurveyRepository
} from '../repositories/surveyRepository.js';
import {
	userRepository as defaultUserRepository,
	type UserProfile,
	type UserRepository
} from '../repositories/userRepository.js';

const RESEND_MAX_SCHEDULE_WINDOW_MS = 72 * 60 * 60 * 1000;
const EMAIL_BASIC_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export interface CreateEmailTemplatePayload {
	name: string;
	filename: string;
	description?: string | null;
	defaultSubject: string;
	defaultPreviewText?: string | null;
	htmlContent: string;
}

export interface UpdateEmailTemplatePayload {
	name?: string;
	filename?: string;
	description?: string | null;
	defaultSubject?: string;
	defaultPreviewText?: string | null;
	htmlContent?: string;
}

export interface PreviewEmailTemplateSample {
	nickname?: string;
	name?: string;
	email?: string;
}

export interface PreviewEmailTemplateResult {
	html: string;
	text: string;
	variables: string[];
	injectedUnsubscribeFooter: boolean;
}

export interface CreateCampaignPayload {
	templateId?: string | null;
	subject?: string;
	previewText?: string | null;
	bodyHtml?: string;
	bodyText?: string;
	audienceFilter: string;
	scheduledAt?: string | null;
}

export interface SendCampaignOutcome {
	campaign: NewsletterCampaignRecord;
	batch: NewsletterBatchResult;
}

export interface DispatchDueCampaignsResult {
	processed: number;
	sent: number;
	failed: number;
	details: Array<{
		campaignId: string;
		status: string;
		sentCount: number;
		failedCount: number;
	}>;
}

export interface AdminServiceDeps {
	adminRepo?: AdminRepository;
	userRepo?: UserRepository;
	emailTemplateRepo?: EmailTemplateRepository;
	surveyRepo?: SurveyRepository;
	getUnsubscribeSecret?: () => string;
	getFrontendUrl?: () => string;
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
	listEmailTemplates(): Promise<EmailTemplateRecord[]>;
	getEmailTemplate(id: string): Promise<EmailTemplateRecord>;
	createEmailTemplate(
		actor: AdminActorContext,
		input: CreateEmailTemplatePayload
	): Promise<EmailTemplateRecord>;
	updateEmailTemplate(
		actor: AdminActorContext,
		id: string,
		input: UpdateEmailTemplatePayload
	): Promise<EmailTemplateRecord>;
	deleteEmailTemplate(actor: AdminActorContext, id: string): Promise<void>;
	previewEmailTemplate(
		id: string,
		sample?: PreviewEmailTemplateSample
	): Promise<PreviewEmailTemplateResult>;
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
	cancelScheduledCampaign(
		actor: AdminActorContext,
		campaignId: string
	): Promise<NewsletterCampaignRecord>;
	dispatchDueCampaigns(baseUrl: string): Promise<DispatchDueCampaignsResult>;
	getSurveyInsights(): Promise<SurveyQuestionStats[]>;
	deleteSurveyBucket(actor: AdminActorContext, bucketId: string): Promise<void>;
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
	if (trimmed.startsWith('emails:')) {
		const emails = trimmed
			.slice(7)
			.split(',')
			.map((item) => item.trim().toLowerCase())
			.filter((item) => item.length > 0);
		if (emails.length === 0) {
			throw new AppError(400, 'VALIDATION_ERROR', 'Inserisci almeno un indirizzo email valido');
		}
		const uniqueEmails = [...new Set(emails)];
		if (uniqueEmails.length > 200) {
			throw new AppError(400, 'VALIDATION_ERROR', 'Massimo 200 email specifiche per campagna');
		}
		for (const email of uniqueEmails) {
			if (!EMAIL_BASIC_REGEX.test(email)) {
				throw new AppError(400, 'VALIDATION_ERROR', `Email non valida nel filtro: ${email}`);
			}
		}
		return `emails:${uniqueEmails.join(',')}`;
	}
	throw new AppError(400, 'VALIDATION_ERROR', 'Filtro audience non valido');
}

function buildBackendOneClickUnsubscribeUrl(baseUrl: string, token: string): string {
	const cleanBase = baseUrl.replace(/\/+$/, '');
	return `${cleanBase}/api/v1/unsubscribe?token=${encodeURIComponent(token)}`;
}

function buildFrontendUnsubscribeUrl(frontendUrl: string, token: string): string {
	const cleanFrontend = frontendUrl.replace(/\/+$/, '');
	return `${cleanFrontend}/disiscrizione?token=${encodeURIComponent(token)}`;
}

function buildFrontendUnsubscribeFormUrl(frontendUrl: string): string {
	const cleanFrontend = frontendUrl.replace(/\/+$/, '');
	return `${cleanFrontend}/disiscrizione`;
}

export function createAdminService(deps: AdminServiceDeps = {}): AdminService {
	const adminRepo = deps.adminRepo ?? defaultAdminRepository;
	const userRepo = deps.userRepo ?? defaultUserRepository;
	const emailTemplateRepo = deps.emailTemplateRepo ?? defaultEmailTemplateRepository;
	const surveyRepo = deps.surveyRepo ?? defaultSurveyRepository;
	const hashPasswordFn = deps.hashPasswordFn ?? hashPassword;
	const sendNewsletterFn = deps.sendNewsletterFn ?? sendNewsletterBatch;
	const getFrontendUrl = deps.getFrontendUrl ?? (() => 'https://www.console-eureka-2100.com');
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

	function buildRecipientMessages(
		campaign: NewsletterCampaignRecord,
		recipients: Array<{ userId: string; email: string; nickname: string }>,
		baseUrl: string,
		scheduledAtIso?: string | null
	) {
		const secret = getSecret();
		const frontendUrl = getFrontendUrl().replace(/\/+$/, '');
		const unsubscribeFormUrl = buildFrontendUnsubscribeFormUrl(frontendUrl);

		return recipients.map((r) => {
			const token = createUnsubscribeToken(r.userId, r.email, secret);
			return {
				to: r.email,
				subject: campaign.subject,
				previewText: campaign.previewText,
				bodyHtml: campaign.bodyHtml,
				bodyText: campaign.bodyText,
				nickname: r.nickname,
				name: r.nickname,
				unsubscribeUrl: buildFrontendUnsubscribeUrl(frontendUrl, token),
				listUnsubscribeUrl: buildBackendOneClickUnsubscribeUrl(baseUrl, token),
				unsubscribeFormUrl,
				siteUrl: frontendUrl,
				...(scheduledAtIso ? { scheduledAt: scheduledAtIso } : {})
			};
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

		async listEmailTemplates(): Promise<EmailTemplateRecord[]> {
			return emailTemplateRepo.list();
		},

		async getEmailTemplate(id: string): Promise<EmailTemplateRecord> {
			const tpl = await emailTemplateRepo.getById(id);
			if (!tpl) {
				throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template HTML non trovato');
			}
			return tpl;
		},

		async createEmailTemplate(
			actor: AdminActorContext,
			input: CreateEmailTemplatePayload
		): Promise<EmailTemplateRecord> {
			const sanitizedHtml = sanitizeUploadedEmailHtml(input.htmlContent);
			if (sanitizedHtml.length < 10) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Il file HTML è vuoto o non valido');
			}
			const variables = extractTemplateVariables(sanitizedHtml);
			const slug = `${slugifyTemplateName(input.name)}-${randomUUID().slice(0, 6)}`;
			const created = await emailTemplateRepo.create({
				name: input.name.trim(),
				slug,
				filename: input.filename.trim() || `${slug}.html`,
				description: input.description?.trim() || null,
				defaultSubject: input.defaultSubject.trim(),
				defaultPreviewText: input.defaultPreviewText?.trim() || null,
				htmlContent: sanitizedHtml,
				variables,
				createdByUserId: actor.userId
			});

			await audit(actor, 'email_template.create', 'email_template', created.id, {
				name: created.name,
				filename: created.filename,
				variables
			});

			return created;
		},

		async updateEmailTemplate(
			actor: AdminActorContext,
			id: string,
			input: UpdateEmailTemplatePayload
		): Promise<EmailTemplateRecord> {
			const existing = await emailTemplateRepo.getById(id);
			if (!existing) {
				throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template HTML non trovato');
			}

			let sanitizedHtml: string | undefined;
			let variables: string[] | undefined;
			if (input.htmlContent !== undefined) {
				sanitizedHtml = sanitizeUploadedEmailHtml(input.htmlContent);
				if (sanitizedHtml.length < 10) {
					throw new AppError(400, 'VALIDATION_ERROR', 'Il contenuto HTML non è valido');
				}
				variables = extractTemplateVariables(sanitizedHtml);
			}

			const updated = await emailTemplateRepo.update(id, {
				...(input.name !== undefined ? { name: input.name.trim() } : {}),
				...(input.filename !== undefined ? { filename: input.filename.trim() } : {}),
				...(input.description !== undefined
					? { description: input.description?.trim() || null }
					: {}),
				...(input.defaultSubject !== undefined
					? { defaultSubject: input.defaultSubject.trim() }
					: {}),
				...(input.defaultPreviewText !== undefined
					? { defaultPreviewText: input.defaultPreviewText?.trim() || null }
					: {}),
				...(sanitizedHtml !== undefined ? { htmlContent: sanitizedHtml } : {}),
				...(variables !== undefined ? { variables } : {})
			});

			if (!updated) {
				throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template HTML non trovato');
			}

			await audit(actor, 'email_template.update', 'email_template', updated.id, {
				name: updated.name
			});

			return updated;
		},

		async deleteEmailTemplate(actor: AdminActorContext, id: string): Promise<void> {
			const deleted = await emailTemplateRepo.delete(id);
			if (!deleted) {
				throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template HTML non trovato');
			}
			await audit(actor, 'email_template.delete', 'email_template', id);
		},

		async previewEmailTemplate(
			id: string,
			sample: PreviewEmailTemplateSample = {}
		): Promise<PreviewEmailTemplateResult> {
			const tpl = await emailTemplateRepo.getById(id);
			if (!tpl) {
				throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template HTML non trovato');
			}
			const frontendUrl = getFrontendUrl().replace(/\/+$/, '');
			const rendered = renderEmailTemplate(tpl.htmlContent, {
				nickname: sample.nickname?.trim() || 'Giocatore2100',
				name: sample.name?.trim() || sample.nickname?.trim() || 'Marco',
				email: sample.email?.trim() || 'anteprima@console-eureka-2100.com',
				unsubscribeUrl: `${frontendUrl}/disiscrizione?token=anteprima-token-esempio`,
				unsubscribeFormUrl: `${frontendUrl}/disiscrizione`,
				siteUrl: frontendUrl
			});
			return {
				html: rendered.html,
				text: rendered.text,
				variables: tpl.variables,
				injectedUnsubscribeFooter: rendered.injectedUnsubscribeFooter
			};
		},

		async listCampaigns(): Promise<NewsletterCampaignRecord[]> {
			return adminRepo.listCampaigns();
		},

		async createCampaign(
			actor: AdminActorContext,
			input: CreateCampaignPayload
		): Promise<NewsletterCampaignRecord> {
			const audienceFilter = validateAudienceFilter(input.audienceFilter);
			let resolvedSubject = input.subject?.trim() ?? '';
			let resolvedPreviewText = input.previewText?.trim() || null;
			let resolvedBodyHtml = input.bodyHtml?.trim() ?? '';
			let resolvedBodyText = input.bodyText?.trim() ?? '';
			let resolvedTemplateId: string | null = null;

			if (input.templateId) {
				const tpl = await emailTemplateRepo.getById(input.templateId);
				if (!tpl) {
					throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template HTML non trovato');
				}
				resolvedTemplateId = tpl.id;
				if (!resolvedSubject) resolvedSubject = tpl.defaultSubject;
				if (resolvedPreviewText === null && tpl.defaultPreviewText) {
					resolvedPreviewText = tpl.defaultPreviewText;
				}
				if (!resolvedBodyHtml) resolvedBodyHtml = tpl.htmlContent;
				if (!resolvedBodyText) {
					resolvedBodyText = htmlToPlainText(resolvedBodyHtml) || resolvedSubject;
				}
			}

			if (resolvedSubject.length < 2) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Oggetto campagna obbligatorio');
			}
			if (resolvedBodyHtml.length < 5) {
				throw new AppError(
					400,
					'VALIDATION_ERROR',
					'Corpo HTML o template obbligatorio per creare la campagna'
				);
			}
			if (resolvedBodyText.length < 2) {
				resolvedBodyText = htmlToPlainText(resolvedBodyHtml) || resolvedSubject;
			}

			let scheduledDate: Date | null = null;
			if (input.scheduledAt) {
				const parsed = new Date(input.scheduledAt);
				if (Number.isNaN(parsed.getTime())) {
					throw new AppError(400, 'VALIDATION_ERROR', 'Data di pianificazione non valida');
				}
				if (parsed.getTime() < Date.now() - 60_000) {
					throw new AppError(
						400,
						'VALIDATION_ERROR',
						'La data di pianificazione deve essere nel futuro'
					);
				}
				scheduledDate = parsed;
			}

			const campaign = await adminRepo.createCampaign({
				templateId: resolvedTemplateId,
				subject: resolvedSubject,
				previewText: resolvedPreviewText,
				bodyHtml: sanitizeUploadedEmailHtml(resolvedBodyHtml),
				bodyText: resolvedBodyText,
				audienceFilter,
				scheduledAt: scheduledDate,
				createdByUserId: actor.userId
			});

			await audit(actor, 'campaign.create', 'newsletter_campaign', campaign.id, {
				subject: campaign.subject,
				audienceFilter,
				templateId: resolvedTemplateId,
				scheduledAt: campaign.scheduledAt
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
			const frontendUrl = getFrontendUrl().replace(/\/+$/, '');
			const result = await sendNewsletterFn([
				{
					to: cleanTestEmail,
					subject: `[TEST] ${campaign.subject}`,
					previewText: campaign.previewText,
					bodyHtml: campaign.bodyHtml,
					bodyText: campaign.bodyText,
					nickname: actor.email.split('@')[0] || 'Admin',
					name: actor.email.split('@')[0] || 'Admin',
					unsubscribeUrl: buildFrontendUnsubscribeUrl(frontendUrl, token),
					listUnsubscribeUrl: buildBackendOneClickUnsubscribeUrl(baseUrl, token),
					unsubscribeFormUrl: buildFrontendUnsubscribeFormUrl(frontendUrl),
					siteUrl: frontendUrl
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
			if (
				campaign.status === 'sent' ||
				campaign.status === 'sending' ||
				campaign.status === 'scheduled' ||
				campaign.status === 'scheduled_provider'
			) {
				throw new AppError(
					409,
					'CAMPAIGN_ALREADY_SENT',
					'Questa campagna è già stata inviata o pianificata'
				);
			}

			const recipients = await adminRepo.listCampaignRecipients(campaign.audienceFilter);
			if (recipients.length === 0) {
				throw new AppError(
					400,
					'NO_RECIPIENTS',
					'Nessun destinatario verificato con opt-in marketing trovato per questa audience'
				);
			}

			// Hybrid scheduling: Resend native scheduled_at within 72h, DB + Cron beyond 72h
			if (campaign.scheduledAt) {
				const scheduledDate = new Date(campaign.scheduledAt);
				const diffMs = scheduledDate.getTime() - Date.now();
				if (diffMs > 60_000) {
					if (diffMs <= RESEND_MAX_SCHEDULE_WINDOW_MS) {
						await adminRepo.updateCampaignStatus(campaign.id, {
							status: 'sending',
							recipientCount: recipients.length
						});
						const messages = buildRecipientMessages(
							campaign,
							recipients,
							baseUrl,
							scheduledDate.toISOString()
						);
						const batch = await sendNewsletterFn(messages);
						const nextStatus = batch.sentCount > 0 ? 'scheduled_provider' : 'failed';
						const updated = await adminRepo.updateCampaignStatus(campaign.id, {
							status: nextStatus,
							recipientCount: recipients.length,
							sentCount: batch.sentCount,
							failedCount: batch.failedCount,
							resendBatchIds: batch.batchIds && batch.batchIds.length > 0 ? batch.batchIds : null,
							errorSummary: batch.errors.length > 0 ? batch.errors.join('; ') : null
						});
						await audit(actor, 'campaign.schedule_provider', 'newsletter_campaign', campaign.id, {
							scheduledAt: campaign.scheduledAt,
							recipientCount: recipients.length,
							sentCount: batch.sentCount,
							failedCount: batch.failedCount
						});
						return { campaign: updated!, batch };
					}

					const updated = await adminRepo.updateCampaignStatus(campaign.id, {
						status: 'scheduled',
						recipientCount: recipients.length,
						scheduledAt: scheduledDate
					});
					await audit(actor, 'campaign.schedule', 'newsletter_campaign', campaign.id, {
						scheduledAt: campaign.scheduledAt,
						recipientCount: recipients.length
					});
					return {
						campaign: updated!,
						batch: { sentCount: 0, failedCount: 0, errors: [] }
					};
				}
			}

			await adminRepo.updateCampaignStatus(campaign.id, {
				status: 'sending',
				recipientCount: recipients.length
			});

			const messages = buildRecipientMessages(campaign, recipients, baseUrl);
			const batch = await sendNewsletterFn(messages);
			const nextStatus = batch.sentCount > 0 ? 'sent' : 'failed';
			const updated = await adminRepo.updateCampaignStatus(campaign.id, {
				status: nextStatus,
				recipientCount: recipients.length,
				sentCount: batch.sentCount,
				failedCount: batch.failedCount,
				resendBatchIds: batch.batchIds && batch.batchIds.length > 0 ? batch.batchIds : null,
				errorSummary: batch.errors.length > 0 ? batch.errors.join('; ') : null,
				sentAt: batch.sentCount > 0 ? new Date() : null
			});

			await audit(actor, 'campaign.send', 'newsletter_campaign', campaign.id, {
				recipientCount: recipients.length,
				sentCount: batch.sentCount,
				failedCount: batch.failedCount
			});

			return { campaign: updated!, batch };
		},

		async cancelScheduledCampaign(
			actor: AdminActorContext,
			campaignId: string
		): Promise<NewsletterCampaignRecord> {
			const campaign = await adminRepo.getCampaignById(campaignId);
			if (!campaign) {
				throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campagna non trovata');
			}
			if (campaign.status !== 'scheduled') {
				throw new AppError(
					409,
					'CAMPAIGN_NOT_CANCELLABLE',
					'Solo le campagne in attesa pianificate su DB (oltre 72h) possono essere annullate'
				);
			}
			const updated = await adminRepo.updateCampaignStatus(campaign.id, {
				status: 'cancelled'
			});
			await audit(actor, 'campaign.cancel', 'newsletter_campaign', campaign.id);
			return updated!;
		},

		async dispatchDueCampaigns(baseUrl: string): Promise<DispatchDueCampaignsResult> {
			if (!adminRepo.listDueScheduledCampaigns) {
				return { processed: 0, sent: 0, failed: 0, details: [] };
			}
			const dueCampaigns = await adminRepo.listDueScheduledCampaigns(new Date());
			const details: DispatchDueCampaignsResult['details'] = [];
			let sent = 0;
			let failed = 0;

			for (const campaign of dueCampaigns) {
				const recipients = await adminRepo.listCampaignRecipients(campaign.audienceFilter);
				if (recipients.length === 0) {
					await adminRepo.updateCampaignStatus(campaign.id, {
						status: 'failed',
						recipientCount: 0,
						sentCount: 0,
						failedCount: 0,
						errorSummary: 'Nessun destinatario opt-in trovato al momento dell’invio pianificato'
					});
					failed += 1;
					details.push({ campaignId: campaign.id, status: 'failed', sentCount: 0, failedCount: 0 });
					continue;
				}

				await adminRepo.updateCampaignStatus(campaign.id, {
					status: 'sending',
					recipientCount: recipients.length
				});

				const messages = buildRecipientMessages(campaign, recipients, baseUrl);
				const batch = await sendNewsletterFn(messages);
				const nextStatus = batch.sentCount > 0 ? 'sent' : 'failed';

				await adminRepo.updateCampaignStatus(campaign.id, {
					status: nextStatus,
					recipientCount: recipients.length,
					sentCount: batch.sentCount,
					failedCount: batch.failedCount,
					resendBatchIds: batch.batchIds && batch.batchIds.length > 0 ? batch.batchIds : null,
					errorSummary: batch.errors.length > 0 ? batch.errors.join('; ') : null,
					sentAt: batch.sentCount > 0 ? new Date() : null
				});

				await adminRepo.insertAuditLog({
					actorUserId: null,
					actorLabel: 'system:cron',
					action: 'campaign.cron_dispatch',
					targetType: 'newsletter_campaign',
					targetId: campaign.id,
					metadata: {
						recipientCount: recipients.length,
						sentCount: batch.sentCount,
						failedCount: batch.failedCount
					}
				});

				if (nextStatus === 'sent') {
					sent += 1;
				} else {
					failed += 1;
				}
				details.push({
					campaignId: campaign.id,
					status: nextStatus,
					sentCount: batch.sentCount,
					failedCount: batch.failedCount
				});
			}

			return {
				processed: dueCampaigns.length,
				sent,
				failed,
				details
			};
		},

		async getSurveyInsights(): Promise<SurveyQuestionStats[]> {
			return surveyRepo.exportAllStats();
		},

		async deleteSurveyBucket(actor: AdminActorContext, bucketId: string): Promise<void> {
			const deleted = await surveyRepo.deleteBucket(bucketId);
			if (!deleted) {
				throw new AppError(404, 'SURVEY_BUCKET_NOT_FOUND', 'Risposta Survey non trovata');
			}
			await audit(actor, 'survey.bucket_delete', 'survey_answer_bucket', bucketId);
		}
	};
}
