import type { SortDirection } from '../config/games.js';

export function computeTopPercent(rank: number, totalPlayers: number): number {
	if (totalPlayers <= 0 || rank <= 0) {
		return 100;
	}
	// Single-player board: rank #1 is shown as Top 1% rather than Top 100%.
	if (totalPlayers === 1 && rank === 1) {
		return 1;
	}
	const raw = Math.ceil((rank / totalPlayers) * 100);
	return Math.max(1, Math.min(100, raw));
}

export function formatTopPercentLabel(topPercent: number): string {
	return `Top ${topPercent}%`;
}

export function isBetterScore(
	candidate: number,
	current: number,
	sortDirection: SortDirection
): boolean {
	if (sortDirection === 'asc') {
		return candidate < current;
	}
	return candidate > current;
}
