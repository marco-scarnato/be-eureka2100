import { describe, expect, it } from 'vitest';
import { escapeCsvCell, formatMarketingContactsCsv } from '../src/lib/csv.js';

describe('CSV helper', () => {
	it('escapes quotes, commas, newlines and neutralizes spreadsheet formulas', () => {
		expect(escapeCsvCell('simple@example.com')).toBe('simple@example.com');
		expect(escapeCsvCell('Nick, "Pro"')).toBe('"Nick, ""Pro"""');
		expect(escapeCsvCell('=cmd()')).toBe("'=cmd()");
		expect(escapeCsvCell('+123')).toBe("'+123");
		expect(escapeCsvCell('-danger')).toBe("'-danger");
		expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
		expect(escapeCsvCell(null)).toBe('');
	});

	it('formats marketing contacts as CSV with header', () => {
		const csv = formatMarketingContactsCsv([
			{
				email: 'marco@example.com',
				nickname: 'Marco',
				emailVerified: true,
				marketingOptInUpdatedAt: '2026-12-09T10:00:00.000Z',
				privacyAcceptedAt: '2026-12-09T09:55:00.000Z',
				privacyVersion: '2026-12-09'
			}
		]);

		expect(csv).toBe(
			[
				'email,nickname,email_verified,marketing_opt_in_updated_at,privacy_accepted_at,privacy_version',
				'marco@example.com,Marco,true,2026-12-09T10:00:00.000Z,2026-12-09T09:55:00.000Z,2026-12-09'
			].join('\n')
		);
	});
});
