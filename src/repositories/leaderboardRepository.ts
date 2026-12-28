import { and, asc, desc, eq, gt, lt, or, sql } from 'drizzle-orm';
import type { SortDirection } from '../config/games.js';
import { getDb, type AppDatabase } from '../db/index.js';
import { leaderboardEntries, users } from '../db/schema.js';

export interface StoredLeaderboardEntry {
	id: string;
	userId: string;
	gameId: string;
	mode: string;
	score: number;
	attemptsCount: number;
	metadata: Record<string, unknown> | null;
	achievedAt: Date;
	updatedAt: Date;
}

export interface RankedLeaderboardRow {
	userId: string;
	nickname: string;
	avatarId?: string | null;
	score: number;
	achievedAt: Date;
}

export interface UserRankEntry {
	entry: StoredLeaderboardEntry;
	nickname: string;
	avatarId?: string | null;
	rank: number;
}

export interface UpsertScoreInput {
	userId: string;
	gameId: string;
	mode: string;
	score: number;
	metadata: Record<string, unknown> | null;
	sortDirection: SortDirection;
}

export interface UpsertScoreOutcome {
	entry: StoredLeaderboardEntry;
	isNewRecord: boolean;
}

export interface LeaderboardRepository {
	upsertBestScore(input: UpsertScoreInput): Promise<UpsertScoreOutcome>;
	getTopEntries(
		gameId: string,
		mode: string,
		sortDirection: SortDirection,
		limit?: number
	): Promise<RankedLeaderboardRow[]>;
	getTotalPlayers(gameId: string, mode: string): Promise<number>;
	getUserRankEntry(
		userId: string,
		gameId: string,
		mode: string,
		sortDirection: SortDirection
	): Promise<UserRankEntry | null>;
}

export function createLeaderboardRepository(
	dbProvider: () => AppDatabase = getDb
): LeaderboardRepository {
	return {
		async upsertBestScore(input: UpsertScoreInput): Promise<UpsertScoreOutcome> {
			const db = dbProvider();
			const betterCondition =
				input.sortDirection === 'asc'
					? sql`${input.score} < ${leaderboardEntries.score}`
					: sql`${input.score} > ${leaderboardEntries.score}`;

			const [row] = await db
				.insert(leaderboardEntries)
				.values({
					userId: input.userId,
					gameId: input.gameId,
					mode: input.mode,
					score: input.score,
					attemptsCount: 1,
					metadata: input.metadata
				})
				.onConflictDoUpdate({
					target: [leaderboardEntries.userId, leaderboardEntries.gameId, leaderboardEntries.mode],
					set: {
						attemptsCount: sql`${leaderboardEntries.attemptsCount} + 1`,
						score: sql`CASE WHEN ${betterCondition} THEN ${input.score} ELSE ${leaderboardEntries.score} END`,
						metadata: sql`CASE WHEN ${betterCondition} THEN ${input.metadata === null ? null : JSON.stringify(input.metadata)}::jsonb ELSE ${leaderboardEntries.metadata} END`,
						achievedAt: sql`CASE WHEN ${betterCondition} THEN NOW() ELSE ${leaderboardEntries.achievedAt} END`,
						updatedAt: sql`NOW()`
					}
				})
				.returning({
					id: leaderboardEntries.id,
					userId: leaderboardEntries.userId,
					gameId: leaderboardEntries.gameId,
					mode: leaderboardEntries.mode,
					score: leaderboardEntries.score,
					attemptsCount: leaderboardEntries.attemptsCount,
					metadata: leaderboardEntries.metadata,
					achievedAt: leaderboardEntries.achievedAt,
					updatedAt: leaderboardEntries.updatedAt
				});

			if (!row) {
				throw new Error('Failed to upsert leaderboard score');
			}

			const isNewRecord =
				row.attemptsCount === 1 || row.achievedAt.getTime() === row.updatedAt.getTime();
			return { entry: row, isNewRecord };
		},

		async getTopEntries(
			gameId: string,
			mode: string,
			sortDirection: SortDirection,
			limit = 10
		): Promise<RankedLeaderboardRow[]> {
			const db = dbProvider();
			const scoreOrder =
				sortDirection === 'asc' ? asc(leaderboardEntries.score) : desc(leaderboardEntries.score);

			return db
				.select({
					userId: leaderboardEntries.userId,
					nickname: users.nickname,
					avatarId: users.avatarId,
					score: leaderboardEntries.score,
					achievedAt: leaderboardEntries.achievedAt
				})
				.from(leaderboardEntries)
				.innerJoin(users, eq(leaderboardEntries.userId, users.id))
				.where(and(eq(leaderboardEntries.gameId, gameId), eq(leaderboardEntries.mode, mode)))
				.orderBy(scoreOrder, asc(leaderboardEntries.achievedAt))
				.limit(limit);
		},

		async getTotalPlayers(gameId: string, mode: string): Promise<number> {
			const db = dbProvider();
			const [row] = await db
				.select({ count: sql<number>`count(*)::int` })
				.from(leaderboardEntries)
				.where(and(eq(leaderboardEntries.gameId, gameId), eq(leaderboardEntries.mode, mode)));
			return row?.count ?? 0;
		},

		async getUserRankEntry(
			userId: string,
			gameId: string,
			mode: string,
			sortDirection: SortDirection
		): Promise<UserRankEntry | null> {
			const db = dbProvider();
			const [mine] = await db
				.select({
					entry: leaderboardEntries,
					nickname: users.nickname,
					avatarId: users.avatarId
				})
				.from(leaderboardEntries)
				.innerJoin(users, eq(leaderboardEntries.userId, users.id))
				.where(
					and(
						eq(leaderboardEntries.userId, userId),
						eq(leaderboardEntries.gameId, gameId),
						eq(leaderboardEntries.mode, mode)
					)
				)
				.limit(1);

			if (!mine) {
				return null;
			}

			const strictlyBetterScore =
				sortDirection === 'asc'
					? lt(leaderboardEntries.score, mine.entry.score)
					: gt(leaderboardEntries.score, mine.entry.score);

			const tieBreaker = and(
				eq(leaderboardEntries.score, mine.entry.score),
				lt(leaderboardEntries.achievedAt, mine.entry.achievedAt)
			);

			const [ahead] = await db
				.select({ count: sql<number>`count(*)::int` })
				.from(leaderboardEntries)
				.where(
					and(
						eq(leaderboardEntries.gameId, gameId),
						eq(leaderboardEntries.mode, mode),
						or(strictlyBetterScore, tieBreaker)
					)
				);

			return {
				entry: mine.entry,
				nickname: mine.nickname,
				avatarId: mine.avatarId ?? null,
				rank: (ahead?.count ?? 0) + 1
			};
		}
	};
}

export const leaderboardRepository = createLeaderboardRepository();
