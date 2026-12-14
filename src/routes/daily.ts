import { Hono } from 'hono';
import {
	DAILY_TIMEZONE,
	defaultDailySeed,
	getDailyChallengeNumber,
	getNextRomeMidnightIso,
	getRomeDateKey,
	isDailyGameId,
	DAILY_GAME_IDS
} from '../lib/dailyClock.js';
import { AppError } from '../lib/errors.js';
import type {
	DailyChallengeRecord,
	DailyChallengeRepository
} from '../repositories/dailyChallengeRepository.js';

export interface DailyRouteDeps {
	dailyChallengeRepository: DailyChallengeRepository;
	nowProvider?: () => Date;
}

export function createDailyRouter(deps: DailyRouteDeps): Hono {
	const router = new Hono();
	const nowFn = deps.nowProvider ?? (() => new Date());

	router.get('/', async (c) => {
		c.header('Cache-Control', 'no-store');
		const now = nowFn();
		const dateKey = getRomeDateKey(now);
		const challengeNumber = getDailyChallengeNumber(dateKey);
		const nextResetAtIso = getNextRomeMidnightIso(now);

		let records: DailyChallengeRecord[];
		try {
			records = await deps.dailyChallengeRepository.getOrCreateForDate(dateKey);
		} catch {
			records = DAILY_GAME_IDS.map((gameId) => ({
				dateKey,
				gameId,
				challengeNumber,
				seed: defaultDailySeed(gameId, dateKey),
				overrideKey: null
			}));
		}

		const challenges: Record<
			string,
			{
				gameId: string;
				dateKey: string;
				challengeNumber: number;
				seed: string;
				overrideKey: string | null;
			}
		> = {};

		for (const row of records) {
			challenges[row.gameId] = {
				gameId: row.gameId,
				dateKey: row.dateKey,
				challengeNumber: row.challengeNumber,
				seed: row.seed,
				overrideKey: row.overrideKey
			};
		}

		return c.json({
			dateKey,
			timezone: DAILY_TIMEZONE,
			challengeNumber,
			serverNowIso: now.toISOString(),
			nextResetAtIso,
			challenges
		});
	});

	router.get('/:gameId', async (c) => {
		c.header('Cache-Control', 'no-store');
		const { gameId } = c.req.param();
		if (!isDailyGameId(gameId)) {
			throw new AppError(
				404,
				'DAILY_GAME_NOT_FOUND',
				`Sfida giornaliera non prevista per: ${gameId}`
			);
		}

		const now = nowFn();
		const dateKey = getRomeDateKey(now);
		const nextResetAtIso = getNextRomeMidnightIso(now);

		let record: DailyChallengeRecord;
		try {
			record = await deps.dailyChallengeRepository.getOrCreateForGame(dateKey, gameId);
		} catch {
			record = {
				dateKey,
				gameId,
				challengeNumber: getDailyChallengeNumber(dateKey),
				seed: defaultDailySeed(gameId, dateKey),
				overrideKey: null
			};
		}

		return c.json({
			gameId: record.gameId,
			dateKey: record.dateKey,
			challengeNumber: record.challengeNumber,
			seed: record.seed,
			overrideKey: record.overrideKey,
			timezone: DAILY_TIMEZONE,
			serverNowIso: now.toISOString(),
			nextResetAtIso
		});
	});

	return router;
}
