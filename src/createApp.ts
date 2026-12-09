import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { getAuth, resolveAuthSession } from './auth/index.js';
import { getEnv } from './config/env.js';
import { checkDbHealth } from './db/index.js';
import { handleAppError } from './lib/errors.js';
import {
	createOptionalAuthMiddleware,
	createRequireAdminMiddleware,
	createRequireAuthMiddleware,
	type SessionResolver
} from './middleware/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { createGamesRouter } from './routes/games.js';
import { createHealthRouter } from './routes/health.js';
import { createLeaderboardsRouter, createScoresRouter } from './routes/leaderboards.js';
import { createUsersRouter } from './routes/users.js';
import { leaderboardService, type LeaderboardService } from './services/leaderboardService.js';
import { userService, type UserService } from './services/userService.js';

export interface AppDependencies {
	corsOrigins?: string[];
	isGoogleOAuthConfigured?: boolean;
	adminApiKey?: string | undefined;
	checkDbHealth?: () => Promise<boolean>;
	resolveSession?: SessionResolver;
	authHandler?: (req: Request) => Promise<Response>;
	userService?: UserService;
	leaderboardService?: LeaderboardService;
}

export function createApp(deps: AppDependencies = {}): Hono {
	const env = deps.corsOrigins && deps.isGoogleOAuthConfigured !== undefined ? null : getEnv();
	const corsOrigins = deps.corsOrigins ?? env!.CORS_ORIGINS;
	const isGoogleOAuthConfigured = deps.isGoogleOAuthConfigured ?? env!.isGoogleOAuthConfigured;
	const adminApiKey = 'adminApiKey' in deps ? deps.adminApiKey : env?.ADMIN_API_KEY;
	const dbHealthCheck = deps.checkDbHealth ?? checkDbHealth;
	const resolveSession: SessionResolver =
		deps.resolveSession ?? ((c) => resolveAuthSession(c.req.raw.headers));
	const authHandler = deps.authHandler ?? ((req: Request) => getAuth().handler(req));

	const optionalAuth = createOptionalAuthMiddleware(resolveSession);
	const requireAuth = createRequireAuthMiddleware(resolveSession);
	const requireAdmin = createRequireAdminMiddleware(adminApiKey);
	const resolvedUserService = deps.userService ?? userService;

	const app = new Hono();

	app.use('*', secureHeaders());
	app.use(
		'*',
		cors({
			origin: corsOrigins,
			credentials: true,
			allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
			allowHeaders: ['Content-Type', 'Authorization', 'x-admin-api-key'],
			exposeHeaders: ['set-auth-token']
		})
	);

	app.onError(handleAppError);

	app.get('/', (c) =>
		c.json({
			name: 'be-eureka2100',
			status: 'ok'
		})
	);

	app.on(['GET', 'POST', 'OPTIONS'], '/api/auth/*', (c) => authHandler(c.req.raw));

	app.route(
		'/api/v1/health',
		createHealthRouter({
			checkDbHealth: dbHealthCheck,
			isGoogleOAuthConfigured
		})
	);

	app.route(
		'/api/v1/games',
		createGamesRouter({
			isGoogleOAuthConfigured
		})
	);

	app.route(
		'/api/v1/users',
		createUsersRouter({
			userService: resolvedUserService,
			optionalAuth,
			requireAuth
		})
	);

	app.route(
		'/api/v1/admin',
		createAdminRouter({
			userService: resolvedUserService,
			requireAdmin
		})
	);

	const leaderboardDeps = {
		leaderboardService: deps.leaderboardService ?? leaderboardService,
		optionalAuth,
		requireAuth
	};

	app.route('/api/v1/scores', createScoresRouter(leaderboardDeps));
	app.route('/api/v1/leaderboards', createLeaderboardsRouter(leaderboardDeps));

	return app;
}
