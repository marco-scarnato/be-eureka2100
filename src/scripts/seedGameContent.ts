import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { resolveDirectDatabaseUrl } from '../config/env.js';
import { gameContentItems, wordleWords } from '../db/schema.js';
import type { NormalizedContentInsert, NormalizedWordleInsert } from '../lib/gameContentSchemas.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_ROOT = path.resolve(__dirname, '../../seed-data');

function readJson<T>(lang: 'it' | 'en', filename: string): T {
	const filePath = path.join(SEED_ROOT, lang, filename);
	return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function collectSeedRows(): {
	contentItems: NormalizedContentInsert[];
	wordleWordsList: NormalizedWordleInsert[];
} {
	const contentItems: NormalizedContentInsert[] = [];
	const wordleWordsList: NormalizedWordleInsert[] = [];

	// --- 1. Universal language-neutral datasets ('all') ---
	const sudokuData = readJson<{ puzzles: Array<Record<string, unknown>> }>(
		'it',
		'sudoku-puzzles.json'
	);
	for (const p of sudokuData.puzzles) {
		contentItems.push({
			gameId: 'sudoku',
			itemType: 'puzzle',
			itemKey: String(p.id),
			lang: 'all',
			category: `clues:${String(p.clues)}`,
			difficulty: String(p.difficulty ?? ''),
			payload: p
		});
	}

	const pacMazeData = readJson<{
		modes: Array<Record<string, unknown>>;
		mazes: Array<Record<string, unknown>>;
	}>('it', 'pac-maze-maps.json');
	contentItems.push({
		gameId: 'pac-maze',
		itemType: 'config',
		itemKey: 'core-config',
		lang: 'all',
		category: 'arcade',
		difficulty: null,
		payload: { modes: pacMazeData.modes }
	});
	for (const m of pacMazeData.mazes) {
		contentItems.push({
			gameId: 'pac-maze',
			itemType: 'maze',
			itemKey: String(m.id),
			lang: 'all',
			category: 'arcade',
			difficulty: null,
			payload: m
		});
	}

	const tetromixData = readJson<{
		modes: Array<Record<string, unknown>>;
		gravityMsByLevel: number[];
	}>('it', 'tetromix-config.json');
	contentItems.push({
		gameId: 'tetromix',
		itemType: 'config',
		itemKey: 'core-config',
		lang: 'all',
		category: 'arcade',
		difficulty: null,
		payload: { gravityMsByLevel: tetromixData.gravityMsByLevel }
	});
	for (const mode of tetromixData.modes) {
		contentItems.push({
			gameId: 'tetromix',
			itemType: 'mode',
			itemKey: String(mode.id),
			lang: 'all',
			category: 'arcade',
			difficulty: null,
			payload: mode
		});
	}

	// --- 2. Bilingual datasets ('it' and 'en') ---
	for (const lang of ['it', 'en'] as const) {
		const ingredientsData = readJson<{ ingredients: Array<Record<string, unknown>> }>(
			lang,
			'ingredients.json'
		);
		for (const ing of ingredientsData.ingredients) {
			contentItems.push({
				gameId: 'cocktail-guesser',
				itemType: 'ingredient',
				itemKey: String(ing.id),
				lang,
				category: String(ing.category ?? ''),
				difficulty: null,
				payload: ing
			});
		}

		const cocktailsData = readJson<{ cocktails: Array<Record<string, unknown>> }>(
			lang,
			'cocktails.json'
		);
		for (const c of cocktailsData.cocktails) {
			contentItems.push({
				gameId: 'cocktail-guesser',
				itemType: 'cocktail',
				itemKey: String(c.id),
				lang,
				category: String(c.glass ?? ''),
				difficulty: String(c.difficulty ?? ''),
				payload: c
			});
		}

		const chessData = readJson<{ puzzles: Array<Record<string, unknown>> }>(
			lang,
			'chess-puzzles.json'
		);
		for (const p of chessData.puzzles) {
			contentItems.push({
				gameId: 'chess-mover',
				itemType: 'puzzle',
				itemKey: String(p.id),
				lang,
				category: `mate-in-${String(p.mateIn)}`,
				difficulty: String(p.difficulty ?? ''),
				payload: p
			});
		}

		const quartetsData = readJson<{ puzzles: Array<Record<string, unknown>> }>(
			lang,
			'quartets-puzzles.json'
		);
		for (const p of quartetsData.puzzles) {
			contentItems.push({
				gameId: 'quartets',
				itemType: 'puzzle',
				itemKey: String(p.id),
				lang,
				category: String(p.title ?? ''),
				difficulty: null,
				payload: p
			});
		}

		const scaleData = readJson<{ spectra: Array<Record<string, unknown>> }>(
			lang,
			'scale-spectra.json'
		);
		for (const s of scaleData.spectra) {
			contentItems.push({
				gameId: 'scale',
				itemType: 'spectrum',
				itemKey: String(s.id),
				lang,
				category: String(s.category ?? ''),
				difficulty: null,
				payload: s
			});
		}

		const surveyData = readJson<{ questions: Array<Record<string, unknown>> }>(
			lang,
			'survey-questions.json'
		);
		for (const q of surveyData.questions) {
			contentItems.push({
				gameId: 'survey',
				itemType: 'question',
				itemKey: String(q.id),
				lang,
				category: String(q.category ?? ''),
				difficulty: null,
				payload: q
			});
		}

		const trendData = readJson<{ datasets: Array<Record<string, unknown>> }>(
			lang,
			'trend-datasets.json'
		);
		for (const d of trendData.datasets) {
			contentItems.push({
				gameId: 'trend-predictor',
				itemType: 'dataset',
				itemKey: String(d.id),
				lang,
				category: String(d.category ?? ''),
				difficulty: null,
				payload: d
			});
		}

		const quizData = readJson<{ questions: Array<Record<string, unknown>> }>(
			lang,
			'daily-quiz-questions.json'
		);
		for (const q of quizData.questions) {
			contentItems.push({
				gameId: 'daily-quiz',
				itemType: 'question',
				itemKey: String(q.id),
				lang,
				category: String(q.topic ?? ''),
				difficulty: null,
				payload: q
			});
		}

		const impData = readJson<{
			cards: Array<Record<string, unknown>>;
			globalEvents: Array<Record<string, unknown>>;
		}>(lang, 'imperatore-cards.json');
		for (const card of impData.cards) {
			contentItems.push({
				gameId: 'vita-da-imperatore',
				itemType: 'card',
				itemKey: String(card.id),
				lang,
				category: String(card.ruolo ?? ''),
				difficulty: null,
				payload: card
			});
		}
		for (const ev of impData.globalEvents) {
			contentItems.push({
				gameId: 'vita-da-imperatore',
				itemType: 'event',
				itemKey: String(ev.id),
				lang,
				category: String(ev.categoria ?? ''),
				difficulty: null,
				payload: ev
			});
		}

		const diceData = readJson<{
			maxRounds: number;
			baseRerollsPerRound: number;
			baseDraftRerollsPerRound: number;
			hands: Array<Record<string, unknown>>;
			rounds: Array<Record<string, unknown>>;
			skulls: Array<Record<string, unknown>>;
		}>(lang, 'dice-of-destiny-data.json');
		contentItems.push({
			gameId: 'dice-of-destiny',
			itemType: 'config',
			itemKey: 'core-config',
			lang,
			category: 'roguelike',
			difficulty: null,
			payload: {
				maxRounds: diceData.maxRounds,
				baseRerollsPerRound: diceData.baseRerollsPerRound,
				baseDraftRerollsPerRound: diceData.baseDraftRerollsPerRound,
				hands: diceData.hands,
				rounds: diceData.rounds
			}
		});
		for (const skull of diceData.skulls) {
			contentItems.push({
				gameId: 'dice-of-destiny',
				itemType: 'skull',
				itemKey: String(skull.id),
				lang,
				category: String(skull.family ?? ''),
				difficulty: String(skull.rarity ?? ''),
				payload: skull
			});
		}

		const naughtyData = readJson<{
			firstNames: unknown[];
			lastNames: unknown[];
			routeCities: unknown[];
			offRouteCities: unknown[];
			gifts: Array<Record<string, unknown>>;
			letterTemplates: Record<string, unknown>;
			behaviorNotes: Record<string, unknown>;
			clarificationReplies: Record<string, unknown>;
			dayBriefings: Array<Record<string, unknown>>;
		}>(lang, 'naughty-list-data.json');
		contentItems.push({
			gameId: 'naughty-list-desk',
			itemType: 'config',
			itemKey: 'core-config',
			lang,
			category: 'simulation',
			difficulty: null,
			payload: {
				firstNames: naughtyData.firstNames,
				lastNames: naughtyData.lastNames,
				routeCities: naughtyData.routeCities,
				offRouteCities: naughtyData.offRouteCities,
				letterTemplates: naughtyData.letterTemplates,
				behaviorNotes: naughtyData.behaviorNotes,
				clarificationReplies: naughtyData.clarificationReplies
			}
		});
		for (const gift of naughtyData.gifts) {
			contentItems.push({
				gameId: 'naughty-list-desk',
				itemType: 'gift',
				itemKey: String(gift.id),
				lang,
				category: String(gift.category ?? ''),
				difficulty: gift.expensive ? 'expensive' : 'standard',
				payload: gift
			});
		}
		for (const brief of naughtyData.dayBriefings) {
			contentItems.push({
				gameId: 'naughty-list-desk',
				itemType: 'day_briefing',
				itemKey: `day-${String(brief.day)}`,
				lang,
				category: String(brief.ruleId ?? ''),
				difficulty: null,
				payload: brief
			});
		}

		const wordleData = readJson<{
			words: Record<string, { solutions: string[]; allowed: string[] }>;
		}>(lang, 'wordle-words.json');
		for (const [lenKey, bucket] of Object.entries(wordleData.words)) {
			const wordLength = Number.parseInt(lenKey, 10);
			if (!Number.isInteger(wordLength) || wordLength < 4 || wordLength > 8) continue;

			const wordMap = new Map<string, boolean>();
			for (const w of bucket.allowed ?? []) {
				const clean = w.trim().toUpperCase();
				if (clean.length === wordLength) {
					wordMap.set(clean, false);
				}
			}
			for (const s of bucket.solutions ?? []) {
				const clean = s.trim().toUpperCase();
				if (clean.length === wordLength) {
					wordMap.set(clean, true);
				}
			}
			for (const [word, isSolution] of wordMap.entries()) {
				wordleWordsList.push({
					lang,
					wordLength,
					word,
					isSolution
				});
			}
		}
	}

	return { contentItems, wordleWordsList };
}

async function main(): Promise<void> {
	const { contentItems, wordleWordsList } = collectSeedRows();
	console.log(
		`[seed-content] Prepared ${contentItems.length} game_content_items and ${wordleWordsList.length} wordle_words (IT+EN).`
	);

	const pool = new Pool({ connectionString: resolveDirectDatabaseUrl() });
	const db = drizzle(pool);

	try {
		let insertedContent = 0;
		const contentChunkSize = 250;
		for (let i = 0; i < contentItems.length; i += contentChunkSize) {
			const chunk = contentItems.slice(i, i + contentChunkSize);
			const res = await db
				.insert(gameContentItems)
				.values(chunk)
				.onConflictDoNothing()
				.returning({ id: gameContentItems.id });
			insertedContent += res.length;
		}

		let insertedWords = 0;
		const wordChunkSize = 1500;
		for (let i = 0; i < wordleWordsList.length; i += wordChunkSize) {
			const chunk = wordleWordsList.slice(i, i + wordChunkSize);
			const res = await db
				.insert(wordleWords)
				.values(chunk)
				.onConflictDoNothing()
				.returning({ id: wordleWords.id });
			insertedWords += res.length;
		}

		console.log(
			`[seed-content] Done! Inserted ${insertedContent} content items (${contentItems.length - insertedContent} skipped) and ${insertedWords} wordle words (${wordleWordsList.length - insertedWords} skipped).`
		);
	} finally {
		await pool.end();
	}
}

void main().catch((err) => {
	console.error('[seed-content] Failed:', err);
	process.exit(1);
});
