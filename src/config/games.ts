export type SortDirection = 'desc' | 'asc';
export type MetricUnit = 'points' | 'seconds';

export interface GameModeConfig {
	mode: string;
	label: string;
	metricUnit: MetricUnit;
	sortDirection: SortDirection;
	minScore: number;
	maxScore: number;
}

export interface GameConfig {
	gameId: string;
	title: string;
	category: string;
	isNew?: boolean;
	modes: readonly GameModeConfig[];
}

export const GAME_REGISTRY: readonly GameConfig[] = [
	{
		gameId: 'cocktail-guesser',
		title: 'Cocktail Guesser',
		category: 'trivia',
		modes: [
			{
				mode: 'easy',
				label: 'Semplice',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'medium',
				label: 'Media',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'hard',
				label: 'Alta',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'wordle',
		title: 'Wordle',
		category: 'parole',
		modes: [
			{
				mode: 'daily',
				label: 'Sfida del Giorno',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: '4',
				label: '4 lettere',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: '5',
				label: '5 lettere (Classica)',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: '6',
				label: '6 lettere',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: '7',
				label: '7 lettere',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: '8',
				label: '8 lettere',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'quordle',
				label: 'Griglia 4× (Quordle)',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'octordle',
				label: 'Griglia 8× (Octordle)',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'sedecordle',
				label: 'Griglia 16× (Sedecordle)',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'sudoku',
		title: 'Sudoku',
		category: 'logica',
		modes: [
			{
				mode: 'easy',
				label: 'Facile',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'medium',
				label: 'Medio',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'hard',
				label: 'Difficile',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'expert',
				label: 'Avanzato',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'chess-mover',
		title: 'Chess Mover',
		category: 'logica',
		modes: [
			{
				mode: 'all',
				label: 'Casuale',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'easy',
				label: 'Facile',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'medium',
				label: 'Medio',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'hard',
				label: 'Difficile',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'vita-da-imperatore',
		title: 'Vita da Imperatore',
		category: 'strategia',
		modes: [
			{
				mode: 'story',
				label: 'Storia (35 Round)',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 1_000_000
			}
		]
	},
	{
		gameId: 'naughty-list-desk',
		title: 'Naughty List Desk',
		category: 'strategia',
		modes: [
			{
				mode: 'standard',
				label: 'Campagna Standard',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 1_000_000
			},
			{
				mode: 'relaxed',
				label: 'Timer Rilassato',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 1_000_000
			}
		]
	},
	{
		gameId: 'tetromix',
		title: 'Tetromix',
		category: 'arcade',
		modes: [
			{
				mode: 'marathon',
				label: 'Maratona',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 10_000_000
			}
		]
	},
	{
		gameId: 'pac-maze',
		title: 'Pac-Maze',
		category: 'arcade',
		modes: [
			{
				mode: 'arcade',
				label: 'Arcade',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 10_000_000
			}
		]
	},
	{
		gameId: 'dice-of-destiny',
		title: 'Dice of Destiny',
		category: 'strategia',
		modes: [
			{
				mode: 'standard',
				label: 'Scalata 25 Round',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000_000
			}
		]
	},
	{
		gameId: 'quartets',
		title: 'Quartets',
		category: 'parole',
		modes: [
			{
				mode: 'daily',
				label: 'Sfida del Giorno',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'unlimited',
				label: 'Illimitata',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'scale',
		title: 'Scale',
		category: 'parole',
		modes: [
			{
				mode: 'daily',
				label: 'Sfida del Giorno',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'unlimited',
				label: 'Illimitata',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'survey',
		title: 'Survey',
		category: 'parole',
		modes: [
			{
				mode: 'daily',
				label: 'Sfida del Giorno',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'unlimited',
				label: 'Illimitata',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'trend-predictor',
		title: 'Trendline',
		category: 'trivia',
		isNew: true,
		modes: [
			{
				mode: 'daily',
				label: 'Sfida del Giorno',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			},
			{
				mode: 'unlimited',
				label: 'Illimitata',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	},
	{
		gameId: 'daily-quiz',
		title: 'Daily Quiz',
		category: 'trivia',
		isNew: true,
		modes: [
			{
				mode: 'daily',
				label: 'Sfida del Giorno',
				metricUnit: 'points',
				sortDirection: 'desc',
				minScore: 0,
				maxScore: 100_000
			}
		]
	}
] as const;

const GAME_INDEX = new Map<string, GameConfig>(GAME_REGISTRY.map((game) => [game.gameId, game]));

export function getGameConfig(gameId: string): GameConfig | undefined {
	return GAME_INDEX.get(gameId);
}

export function getGameModeConfig(
	gameId: string,
	mode: string
): { game: GameConfig; modeConfig: GameModeConfig } | undefined {
	const game = GAME_INDEX.get(gameId);
	if (!game) {
		return undefined;
	}
	const modeConfig = game.modes.find((entry) => entry.mode === mode);
	if (!modeConfig) {
		return undefined;
	}
	return { game, modeConfig };
}

export function isValidScoreForMode(modeConfig: GameModeConfig, score: number): boolean {
	if (!Number.isFinite(score)) {
		return false;
	}
	if (modeConfig.metricUnit === 'points' && !Number.isInteger(score)) {
		return false;
	}
	return score >= modeConfig.minScore && score <= modeConfig.maxScore;
}

export function listGamesCatalog(): Array<{
	gameId: string;
	title: string;
	category: string;
	isNew: boolean;
	modes: Array<{
		mode: string;
		label: string;
		metricUnit: MetricUnit;
		sortDirection: SortDirection;
	}>;
}> {
	return GAME_REGISTRY.map((game) => ({
		gameId: game.gameId,
		title: game.title,
		category: game.category,
		isNew: Boolean(game.isNew),
		modes: game.modes.map((m) => ({
			mode: m.mode,
			label: m.label,
			metricUnit: m.metricUnit,
			sortDirection: m.sortDirection
		}))
	}));
}
