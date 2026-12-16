export const DAILY_TIMEZONE = 'Europe/Rome';
export const DAILY_EPOCH = '2026-01-01';
export const DAILY_GAME_IDS = [
	'wordle',
	'quartets',
	'scale',
	'survey',
	'trend-predictor',
	'daily-quiz'
] as const;
export type DailyGameId = (typeof DAILY_GAME_IDS)[number];

export function isDailyGameId(value: string): value is DailyGameId {
	return (DAILY_GAME_IDS as readonly string[]).includes(value);
}

/**
 * Returns the current YYYY-MM-DD key in Europe/Rome timezone so all users
 * switch daily challenges cleanly at Italian midnight.
 */
export function getRomeDateKey(now: Date = new Date()): string {
	try {
		const formatted = new Intl.DateTimeFormat('en-CA', {
			timeZone: DAILY_TIMEZONE,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit'
		}).format(now);
		if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
			return formatted;
		}
	} catch {
		// Fall through to UTC date key if Intl timezone data is unavailable
	}
	return now.toISOString().slice(0, 10);
}

export function getDailyChallengeNumber(dateKey: string, epoch: string = DAILY_EPOCH): number {
	const [y1, m1, d1] = epoch.split('-').map(Number);
	const [y2, m2, d2] = dateKey.split('-').map(Number);
	if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) {
		return 1;
	}
	const utcStart = Date.UTC(y1, m1 - 1, d1);
	const utcTarget = Date.UTC(y2, m2 - 1, d2);
	const diffDays = Math.floor((utcTarget - utcStart) / 86_400_000);
	return Math.max(1, diffDays + 1);
}

function getRomeParts(date: Date): {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
} {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: DAILY_TIMEZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hour12: false
	}).formatToParts(date);

	const map = new Map(parts.map((p) => [p.type, Number(p.value)]));
	const rawHour = map.get('hour') ?? 0;
	return {
		year: map.get('year') ?? date.getUTCFullYear(),
		month: map.get('month') ?? date.getUTCMonth() + 1,
		day: map.get('day') ?? date.getUTCDate(),
		hour: rawHour === 24 ? 0 : rawHour,
		minute: map.get('minute') ?? 0,
		second: map.get('second') ?? 0
	};
}

/**
 * Computes the exact UTC ISO timestamp for the next 00:00:00 in Europe/Rome,
 * handling CET/CEST daylight-saving transitions safely.
 */
export function getNextRomeMidnightIso(now: Date = new Date()): string {
	const todayKey = getRomeDateKey(now);
	const [y, m, d] = todayKey.split('-').map(Number);
	if (!y || !m || !d) {
		const fallback = new Date(now.getTime() + 86_400_000);
		fallback.setUTCHours(0, 0, 0, 0);
		return fallback.toISOString();
	}

	const nextUtcCalendar = new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0));
	const targetYear = nextUtcCalendar.getUTCFullYear();
	const targetMonth = nextUtcCalendar.getUTCMonth() + 1;
	const targetDay = nextUtcCalendar.getUTCDate();

	// Estimate Rome offset near midnight and subtract it to obtain exact UTC instant
	const probe = new Date(Date.UTC(targetYear, targetMonth - 1, targetDay, 0, 0, 0));
	const p = getRomeParts(probe);
	const romeWallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	const offsetMs = romeWallAsUtc - probe.getTime();
	const exactMidnight = new Date(
		Date.UTC(targetYear, targetMonth - 1, targetDay, 0, 0, 0) - offsetMs
	);
	return exactMidnight.toISOString();
}

export function defaultDailySeed(gameId: DailyGameId, dateKey: string): string {
	return `eureka2100:${gameId}-daily:${dateKey}`;
}
