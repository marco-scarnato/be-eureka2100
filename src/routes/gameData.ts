import { Hono } from 'hono';
import { z } from 'zod';
import { parseJsonBody } from '../lib/validation.js';
import type { GameContentService } from '../services/gameContentService.js';

export interface GameDataRouteDeps {
	gameContentService: GameContentService;
}

const trackEventsSchema = z.object({
	events: z
		.array(
			z.object({
				itemKey: z.string().trim().min(1).max(160),
				itemType: z.string().trim().min(1).max(60).optional(),
				lang: z.enum(['it', 'en', 'all']).optional(),
				event: z.enum(['served', 'completed']),
				won: z.boolean().optional(),
				turns: z.number().finite().min(0).max(1_000_000).optional(),
				score: z.number().finite().min(-1_000_000).max(100_000_000).optional(),
				timedOut: z.boolean().optional(),
				wordLength: z.number().int().min(4).max(8).optional()
			})
		)
		.min(1)
		.max(60)
});

function parseLang(raw: string | undefined): 'it' | 'en' {
	return raw === 'en' ? 'en' : 'it';
}

export function createGameDataRouter(deps: GameDataRouteDeps): Hono {
	const router = new Hono();

	router.get('/wordle/dictionary', async (c) => {
		const lang = parseLang(c.req.query('lang'));
		const rawLen = c.req.query('length');
		const parsedLen = rawLen ? Number.parseInt(rawLen, 10) : undefined;
		const wordLength =
			parsedLen !== undefined && Number.isInteger(parsedLen) && parsedLen >= 4 && parsedLen <= 8
				? parsedLen
				: undefined;

		const data = await deps.gameContentService.getWordleDictionary(lang, wordLength);
		c.header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
		return c.json(data);
	});

	router.get('/:gameId', async (c) => {
		const { gameId } = c.req.param();
		const lang = parseLang(c.req.query('lang'));
		const difficulty = c.req.query('difficulty')?.trim() || undefined;
		const rawLimit = c.req.query('limit');
		const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined;
		const limit =
			parsedLimit !== undefined && Number.isInteger(parsedLimit) && parsedLimit > 0
				? Math.min(500, parsedLimit)
				: undefined;

		const data = await deps.gameContentService.getPlayableData(gameId, {
			lang,
			...(difficulty ? { difficulty } : {}),
			...(limit ? { limit } : {})
		});

		c.header('Cache-Control', 'no-store');
		return c.json(data);
	});

	router.post('/:gameId/events', async (c) => {
		const { gameId } = c.req.param();
		const body = await parseJsonBody(c, trackEventsSchema);
		await deps.gameContentService.recordItemEvents(
			gameId,
			body.events.map((e) => ({
				itemKey: e.itemKey,
				event: e.event,
				...(e.itemType !== undefined ? { itemType: e.itemType } : {}),
				...(e.lang !== undefined ? { lang: e.lang } : {}),
				...(e.won !== undefined ? { won: e.won } : {}),
				...(e.turns !== undefined ? { turns: e.turns } : {}),
				...(e.score !== undefined ? { score: e.score } : {}),
				...(e.timedOut !== undefined ? { timedOut: e.timedOut } : {}),
				...(e.wordLength !== undefined ? { wordLength: e.wordLength } : {})
			}))
		);
		return c.json({ ok: true });
	});

	return router;
}
