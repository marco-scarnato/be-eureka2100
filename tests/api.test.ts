import { describe, expect, it } from 'vitest';
import type { SortDirection } from '../src/config/games.js';
import { createApp } from '../src/createApp.js';
import type { AuthUserContext } from '../src/middleware/auth.js';
import type {
	LeaderboardRepository,
	RankedLeaderboardRow,
	StoredLeaderboardEntry,
	UpsertScoreInput,
	UpsertScoreOutcome,
	UserRankEntry
} from '../src/repositories/leaderboardRepository.js';
import type { UserProfile, UserRepository } from '../src/repositories/userRepository.js';
import { createLeaderboardService } from '../src/services/leaderboardService.js';
import { createUserService } from '../src/services/userService.js';

function createInMemoryRepos() {
	const usersMap = new Map<string, UserProfile>([
		[
			'u-1',
			{
				id: 'u-1',
				email: 'marco@example.com',
				name: 'Marco',
				nickname: 'Marco',
				nicknameConfirmed: true,
				image: null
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
				image: null
			}
		]
	]);

	for (let i = 3; i <= 15; i += 1) {
		usersMap.set(`u-${i}`, {
			id: `u-${i}`,
			email: `p${i}@example.com`,
			name: `Player ${i}`,
			nickname: `Player_${i}`,
			nicknameConfirmed: true,
			image: null
		});
	}

	const entries: StoredLeaderboardEntry[] = [];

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
			const updated = { ...existing, nickname, nicknameConfirmed: true };
			usersMap.set(userId, updated);
			return updated;
		},
		async deleteById(userId) {
			const existed = usersMap.delete(userId);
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

	return { usersMap, entries, userRepo, lbRepo };
}

function buildTestApp(dbHealthy = true) {
	const { usersMap, entries, userRepo, lbRepo } = createInMemoryRepos();
	const userService = createUserService(userRepo);
	const leaderboardService = createLeaderboardService(lbRepo);

	const app = createApp({
		corsOrigins: ['http://localhost:5173'],
		isGoogleOAuthConfigured: false,
		checkDbHealth: async () => dbHealthy,
		resolveSession: async (c): Promise<AuthUserContext | null> => {
			const header = c.req.header('x-test-user');
			if (!header) return null;
			const user = usersMap.get(header);
			return user ?? null;
		},
		authHandler: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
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

	it('returns the 9 games catalog', async () => {
		const { app } = buildTestApp();
		const res = await app.request('/api/v1/games');
		expect(res.status).toBe(200);
		const body = (await res.json()) as { games: Array<{ gameId: string }> };
		expect(body.games).toHaveLength(9);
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

	it('ranks sprint40 ascending by elapsed seconds', async () => {
		const { app } = buildTestApp();

		await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-1' },
			body: JSON.stringify({ gameId: 'tetromix', mode: 'sprint40', score: 92 })
		});
		await app.request('/api/v1/scores', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-test-user': 'u-2' },
			body: JSON.stringify({ gameId: 'tetromix', mode: 'sprint40', score: 65 })
		});

		const res = await app.request('/api/v1/leaderboards/tetromix/sprint40', {
			headers: { 'x-test-user': 'u-1' }
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			sortDirection: 'asc',
			metricUnit: 'seconds',
			top: [
				{ rank: 1, nickname: 'Elena', score: 65 },
				{ rank: 2, nickname: 'Marco', score: 92 }
			],
			me: {
				rank: 2,
				topPercent: 100,
				topPercentLabel: 'Top 100%',
				inTopTen: true
			}
		});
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
});
