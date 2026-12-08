import { describe, expect, it } from 'vitest';
import { computeTopPercent, formatTopPercentLabel, isBetterScore } from '../src/lib/ranking.js';

describe('ranking utilities', () => {
	it('computes Top xx% clamped between 1 and 100', () => {
		expect(computeTopPercent(1, 1)).toBe(1);
		expect(computeTopPercent(1, 100)).toBe(1);
		expect(computeTopPercent(1, 1000)).toBe(1);
		expect(computeTopPercent(27, 142)).toBe(20);
		expect(computeTopPercent(50, 100)).toBe(50);
		expect(computeTopPercent(100, 100)).toBe(100);
		expect(computeTopPercent(0, 100)).toBe(100);
		expect(computeTopPercent(1, 0)).toBe(100);
	});

	it('formats Top xx% label', () => {
		expect(formatTopPercentLabel(1)).toBe('Top 1%');
		expect(formatTopPercentLabel(20)).toBe('Top 20%');
	});

	it('compares scores correctly for desc and asc modes', () => {
		expect(isBetterScore(120, 100, 'desc')).toBe(true);
		expect(isBetterScore(100, 100, 'desc')).toBe(false);
		expect(isBetterScore(80, 100, 'desc')).toBe(false);

		expect(isBetterScore(42, 55, 'asc')).toBe(true);
		expect(isBetterScore(55, 55, 'asc')).toBe(false);
		expect(isBetterScore(60, 55, 'asc')).toBe(false);
	});
});
