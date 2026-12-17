import { and, eq } from 'drizzle-orm';
import { getDb, type AppDatabase } from '../db/index.js';
import { dailyChallenges } from '../db/schema.js';
import {
	DAILY_GAME_IDS,
	defaultDailySeed,
	getDailyChallengeNumber,
	type DailyGameId
} from '../lib/dailyClock.js';
import {
	gameContentRepository as defaultGameContentRepository,
	type GameContentRepository
} from './gameContentRepository.js';

export type DailyLang = 'it' | 'en';

export interface DailyChallengeRecord {
	dateKey: string;
	gameId: DailyGameId;
	lang: DailyLang;
	challengeNumber: number;
	seed: string;
	overrideKey: string | null;
	pinnedItemKeys: string[] | null;
}

export interface DailyChallengeRepository {
	getOrCreateForDate(dateKey: string, lang?: DailyLang): Promise<DailyChallengeRecord[]>;
	getOrCreateForGame(
		dateKey: string,
		gameId: DailyGameId,
		lang?: DailyLang
	): Promise<DailyChallengeRecord>;
}

const DAILY_PIN_COUNTS: Record<
	DailyGameId,
	{ count: number; itemType?: string; wordLength?: number }
> = {
	wordle: { count: 1, wordLength: 5 },
	quartets: { count: 1, itemType: 'puzzle' },
	scale: { count: 5, itemType: 'spectrum' },
	survey: { count: 1, itemType: 'question' },
	'trend-predictor': { count: 5, itemType: 'dataset' },
	'daily-quiz': { count: 6, itemType: 'question' }
};

export function createDailyChallengeRepository(
	dbProvider: () => AppDatabase = getDb,
	contentRepo: GameContentRepository = defaultGameContentRepository
): DailyChallengeRepository {
	async function resolvePinnedKeys(gameId: DailyGameId, lang: DailyLang): Promise<string[] | null> {
		const spec = DAILY_PIN_COUNTS[gameId];
		if (!spec) return null;
		try {
			const keys = await contentRepo.pickLeastPlayedKeys(gameId, lang, spec.count, {
				...(spec.itemType !== undefined ? { itemType: spec.itemType } : {}),
				...(spec.wordLength !== undefined ? { wordLength: spec.wordLength } : {})
			});
			return keys.length > 0 ? keys : null;
		} catch {
			return null;
		}
	}

	function buildDefaults(dateKey: string, lang: DailyLang): DailyChallengeRecord[] {
		const challengeNumber = getDailyChallengeNumber(dateKey);
		return DAILY_GAME_IDS.map((gameId) => ({
			dateKey,
			gameId,
			lang,
			challengeNumber,
			seed: defaultDailySeed(gameId, dateKey),
			overrideKey: null,
			pinnedItemKeys: null
		}));
	}

	return {
		async getOrCreateForDate(
			dateKey: string,
			lang: DailyLang = 'it'
		): Promise<DailyChallengeRecord[]> {
			const db = dbProvider();
			const defaults = buildDefaults(dateKey, lang);

			const existing = await db
				.select({
					dateKey: dailyChallenges.dateKey,
					gameId: dailyChallenges.gameId,
					lang: dailyChallenges.lang,
					challengeNumber: dailyChallenges.challengeNumber,
					seed: dailyChallenges.seed,
					overrideKey: dailyChallenges.overrideKey,
					pinnedItemKeys: dailyChallenges.pinnedItemKeys
				})
				.from(dailyChallenges)
				.where(and(eq(dailyChallenges.dateKey, dateKey), eq(dailyChallenges.lang, lang)));

			const existingGames = new Set(existing.map((r) => r.gameId));
			const missing = defaults.filter((d) => !existingGames.has(d.gameId));

			if (missing.length > 0) {
				const resolved = await Promise.all(
					missing.map(async (item) => ({
						...item,
						pinnedItemKeys: await resolvePinnedKeys(item.gameId, lang)
					}))
				);
				await db
					.insert(dailyChallenges)
					.values(
						resolved.map((item) => ({
							dateKey: item.dateKey,
							gameId: item.gameId,
							lang: item.lang,
							challengeNumber: item.challengeNumber,
							seed: item.seed,
							overrideKey: item.overrideKey,
							pinnedItemKeys: item.pinnedItemKeys
						}))
					)
					.onConflictDoNothing({
						target: [dailyChallenges.dateKey, dailyChallenges.gameId, dailyChallenges.lang]
					});
			}

			const rows = await db
				.select({
					dateKey: dailyChallenges.dateKey,
					gameId: dailyChallenges.gameId,
					lang: dailyChallenges.lang,
					challengeNumber: dailyChallenges.challengeNumber,
					seed: dailyChallenges.seed,
					overrideKey: dailyChallenges.overrideKey,
					pinnedItemKeys: dailyChallenges.pinnedItemKeys
				})
				.from(dailyChallenges)
				.where(and(eq(dailyChallenges.dateKey, dateKey), eq(dailyChallenges.lang, lang)));

			const byGame = new Map<string, DailyChallengeRecord>();
			for (const row of rows) {
				byGame.set(row.gameId, {
					dateKey: row.dateKey,
					gameId: row.gameId as DailyGameId,
					lang: row.lang === 'en' ? 'en' : 'it',
					challengeNumber: row.challengeNumber,
					seed: row.seed,
					overrideKey: row.overrideKey,
					pinnedItemKeys: row.pinnedItemKeys
				});
			}

			return defaults.map((def) => byGame.get(def.gameId) ?? def);
		},

		async getOrCreateForGame(
			dateKey: string,
			gameId: DailyGameId,
			lang: DailyLang = 'it'
		): Promise<DailyChallengeRecord> {
			const all = await this.getOrCreateForDate(dateKey, lang);
			const match = all.find((item) => item.gameId === gameId);
			if (!match) {
				return {
					dateKey,
					gameId,
					lang,
					challengeNumber: getDailyChallengeNumber(dateKey),
					seed: defaultDailySeed(gameId, dateKey),
					overrideKey: null,
					pinnedItemKeys: null
				};
			}
			return match;
		}
	};
}

export const dailyChallengeRepository = createDailyChallengeRepository();
