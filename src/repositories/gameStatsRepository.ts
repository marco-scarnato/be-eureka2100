import { sql } from 'drizzle-orm';
import { GAME_REGISTRY } from '../config/games.js';
import { getDb, type AppDatabase } from '../db/index.js';
import { gamePlayStats, leaderboardEntries } from '../db/schema.js';

export interface GamePlayStat {
	gameId: string;
	playsCount: number;
}

export interface GamePopularityEntry {
	gameId: string;
	playsCount: number;
	playersCount: number;
}

export interface GameStatsRepository {
	incrementPlayCount(gameId: string): Promise<GamePlayStat>;
	listPopularity(): Promise<GamePopularityEntry[]>;
}

export function createGameStatsRepository(
	dbProvider: () => AppDatabase = getDb
): GameStatsRepository {
	return {
		async incrementPlayCount(gameId: string): Promise<GamePlayStat> {
			const db = dbProvider();
			const [row] = await db
				.insert(gamePlayStats)
				.values({
					gameId,
					playsCount: 1,
					updatedAt: new Date()
				})
				.onConflictDoUpdate({
					target: gamePlayStats.gameId,
					set: {
						playsCount: sql`${gamePlayStats.playsCount} + 1`,
						updatedAt: sql`NOW()`
					}
				})
				.returning({
					gameId: gamePlayStats.gameId,
					playsCount: gamePlayStats.playsCount
				});

			if (!row) {
				throw new Error('Failed to increment game play count');
			}
			return row;
		},

		async listPopularity(): Promise<GamePopularityEntry[]> {
			const db = dbProvider();
			const [statsRows, lbRows] = await Promise.all([
				db
					.select({
						gameId: gamePlayStats.gameId,
						playsCount: gamePlayStats.playsCount
					})
					.from(gamePlayStats),
				db
					.select({
						gameId: leaderboardEntries.gameId,
						attemptsCount: sql<number>`coalesce(sum(${leaderboardEntries.attemptsCount}), 0)::int`,
						playersCount: sql<number>`count(distinct ${leaderboardEntries.userId})::int`
					})
					.from(leaderboardEntries)
					.groupBy(leaderboardEntries.gameId)
			]);

			const statsMap = new Map(statsRows.map((row) => [row.gameId, row.playsCount]));
			const lbMap = new Map(lbRows.map((row) => [row.gameId, row]));

			return GAME_REGISTRY.map((game) => {
				const directPlays = statsMap.get(game.gameId) ?? 0;
				const lb = lbMap.get(game.gameId);
				const playsCount = Math.max(directPlays, lb?.attemptsCount ?? 0);
				const playersCount = lb?.playersCount ?? 0;
				return {
					gameId: game.gameId,
					playsCount,
					playersCount
				};
			}).sort((a, b) => b.playsCount - a.playsCount || b.playersCount - a.playersCount);
		}
	};
}

export const gameStatsRepository = createGameStatsRepository();
