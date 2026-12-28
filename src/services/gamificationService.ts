import { getGameConfig, getGameModeConfig } from '../config/games.js';
import { DAILY_GAME_IDS, getRomeDateKey, isDailyGameId } from '../lib/dailyClock.js';
import { AppError } from '../lib/errors.js';
import {
	computeEffectiveStreak,
	computePlayerRank,
	evaluateAchievementRule,
	findRetroactiveUnlockDate,
	type PlayerRankInfo,
	type UserGamificationEvaluationContext
} from '../lib/gamificationRules.js';
import type { AdminActorContext } from '../middleware/auth.js';
import {
	gamificationRepository as defaultGamificationRepository,
	type AchievementRecord,
	type AvatarRecord,
	type CreateAchievementInput,
	type GamificationRepository,
	type UpdateAchievementInput,
	type UpdateAvatarInput,
	type UserStreakRecord
} from '../repositories/gamificationRepository.js';

export interface PublicAvatarItem {
	slug: string;
	nameIt: string;
	nameEn: string;
	stereotypeIt: string;
	stereotypeEn: string;
	assetPath: string;
	accentColor: string;
	unlockAchievementSlug: string | null;
	unlocked: boolean;
	sortOrder: number;
}

export interface ProfileAchievementItem {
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
	sortOrder: number;
	unlocked: boolean;
	unlockedAt: string | null;
	grantedByAdmin: boolean;
	progressCurrent: number;
	progressTarget: number;
	progressPct: number;
}

export interface UnlockedTrophySummary {
	id: string;
	slug: string;
	category: string;
	tier: string;
	points: number;
	titleIt: string;
	titleEn: string;
	descriptionIt: string;
	descriptionEn: string;
	iconKey: string;
	rewardAvatarId: string | null;
	unlockedAt: string;
}

export interface StreakStateDTO {
	anyGameCurrent: number;
	anyGameBest: number;
	anyGameLastDateKey: string | null;
	allDailiesCurrent: number;
	allDailiesBest: number;
	allDailiesLastDateKey: string | null;
	totalActiveDays: number;
	totalDailySweeps: number;
	totalMatchesCompleted: number;
}

export interface TodayDailyStatusDTO {
	dateKey: string;
	completedGames: string[];
	requiredGames: readonly string[];
	completedCount: number;
	totalRequired: number;
	hasAnyGame: boolean;
	hasAllDailies: boolean;
}

export interface GamificationDelta {
	streaks: StreakStateDTO;
	todayDaily: TodayDailyStatusDTO;
	unlockedAchievements: UnlockedTrophySummary[];
	unlockedAvatars: Array<{
		slug: string;
		nameIt: string;
		nameEn: string;
		assetPath: string;
		accentColor: string;
	}>;
}

export interface ProfileRecordRow {
	gameId: string;
	gameTitle: string;
	mode: string;
	modeLabel: string;
	score: number;
	metricUnit: 'points' | 'seconds';
	attemptsCount: number;
	achievedAt: string;
}

export interface ProfileOverviewDTO {
	user: {
		nickname: string;
		avatarId: string | null;
		profilePublic: boolean;
		createdAt: string;
		isOwnProfile: boolean;
	};
	rank: PlayerRankInfo;
	stats: {
		unlockedCount: number;
		totalAchievements: number;
		totalPoints: number;
		distinctGamesPlayed: number;
	};
	streaks: StreakStateDTO;
	todayDaily: TodayDailyStatusDTO;
	pinnedAchievementIds: string[];
	achievements: ProfileAchievementItem[];
	avatars: PublicAvatarItem[];
	records: ProfileRecordRow[];
}

export interface PublicCatalogDTO {
	avatars: Array<Omit<PublicAvatarItem, 'unlocked'>>;
	achievements: Array<{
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
		sortOrder: number;
	}>;
}

export interface AdminAchievementItem extends AchievementRecord {
	unlockedCount: number;
	unlockRatePct: number;
}

export interface AdminAvatarItem extends AvatarRecord {
	adoptedCount: number;
}

export interface AdminGamificationOverviewDTO {
	totalUsers: number;
	usersWithAchievements: number;
	totalUnlocks: number;
	unlocksLast7Days: number;
	unlocksLast30Days: number;
	avgAnyGameStreak: number;
	maxAnyGameStreak: number;
	avgAllDailiesStreak: number;
	maxAllDailiesStreak: number;
	achievementsCount: number;
	activeAchievementsCount: number;
	avatarsCount: number;
	topAchievements: Array<{
		id: string;
		slug: string;
		titleIt: string;
		category: string;
		tier: string;
		unlockedCount: number;
		unlockRatePct: number;
	}>;
	avatarAdoption: Array<{
		slug: string;
		nameIt: string;
		accentColor: string;
		isRare: boolean;
		adoptedCount: number;
	}>;
}

export interface AdminUserGamificationDetail {
	streaks: StreakStateDTO;
	unlockedAchievements: Array<{
		id: string;
		slug: string;
		tier: string;
		points: number;
		titleIt: string;
		titleEn: string;
		unlockedAt: string;
		grantedByAdminId: string | null;
	}>;
}

export interface RecordMatchInput {
	gameId: string;
	mode: string;
	outcome: 'won' | 'lost' | 'completed';
	score?: number;
	isDaily?: boolean;
}

export interface GamificationService {
	getPublicCatalog(): Promise<PublicCatalogDTO>;
	recordMatchCompletion(userId: string, input: RecordMatchInput): Promise<GamificationDelta>;
	syncRetroactiveAchievements(userId: string): Promise<number>;
	backfillAllUsers(): Promise<{ usersProcessed: number; achievementsUnlocked: number }>;
	getMyProfile(userId: string): Promise<ProfileOverviewDTO>;
	getPublicProfile(nickname: string, viewerUserId?: string): Promise<ProfileOverviewDTO>;
	assertAvatarSelectable(userId: string, avatarId: string | null): Promise<void>;
	assertPinnedAchievementsSelectable(userId: string, achievementIds: string[]): Promise<void>;

	getAdminOverview(): Promise<AdminGamificationOverviewDTO>;
	listAdminAchievements(): Promise<AdminAchievementItem[]>;
	createAchievement(
		actor: AdminActorContext,
		input: CreateAchievementInput
	): Promise<AchievementRecord>;
	updateAchievement(
		actor: AdminActorContext,
		id: string,
		patch: UpdateAchievementInput
	): Promise<AchievementRecord>;
	deleteAchievement(actor: AdminActorContext, id: string): Promise<void>;
	listAdminAvatars(): Promise<AdminAvatarItem[]>;
	updateAvatar(
		actor: AdminActorContext,
		slug: string,
		patch: UpdateAvatarInput
	): Promise<AvatarRecord>;
	getAdminUserGamification(userId: string): Promise<AdminUserGamificationDetail>;
	grantAchievementToUser(
		actor: AdminActorContext,
		userId: string,
		achievementId: string
	): Promise<void>;
	revokeAchievementFromUser(
		actor: AdminActorContext,
		userId: string,
		achievementId: string
	): Promise<void>;
	resetUserStreaks(actor: AdminActorContext, userId: string): Promise<StreakStateDTO>;
}

function toStreakDTO(row: UserStreakRecord | null, todayDateKey: string): StreakStateDTO {
	if (!row) {
		return {
			anyGameCurrent: 0,
			anyGameBest: 0,
			anyGameLastDateKey: null,
			allDailiesCurrent: 0,
			allDailiesBest: 0,
			allDailiesLastDateKey: null,
			totalActiveDays: 0,
			totalDailySweeps: 0,
			totalMatchesCompleted: 0
		};
	}
	return {
		anyGameCurrent: computeEffectiveStreak(
			row.anyGameCurrentStreak,
			row.anyGameLastDateKey,
			todayDateKey
		),
		anyGameBest: row.anyGameBestStreak,
		anyGameLastDateKey: row.anyGameLastDateKey,
		allDailiesCurrent: computeEffectiveStreak(
			row.allDailiesCurrentStreak,
			row.allDailiesLastDateKey,
			todayDateKey
		),
		allDailiesBest: row.allDailiesBestStreak,
		allDailiesLastDateKey: row.allDailiesLastDateKey,
		totalActiveDays: row.totalActiveDays,
		totalDailySweeps: row.totalDailySweeps,
		totalMatchesCompleted: row.totalMatchesCompleted
	};
}

function buildSecretHint(ach: Pick<AchievementRecord, 'category' | 'ruleType'>): {
	it: string;
	en: string;
} {
	if (ach.category === 'daily_streak' || ach.ruleType === 'streak_any_game') {
		return {
			it: 'Sfida segreta di costanza: mantieni attiva la serie giornaliera per svelarlo.',
			en: 'Secret consistency challenge: keep your daily streak going to reveal it.'
		};
	}
	if (ach.category === 'all_dailies_streak' || ach.ruleType === 'streak_all_dailies') {
		return {
			it: 'Sfida segreta En-Plein: completa tutte le sfide giornaliere e osserva la barra avanzare.',
			en: 'Secret full-sweep challenge: finish every daily challenge to track your progress.'
		};
	}
	if (ach.category === 'game_score' || ach.ruleType === 'mode_score_gte') {
		return {
			it: 'Sfida segreta di punteggio: migliora i tuoi record per scoprire quale gioco nasconde.',
			en: 'Secret high-score challenge: push your personal bests to uncover it.'
		};
	}
	if (ach.category === 'game_mastery') {
		return {
			it: 'Sfida segreta di maestria: esplora modalità diverse per avvicinarti allo sblocco.',
			en: 'Secret mastery challenge: explore different modes to get closer.'
		};
	}
	return {
		it: 'Traguardo segreto piattaforma: continua a giocare e osserva la barra avanzare.',
		en: 'Secret platform milestone: keep playing and watch your progress bar fill up.'
	};
}

function toUnlockedSummary(ach: AchievementRecord, unlockedAt: Date): UnlockedTrophySummary {
	return {
		id: ach.id,
		slug: ach.slug,
		category: ach.category,
		tier: ach.tier,
		points: ach.points,
		titleIt: ach.titleIt,
		titleEn: ach.titleEn,
		descriptionIt: ach.descriptionIt,
		descriptionEn: ach.descriptionEn,
		iconKey: ach.iconKey,
		rewardAvatarId: ach.rewardAvatarId,
		unlockedAt: unlockedAt.toISOString()
	};
}

export function createGamificationService(
	deps: {
		repo?: GamificationRepository;
		nowProvider?: () => Date;
	} = {}
): GamificationService {
	const repo = deps.repo ?? defaultGamificationRepository;
	const nowFn = deps.nowProvider ?? (() => new Date());

	async function buildEvalContext(
		userId: string,
		streakRow: UserStreakRecord | null,
		todayDateKey: string
	): Promise<UserGamificationEvaluationContext> {
		const [distinctGamesPlayed, leaderboardEntries] = await Promise.all([
			repo.getUserDistinctGamesPlayed(userId),
			repo.getUserLeaderboardEntries(userId)
		]);
		const streaks = toStreakDTO(streakRow, todayDateKey);
		return {
			anyGameBestStreak: streaks.anyGameBest,
			anyGameCurrentStreak: streaks.anyGameCurrent,
			allDailiesBestStreak: streaks.allDailiesBest,
			allDailiesCurrentStreak: streaks.allDailiesCurrent,
			totalActiveDays: streaks.totalActiveDays,
			totalDailySweeps: streaks.totalDailySweeps,
			totalMatchesCompleted: streaks.totalMatchesCompleted,
			distinctGamesPlayed,
			leaderboardEntries
		};
	}

	async function evaluateAndUnlock(
		userId: string,
		ctx: UserGamificationEvaluationContext,
		options?: { useRetroactiveDates?: boolean }
	): Promise<UnlockedTrophySummary[]> {
		const [allAchievements, existingRows] = await Promise.all([
			repo.listAchievements({ onlyActive: true }),
			repo.getUserAchievements(userId)
		]);
		const unlockedIds = new Set(existingRows.map((r) => r.achievementId));
		const now = nowFn();
		const newlyUnlocked: UnlockedTrophySummary[] = [];

		for (const ach of allAchievements) {
			if (unlockedIds.has(ach.id) || ach.ruleType === 'manual') {
				continue;
			}
			const result = evaluateAchievementRule(
				{
					ruleType: ach.ruleType,
					gameId: ach.gameId,
					mode: ach.mode,
					threshold: ach.threshold
				},
				ctx
			);
			if (!result.unlocked) {
				continue;
			}
			const unlockedAt = options?.useRetroactiveDates
				? findRetroactiveUnlockDate(
						{
							ruleType: ach.ruleType,
							gameId: ach.gameId,
							mode: ach.mode,
							threshold: ach.threshold
						},
						ctx,
						now
					)
				: now;

			const inserted = await repo.insertUserAchievement({
				userId,
				achievementId: ach.id,
				unlockedAt,
				progressSnapshot: result.currentValue
			});
			if (inserted) {
				newlyUnlocked.push(toUnlockedSummary(ach, inserted.unlockedAt));
			}
		}

		return newlyUnlocked;
	}

	async function buildProfileOverview(
		userId: string,
		isOwnProfile: boolean
	): Promise<ProfileOverviewDTO> {
		const identity = await repo.findUserIdentityById(userId);
		if (!identity) {
			throw new AppError(404, 'USER_NOT_FOUND', 'Profilo utente non trovato');
		}

		const now = nowFn();
		const todayDateKey = getRomeDateKey(now);
		const streakRow = await repo.getUserStreak(userId);

		const [allAchievements, allAvatars, unlockedRows, todayActivity, ctx] = await Promise.all([
			repo.listAchievements({ onlyActive: true }),
			repo.listAvatars({ onlyActive: true }),
			repo.getUserAchievements(userId),
			repo.getUserActivityDay(userId, todayDateKey),
			buildEvalContext(userId, streakRow, todayDateKey)
		]);

		const unlockedMap = new Map(unlockedRows.map((r) => [r.achievementId, r]));
		const evaluated = allAchievements.map((ach) => ({
			ach,
			evalResult: evaluateAchievementRule(
				{
					ruleType: ach.ruleType,
					gameId: ach.gameId,
					mode: ach.mode,
					threshold: ach.threshold
				},
				ctx
			)
		}));

		// Self-heal any eligible non-manual achievements (e.g., if retroactiveSyncedAt was stamped
		// when the catalog was empty or before new achievements were seeded/created in CRM).
		let hadConcurrentConflict = false;
		for (const { ach, evalResult } of evaluated) {
			if (unlockedMap.has(ach.id) || ach.ruleType === 'manual' || !evalResult.unlocked) {
				continue;
			}
			const unlockedAt = findRetroactiveUnlockDate(
				{
					ruleType: ach.ruleType,
					gameId: ach.gameId,
					mode: ach.mode,
					threshold: ach.threshold
				},
				ctx,
				now
			);
			const inserted = await repo.insertUserAchievement({
				userId,
				achievementId: ach.id,
				unlockedAt,
				progressSnapshot: evalResult.currentValue
			});
			if (inserted) {
				unlockedMap.set(ach.id, inserted);
			} else {
				hadConcurrentConflict = true;
			}
		}

		if (hadConcurrentConflict) {
			const refreshedRows = await repo.getUserAchievements(userId);
			for (const row of refreshedRows) {
				if (!unlockedMap.has(row.achievementId)) {
					unlockedMap.set(row.achievementId, row);
				}
			}
		}

		if (!streakRow?.retroactiveSyncedAt && allAchievements.length > 0) {
			await repo.markRetroactiveSynced(userId, now);
		}

		const unlockedSlugs = new Set<string>();
		let totalPoints = 0;

		const achItems: ProfileAchievementItem[] = evaluated.map(({ ach, evalResult }) => {
			const unlockedRow = unlockedMap.get(ach.id);
			const isUnlocked = Boolean(unlockedRow);
			if (isUnlocked) {
				unlockedSlugs.add(ach.slug);
				totalPoints += ach.points;
			}
			const hideSecretDetails = ach.isSecret && !isUnlocked;
			const secretHint = hideSecretDetails ? buildSecretHint(ach) : null;

			return {
				id: ach.id,
				slug: ach.slug,
				category: ach.category,
				tier: ach.tier,
				points: ach.points,
				gameId: hideSecretDetails ? null : ach.gameId,
				mode: hideSecretDetails ? null : ach.mode,
				ruleType: ach.ruleType,
				threshold: ach.threshold,
				titleIt: hideSecretDetails ? 'Trofeo Segreto' : ach.titleIt,
				titleEn: hideSecretDetails ? 'Secret Trophy' : ach.titleEn,
				descriptionIt: secretHint ? secretHint.it : ach.descriptionIt,
				descriptionEn: secretHint ? secretHint.en : ach.descriptionEn,
				iconKey: hideSecretDetails ? 'lock' : ach.iconKey,
				rewardAvatarId: ach.rewardAvatarId,
				isSecret: ach.isSecret,
				sortOrder: ach.sortOrder,
				unlocked: isUnlocked,
				unlockedAt: unlockedRow ? unlockedRow.unlockedAt.toISOString() : null,
				grantedByAdmin: Boolean(unlockedRow?.grantedByAdminId),
				progressCurrent: isUnlocked ? evalResult.targetValue : evalResult.currentValue,
				progressTarget: evalResult.targetValue,
				progressPct: isUnlocked ? 100 : evalResult.progressPct
			};
		});

		const avatarItems: PublicAvatarItem[] = allAvatars.map((av) => ({
			slug: av.slug,
			nameIt: av.nameIt,
			nameEn: av.nameEn,
			stereotypeIt: av.stereotypeIt,
			stereotypeEn: av.stereotypeEn,
			assetPath: av.assetPath,
			accentColor: av.accentColor,
			unlockAchievementSlug: av.unlockAchievementSlug,
			unlocked: !av.unlockAchievementSlug || unlockedSlugs.has(av.unlockAchievementSlug),
			sortOrder: av.sortOrder
		}));

		const distinctGames = new Set<string>(ctx.distinctGamesPlayed);
		for (const e of ctx.leaderboardEntries) {
			distinctGames.add(e.gameId);
		}

		const records: ProfileRecordRow[] = ctx.leaderboardEntries.map((entry) => {
			const gameCfg = getGameConfig(entry.gameId);
			const modeCfg = getGameModeConfig(entry.gameId, entry.mode)?.modeConfig;
			return {
				gameId: entry.gameId,
				gameTitle: gameCfg?.title ?? entry.gameId,
				mode: entry.mode,
				modeLabel: modeCfg?.label ?? entry.mode,
				score: entry.score,
				metricUnit: modeCfg?.metricUnit ?? 'points',
				attemptsCount: entry.attemptsCount,
				achievedAt: entry.achievedAt.toISOString()
			};
		});

		const completedDailyGames = todayActivity?.dailyGamesCompleted ?? [];
		const validPinned = identity.pinnedAchievementIds
			.filter((id) => unlockedMap.has(id))
			.slice(0, 3);

		return {
			user: {
				nickname: identity.nickname,
				avatarId: identity.avatarId,
				profilePublic: identity.profilePublic,
				createdAt: identity.createdAt.toISOString(),
				isOwnProfile
			},
			rank: computePlayerRank(totalPoints),
			stats: {
				unlockedCount: unlockedSlugs.size,
				totalAchievements: allAchievements.length,
				totalPoints,
				distinctGamesPlayed: distinctGames.size
			},
			streaks: toStreakDTO(streakRow, todayDateKey),
			todayDaily: {
				dateKey: todayDateKey,
				completedGames: completedDailyGames,
				requiredGames: DAILY_GAME_IDS,
				completedCount: completedDailyGames.filter((g) => isDailyGameId(g)).length,
				totalRequired: DAILY_GAME_IDS.length,
				hasAnyGame: Boolean(todayActivity?.hasAnyGame),
				hasAllDailies: Boolean(todayActivity?.hasAllDailies)
			},
			pinnedAchievementIds: validPinned,
			achievements: achItems,
			avatars: avatarItems,
			records
		};
	}

	const service: GamificationService = {
		async getPublicCatalog(): Promise<PublicCatalogDTO> {
			const [allAvatars, allAchievements] = await Promise.all([
				repo.listAvatars({ onlyActive: true }),
				repo.listAchievements({ onlyActive: true })
			]);
			return {
				avatars: allAvatars.map((av) => ({
					slug: av.slug,
					nameIt: av.nameIt,
					nameEn: av.nameEn,
					stereotypeIt: av.stereotypeIt,
					stereotypeEn: av.stereotypeEn,
					assetPath: av.assetPath,
					accentColor: av.accentColor,
					unlockAchievementSlug: av.unlockAchievementSlug,
					sortOrder: av.sortOrder
				})),
				achievements: allAchievements.map((ach) => {
					const secretHint = ach.isSecret ? buildSecretHint(ach) : null;
					return {
						id: ach.id,
						slug: ach.slug,
						category: ach.category,
						tier: ach.tier,
						points: ach.points,
						gameId: ach.isSecret ? null : ach.gameId,
						mode: ach.isSecret ? null : ach.mode,
						ruleType: ach.ruleType,
						threshold: ach.threshold,
						titleIt: ach.isSecret ? 'Trofeo Segreto' : ach.titleIt,
						titleEn: ach.isSecret ? 'Secret Trophy' : ach.titleEn,
						descriptionIt: secretHint ? secretHint.it : ach.descriptionIt,
						descriptionEn: secretHint ? secretHint.en : ach.descriptionEn,
						iconKey: ach.isSecret ? 'lock' : ach.iconKey,
						rewardAvatarId: ach.rewardAvatarId,
						isSecret: ach.isSecret,
						sortOrder: ach.sortOrder
					};
				})
			};
		},

		async recordMatchCompletion(
			userId: string,
			input: RecordMatchInput
		): Promise<GamificationDelta> {
			const resolved = getGameModeConfig(input.gameId, input.mode);
			if (!resolved) {
				throw new AppError(
					404,
					'GAME_MODE_NOT_FOUND',
					`Gioco o modalità non supportati: ${input.gameId}/${input.mode}`
				);
			}

			const todayDateKey = getRomeDateKey(nowFn());
			const isDailyGame = Boolean(
				isDailyGameId(input.gameId) && (input.isDaily === true || input.mode === 'daily')
			);

			const outcome = await repo.recordActivityAndAdvanceStreaks({
				userId,
				dateKey: todayDateKey,
				gameId: input.gameId,
				isDailyGame,
				requiredDailyGames: DAILY_GAME_IDS
			});

			const ctx = await buildEvalContext(userId, outcome.streaks, todayDateKey);
			const unlockedAchievements = await evaluateAndUnlock(userId, ctx);

			const unlockedSlugSet = new Set(unlockedAchievements.map((a) => a.slug));
			const unlockedAvatars: GamificationDelta['unlockedAvatars'] = [];
			if (unlockedSlugSet.size > 0) {
				const allAvatars = await repo.listAvatars({ onlyActive: true });
				for (const av of allAvatars) {
					if (av.unlockAchievementSlug && unlockedSlugSet.has(av.unlockAchievementSlug)) {
						unlockedAvatars.push({
							slug: av.slug,
							nameIt: av.nameIt,
							nameEn: av.nameEn,
							assetPath: av.assetPath,
							accentColor: av.accentColor
						});
					}
				}
			}

			return {
				streaks: toStreakDTO(outcome.streaks, todayDateKey),
				todayDaily: {
					dateKey: todayDateKey,
					completedGames: outcome.activityDay.dailyGamesCompleted,
					requiredGames: DAILY_GAME_IDS,
					completedCount: outcome.activityDay.dailyGamesCompleted.filter((g) => isDailyGameId(g))
						.length,
					totalRequired: DAILY_GAME_IDS.length,
					hasAnyGame: outcome.activityDay.hasAnyGame,
					hasAllDailies: outcome.activityDay.hasAllDailies
				},
				unlockedAchievements,
				unlockedAvatars
			};
		},

		async syncRetroactiveAchievements(userId: string): Promise<number> {
			const allAchievements = await repo.listAchievements({ onlyActive: true });
			if (allAchievements.length === 0) {
				return 0;
			}
			const now = nowFn();
			const todayDateKey = getRomeDateKey(now);
			const streakRow = await repo.getUserStreak(userId);
			const ctx = await buildEvalContext(userId, streakRow, todayDateKey);
			const unlocked = await evaluateAndUnlock(userId, ctx, { useRetroactiveDates: true });
			await repo.markRetroactiveSynced(userId, now);
			return unlocked.length;
		},

		async backfillAllUsers(): Promise<{ usersProcessed: number; achievementsUnlocked: number }> {
			const userIds = await repo.listUserIdsForBackfill();
			let achievementsUnlocked = 0;
			for (const uid of userIds) {
				achievementsUnlocked += await service.syncRetroactiveAchievements(uid);
			}
			return {
				usersProcessed: userIds.length,
				achievementsUnlocked
			};
		},

		async getMyProfile(userId: string): Promise<ProfileOverviewDTO> {
			return buildProfileOverview(userId, true);
		},

		async getPublicProfile(nickname: string, viewerUserId?: string): Promise<ProfileOverviewDTO> {
			const trimmed = nickname.trim();
			if (!trimmed) {
				throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profilo non trovato');
			}
			const identity = await repo.findUserIdentityByNickname(trimmed);
			if (!identity) {
				throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profilo non trovato');
			}
			const isOwn = Boolean(viewerUserId && viewerUserId === identity.id);
			if (!identity.profilePublic && !isOwn) {
				throw new AppError(404, 'PROFILE_NOT_FOUND', 'Questo profilo è privato');
			}
			return buildProfileOverview(identity.id, isOwn);
		},

		async assertAvatarSelectable(userId: string, avatarId: string | null): Promise<void> {
			if (avatarId === null) {
				return;
			}
			const avatar = await repo.findAvatarBySlug(avatarId);
			if (!avatar || !avatar.isActive) {
				throw new AppError(404, 'AVATAR_NOT_FOUND', 'Avatar non trovato o non disponibile');
			}
			if (!avatar.unlockAchievementSlug) {
				return;
			}
			const requiredAch = await repo.findAchievementBySlug(avatar.unlockAchievementSlug);
			if (!requiredAch) {
				return;
			}
			const userAchs = await repo.getUserAchievements(userId);
			const hasUnlocked = userAchs.some((ua) => ua.achievementId === requiredAch.id);
			if (!hasUnlocked) {
				throw new AppError(
					403,
					'AVATAR_LOCKED',
					`Avatar bloccato: sblocca prima il trofeo "${requiredAch.titleIt}"`
				);
			}
		},

		async assertPinnedAchievementsSelectable(
			userId: string,
			achievementIds: string[]
		): Promise<void> {
			if (achievementIds.length === 0) {
				return;
			}
			if (achievementIds.length > 3) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Puoi fissare al massimo 3 trofei in bacheca');
			}
			const uniqueIds = new Set(achievementIds);
			const userAchs = await repo.getUserAchievements(userId);
			const unlockedIds = new Set(userAchs.map((ua) => ua.achievementId));
			for (const id of uniqueIds) {
				if (!unlockedIds.has(id)) {
					throw new AppError(
						403,
						'ACHIEVEMENT_NOT_UNLOCKED',
						'Puoi fissare in bacheca solo trofei già sbloccati'
					);
				}
			}
		},

		async getAdminOverview(): Promise<AdminGamificationOverviewDTO> {
			const [stats, allAchievements, allAvatars] = await Promise.all([
				repo.getAdminStatsSnapshot(),
				repo.listAchievements(),
				repo.listAvatars()
			]);
			const denom = Math.max(1, stats.totalUsers);

			const topAchievements = allAchievements
				.map((ach) => {
					const unlockedCount = stats.achievementUnlockCounts.get(ach.id) ?? 0;
					return {
						id: ach.id,
						slug: ach.slug,
						titleIt: ach.titleIt,
						category: ach.category,
						tier: ach.tier,
						unlockedCount,
						unlockRatePct: Math.round((unlockedCount / denom) * 1000) / 10
					};
				})
				.sort((a, b) => b.unlockedCount - a.unlockedCount);

			const avatarAdoption = allAvatars
				.map((av) => ({
					slug: av.slug,
					nameIt: av.nameIt,
					accentColor: av.accentColor,
					isRare: Boolean(av.unlockAchievementSlug),
					adoptedCount: stats.avatarAdoptionCounts.get(av.slug) ?? 0
				}))
				.sort((a, b) => b.adoptedCount - a.adoptedCount);

			return {
				totalUsers: stats.totalUsers,
				usersWithAchievements: stats.usersWithAchievements,
				totalUnlocks: stats.totalUnlocks,
				unlocksLast7Days: stats.unlocksLast7Days,
				unlocksLast30Days: stats.unlocksLast30Days,
				avgAnyGameStreak: stats.avgAnyGameStreak,
				maxAnyGameStreak: stats.maxAnyGameStreak,
				avgAllDailiesStreak: stats.avgAllDailiesStreak,
				maxAllDailiesStreak: stats.maxAllDailiesStreak,
				achievementsCount: allAchievements.length,
				activeAchievementsCount: allAchievements.filter((a) => a.isActive).length,
				avatarsCount: allAvatars.length,
				topAchievements,
				avatarAdoption
			};
		},

		async listAdminAchievements(): Promise<AdminAchievementItem[]> {
			const [stats, allAchievements] = await Promise.all([
				repo.getAdminStatsSnapshot(),
				repo.listAchievements()
			]);
			const denom = Math.max(1, stats.totalUsers);
			return allAchievements.map((ach) => {
				const unlockedCount = stats.achievementUnlockCounts.get(ach.id) ?? 0;
				return {
					...ach,
					unlockedCount,
					unlockRatePct: Math.round((unlockedCount / denom) * 1000) / 10
				};
			});
		},

		async createAchievement(
			actor: AdminActorContext,
			input: CreateAchievementInput
		): Promise<AchievementRecord> {
			const existing = await repo.findAchievementBySlug(input.slug);
			if (existing) {
				throw new AppError(409, 'ACHIEVEMENT_SLUG_TAKEN', `Slug già esistente: ${input.slug}`);
			}
			const created = await repo.createAchievement(input);
			await repo.writeAuditLog(actor, 'achievement.create', 'achievement', created.id, {
				slug: created.slug,
				tier: created.tier,
				ruleType: created.ruleType
			});
			return created;
		},

		async updateAchievement(
			actor: AdminActorContext,
			id: string,
			patch: UpdateAchievementInput
		): Promise<AchievementRecord> {
			const updated = await repo.updateAchievement(id, patch);
			if (!updated) {
				throw new AppError(404, 'ACHIEVEMENT_NOT_FOUND', 'Trofeo non trovato');
			}
			await repo.writeAuditLog(actor, 'achievement.update', 'achievement', updated.id, {
				slug: updated.slug,
				isActive: updated.isActive,
				threshold: updated.threshold
			});
			return updated;
		},

		async deleteAchievement(actor: AdminActorContext, id: string): Promise<void> {
			const existing = await repo.findAchievementById(id);
			if (!existing) {
				throw new AppError(404, 'ACHIEVEMENT_NOT_FOUND', 'Trofeo non trovato');
			}
			await repo.deleteAchievement(id);
			await repo.writeAuditLog(actor, 'achievement.delete', 'achievement', id, {
				slug: existing.slug
			});
		},

		async listAdminAvatars(): Promise<AdminAvatarItem[]> {
			const [stats, allAvatars] = await Promise.all([
				repo.getAdminStatsSnapshot(),
				repo.listAvatars()
			]);
			return allAvatars.map((av) => ({
				...av,
				adoptedCount: stats.avatarAdoptionCounts.get(av.slug) ?? 0
			}));
		},

		async updateAvatar(
			actor: AdminActorContext,
			slug: string,
			patch: UpdateAvatarInput
		): Promise<AvatarRecord> {
			const updated = await repo.updateAvatar(slug, patch);
			if (!updated) {
				throw new AppError(404, 'AVATAR_NOT_FOUND', 'Avatar non trovato');
			}
			await repo.writeAuditLog(actor, 'avatar.update', 'avatar', slug, {
				isActive: updated.isActive,
				unlockAchievementSlug: updated.unlockAchievementSlug
			});
			return updated;
		},

		async getAdminUserGamification(userId: string): Promise<AdminUserGamificationDetail> {
			const todayDateKey = getRomeDateKey(nowFn());
			const [streakRow, unlockedRows, allAchievements] = await Promise.all([
				repo.getUserStreak(userId),
				repo.getUserAchievements(userId),
				repo.listAchievements()
			]);
			const achMap = new Map(allAchievements.map((a) => [a.id, a]));
			return {
				streaks: toStreakDTO(streakRow, todayDateKey),
				unlockedAchievements: unlockedRows
					.map((row) => {
						const ach = achMap.get(row.achievementId);
						if (!ach) return null;
						return {
							id: ach.id,
							slug: ach.slug,
							tier: ach.tier,
							points: ach.points,
							titleIt: ach.titleIt,
							titleEn: ach.titleEn,
							unlockedAt: row.unlockedAt.toISOString(),
							grantedByAdminId: row.grantedByAdminId
						};
					})
					.filter((item): item is NonNullable<typeof item> => item !== null)
			};
		},

		async grantAchievementToUser(
			actor: AdminActorContext,
			userId: string,
			achievementId: string
		): Promise<void> {
			const [user, ach] = await Promise.all([
				repo.findUserIdentityById(userId),
				repo.findAchievementById(achievementId)
			]);
			if (!user) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
			}
			if (!ach) {
				throw new AppError(404, 'ACHIEVEMENT_NOT_FOUND', 'Trofeo non trovato');
			}
			await repo.insertUserAchievement({
				userId,
				achievementId,
				unlockedAt: nowFn(),
				progressSnapshot: ach.threshold,
				grantedByAdminId: actor.userId ?? actor.email
			});
			await repo.writeAuditLog(actor, 'user_achievement.grant', 'user', userId, {
				achievementId,
				slug: ach.slug
			});
		},

		async revokeAchievementFromUser(
			actor: AdminActorContext,
			userId: string,
			achievementId: string
		): Promise<void> {
			const deleted = await repo.deleteUserAchievement(userId, achievementId);
			if (!deleted) {
				throw new AppError(404, 'USER_ACHIEVEMENT_NOT_FOUND', 'Trofeo non assegnato all’utente');
			}
			await repo.writeAuditLog(actor, 'user_achievement.revoke', 'user', userId, {
				achievementId
			});
		},

		async resetUserStreaks(actor: AdminActorContext, userId: string): Promise<StreakStateDTO> {
			const user = await repo.findUserIdentityById(userId);
			if (!user) {
				throw new AppError(404, 'USER_NOT_FOUND', 'Utente non trovato');
			}
			const reset = await repo.resetUserStreaks(userId);
			await repo.writeAuditLog(actor, 'user_streaks.reset', 'user', userId, {});
			return toStreakDTO(reset, getRomeDateKey(nowFn()));
		}
	};

	return service;
}

export const gamificationService = createGamificationService();
