import { describe, expect, it } from 'vitest';
import { getGameModeConfig } from '../src/config/games.js';
import { SEED_ACHIEVEMENTS, SEED_AVATARS } from '../src/config/gamificationSeed.js';
import {
	advanceStreak,
	computeEffectiveStreak,
	computePlayerRank,
	evaluateAchievementRule,
	getPreviousDateKey,
	hasCompletedAllDailies,
	type UserGamificationEvaluationContext
} from '../src/lib/gamificationRules.js';

function baseCtx(
	overrides: Partial<UserGamificationEvaluationContext> = {}
): UserGamificationEvaluationContext {
	return {
		anyGameCurrentStreak: 0,
		anyGameBestStreak: 0,
		allDailiesCurrentStreak: 0,
		allDailiesBestStreak: 0,
		totalActiveDays: 0,
		totalDailySweeps: 0,
		totalMatchesCompleted: 0,
		distinctGamesPlayed: new Set(),
		leaderboardEntries: [],
		...overrides
	};
}

describe('gamificationRules pure functions', () => {
	it('computes previous calendar date safely across month, year, and DST boundaries', () => {
		expect(getPreviousDateKey('2026-03-30')).toBe('2026-03-29'); // CET -> CEST
		expect(getPreviousDateKey('2026-10-26')).toBe('2026-10-25'); // CEST -> CET
		expect(getPreviousDateKey('2026-01-01')).toBe('2025-12-31');
		expect(getPreviousDateKey('2024-03-01')).toBe('2024-02-29');
	});

	it('decays stale streaks to 0 without cron jobs', () => {
		expect(computeEffectiveStreak(5, '2026-12-28', '2026-12-28')).toBe(5);
		expect(computeEffectiveStreak(5, '2026-12-27', '2026-12-28')).toBe(5);
		expect(computeEffectiveStreak(5, '2026-12-26', '2026-12-28')).toBe(0);
		expect(computeEffectiveStreak(5, null, '2026-12-28')).toBe(0);
	});

	it('advances streaks idempotently on same day, increments on consecutive day, and resets on gap', () => {
		expect(advanceStreak(0, 0, null, '2026-12-28')).toEqual({
			current: 1,
			best: 1,
			lastDateKey: '2026-12-28'
		});
		expect(advanceStreak(3, 7, '2026-12-28', '2026-12-28')).toEqual({
			current: 3,
			best: 7,
			lastDateKey: '2026-12-28'
		});
		expect(advanceStreak(3, 3, '2026-12-27', '2026-12-28')).toEqual({
			current: 4,
			best: 4,
			lastDateKey: '2026-12-28'
		});
		expect(advanceStreak(5, 12, '2026-12-20', '2026-12-28')).toEqual({
			current: 1,
			best: 12,
			lastDateKey: '2026-12-28'
		});
	});

	it('detects completion of all daily games', () => {
		expect(
			hasCompletedAllDailies(['wordle', 'quartets', 'scale', 'survey', 'trend-predictor'])
		).toBe(false);
		expect(
			hasCompletedAllDailies([
				'wordle',
				'quartets',
				'scale',
				'survey',
				'trend-predictor',
				'daily-quiz'
			])
		).toBe(true);
	});

	it('evaluates all achievement rule types accurately', () => {
		const ctx = baseCtx({
			anyGameBestStreak: 10,
			allDailiesBestStreak: 3,
			totalActiveDays: 12,
			totalDailySweeps: 5,
			totalMatchesCompleted: 20,
			distinctGamesPlayed: new Set(['wordle', 'sudoku', 'scale']),
			leaderboardEntries: [
				{
					gameId: 'wordle',
					mode: 'daily',
					score: 800,
					attemptsCount: 6,
					achievedAt: new Date('2026-12-10T10:00:00Z')
				},
				{
					gameId: 'wordle',
					mode: '5',
					score: 700,
					attemptsCount: 4,
					achievedAt: new Date('2026-12-11T10:00:00Z')
				}
			]
		});

		expect(
			evaluateAchievementRule(
				{ ruleType: 'streak_any_game', gameId: null, mode: null, threshold: 7 },
				ctx
			)
		).toEqual({ unlocked: true, currentValue: 7, targetValue: 7, progressPct: 100 });

		expect(
			evaluateAchievementRule(
				{ ruleType: 'streak_all_dailies', gameId: null, mode: null, threshold: 7 },
				ctx
			)
		).toEqual({ unlocked: false, currentValue: 3, targetValue: 7, progressPct: 43 });

		expect(
			evaluateAchievementRule(
				{ ruleType: 'mode_score_gte', gameId: 'wordle', mode: 'daily', threshold: 800 },
				ctx
			)
		).toEqual({ unlocked: true, currentValue: 800, targetValue: 800, progressPct: 100 });

		expect(
			evaluateAchievementRule(
				{ ruleType: 'mode_attempts_gte', gameId: 'wordle', mode: 'daily', threshold: 10 },
				ctx
			)
		).toEqual({ unlocked: false, currentValue: 6, targetValue: 10, progressPct: 60 });

		expect(
			evaluateAchievementRule(
				{ ruleType: 'game_modes_played_gte', gameId: 'wordle', mode: null, threshold: 2 },
				ctx
			)
		).toEqual({ unlocked: true, currentValue: 2, targetValue: 2, progressPct: 100 });

		expect(
			evaluateAchievementRule(
				{ ruleType: 'distinct_games_played_gte', gameId: null, mode: null, threshold: 3 },
				ctx
			)
		).toEqual({ unlocked: true, currentValue: 3, targetValue: 3, progressPct: 100 });

		expect(
			evaluateAchievementRule({ ruleType: 'manual', gameId: null, mode: null, threshold: 1 }, ctx)
				.unlocked
		).toBe(false);
	});

	it('caps progressPct at 99 until threshold is actually reached', () => {
		const nearCtx = baseCtx({
			leaderboardEntries: [
				{
					gameId: 'tetromix',
					mode: 'marathon',
					score: 9960,
					attemptsCount: 1,
					achievedAt: new Date('2026-12-20T10:00:00Z')
				}
			]
		});
		expect(
			evaluateAchievementRule(
				{ ruleType: 'mode_score_gte', gameId: 'tetromix', mode: 'marathon', threshold: 10000 },
				nearCtx
			)
		).toEqual({ unlocked: false, currentValue: 9960, targetValue: 10000, progressPct: 99 });

		const exactCtx = baseCtx({
			leaderboardEntries: [
				{
					gameId: 'tetromix',
					mode: 'marathon',
					score: 10000,
					attemptsCount: 1,
					achievedAt: new Date('2026-12-20T10:00:00Z')
				}
			]
		});
		expect(
			evaluateAchievementRule(
				{ ruleType: 'mode_score_gte', gameId: 'tetromix', mode: 'marathon', threshold: 10000 },
				exactCtx
			)
		).toEqual({ unlocked: true, currentValue: 10000, targetValue: 10000, progressPct: 100 });
	});

	it('computes player ranks and progress percentages', () => {
		expect(computePlayerRank(0).id).toBe('novice');
		expect(computePlayerRank(100).id).toBe('apprentice');
		expect(computePlayerRank(100).progressPct).toBe(50);
		expect(computePlayerRank(1500).id).toBe('legend');
		expect(computePlayerRank(1500).nextMinPoints).toBeNull();
	});
});

describe('gamification seed integrity', () => {
	it('has unique avatar slugs and valid achievement references', () => {
		const achSlugs = new Set(SEED_ACHIEVEMENTS.map((a) => a.slug));
		expect(achSlugs.size).toBe(SEED_ACHIEVEMENTS.length);

		const avSlugs = new Set(SEED_AVATARS.map((a) => a.slug));
		expect(avSlugs.size).toBe(SEED_AVATARS.length);
		expect(SEED_AVATARS.length).toBe(20);
		expect(SEED_AVATARS.filter((a) => !a.unlockAchievementSlug).length).toBe(14);
		expect(SEED_AVATARS.filter((a) => Boolean(a.unlockAchievementSlug)).length).toBe(6);

		for (const av of SEED_AVATARS) {
			if (av.unlockAchievementSlug) {
				expect(achSlugs.has(av.unlockAchievementSlug)).toBe(true);
			}
			expect(av.assetPath).toBe(`/avatars/${av.slug}.webp`);
		}

		for (const ach of SEED_ACHIEVEMENTS) {
			if (ach.rewardAvatarId) {
				expect(avSlugs.has(ach.rewardAvatarId)).toBe(true);
			}
			if (ach.gameId && ach.mode) {
				expect(getGameModeConfig(ach.gameId, ach.mode)).toBeDefined();
			}
		}
	});
});
