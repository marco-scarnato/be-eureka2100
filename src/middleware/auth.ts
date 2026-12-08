import type { Context, MiddlewareHandler } from 'hono';
import { AppError } from '../lib/errors.js';

export interface AuthUserContext {
	id: string;
	email: string;
	name: string;
	nickname: string;
	nicknameConfirmed: boolean;
	image: string | null;
}

export type SessionResolver = (c: Context) => Promise<AuthUserContext | null>;

export type AuthMiddlewareEnv = {
	Variables: {
		authUser: AuthUserContext | null;
	};
};

export function createOptionalAuthMiddleware(
	resolveSession: SessionResolver
): MiddlewareHandler<AuthMiddlewareEnv> {
	return async (c, next) => {
		const user = await resolveSession(c);
		c.set('authUser', user);
		await next();
	};
}

export function createRequireAuthMiddleware(
	resolveSession: SessionResolver
): MiddlewareHandler<AuthMiddlewareEnv> {
	return async (c, next) => {
		const user = c.get('authUser') ?? (await resolveSession(c));
		if (!user) {
			throw new AppError(401, 'UNAUTHORIZED', 'Autenticazione richiesta');
		}
		c.set('authUser', user);
		await next();
	};
}

export function getRequiredAuthUser(c: Context<AuthMiddlewareEnv>): AuthUserContext {
	const user = c.get('authUser');
	if (!user) {
		throw new AppError(401, 'UNAUTHORIZED', 'Autenticazione richiesta');
	}
	return user;
}
