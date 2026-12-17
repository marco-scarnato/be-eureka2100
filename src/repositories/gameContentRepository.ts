import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb, type AppDatabase } from '../db/index.js';
import { gameContentItems, wordleWords } from '../db/schema.js';
import type { NormalizedContentInsert, NormalizedWordleInsert } from '../lib/gameContentSchemas.js';

export interface GameContentItemRecord {
	id: string;
	gameId: string;
	itemType: string;
	itemKey: string;
	lang: string;
	category: string | null;
	difficulty: string | null;
	payload: Record<string, unknown>;
	isActive: boolean;
	timesServed: number;
	timesCompleted: number;
	timesWon: number;
	totalTurns: number;
	totalScore: number;
	extraStats: Record<string, unknown>;
	createdAt: Date;
	updatedAt: Date;
}

export interface WordleWordStatRecord {
	id: string;
	lang: string;
	wordLength: number;
	word: string;
	isSolution: boolean;
	isActive: boolean;
	timesServed: number;
	timesCompleted: number;
	timesWon: number;
	totalTurns: number;
	extraStats: Record<string, unknown>;
}

export interface TrackItemEventInput {
	itemKey: string;
	itemType?: string;
	lang?: 'it' | 'en' | 'all';
	event: 'served' | 'completed';
	won?: boolean;
	turns?: number;
	score?: number;
	timedOut?: boolean;
	wordLength?: number;
}

export interface AdminContentQuery {
	lang?: 'it' | 'en' | 'all';
	search?: string;
	sortBy?: 'least_played' | 'most_played' | 'win_rate_desc' | 'avg_turns_desc' | 'newest';
	page?: number;
	pageSize?: number;
}

export interface AdminContentItemSummary {
	id: string;
	sourceTable: 'game_content_items' | 'wordle_words';
	gameId: string;
	itemType: string;
	itemKey: string;
	lang: string;
	category: string | null;
	difficulty: string | null;
	previewTitle: string;
	isActive: boolean;
	timesServed: number;
	timesCompleted: number;
	timesWon: number;
	winRatePct: number | null;
	avgTurns: number | null;
	avgScore: number | null;
	turnHistogram: Record<string, number>;
	timeoutCount: number;
	updatedAt: string;
}

export interface AdminGameContentStatsResult {
	summary: {
		totalItems: number;
		activeIt: number;
		activeEn: number;
		activeUniversal: number;
		totalServed: number;
		totalCompleted: number;
		winRatePct: number | null;
		avgTurns: number | null;
	};
	pagination: {
		page: number;
		pageSize: number;
		total: number;
		totalPages: number;
	};
	items: AdminContentItemSummary[];
}

export interface ImportAppendOutcome {
	insertedCount: number;
	skippedDuplicates: number;
}

export interface GameContentRepository {
	getActiveItems(
		gameId: string,
		lang: 'it' | 'en',
		options?: { itemType?: string; difficulty?: string; limit?: number }
	): Promise<GameContentItemRecord[]>;
	getWordleDictionary(
		lang: 'it' | 'en',
		wordLength?: number
	): Promise<
		Record<
			string,
			{
				solutions: string[];
				allowed: string[];
			}
		>
	>;
	pickLeastPlayedKeys(
		gameId: string,
		lang: 'it' | 'en',
		count: number,
		options?: { itemType?: string; wordLength?: number }
	): Promise<string[]>;
	recordEvents(gameId: string, events: TrackItemEventInput[]): Promise<void>;
	importAppend(
		contentItems: NormalizedContentInsert[],
		wordleEntries: NormalizedWordleInsert[]
	): Promise<ImportAppendOutcome>;
	getAdminStats(gameId: string, query: AdminContentQuery): Promise<AdminGameContentStatsResult>;
	setItemActive(id: string, isActive: boolean, gameId?: string): Promise<boolean>;
	deleteItem(id: string, gameId?: string): Promise<boolean>;
}

function extractPreviewTitle(payload: Record<string, unknown>, fallbackKey: string): string {
	const candidate =
		payload.title ??
		payload.titolo ??
		payload.name ??
		payload.question ??
		payload.testo ??
		payload.leftLabel ??
		payload.difficulty ??
		fallbackKey;
	const str = typeof candidate === 'string' ? candidate.trim() : fallbackKey;
	return str.length > 96 ? `${str.slice(0, 93)}...` : str;
}

function parseHistogram(extra: Record<string, unknown>): {
	turnHistogram: Record<string, number>;
	timeoutCount: number;
} {
	const rawHist = extra.turnHistogram;
	const hist: Record<string, number> = {};
	if (rawHist && typeof rawHist === 'object') {
		for (const [k, v] of Object.entries(rawHist as Record<string, unknown>)) {
			if (typeof v === 'number' && Number.isFinite(v)) {
				hist[k] = v;
			}
		}
	}
	const timeoutCount =
		typeof extra.timeoutCount === 'number' && Number.isFinite(extra.timeoutCount)
			? extra.timeoutCount
			: 0;
	return { turnHistogram: hist, timeoutCount };
}

export function createGameContentRepository(
	dbProvider: () => AppDatabase = getDb
): GameContentRepository {
	return {
		async getActiveItems(
			gameId: string,
			lang: 'it' | 'en',
			options = {}
		): Promise<GameContentItemRecord[]> {
			const db = dbProvider();
			const conditions: SQL[] = [
				eq(gameContentItems.gameId, gameId),
				eq(gameContentItems.isActive, true),
				or(eq(gameContentItems.lang, lang), eq(gameContentItems.lang, 'all'))!
			];
			if (options.itemType) {
				conditions.push(eq(gameContentItems.itemType, options.itemType));
			}
			if (options.difficulty) {
				conditions.push(eq(gameContentItems.difficulty, options.difficulty));
			}

			const query = db
				.select()
				.from(gameContentItems)
				.where(and(...conditions))
				.orderBy(
					// Prefer specific language over 'all', then strictly least-served first
					sql`CASE WHEN ${gameContentItems.lang} = ${lang} THEN 0 ELSE 1 END`,
					asc(gameContentItems.timesServed),
					asc(gameContentItems.createdAt)
				);

			const rows = options.limit ? await query.limit(options.limit) : await query;
			return rows.map((r) => ({
				id: r.id,
				gameId: r.gameId,
				itemType: r.itemType,
				itemKey: r.itemKey,
				lang: r.lang,
				category: r.category,
				difficulty: r.difficulty,
				payload: r.payload,
				isActive: r.isActive,
				timesServed: r.timesServed,
				timesCompleted: r.timesCompleted,
				timesWon: r.timesWon,
				totalTurns: r.totalTurns,
				totalScore: r.totalScore,
				extraStats: r.extraStats,
				createdAt: r.createdAt,
				updatedAt: r.updatedAt
			}));
		},

		async getWordleDictionary(
			lang: 'it' | 'en',
			wordLength?: number
		): Promise<Record<string, { solutions: string[]; allowed: string[] }>> {
			const db = dbProvider();
			const conditions: SQL[] = [eq(wordleWords.lang, lang), eq(wordleWords.isActive, true)];
			if (wordLength !== undefined) {
				conditions.push(eq(wordleWords.wordLength, wordLength));
			}

			const rows = await db
				.select({
					wordLength: wordleWords.wordLength,
					word: wordleWords.word,
					isSolution: wordleWords.isSolution,
					timesServed: wordleWords.timesServed
				})
				.from(wordleWords)
				.where(and(...conditions))
				.orderBy(asc(wordleWords.wordLength), asc(wordleWords.timesServed), asc(wordleWords.word));

			const result: Record<string, { solutions: string[]; allowed: string[] }> = {};
			for (const row of rows) {
				const lenKey = String(row.wordLength);
				if (!result[lenKey]) {
					result[lenKey] = { solutions: [], allowed: [] };
				}
				result[lenKey].allowed.push(row.word);
				if (row.isSolution) {
					result[lenKey].solutions.push(row.word);
				}
			}

			// Sort allowed lexicographically while keeping solutions ordered by times_served ASC
			for (const bucket of Object.values(result)) {
				bucket.allowed.sort();
			}
			return result;
		},

		async pickLeastPlayedKeys(
			gameId: string,
			lang: 'it' | 'en',
			count: number,
			options = {}
		): Promise<string[]> {
			const db = dbProvider();
			if (gameId === 'wordle') {
				const targetLen = options.wordLength ?? 5;
				const rows = await db
					.select({ word: wordleWords.word })
					.from(wordleWords)
					.where(
						and(
							eq(wordleWords.lang, lang),
							eq(wordleWords.wordLength, targetLen),
							eq(wordleWords.isSolution, true),
							eq(wordleWords.isActive, true)
						)
					)
					.orderBy(asc(wordleWords.timesServed), asc(wordleWords.word))
					.limit(count);
				return rows.map((r) => r.word);
			}

			const conditions: SQL[] = [
				eq(gameContentItems.gameId, gameId),
				eq(gameContentItems.isActive, true),
				or(eq(gameContentItems.lang, lang), eq(gameContentItems.lang, 'all'))!
			];
			if (options.itemType) {
				conditions.push(eq(gameContentItems.itemType, options.itemType));
			}

			const rows = await db
				.select({ itemKey: gameContentItems.itemKey })
				.from(gameContentItems)
				.where(and(...conditions))
				.orderBy(asc(gameContentItems.timesServed), asc(gameContentItems.itemKey))
				.limit(count);

			return rows.map((r) => r.itemKey);
		},

		async recordEvents(gameId: string, events: TrackItemEventInput[]): Promise<void> {
			if (events.length === 0) return;
			const db = dbProvider();

			if (gameId === 'wordle') {
				for (const ev of events) {
					const word = ev.itemKey.trim().toUpperCase();
					if (!word) continue;
					const wordLen = ev.wordLength ?? word.length;
					const lang = ev.lang === 'en' ? 'en' : 'it';

					if (ev.event === 'served') {
						await db
							.update(wordleWords)
							.set({
								timesServed: sql`${wordleWords.timesServed} + 1`,
								updatedAt: new Date()
							})
							.where(
								and(
									eq(wordleWords.lang, lang),
									eq(wordleWords.wordLength, wordLen),
									eq(wordleWords.word, word)
								)
							);
					} else {
						const turnKey =
							ev.turns !== undefined && Number.isFinite(ev.turns)
								? String(Math.max(0, Math.round(ev.turns)))
								: null;
						const turnsDelta =
							ev.turns !== undefined && Number.isFinite(ev.turns)
								? Math.max(0, Math.round(ev.turns))
								: 0;
						const wonDelta = ev.won ? 1 : 0;

						const [existing] = await db
							.select({ extraStats: wordleWords.extraStats })
							.from(wordleWords)
							.where(
								and(
									eq(wordleWords.lang, lang),
									eq(wordleWords.wordLength, wordLen),
									eq(wordleWords.word, word)
								)
							)
							.limit(1);

						if (existing) {
							const nextExtra = { ...(existing.extraStats ?? {}) };
							if (turnKey) {
								const hist = {
									...((nextExtra.turnHistogram as Record<string, number> | undefined) ?? {})
								};
								hist[turnKey] = (hist[turnKey] ?? 0) + 1;
								nextExtra.turnHistogram = hist;
							}
							await db
								.update(wordleWords)
								.set({
									timesCompleted: sql`${wordleWords.timesCompleted} + 1`,
									timesWon: sql`${wordleWords.timesWon} + ${wonDelta}`,
									totalTurns: sql`${wordleWords.totalTurns} + ${turnsDelta}`,
									extraStats: nextExtra,
									updatedAt: new Date()
								})
								.where(
									and(
										eq(wordleWords.lang, lang),
										eq(wordleWords.wordLength, wordLen),
										eq(wordleWords.word, word)
									)
								);
						}
					}
				}
				return;
			}

			for (const ev of events) {
				const key = ev.itemKey.trim();
				if (!key) continue;
				const langs = ev.lang && ev.lang !== 'all' ? [ev.lang, 'all'] : ['it', 'en', 'all'];
				const conditions: SQL[] = [
					eq(gameContentItems.gameId, gameId),
					eq(gameContentItems.itemKey, key),
					inArray(gameContentItems.lang, langs)
				];
				if (ev.itemType) {
					conditions.push(eq(gameContentItems.itemType, ev.itemType));
				}

				if (ev.event === 'served') {
					await db
						.update(gameContentItems)
						.set({
							timesServed: sql`${gameContentItems.timesServed} + 1`,
							updatedAt: new Date()
						})
						.where(and(...conditions));
				} else {
					const turnsDelta =
						ev.turns !== undefined && Number.isFinite(ev.turns)
							? Math.max(0, Math.round(ev.turns))
							: 0;
					const scoreDelta = ev.score !== undefined && Number.isFinite(ev.score) ? ev.score : 0;
					const wonDelta = ev.won ? 1 : 0;

					const [existing] = await db
						.select({
							id: gameContentItems.id,
							extraStats: gameContentItems.extraStats
						})
						.from(gameContentItems)
						.where(and(...conditions))
						.limit(1);

					if (existing) {
						const nextExtra = { ...(existing.extraStats ?? {}) };
						if (ev.turns !== undefined && Number.isFinite(ev.turns)) {
							const turnKey = String(Math.max(0, Math.round(ev.turns)));
							const hist = {
								...((nextExtra.turnHistogram as Record<string, number> | undefined) ?? {})
							};
							hist[turnKey] = (hist[turnKey] ?? 0) + 1;
							nextExtra.turnHistogram = hist;
						}
						if (ev.timedOut) {
							const prevTimeouts =
								typeof nextExtra.timeoutCount === 'number' ? nextExtra.timeoutCount : 0;
							nextExtra.timeoutCount = prevTimeouts + 1;
						}

						await db
							.update(gameContentItems)
							.set({
								timesCompleted: sql`${gameContentItems.timesCompleted} + 1`,
								timesWon: sql`${gameContentItems.timesWon} + ${wonDelta}`,
								totalTurns: sql`${gameContentItems.totalTurns} + ${turnsDelta}`,
								totalScore: sql`${gameContentItems.totalScore} + ${scoreDelta}`,
								extraStats: nextExtra,
								updatedAt: new Date()
							})
							.where(eq(gameContentItems.id, existing.id));
					}
				}
			}
		},

		async importAppend(
			contentItems: NormalizedContentInsert[],
			wordleEntries: NormalizedWordleInsert[]
		): Promise<ImportAppendOutcome> {
			const db = dbProvider();
			let insertedCount = 0;
			let totalAttempted = 0;

			if (contentItems.length > 0) {
				totalAttempted += contentItems.length;
				const chunkSize = 200;
				for (let i = 0; i < contentItems.length; i += chunkSize) {
					const chunk = contentItems.slice(i, i + chunkSize);
					const inserted = await db
						.insert(gameContentItems)
						.values(
							chunk.map((item) => ({
								gameId: item.gameId,
								itemType: item.itemType,
								itemKey: item.itemKey,
								lang: item.lang,
								category: item.category,
								difficulty: item.difficulty,
								payload: item.payload
							}))
						)
						.onConflictDoNothing()
						.returning({ id: gameContentItems.id });
					insertedCount += inserted.length;
				}
			}

			if (wordleEntries.length > 0) {
				totalAttempted += wordleEntries.length;
				const chunkSize = 500;
				for (let i = 0; i < wordleEntries.length; i += chunkSize) {
					const chunk = wordleEntries.slice(i, i + chunkSize);
					const inserted = await db
						.insert(wordleWords)
						.values(
							chunk.map((w) => ({
								lang: w.lang,
								wordLength: w.wordLength,
								word: w.word,
								isSolution: w.isSolution
							}))
						)
						.onConflictDoNothing()
						.returning({ id: wordleWords.id });
					insertedCount += inserted.length;
				}
			}

			return {
				insertedCount,
				skippedDuplicates: Math.max(0, totalAttempted - insertedCount)
			};
		},

		async getAdminStats(
			gameId: string,
			query: AdminContentQuery
		): Promise<AdminGameContentStatsResult> {
			const db = dbProvider();
			const page = Math.max(1, query.page ?? 1);
			const pageSize = Math.min(100, Math.max(5, query.pageSize ?? 25));
			const offset = (page - 1) * pageSize;

			if (gameId === 'wordle') {
				const conditions: SQL[] = [eq(wordleWords.isSolution, true)];
				if (query.lang && query.lang !== 'all') {
					conditions.push(eq(wordleWords.lang, query.lang));
				}
				if (query.search?.trim()) {
					conditions.push(ilike(wordleWords.word, `%${query.search.trim()}%`));
				}

				const [agg] = await db
					.select({
						totalItems: sql<number>`count(*)::int`,
						activeIt: sql<number>`count(*) filter (where ${wordleWords.lang} = 'it' and ${wordleWords.isActive} = true)::int`,
						activeEn: sql<number>`count(*) filter (where ${wordleWords.lang} = 'en' and ${wordleWords.isActive} = true)::int`,
						totalServed: sql<number>`coalesce(sum(${wordleWords.timesServed}), 0)::int`,
						totalCompleted: sql<number>`coalesce(sum(${wordleWords.timesCompleted}), 0)::int`,
						totalWon: sql<number>`coalesce(sum(${wordleWords.timesWon}), 0)::int`,
						totalTurns: sql<number>`coalesce(sum(${wordleWords.totalTurns}), 0)::int`
					})
					.from(wordleWords)
					.where(eq(wordleWords.isSolution, true));

				const [filteredCountRow] = await db
					.select({ count: sql<number>`count(*)::int` })
					.from(wordleWords)
					.where(and(...conditions));

				const orderExpr =
					query.sortBy === 'most_played'
						? desc(wordleWords.timesServed)
						: query.sortBy === 'newest'
							? desc(wordleWords.createdAt)
							: asc(wordleWords.timesServed);

				const rows = await db
					.select()
					.from(wordleWords)
					.where(and(...conditions))
					.orderBy(orderExpr, asc(wordleWords.word))
					.limit(pageSize)
					.offset(offset);

				const totalFiltered = filteredCountRow?.count ?? 0;
				const totalCompleted = agg?.totalCompleted ?? 0;

				return {
					summary: {
						totalItems: agg?.totalItems ?? 0,
						activeIt: agg?.activeIt ?? 0,
						activeEn: agg?.activeEn ?? 0,
						activeUniversal: 0,
						totalServed: agg?.totalServed ?? 0,
						totalCompleted,
						winRatePct:
							totalCompleted > 0
								? Math.round(((agg?.totalWon ?? 0) / totalCompleted) * 1000) / 10
								: null,
						avgTurns:
							totalCompleted > 0
								? Math.round(((agg?.totalTurns ?? 0) / totalCompleted) * 100) / 100
								: null
					},
					pagination: {
						page,
						pageSize,
						total: totalFiltered,
						totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize))
					},
					items: rows.map((r) => {
						const { turnHistogram, timeoutCount } = parseHistogram(r.extraStats);
						return {
							id: r.id,
							sourceTable: 'wordle_words',
							gameId: 'wordle',
							itemType: 'word',
							itemKey: r.word,
							lang: r.lang,
							category: `${r.wordLength} lettere`,
							difficulty: String(r.wordLength),
							previewTitle: r.word,
							isActive: r.isActive,
							timesServed: r.timesServed,
							timesCompleted: r.timesCompleted,
							timesWon: r.timesWon,
							winRatePct:
								r.timesCompleted > 0
									? Math.round((r.timesWon / r.timesCompleted) * 1000) / 10
									: null,
							avgTurns:
								r.timesCompleted > 0
									? Math.round((r.totalTurns / r.timesCompleted) * 100) / 100
									: null,
							avgScore: null,
							turnHistogram,
							timeoutCount,
							updatedAt: r.updatedAt.toISOString()
						};
					})
				};
			}

			const conditions: SQL[] = [eq(gameContentItems.gameId, gameId)];
			if (query.lang) {
				conditions.push(eq(gameContentItems.lang, query.lang));
			}
			if (query.search?.trim()) {
				const q = `%${query.search.trim()}%`;
				conditions.push(
					or(
						ilike(gameContentItems.itemKey, q),
						ilike(gameContentItems.category, q),
						sql`${gameContentItems.payload}::text ilike ${q}`
					)!
				);
			}

			const [agg] = await db
				.select({
					totalItems: sql<number>`count(*)::int`,
					activeIt: sql<number>`count(*) filter (where ${gameContentItems.lang} = 'it' and ${gameContentItems.isActive} = true)::int`,
					activeEn: sql<number>`count(*) filter (where ${gameContentItems.lang} = 'en' and ${gameContentItems.isActive} = true)::int`,
					activeUniversal: sql<number>`count(*) filter (where ${gameContentItems.lang} = 'all' and ${gameContentItems.isActive} = true)::int`,
					totalServed: sql<number>`coalesce(sum(${gameContentItems.timesServed}), 0)::int`,
					totalCompleted: sql<number>`coalesce(sum(${gameContentItems.timesCompleted}), 0)::int`,
					totalWon: sql<number>`coalesce(sum(${gameContentItems.timesWon}), 0)::int`,
					totalTurns: sql<number>`coalesce(sum(${gameContentItems.totalTurns}), 0)::int`
				})
				.from(gameContentItems)
				.where(eq(gameContentItems.gameId, gameId));

			const [filteredCountRow] = await db
				.select({ count: sql<number>`count(*)::int` })
				.from(gameContentItems)
				.where(and(...conditions));

			const orderExpr =
				query.sortBy === 'most_played'
					? desc(gameContentItems.timesServed)
					: query.sortBy === 'win_rate_desc'
						? desc(
								sql`CASE WHEN ${gameContentItems.timesCompleted} > 0 THEN (${gameContentItems.timesWon}::float / ${gameContentItems.timesCompleted}) ELSE -1 END`
							)
						: query.sortBy === 'avg_turns_desc'
							? desc(
									sql`CASE WHEN ${gameContentItems.timesCompleted} > 0 THEN (${gameContentItems.totalTurns}::float / ${gameContentItems.timesCompleted}) ELSE -1 END`
								)
							: query.sortBy === 'newest'
								? desc(gameContentItems.createdAt)
								: asc(gameContentItems.timesServed);

			const rows = await db
				.select()
				.from(gameContentItems)
				.where(and(...conditions))
				.orderBy(orderExpr, asc(gameContentItems.itemKey))
				.limit(pageSize)
				.offset(offset);

			const totalFiltered = filteredCountRow?.count ?? 0;
			const totalCompleted = agg?.totalCompleted ?? 0;

			return {
				summary: {
					totalItems: agg?.totalItems ?? 0,
					activeIt: agg?.activeIt ?? 0,
					activeEn: agg?.activeEn ?? 0,
					activeUniversal: agg?.activeUniversal ?? 0,
					totalServed: agg?.totalServed ?? 0,
					totalCompleted,
					winRatePct:
						totalCompleted > 0
							? Math.round(((agg?.totalWon ?? 0) / totalCompleted) * 1000) / 10
							: null,
					avgTurns:
						totalCompleted > 0
							? Math.round(((agg?.totalTurns ?? 0) / totalCompleted) * 100) / 100
							: null
				},
				pagination: {
					page,
					pageSize,
					total: totalFiltered,
					totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize))
				},
				items: rows.map((r) => {
					const { turnHistogram, timeoutCount } = parseHistogram(r.extraStats);
					return {
						id: r.id,
						sourceTable: 'game_content_items',
						gameId: r.gameId,
						itemType: r.itemType,
						itemKey: r.itemKey,
						lang: r.lang,
						category: r.category,
						difficulty: r.difficulty,
						previewTitle: extractPreviewTitle(r.payload, r.itemKey),
						isActive: r.isActive,
						timesServed: r.timesServed,
						timesCompleted: r.timesCompleted,
						timesWon: r.timesWon,
						winRatePct:
							r.timesCompleted > 0 ? Math.round((r.timesWon / r.timesCompleted) * 1000) / 10 : null,
						avgTurns:
							r.timesCompleted > 0
								? Math.round((r.totalTurns / r.timesCompleted) * 100) / 100
								: null,
						avgScore:
							r.timesCompleted > 0
								? Math.round((r.totalScore / r.timesCompleted) * 100) / 100
								: null,
						turnHistogram,
						timeoutCount,
						updatedAt: r.updatedAt.toISOString()
					};
				})
			};
		},

		async setItemActive(id: string, isActive: boolean, gameId?: string): Promise<boolean> {
			const db = dbProvider();
			if (gameId === 'wordle') {
				const updated = await db
					.update(wordleWords)
					.set({ isActive, updatedAt: new Date() })
					.where(eq(wordleWords.id, id))
					.returning({ id: wordleWords.id });
				return updated.length > 0;
			}
			const updated = await db
				.update(gameContentItems)
				.set({ isActive, updatedAt: new Date() })
				.where(eq(gameContentItems.id, id))
				.returning({ id: gameContentItems.id });
			if (updated.length > 0) return true;

			if (!gameId) {
				const updatedWordle = await db
					.update(wordleWords)
					.set({ isActive, updatedAt: new Date() })
					.where(eq(wordleWords.id, id))
					.returning({ id: wordleWords.id });
				return updatedWordle.length > 0;
			}
			return false;
		},

		async deleteItem(id: string, gameId?: string): Promise<boolean> {
			const db = dbProvider();
			if (gameId === 'wordle') {
				const deleted = await db
					.delete(wordleWords)
					.where(eq(wordleWords.id, id))
					.returning({ id: wordleWords.id });
				return deleted.length > 0;
			}
			const deleted = await db
				.delete(gameContentItems)
				.where(eq(gameContentItems.id, id))
				.returning({ id: gameContentItems.id });
			if (deleted.length > 0) return true;

			if (!gameId) {
				const deletedWordle = await db
					.delete(wordleWords)
					.where(eq(wordleWords.id, id))
					.returning({ id: wordleWords.id });
				return deletedWordle.length > 0;
			}
			return false;
		}
	};
}

export const gameContentRepository = createGameContentRepository();
