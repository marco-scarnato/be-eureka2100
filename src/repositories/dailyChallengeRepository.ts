import { eq } from 'drizzle-orm';
import { getDb, type AppDatabase } from '../db/index.js';
import { dailyChallenges } from '../db/schema.js';
import {
	DAILY_GAME_IDS,
	defaultDailySeed,
	getDailyChallengeNumber,
	type DailyGameId
} from '../lib/dailyClock.js';

export interface DailyChallengeRecord {
	dateKey: string;
	gameId: DailyGameId;
	challengeNumber: number;
	seed: string;
	overrideKey: string | null;
}

export interface DailyChallengeRepository {
	getOrCreateForDate(dateKey: string): Promise<DailyChallengeRecord[]>;
	getOrCreateForGame(dateKey: string, gameId: DailyGameId): Promise<DailyChallengeRecord>;
}

function buildDefaults(dateKey: string): DailyChallengeRecord[] {
	const challengeNumber = getDailyChallengeNumber(dateKey);
	return DAILY_GAME_IDS.map((gameId) => ({
		dateKey,
		gameId,
		challengeNumber,
		seed: defaultDailySeed(gameId, dateKey),
		overrideKey: null
	}));
}

export function createDailyChallengeRepository(
	dbProvider: () => AppDatabase = getDb
): DailyChallengeRepository {
	return {
		async getOrCreateForDate(dateKey: string): Promise<DailyChallengeRecord[]> {
			const db = dbProvider();
			const defaults = buildDefaults(dateKey);

			await db
				.insert(dailyChallenges)
				.values(
					defaults.map((item) => ({
						dateKey: item.dateKey,
						gameId: item.gameId,
						challengeNumber: item.challengeNumber,
						seed: item.seed,
						overrideKey: item.overrideKey
					}))
				)
				.onConflictDoNothing({
					target: [dailyChallenges.dateKey, dailyChallenges.gameId]
				});

			const rows = await db
				.select({
					dateKey: dailyChallenges.dateKey,
					gameId: dailyChallenges.gameId,
					challengeNumber: dailyChallenges.challengeNumber,
					seed: dailyChallenges.seed,
					overrideKey: dailyChallenges.overrideKey
				})
				.from(dailyChallenges)
				.where(eq(dailyChallenges.dateKey, dateKey));

			const byGame = new Map<string, DailyChallengeRecord>();
			for (const row of rows) {
				byGame.set(row.gameId, {
					dateKey: row.dateKey,
					gameId: row.gameId as DailyGameId,
					challengeNumber: row.challengeNumber,
					seed: row.seed,
					overrideKey: row.overrideKey
				});
			}

			return defaults.map((def) => byGame.get(def.gameId) ?? def);
		},

		async getOrCreateForGame(dateKey: string, gameId: DailyGameId): Promise<DailyChallengeRecord> {
			const all = await this.getOrCreateForDate(dateKey);
			const match = all.find((item) => item.gameId === gameId);
			if (!match) {
				return {
					dateKey,
					gameId,
					challengeNumber: getDailyChallengeNumber(dateKey),
					seed: defaultDailySeed(gameId, dateKey),
					overrideKey: null
				};
			}
			return match;
		}
	};
}

export const dailyChallengeRepository = createDailyChallengeRepository();
