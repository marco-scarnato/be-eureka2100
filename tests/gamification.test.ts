import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CURRENT_PRIVACY_POLICY_VERSION } from '../src/config/privacy.js';
import { SEED_ACHIEVEMENTS, SEED_AVATARS } from '../src/config/gamificationSeed.js';
import { createApp } from '../src/createApp.js';
import { DAILY_GAME_IDS } from '../src/lib/dailyClock.js';
import type { UserLeaderboardSnapshotEntry } from '../src/lib/gamificationRules.js';
import type { AuthUserContext } from '../src/middleware/auth.js';
import type {
	AchievementRecord,
	AvatarRecord,
	GamificationRepository,
	UserAchievementRow,
	UserActivityDayRecord,
	UserStreakRecord
} from '../src/repositories/gamificationRepository.js';
import type { UserProfile, UserRepository } from '../src/repositories/userRepository.js';
import { createGamificationService } from '../src/services/gamificationService.js';
import { createUserService } from '../src/services/userService.js';
import { advanceStreak, hasCompletedAllDailies } from '../src/lib/gamificationRules.js';

function createMemoryGamificationEnv() {
	const now = new Date('2026-12-28T10:00:00.000Z');
	const nowIso = now.toISOString();

	const usersMap = new Map<string, UserProfile>([
		[
			'u-1',
			{
				id: 'u-1',
				email: 'marco@example.com',
				name: 'Marco',
				nickname: 'Marco',
				nicknameConfirmed: true,
				role: 'user',
				emailVerified: true,
				image: null,
				avatarId: null,
				profilePublic: true,
				pinnedAchievementIds: [],
				privacyAccepted: true,
				privacyAcceptedAt: nowIso,
				privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
				marketingOptIn: false,
				marketingOptInUpdatedAt: null,
				createdAt: nowIso
			}
		],
		[
			'u-2',
			{
				id: 'u-2',
				email: 'private@example.com',
				name: 'Priv',
				nickname: 'PrivUser',
				nicknameConfirmed: true,
				role: 'user',
				emailVerified: true,
				image: null,
				avatarId: 'wolf-cool',
				profilePublic: false,
				pinnedAchievementIds: [],
				privacyAccepted: true,
				privacyAcceptedAt: nowIso,
				privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
				marketingOptIn: false,
				marketingOptInUpdatedAt: null,
				createdAt: nowIso
			}
		]
	]);

	const avatarsMap = new Map<string, AvatarRecord>(
		SEED_AVATARS.map((a) => [a.slug, { ...a, isActive: true, createdAt: now, updatedAt: now }])
	);
	const achsMap = new Map<string, AchievementRecord>(
		SEED_ACHIEVEMENTS.map((a) => {
			const id = randomUUID();
			return [id, { ...a, id, isActive: true, createdAt: now, updatedAt: now }];
		})
	);
	const daysMap = new Map<string, UserActivityDayRecord>();
	const streaksMap = new Map<string, UserStreakRecord>();
	const userAchs: UserAchievementRow[] = [];
	const lbEntries = new Map<string, UserLeaderboardSnapshotEntry[]>();

	const gamRepo: GamificationRepository = {
		async listAvatars(opts) {
			const rows = [...avatarsMap.values()];
			return opts?.onlyActive ? rows.filter((a) => a.isActive) : rows;
		},
		async findAvatarBySlug(slug) {
			return avatarsMap.get(slug) ?? null;
		},
		async updateAvatar(slug, patch) {
			const cur = avatarsMap.get(slug);
			if (!cur) return null;
			const next = { ...cur, ...patch, updatedAt: new Date() };
			avatarsMap.set(slug, next);
			return next;
		},
		async listAchievements(opts) {
			const rows = [...achsMap.values()];
			return opts?.onlyActive ? rows.filter((a) => a.isActive) : rows;
		},
		async findAchievementById(id) {
			return achsMap.get(id) ?? null;
		},
		async findAchievementBySlug(slug) {
			return [...achsMap.values()].find((a) => a.slug === slug) ?? null;
		},
		async createAchievement(input) {
			const row: AchievementRecord = {
				...input,
				id: randomUUID(),
				createdAt: new Date(),
				updatedAt: new Date()
			};
			achsMap.set(row.id, row);
			return row;
		},
		async updateAchievement(id, patch) {
			const cur = achsMap.get(id);
			if (!cur) return null;
			const next = { ...cur, ...patch, updatedAt: new Date() };
			achsMap.set(id, next);
			return next;
		},
		async deleteAchievement(id) {
			return achsMap.delete(id);
		},
		async findUserIdentityById(userId) {
			const u = usersMap.get(userId);
			if (!u) return null;
			return {
				id: u.id,
				nickname: u.nickname,
				avatarId: u.avatarId,
				profilePublic: u.profilePublic,
				pinnedAchievementIds: u.pinnedAchievementIds,
				createdAt: new Date(u.createdAt)
			};
		},
		async findUserIdentityByNickname(nickname) {
			const u = [...usersMap.values()].find(
				(x) => x.nickname.toLowerCase() === nickname.toLowerCase()
			);
			if (!u) return null;
			return {
				id: u.id,
				nickname: u.nickname,
				avatarId: u.avatarId,
				profilePublic: u.profilePublic,
				pinnedAchievementIds: u.pinnedAchievementIds,
				createdAt: new Date(u.createdAt)
			};
		},
		async listUserIdsForBackfill() {
			return [...usersMap.keys()];
		},
		async getUserStreak(userId) {
			return streaksMap.get(userId) ?? null;
		},
		async getUserActivityDay(userId, dateKey) {
			return daysMap.get(`${userId}::${dateKey}`) ?? null;
		},
		async getUserDistinctGamesPlayed(userId) {
			const set = new Set<string>();
			for (const d of daysMap.values()) {
				if (d.userId === userId) d.gamesPlayed.forEach((g) => set.add(g));
			}
			return set;
		},
		async getUserLeaderboardEntries(userId) {
			return lbEntries.get(userId) ?? [];
		},
		async getUserAchievements(userId) {
			return userAchs.filter((ua) => ua.userId === userId);
		},
		async recordActivityAndAdvanceStreaks(input) {
			const key = `${input.userId}::${input.dateKey}`;
			const existing = daysMap.get(key);
			const isNewDay = !existing;
			const games = new Set(existing?.gamesPlayed ?? []);
			games.add(input.gameId);
			const dailies = new Set(existing?.dailyGamesCompleted ?? []);
			if (input.isDailyGame) dailies.add(input.gameId);
			const wasAll = Boolean(existing?.hasAllDailies);
			const nextAll = wasAll || hasCompletedAllDailies([...dailies], input.requiredDailyGames);
			const becameAll = !wasAll && nextAll;
			const day: UserActivityDayRecord = {
				userId: input.userId,
				dateKey: input.dateKey,
				gamesPlayed: [...games],
				dailyGamesCompleted: [...dailies],
				matchesCount: (existing?.matchesCount ?? 0) + 1,
				hasAnyGame: true,
				hasAllDailies: nextAll
			};
			daysMap.set(key, day);

			const prevStreak = streaksMap.get(input.userId) ?? {
				userId: input.userId,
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
				updatedAt: now
			};
			const anyAdv = advanceStreak(
				prevStreak.anyGameCurrentStreak,
				prevStreak.anyGameBestStreak,
				prevStreak.anyGameLastDateKey,
				input.dateKey
			);
			const allAdv = becameAll
				? advanceStreak(
						prevStreak.allDailiesCurrentStreak,
						prevStreak.allDailiesBestStreak,
						prevStreak.allDailiesLastDateKey,
						input.dateKey
					)
				: {
						current: prevStreak.allDailiesCurrentStreak,
						best: prevStreak.allDailiesBestStreak,
						lastDateKey: prevStreak.allDailiesLastDateKey
					};
			const nextStreak: UserStreakRecord = {
				...prevStreak,
				anyGameCurrentStreak: anyAdv.current,
				anyGameBestStreak: anyAdv.best,
				anyGameLastDateKey: anyAdv.lastDateKey,
				allDailiesCurrentStreak: allAdv.current,
				allDailiesBestStreak: allAdv.best,
				allDailiesLastDateKey: allAdv.lastDateKey,
				totalActiveDays: prevStreak.totalActiveDays + (isNewDay ? 1 : 0),
				totalDailySweeps: prevStreak.totalDailySweeps + (becameAll ? 1 : 0),
				totalMatchesCompleted: prevStreak.totalMatchesCompleted + 1,
				updatedAt: now
			};
			streaksMap.set(input.userId, nextStreak);
			return { activityDay: day, streaks: nextStreak, becameAllDailiesToday: becameAll };
		},
		async markRetroactiveSynced(userId, at) {
			const cur = streaksMap.get(userId) ?? {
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
				updatedAt: at
			};
			streaksMap.set(userId, { ...cur, retroactiveSyncedAt: at });
		},
		async resetUserStreaks(userId) {
			const cur = streaksMap.get(userId)!;
			const next = {
				...cur,
				anyGameCurrentStreak: 0,
				anyGameBestStreak: 0,
				anyGameLastDateKey: null,
				allDailiesCurrentStreak: 0,
				allDailiesBestStreak: 0,
				allDailiesLastDateKey: null
			};
			streaksMap.set(userId, next);
			return next;
		},
		async insertUserAchievement(input) {
			if (
				userAchs.some(
					(ua) => ua.userId === input.userId && ua.achievementId === input.achievementId
				)
			) {
				return null;
			}
			const row: UserAchievementRow = {
				id: randomUUID(),
				userId: input.userId,
				achievementId: input.achievementId,
				unlockedAt: input.unlockedAt,
				progressSnapshot: input.progressSnapshot,
				grantedByAdminId: input.grantedByAdminId ?? null
			};
			userAchs.push(row);
			return row;
		},
		async deleteUserAchievement(userId, achievementId) {
			const idx = userAchs.findIndex(
				(ua) => ua.userId === userId && ua.achievementId === achievementId
			);
			if (idx < 0) return false;
			userAchs.splice(idx, 1);
			return true;
		},
		async getAdminStatsSnapshot() {
			return {
				totalUsers: usersMap.size,
				usersWithAchievements: new Set(userAchs.map((u) => u.userId)).size,
				totalUnlocks: userAchs.length,
				unlocksLast7Days: userAchs.length,
				unlocksLast30Days: userAchs.length,
				avgAnyGameStreak: 1,
				maxAnyGameStreak: 1,
				avgAllDailiesStreak: 0,
				maxAllDailiesStreak: 0,
				achievementUnlockCounts: new Map(),
				avatarAdoptionCounts: new Map()
			};
		},
		async writeAuditLog() {
			// no-op in memory
		}
	};

	const userRepo: UserRepository = {
		async findById(id) {
			return usersMap.get(id) ?? null;
		},
		async findByEmail(email) {
			return [...usersMap.values()].find((u) => u.email === email) ?? null;
		},
		async isNicknameTaken(nick, excludeId) {
			return [...usersMap.values()].some(
				(u) => u.nickname.toLowerCase() === nick.toLowerCase() && u.id !== excludeId
			);
		},
		async updateNickname(id, nickname) {
			const u = usersMap.get(id);
			if (!u) return null;
			const next = { ...u, nickname, nicknameConfirmed: true };
			usersMap.set(id, next);
			return next;
		},
		async updatePreferences(id, input) {
			const u = usersMap.get(id);
			if (!u) return null;
			const next = {
				...u,
				...(input.avatarId !== undefined ? { avatarId: input.avatarId } : {}),
				...(input.profilePublic !== undefined ? { profilePublic: input.profilePublic } : {}),
				...(input.pinnedAchievementIds !== undefined
					? { pinnedAchievementIds: input.pinnedAchievementIds }
					: {}),
				...(input.marketingOptIn !== undefined ? { marketingOptIn: input.marketingOptIn } : {})
			};
			usersMap.set(id, next);
			return next;
		},
		async listMarketingContacts() {
			return [];
		},
		async deleteById(id) {
			return usersMap.delete(id);
		}
	};

	const gamificationService = createGamificationService({
		repo: gamRepo,
		nowProvider: () => now
	});
	const userService = createUserService(userRepo);

	const authUser: AuthUserContext = {
		id: 'u-1',
		email: 'marco@example.com',
		name: 'Marco',
		nickname: 'Marco',
		nicknameConfirmed: true,
		role: 'user',
		image: null
	};

	const app = createApp({
		corsOrigins: ['http://localhost:5173'],
		isGoogleOAuthConfigured: false,
		adminApiKey: 'test-admin-key',
		checkDbHealth: async () => true,
		resolveSession: async (c) => (c.req.header('authorization') === 'Bearer u1' ? authUser : null),
		userRepository: userRepo,
		userService,
		gamificationRepository: gamRepo,
		gamificationService
	});

	return { app, lbEntries, gamificationService, streaksMap, achsMap, userAchs };
}

describe('gamification REST routes', () => {
	it('returns public catalog with 20 avatars and seeded achievements', async () => {
		const { app } = createMemoryGamificationEnv();
		const res = await app.request('/api/v1/gamification/catalog');
		expect(res.status).toBe(200);
		const body = (await res.json()) as { avatars: unknown[]; achievements: unknown[] };
		expect(body.avatars.length).toBe(20);
		expect(body.achievements.length).toBeGreaterThanOrEqual(50);
	});

	it('tracks daily streaks and all-dailies sweep on POST /api/v1/gamification/matches', async () => {
		const { app } = createMemoryGamificationEnv();

		for (const gameId of DAILY_GAME_IDS) {
			const res = await app.request('/api/v1/gamification/matches', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: 'Bearer u1'
				},
				body: JSON.stringify({
					gameId,
					mode: 'daily',
					outcome: gameId === 'wordle' ? 'lost' : 'completed',
					score: 0,
					isDaily: true
				})
			});
			expect(res.status).toBe(200);
		}

		const meRes = await app.request('/api/v1/gamification/me', {
			headers: { Authorization: 'Bearer u1' }
		});
		expect(meRes.status).toBe(200);
		const me = (await meRes.json()) as {
			streaks: { anyGameCurrent: number; allDailiesCurrent: number; totalDailySweeps: number };
			todayDaily: { hasAllDailies: boolean; completedCount: number };
			achievements: Array<{ slug: string; unlocked: boolean }>;
		};

		expect(me.streaks.anyGameCurrent).toBe(1);
		expect(me.streaks.allDailiesCurrent).toBe(1);
		expect(me.streaks.totalDailySweeps).toBe(1);
		expect(me.todayDaily.hasAllDailies).toBe(true);
		expect(me.todayDaily.completedCount).toBe(DAILY_GAME_IDS.length);
		expect(me.achievements.find((a) => a.slug === 'streak-any-1')?.unlocked).toBe(true);
		expect(me.achievements.find((a) => a.slug === 'streak-all-dailies-1')?.unlocked).toBe(true);
	});

	it('validates free vs locked rare avatars on PATCH /api/v1/users/me', async () => {
		const { app } = createMemoryGamificationEnv();

		// Free avatar works
		const okRes = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', Authorization: 'Bearer u1' },
			body: JSON.stringify({ avatarId: 'wolf-cool' })
		});
		expect(okRes.status).toBe(200);
		const okBody = (await okRes.json()) as { user: { avatarId: string } };
		expect(okBody.user.avatarId).toBe('wolf-cool');

		// Locked rare avatar is rejected with 403
		const lockedRes = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', Authorization: 'Bearer u1' },
			body: JSON.stringify({ avatarId: 'lion-emperor' })
		});
		expect(lockedRes.status).toBe(403);
	});

	it('retroactively unlocks score trophies and rare avatars from leaderboard entries', async () => {
		const { app, lbEntries } = createMemoryGamificationEnv();
		lbEntries.set('u-1', [
			{
				gameId: 'wordle',
				mode: 'daily',
				score: 900,
				attemptsCount: 2,
				achievedAt: new Date('2026-11-01T12:00:00Z')
			}
		]);

		const meRes = await app.request('/api/v1/gamification/me', {
			headers: { Authorization: 'Bearer u1' }
		});
		expect(meRes.status).toBe(200);
		const me = (await meRes.json()) as {
			achievements: Array<{ slug: string; unlocked: boolean }>;
			avatars: Array<{ slug: string; unlocked: boolean }>;
		};
		expect(me.achievements.find((a) => a.slug === 'score-wordle-daily-800')?.unlocked).toBe(true);
		expect(me.avatars.find((a) => a.slug === 'chameleon-wordsmith')?.unlocked).toBe(true);

		// Now selecting chameleon-wordsmith succeeds!
		const patchRes = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', Authorization: 'Bearer u1' },
			body: JSON.stringify({ avatarId: 'chameleon-wordsmith' })
		});
		expect(patchRes.status).toBe(200);
	});

	it('respects profilePublic privacy on GET /api/v1/profiles/:nickname', async () => {
		const { app } = createMemoryGamificationEnv();

		const pubRes = await app.request('/api/v1/profiles/marco');
		expect(pubRes.status).toBe(200);
		const pubBody = (await pubRes.json()) as { user: Record<string, unknown> };
		expect(pubBody.user.nickname).toBe('Marco');
		expect(pubBody.user.email).toBeUndefined();

		const privRes = await app.request('/api/v1/profiles/PrivUser');
		expect(privRes.status).toBe(404);
	});

	it('serves admin gamification endpoints behind admin key', async () => {
		const { app } = createMemoryGamificationEnv();
		const unauth = await app.request('/api/v1/admin/gamification/overview');
		expect(unauth.status).toBe(401);

		const auth = await app.request('/api/v1/admin/gamification/overview', {
			headers: { 'x-admin-api-key': 'test-admin-key' }
		});
		expect(auth.status).toBe(200);
		const body = (await auth.json()) as { avatarsCount: number; achievementsCount: number };
		expect(body.avatarsCount).toBe(20);
		expect(body.achievementsCount).toBeGreaterThanOrEqual(50);
	});

	it('auto-reconciles eligible achievements on GET /api/v1/gamification/me even when retroactiveSyncedAt is already set', async () => {
		const { app, lbEntries, streaksMap, userAchs } = createMemoryGamificationEnv();

		// Simulate a user previously synced against an empty catalog before achievements were seeded
		streaksMap.set('u-1', {
			userId: 'u-1',
			anyGameCurrentStreak: 1,
			anyGameBestStreak: 1,
			anyGameLastDateKey: '2026-12-28',
			allDailiesCurrentStreak: 0,
			allDailiesBestStreak: 0,
			allDailiesLastDateKey: null,
			totalActiveDays: 1,
			totalDailySweeps: 0,
			totalMatchesCompleted: 10,
			retroactiveSyncedAt: new Date('2026-12-27T12:00:00Z'),
			updatedAt: new Date('2026-12-28T09:00:00Z')
		});

		lbEntries.set('u-1', [
			{
				gameId: 'wordle',
				mode: 'daily',
				score: 850,
				attemptsCount: 4,
				achievedAt: new Date('2026-12-20T10:00:00Z')
			},
			{
				gameId: 'wordle',
				mode: '5',
				score: 750,
				attemptsCount: 3,
				achievedAt: new Date('2026-12-21T10:00:00Z')
			},
			{
				gameId: 'vita-da-imperatore',
				mode: 'story',
				score: 700,
				attemptsCount: 2,
				achievedAt: new Date('2026-12-22T10:00:00Z')
			},
			{
				gameId: 'sudoku',
				mode: 'easy',
				score: 200,
				attemptsCount: 1,
				achievedAt: new Date('2026-12-23T10:00:00Z')
			}
		]);

		const meRes = await app.request('/api/v1/gamification/me', {
			headers: { Authorization: 'Bearer u1' }
		});
		expect(meRes.status).toBe(200);
		const me = (await meRes.json()) as {
			stats: { unlockedCount: number; totalPoints: number };
			achievements: Array<{ slug: string; unlocked: boolean; progressPct: number; points: number }>;
			avatars: Array<{ slug: string; unlocked: boolean }>;
		};

		const expectedUnlocked = [
			'streak-any-1',
			'explorer-games-3',
			'milestone-matches-10',
			'score-wordle-daily-600',
			'score-wordle-daily-800',
			'score-wordle-5-700',
			'score-vita-da-imperatore-story-600'
		];
		for (const slug of expectedUnlocked) {
			const ach = me.achievements.find((a) => a.slug === slug);
			expect(ach?.unlocked).toBe(true);
			expect(ach?.progressPct).toBe(100);
		}

		// Manual trophy must stay locked
		expect(me.achievements.find((a) => a.slug === 'special-pioneer')?.unlocked).toBe(false);

		// Persisted in user_achievements and reflected in stats & rare avatar unlocks
		expect(userAchs.length).toBe(me.stats.unlockedCount);
		const expectedPoints = me.achievements
			.filter((a) => a.unlocked)
			.reduce((sum, a) => sum + a.points, 0);
		expect(me.stats.totalPoints).toBe(expectedPoints);
		expect(me.avatars.find((a) => a.slug === 'chameleon-wordsmith')?.unlocked).toBe(true);
	});

	it('does not mark retroactiveSyncedAt when the achievements catalog is empty', async () => {
		const { gamificationService, achsMap, streaksMap } = createMemoryGamificationEnv();
		achsMap.clear();

		const unlocked = await gamificationService.syncRetroactiveAchievements('u-1');
		expect(unlocked).toBe(0);
		expect(streaksMap.get('u-1')?.retroactiveSyncedAt ?? null).toBeNull();
	});
});
