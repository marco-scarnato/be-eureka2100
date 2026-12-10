import { describe, expect, it } from 'vitest';
import {
	GAME_REGISTRY,
	getGameConfig,
	getGameModeConfig,
	isValidScoreForMode,
	listGamesCatalog
} from '../src/config/games.js';

describe('game registry', () => {
	it('contains all 9 games from Eureka 2100!', () => {
		expect(GAME_REGISTRY).toHaveLength(9);
		const ids = listGamesCatalog().map((g) => g.gameId);
		expect(ids).toEqual([
			'cocktail-guesser',
			'wordle',
			'sudoku',
			'chess-mover',
			'vita-da-imperatore',
			'naughty-list-desk',
			'tetromix',
			'pac-maze',
			'dice-of-destiny'
		]);
	});

	it('resolves valid game modes and rejects unknown ones', () => {
		expect(getGameConfig('tetromix')?.title).toBe('Tetromix');
		expect(getGameConfig('unknown-game')).toBeUndefined();

		const quordle = getGameModeConfig('wordle', 'quordle');
		expect(quordle?.modeConfig.sortDirection).toBe('desc');
		expect(quordle?.modeConfig.metricUnit).toBe('points');

		expect(getGameModeConfig('vita-da-imperatore', 'story')?.modeConfig.label).toBe(
			'Storia (35 Round)'
		);
		expect(getGameModeConfig('vita-da-imperatore', 'normal')).toBeUndefined();
		expect(getGameModeConfig('pac-maze', 'arcade')).toBeDefined();
		expect(getGameModeConfig('pac-maze', 'turbo')).toBeUndefined();
		expect(getGameModeConfig('tetromix', 'marathon')).toBeDefined();
		expect(getGameModeConfig('tetromix', 'sprint40')).toBeUndefined();

		expect(getGameModeConfig('tetromix', 'non-existent')).toBeUndefined();
		expect(getGameModeConfig('unknown', 'easy')).toBeUndefined();
	});

	it('validates score bounds and integer vs seconds constraints', () => {
		const marathon = getGameModeConfig('tetromix', 'marathon')!.modeConfig;
		expect(isValidScoreForMode(marathon, 0)).toBe(true);
		expect(isValidScoreForMode(marathon, 12500)).toBe(true);
		expect(isValidScoreForMode(marathon, -1)).toBe(false);
		expect(isValidScoreForMode(marathon, 12.5)).toBe(false);
		expect(isValidScoreForMode(marathon, Number.NaN)).toBe(false);

		const syntheticSecondsMode = {
			mode: 'timed',
			label: 'Timed',
			metricUnit: 'seconds' as const,
			sortDirection: 'asc' as const,
			minScore: 1,
			maxScore: 86_400
		};
		expect(isValidScoreForMode(syntheticSecondsMode, 48)).toBe(true);
		expect(isValidScoreForMode(syntheticSecondsMode, 48.5)).toBe(true);
		expect(isValidScoreForMode(syntheticSecondsMode, 0)).toBe(false);
	});
});
