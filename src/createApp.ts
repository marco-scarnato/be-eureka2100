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
import {
	dailyChallengeRepository,
	type DailyChallengeRepository
} from './repositories/dailyChallengeRepository.js';
import {
	emailTemplateRepository,
	type EmailTemplateRepository
} from './repositories/emailTemplateRepository.js';
import {
	gameStatsRepository,
	type GameStatsRepository
} from './repositories/gameStatsRepository.js';
import {
	gamificationRepository,
	type GamificationRepository
} from './repositories/gamificationRepository.js';
import { leaderboardRepository } from './repositories/leaderboardRepository.js';
import { surveyRepository, type SurveyRepository } from './repositories/surveyRepository.js';
import { userRepository, type UserRepository } from './repositories/userRepository.js';
import { createAdminRouter } from './routes/admin.js';
import { createDailyRouter } from './routes/daily.js';
import { createGameDataRouter } from './routes/gameData.js';
import { createGamesRouter } from './routes/games.js';
import { createGamificationRouter, createProfilesRouter } from './routes/gamification.js';
import { createHealthRouter } from './routes/health.js';
import { createInternalRouter } from './routes/internal.js';
import { createLeaderboardsRouter, createScoresRouter } from './routes/leaderboards.js';
import { createSurveyRouter } from './routes/survey.js';
import { createUnsubscribeRouter } from './routes/unsubscribe.js';
import { createUsersRouter } from './routes/users.js';
import { createAdminService, type AdminService } from './services/adminService.js';
import {
	gameContentService as defaultGameContentService,
	type GameContentService
} from './services/gameContentService.js';
import {
	createGamificationService,
	type GamificationService
} from './services/gamificationService.js';
import {
	createLeaderboardService,
	type LeaderboardService
} from './services/leaderboardService.js';
import { userService, type UserService } from './services/userService.js';

export interface AppDependencies {
	corsOrigins?: string[];
	isGoogleOAuthConfigured?: boolean;
	adminApiKey?: string | undefined;
	cronSecret?: string | undefined;
	frontendUrl?: string;
	unsubscribeSecret?: string;
	checkDbHealth?: () => Promise<boolean>;
	resolveSession?: SessionResolver;
	authHandler?: (req: Request) => Promise<Response>;
	userRepository?: UserRepository;
	emailTemplateRepository?: EmailTemplateRepository;
	gameStatsRepository?: GameStatsRepository;
	dailyChallengeRepository?: DailyChallengeRepository;
	surveyRepository?: SurveyRepository;
	gamificationRepository?: GamificationRepository;
	userService?: UserService;
	adminService?: AdminService;
	leaderboardService?: LeaderboardService;
	gameContentService?: GameContentService;
	gamificationService?: GamificationService;
}

export function createApp(deps: AppDependencies = {}): Hono {
	const env = deps.corsOrigins && deps.isGoogleOAuthConfigured !== undefined ? null : getEnv();
	const corsOrigins = deps.corsOrigins ?? env!.CORS_ORIGINS;
	const isGoogleOAuthConfigured = deps.isGoogleOAuthConfigured ?? env!.isGoogleOAuthConfigured;
	const adminApiKey = 'adminApiKey' in deps ? deps.adminApiKey : env?.ADMIN_API_KEY;
	const cronSecret = 'cronSecret' in deps ? deps.cronSecret : env?.CRON_SECRET;
	const frontendUrl =
		deps.frontendUrl ?? env?.FRONTEND_URL ?? 'https://www.console-eureka-2100.com';
	const dbHealthCheck = deps.checkDbHealth ?? checkDbHealth;
	const resolveSession: SessionResolver =
		deps.resolveSession ?? ((c) => resolveAuthSession(c.req.raw.headers));
	const authHandler = deps.authHandler ?? ((req: Request) => getAuth().handler(req));

	const optionalAuth = createOptionalAuthMiddleware(resolveSession);
	const requireAuth = createRequireAuthMiddleware(resolveSession);
	const requireAdmin = createRequireAdminMiddleware(adminApiKey, resolveSession, {
		minRole: 'admin'
	});
	const requireSuperAdmin = createRequireAdminMiddleware(adminApiKey, resolveSession, {
		minRole: 'super_admin'
	});

	const resolvedUserRepo = deps.userRepository ?? userRepository;
	const resolvedEmailTemplateRepo = deps.emailTemplateRepository ?? emailTemplateRepository;
	const resolvedGameStatsRepo = deps.gameStatsRepository ?? gameStatsRepository;
	const resolvedDailyChallengeRepo = deps.dailyChallengeRepository ?? dailyChallengeRepository;
	const resolvedSurveyRepo = deps.surveyRepository ?? surveyRepository;
	const resolvedGamificationRepo = deps.gamificationRepository ?? gamificationRepository;
	const resolvedUserService = deps.userService ?? userService;
	const resolvedGameContentService = deps.gameContentService ?? defaultGameContentService;
	const resolvedGamificationService =
		deps.gamificationService ?? createGamificationService({ repo: resolvedGamificationRepo });
	const resolvedUnsubscribeSecret =
		deps.unsubscribeSecret ?? env?.BETTER_AUTH_SECRET ?? 'dev-unsubscribe-secret-fallback';
	const resolvedAdminService =
		deps.adminService ??
		createAdminService({
			userRepo: resolvedUserRepo,
			emailTemplateRepo: resolvedEmailTemplateRepo,
			surveyRepo: resolvedSurveyRepo,
			getFrontendUrl: () => frontendUrl,
			getUnsubscribeSecret: () => resolvedUnsubscribeSecret
		});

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
			isGoogleOAuthConfigured,
			gameStatsRepository: resolvedGameStatsRepo
		})
	);

	app.route(
		'/api/v1/daily',
		createDailyRouter({
			dailyChallengeRepository: resolvedDailyChallengeRepo
		})
	);

	app.route(
		'/api/v1/game-data',
		createGameDataRouter({
			gameContentService: resolvedGameContentService
		})
	);

	app.route(
		'/api/v1/survey',
		createSurveyRouter({
			surveyRepository: resolvedSurveyRepo,
			requireAdmin
		})
	);

	app.route(
		'/api/v1/users',
		createUsersRouter({
			userService: resolvedUserService,
			gamificationService: resolvedGamificationService,
			optionalAuth,
			requireAuth
		})
	);

	app.route(
		'/api/v1/gamification',
		createGamificationRouter({
			gamificationService: resolvedGamificationService,
			optionalAuth,
			requireAuth
		})
	);

	app.route(
		'/api/v1/profiles',
		createProfilesRouter({
			gamificationService: resolvedGamificationService,
			optionalAuth,
			requireAuth
		})
	);

	app.route(
		'/api/v1/admin',
		createAdminRouter({
			userService: resolvedUserService,
			adminService: resolvedAdminService,
			gameContentService: resolvedGameContentService,
			gamificationService: resolvedGamificationService,
			requireAdmin,
			requireSuperAdmin
		})
	);

	app.route(
		'/api/v1/unsubscribe',
		createUnsubscribeRouter({
			userRepository: resolvedUserRepo,
			secret: resolvedUnsubscribeSecret
		})
	);

	app.route(
		'/api/v1/internal/cron',
		createInternalRouter({
			adminService: resolvedAdminService,
			cronSecret
		})
	);

	const leaderboardDeps = {
		leaderboardService:
			deps.leaderboardService ??
			createLeaderboardService(leaderboardRepository, resolvedGamificationService),
		optionalAuth,
		requireAuth
	};

	app.route('/api/v1/scores', createScoresRouter(leaderboardDeps));
	app.route('/api/v1/leaderboards', createLeaderboardsRouter(leaderboardDeps));

	return app;
}
