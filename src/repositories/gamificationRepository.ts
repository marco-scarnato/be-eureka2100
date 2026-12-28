import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { SEED_ACHIEVEMENTS, SEED_AVATARS } from '../config/gamificationSeed.js';
import { getDb, type AppDatabase } from '../db/index.js';
import {
	achievements,
	adminAuditLogs,
	avatars,
	leaderboardEntries,
	userAchievements,
	userActivityDays,
	userStreaks,
	users
} from '../db/schema.js';
import {
	advanceStreak,
	hasCompletedAllDailies,
	type UserLeaderboardSnapshotEntry
} from '../lib/gamificationRules.js';
import type { AdminActorContext } from '../middleware/auth.js';

export interface AvatarRecord {
	slug: string;
	nameIt: string;
	nameEn: string;
	stereotypeIt: string;
	stereotypeEn: string;
	assetPath: string;
	accentColor: string;
	unlockAchievementSlug: string | null;
	isActive: boolean;
	sortOrder: number;
	createdAt: Date;
	updatedAt: Date;
}

export interface AchievementRecord {
	id: string;
	slug: string;
	category: string;
	tier: string;
	points: number;
	gameId: string | null;
	mode: string | null;
	ruleType: string;
	threshold: number;
	titleIt: string;
	titleEn: string;
	descriptionIt: string;
	descriptionEn: string;
	iconKey: string;
	rewardAvatarId: string | null;
	isSecret: boolean;
	isActive: boolean;
	sortOrder: number;
	createdAt: Date;
	updatedAt: Date;
}

export interface UserActivityDayRecord {
	userId: string;
	dateKey: string;
	gamesPlayed: string[];
	dailyGamesCompleted: string[];
	matchesCount: number;
	hasAnyGame: boolean;
	hasAllDailies: boolean;
}

export interface UserStreakRecord {
	userId: string;
	anyGameCurrentStreak: number;
	anyGameBestStreak: number;
	anyGameLastDateKey: string | null;
	allDailiesCurrentStreak: number;
	allDailiesBestStreak: number;
	allDailiesLastDateKey: string | null;
	totalActiveDays: number;
	totalDailySweeps: number;
	totalMatchesCompleted: number;
	retroactiveSyncedAt: Date | null;
	updatedAt: Date;
}

export interface UserAchievementRow {
	id: string;
	userId: string;
	achievementId: string;
	unlockedAt: Date;
	progressSnapshot: number | null;
	grantedByAdminId: string | null;
}

export interface UserProfileIdentityRow {
	id: string;
	nickname: string;
	avatarId: string | null;
	profilePublic: boolean;
	pinnedAchievementIds: string[];
	createdAt: Date;
}

export interface CreateAchievementInput {
	slug: string;
	category: string;
	tier: string;
	points: number;
	gameId: string | null;
	mode: string | null;
	ruleType: string;
	threshold: number;
	titleIt: string;
	titleEn: string;
	descriptionIt: string;
	descriptionEn: string;
	iconKey: string;
	rewardAvatarId: string | null;
	isSecret: boolean;
	isActive: boolean;
	sortOrder: number;
}

export interface UpdateAchievementInput {
	category?: string;
	tier?: string;
	points?: number;
	gameId?: string | null;
	mode?: string | null;
	ruleType?: string;
	threshold?: number;
	titleIt?: string;
	titleEn?: string;
	descriptionIt?: string;
	descriptionEn?: string;
	iconKey?: string;
	rewardAvatarId?: string | null;
	isSecret?: boolean;
	isActive?: boolean;
	sortOrder?: number;
}

export interface UpdateAvatarInput {
	nameIt?: string;
	nameEn?: string;
	stereotypeIt?: string;
	stereotypeEn?: string;
	accentColor?: string;
	unlockAchievementSlug?: string | null;
	isActive?: boolean;
	sortOrder?: number;
}

export interface RecordActivityOutcome {
	activityDay: UserActivityDayRecord;
	streaks: UserStreakRecord;
	becameAllDailiesToday: boolean;
}

export interface AdminGamificationStatsSnapshot {
	totalUsers: number;
	usersWithAchievements: number;
	totalUnlocks: number;
	unlocksLast7Days: number;
	unlocksLast30Days: number;
	avgAnyGameStreak: number;
	maxAnyGameStreak: number;
	avgAllDailiesStreak: number;
	maxAllDailiesStreak: number;
	achievementUnlockCounts: Map<string, number>;
	avatarAdoptionCounts: Map<string, number>;
}

export interface GamificationRepository {
	listAvatars(options?: { onlyActive?: boolean }): Promise<AvatarRecord[]>;
	findAvatarBySlug(slug: string): Promise<AvatarRecord | null>;
	updateAvatar(slug: string, patch: UpdateAvatarInput): Promise<AvatarRecord | null>;

	listAchievements(options?: { onlyActive?: boolean }): Promise<AchievementRecord[]>;
	findAchievementById(id: string): Promise<AchievementRecord | null>;
	findAchievementBySlug(slug: string): Promise<AchievementRecord | null>;
	createAchievement(input: CreateAchievementInput): Promise<AchievementRecord>;
	updateAchievement(id: string, patch: UpdateAchievementInput): Promise<AchievementRecord | null>;
	deleteAchievement(id: string): Promise<boolean>;

	findUserIdentityById(userId: string): Promise<UserProfileIdentityRow | null>;
	findUserIdentityByNickname(nickname: string): Promise<UserProfileIdentityRow | null>;
	listUserIdsForBackfill(): Promise<string[]>;

	getUserStreak(userId: string): Promise<UserStreakRecord | null>;
	getUserActivityDay(userId: string, dateKey: string): Promise<UserActivityDayRecord | null>;
	getUserDistinctGamesPlayed(userId: string): Promise<Set<string>>;
	getUserLeaderboardEntries(userId: string): Promise<UserLeaderboardSnapshotEntry[]>;
	getUserAchievements(userId: string): Promise<UserAchievementRow[]>;

	recordActivityAndAdvanceStreaks(input: {
		userId: string;
		dateKey: string;
		gameId: string;
		isDailyGame: boolean;
		requiredDailyGames: readonly string[];
	}): Promise<RecordActivityOutcome>;

	markRetroactiveSynced(userId: string, at: Date): Promise<void>;
	resetUserStreaks(userId: string): Promise<UserStreakRecord>;

	insertUserAchievement(input: {
		userId: string;
		achievementId: string;
		unlockedAt: Date;
		progressSnapshot: number | null;
		grantedByAdminId?: string | null;
	}): Promise<UserAchievementRow | null>;

	deleteUserAchievement(userId: string, achievementId: string): Promise<boolean>;

	getAdminStatsSnapshot(): Promise<AdminGamificationStatsSnapshot>;
	writeAuditLog(
		actor: AdminActorContext,
		action: string,
		targetType: string,
		targetId: string | null,
		metadata: Record<string, unknown> | null
	): Promise<void>;
}

function emptyStreak(userId: string): UserStreakRecord {
	return {
		userId,
		anyGameCurrentStreak: 0,
		anyGameBestStreak: 0,
		anyGameLastDateKey: null,
		allDailiesCurrentStreak: 0,
		allDailiesBestStreak: 0,
		allDailiesLastDateKey: null,
		totalActiveDays: 0,
		totalDailySweeps: 0,
		totalMatchesCompleted: 0,
		retroactiveSyncedAt: null,
		updatedAt: new Date()
	};
}

export function createGamificationRepository(
	dbProvider: () => AppDatabase = getDb
): GamificationRepository {
	let seedEnsured = false;
	let seedPromise: Promise<void> | null = null;

	async function ensureSeedCatalog(): Promise<void> {
		if (seedEnsured) {
			return;
		}
		if (seedPromise) {
			return seedPromise;
		}

		seedPromise = (async () => {
			const db = dbProvider();
			const [avatarCountRows, achievementCountRows] = await Promise.all([
				db.select({ count: sql<number>`count(*)::int` }).from(avatars),
				db.select({ count: sql<number>`count(*)::int` }).from(achievements)
			]);
			const avatarCount = avatarCountRows[0]?.count ?? 0;
			const achievementCount = achievementCountRows[0]?.count ?? 0;

			if (avatarCount === 0) {
				await db
					.insert(avatars)
					.values(
						SEED_AVATARS.map((avatar) => ({
							slug: avatar.slug,
							nameIt: avatar.nameIt,
							nameEn: avatar.nameEn,
							stereotypeIt: avatar.stereotypeIt,
							stereotypeEn: avatar.stereotypeEn,
							assetPath: avatar.assetPath,
							accentColor: avatar.accentColor,
							unlockAchievementSlug: avatar.unlockAchievementSlug,
							isActive: true,
							sortOrder: avatar.sortOrder
						}))
					)
					.onConflictDoNothing({ target: avatars.slug });
			}

			if (achievementCount === 0) {
				await db
					.insert(achievements)
					.values(
						SEED_ACHIEVEMENTS.map((ach) => ({
							slug: ach.slug,
							category: ach.category,
							tier: ach.tier,
							points: ach.points,
							gameId: ach.gameId,
							mode: ach.mode,
							ruleType: ach.ruleType,
							threshold: ach.threshold,
							titleIt: ach.titleIt,
							titleEn: ach.titleEn,
							descriptionIt: ach.descriptionIt,
							descriptionEn: ach.descriptionEn,
							iconKey: ach.iconKey,
							rewardAvatarId: ach.rewardAvatarId,
							isSecret: ach.isSecret,
							isActive: true,
							sortOrder: ach.sortOrder
						}))
					)
					.onConflictDoNothing({ target: achievements.slug });
			}

			seedEnsured = true;
		})().finally(() => {
			seedPromise = null;
		});

		return seedPromise;
	}

	return {
		async listAvatars(options): Promise<AvatarRecord[]> {
			await ensureSeedCatalog();
			const db = dbProvider();
			const query = db.select().from(avatars);
			const rows = options?.onlyActive
				? await query
						.where(eq(avatars.isActive, true))
						.orderBy(asc(avatars.sortOrder), asc(avatars.slug))
				: await query.orderBy(asc(avatars.sortOrder), asc(avatars.slug));
			return rows;
		},

		async findAvatarBySlug(slug: string): Promise<AvatarRecord | null> {
			await ensureSeedCatalog();
			const db = dbProvider();
			const [row] = await db.select().from(avatars).where(eq(avatars.slug, slug)).limit(1);
			return row ?? null;
		},

		async updateAvatar(slug: string, patch: UpdateAvatarInput): Promise<AvatarRecord | null> {
			const db = dbProvider();
			const [updated] = await db
				.update(avatars)
				.set({
					...(patch.nameIt !== undefined ? { nameIt: patch.nameIt } : {}),
					...(patch.nameEn !== undefined ? { nameEn: patch.nameEn } : {}),
					...(patch.stereotypeIt !== undefined ? { stereotypeIt: patch.stereotypeIt } : {}),
					...(patch.stereotypeEn !== undefined ? { stereotypeEn: patch.stereotypeEn } : {}),
					...(patch.accentColor !== undefined ? { accentColor: patch.accentColor } : {}),
					...(patch.unlockAchievementSlug !== undefined
						? { unlockAchievementSlug: patch.unlockAchievementSlug }
						: {}),
					...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
					...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
					updatedAt: new Date()
				})
				.where(eq(avatars.slug, slug))
				.returning();
			return updated ?? null;
		},

		async listAchievements(options): Promise<AchievementRecord[]> {
			await ensureSeedCatalog();
			const db = dbProvider();
			const query = db.select().from(achievements);
			const rows = options?.onlyActive
				? await query
						.where(eq(achievements.isActive, true))
						.orderBy(asc(achievements.sortOrder), asc(achievements.slug))
				: await query.orderBy(asc(achievements.sortOrder), asc(achievements.slug));
			return rows;
		},

		async findAchievementById(id: string): Promise<AchievementRecord | null> {
			const db = dbProvider();
			const [row] = await db.select().from(achievements).where(eq(achievements.id, id)).limit(1);
			return row ?? null;
		},

		async findAchievementBySlug(slug: string): Promise<AchievementRecord | null> {
			await ensureSeedCatalog();
			const db = dbProvider();
			const [row] = await db
				.select()
				.from(achievements)
				.where(eq(achievements.slug, slug))
				.limit(1);
			return row ?? null;
		},

		async createAchievement(input: CreateAchievementInput): Promise<AchievementRecord> {
			const db = dbProvider();
			const [row] = await db
				.insert(achievements)
				.values({
					slug: input.slug,
					category: input.category,
					tier: input.tier,
					points: input.points,
					gameId: input.gameId,
					mode: input.mode,
					ruleType: input.ruleType,
					threshold: input.threshold,
					titleIt: input.titleIt,
					titleEn: input.titleEn,
					descriptionIt: input.descriptionIt,
					descriptionEn: input.descriptionEn,
					iconKey: input.iconKey,
					rewardAvatarId: input.rewardAvatarId,
					isSecret: input.isSecret,
					isActive: input.isActive,
					sortOrder: input.sortOrder
				})
				.returning();
			if (!row) {
				throw new Error('Failed to create achievement');
			}
			return row;
		},

		async updateAchievement(
			id: string,
			patch: UpdateAchievementInput
		): Promise<AchievementRecord | null> {
			const db = dbProvider();
			const [updated] = await db
				.update(achievements)
				.set({
					...(patch.category !== undefined ? { category: patch.category } : {}),
					...(patch.tier !== undefined ? { tier: patch.tier } : {}),
					...(patch.points !== undefined ? { points: patch.points } : {}),
					...(patch.gameId !== undefined ? { gameId: patch.gameId } : {}),
					...(patch.mode !== undefined ? { mode: patch.mode } : {}),
					...(patch.ruleType !== undefined ? { ruleType: patch.ruleType } : {}),
					...(patch.threshold !== undefined ? { threshold: patch.threshold } : {}),
					...(patch.titleIt !== undefined ? { titleIt: patch.titleIt } : {}),
					...(patch.titleEn !== undefined ? { titleEn: patch.titleEn } : {}),
					...(patch.descriptionIt !== undefined ? { descriptionIt: patch.descriptionIt } : {}),
					...(patch.descriptionEn !== undefined ? { descriptionEn: patch.descriptionEn } : {}),
					...(patch.iconKey !== undefined ? { iconKey: patch.iconKey } : {}),
					...(patch.rewardAvatarId !== undefined ? { rewardAvatarId: patch.rewardAvatarId } : {}),
					...(patch.isSecret !== undefined ? { isSecret: patch.isSecret } : {}),
					...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
					...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
					updatedAt: new Date()
				})
				.where(eq(achievements.id, id))
				.returning();
			return updated ?? null;
		},

		async deleteAchievement(id: string): Promise<boolean> {
			const db = dbProvider();
			const deleted = await db
				.delete(achievements)
				.where(eq(achievements.id, id))
				.returning({ id: achievements.id });
			return deleted.length > 0;
		},

		async findUserIdentityById(userId: string): Promise<UserProfileIdentityRow | null> {
			const db = dbProvider();
			const [row] = await db
				.select({
					id: users.id,
					nickname: users.nickname,
					avatarId: users.avatarId,
					profilePublic: users.profilePublic,
					pinnedAchievementIds: users.pinnedAchievementIds,
					createdAt: users.createdAt
				})
				.from(users)
				.where(eq(users.id, userId))
				.limit(1);
			if (!row) return null;
			return {
				...row,
				avatarId: row.avatarId ?? null,
				pinnedAchievementIds: Array.isArray(row.pinnedAchievementIds)
					? row.pinnedAchievementIds
					: []
			};
		},

		async findUserIdentityByNickname(nickname: string): Promise<UserProfileIdentityRow | null> {
			const db = dbProvider();
			const [row] = await db
				.select({
					id: users.id,
					nickname: users.nickname,
					avatarId: users.avatarId,
					profilePublic: users.profilePublic,
					pinnedAchievementIds: users.pinnedAchievementIds,
					createdAt: users.createdAt
				})
				.from(users)
				.where(sql`lower(${users.nickname}) = lower(${nickname})`)
				.limit(1);
			if (!row) return null;
			return {
				...row,
				avatarId: row.avatarId ?? null,
				pinnedAchievementIds: Array.isArray(row.pinnedAchievementIds)
					? row.pinnedAchievementIds
					: []
			};
		},

		async listUserIdsForBackfill(): Promise<string[]> {
			const db = dbProvider();
			const rows = await db.select({ id: users.id }).from(users);
			return rows.map((r) => r.id);
		},

		async getUserStreak(userId: string): Promise<UserStreakRecord | null> {
			const db = dbProvider();
			const [row] = await db
				.select()
				.from(userStreaks)
				.where(eq(userStreaks.userId, userId))
				.limit(1);
			return row ?? null;
		},

		async getUserActivityDay(
			userId: string,
			dateKey: string
		): Promise<UserActivityDayRecord | null> {
			const db = dbProvider();
			const [row] = await db
				.select()
				.from(userActivityDays)
				.where(and(eq(userActivityDays.userId, userId), eq(userActivityDays.dateKey, dateKey)))
				.limit(1);
			if (!row) return null;
			return {
				userId: row.userId,
				dateKey: row.dateKey,
				gamesPlayed: Array.isArray(row.gamesPlayed) ? row.gamesPlayed : [],
				dailyGamesCompleted: Array.isArray(row.dailyGamesCompleted) ? row.dailyGamesCompleted : [],
				matchesCount: row.matchesCount,
				hasAnyGame: row.hasAnyGame,
				hasAllDailies: row.hasAllDailies
			};
		},

		async getUserDistinctGamesPlayed(userId: string): Promise<Set<string>> {
			const db = dbProvider();
			const rows = await db
				.select({ gamesPlayed: userActivityDays.gamesPlayed })
				.from(userActivityDays)
				.where(eq(userActivityDays.userId, userId));
			const set = new Set<string>();
			for (const r of rows) {
				if (Array.isArray(r.gamesPlayed)) {
					for (const g of r.gamesPlayed) {
						set.add(g);
					}
				}
			}
			return set;
		},

		async getUserLeaderboardEntries(userId: string): Promise<UserLeaderboardSnapshotEntry[]> {
			const db = dbProvider();
			return db
				.select({
					gameId: leaderboardEntries.gameId,
					mode: leaderboardEntries.mode,
					score: leaderboardEntries.score,
					attemptsCount: leaderboardEntries.attemptsCount,
					achievedAt: leaderboardEntries.achievedAt
				})
				.from(leaderboardEntries)
				.where(eq(leaderboardEntries.userId, userId))
				.orderBy(desc(leaderboardEntries.achievedAt));
		},

		async getUserAchievements(userId: string): Promise<UserAchievementRow[]> {
			const db = dbProvider();
			return db
				.select()
				.from(userAchievements)
				.where(eq(userAchievements.userId, userId))
				.orderBy(desc(userAchievements.unlockedAt));
		},

		async recordActivityAndAdvanceStreaks(input): Promise<RecordActivityOutcome> {
			const db = dbProvider();
			const now = new Date();

			const existingDay = await db
				.select()
				.from(userActivityDays)
				.where(
					and(
						eq(userActivityDays.userId, input.userId),
						eq(userActivityDays.dateKey, input.dateKey)
					)
				)
				.limit(1)
				.then((rows) => rows[0] ?? null);

			const isNewDay = existingDay === null;
			const prevGames = Array.isArray(existingDay?.gamesPlayed) ? existingDay.gamesPlayed : [];
			const prevDailies = Array.isArray(existingDay?.dailyGamesCompleted)
				? existingDay.dailyGamesCompleted
				: [];

			const gamesSet = new Set(prevGames);
			gamesSet.add(input.gameId);
			const nextGames = [...gamesSet];

			const dailySet = new Set(prevDailies);
			if (input.isDailyGame) {
				dailySet.add(input.gameId);
			}
			const nextDailies = [...dailySet];

			const wasAllDailies = Boolean(existingDay?.hasAllDailies);
			const nextAllDailies =
				wasAllDailies || hasCompletedAllDailies(nextDailies, input.requiredDailyGames);
			const becameAllDailiesToday = !wasAllDailies && nextAllDailies;
			const nextMatchesCount = (existingDay?.matchesCount ?? 0) + 1;

			const [savedDay] = await db
				.insert(userActivityDays)
				.values({
					userId: input.userId,
					dateKey: input.dateKey,
					gamesPlayed: nextGames,
					dailyGamesCompleted: nextDailies,
					matchesCount: nextMatchesCount,
					hasAnyGame: true,
					hasAllDailies: nextAllDailies,
					createdAt: now,
					updatedAt: now
				})
				.onConflictDoUpdate({
					target: [userActivityDays.userId, userActivityDays.dateKey],
					set: {
						gamesPlayed: nextGames,
						dailyGamesCompleted: nextDailies,
						matchesCount: nextMatchesCount,
						hasAnyGame: true,
						hasAllDailies: nextAllDailies,
						updatedAt: now
					}
				})
				.returning();

			const existingStreak =
				(await db
					.select()
					.from(userStreaks)
					.where(eq(userStreaks.userId, input.userId))
					.limit(1)
					.then((rows) => rows[0] ?? null)) ?? emptyStreak(input.userId);

			const anyAdv = advanceStreak(
				existingStreak.anyGameCurrentStreak,
				existingStreak.anyGameBestStreak,
				existingStreak.anyGameLastDateKey,
				input.dateKey
			);

			const allAdv = becameAllDailiesToday
				? advanceStreak(
						existingStreak.allDailiesCurrentStreak,
						existingStreak.allDailiesBestStreak,
						existingStreak.allDailiesLastDateKey,
						input.dateKey
					)
				: {
						current: existingStreak.allDailiesCurrentStreak,
						best: existingStreak.allDailiesBestStreak,
						lastDateKey: existingStreak.allDailiesLastDateKey
					};

			const [savedStreak] = await db
				.insert(userStreaks)
				.values({
					userId: input.userId,
					anyGameCurrentStreak: anyAdv.current,
					anyGameBestStreak: anyAdv.best,
					anyGameLastDateKey: anyAdv.lastDateKey,
					allDailiesCurrentStreak: allAdv.current,
					allDailiesBestStreak: allAdv.best,
					allDailiesLastDateKey: allAdv.lastDateKey,
					totalActiveDays: existingStreak.totalActiveDays + (isNewDay ? 1 : 0),
					totalDailySweeps: existingStreak.totalDailySweeps + (becameAllDailiesToday ? 1 : 0),
					totalMatchesCompleted: existingStreak.totalMatchesCompleted + 1,
					retroactiveSyncedAt: existingStreak.retroactiveSyncedAt,
					updatedAt: now
				})
				.onConflictDoUpdate({
					target: userStreaks.userId,
					set: {
						anyGameCurrentStreak: anyAdv.current,
						anyGameBestStreak: anyAdv.best,
						anyGameLastDateKey: anyAdv.lastDateKey,
						allDailiesCurrentStreak: allAdv.current,
						allDailiesBestStreak: allAdv.best,
						allDailiesLastDateKey: allAdv.lastDateKey,
						totalActiveDays: existingStreak.totalActiveDays + (isNewDay ? 1 : 0),
						totalDailySweeps: existingStreak.totalDailySweeps + (becameAllDailiesToday ? 1 : 0),
						totalMatchesCompleted: existingStreak.totalMatchesCompleted + 1,
						updatedAt: now
					}
				})
				.returning();

			return {
				activityDay: {
					userId: savedDay?.userId ?? input.userId,
					dateKey: savedDay?.dateKey ?? input.dateKey,
					gamesPlayed: nextGames,
					dailyGamesCompleted: nextDailies,
					matchesCount: nextMatchesCount,
					hasAnyGame: true,
					hasAllDailies: nextAllDailies
				},
				streaks: savedStreak ?? emptyStreak(input.userId),
				becameAllDailiesToday
			};
		},

		async markRetroactiveSynced(userId: string, at: Date): Promise<void> {
			const db = dbProvider();
			await db
				.insert(userStreaks)
				.values({
					userId,
					retroactiveSyncedAt: at,
					updatedAt: at
				})
				.onConflictDoUpdate({
					target: userStreaks.userId,
					set: {
						retroactiveSyncedAt: at,
						updatedAt: at
					}
				});
		},

		async resetUserStreaks(userId: string): Promise<UserStreakRecord> {
			const db = dbProvider();
			const now = new Date();
			const [saved] = await db
				.insert(userStreaks)
				.values({
					userId,
					anyGameCurrentStreak: 0,
					anyGameBestStreak: 0,
					anyGameLastDateKey: null,
					allDailiesCurrentStreak: 0,
					allDailiesBestStreak: 0,
					allDailiesLastDateKey: null,
					updatedAt: now
				})
				.onConflictDoUpdate({
					target: userStreaks.userId,
					set: {
						anyGameCurrentStreak: 0,
						anyGameBestStreak: 0,
						anyGameLastDateKey: null,
						allDailiesCurrentStreak: 0,
						allDailiesBestStreak: 0,
						allDailiesLastDateKey: null,
						updatedAt: now
					}
				})
				.returning();
			return saved ?? emptyStreak(userId);
		},

		async insertUserAchievement(input): Promise<UserAchievementRow | null> {
			const db = dbProvider();
			const rows = await db
				.insert(userAchievements)
				.values({
					userId: input.userId,
					achievementId: input.achievementId,
					unlockedAt: input.unlockedAt,
					progressSnapshot: input.progressSnapshot,
					grantedByAdminId: input.grantedByAdminId ?? null
				})
				.onConflictDoNothing({
					target: [userAchievements.userId, userAchievements.achievementId]
				})
				.returning();
			return rows[0] ?? null;
		},

		async deleteUserAchievement(userId: string, achievementId: string): Promise<boolean> {
			const db = dbProvider();
			const deleted = await db
				.delete(userAchievements)
				.where(
					and(
						eq(userAchievements.userId, userId),
						eq(userAchievements.achievementId, achievementId)
					)
				)
				.returning({ id: userAchievements.id });
			return deleted.length > 0;
		},

		async getAdminStatsSnapshot(): Promise<AdminGamificationStatsSnapshot> {
			await ensureSeedCatalog();
			const db = dbProvider();
			const now = Date.now();
			const cutoff7d = new Date(now - 7 * 86_400_000);
			const cutoff30d = new Date(now - 30 * 86_400_000);

			const [userTotals, unlockTotals, streakTotals, achCountsRows, avatarCountsRows] =
				await Promise.all([
					db.select({ count: sql<number>`count(*)::int` }).from(users),
					db
						.select({
							totalUnlocks: sql<number>`count(*)::int`,
							usersWithAchievements: sql<number>`count(distinct ${userAchievements.userId})::int`,
							unlocksLast7Days: sql<number>`count(*) filter (where ${userAchievements.unlockedAt} >= ${cutoff7d})::int`,
							unlocksLast30Days: sql<number>`count(*) filter (where ${userAchievements.unlockedAt} >= ${cutoff30d})::int`
						})
						.from(userAchievements),
					db
						.select({
							avgAny: sql<number>`coalesce(avg(${userStreaks.anyGameCurrentStreak}), 0)::double precision`,
							maxAny: sql<number>`coalesce(max(${userStreaks.anyGameBestStreak}), 0)::int`,
							avgAll: sql<number>`coalesce(avg(${userStreaks.allDailiesCurrentStreak}), 0)::double precision`,
							maxAll: sql<number>`coalesce(max(${userStreaks.allDailiesBestStreak}), 0)::int`
						})
						.from(userStreaks),
					db
						.select({
							achievementId: userAchievements.achievementId,
							count: sql<number>`count(*)::int`
						})
						.from(userAchievements)
						.groupBy(userAchievements.achievementId),
					db
						.select({
							avatarId: users.avatarId,
							count: sql<number>`count(*)::int`
						})
						.from(users)
						.where(inArray(users.role, ['user', 'admin', 'super_admin']))
						.groupBy(users.avatarId)
				]);

			const achievementUnlockCounts = new Map<string, number>();
			for (const row of achCountsRows) {
				achievementUnlockCounts.set(row.achievementId, row.count);
			}

			const avatarAdoptionCounts = new Map<string, number>();
			for (const row of avatarCountsRows) {
				if (row.avatarId) {
					avatarAdoptionCounts.set(row.avatarId, row.count);
				}
			}

			const u = userTotals[0];
			const ul = unlockTotals[0];
			const st = streakTotals[0];

			return {
				totalUsers: u?.count ?? 0,
				usersWithAchievements: ul?.usersWithAchievements ?? 0,
				totalUnlocks: ul?.totalUnlocks ?? 0,
				unlocksLast7Days: ul?.unlocksLast7Days ?? 0,
				unlocksLast30Days: ul?.unlocksLast30Days ?? 0,
				avgAnyGameStreak: Number((st?.avgAny ?? 0).toFixed(2)),
				maxAnyGameStreak: st?.maxAny ?? 0,
				avgAllDailiesStreak: Number((st?.avgAll ?? 0).toFixed(2)),
				maxAllDailiesStreak: st?.maxAll ?? 0,
				achievementUnlockCounts,
				avatarAdoptionCounts
			};
		},

		async writeAuditLog(actor, action, targetType, targetId, metadata): Promise<void> {
			const db = dbProvider();
			await db.insert(adminAuditLogs).values({
				actorUserId: actor.userId,
				actorLabel: actor.email,
				action,
				targetType,
				targetId,
				metadata
			});
		}
	};
}

export const gamificationRepository = createGamificationRepository();

// Ensure gte stays imported for future date queries if needed without lint warnings
void gte;
