import { describe, expect, it } from 'vitest';
import { CURRENT_PRIVACY_POLICY_VERSION } from '../src/config/privacy.js';
import type { SortDirection } from '../src/config/games.js';
import { GAME_REGISTRY } from '../src/config/games.js';
import { createApp } from '../src/createApp.js';
import {
	DAILY_GAME_IDS,
	defaultDailySeed,
	getDailyChallengeNumber,
	type DailyGameId
} from '../src/lib/dailyClock.js';
import {
	findMatchingSurveyBucket,
	normalizeSurveyAnswer,
	type SurveyBucketCandidate
} from '../src/lib/surveyNormalizer.js';
import type { AuthUserContext } from '../src/middleware/auth.js';
import type {
	DailyChallengeRecord,
	DailyChallengeRepository
} from '../src/repositories/dailyChallengeRepository.js';
import type { GameStatsRepository } from '../src/repositories/gameStatsRepository.js';
import { buildQuestionStats, type SurveyRepository } from '../src/repositories/surveyRepository.js';
import type {
	LeaderboardRepository,
	RankedLeaderboardRow,
	StoredLeaderboardEntry,
	UpsertScoreInput,
	UpsertScoreOutcome,
	UserRankEntry
} from '../src/repositories/leaderboardRepository.js';
import type {
	MarketingContact,
	UserProfile,
	UserRepository
} from '../src/repositories/userRepository.js';
import { createLeaderboardService } from '../src/services/leaderboardService.js';
import { createUserService } from '../src/services/userService.js';

function createInMemoryRepos() {
	const nowIso = '2026-12-09T09:00:00.000Z';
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
				marketingOptIn: true,
				marketingOptInUpdatedAt: nowIso,
				createdAt: nowIso
			}
		],
		[
			'u-2',
			{
				id: 'u-2',
				email: 'elena@example.com',
				name: 'Elena',
				nickname: 'Elena',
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
		]
	]);

	const verifiedMap = new Map<string, boolean>([
		['u-1', true],
		['u-2', true]
	]);

	for (let i = 3; i <= 15; i += 1) {
		const isUnverifiedSubscriber = i === 3;
		usersMap.set(`u-${i}`, {
			id: `u-${i}`,
			email: isUnverifiedSubscriber ? '=unverified@example.com' : `p${i}@example.com`,
			name: `Player ${i}`,
			nickname: `Player_${i}`,
			nicknameConfirmed: true,
			role: 'user',
			emailVerified: !isUnverifiedSubscriber,
			image: null,
			avatarId: null,
			profilePublic: true,
			pinnedAchievementIds: [],
			privacyAccepted: true,
			privacyAcceptedAt: nowIso,
			privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
			marketingOptIn: isUnverifiedSubscriber,
			marketingOptInUpdatedAt: isUnverifiedSubscriber ? nowIso : null,
			createdAt: nowIso
		});
		verifiedMap.set(`u-${i}`, !isUnverifiedSubscriber);
	}

	const entries: StoredLeaderboardEntry[] = [];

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
			const updated = { ...existing, nickname, nicknameConfirmed: true };
			usersMap.set(userId, updated);
			return updated;
		},
		async updatePreferences(userId, input) {
			const existing = usersMap.get(userId);
			if (!existing) return null;
			const timestamp = new Date().toISOString();
			const updated: UserProfile = {
				...existing,
				...(input.marketingOptIn !== undefined
					? {
							marketingOptIn: input.marketingOptIn,
							marketingOptInUpdatedAt: timestamp
						}
					: {}),
				...(input.privacyAccepted === true
					? {
							privacyAccepted: true,
							privacyAcceptedAt: timestamp,
							privacyVersion: input.privacyVersion ?? CURRENT_PRIVACY_POLICY_VERSION
						}
					: {})
			};
			usersMap.set(userId, updated);
			return updated;
		},
		async listMarketingContacts(options) {
			const onlyVerified = options?.onlyVerified ?? true;
			const list: MarketingContact[] = [];
			for (const user of usersMap.values()) {
				const emailVerified = verifiedMap.get(user.id) ?? false;
				if (!user.marketingOptIn) continue;
				if (onlyVerified && !emailVerified) continue;
				list.push({
					email: user.email,
					nickname: user.nickname,
					emailVerified,
					marketingOptInUpdatedAt: user.marketingOptInUpdatedAt,
					privacyAcceptedAt: user.privacyAcceptedAt,
					privacyVersion: user.privacyVersion
				});
			}
			return list;
		},
		async deleteById(userId) {
			const existed = usersMap.delete(userId);
			verifiedMap.delete(userId);
			if (!existed) return false;
			for (let i = entries.length - 1; i >= 0; i -= 1) {
				if (entries[i]?.userId === userId) {
					entries.splice(i, 1);
				}
			}
			return true;
		}
	};

	function sortEntries(list: StoredLeaderboardEntry[], direction: SortDirection) {
		return [...list].sort((a, b) => {
			if (a.score !== b.score) {
				return direction === 'asc' ? a.score - b.score : b.score - a.score;
			}
			return a.achievedAt.getTime() - b.achievedAt.getTime();
		});
	}

	const lbRepo: LeaderboardRepository = {
		async upsertBestScore(input: UpsertScoreInput): Promise<UpsertScoreOutcome> {
			const existing = entries.find(
				(e) => e.userId === input.userId && e.gameId === input.gameId && e.mode === input.mode
			);
			const now = new Date();
			if (!existing) {
				const created: StoredLeaderboardEntry = {
					id: `lb-${entries.length + 1}`,
					userId: input.userId,
					gameId: input.gameId,
					mode: input.mode,
					score: input.score,
					attemptsCount: 1,
					metadata: input.metadata,
					achievedAt: now,
					updatedAt: now
				};
				entries.push(created);
				return { entry: created, isNewRecord: true };
			}

			existing.attemptsCount += 1;
			existing.updatedAt = now;
			const isBetter =
				input.sortDirection === 'asc' ? input.score < existing.score : input.score > existing.score;
			if (isBetter) {
				existing.score = input.score;
				existing.metadata = input.metadata;
				existing.achievedAt = now;
			}
			return { entry: existing, isNewRecord: isBetter };
		},

		async getTopEntries(gameId, mode, sortDirection, limit = 10): Promise<RankedLeaderboardRow[]> {
			const filtered = sortEntries(
				entries.filter((e) => e.gameId === gameId && e.mode === mode),
				sortDirection
			).slice(0, limit);
			return filtered.map((e) => ({
				userId: e.userId,
				nickname: usersMap.get(e.userId)?.nickname ?? 'Unknown',
				score: e.score,
				achievedAt: e.achievedAt
			}));
		},

		async getTotalPlayers(gameId, mode): Promise<number> {
			return entries.filter((e) => e.gameId === gameId && e.mode === mode).length;
		},

		async getUserRankEntry(userId, gameId, mode, sortDirection): Promise<UserRankEntry | null> {
			const sorted = sortEntries(
				entries.filter((e) => e.gameId === gameId && e.mode === mode),
				sortDirection
			);
			const idx = sorted.findIndex((e) => e.userId === userId);
			if (idx === -1) return null;
			const entry = sorted[idx]!;
			return {
				entry,
				nickname: usersMap.get(userId)?.nickname ?? 'Unknown',
				rank: idx + 1
			};
		}
	};

	const playCounts = new Map<string, number>();
	const gameStatsRepo: GameStatsRepository = {
		async incrementPlayCount(gameId) {
			const next = (playCounts.get(gameId) ?? 0) + 1;
			playCounts.set(gameId, next);
			return { gameId, playsCount: next };
		},
		async listPopularity() {
			return GAME_REGISTRY.map((game) => {
				const gameEntries = entries.filter((e) => e.gameId === game.gameId);
				const attempts = gameEntries.reduce((sum, e) => sum + e.attemptsCount, 0);
				const playersCount = new Set(gameEntries.map((e) => e.userId)).size;
				return {
					gameId: game.gameId,
					playsCount: Math.max(playCounts.get(game.gameId) ?? 0, attempts),
					playersCount
				};
			}).sort((a, b) => b.playsCount - a.playsCount || b.playersCount - a.playersCount);
		}
	};

	const dailyStore = new Map<string, DailyChallengeRecord>();
	const dailyRepo: DailyChallengeRepository = {
		async getOrCreateForDate(dateKey: string, lang: 'it' | 'en' = 'it') {
			const challengeNumber = getDailyChallengeNumber(dateKey);
			return DAILY_GAME_IDS.map((gameId) => {
				const key = `${dateKey}:${gameId}:${lang}`;
				let existing = dailyStore.get(key);
				if (!existing) {
					existing = {
						dateKey,
						gameId,
						lang,
						challengeNumber,
						seed: defaultDailySeed(gameId, dateKey),
						overrideKey: null,
						pinnedItemKeys: null
					};
					dailyStore.set(key, existing);
				}
				return existing;
			});
		},
		async getOrCreateForGame(dateKey: string, gameId: DailyGameId, lang: 'it' | 'en' = 'it') {
			const list = await this.getOrCreateForDate(dateKey, lang);
			return list.find((r) => r.gameId === gameId)!;
		}
	};

	interface StoredSurveyBucket extends SurveyBucketCandidate {
		questionId: string;
		gameplayVotes: number;
		postgameVotes: number;
	}
	const surveyBuckets: StoredSurveyBucket[] = [];
	const surveyRepo: SurveyRepository = {
		async recordResponse(input) {
			const norm = normalizeSurveyAnswer(input.rawAnswer);
			if (!norm.valid) {
				return { accepted: false, reason: norm.reason };
			}
			const existing = surveyBuckets.filter((b) => b.questionId === input.questionId);
			const matched = findMatchingSurveyBucket(norm.canonicalKey, existing, input.matchedLabel);
			const gpInc = input.source === 'gameplay' ? 1 : 0;
			const pgInc = input.source === 'postgame' ? 1 : 0;
			if (matched) {
				matched.votesCount += 1;
				matched.gameplayVotes += gpInc;
				matched.postgameVotes += pgInc;
				if (
					norm.canonicalKey !== matched.canonicalKey &&
					!matched.aliases.includes(norm.canonicalKey)
				) {
					matched.aliases.push(norm.canonicalKey);
				}
				return {
					accepted: true,
					merged: true,
					bucket: {
						canonicalKey: matched.canonicalKey,
						displayLabel: matched.displayLabel,
						votesCount: matched.votesCount
					}
				};
			}
			let canonicalKey = norm.canonicalKey;
			let displayLabel = norm.displayLabel;
			const aliases: string[] = [];
			if (input.matchedLabel) {
				const hint = normalizeSurveyAnswer(input.matchedLabel);
				if (hint.valid) {
					if (hint.canonicalKey !== canonicalKey) aliases.push(canonicalKey);
					canonicalKey = hint.canonicalKey;
					displayLabel = hint.displayLabel;
				}
			}
			const created: StoredSurveyBucket = {
				id: `sb-${surveyBuckets.length + 1}`,
				questionId: input.questionId,
				canonicalKey,
				displayLabel,
				aliases,
				votesCount: 1,
				gameplayVotes: gpInc,
				postgameVotes: pgInc
			};
			surveyBuckets.push(created);
			return {
				accepted: true,
				merged: false,
				bucket: {
					canonicalKey: created.canonicalKey,
					displayLabel: created.displayLabel,
					votesCount: created.votesCount
				}
			};
		},
		async getQuestionStats(questionId) {
			return buildQuestionStats(
				questionId,
				surveyBuckets.filter((b) => b.questionId === questionId)
			);
		},
		async exportAllStats() {
			const ids = [...new Set(surveyBuckets.map((b) => b.questionId))];
			return ids.map((id) =>
				buildQuestionStats(
					id,
					surveyBuckets.filter((b) => b.questionId === id)
				)
			);
		},
		async deleteBucket(bucketId) {
			const idx = surveyBuckets.findIndex((b) => b.id === bucketId);
			if (idx === -1) return false;
			surveyBuckets.splice(idx, 1);
			return true;
		}
	};

	return { usersMap, entries, userRepo, lbRepo, gameStatsRepo, dailyRepo, surveyRepo };
}

function buildTestApp(dbHealthy = true, adminApiKey?: string) {
	const { usersMap, entries, userRepo, lbRepo, gameStatsRepo, dailyRepo, surveyRepo } =
		createInMemoryRepos();
	const userService = createUserService(userRepo);
	const leaderboardService = createLeaderboardService(lbRepo);

	const app = createApp({
		corsOrigins: ['http://localhost:5173'],
		isGoogleOAuthConfigured: false,
		adminApiKey,
		checkDbHealth: async () => dbHealthy,
		resolveSession: async (c): Promise<AuthUserContext | null> => {
			const header = c.req.header('x-test-user');
			if (!header) return null;
			const user = usersMap.get(header);
			return user ?? null;
		},
		authHandler: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
		userRepository: userRepo,
		gameStatsRepository: gameStatsRepo,
		dailyChallengeRepository: dailyRepo,
		surveyRepository: surveyRepo,
		userService,
		leaderboardService
	});

	return { app, usersMap, entries };
}

describe('HTTP API routes', () => {
	it('returns health status and 503 when db is down', async () => {
		const { app: healthyApp } = buildTestApp(true);
		const okRes = await healthyApp.request('/api/v1/health');
		expect(okRes.status).toBe(200);
		expect(await okRes.json()).toMatchObject({
			status: 'ok',
			db: 'ok',
			authProviders: { emailPassword: true, google: false }
		});

		const { app: unhealthyApp } = buildTestApp(false);
		const errRes = await unhealthyApp.request('/api/v1/health');
		expect(errRes.status).toBe(503);
	});

	it('returns the 14 games catalog and tracks game popularity', async () => {
		const { app } = buildTestApp();
		const res = await app.request('/api/v1/games');
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			games: Array<{ gameId: string; category: string; isNew: boolean }>;
		};
		expect(body.games).toHaveLength(14);
		expect(body.games.find((g) => g.gameId === 'quartets')).toMatchObject({
			category: 'parole',
			isNew: false
		});
		expect(body.games.find((g) => g.gameId === 'trend-predictor')).toMatchObject({
			category: 'trivia',
			isNew: true
		});
		expect(body.games.find((g) => g.gameId === 'daily-quiz')).toMatchObject({
			category: 'trivia',
			isNew: true
		});

		const unknownPlay = await app.request('/api/v1/games/non-existent/play', { method: 'POST' });
		expect(unknownPlay.status).toBe(404);

		const p1 = await app.request('/api/v1/games/quartets/play', { method: 'POST' });
		expect(p1.status).toBe(200);
		expect(await p1.json()).toEqual({ gameId: 'quartets', playsCount: 1 });

		const p2 = await app.request('/api/v1/games/quartets/play', { method: 'POST' });
		expect(p2.status).toBe(200);
		expect(await p2.json()).toEqual({ gameId: 'quartets', playsCount: 2 });

		const p3 = await app.request('/api/v1/games/wordle/play', { method: 'POST' });
		expect(p3.status).toBe(200);

		const popRes = await app.request('/api/v1/games/popular');
		expect(popRes.status).toBe(200);
		const popBody = (await popRes.json()) as {
			games: Array<{ gameId: string; playsCount: number }>;
		};
		expect(popBody.games[0]).toMatchObject({ gameId: 'quartets', playsCount: 2 });
		expect(popBody.games[1]).toMatchObject({ gameId: 'wordle', playsCount: 1 });
	});

	it('enforces auth on profile and updates nickname with uniqueness check', async () => {
		const { app } = buildTestApp();

		const unauth = await app.request('/api/v1/users/me');
		expect(unauth.status).toBe(401);

		const me = await app.request('/api/v1/users/me', { headers: { 'x-test-user': 'u-1' } });
		expect(me.status).toBe(200);
		expect(await me.json()).toMatchObject({ user: { nickname: 'Marco' } });

		const conflict = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ nickname: 'elena' })
		});
		expect(conflict.status).toBe(409);

		const updated = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ nickname: 'Marco_2100' })
		});
		expect(updated.status).toBe(200);
		expect(await updated.json()).toMatchObject({
			user: { nickname: 'Marco_2100', nicknameConfirmed: true }
		});

		const avail = await app.request('/api/v1/users/nickname-available?nickname=marco_2100');
		expect(avail.status).toBe(200);
		expect(await avail.json()).toEqual({
			nickname: 'marco_2100',
			available: false,
			reason: 'taken'
		});
	});

	it('submits best scores, returns Top 10 public list and personal Top xx% row', async () => {
		const { app } = buildTestApp();

		const unauthScore = await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ gameId: 'tetromix', mode: 'marathon', score: 1000 })
		});
		expect(unauthScore.status).toBe(401);

		for (let i = 3; i <= 15; i += 1) {
			const res = await app.request('/api/v1/scores', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'x-test-user': `u-${i}` },
				body: JSON.stringify({ gameId: 'tetromix', mode: 'marathon', score: i * 1000 })
			});
			expect(res.status).toBe(200);
		}

		const firstRun = await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ gameId: 'tetromix', mode: 'marathon', score: 1500 })
		});
		expect(firstRun.status).toBe(200);
		expect(await firstRun.json()).toMatchObject({
			isNewRecord: true,
			bestScore: 1500,
			rank: 14,
			totalPlayers: 14,
			topPercent: 100,
			topPercentLabel: 'Top 100%',
			inTopTen: false
		});

		const worseRun = await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ gameId: 'tetromix', mode: 'marathon', score: 900 })
		});
		expect(worseRun.status).toBe(200);
		expect(await worseRun.json()).toMatchObject({
			isNewRecord: false,
			bestScore: 1500,
			attemptsCount: 2
		});

		const anonBoard = await app.request('/api/v1/leaderboards/tetromix/marathon');
		expect(anonBoard.status).toBe(200);
		const anonJson = (await anonBoard.json()) as {
			top: Array<{ rank: number }>;
			me: null;
			totalPlayers: number;
		};
		expect(anonJson.top).toHaveLength(10);
		expect(anonJson.totalPlayers).toBe(14);
		expect(anonJson.me).toBeNull();

		const userBoard = await app.request('/api/v1/leaderboards/tetromix/marathon', {
			headers: { 'x-test-user': 'u-1' }
		});
		expect(userBoard.status).toBe(200);
		expect(await userBoard.json()).toMatchObject({
			totalPlayers: 14,
			me: {
				rank: 14,
				nickname: 'Marco',
				score: 1500,
				topPercent: 100,
				topPercentLabel: 'Top 100%',
				inTopTen: false
			}
		});
	});

	it('ranks wordle quordle and vita-da-imperatore story descending by points', async () => {
		const { app } = buildTestApp();

		await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ gameId: 'wordle', mode: 'quordle', score: 1500 })
		});
		await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-2' },
			body: JSON.stringify({ gameId: 'wordle', mode: 'quordle', score: 1950 })
		});

		const res = await app.request('/api/v1/leaderboards/wordle/quordle', {
			headers: { 'x-test-user': 'u-1' }
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			sortDirection: 'desc',
			metricUnit: 'points',
			top: [
				{ rank: 1, nickname: 'Elena', score: 1950 },
				{ rank: 2, nickname: 'Marco', score: 1500 }
			],
			me: {
				rank: 2,
				topPercent: 100,
				topPercentLabel: 'Top 100%',
				inTopTen: true
			}
		});

		const storyRes = await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ gameId: 'vita-da-imperatore', mode: 'story', score: 2650 })
		});
		expect(storyRes.status).toBe(200);
	});

	it('updates privacyAccepted via PATCH /me and clears session cookies on DELETE /me', async () => {
		const { app, usersMap } = buildTestApp();
		const u1 = usersMap.get('u-1')!;
		u1.privacyAccepted = false;
		u1.privacyAcceptedAt = null;
		u1.privacyVersion = null;

		const acceptRes = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ privacyAccepted: true })
		});
		expect(acceptRes.status).toBe(200);
		expect(await acceptRes.json()).toMatchObject({
			user: { id: 'u-1', privacyAccepted: true, privacyVersion: '2026-12-10' }
		});

		const deletedRes = await app.request('/api/v1/users/me', {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ confirmation: 'Confermo Eliminazione' })
		});
		expect(deletedRes.status).toBe(200);
		const cookies = deletedRes.headers.getSetCookie?.() ?? [
			deletedRes.headers.get('set-cookie') ?? ''
		];
		const joined = cookies.join(';');
		expect(joined).toContain('better-auth.session_token=;');
		expect(joined).toContain('Max-Age=0');
	});

	it('requires exact confirmation to delete account and removes user scores', async () => {
		const { app } = buildTestApp();

		const unauth = await app.request('/api/v1/users/me', {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ confirmation: 'Confermo Eliminazione' })
		});
		expect(unauth.status).toBe(401);

		await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ gameId: 'tetromix', mode: 'marathon', score: 15000 })
		});

		const wrongConfirmation = await app.request('/api/v1/users/me', {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ confirmation: 'confermo eliminazione' })
		});
		expect(wrongConfirmation.status).toBe(400);

		const deletedRes = await app.request('/api/v1/users/me', {
			method: 'DELETE',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ confirmation: 'Confermo Eliminazione' })
		});
		expect(deletedRes.status).toBe(200);
		expect(await deletedRes.json()).toEqual({ deleted: true });

		const afterMe = await app.request('/api/v1/users/me', {
			headers: { 'x-test-user': 'u-1' }
		});
		expect(afterMe.status).toBe(401);

		const lbRes = await app.request('/api/v1/leaderboards/tetromix/marathon');
		expect(lbRes.status).toBe(200);
		const lbBody = (await lbRes.json()) as { top: unknown[]; totalPlayers: number };
		expect(lbBody.totalPlayers).toBe(0);
		expect(lbBody.top).toEqual([]);
	});

	it('updates marketing preference via PATCH /me and exports marketing contacts via admin API', async () => {
		const unconfiguredApp = buildTestApp(true).app;
		const unconfiguredRes = await unconfiguredApp.request('/api/v1/admin/marketing-contacts');
		expect(unconfiguredRes.status).toBe(401);

		const regularUserAdminAttempt = await unconfiguredApp.request('/api/v1/admin/me', {
			headers: { 'x-test-user': 'u-1' }
		});
		expect(regularUserAdminAttempt.status).toBe(403);

		const adminKey = 'super-secret-admin-key-2026-abcdef';
		const { app } = buildTestApp(true, adminKey);

		const missingKey = await app.request('/api/v1/admin/marketing-contacts');
		expect(missingKey.status).toBe(401);

		const wrongKey = await app.request('/api/v1/admin/marketing-contacts', {
			headers: { 'x-admin-api-key': 'wrong-key' }
		});
		expect(wrongKey.status).toBe(401);

		const emptyPatch = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-2' },
			body: JSON.stringify({})
		});
		expect(emptyPatch.status).toBe(400);

		const optInRes = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-2' },
			body: JSON.stringify({ marketingOptIn: true })
		});
		expect(optInRes.status).toBe(200);
		expect(await optInRes.json()).toMatchObject({
			user: { id: 'u-2', marketingOptIn: true }
		});

		const optOutRes = await app.request('/api/v1/users/me', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ marketingOptIn: false })
		});
		expect(optOutRes.status).toBe(200);

		const verifiedJson = await app.request('/api/v1/admin/marketing-contacts', {
			headers: { 'x-admin-api-key': adminKey }
		});
		expect(verifiedJson.status).toBe(200);
		const jsonBody = (await verifiedJson.json()) as {
			total: number;
			onlyVerified: boolean;
			contacts: Array<{ email: string; emailVerified: boolean }>;
		};
		expect(jsonBody.onlyVerified).toBe(true);
		expect(jsonBody.total).toBe(1);
		expect(jsonBody.contacts[0]?.email).toBe('elena@example.com');

		const allCsv = await app.request(
			'/api/v1/admin/marketing-contacts?format=csv&includeUnverified=true',
			{
				headers: { Authorization: `Bearer ${adminKey}` }
			}
		);
		expect(allCsv.status).toBe(200);
		expect(allCsv.headers.get('content-type')).toContain('text/csv');
		const csvText = await allCsv.text();
		expect(csvText).toContain('elena@example.com,Elena,true');
		expect(csvText).toContain("'=unverified@example.com,Player_3,false");

		const badFormat = await app.request('/api/v1/admin/marketing-contacts?format=xml', {
			headers: { 'x-admin-api-key': adminKey }
		});
		expect(badFormat.status).toBe(400);

		const apiKeyMe = await app.request('/api/v1/admin/me', {
			headers: { 'x-admin-api-key': adminKey }
		});
		expect(apiKeyMe.status).toBe(200);
		expect(await apiKeyMe.json()).toMatchObject({
			admin: { kind: 'api_key', role: 'super_admin' }
		});
	});

	it('serves Europe/Rome daily challenges and collects deduplicated survey data', async () => {
		const adminKey = 'super-secret-admin-key-2026-abcdef';
		const { app } = buildTestApp(true, adminKey);

		const dailyRes = await app.request('/api/v1/daily');
		expect(dailyRes.status).toBe(200);
		expect(dailyRes.headers.get('cache-control')).toBe('no-store');
		const dailyBody = (await dailyRes.json()) as {
			dateKey: string;
			timezone: string;
			challenges: Record<string, { gameId: string; seed: string }>;
		};
		expect(dailyBody.timezone).toBe('Europe/Rome');
		expect(dailyBody.challenges.wordle?.gameId).toBe('wordle');
		expect(dailyBody.challenges.quartets?.gameId).toBe('quartets');
		expect(dailyBody.challenges.scale?.gameId).toBe('scale');
		expect(dailyBody.challenges.survey?.gameId).toBe('survey');
		expect(dailyBody.challenges['trend-predictor']?.gameId).toBe('trend-predictor');
		expect(dailyBody.challenges['daily-quiz']?.gameId).toBe('daily-quiz');

		const wordleDaily = await app.request('/api/v1/daily/wordle');
		expect(wordleDaily.status).toBe(200);
		expect(await wordleDaily.json()).toMatchObject({ gameId: 'wordle', timezone: 'Europe/Rome' });

		const badDaily = await app.request('/api/v1/daily/tetromix');
		expect(badDaily.status).toBe(404);

		// Submit gameplay and postgame survey answers that should merge together
		const r1 = await app.request('/api/v1/survey/responses', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				questionId: 'sv-01',
				answer: "l'ombrellone",
				source: 'gameplay'
			})
		});
		expect(r1.status).toBe(200);
		expect(await r1.json()).toMatchObject({
			accepted: true,
			merged: false,
			bucket: { canonicalKey: 'ombrellone', votesCount: 1 }
		});

		const r2 = await app.request('/api/v1/survey/responses', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				questionId: 'sv-01',
				answer: 'ombrelloni',
				source: 'postgame'
			})
		});
		expect(r2.status).toBe(200);
		expect(await r2.json()).toMatchObject({
			accepted: true,
			merged: true,
			bucket: { canonicalKey: 'ombrellone', votesCount: 2 }
		});

		const statsRes = await app.request('/api/v1/survey/stats/sv-01');
		expect(statsRes.status).toBe(200);
		expect(await statsRes.json()).toMatchObject({
			questionId: 'sv-01',
			totalVotes: 2,
			uniqueAnswers: 1
		});

		const unauthExport = await app.request('/api/v1/survey/export');
		expect(unauthExport.status).toBe(401);

		const exportRes = await app.request('/api/v1/survey/export', {
			headers: { 'x-admin-api-key': adminKey }
		});
		expect(exportRes.status).toBe(200);
		expect(await exportRes.json()).toMatchObject({
			totalQuestions: 1
		});
	});
});
