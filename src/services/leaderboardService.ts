import {
	getGameModeConfig,
	isValidScoreForMode,
	type MetricUnit,
	type SortDirection
} from '../config/games.js';
import { isDailyGameId } from '../lib/dailyClock.js';
import { AppError } from '../lib/errors.js';
import { computeTopPercent, formatTopPercentLabel } from '../lib/ranking.js';
import {
	leaderboardRepository as defaultLeaderboardRepository,
	type LeaderboardRepository
} from '../repositories/leaderboardRepository.js';
import type { GamificationDelta, GamificationService } from './gamificationService.js';

export interface SubmitScoreInput {
	gameId: string;
	mode: string;
	score: number;
	metadata?: Record<string, unknown> | null;
}

export interface SubmitScoreResult {
	gameId: string;
	mode: string;
	score: number;
	bestScore: number;
	isNewRecord: boolean;
	attemptsCount: number;
	rank: number;
	totalPlayers: number;
	topPercent: number;
	topPercentLabel: string;
	inTopTen: boolean;
	achievedAt: string;
	gamification?: GamificationDelta;
}

export interface LeaderboardTopEntry {
	rank: number;
	nickname: string;
	avatarId: string | null;
	score: number;
	achievedAt: string;
	isCurrentUser: boolean;
}

export interface LeaderboardMeRow {
	rank: number;
	nickname: string;
	avatarId: string | null;
	score: number;
	topPercent: number;
	topPercentLabel: string;
	inTopTen: boolean;
	achievedAt: string;
}

export interface LeaderboardResponse {
	gameId: string;
	mode: string;
	title: string;
	modeLabel: string;
	sortDirection: SortDirection;
	metricUnit: MetricUnit;
	totalPlayers: number;
	top: LeaderboardTopEntry[];
	me: LeaderboardMeRow | null;
}

export interface LeaderboardService {
	submitScore(userId: string, input: SubmitScoreInput): Promise<SubmitScoreResult>;
	getLeaderboard(
		gameId: string,
		mode: string,
		currentUserId?: string
	): Promise<LeaderboardResponse>;
}

function requireValidGameMode(gameId: string, mode: string) {
	const resolved = getGameModeConfig(gameId, mode);
	if (!resolved) {
		throw new AppError(
			404,
			'GAME_MODE_NOT_FOUND',
			`Gioco o modalità non supportati: ${gameId}/${mode}`
		);
	}
	return resolved;
}

export function createLeaderboardService(
	repo: LeaderboardRepository = defaultLeaderboardRepository,
	gamificationSvc?: GamificationService
): LeaderboardService {
	return {
		async submitScore(userId: string, input: SubmitScoreInput): Promise<SubmitScoreResult> {
			const { modeConfig } = requireValidGameMode(input.gameId, input.mode);
			if (!isValidScoreForMode(modeConfig, input.score)) {
				throw new AppError(
					400,
					'INVALID_SCORE',
					`Punteggio non valido per ${input.gameId}/${input.mode}`
				);
			}

			const { entry, isNewRecord } = await repo.upsertBestScore({
				userId,
				gameId: input.gameId,
				mode: input.mode,
				score: input.score,
				metadata: input.metadata ?? null,
				sortDirection: modeConfig.sortDirection
			});

			const [totalPlayers, userRank] = await Promise.all([
				repo.getTotalPlayers(input.gameId, input.mode),
				repo.getUserRankEntry(userId, input.gameId, input.mode, modeConfig.sortDirection)
			]);

			const rank = userRank?.rank ?? 1;
			const resolvedTotal = Math.max(totalPlayers, 1);
			const topPercent = computeTopPercent(rank, resolvedTotal);

			let gamification: GamificationDelta | undefined;
			if (gamificationSvc) {
				try {
					gamification = await gamificationSvc.recordMatchCompletion(userId, {
						gameId: input.gameId,
						mode: input.mode,
						outcome: 'completed',
						score: input.score,
						isDaily: input.mode === 'daily' && isDailyGameId(input.gameId)
					});
				} catch (err) {
					console.error('[be-eureka2100] Gamification evaluation failed after submitScore:', err);
				}
			}

			return {
				gameId: input.gameId,
				mode: input.mode,
				score: input.score,
				bestScore: entry.score,
				isNewRecord,
				attemptsCount: entry.attemptsCount,
				rank,
				totalPlayers: resolvedTotal,
				topPercent,
				topPercentLabel: formatTopPercentLabel(topPercent),
				inTopTen: rank <= 10,
				achievedAt: entry.achievedAt.toISOString(),
				...(gamification ? { gamification } : {})
			};
		},

		async getLeaderboard(
			gameId: string,
			mode: string,
			currentUserId?: string
		): Promise<LeaderboardResponse> {
			const { game, modeConfig } = requireValidGameMode(gameId, mode);

			const [topRows, totalPlayers, userRank] = await Promise.all([
				repo.getTopEntries(gameId, mode, modeConfig.sortDirection, 10),
				repo.getTotalPlayers(gameId, mode),
				currentUserId
					? repo.getUserRankEntry(currentUserId, gameId, mode, modeConfig.sortDirection)
					: Promise.resolve(null)
			]);

			const top: LeaderboardTopEntry[] = topRows.map((row, index) => ({
				rank: index + 1,
				nickname: row.nickname,
				avatarId: row.avatarId ?? null,
				score: row.score,
				achievedAt: row.achievedAt.toISOString(),
				isCurrentUser: currentUserId ? row.userId === currentUserId : false
			}));

			let me: LeaderboardMeRow | null = null;
			if (userRank && totalPlayers > 0) {
				const topPercent = computeTopPercent(userRank.rank, totalPlayers);
				me = {
					rank: userRank.rank,
					nickname: userRank.nickname,
					avatarId: userRank.avatarId ?? null,
					score: userRank.entry.score,
					topPercent,
					topPercentLabel: formatTopPercentLabel(topPercent),
					inTopTen: userRank.rank <= 10,
					achievedAt: userRank.entry.achievedAt.toISOString()
				};
			}

			return {
				gameId: game.gameId,
				mode: modeConfig.mode,
				title: game.title,
				modeLabel: modeConfig.label,
				sortDirection: modeConfig.sortDirection,
				metricUnit: modeConfig.metricUnit,
				totalPlayers,
				top,
				me
			};
		}
	};
}

export const leaderboardService = createLeaderboardService();
