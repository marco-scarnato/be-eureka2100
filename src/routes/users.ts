import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { nicknameSchema, parseJsonBody } from '../lib/validation.js';
import { getRequiredAuthUser, type AuthMiddlewareEnv } from '../middleware/auth.js';
import type { GamificationService } from '../services/gamificationService.js';
import type { UserService } from '../services/userService.js';

const updateProfileSchema = z
	.object({
		nickname: nicknameSchema.optional(),
		marketingOptIn: z.boolean().optional(),
		privacyAccepted: z.literal(true).optional(),
		avatarId: z.string().trim().min(1).max(64).nullable().optional(),
		profilePublic: z.boolean().optional(),
		pinnedAchievementIds: z.array(z.string().uuid('ID trofeo non valido')).max(3).optional()
	})
	.refine(
		(data) =>
			data.nickname !== undefined ||
			data.marketingOptIn !== undefined ||
			data.privacyAccepted !== undefined ||
			data.avatarId !== undefined ||
			data.profilePublic !== undefined ||
			data.pinnedAchievementIds !== undefined,
		{ message: 'Specifica almeno un campo da aggiornare' }
	);

const deleteAccountSchema = z.object({
	confirmation: z
		.string()
		.trim()
		.refine((value) => value === 'Confermo Eliminazione', {
			message: 'Devi scrivere esattamente "Confermo Eliminazione"'
		})
});

export interface UsersRouteDeps {
	userService: UserService;
	gamificationService?: GamificationService;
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

		if (payload.avatarId !== undefined && deps.gamificationService) {
			await deps.gamificationService.assertAvatarSelectable(authUser.id, payload.avatarId);
		}
		if (payload.pinnedAchievementIds !== undefined && deps.gamificationService) {
			await deps.gamificationService.assertPinnedAchievementsSelectable(
				authUser.id,
				payload.pinnedAchievementIds
			);
		}

		const user = await deps.userService.updateProfile(authUser.id, {
			...(payload.nickname !== undefined ? { nickname: payload.nickname } : {}),
			...(payload.marketingOptIn !== undefined ? { marketingOptIn: payload.marketingOptIn } : {}),
			...(payload.privacyAccepted !== undefined
				? { privacyAccepted: payload.privacyAccepted }
				: {}),
			...(payload.avatarId !== undefined ? { avatarId: payload.avatarId } : {}),
			...(payload.profilePublic !== undefined ? { profilePublic: payload.profilePublic } : {}),
			...(payload.pinnedAchievementIds !== undefined
				? { pinnedAchievementIds: [...new Set(payload.pinnedAchievementIds)].slice(0, 3) }
				: {})
		});
		return c.json({ user });
	});

	const SESSION_COOKIE_NAMES = [
		'better-auth.session_token',
		'__Secure-better-auth.session_token',
		'better-auth.session_data',
		'__Secure-better-auth.session_data'
	] as const;

	router.delete('/me', deps.requireAuth, async (c) => {
		const authUser = getRequiredAuthUser(c);
		await parseJsonBody(c, deleteAccountSchema);
		await deps.userService.deleteAccount(authUser.id);
		for (const name of SESSION_COOKIE_NAMES) {
			const isSecure = name.startsWith('__Secure-');
			const attrs = isSecure
				? 'Path=/; Max-Age=0; HttpOnly; SameSite=None; Secure'
				: 'Path=/; Max-Age=0; HttpOnly; SameSite=Lax';
			c.header('Set-Cookie', `${name}=; ${attrs}`, { append: true });
		}
		return c.json({ deleted: true });
	});

	return router;
}
