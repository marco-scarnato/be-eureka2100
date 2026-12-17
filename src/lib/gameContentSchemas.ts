import { z } from 'zod';
import { AppError } from './errors.js';

export type ContentLang = 'it' | 'en' | 'all';

export interface NormalizedContentInsert {
	gameId: string;
	itemType: string;
	itemKey: string;
	lang: ContentLang;
	category: string | null;
	difficulty: string | null;
	payload: Record<string, unknown>;
}

export interface NormalizedWordleInsert {
	lang: 'it' | 'en';
	wordLength: number;
	word: string;
	isSolution: boolean;
}

export interface ParsedGameImport {
	contentItems: NormalizedContentInsert[];
	wordleWords: NormalizedWordleInsert[];
}

export interface GameContentSchemaMeta {
	gameId: string;
	title: string;
	supportsItemAnalytics: boolean;
	analyticsMetricLabel: string;
	analyticsMetricUnit: string;
	isLanguageSpecific: boolean;
	itemTypes: readonly string[];
	formatDescription: string;
	exampleJson: Record<string, unknown>;
	claudePromptTemplate: string;
}

const langSchema = z.enum(['it', 'en', 'all']);
const nonEmptyStr = z.string().trim().min(1);

function asArrayPayload(raw: unknown, keys: string[]): unknown[] | null {
	if (Array.isArray(raw)) {
		return raw;
	}
	if (raw && typeof raw === 'object') {
		const record = raw as Record<string, unknown>;
		for (const key of keys) {
			if (Array.isArray(record[key])) {
				return record[key] as unknown[];
			}
		}
		if (Array.isArray(record.items)) {
			return record.items as unknown[];
		}
	}
	return null;
}

function normalizeLang(value: unknown, fallback: ContentLang): ContentLang {
	const parsed = langSchema.safeParse(value);
	return parsed.success ? parsed.data : fallback;
}

// ---------- Per-game Zod Schemas ----------

const cocktailSchema = z.object({
	id: nonEmptyStr,
	name: nonEmptyStr,
	aliases: z.array(nonEmptyStr).default([]),
	difficulty: z.enum(['easy', 'medium', 'hard']),
	glass: nonEmptyStr,
	color: nonEmptyStr,
	originCountry: nonEmptyStr.optional(),
	year: nonEmptyStr.optional(),
	description: nonEmptyStr,
	ingredients: z
		.array(
			z.object({
				id: nonEmptyStr,
				amount: nonEmptyStr
			})
		)
		.min(1)
});

const ingredientSchema = z.object({
	id: nonEmptyStr,
	name: nonEmptyStr,
	category: nonEmptyStr,
	color: nonEmptyStr,
	icon: nonEmptyStr.optional()
});

const sudokuSchema = z.object({
	id: nonEmptyStr,
	difficulty: z.enum(['easy', 'medium', 'hard', 'expert']),
	clues: z.number().int().min(17).max(80),
	puzzle: z.string().regex(/^[0-9]{81}$/),
	solution: z.string().regex(/^[1-9]{81}$/)
});

const chessPuzzleSchema = z.object({
	id: nonEmptyStr,
	title: nonEmptyStr,
	difficulty: z.enum(['easy', 'medium', 'hard']),
	mateIn: z.number().int().min(1).max(6),
	sideToMove: z.enum(['w', 'b']),
	fen: nonEmptyStr,
	theme: nonEmptyStr,
	explanation: nonEmptyStr,
	solution: z
		.array(
			z.object({
				from: z.string().regex(/^[a-h][1-8]$/),
				to: z.string().regex(/^[a-h][1-8]$/),
				promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
				sanIt: nonEmptyStr.optional(),
				sanEn: nonEmptyStr.optional()
			})
		)
		.min(1)
});

const quartetsSchema = z.object({
	id: nonEmptyStr,
	title: nonEmptyStr,
	groups: z
		.array(
			z.object({
				difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
				category: nonEmptyStr,
				words: z.tuple([nonEmptyStr, nonEmptyStr, nonEmptyStr, nonEmptyStr])
			})
		)
		.length(4)
});

const scaleSpectrumSchema = z.object({
	id: nonEmptyStr,
	leftLabel: nonEmptyStr,
	rightLabel: nonEmptyStr,
	category: nonEmptyStr,
	items: z
		.array(
			z.object({
				name: nonEmptyStr,
				value: z.number().min(0).max(10),
				aliases: z.array(nonEmptyStr).default([]),
				note: nonEmptyStr
			})
		)
		.min(8)
});

const surveyQuestionSchema = z.object({
	id: nonEmptyStr,
	question: nonEmptyStr,
	category: nonEmptyStr,
	answers: z
		.array(
			z.object({
				id: nonEmptyStr,
				label: nonEmptyStr,
				percent: z.number().min(1).max(100),
				aliases: z.array(nonEmptyStr).default([])
			})
		)
		.min(4)
});

const trendDatasetSchema = z
	.object({
		id: nonEmptyStr,
		title: nonEmptyStr,
		subtitle: nonEmptyStr,
		category: nonEmptyStr,
		unit: nonEmptyStr,
		source: nonEmptyStr,
		sourceNote: nonEmptyStr,
		startYear: z.number().int(),
		splitYear: z.number().int(),
		endYear: z.number().int(),
		yMin: z.number(),
		yMax: z.number(),
		yStep: z.number().positive(),
		points: z
			.array(
				z.object({
					year: z.number().int(),
					value: z.number()
				})
			)
			.min(6)
	})
	.refine((d) => d.startYear < d.splitYear && d.splitYear < d.endYear, {
		message: 'startYear < splitYear < endYear obbligatorio'
	});

const dailyQuizSchema = z.object({
	id: nonEmptyStr,
	topic: nonEmptyStr,
	topicLabel: nonEmptyStr,
	question: nonEmptyStr,
	options: z.tuple([nonEmptyStr, nonEmptyStr, nonEmptyStr, nonEmptyStr]),
	correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
	explanation: nonEmptyStr
});

const imperatoreStatsSchema = z.object({
	ricchezza: z.number(),
	felicita: z.number(),
	salute: z.number(),
	pace: z.number()
});

const imperatoreCardSchema = z.object({
	id: nonEmptyStr,
	personaggio: nonEmptyStr,
	personaggiAlternativi: z.array(nonEmptyStr).default([]),
	ruolo: nonEmptyStr,
	testo: nonEmptyStr,
	accettaLabel: nonEmptyStr,
	rifiutaLabel: nonEmptyStr,
	accetta: imperatoreStatsSchema,
	rifiuta: imperatoreStatsSchema,
	tag: z.array(nonEmptyStr).default([]),
	peso: z.number().positive().default(1)
});

const imperatoreEventSchema = z.object({
	id: nonEmptyStr,
	titolo: nonEmptyStr,
	descrizione: nonEmptyStr,
	categoria: nonEmptyStr,
	effetti: imperatoreStatsSchema,
	peso: z.number().positive().default(1),
	roundMin: z.number().int().min(1).default(1)
});

const wordleImportItemSchema = z.union([
	z
		.string()
		.trim()
		.regex(/^[A-Za-zÀ-ÖØ-öø-ÿ]{4,8}$/),
	z.object({
		word: z
			.string()
			.trim()
			.regex(/^[A-Za-zÀ-ÖØ-öø-ÿ]{4,8}$/),
		isSolution: z.boolean().optional(),
		lang: z.enum(['it', 'en']).optional()
	})
]);

const skullSchema = z.object({
	id: nonEmptyStr,
	name: nonEmptyStr,
	family: nonEmptyStr,
	rarity: nonEmptyStr,
	description: nonEmptyStr,
	trigger: z.record(z.string(), z.unknown()),
	effect: z.record(z.string(), z.unknown()),
	maxStacks: z.number().int().min(1).optional()
});

const pacMazeSchema = z.object({
	id: nonEmptyStr,
	name: nonEmptyStr,
	rows: z.array(z.string().min(5)).min(5)
});

const naughtyGiftSchema = z.object({
	id: nonEmptyStr,
	name: nonEmptyStr,
	category: nonEmptyStr,
	expensive: z.boolean()
});

const tetromixModeSchema = z.object({
	id: nonEmptyStr,
	title: nonEmptyStr,
	badge: nonEmptyStr,
	description: nonEmptyStr,
	startLevel: z.number().int().min(1),
	targetLines: z.number().int().nullable(),
	scoreMultiplier: z.number().positive()
});

export const GAME_CONTENT_SCHEMA_METAS: readonly GameContentSchemaMeta[] = [
	{
		gameId: 'cocktail-guesser',
		title: 'Cocktail Guesser',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Tempo medio / round',
		analyticsMetricUnit: 'ms',
		isLanguageSpecific: true,
		itemTypes: ['cocktail', 'ingredient'],
		formatDescription:
			'Allega { "cocktails": [...] } e opzionalmente { "ingredients": [...] }. Gli ID degli ingredienti devono esistere in DB o essere inclusi nello stesso JSON.',
		exampleJson: {
			lang: 'it',
			cocktails: [
				{
					id: 'negroni-sbagliato',
					name: 'Negroni Sbagliato',
					aliases: ['sbagliato'],
					difficulty: 'easy',
					glass: 'rocks',
					color: '#D8432E',
					originCountry: 'Italia',
					year: '1972',
					description: 'Variante milanese nata al Bar Basso sostituendo il gin con spumante brut.',
					ingredients: [
						{ id: 'campari', amount: '30 ml' },
						{ id: 'sweet-vermouth', amount: '30 ml' },
						{ id: 'prosecco', amount: '30 ml' }
					]
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} nuovi cocktail in formato JSON compatibile con Eureka 2100 Cocktail Guesser (lingua: {{LANG}}). Rispetta esattamente questo schema: { "lang": "{{LANG}}", "cocktails": [ { "id": "slug-unico", "name": "Nome Cocktail", "aliases": ["alias"], "difficulty": "easy"|"medium"|"hard", "glass": "coupe"|"rocks"|"highball"|"martini"|"wine"|"flute"|"mug", "color": "#HEX", "originCountry": "...", "year": "...", "description": "...", "ingredients": [ { "id": "gin", "amount": "45 ml" } ] } ] }. Rispondi SOLO con JSON valido.'
	},
	{
		gameId: 'wordle',
		title: 'Wordle',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Tentativi medi',
		analyticsMetricUnit: 'tentativi',
		isLanguageSpecific: true,
		itemTypes: ['word'],
		formatDescription:
			'Allega { "lang": "it"|"en", "solutions": ["PAROLA", ...] } oppure { "words": ["PAROLA", ...] }. Le parole vengono normalizzate in maiuscolo (4–8 lettere) e aggiunte sia alle soluzioni sia alle parole ammesse.',
		exampleJson: {
			lang: 'it',
			solutions: ['STELLA', 'PIANO', 'MONTE', 'CORDA']
		},
		claudePromptTemplate:
			'Genera {{COUNT}} parole comuni reali di 4, 5, 6, 7 o 8 lettere (senza accenti o caratteri speciali) adatte come soluzioni per Wordle in lingua {{LANG}}. Restituisci SOLO JSON valido nel formato: { "lang": "{{LANG}}", "solutions": ["PAROLA1", "PAROLA2"] }.'
	},
	{
		gameId: 'sudoku',
		title: 'Sudoku',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Mosse medie',
		analyticsMetricUnit: 'mosse',
		isLanguageSpecific: false,
		itemTypes: ['puzzle'],
		formatDescription:
			'Allega { "puzzles": [ ... ] }. Ogni puzzle deve avere soluzione univoca: stringhe da 81 cifre (0 = cella vuota nel puzzle). Lingua salvata come "all" (universale).',
		exampleJson: {
			puzzles: [
				{
					id: 'easy-custom-01',
					difficulty: 'easy',
					clues: 38,
					puzzle:
						'530070000600195000098000060800060003400803001700020006060000280000419005000080079',
					solution:
						'534678912672195348198342567859761423426853791713924856961537284287419635345286179'
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} schemi di Sudoku 9x9 validi e risolvibili in modo univoco. Restituisci SOLO JSON valido nel formato: { "puzzles": [ { "id": "diff-numero", "difficulty": "easy"|"medium"|"hard"|"expert", "clues": 35, "puzzle": "81 cifre con 0 per vuoti", "solution": "81 cifre complete 1-9" } ] }.'
	},
	{
		gameId: 'chess-mover',
		title: 'Chess Mover',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Tentativi medi',
		analyticsMetricUnit: 'tentativi',
		isLanguageSpecific: true,
		itemTypes: ['puzzle'],
		formatDescription:
			'Allega { "lang": "it"|"en", "puzzles": [...] } con FEN valido, tema tattico, spiegazione e array solution (from, to, promotion?, sanIt?/sanEn?).',
		exampleJson: {
			lang: 'it',
			puzzles: [
				{
					id: 'cm-custom-01',
					title: 'Matto del Corridoio',
					difficulty: 'easy',
					mateIn: 1,
					sideToMove: 'w',
					fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
					theme: 'Debolezza sull’ultima traversa',
					explanation: 'La Torre bianca scende in d8 dando scacco matto.',
					solution: [{ from: 'd1', to: 'd8', sanIt: 'Td8#', sanEn: 'Rd8#' }]
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} puzzle scacchistici di matto in 1, 2 o 3 mosse con FEN verificata e soluzione forzata (lingua {{LANG}}). Formato SOLO JSON: { "lang": "{{LANG}}", "puzzles": [ { "id": "cm-new-01", "title": "...", "difficulty": "easy"|"medium"|"hard", "mateIn": 1, "sideToMove": "w"|"b", "fen": "...", "theme": "...", "explanation": "...", "solution": [ { "from": "d1", "to": "d8", "sanIt": "Td8#", "sanEn": "Rd8#" } ] } ] }.'
	},
	{
		gameId: 'quartets',
		title: 'Quartets',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Errori medi',
		analyticsMetricUnit: 'errori',
		isLanguageSpecific: true,
		itemTypes: ['puzzle'],
		formatDescription:
			'Allega { "lang": "it"|"en", "puzzles": [...] }. Ogni puzzle ha esattamente 4 gruppi con difficulty 1..4 e 4 parole ciascuno (16 parole distinte).',
		exampleJson: {
			lang: 'it',
			puzzles: [
				{
					id: 'q-custom-01',
					title: 'In Cucina',
					groups: [
						{
							difficulty: 1,
							category: 'Posate',
							words: ['FORCHETTA', 'COLTELLO', 'CUCCHIAIO', 'CUCCHIAINO']
						},
						{
							difficulty: 2,
							category: 'Erbe aromatiche',
							words: ['BASILICO', 'ROSMARINO', 'SALVIA', 'ORIGANO']
						},
						{
							difficulty: 3,
							category: 'Tipi di cottura',
							words: ['VAPORE', 'GRIGLIA', 'FORNO', 'BRASATO']
						},
						{
							difficulty: 4,
							category: 'Parole con "SALE"',
							words: ['GROSSO', 'FINO', 'MARINO', 'GEMMA']
						}
					]
				}
			]
		},
		claudePromptTemplate:
			'Crea {{COUNT}} puzzle in stile Connections/Quartets (lingua {{LANG}}), ciascuno con 4 categorie (difficulty 1=facile..4=difficile/giochi di parole) e 16 parole MAIUSCOLE senza sovrapposizioni ambigue. Rispondi SOLO con JSON: { "lang": "{{LANG}}", "puzzles": [ { "id": "q-new-01", "title": "...", "groups": [ { "difficulty": 1, "category": "...", "words": ["W1","W2","W3","W4"] }, ... ] } ] }.'
	},
	{
		gameId: 'scale',
		title: 'Scale',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Distanza media (0–10)',
		analyticsMetricUnit: 'scarto',
		isLanguageSpecific: true,
		itemTypes: ['spectrum'],
		formatDescription:
			'Allega { "lang": "it"|"en", "spectra": [...] }. Ogni spettro definisce leftLabel (0), rightLabel (10) e almeno 8 elementi con value 0..10, aliases e note.',
		exampleJson: {
			lang: 'it',
			spectra: [
				{
					id: 'velocita-animali',
					leftLabel: 'Lentissimo',
					rightLabel: 'Fulmineo',
					category: 'Natura',
					items: [
						{
							name: 'Bradipo',
							value: 0,
							aliases: ['lumaca'],
							note: 'Si muove a pochi metri al minuto.'
						},
						{ name: 'Tartaruga', value: 1, aliases: [], note: 'Passo lento ma costante.' },
						{ name: 'Riccio', value: 2, aliases: [], note: 'Piccoli scatti notturni.' },
						{
							name: 'Gatto domestico',
							value: 5,
							aliases: ['gatto'],
							note: 'Agile negli scatti brevi.'
						},
						{ name: 'Cavallo', value: 7, aliases: [], note: 'Galoppa oltre i 60 km/h.' },
						{ name: 'Ghepardo', value: 9, aliases: [], note: 'Il mammifero terrestre più veloce.' },
						{
							name: 'Falco pellegrino',
							value: 10,
							aliases: ['falco'],
							note: 'Oltre 300 km/h in picchiata!'
						},
						{
							name: 'Pinguino a terra',
							value: 2,
							aliases: ['pinguino'],
							note: 'Goffo sul ghiaccio.'
						}
					]
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} spettri di misura per il gioco Scale (lingua {{LANG}}) con estremi leftLabel/rightLabel chiari e 12-15 elementi ben distribuiti da 0 a 10. Rispondi SOLO con JSON: { "lang": "{{LANG}}", "spectra": [ { "id": "slug", "leftLabel": "...", "rightLabel": "...", "category": "...", "items": [ { "name": "...", "value": 0, "aliases": [], "note": "..." } ] } ] }.'
	},
	{
		gameId: 'survey',
		title: 'Survey',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Copertura media %',
		analyticsMetricUnit: '%',
		isLanguageSpecific: true,
		itemTypes: ['question'],
		formatDescription:
			'Allega { "lang": "it"|"en", "questions": [...] }. Ogni domanda ha almeno 4 risposte con id, label, percent (somma <= 100) e aliases.',
		exampleJson: {
			lang: 'it',
			questions: [
				{
					id: 'sv-custom-01',
					question: 'Nomina qualcosa che trovi sempre nel cassetto della cucina',
					category: 'Casa',
					answers: [
						{
							id: 'a1',
							label: 'Posate',
							percent: 38,
							aliases: ['forchette', 'coltelli', 'cucchiai']
						},
						{ id: 'a2', label: 'Tovaglioli', percent: 22, aliases: ['fazzoletti'] },
						{ id: 'a3', label: 'Cavatappi / Apribottiglie', percent: 16, aliases: ['cavatappi'] },
						{
							id: 'a4',
							label: 'Pellicola / Alluminio',
							percent: 12,
							aliases: ['pellicola', 'carta forno']
						}
					]
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} domande stile Family Feud / Survey (lingua {{LANG}}) con 5-6 risposte realistiche ordinate per percentuale decrescente e ricchi aliases. Solo JSON: { "lang": "{{LANG}}", "questions": [ { "id": "sv-new-01", "question": "...", "category": "...", "answers": [ { "id": "a1", "label": "...", "percent": 35, "aliases": ["..."] } ] } ] }.'
	},
	{
		gameId: 'trend-predictor',
		title: 'Trendline',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Precisione media %',
		analyticsMetricUnit: '%',
		isLanguageSpecific: true,
		itemTypes: ['dataset'],
		formatDescription:
			'Allega { "lang": "it"|"en", "datasets": [...] }. Serie basate su fonti ufficiali (ISTAT, Eurostat, Google Trends, OMS, IEA...) con startYear < splitYear < endYear e points annuali continui.',
		exampleJson: {
			lang: 'it',
			datasets: [
				{
					id: 'tr-custom-example',
					title: 'Quota energie rinnovabili in UE (%)',
					subtitle: 'Consumo finale lordo di energia da fonti rinnovabili',
					category: 'Ambiente & Energia',
					unit: '%',
					source: 'Eurostat SHARES (2010–2023)',
					sourceNote: 'Crescita costante grazie a eolico e solare dal 2010 al 2023.',
					startYear: 2010,
					splitYear: 2018,
					endYear: 2023,
					yMin: 10,
					yMax: 30,
					yStep: 0.5,
					points: [
						{ year: 2010, value: 14.4 },
						{ year: 2011, value: 14.5 },
						{ year: 2012, value: 16.0 },
						{ year: 2013, value: 16.7 },
						{ year: 2014, value: 17.4 },
						{ year: 2015, value: 17.8 },
						{ year: 2016, value: 18.0 },
						{ year: 2017, value: 18.5 },
						{ year: 2018, value: 19.1 },
						{ year: 2019, value: 19.9 },
						{ year: 2020, value: 22.1 },
						{ year: 2021, value: 21.9 },
						{ year: 2022, value: 23.0 },
						{ year: 2023, value: 24.5 }
					]
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} serie storiche reali basate su fonti ufficiali (ISTAT, Eurostat, OMS, World Bank, IEA, Google Trends) in lingua {{LANG}}. Varia lo splitYear (es. 2014, 2017, 2019) in modo che il giocatore debba stimare gli anni successivi fino a endYear. Solo JSON: { "lang": "{{LANG}}", "datasets": [ { "id": "tr-slug", "title": "...", "subtitle": "...", "category": "...", "unit": "...", "source": "...", "sourceNote": "...", "startYear": 2008, "splitYear": 2018, "endYear": 2024, "yMin": 0, "yMax": 100, "yStep": 1, "points": [ { "year": 2008, "value": 10 } ] } ] }.'
	},
	{
		gameId: 'daily-quiz',
		title: 'Daily Quiz',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Tempo rimasto medio',
		analyticsMetricUnit: 'sec',
		isLanguageSpecific: true,
		itemTypes: ['question'],
		formatDescription:
			'Allega { "lang": "it"|"en", "questions": [...] }. Topics principali: geografia/geography, storia/history, matematica/mathematics, scienza/science, cultura-pop/pop-culture, più argomenti extra.',
		exampleJson: {
			lang: 'it',
			questions: [
				{
					id: 'dq-custom-01',
					topic: 'scienza',
					topicLabel: 'Scienza',
					question: 'Qual è il metallo più abbondante nella crosta terrestre?',
					options: ['Ferro', 'Alluminio', 'Rame', 'Titanio'],
					correctIndex: 1,
					explanation: "L'alluminio costituisce circa l'8,2% della crosta terrestre."
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} domande di cultura generale a risposta multipla (4 opzioni, tempo 30s) in lingua {{LANG}} distribuite tra geografia, storia, matematica, scienza, cultura-pop e topic speciali. Solo JSON: { "lang": "{{LANG}}", "questions": [ { "id": "dq-new-01", "topic": "geografia", "topicLabel": "Geografia", "question": "...", "options": ["A","B","C","D"], "correctIndex": 0, "explanation": "..." } ] }.'
	},
	{
		gameId: 'vita-da-imperatore',
		title: 'Vita da Imperatore',
		supportsItemAnalytics: true,
		analyticsMetricLabel: 'Scelte tracciate',
		analyticsMetricUnit: 'turni',
		isLanguageSpecific: true,
		itemTypes: ['card', 'event'],
		formatDescription:
			'Allega { "lang": "it"|"en", "cards": [...] } e opzionalmente { "globalEvents": [...] } con impatti su ricchezza, felicita, salute, pace.',
		exampleJson: {
			lang: 'it',
			cards: [
				{
					id: 'carta_custom_01',
					personaggio: 'Architetto Orbitale',
					personaggiAlternativi: ['Ingegnere Capo'],
					ruolo: 'ricerca',
					testo: 'Propone di finanziare ascensori orbitali pubblici per abbattere i costi merci.',
					accettaLabel: 'Costruisci gli ascensori',
					rifiutaLabel: 'Rimanda al prossimo decennio',
					accetta: { ricchezza: -12, felicita: 10, salute: 2, pace: 4 },
					rifiuta: { ricchezza: 8, felicita: -6, salute: 0, pace: -2 },
					tag: ['scienza', 'spazio'],
					peso: 1
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} carte dilemma satirico-futuristiche per Vita da Imperatore (lingua {{LANG}}) con personaggio, ruolo, testo, scelte accetta/rifiuta e delta bilanciati (-15..+15) su ricchezza, felicita, salute, pace. Solo JSON: { "lang": "{{LANG}}", "cards": [ ... ] }.'
	},
	{
		gameId: 'naughty-list-desk',
		title: 'Naughty List Desk',
		supportsItemAnalytics: false,
		analyticsMetricLabel: 'Arcade / Procedurale',
		analyticsMetricUnit: '',
		isLanguageSpecific: true,
		itemTypes: ['gift', 'day_briefing'],
		formatDescription:
			'Gioco procedurale: permette di aggiungere nuovi regali ({ "gifts": [...] }) o briefing giornalieri ({ "dayBriefings": [...] }) nella lingua scelta. Statistiche per item non applicabili.',
		exampleJson: {
			lang: 'it',
			gifts: [
				{ id: 'telescopio', name: 'Telescopio tascabile', category: 'scienza', expensive: true }
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} nuovi regali per Naughty List Desk (lingua {{LANG}}) nel formato JSON: { "lang": "{{LANG}}", "gifts": [ { "id": "slug", "name": "Nome Regalo", "category": "giocattolo"|"libro"|"tecnologia"|"sport"|"musica", "expensive": false } ] }.'
	},
	{
		gameId: 'dice-of-destiny',
		title: 'Dice of Destiny',
		supportsItemAnalytics: false,
		analyticsMetricLabel: 'Arcade / Procedurale',
		analyticsMetricUnit: '',
		isLanguageSpecific: true,
		itemTypes: ['skull'],
		formatDescription:
			'Gioco roguelike procedurale: supporta append di nuovi Teschi/Reliquie ({ "skulls": [...] }). Statistiche per item non applicabili.',
		exampleJson: {
			lang: 'it',
			skulls: [
				{
					id: 'obsidian-fang',
					name: 'Zanna d’Ossidiana',
					family: 'mult',
					rarity: 'rare',
					description: '+4 Moltiplicatore sulle scale.',
					trigger: { kind: 'hand', handId: 'straight' },
					effect: { addMult: 4 },
					maxStacks: 2
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} nuovi Teschi bilanciati per Dice of Destiny (lingua {{LANG}}) nel formato JSON: { "lang": "{{LANG}}", "skulls": [ { "id": "slug", "name": "...", "family": "bones"|"mult"|"combo"|"luck", "rarity": "common"|"rare"|"epic", "description": "...", "trigger": { "kind": "always" }, "effect": { "addBones": 15 }, "maxStacks": 2 } ] }.'
	},
	{
		gameId: 'pac-maze',
		title: 'Pac-Maze',
		supportsItemAnalytics: false,
		analyticsMetricLabel: 'Arcade puro',
		analyticsMetricUnit: '',
		isLanguageSpecific: false,
		itemTypes: ['maze'],
		formatDescription:
			'Gioco arcade puro: puoi appendere nuovi labirinti ASCII ({ "mazes": [...] }). Statistiche per singolo item non tracciate.',
		exampleJson: {
			mazes: [
				{
					id: 'neon-arena',
					name: 'Arena Neon',
					rows: [
						'###########',
						'#o.......o#',
						'#.##.#.##.#',
						'#....P....#',
						'#.##.#.##.#',
						'#o.......o#',
						'###########'
					]
				}
			]
		},
		claudePromptTemplate:
			'Genera {{COUNT}} nuove mappe ASCII simmetriche per Pac-Maze (usa # muro, . puntino, o energizer, P start, G fantasmi). Solo JSON: { "mazes": [ { "id": "slug", "name": "...", "rows": [...] } ] }.'
	},
	{
		gameId: 'tetromix',
		title: 'Tetromix',
		supportsItemAnalytics: false,
		analyticsMetricLabel: 'Arcade puro',
		analyticsMetricUnit: '',
		isLanguageSpecific: false,
		itemTypes: ['mode'],
		formatDescription:
			'Gioco arcade puro: configurazione modalità ({ "modes": [...] }). Statistiche per singolo item non tracciate.',
		exampleJson: {
			modes: [
				{
					id: 'sprint',
					title: 'Sprint 40',
					badge: 'Veloce',
					description: 'Completa 40 righe il più velocemente possibile partendo dal livello 3.',
					startLevel: 3,
					targetLines: 40,
					scoreMultiplier: 1.25
				}
			]
		},
		claudePromptTemplate:
			'Genera 1 nuova modalità JSON per Tetromix: { "modes": [ { "id": "slug", "title": "...", "badge": "...", "description": "...", "startLevel": 2, "targetLines": null, "scoreMultiplier": 1.1 } ] }.'
	}
];

const SCHEMA_META_BY_GAME = new Map(GAME_CONTENT_SCHEMA_METAS.map((m) => [m.gameId, m]));

export function getGameContentSchemaMeta(gameId: string): GameContentSchemaMeta | undefined {
	return SCHEMA_META_BY_GAME.get(gameId);
}

function validateList<T>(rawItems: unknown[], schema: z.ZodType<T>, label: string): T[] {
	const parsedItems: T[] = [];
	for (let i = 0; i < rawItems.length; i++) {
		const res = schema.safeParse(rawItems[i]);
		if (!res.success) {
			const issue = res.error.issues[0];
			const path = issue?.path?.join('.') || 'root';
			throw new AppError(
				400,
				'VALIDATION_ERROR',
				`${label}[${i}] non valido (${path}): ${issue?.message ?? 'formato errato'}`
			);
		}
		parsedItems.push(res.data);
	}
	return parsedItems;
}

export function parseGameContentImport(
	gameId: string,
	rawPayload: unknown,
	defaultLang: 'it' | 'en' = 'it'
): ParsedGameImport {
	if (!rawPayload || (typeof rawPayload !== 'object' && !Array.isArray(rawPayload))) {
		throw new AppError(400, 'VALIDATION_ERROR', 'Il JSON deve essere un oggetto o un array');
	}

	const rootObj =
		!Array.isArray(rawPayload) && typeof rawPayload === 'object'
			? (rawPayload as Record<string, unknown>)
			: {};
	const resolvedDefaultLang = normalizeLang(rootObj.lang, defaultLang);

	const contentItems: NormalizedContentInsert[] = [];
	const wordleWords: NormalizedWordleInsert[] = [];

	switch (gameId) {
		case 'cocktail-guesser': {
			const cocktailsRaw = asArrayPayload(rawPayload, ['cocktails']);
			const ingredientsRaw = Array.isArray(rootObj.ingredients) ? rootObj.ingredients : [];
			if (!cocktailsRaw && ingredientsRaw.length === 0) {
				throw new AppError(
					400,
					'VALIDATION_ERROR',
					'Inserisci almeno un array "cocktails" o "ingredients"'
				);
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			if (ingredientsRaw.length > 0) {
				const parsed = validateList(ingredientsRaw, ingredientSchema, 'ingredients');
				for (const item of parsed) {
					contentItems.push({
						gameId,
						itemType: 'ingredient',
						itemKey: item.id,
						lang,
						category: item.category,
						difficulty: null,
						payload: item as unknown as Record<string, unknown>
					});
				}
			}
			if (cocktailsRaw) {
				const parsed = validateList(cocktailsRaw, cocktailSchema, 'cocktails');
				for (const item of parsed) {
					contentItems.push({
						gameId,
						itemType: 'cocktail',
						itemKey: item.id,
						lang,
						category: item.glass,
						difficulty: item.difficulty,
						payload: item as unknown as Record<string, unknown>
					});
				}
			}
			break;
		}

		case 'wordle': {
			const targetLang = resolvedDefaultLang === 'en' ? 'en' : 'it';
			const rawList = asArrayPayload(rawPayload, ['solutions', 'words']) ?? [];
			if (rawList.length === 0) {
				throw new AppError(
					400,
					'VALIDATION_ERROR',
					'Specifica "solutions": [...] oppure "words": [...]'
				);
			}
			const isSolutionsEnvelope = Array.isArray(rootObj.solutions) || Array.isArray(rawPayload);
			const parsed = validateList(rawList, wordleImportItemSchema, 'words');
			for (const entry of parsed) {
				const wordRaw = typeof entry === 'string' ? entry : entry.word;
				const normalized = wordRaw.trim().toUpperCase();
				const entryLang = typeof entry === 'string' ? targetLang : (entry.lang ?? targetLang);
				wordleWords.push({
					lang: entryLang,
					wordLength: normalized.length,
					word: normalized,
					isSolution: typeof entry === 'string' ? isSolutionsEnvelope : (entry.isSolution ?? true)
				});
			}
			break;
		}

		case 'sudoku': {
			const raw = asArrayPayload(rawPayload, ['puzzles']);
			if (!raw || raw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "puzzles": [...]');
			}
			const parsed = validateList(raw, sudokuSchema, 'puzzles');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'puzzle',
					itemKey: item.id,
					lang: 'all',
					category: `clues:${item.clues}`,
					difficulty: item.difficulty,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'chess-mover': {
			const raw = asArrayPayload(rawPayload, ['puzzles']);
			if (!raw || raw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "puzzles": [...]');
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			const parsed = validateList(raw, chessPuzzleSchema, 'puzzles');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'puzzle',
					itemKey: item.id,
					lang,
					category: `mate-in-${item.mateIn}`,
					difficulty: item.difficulty,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'quartets': {
			const raw = asArrayPayload(rawPayload, ['puzzles']);
			if (!raw || raw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "puzzles": [...]');
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			const parsed = validateList(raw, quartetsSchema, 'puzzles');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'puzzle',
					itemKey: item.id,
					lang,
					category: item.title,
					difficulty: null,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'scale': {
			const raw = asArrayPayload(rawPayload, ['spectra']);
			if (!raw || raw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "spectra": [...]');
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			const parsed = validateList(raw, scaleSpectrumSchema, 'spectra');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'spectrum',
					itemKey: item.id,
					lang,
					category: item.category,
					difficulty: null,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'survey': {
			const raw = asArrayPayload(rawPayload, ['questions']);
			if (!raw || raw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "questions": [...]');
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			const parsed = validateList(raw, surveyQuestionSchema, 'questions');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'question',
					itemKey: item.id,
					lang,
					category: item.category,
					difficulty: null,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'trend-predictor': {
			const raw = asArrayPayload(rawPayload, ['datasets']);
			if (!raw || raw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "datasets": [...]');
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			const parsed = validateList(raw, trendDatasetSchema, 'datasets');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'dataset',
					itemKey: item.id,
					lang,
					category: item.category,
					difficulty: null,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'daily-quiz': {
			const raw = asArrayPayload(rawPayload, ['questions']);
			if (!raw || raw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "questions": [...]');
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			const parsed = validateList(raw, dailyQuizSchema, 'questions');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'question',
					itemKey: item.id,
					lang,
					category: item.topic,
					difficulty: null,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'vita-da-imperatore': {
			const cardsRaw = asArrayPayload(rawPayload, ['cards']) ?? [];
			const eventsRaw = Array.isArray(rootObj.globalEvents) ? rootObj.globalEvents : [];
			if (cardsRaw.length === 0 && eventsRaw.length === 0) {
				throw new AppError(
					400,
					'VALIDATION_ERROR',
					'Specifica "cards": [...] o "globalEvents": [...]'
				);
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			if (cardsRaw.length > 0) {
				const parsedCards = validateList(cardsRaw, imperatoreCardSchema, 'cards');
				for (const card of parsedCards) {
					contentItems.push({
						gameId,
						itemType: 'card',
						itemKey: card.id,
						lang,
						category: card.ruolo,
						difficulty: null,
						payload: card as unknown as Record<string, unknown>
					});
				}
			}
			if (eventsRaw.length > 0) {
				const parsedEvents = validateList(eventsRaw, imperatoreEventSchema, 'globalEvents');
				for (const ev of parsedEvents) {
					contentItems.push({
						gameId,
						itemType: 'event',
						itemKey: ev.id,
						lang,
						category: ev.categoria,
						difficulty: null,
						payload: ev as unknown as Record<string, unknown>
					});
				}
			}
			break;
		}

		case 'naughty-list-desk': {
			const giftsRaw = Array.isArray(rootObj.gifts)
				? rootObj.gifts
				: Array.isArray(rawPayload)
					? rawPayload
					: [];
			const briefingsRaw = Array.isArray(rootObj.dayBriefings) ? rootObj.dayBriefings : [];
			if (giftsRaw.length === 0 && briefingsRaw.length === 0) {
				throw new AppError(
					400,
					'VALIDATION_ERROR',
					'Specifica "gifts": [...] o "dayBriefings": [...]'
				);
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			if (giftsRaw.length > 0) {
				const parsed = validateList(giftsRaw, naughtyGiftSchema, 'gifts');
				for (const g of parsed) {
					contentItems.push({
						gameId,
						itemType: 'gift',
						itemKey: g.id,
						lang,
						category: g.category,
						difficulty: g.expensive ? 'expensive' : 'standard',
						payload: g as unknown as Record<string, unknown>
					});
				}
			}
			for (const b of briefingsRaw) {
				if (b && typeof b === 'object' && 'day' in b) {
					const dayObj = b as Record<string, unknown>;
					contentItems.push({
						gameId,
						itemType: 'day_briefing',
						itemKey: `day-${String(dayObj.day)}`,
						lang,
						category: String(dayObj.ruleId ?? 'rule'),
						difficulty: null,
						payload: dayObj
					});
				}
			}
			break;
		}

		case 'dice-of-destiny': {
			const skullsRaw = asArrayPayload(rawPayload, ['skulls']);
			if (!skullsRaw || skullsRaw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "skulls": [...]');
			}
			const lang: ContentLang = resolvedDefaultLang === 'all' ? 'it' : resolvedDefaultLang;
			const parsed = validateList(skullsRaw, skullSchema, 'skulls');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'skull',
					itemKey: item.id,
					lang,
					category: item.family,
					difficulty: item.rarity,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'pac-maze': {
			const mazesRaw = asArrayPayload(rawPayload, ['mazes']);
			if (!mazesRaw || mazesRaw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "mazes": [...]');
			}
			const parsed = validateList(mazesRaw, pacMazeSchema, 'mazes');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'maze',
					itemKey: item.id,
					lang: 'all',
					category: 'arcade',
					difficulty: null,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		case 'tetromix': {
			const modesRaw = asArrayPayload(rawPayload, ['modes']);
			if (!modesRaw || modesRaw.length === 0) {
				throw new AppError(400, 'VALIDATION_ERROR', 'Specifica "modes": [...]');
			}
			const parsed = validateList(modesRaw, tetromixModeSchema, 'modes');
			for (const item of parsed) {
				contentItems.push({
					gameId,
					itemType: 'mode',
					itemKey: item.id,
					lang: 'all',
					category: 'arcade',
					difficulty: null,
					payload: item as unknown as Record<string, unknown>
				});
			}
			break;
		}

		default:
			throw new AppError(404, 'GAME_NOT_FOUND', `Gioco non supportato: ${gameId}`);
	}

	return { contentItems, wordleWords };
}
