import type { Context, MiddlewareHandler } from 'hono';
import { timingSafeEqual } from 'node:crypto';
import type { UserRole } from '../db/schema.js';
import { AppError } from '../lib/errors.js';

export interface AuthUserContext {
	id: string;
	email: string;
	name: string;
	nickname: string;
	nicknameConfirmed: boolean;
	role?: UserRole;
	image: string | null;
}

export interface AdminActorContext {
	kind: 'user' | 'api_key';
	userId: string | null;
	email: string;
	role: 'admin' | 'super_admin';
}

export type SessionResolver = (c: Context) => Promise<AuthUserContext | null>;

export type AuthMiddlewareEnv = {
	Variables: {
		authUser: AuthUserContext | null;
		adminActor?: AdminActorContext | null;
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

function matchesAdminKey(candidate: string, expected: string): boolean {
	const a = Buffer.from(candidate, 'utf8');
	const b = Buffer.from(expected, 'utf8');
	return a.length === b.length && timingSafeEqual(a, b);
}

export function createRequireAdminMiddleware(
	adminApiKey: string | undefined,
	resolveSession?: SessionResolver,
	options?: { minRole?: 'admin' | 'super_admin' }
): MiddlewareHandler<AuthMiddlewareEnv> {
	const minRole = options?.minRole ?? 'admin';

	return async (c, next) => {
		const headerKey = c.req.header('x-admin-api-key')?.trim();
		const authHeader = c.req.header('authorization')?.trim();
		const bearerKey = authHeader?.toLowerCase().startsWith('bearer ')
			? authHeader.slice(7).trim()
			: undefined;
		const keyCandidate = headerKey || bearerKey;

		if (adminApiKey && keyCandidate && matchesAdminKey(keyCandidate, adminApiKey)) {
			c.set('adminActor', {
				kind: 'api_key',
				userId: null,
				email: 'api-key',
				role: 'super_admin'
			});
			await next();
			return;
		}

		if (headerKey) {
			throw new AppError(401, 'UNAUTHORIZED', 'Chiave amministrativa non valida');
		}

		if (resolveSession) {
			const user = c.get('authUser') ?? (await resolveSession(c));
			if (user) {
				const role = user.role ?? 'user';
				if (role !== 'admin' && role !== 'super_admin') {
					throw new AppError(403, 'FORBIDDEN', 'Accesso riservato agli amministratori');
				}
				if (minRole === 'super_admin' && role !== 'super_admin') {
					throw new AppError(403, 'FORBIDDEN', 'Richiesti privilegi Super Admin');
				}
				c.set('authUser', user);
				c.set('adminActor', {
					kind: 'user',
					userId: user.id,
					email: user.email,
					role
				});
				await next();
				return;
			}
		}

		throw new AppError(401, 'UNAUTHORIZED', 'Autenticazione amministratore richiesta');
	};
}

export function getRequiredAdminActor(c: Context<AuthMiddlewareEnv>): AdminActorContext {
	const actor = c.get('adminActor');
	if (!actor) {
		throw new AppError(401, 'UNAUTHORIZED', 'Autenticazione amministratore richiesta');
	}
	return actor;
}
