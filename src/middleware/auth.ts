import type { Context, MiddlewareHandler } from 'hono';
import { timingSafeEqual } from 'node:crypto';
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

export function createRequireAdminMiddleware(adminApiKey: string | undefined): MiddlewareHandler {
	return async (c, next) => {
		if (!adminApiKey) {
			throw new AppError(
				503,
				'ADMIN_API_NOT_CONFIGURED',
				'Endpoint amministrativo non configurato'
			);
		}

		const headerKey = c.req.header('x-admin-api-key')?.trim();
		const authHeader = c.req.header('authorization')?.trim();
		const bearerKey = authHeader?.toLowerCase().startsWith('bearer ')
			? authHeader.slice(7).trim()
			: undefined;
		const candidate = headerKey || bearerKey;

		if (!candidate) {
			throw new AppError(401, 'UNAUTHORIZED', 'Chiave amministrativa non valida');
		}

		const a = Buffer.from(candidate, 'utf8');
		const b = Buffer.from(adminApiKey, 'utf8');
		if (a.length !== b.length || !timingSafeEqual(a, b)) {
			throw new AppError(401, 'UNAUTHORIZED', 'Chiave amministrativa non valida');
		}

		await next();
	};
}
