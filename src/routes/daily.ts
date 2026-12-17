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
	DailyChallengeRepository,
	DailyLang
} from '../repositories/dailyChallengeRepository.js';

export interface DailyRouteDeps {
	dailyChallengeRepository: DailyChallengeRepository;
	nowProvider?: () => Date;
}

function parseLang(raw: string | undefined): DailyLang {
	return raw === 'en' ? 'en' : 'it';
}

export function createDailyRouter(deps: DailyRouteDeps): Hono {
	const router = new Hono();
	const nowFn = deps.nowProvider ?? (() => new Date());

	router.get('/', async (c) => {
		c.header('Cache-Control', 'no-store');
		const lang = parseLang(c.req.query('lang'));
		const now = nowFn();
		const dateKey = getRomeDateKey(now);
		const challengeNumber = getDailyChallengeNumber(dateKey);
		const nextResetAtIso = getNextRomeMidnightIso(now);

		let records: DailyChallengeRecord[];
		try {
			records = await deps.dailyChallengeRepository.getOrCreateForDate(dateKey, lang);
		} catch {
			records = DAILY_GAME_IDS.map((gameId) => ({
				dateKey,
				gameId,
				lang,
				challengeNumber,
				seed: defaultDailySeed(gameId, dateKey),
				overrideKey: null,
				pinnedItemKeys: null
			}));
		}

		const challenges: Record<
			string,
			{
				gameId: string;
				lang: DailyLang;
				dateKey: string;
				challengeNumber: number;
				seed: string;
				overrideKey: string | null;
				pinnedItemKeys: string[] | null;
			}
		> = {};

		for (const row of records) {
			challenges[row.gameId] = {
				gameId: row.gameId,
				lang: row.lang,
				dateKey: row.dateKey,
				challengeNumber: row.challengeNumber,
				seed: row.seed,
				overrideKey: row.overrideKey,
				pinnedItemKeys: row.pinnedItemKeys
			};
		}

		return c.json({
			dateKey,
			lang,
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

		const lang = parseLang(c.req.query('lang'));
		const now = nowFn();
		const dateKey = getRomeDateKey(now);
		const nextResetAtIso = getNextRomeMidnightIso(now);

		let record: DailyChallengeRecord;
		try {
			record = await deps.dailyChallengeRepository.getOrCreateForGame(dateKey, gameId, lang);
		} catch {
			record = {
				dateKey,
				gameId,
				lang,
				challengeNumber: getDailyChallengeNumber(dateKey),
				seed: defaultDailySeed(gameId, dateKey),
				overrideKey: null,
				pinnedItemKeys: null
			};
		}

		return c.json({
			gameId: record.gameId,
			lang: record.lang,
			dateKey: record.dateKey,
			challengeNumber: record.challengeNumber,
			seed: record.seed,
			overrideKey: record.overrideKey,
			pinnedItemKeys: record.pinnedItemKeys,
			timezone: DAILY_TIMEZONE,
			serverNowIso: now.toISOString(),
			nextResetAtIso
		});
	});

	return router;
}
