import { Hono } from 'hono';
import { listGamesCatalog } from '../config/games.js';

export interface GamesRouteDeps {
	isGoogleOAuthConfigured: boolean;
}

export function createGamesRouter(deps: GamesRouteDeps): Hono {
	const router = new Hono();

	router.get('/', (c) => {
		return c.json({
			games: listGamesCatalog(),
			authProviders: {
				emailPassword: true,
				google: deps.isGoogleOAuthConfigured
			}
		});
	});

	return router;
}
