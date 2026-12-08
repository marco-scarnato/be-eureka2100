import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { nicknameSchema, parseJsonBody } from '../lib/validation.js';
import { getRequiredAuthUser, type AuthMiddlewareEnv } from '../middleware/auth.js';
import type { UserService } from '../services/userService.js';

const updateProfileSchema = z.object({
	nickname: nicknameSchema
});

export interface UsersRouteDeps {
	userService: UserService;
	optionalAuth: MiddlewareHandler<AuthMiddlewareEnv>;
	requireAuth: MiddlewareHandler<AuthMiddlewareEnv>;
}

export function createUsersRouter(deps: UsersRouteDeps): Hono<AuthMiddlewareEnv> {
	const router = new Hono<AuthMiddlewareEnv>();

	router.get('/nickname-available', deps.optionalAuth, async (c) => {
		const nickname = c.req.query('nickname') ?? '';
		const currentUser = c.get('authUser');
		const result = await deps.userService.checkNicknameAvailability(nickname, currentUser?.id);
		return c.json(result);
	});

	router.get('/me', deps.requireAuth, async (c) => {
		const authUser = getRequiredAuthUser(c);
		const user = await deps.userService.getProfile(authUser.id);
		return c.json({ user });
	});

	router.patch('/me', deps.requireAuth, async (c) => {
		const authUser = getRequiredAuthUser(c);
		const payload = await parseJsonBody(c, updateProfileSchema);
		const user = await deps.userService.updateNickname(authUser.id, payload.nickname);
		return c.json({ user });
	});

	return router;
}
