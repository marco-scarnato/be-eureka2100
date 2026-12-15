import { and, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { GAME_REGISTRY } from '../config/games.js';
import { CURRENT_PRIVACY_POLICY_VERSION } from '../config/privacy.js';
import { getDb, type AppDatabase } from '../db/index.js';
import {
	accounts,
	adminAuditLogs,
	gamePlayStats,
	leaderboardEntries,
	newsletterCampaigns,
	surveyAnswerBuckets,
	users,
	type UserRole
} from '../db/schema.js';
import { toUserProfile, type UserProfile } from './userRepository.js';

export interface DailyCountPoint {
	date: string;
	count: number;
}

export interface GameAnalyticsRow {
	gameId: string;
	title: string;
	mode: string;
	modeLabel: string;
	metricUnit: 'points' | 'seconds';
	sortDirection: 'asc' | 'desc';
	playersCount: number;
	totalAttempts: number;
	topScore: number | null;
}

export interface GameSummaryRow {
	gameId: string;
	title: string;
	category: string;
	playsCount: number;
	playersCount: number;
	totalAttempts: number;
}

export interface AnalyticsOverview {
	users: {
		total: number;
		verified: number;
		marketingOptIn: number;
		marketingOptInVerified: number;
		adminsCount: number;
		signupsLast7Days: number;
		signupsLast30Days: number;
		dailySignups: DailyCountPoint[];
	};
	games: {
		totalScoresCount: number;
		totalAttemptsCount: number;
		totalPlaysCount?: number;
		byGame?: GameSummaryRow[];
		byMode: GameAnalyticsRow[];
	};
	survey?: {
		totalVotes: number;
		questionsCount: number;
		uniqueBuckets: number;
	};
	campaigns: {
		total: number;
		sent: number;
		scheduled?: number;
	};
}

export interface AdminUsersQuery {
	search?: string;
	role?: UserRole;
	emailVerified?: boolean;
	marketingOptIn?: boolean;
	page: number;
	pageSize: number;
}

export interface AdminUserSummary extends UserProfile {
	scoresCount: number;
}

export interface AdminUserScoreItem {
	id: string;
	gameId: string;
	mode: string;
	score: number;
	attemptsCount: number;
	achievedAt: string;
}

export interface AdminUserDetail {
	user: UserProfile;
	scores: AdminUserScoreItem[];
}

export interface NewsletterCampaignRecord {
	id: string;
	templateId: string | null;
	subject: string;
	previewText: string | null;
	bodyHtml: string;
	bodyText: string;
	audienceFilter: string;
	status: string;
	scheduledAt: string | null;
	resendBatchIds: string[] | null;
	recipientCount: number;
	sentCount: number;
	failedCount: number;
	errorSummary: string | null;
	createdByUserId: string | null;
	sentAt: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface CampaignRecipient {
	userId: string;
	email: string;
	nickname: string;
}

export interface AdminAuditLogRecord {
	id: string;
	actorUserId: string | null;
	actorLabel: string;
	action: string;
	targetType: string;
	targetId: string | null;
	metadata: Record<string, unknown> | null;
	createdAt: string;
}

export interface CreateAdminUserInput {
	email: string;
	passwordHash: string;
	nickname: string;
	role: 'admin' | 'super_admin';
}

export interface CreateCampaignInput {
	templateId?: string | null;
	subject: string;
	previewText?: string | null;
	bodyHtml: string;
	bodyText: string;
	audienceFilter: string;
	status?: string;
	scheduledAt?: Date | null;
	createdByUserId: string | null;
}

export interface UpdateCampaignStatusInput {
	status: string;
	scheduledAt?: Date | null;
	resendBatchIds?: string[] | null;
	recipientCount?: number;
	sentCount?: number;
	failedCount?: number;
	errorSummary?: string | null;
	sentAt?: Date | null;
}

export interface InsertAuditLogInput {
	actorUserId: string | null;
	actorLabel: string;
	action: string;
	targetType: string;
	targetId?: string | null;
	metadata?: Record<string, unknown> | null;
}

export interface AdminRepository {
	getAnalyticsOverview(): Promise<AnalyticsOverview>;
	listUsers(query: AdminUsersQuery): Promise<{ total: number; users: AdminUserSummary[] }>;
	getUserDetail(userId: string): Promise<AdminUserDetail | null>;
	deleteLeaderboardEntry(entryId: string): Promise<boolean>;
	listAdmins(): Promise<UserProfile[]>;
	findUserByEmail(email: string): Promise<UserProfile | null>;
	updateUserRole(userId: string, role: UserRole): Promise<UserProfile | null>;
	countSuperAdmins(): Promise<number>;
	createAdminUser(input: CreateAdminUserInput): Promise<UserProfile>;
	createCampaign(input: CreateCampaignInput): Promise<NewsletterCampaignRecord>;
	listCampaigns(): Promise<NewsletterCampaignRecord[]>;
	listDueScheduledCampaigns?(now: Date): Promise<NewsletterCampaignRecord[]>;
	getCampaignById(campaignId: string): Promise<NewsletterCampaignRecord | null>;
	updateCampaignStatus(
		campaignId: string,
		input: UpdateCampaignStatusInput
	): Promise<NewsletterCampaignRecord | null>;
	listCampaignRecipients(audienceFilter: string): Promise<CampaignRecipient[]>;
	insertAuditLog(input: InsertAuditLogInput): Promise<void>;
	listAuditLogs(limit?: number): Promise<AdminAuditLogRecord[]>;
}

function toCampaignRecord(row: typeof newsletterCampaigns.$inferSelect): NewsletterCampaignRecord {
	return {
		id: row.id,
		templateId: row.templateId ?? null,
		subject: row.subject,
		previewText: row.previewText ?? null,
		bodyHtml: row.bodyHtml,
		bodyText: row.bodyText,
		audienceFilter: row.audienceFilter,
		status: row.status,
		scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
		resendBatchIds: Array.isArray(row.resendBatchIds) ? row.resendBatchIds : null,
		recipientCount: row.recipientCount,
		sentCount: row.sentCount,
		failedCount: row.failedCount,
		errorSummary: row.errorSummary ?? null,
		createdByUserId: row.createdByUserId ?? null,
		sentAt: row.sentAt ? row.sentAt.toISOString() : null,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString()
	};
}

function toAuditRecord(row: typeof adminAuditLogs.$inferSelect): AdminAuditLogRecord {
	return {
		id: row.id,
		actorUserId: row.actorUserId ?? null,
		actorLabel: row.actorLabel,
		action: row.action,
		targetType: row.targetType,
		targetId: row.targetId ?? null,
		metadata: row.metadata ?? null,
		createdAt: row.createdAt.toISOString()
	};
}

export function createAdminRepository(dbProvider: () => AppDatabase = getDb): AdminRepository {
	return {
		async getAnalyticsOverview(): Promise<AnalyticsOverview> {
			const db = dbProvider();
			const now = Date.now();
			const cutoff7d = new Date(now - 7 * 86_400_000);
			const cutoff30d = new Date(now - 30 * 86_400_000);

			const [userStats] = await db
				.select({
					total: sql<number>`count(*)::int`,
					verified: sql<number>`count(*) filter (where ${users.emailVerified} = true)::int`,
					marketingOptIn: sql<number>`count(*) filter (where ${users.marketingOptIn} = true)::int`,
					marketingOptInVerified: sql<number>`count(*) filter (where ${users.marketingOptIn} = true and ${users.emailVerified} = true)::int`,
					adminsCount: sql<number>`count(*) filter (where ${users.role} in ('admin', 'super_admin'))::int`,
					signupsLast7Days: sql<number>`count(*) filter (where ${users.createdAt} >= ${cutoff7d})::int`,
					signupsLast30Days: sql<number>`count(*) filter (where ${users.createdAt} >= ${cutoff30d})::int`
				})
				.from(users);

			const dailyRows = await db
				.select({
					date: sql<string>`to_char(date_trunc('day', ${users.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`,
					count: sql<number>`count(*)::int`
				})
				.from(users)
				.where(gte(users.createdAt, cutoff30d))
				.groupBy(sql`date_trunc('day', ${users.createdAt} at time zone 'UTC')`)
				.orderBy(sql`date_trunc('day', ${users.createdAt} at time zone 'UTC') asc`);

			const lbRows = await db
				.select({
					gameId: leaderboardEntries.gameId,
					mode: leaderboardEntries.mode,
					playersCount: sql<number>`count(*)::int`,
					totalAttempts: sql<number>`coalesce(sum(${leaderboardEntries.attemptsCount}), 0)::int`,
					maxScore: sql<number | null>`max(${leaderboardEntries.score})`,
					minScore: sql<number | null>`min(${leaderboardEntries.score})`
				})
				.from(leaderboardEntries)
				.groupBy(leaderboardEntries.gameId, leaderboardEntries.mode);

			const lbMap = new Map(lbRows.map((row) => [`${row.gameId}::${row.mode}`, row]));
			const byMode: GameAnalyticsRow[] = [];
			let totalScoresCount = 0;
			let totalAttemptsCount = 0;

			for (const game of GAME_REGISTRY) {
				for (const modeCfg of game.modes) {
					const hit = lbMap.get(`${game.gameId}::${modeCfg.mode}`);
					const playersCount = hit?.playersCount ?? 0;
					const totalAttempts = hit?.totalAttempts ?? 0;
					totalScoresCount += playersCount;
					totalAttemptsCount += totalAttempts;

					byMode.push({
						gameId: game.gameId,
						title: game.title,
						mode: modeCfg.mode,
						modeLabel: modeCfg.label,
						metricUnit: modeCfg.metricUnit,
						sortDirection: modeCfg.sortDirection,
						playersCount,
						totalAttempts,
						topScore: hit ? (modeCfg.sortDirection === 'asc' ? hit.minScore : hit.maxScore) : null
					});
				}
			}

			const [playStatsRows, surveyStatsRow, campaignStats] = await Promise.all([
				db
					.select({
						gameId: gamePlayStats.gameId,
						playsCount: gamePlayStats.playsCount
					})
					.from(gamePlayStats),
				db
					.select({
						totalVotes: sql<number>`coalesce(sum(${surveyAnswerBuckets.votesCount}), 0)::int`,
						questionsCount: sql<number>`count(distinct ${surveyAnswerBuckets.questionId})::int`,
						uniqueBuckets: sql<number>`count(*)::int`
					})
					.from(surveyAnswerBuckets),
				db
					.select({
						total: sql<number>`count(*)::int`,
						sent: sql<number>`count(*) filter (where ${newsletterCampaigns.status} = 'sent')::int`,
						scheduled: sql<number>`count(*) filter (where ${newsletterCampaigns.status} in ('scheduled', 'scheduled_provider'))::int`
					})
					.from(newsletterCampaigns)
			]);

			const playMap = new Map(playStatsRows.map((r) => [r.gameId, r.playsCount]));
			const byGame: GameSummaryRow[] = GAME_REGISTRY.map((game) => {
				const modeRows = byMode.filter((m) => m.gameId === game.gameId);
				const playersCount = modeRows.reduce((sum, m) => sum + m.playersCount, 0);
				const totalAttempts = modeRows.reduce((sum, m) => sum + m.totalAttempts, 0);
				const playsCount = Math.max(playMap.get(game.gameId) ?? 0, totalAttempts);
				return {
					gameId: game.gameId,
					title: game.title,
					category: game.category,
					playsCount,
					playersCount,
					totalAttempts
				};
			}).sort((a, b) => b.playsCount - a.playsCount || b.playersCount - a.playersCount);

			const totalPlaysCount = byGame.reduce((sum, g) => sum + g.playsCount, 0);
			const surveySummary = surveyStatsRow[0];
			const campSummary = campaignStats[0];

			return {
				users: {
					total: userStats?.total ?? 0,
					verified: userStats?.verified ?? 0,
					marketingOptIn: userStats?.marketingOptIn ?? 0,
					marketingOptInVerified: userStats?.marketingOptInVerified ?? 0,
					adminsCount: userStats?.adminsCount ?? 0,
					signupsLast7Days: userStats?.signupsLast7Days ?? 0,
					signupsLast30Days: userStats?.signupsLast30Days ?? 0,
					dailySignups: dailyRows
				},
				games: {
					totalScoresCount,
					totalAttemptsCount,
					totalPlaysCount,
					byGame,
					byMode
				},
				survey: {
					totalVotes: surveySummary?.totalVotes ?? 0,
					questionsCount: surveySummary?.questionsCount ?? 0,
					uniqueBuckets: surveySummary?.uniqueBuckets ?? 0
				},
				campaigns: {
					total: campSummary?.total ?? 0,
					sent: campSummary?.sent ?? 0,
					scheduled: campSummary?.scheduled ?? 0
				}
			};
		},

		async listUsers(query: AdminUsersQuery): Promise<{ total: number; users: AdminUserSummary[] }> {
			const db = dbProvider();
			const conditions: SQL[] = [];

			if (query.search && query.search.trim().length > 0) {
				const escaped = query.search.trim().replace(/[\\%_]/g, '\\$&');
				const pattern = `%${escaped}%`;
				const searchCond = or(ilike(users.email, pattern), ilike(users.nickname, pattern));
				if (searchCond) {
					conditions.push(searchCond);
				}
			}
			if (query.role) {
				conditions.push(eq(users.role, query.role));
			}
			if (query.emailVerified !== undefined) {
				conditions.push(eq(users.emailVerified, query.emailVerified));
			}
			if (query.marketingOptIn !== undefined) {
				conditions.push(eq(users.marketingOptIn, query.marketingOptIn));
			}

			const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

			const [countRow] = await db
				.select({ total: sql<number>`count(*)::int` })
				.from(users)
				.where(whereClause);

			const rows = await db
				.select()
				.from(users)
				.where(whereClause)
				.orderBy(desc(users.createdAt))
				.limit(query.pageSize)
				.offset((query.page - 1) * query.pageSize);

			const userIds = rows.map((r) => r.id);
			const scoreCountsMap = new Map<string, number>();

			if (userIds.length > 0) {
				const countRows = await db
					.select({
						userId: leaderboardEntries.userId,
						count: sql<number>`count(*)::int`
					})
					.from(leaderboardEntries)
					.where(inArray(leaderboardEntries.userId, userIds))
					.groupBy(leaderboardEntries.userId);
				for (const cr of countRows) {
					scoreCountsMap.set(cr.userId, cr.count);
				}
			}

			return {
				total: countRow?.total ?? 0,
				users: rows.map((row) => ({
					...toUserProfile(row),
					scoresCount: scoreCountsMap.get(row.id) ?? 0
				}))
			};
		},

		async getUserDetail(userId: string): Promise<AdminUserDetail | null> {
			const db = dbProvider();
			const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
			if (!userRow) {
				return null;
			}

			const scoreRows = await db
				.select()
				.from(leaderboardEntries)
				.where(eq(leaderboardEntries.userId, userId))
				.orderBy(desc(leaderboardEntries.achievedAt));

			return {
				user: toUserProfile(userRow),
				scores: scoreRows.map((s) => ({
					id: s.id,
					gameId: s.gameId,
					mode: s.mode,
					score: s.score,
					attemptsCount: s.attemptsCount,
					achievedAt: s.achievedAt.toISOString()
				}))
			};
		},

		async deleteLeaderboardEntry(entryId: string): Promise<boolean> {
			const db = dbProvider();
			const deleted = await db
				.delete(leaderboardEntries)
				.where(eq(leaderboardEntries.id, entryId))
				.returning({ id: leaderboardEntries.id });
			return deleted.length > 0;
		},

		async listAdmins(): Promise<UserProfile[]> {
			const db = dbProvider();
			const rows = await db
				.select()
				.from(users)
				.where(inArray(users.role, ['admin', 'super_admin']))
				.orderBy(desc(users.createdAt));
			return rows.map(toUserProfile);
		},

		async findUserByEmail(email: string): Promise<UserProfile | null> {
			const db = dbProvider();
			const [row] = await db
				.select()
				.from(users)
				.where(sql`lower(${users.email}) = lower(${email})`)
				.limit(1);
			return row ? toUserProfile(row) : null;
		},

		async updateUserRole(userId: string, role: UserRole): Promise<UserProfile | null> {
			const db = dbProvider();
			const [updated] = await db
				.update(users)
				.set({ role, updatedAt: new Date() })
				.where(eq(users.id, userId))
				.returning();
			return updated ? toUserProfile(updated) : null;
		},

		async countSuperAdmins(): Promise<number> {
			const db = dbProvider();
			const [row] = await db
				.select({ total: sql<number>`count(*)::int` })
				.from(users)
				.where(eq(users.role, 'super_admin'));
			return row?.total ?? 0;
		},

		async createAdminUser(input: CreateAdminUserInput): Promise<UserProfile> {
			const db = dbProvider();
			const userId = randomUUID();
			const now = new Date();

			const created = await db.transaction(async (tx) => {
				const [userRow] = await tx
					.insert(users)
					.values({
						id: userId,
						name: input.nickname,
						email: input.email.toLowerCase(),
						emailVerified: true,
						nickname: input.nickname,
						nicknameConfirmed: true,
						role: input.role,
						privacyAccepted: true,
						privacyAcceptedAt: now,
						privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
						marketingOptIn: false,
						createdAt: now,
						updatedAt: now
					})
					.returning();

				await tx.insert(accounts).values({
					id: randomUUID(),
					accountId: userId,
					providerId: 'credential',
					userId,
					password: input.passwordHash,
					createdAt: now,
					updatedAt: now
				});

				return userRow!;
			});

			return toUserProfile(created);
		},

		async createCampaign(input: CreateCampaignInput): Promise<NewsletterCampaignRecord> {
			const db = dbProvider();
			const [row] = await db
				.insert(newsletterCampaigns)
				.values({
					templateId: input.templateId ?? null,
					subject: input.subject,
					previewText: input.previewText ?? null,
					bodyHtml: input.bodyHtml,
					bodyText: input.bodyText,
					audienceFilter: input.audienceFilter,
					createdByUserId: input.createdByUserId,
					status: input.status ?? 'draft',
					scheduledAt: input.scheduledAt ?? null
				})
				.returning();
			return toCampaignRecord(row!);
		},

		async listCampaigns(): Promise<NewsletterCampaignRecord[]> {
			const db = dbProvider();
			const rows = await db
				.select()
				.from(newsletterCampaigns)
				.orderBy(desc(newsletterCampaigns.createdAt))
				.limit(50);
			return rows.map(toCampaignRecord);
		},

		async listDueScheduledCampaigns(now: Date): Promise<NewsletterCampaignRecord[]> {
			const db = dbProvider();
			const rows = await db
				.select()
				.from(newsletterCampaigns)
				.where(
					and(
						eq(newsletterCampaigns.status, 'scheduled'),
						lte(newsletterCampaigns.scheduledAt, now)
					)
				)
				.orderBy(newsletterCampaigns.scheduledAt);
			return rows.map(toCampaignRecord);
		},

		async getCampaignById(campaignId: string): Promise<NewsletterCampaignRecord | null> {
			const db = dbProvider();
			const [row] = await db
				.select()
				.from(newsletterCampaigns)
				.where(eq(newsletterCampaigns.id, campaignId))
				.limit(1);
			return row ? toCampaignRecord(row) : null;
		},

		async updateCampaignStatus(
			campaignId: string,
			input: UpdateCampaignStatusInput
		): Promise<NewsletterCampaignRecord | null> {
			const db = dbProvider();
			const patch: Partial<typeof newsletterCampaigns.$inferInsert> = {
				status: input.status,
				updatedAt: new Date()
			};
			if (input.recipientCount !== undefined) patch.recipientCount = input.recipientCount;
			if (input.sentCount !== undefined) patch.sentCount = input.sentCount;
			if (input.failedCount !== undefined) patch.failedCount = input.failedCount;
			if (input.errorSummary !== undefined) patch.errorSummary = input.errorSummary;
			if (input.sentAt !== undefined) patch.sentAt = input.sentAt;
			if (input.scheduledAt !== undefined) patch.scheduledAt = input.scheduledAt;
			if (input.resendBatchIds !== undefined) patch.resendBatchIds = input.resendBatchIds;

			const [row] = await db
				.update(newsletterCampaigns)
				.set(patch)
				.where(eq(newsletterCampaigns.id, campaignId))
				.returning();
			return row ? toCampaignRecord(row) : null;
		},

		async listCampaignRecipients(audienceFilter: string): Promise<CampaignRecipient[]> {
			const db = dbProvider();
			const baseCond = and(eq(users.marketingOptIn, true), eq(users.emailVerified, true));

			if (audienceFilter.startsWith('game:')) {
				const gameId = audienceFilter.slice(5).trim();
				const rows = await db
					.selectDistinct({
						userId: users.id,
						email: users.email,
						nickname: users.nickname
					})
					.from(users)
					.innerJoin(leaderboardEntries, eq(leaderboardEntries.userId, users.id))
					.where(and(baseCond, eq(leaderboardEntries.gameId, gameId)));
				return rows;
			}

			if (audienceFilter.startsWith('emails:')) {
				const emails = audienceFilter
					.slice(7)
					.split(',')
					.map((item) => item.trim().toLowerCase())
					.filter((item) => item.length > 0);
				if (emails.length === 0) {
					return [];
				}
				return db
					.select({
						userId: users.id,
						email: users.email,
						nickname: users.nickname
					})
					.from(users)
					.where(and(baseCond, inArray(users.email, emails)));
			}

			return db
				.select({
					userId: users.id,
					email: users.email,
					nickname: users.nickname
				})
				.from(users)
				.where(baseCond);
		},

		async insertAuditLog(input: InsertAuditLogInput): Promise<void> {
			const db = dbProvider();
			await db.insert(adminAuditLogs).values({
				actorUserId: input.actorUserId,
				actorLabel: input.actorLabel,
				action: input.action,
				targetType: input.targetType,
				targetId: input.targetId ?? null,
				metadata: input.metadata ?? null
			});
		},

		async listAuditLogs(limit = 50): Promise<AdminAuditLogRecord[]> {
			const db = dbProvider();
			const rows = await db
				.select()
				.from(adminAuditLogs)
				.orderBy(desc(adminAuditLogs.createdAt))
				.limit(limit);
			return rows.map(toAuditRecord);
		}
	};
}

export const adminRepository = createAdminRepository();
