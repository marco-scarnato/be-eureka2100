import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { parseJsonBody } from '../lib/validation.js';
import { getRequiredAuthUser, type AuthMiddlewareEnv } from '../middleware/auth.js';
import type { GamificationService } from '../services/gamificationService.js';

const recordMatchSchema = z.object({
	gameId: z.string().trim().min(1),
	mode: z.string().trim().min(1),
	outcome: z.enum(['won', 'lost', 'completed']),
	score: z.number().finite().min(0).default(0),
	isDaily: z.boolean().optional()
});

export interface GamificationRouteDeps {
	gamificationService: GamificationService;
	optionalAuth: MiddlewareHandler<AuthMiddlewareEnv>;
	requireAuth: MiddlewareHandler<AuthMiddlewareEnv>;
}

export function createGamificationRouter(deps: GamificationRouteDeps): Hono<AuthMiddlewareEnv> {
	const router = new Hono<AuthMiddlewareEnv>();

	router.get('/catalog', async (c) => {
		const catalog = await deps.gamificationService.getPublicCatalog();
		return c.json(catalog);
	});

	router.get('/me', deps.requireAuth, async (c) => {
		const authUser = getRequiredAuthUser(c);
		c.header('Cache-Control', 'no-store');
		const profile = await deps.gamificationService.getMyProfile(authUser.id);
		return c.json(profile);
	});

	router.post('/matches', deps.requireAuth, async (c) => {
		const authUser = getRequiredAuthUser(c);
		const payload = await parseJsonBody(c, recordMatchSchema);
		const delta = await deps.gamificationService.recordMatchCompletion(authUser.id, {
			gameId: payload.gameId,
			mode: payload.mode,
			outcome: payload.outcome,
			score: payload.score,
			...(payload.isDaily !== undefined ? { isDaily: payload.isDaily } : {})
		});
		return c.json(delta, 200);
	});

	return router;
}

export function createProfilesRouter(deps: GamificationRouteDeps): Hono<AuthMiddlewareEnv> {
	const router = new Hono<AuthMiddlewareEnv>();

	router.get('/:nickname', deps.optionalAuth, async (c) => {
		const { nickname } = c.req.param();
		const viewer = c.get('authUser');
		c.header('Cache-Control', 'no-store');
		const profile = await deps.gamificationService.getPublicProfile(nickname, viewer?.id);
		return c.json(profile);
	});

	return router;
}
