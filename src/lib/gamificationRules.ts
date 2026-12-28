import { DAILY_GAME_IDS } from './dailyClock.js';

export const ACHIEVEMENT_CATEGORIES = [
	'daily_streak',
	'all_dailies_streak',
	'game_score',
	'game_mastery',
	'platform_milestone',
	'special'
] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export const ACHIEVEMENT_TIERS = ['bronze', 'silver', 'gold', 'platinum', 'secret'] as const;
export type AchievementTier = (typeof ACHIEVEMENT_TIERS)[number];

export const ACHIEVEMENT_RULE_TYPES = [
	'streak_any_game',
	'streak_all_dailies',
	'total_active_days',
	'daily_sweep_count',
	'mode_score_gte',
	'mode_attempts_gte',
	'game_modes_played_gte',
	'distinct_games_played_gte',
	'total_matches_gte',
	'manual'
] as const;
export type AchievementRuleType = (typeof ACHIEVEMENT_RULE_TYPES)[number];

export const TIER_DEFAULT_POINTS: Record<AchievementTier, number> = {
	bronze: 10,
	silver: 25,
	gold: 50,
	platinum: 100,
	secret: 40
};

export interface PlayerRankDefinition {
	id: string;
	labelIt: string;
	labelEn: string;
	minPoints: number;
}

export const PLAYER_RANKS: readonly PlayerRankDefinition[] = [
	{ id: 'novice', labelIt: 'Novizio', labelEn: 'Novice', minPoints: 0 },
	{ id: 'apprentice', labelIt: 'Apprendista', labelEn: 'Apprentice', minPoints: 50 },
	{ id: 'explorer', labelIt: 'Esploratore', labelEn: 'Explorer', minPoints: 150 },
	{ id: 'veteran', labelIt: 'Veterano', labelEn: 'Veteran', minPoints: 350 },
	{ id: 'master', labelIt: 'Maestro 2100', labelEn: 'Master 2100', minPoints: 700 },
	{ id: 'legend', labelIt: 'Leggenda 2100', labelEn: 'Legend 2100', minPoints: 1200 }
] as const;

export interface PlayerRankInfo {
	id: string;
	labelIt: string;
	labelEn: string;
	totalPoints: number;
	currentMinPoints: number;
	nextMinPoints: number | null;
	nextLabelIt: string | null;
	nextLabelEn: string | null;
	progressPct: number;
}

export function computePlayerRank(totalPoints: number): PlayerRankInfo {
	const safePoints = Math.max(0, Math.round(totalPoints));
	let currentIndex = 0;
	for (let i = 0; i < PLAYER_RANKS.length; i += 1) {
		const rank = PLAYER_RANKS[i];
		if (rank && safePoints >= rank.minPoints) {
			currentIndex = i;
		}
	}
	const current = PLAYER_RANKS[currentIndex] ?? PLAYER_RANKS[0]!;
	const next = PLAYER_RANKS[currentIndex + 1] ?? null;

	let progressPct = 100;
	if (next) {
		const span = Math.max(1, next.minPoints - current.minPoints);
		progressPct = Math.min(
			100,
			Math.max(0, Math.round(((safePoints - current.minPoints) / span) * 100))
		);
	}

	return {
		id: current.id,
		labelIt: current.labelIt,
		labelEn: current.labelEn,
		totalPoints: safePoints,
		currentMinPoints: current.minPoints,
		nextMinPoints: next ? next.minPoints : null,
		nextLabelIt: next ? next.labelIt : null,
		nextLabelEn: next ? next.labelEn : null,
		progressPct
	};
}

/**
 * Computes the previous YYYY-MM-DD calendar date using UTC arithmetic so DST
 * transitions in Europe/Rome never skip or duplicate a day.
 */
export function getPreviousDateKey(dateKey: string): string {
	const parts = dateKey.split('-').map(Number);
	const y = parts[0];
	const m = parts[1];
	const d = parts[2];
	if (!y || !m || !d) {
		return dateKey;
	}
	const dt = new Date(Date.UTC(y, m - 1, d - 1, 12, 0, 0));
	const yy = dt.getUTCFullYear();
	const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
	const dd = String(dt.getUTCDate()).padStart(2, '0');
	return `${yy}-${mm}-${dd}`;
}

/**
 * Returns the live effective streak without requiring a nightly cron job.
 * If the user last played today or yesterday, their stored streak is alive;
 * otherwise it has expired to 0.
 */
export function computeEffectiveStreak(
	storedCurrent: number,
	lastDateKey: string | null,
	todayDateKey: string
): number {
	if (!lastDateKey || storedCurrent <= 0) {
		return 0;
	}
	if (lastDateKey === todayDateKey) {
		return storedCurrent;
	}
	const yesterdayKey = getPreviousDateKey(todayDateKey);
	if (lastDateKey === yesterdayKey) {
		return storedCurrent;
	}
	return 0;
}

export function advanceStreak(
	prevCurrent: number,
	prevBest: number,
	lastDateKey: string | null,
	todayDateKey: string
): { current: number; best: number; lastDateKey: string } {
	if (lastDateKey === todayDateKey) {
		const current = Math.max(1, prevCurrent);
		return {
			current,
			best: Math.max(prevBest, current),
			lastDateKey: todayDateKey
		};
	}

	const yesterdayKey = getPreviousDateKey(todayDateKey);
	const current = lastDateKey === yesterdayKey ? Math.max(0, prevCurrent) + 1 : 1;
	return {
		current,
		best: Math.max(prevBest, current),
		lastDateKey: todayDateKey
	};
}

export function hasCompletedAllDailies(
	completedDailyGames: readonly string[],
	requiredDailyGames: readonly string[] = DAILY_GAME_IDS
): boolean {
	if (requiredDailyGames.length === 0) {
		return false;
	}
	const completedSet = new Set(completedDailyGames);
	return requiredDailyGames.every((gameId) => completedSet.has(gameId));
}

export interface AchievementRuleDefinition {
	ruleType: string;
	gameId: string | null;
	mode: string | null;
	threshold: number;
}

export interface UserLeaderboardSnapshotEntry {
	gameId: string;
	mode: string;
	score: number;
	attemptsCount: number;
	achievedAt: Date;
}

export interface UserGamificationEvaluationContext {
	anyGameBestStreak: number;
	anyGameCurrentStreak: number;
	allDailiesBestStreak: number;
	allDailiesCurrentStreak: number;
	totalActiveDays: number;
	totalDailySweeps: number;
	totalMatchesCompleted: number;
	distinctGamesPlayed: Set<string>;
	leaderboardEntries: UserLeaderboardSnapshotEntry[];
}

export interface AchievementEvaluationResult {
	unlocked: boolean;
	currentValue: number;
	targetValue: number;
	progressPct: number;
}

function finalizeResult(currentValue: number, targetValue: number): AchievementEvaluationResult {
	const safeTarget = Math.max(1, targetValue);
	const safeCurrent = Math.max(0, currentValue);
	const unlocked = safeCurrent >= safeTarget;
	const progressPct = unlocked
		? 100
		: Math.min(99, Math.max(0, Math.round((safeCurrent / safeTarget) * 100)));
	return {
		unlocked,
		currentValue: Math.min(safeCurrent, safeTarget),
		targetValue: safeTarget,
		progressPct
	};
}

export function evaluateAchievementRule(
	def: AchievementRuleDefinition,
	ctx: UserGamificationEvaluationContext
): AchievementEvaluationResult {
	const target = Math.max(1, def.threshold);

	switch (def.ruleType) {
		case 'streak_any_game':
			return finalizeResult(Math.max(ctx.anyGameBestStreak, ctx.anyGameCurrentStreak), target);

		case 'streak_all_dailies':
			return finalizeResult(
				Math.max(ctx.allDailiesBestStreak, ctx.allDailiesCurrentStreak),
				target
			);

		case 'total_active_days':
			return finalizeResult(ctx.totalActiveDays, target);

		case 'daily_sweep_count':
			return finalizeResult(ctx.totalDailySweeps, target);

		case 'mode_score_gte': {
			if (!def.gameId) {
				return { unlocked: false, currentValue: 0, targetValue: target, progressPct: 0 };
			}
			let bestScore = 0;
			for (const entry of ctx.leaderboardEntries) {
				if (entry.gameId !== def.gameId) continue;
				if (def.mode && entry.mode !== def.mode) continue;
				if (entry.score > bestScore) {
					bestScore = entry.score;
				}
			}
			return finalizeResult(bestScore, target);
		}

		case 'mode_attempts_gte': {
			if (!def.gameId) {
				return { unlocked: false, currentValue: 0, targetValue: target, progressPct: 0 };
			}
			let attempts = 0;
			for (const entry of ctx.leaderboardEntries) {
				if (entry.gameId !== def.gameId) continue;
				if (def.mode && entry.mode !== def.mode) continue;
				attempts += entry.attemptsCount;
			}
			return finalizeResult(attempts, target);
		}

		case 'game_modes_played_gte': {
			if (!def.gameId) {
				return { unlocked: false, currentValue: 0, targetValue: target, progressPct: 0 };
			}
			const modes = new Set<string>();
			for (const entry of ctx.leaderboardEntries) {
				if (entry.gameId === def.gameId) {
					modes.add(entry.mode);
				}
			}
			return finalizeResult(modes.size, target);
		}

		case 'distinct_games_played_gte': {
			const distinct = new Set<string>(ctx.distinctGamesPlayed);
			for (const entry of ctx.leaderboardEntries) {
				distinct.add(entry.gameId);
			}
			return finalizeResult(distinct.size, target);
		}

		case 'total_matches_gte': {
			const lbAttempts = ctx.leaderboardEntries.reduce(
				(sum, entry) => sum + Math.max(0, entry.attemptsCount),
				0
			);
			return finalizeResult(Math.max(ctx.totalMatchesCompleted, lbAttempts), target);
		}

		case 'manual':
		default:
			return { unlocked: false, currentValue: 0, targetValue: target, progressPct: 0 };
	}
}

export function findRetroactiveUnlockDate(
	def: AchievementRuleDefinition,
	ctx: UserGamificationEvaluationContext,
	fallback: Date = new Date()
): Date {
	if (def.ruleType === 'mode_score_gte' && def.gameId) {
		const hit = ctx.leaderboardEntries
			.filter(
				(e) =>
					e.gameId === def.gameId && (!def.mode || e.mode === def.mode) && e.score >= def.threshold
			)
			.sort((a, b) => a.achievedAt.getTime() - b.achievedAt.getTime())[0];
		if (hit) return hit.achievedAt;
	}
	if (def.ruleType === 'mode_attempts_gte' && def.gameId) {
		const hit = ctx.leaderboardEntries
			.filter((e) => e.gameId === def.gameId && (!def.mode || e.mode === def.mode))
			.sort((a, b) => b.achievedAt.getTime() - a.achievedAt.getTime())[0];
		if (hit) return hit.achievedAt;
	}
	return fallback;
}
