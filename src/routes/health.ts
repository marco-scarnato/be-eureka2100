import { Hono } from 'hono';

export interface HealthRouteDeps {
	checkDbHealth: () => Promise<boolean>;
	isGoogleOAuthConfigured: boolean;
}

export function createHealthRouter(deps: HealthRouteDeps): Hono {
	const router = new Hono();

	router.get('/', async (c) => {
		const dbOk = await deps.checkDbHealth();
		const statusCode = dbOk ? 200 : 503;
		return c.json(
			{
				status: dbOk ? 'ok' : 'degraded',
				db: dbOk ? 'ok' : 'error',
				authProviders: {
					emailPassword: true,
					google: deps.isGoogleOAuthConfigured
				},
				timestamp: new Date().toISOString()
			},
			statusCode
		);
	});

	return router;
}
