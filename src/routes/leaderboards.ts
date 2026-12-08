import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { parseJsonBody } from '../lib/validation.js';
import { getRequiredAuthUser, type AuthMiddlewareEnv } from '../middleware/auth.js';
import type { LeaderboardService } from '../services/leaderboardService.js';

const submitScoreSchema = z.object({
	gameId: z.string().trim().min(1),
	mode: z.string().trim().min(1),
	score: z.number().finite(),
	metadata: z.record(z.string(), z.unknown()).nullable().optional()
});

export interface LeaderboardRouteDeps {
	leaderboardService: LeaderboardService;
	optionalAuth: MiddlewareHandler<AuthMiddlewareEnv>;
	requireAuth: MiddlewareHandler<AuthMiddlewareEnv>;
}

export function createScoresRouter(deps: LeaderboardRouteDeps): Hono<AuthMiddlewareEnv> {
	const router = new Hono<AuthMiddlewareEnv>();

	router.post('/', deps.requireAuth, async (c) => {
		const authUser = getRequiredAuthUser(c);
		const payload = await parseJsonBody(c, submitScoreSchema);
		const result = await deps.leaderboardService.submitScore(authUser.id, {
			gameId: payload.gameId,
			mode: payload.mode,
			score: payload.score,
			metadata: payload.metadata ?? null
		});
		return c.json(result, 200);
	});

	return router;
}

export function createLeaderboardsRouter(deps: LeaderboardRouteDeps): Hono<AuthMiddlewareEnv> {
	const router = new Hono<AuthMiddlewareEnv>();

	router.get('/:gameId/:mode', deps.optionalAuth, async (c) => {
		const { gameId, mode } = c.req.param();
		const authUser = c.get('authUser');
		const leaderboard = await deps.leaderboardService.getLeaderboard(gameId, mode, authUser?.id);
		return c.json(leaderboard);
	});

	return router;
}
