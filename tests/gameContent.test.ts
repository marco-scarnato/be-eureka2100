import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/createApp.js';
import { GAME_REGISTRY } from '../src/config/games.js';
import {
	GAME_CONTENT_SCHEMA_METAS,
	getGameContentSchemaMeta,
	parseGameContentImport,
	type NormalizedContentInsert,
	type NormalizedWordleInsert
} from '../src/lib/gameContentSchemas.js';
import type { AdminRepository } from '../src/repositories/adminRepository.js';
import type {
	GameContentItemRecord,
	GameContentRepository,
	TrackItemEventInput
} from '../src/repositories/gameContentRepository.js';
import { createGameContentService } from '../src/services/gameContentService.js';

function createMemoryContentRepo(): {
	repo: GameContentRepository;
	recordedEvents: Array<{ gameId: string; events: TrackItemEventInput[] }>;
} {
	const items: GameContentItemRecord[] = [
		{
			id: 'item-1',
			gameId: 'daily-quiz',
			itemType: 'question',
			itemKey: 'dq-played-5',
			lang: 'it',
			category: 'scienza',
			difficulty: null,
			payload: {
				id: 'dq-played-5',
				topic: 'scienza',
				topicLabel: 'Scienza',
				question: 'Domanda giocata spesso?',
				options: ['A', 'B', 'C', 'D'],
				correctIndex: 0,
				explanation: 'Spiegazione.'
			},
			isActive: true,
			timesServed: 5,
			timesCompleted: 4,
			timesWon: 3,
			totalTurns: 40,
			totalScore: 400,
			extraStats: { turnHistogram: { '10': 4 } },
			createdAt: new Date('2026-12-01T00:00:00Z'),
			updatedAt: new Date('2026-12-01T00:00:00Z')
		},
		{
			id: 'item-2',
			gameId: 'daily-quiz',
			itemType: 'question',
			itemKey: 'dq-fresh-0',
			lang: 'it',
			category: 'geografia',
			difficulty: null,
			payload: {
				id: 'dq-fresh-0',
				topic: 'geografia',
				topicLabel: 'Geografia',
				question: 'Domanda nuova?',
				options: ['X', 'Y', 'Z', 'W'],
				correctIndex: 2,
				explanation: 'Spiegazione.'
			},
			isActive: true,
			timesServed: 0,
			timesCompleted: 0,
			timesWon: 0,
			totalTurns: 0,
			totalScore: 0,
			extraStats: {},
			createdAt: new Date('2026-12-02T00:00:00Z'),
			updatedAt: new Date('2026-12-02T00:00:00Z')
		}
	];

	const wordle = new Map<string, NormalizedWordleInsert & { timesServed: number }>([
		['it:5:STELLA', { lang: 'it', wordLength: 5, word: 'PIZZA', isSolution: true, timesServed: 3 }],
		['it:5:NUOVA', { lang: 'it', wordLength: 5, word: 'NUOVA', isSolution: true, timesServed: 0 }]
	]);

	const recordedEvents: Array<{ gameId: string; events: TrackItemEventInput[] }> = [];

	const repo: GameContentRepository = {
		async getActiveItems(gameId, lang) {
			return items
				.filter((i) => i.gameId === gameId && i.isActive && (i.lang === lang || i.lang === 'all'))
				.sort((a, b) => a.timesServed - b.timesServed);
		},
		async getWordleDictionary(lang, wordLength) {
			const out: Record<string, { solutions: string[]; allowed: string[] }> = {};
			const rows = [...wordle.values()]
				.filter((w) => w.lang === lang && (wordLength === undefined || w.wordLength === wordLength))
				.sort((a, b) => a.timesServed - b.timesServed);
			for (const r of rows) {
				const k = String(r.wordLength);
				if (!out[k]) out[k] = { solutions: [], allowed: [] };
				out[k].allowed.push(r.word);
				if (r.isSolution) out[k].solutions.push(r.word);
			}
			return out;
		},
		async pickLeastPlayedKeys(gameId, lang, count) {
			return items
				.filter((i) => i.gameId === gameId && i.isActive && (i.lang === lang || i.lang === 'all'))
				.sort((a, b) => a.timesServed - b.timesServed)
				.slice(0, count)
				.map((i) => i.itemKey);
		},
		async recordEvents(gameId, events) {
			recordedEvents.push({ gameId, events });
		},
		async importAppend(
			contentItems: NormalizedContentInsert[],
			wordleEntries: NormalizedWordleInsert[]
		) {
			let insertedCount = 0;
			const total = contentItems.length + wordleEntries.length;
			for (const c of contentItems) {
				const exists = items.some(
					(existing) =>
						existing.gameId === c.gameId &&
						existing.itemType === c.itemType &&
						existing.itemKey === c.itemKey &&
						existing.lang === c.lang
				);
				if (!exists) {
					insertedCount++;
					items.push({
						id: `item-${items.length + 1}`,
						...c,
						isActive: true,
						timesServed: 0,
						timesCompleted: 0,
						timesWon: 0,
						totalTurns: 0,
						totalScore: 0,
						extraStats: {},
						createdAt: new Date(),
						updatedAt: new Date()
					});
				}
			}
			for (const w of wordleEntries) {
				const key = `${w.lang}:${w.wordLength}:${w.word}`;
				if (!wordle.has(key)) {
					insertedCount++;
					wordle.set(key, { ...w, timesServed: 0 });
				}
			}
			return { insertedCount, skippedDuplicates: total - insertedCount };
		},
		async getAdminStats(gameId) {
			const filtered = items.filter((i) => i.gameId === gameId);
			return {
				summary: {
					totalItems: filtered.length,
					activeIt: filtered.filter((i) => i.lang === 'it' && i.isActive).length,
					activeEn: filtered.filter((i) => i.lang === 'en' && i.isActive).length,
					activeUniversal: filtered.filter((i) => i.lang === 'all' && i.isActive).length,
					totalServed: filtered.reduce((s, i) => s + i.timesServed, 0),
					totalCompleted: filtered.reduce((s, i) => s + i.timesCompleted, 0),
					winRatePct: 75,
					avgTurns: 10
				},
				pagination: {
					page: 1,
					pageSize: 25,
					total: filtered.length,
					totalPages: 1
				},
				items: filtered.map((i) => ({
					id: i.id,
					sourceTable: 'game_content_items',
					gameId: i.gameId,
					itemType: i.itemType,
					itemKey: i.itemKey,
					lang: i.lang,
					category: i.category,
					difficulty: i.difficulty,
					previewTitle: i.itemKey,
					isActive: i.isActive,
					timesServed: i.timesServed,
					timesCompleted: i.timesCompleted,
					timesWon: i.timesWon,
					winRatePct:
						i.timesCompleted > 0 ? Math.round((i.timesWon / i.timesCompleted) * 100) : null,
					avgTurns: i.timesCompleted > 0 ? i.totalTurns / i.timesCompleted : null,
					avgScore: i.timesCompleted > 0 ? i.totalScore / i.timesCompleted : null,
					turnHistogram: {},
					timeoutCount: 0,
					updatedAt: i.updatedAt.toISOString()
				}))
			};
		},
		async setItemActive(id, isActive) {
			const found = items.find((i) => i.id === id);
			if (!found) return false;
			found.isActive = isActive;
			return true;
		},
		async deleteItem(id) {
			const idx = items.findIndex((i) => i.id === id);
			if (idx === -1) return false;
			items.splice(idx, 1);
			return true;
		}
	};

	return { repo, recordedEvents };
}

const noopAdminRepo = {
	async insertAuditLog() {}
} as unknown as AdminRepository;

describe('gameContentSchemas & gameContentService', () => {
	it('parses Wordle solutions and rejects invalid Trendline year order', () => {
		const wordleParsed = parseGameContentImport('wordle', {
			lang: 'en',
			solutions: ['stone', 'brave']
		});
		expect(wordleParsed.wordleWords).toHaveLength(2);
		expect(wordleParsed.wordleWords[0]?.word).toBe('STONE');
		expect(wordleParsed.wordleWords[0]?.isSolution).toBe(true);

		expect(() =>
			parseGameContentImport('trend-predictor', {
				lang: 'it',
				datasets: [
					{
						id: 'bad-years',
						title: 'Bad',
						subtitle: 'Bad',
						category: 'Test',
						unit: '%',
						source: 'Test',
						sourceNote: 'Test',
						startYear: 2020,
						splitYear: 2015,
						endYear: 2024,
						yMin: 0,
						yMax: 100,
						yStep: 1,
						points: [
							{ year: 2020, value: 1 },
							{ year: 2021, value: 2 },
							{ year: 2022, value: 3 },
							{ year: 2023, value: 4 },
							{ year: 2024, value: 5 },
							{ year: 2025, value: 6 }
						]
					}
				]
			})
		).toThrow();
	});

	it('covers every registered game in GAME_REGISTRY with complete schema metadata', () => {
		for (const game of GAME_REGISTRY) {
			const meta = getGameContentSchemaMeta(game.gameId);
			expect(meta, `Missing content schema metadata for ${game.gameId}`).toBeDefined();
		}
		expect(GAME_CONTENT_SCHEMA_METAS.length).toBe(GAME_REGISTRY.length);
		expect(getGameContentSchemaMeta('tetromix')?.supportsItemAnalytics).toBe(false);
		expect(getGameContentSchemaMeta('wordle')?.supportsItemAnalytics).toBe(true);
	});

	it('orders playable items strictly least-played first (timesServed ASC)', async () => {
		const { repo } = createMemoryContentRepo();
		const service = createGameContentService({ repo, adminRepo: noopAdminRepo });

		const data = await service.getPlayableData('daily-quiz', { lang: 'it' });
		const questions = data.questions as Array<{ id: string }>;
		expect(questions[0]?.id).toBe('dq-fresh-0');
		expect(questions[1]?.id).toBe('dq-played-5');
	});

	it('validates append imports and deduplicates without overwriting existing items', async () => {
		const { repo } = createMemoryContentRepo();
		const service = createGameContentService({ repo, adminRepo: noopAdminRepo });

		const actor = {
			kind: 'user' as const,
			userId: 'admin-1',
			email: 'admin@eureka2100.it',
			role: 'super_admin' as const
		};
		const first = await service.importContentAppend(actor, 'daily-quiz', {
			lang: 'it',
			questions: [
				{
					id: 'dq-fresh-0',
					topic: 'geografia',
					topicLabel: 'Geografia',
					question: 'Duplicata',
					options: ['1', '2', '3', '4'],
					correctIndex: 0,
					explanation: 'Dup'
				},
				{
					id: 'dq-new-append',
					topic: 'storia',
					topicLabel: 'Storia',
					question: 'Nuova domanda?',
					options: ['1', '2', '3', '4'],
					correctIndex: 1,
					explanation: 'Spiegazione storia.'
				}
			]
		});

		expect(first.insertedCount).toBe(1);
		expect(first.skippedDuplicates).toBe(1);
	});

	it('skips item telemetry on pure arcade games but forwards telemetry on eligible games', async () => {
		const { repo, recordedEvents } = createMemoryContentRepo();
		const service = createGameContentService({ repo, adminRepo: noopAdminRepo });

		await service.recordItemEvents('tetromix', [{ itemKey: 'marathon', event: 'served' }]);
		expect(recordedEvents).toHaveLength(0);

		await service.recordItemEvents('daily-quiz', [
			{ itemKey: 'dq-fresh-0', lang: 'it', event: 'completed', won: true, turns: 18 }
		]);
		expect(recordedEvents).toHaveLength(1);
	});

	it('serves public & admin game-content routes via Hono app', async () => {
		const { repo } = createMemoryContentRepo();
		const service = createGameContentService({ repo, adminRepo: noopAdminRepo });
		const app = createApp({
			corsOrigins: ['http://localhost:5173'],
			isGoogleOAuthConfigured: false,
			adminApiKey: 'test-admin-key',
			gameContentService: service
		});

		const publicRes = await app.request('/api/v1/game-data/daily-quiz?lang=it');
		expect(publicRes.status).toBe(200);
		const publicBody = (await publicRes.json()) as { questions: Array<{ id: string }> };
		expect(publicBody.questions).toHaveLength(2);

		const schemasRes = await app.request('/api/v1/admin/game-content/schemas', {
			headers: { 'x-admin-api-key': 'test-admin-key' }
		});
		expect(schemasRes.status).toBe(200);

		const invalidImportRes = await app.request('/api/v1/admin/game-content/quartets/import', {
			method: 'POST',
			headers: {
				'x-admin-api-key': 'test-admin-key',
				'content-type': 'application/json'
			},
			body: JSON.stringify({ lang: 'it', puzzles: [{ id: 'bad' }] })
		});
		expect(invalidImportRes.status).toBe(400);
	});

	it('validates Cocktail Guesser seed data (IT/EN) and migration 0007 integrity', () => {
		const seedRoot = path.resolve(import.meta.dirname, '../seed-data');
		const drizzleRoot = path.resolve(import.meta.dirname, '../drizzle');

		const readSeed = <T>(lang: 'it' | 'en', file: string): T =>
			JSON.parse(fs.readFileSync(path.join(seedRoot, lang, file), 'utf8')) as T;

		type SeedCocktail = {
			id: string;
			ingredients: Array<{ id: string; amount: string }>;
		};
		type SeedIngredient = { id: string; category: string };

		const itCocktails = readSeed<{ cocktails: SeedCocktail[] }>('it', 'cocktails.json');
		const enCocktails = readSeed<{ cocktails: SeedCocktail[] }>('en', 'cocktails.json');
		const itIngredients = readSeed<{ ingredients: SeedIngredient[] }>('it', 'ingredients.json');
		const enIngredients = readSeed<{ ingredients: SeedIngredient[] }>('en', 'ingredients.json');

		expect(itCocktails.cocktails).toHaveLength(100);
		expect(enCocktails.cocktails).toHaveLength(100);
		expect(itIngredients.ingredients).toHaveLength(97);
		expect(enIngredients.ingredients).toHaveLength(97);

		// Parse-validate with the backend import schema
		expect(
			parseGameContentImport('cocktail-guesser', {
				lang: 'it',
				cocktails: itCocktails.cocktails,
				ingredients: itIngredients.ingredients
			}).contentItems
		).toHaveLength(197);
		expect(
			parseGameContentImport('cocktail-guesser', {
				lang: 'en',
				cocktails: enCocktails.cocktails,
				ingredients: enIngredients.ingredients
			}).contentItems
		).toHaveLength(197);

		// Zero duplicates & identical ID sets across IT and EN
		const itCkIds = new Set(itCocktails.cocktails.map((c) => c.id));
		const enCkIds = new Set(enCocktails.cocktails.map((c) => c.id));
		const itIngIds = new Set(itIngredients.ingredients.map((i) => i.id));
		const enIngIds = new Set(enIngredients.ingredients.map((i) => i.id));

		expect(itCkIds.size).toBe(itCocktails.cocktails.length);
		expect(enCkIds.size).toBe(enCocktails.cocktails.length);
		expect(itIngIds.size).toBe(itIngredients.ingredients.length);
		expect(enIngIds.size).toBe(enIngredients.ingredients.length);
		expect([...itCkIds].sort()).toEqual([...enCkIds].sort());
		expect([...itIngIds].sort()).toEqual([...enIngIds].sort());

		// Every cocktail ingredient reference must exist
		for (const c of itCocktails.cocktails) {
			for (const ing of c.ingredients) {
				expect(itIngIds.has(ing.id), `Missing IT ingredient ${ing.id} in ${c.id}`).toBe(true);
			}
		}
		for (const c of enCocktails.cocktails) {
			for (const ing of c.ingredients) {
				expect(enIngIds.has(ing.id), `Missing EN ingredient ${ing.id} in ${c.id}`).toBe(true);
			}
		}

		// Verify custom Drizzle migration registration & contents
		const journal = JSON.parse(
			fs.readFileSync(path.join(drizzleRoot, 'meta/_journal.json'), 'utf8')
		) as { entries: Array<{ tag: string }> };
		expect(journal.entries.some((e) => e.tag === '0007_add_cocktails_it_en')).toBe(true);

		const migrationSql = fs.readFileSync(
			path.join(drizzleRoot, '0007_add_cocktails_it_en.sql'),
			'utf8'
		);
		expect(migrationSql).toContain(
			'ON CONFLICT ("game_id", "item_type", "item_key", "lang") DO NOTHING;'
		);

		const newCocktailIds = [
			'alabama-slammer',
			'alexander',
			'b52',
			'bacardi',
			'b-and-b',
			'between-the-sheets',
			'blue-lagoon',
			'boomerang',
			'bomba-blu',
			'bronx',
			'caipiroska',
			'caipirissima',
			'caruso',
			'cocktail-champagne',
			'cocomacoque',
			'cuban-special',
			'cucaracha',
			'dreamy-monkey',
			'gin-fizz',
			'godfather',
			'godmother',
			'grasshopper',
			'grey-hound',
			'highball-bourbon',
			'irish-coffee',
			'jungle-juice',
			'lampada-di-aladino',
			'la-bomba',
			'kamikaze',
			'mary-pickford',
			'orgasmo',
			'orgasmo-cremoso',
			'orgasmico',
			'pantera-rosa',
			'paradise',
			'rusty-nail',
			'screwdriver',
			'stinger',
			'tequila-bum-bum',
			'tom-collins',
			'torquoise-blue',
			'velvet-hammer',
			'white-lady',
			'batman',
			'flamingo',
			'florida',
			'innocent-passion',
			'san-francisco',
			'sky-wasser',
			'virgin-sunrise',
			'yellow-jacket',
			'marocchino'
		];
		for (const id of newCocktailIds) {
			expect(migrationSql, `Migration missing cocktail ${id}`).toContain(
				`('cocktail-guesser', 'cocktail', '${id}', 'it'`
			);
			expect(migrationSql, `Migration missing cocktail ${id} (en)`).toContain(
				`('cocktail-guesser', 'cocktail', '${id}', 'en'`
			);
		}
	});
});
