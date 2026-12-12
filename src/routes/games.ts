import { Hono } from 'hono';
import { getGameConfig, listGamesCatalog } from '../config/games.js';
import { AppError } from '../lib/errors.js';
import type { GameStatsRepository } from '../repositories/gameStatsRepository.js';

export interface GamesRouteDeps {
	isGoogleOAuthConfigured: boolean;
	gameStatsRepository: GameStatsRepository;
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

	router.get('/popular', async (c) => {
		const catalog = listGamesCatalog();
		const metaMap = new Map(catalog.map((g) => [g.gameId, g]));
		let stats: Array<{ gameId: string; playsCount: number; playersCount: number }>;
		try {
			stats = await deps.gameStatsRepository.listPopularity();
		} catch {
			stats = catalog.map((g) => ({ gameId: g.gameId, playsCount: 0, playersCount: 0 }));
		}

		const statMap = new Map(stats.map((s) => [s.gameId, s]));
		const games = catalog
			.map((entry) => {
				const stat = statMap.get(entry.gameId);
				return {
					gameId: entry.gameId,
					title: entry.title,
					category: entry.category,
					isNew: entry.isNew,
					playsCount: stat?.playsCount ?? 0,
					playersCount: stat?.playersCount ?? 0
				};
			})
			.sort((a, b) => b.playsCount - a.playsCount || b.playersCount - a.playersCount);

		return c.json({
			games: games.filter((g) => metaMap.has(g.gameId))
		});
	});

	router.post('/:gameId/play', async (c) => {
		const { gameId } = c.req.param();
		const game = getGameConfig(gameId);
		if (!game) {
			throw new AppError(404, 'GAME_NOT_FOUND', `Gioco non trovato: ${gameId}`);
		}
		const stat = await deps.gameStatsRepository.incrementPlayCount(game.gameId);
		return c.json(stat, 200);
	});

	return router;
}
