import { AppError } from '../lib/errors.js';
import {
	GAME_CONTENT_SCHEMA_METAS,
	getGameContentSchemaMeta,
	parseGameContentImport,
	type GameContentSchemaMeta
} from '../lib/gameContentSchemas.js';
import type { AdminActorContext } from '../middleware/auth.js';
import {
	adminRepository as defaultAdminRepository,
	type AdminRepository
} from '../repositories/adminRepository.js';
import {
	gameContentRepository as defaultGameContentRepository,
	type AdminContentQuery,
	type AdminGameContentStatsResult,
	type GameContentItemRecord,
	type GameContentRepository,
	type ImportAppendOutcome,
	type TrackItemEventInput
} from '../repositories/gameContentRepository.js';

export interface PlayableDataOptions {
	lang: 'it' | 'en';
	difficulty?: string;
	limit?: number;
}

export interface GameContentServiceDeps {
	repo?: GameContentRepository;
	adminRepo?: AdminRepository;
}

export interface GameContentService {
	listSchemas(): readonly GameContentSchemaMeta[];
	getPlayableData(gameId: string, options: PlayableDataOptions): Promise<Record<string, unknown>>;
	getWordleDictionary(
		lang: 'it' | 'en',
		wordLength?: number
	): Promise<{
		lang: 'it' | 'en';
		words: Record<string, { solutions: string[]; allowed: string[] }>;
	}>;
	recordItemEvents(gameId: string, events: TrackItemEventInput[]): Promise<void>;
	getAdminStats(
		gameId: string,
		query: AdminContentQuery
	): Promise<{
		meta: GameContentSchemaMeta;
		stats: AdminGameContentStatsResult;
	}>;
	importContentAppend(
		actor: AdminActorContext,
		gameId: string,
		rawPayload: unknown,
		defaultLang?: 'it' | 'en'
	): Promise<ImportAppendOutcome>;
	setItemActive(
		actor: AdminActorContext,
		id: string,
		isActive: boolean,
		gameId?: string
	): Promise<void>;
	deleteItem(actor: AdminActorContext, id: string, gameId?: string): Promise<void>;
}

/**
 * Shuffles items ONLY within buckets that share the exact same `timesServed`,
 * strictly preserving the global least-played-first (`timesServed ASC`) invariant.
 */
function shuffleWithinServedTiers<T extends { timesServed: number }>(rows: T[]): T[] {
	if (rows.length <= 1) return rows;
	const out: T[] = [];
	let i = 0;
	while (i < rows.length) {
		const tier = rows[i]!.timesServed;
		let j = i + 1;
		while (j < rows.length && rows[j]!.timesServed === tier) {
			j++;
		}
		const slice = rows.slice(i, j);
		for (let k = slice.length - 1; k > 0; k--) {
			const r = Math.floor(Math.random() * (k + 1));
			const tmp = slice[k]!;
			slice[k] = slice[r]!;
			slice[r] = tmp;
		}
		out.push(...slice);
		i = j;
	}
	return out;
}

function payloadsOf(rows: GameContentItemRecord[]): Record<string, unknown>[] {
	return shuffleWithinServedTiers(rows).map((r) => r.payload);
}

export function createGameContentService(deps: GameContentServiceDeps = {}): GameContentService {
	const repo = deps.repo ?? defaultGameContentRepository;
	const adminRepo = deps.adminRepo ?? defaultAdminRepository;

	return {
		listSchemas(): readonly GameContentSchemaMeta[] {
			return GAME_CONTENT_SCHEMA_METAS;
		},

		async getPlayableData(
			gameId: string,
			options: PlayableDataOptions
		): Promise<Record<string, unknown>> {
			const meta = getGameContentSchemaMeta(gameId);
			if (!meta) {
				throw new AppError(404, 'GAME_NOT_FOUND', `Gioco non trovato: ${gameId}`);
			}

			if (gameId === 'wordle') {
				const words = await repo.getWordleDictionary(options.lang);
				return { lang: options.lang, words };
			}

			const rows = await repo.getActiveItems(gameId, options.lang, {
				...(options.difficulty !== undefined ? { difficulty: options.difficulty } : {}),
				...(options.limit !== undefined ? { limit: options.limit } : {})
			});

			switch (gameId) {
				case 'cocktail-guesser': {
					const cocktails = payloadsOf(rows.filter((r) => r.itemType === 'cocktail'));
					const ingredients = rows.filter((r) => r.itemType === 'ingredient').map((r) => r.payload);
					return { cocktails, ingredients };
				}
				case 'sudoku':
				case 'chess-mover':
				case 'quartets': {
					const puzzles = payloadsOf(rows.filter((r) => r.itemType === 'puzzle'));
					return { puzzles };
				}
				case 'scale': {
					const spectra = payloadsOf(rows.filter((r) => r.itemType === 'spectrum'));
					return { spectra };
				}
				case 'survey':
				case 'daily-quiz': {
					const questions = payloadsOf(rows.filter((r) => r.itemType === 'question'));
					return { questions };
				}
				case 'trend-predictor': {
					const datasets = payloadsOf(rows.filter((r) => r.itemType === 'dataset'));
					return { datasets };
				}
				case 'vita-da-imperatore': {
					const cards = payloadsOf(rows.filter((r) => r.itemType === 'card'));
					const globalEvents = payloadsOf(rows.filter((r) => r.itemType === 'event'));
					return { cards, globalEvents };
				}
				case 'naughty-list-desk': {
					const configRow = rows.find((r) => r.itemType === 'config');
					const baseConfig = configRow ? configRow.payload : {};
					const gifts = rows.filter((r) => r.itemType === 'gift').map((r) => r.payload);
					const dayBriefings = rows
						.filter((r) => r.itemType === 'day_briefing')
						.map((r) => r.payload)
						.sort((a, b) => Number(a.day ?? 0) - Number(b.day ?? 0));
					return {
						...baseConfig,
						...(gifts.length > 0 ? { gifts } : {}),
						...(dayBriefings.length > 0 ? { dayBriefings } : {})
					};
				}
				case 'dice-of-destiny': {
					const configRow = rows.find((r) => r.itemType === 'config');
					const baseConfig = configRow ? configRow.payload : {};
					const skulls = rows.filter((r) => r.itemType === 'skull').map((r) => r.payload);
					return {
						...baseConfig,
						...(skulls.length > 0 ? { skulls } : {})
					};
				}
				case 'pac-maze': {
					const configRow = rows.find((r) => r.itemType === 'config');
					const baseConfig = configRow ? configRow.payload : {};
					const mazes = rows.filter((r) => r.itemType === 'maze').map((r) => r.payload);
					return {
						...baseConfig,
						...(mazes.length > 0 ? { mazes } : {})
					};
				}
				case 'tetromix': {
					const configRow = rows.find((r) => r.itemType === 'config');
					const baseConfig = configRow ? configRow.payload : {};
					const modes = rows.filter((r) => r.itemType === 'mode').map((r) => r.payload);
					return {
						...baseConfig,
						...(modes.length > 0 ? { modes } : {})
					};
				}
				default:
					return { items: payloadsOf(rows) };
			}
		},

		async getWordleDictionary(lang: 'it' | 'en', wordLength?: number) {
			const words = await repo.getWordleDictionary(lang, wordLength);
			return { lang, words };
		},

		async recordItemEvents(gameId: string, events: TrackItemEventInput[]): Promise<void> {
			const meta = getGameContentSchemaMeta(gameId);
			if (!meta) {
				throw new AppError(404, 'GAME_NOT_FOUND', `Gioco non trovato: ${gameId}`);
			}
			if (!meta.supportsItemAnalytics) {
				// Pure arcade / procedural games ignore item-level tracking silently
				return;
			}
			await repo.recordEvents(gameId, events);
		},

		async getAdminStats(gameId: string, query: AdminContentQuery) {
			const meta = getGameContentSchemaMeta(gameId);
			if (!meta) {
				throw new AppError(404, 'GAME_NOT_FOUND', `Gioco non trovato: ${gameId}`);
			}
			const stats = await repo.getAdminStats(gameId, query);
			return { meta, stats };
		},

		async importContentAppend(
			actor: AdminActorContext,
			gameId: string,
			rawPayload: unknown,
			defaultLang: 'it' | 'en' = 'it'
		): Promise<ImportAppendOutcome> {
			const parsed = parseGameContentImport(gameId, rawPayload, defaultLang);
			const outcome = await repo.importAppend(parsed.contentItems, parsed.wordleWords);

			await adminRepo.insertAuditLog({
				actorUserId: actor.userId,
				actorLabel: actor.email,
				action: 'game_content.import_append',
				targetType: 'game_content',
				targetId: gameId,
				metadata: {
					defaultLang,
					attemptedContent: parsed.contentItems.length,
					attemptedWordle: parsed.wordleWords.length,
					insertedCount: outcome.insertedCount,
					skippedDuplicates: outcome.skippedDuplicates
				}
			});

			return outcome;
		},

		async setItemActive(
			actor: AdminActorContext,
			id: string,
			isActive: boolean,
			gameId?: string
		): Promise<void> {
			const ok = await repo.setItemActive(id, isActive, gameId);
			if (!ok) {
				throw new AppError(404, 'CONTENT_ITEM_NOT_FOUND', 'Elemento non trovato');
			}
			await adminRepo.insertAuditLog({
				actorUserId: actor.userId,
				actorLabel: actor.email,
				action: 'game_content.toggle_active',
				targetType: 'game_content_item',
				targetId: id,
				metadata: { gameId: gameId ?? null, isActive }
			});
		},

		async deleteItem(actor: AdminActorContext, id: string, gameId?: string): Promise<void> {
			const ok = await repo.deleteItem(id, gameId);
			if (!ok) {
				throw new AppError(404, 'CONTENT_ITEM_NOT_FOUND', 'Elemento non trovato');
			}
			await adminRepo.insertAuditLog({
				actorUserId: actor.userId,
				actorLabel: actor.email,
				action: 'game_content.delete',
				targetType: 'game_content_item',
				targetId: id,
				metadata: { gameId: gameId ?? null }
			});
		}
	};
}

export const gameContentService = createGameContentService();
