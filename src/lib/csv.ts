import type { MarketingContact } from '../repositories/userRepository.js';

const CSV_HEADER =
	'email,nickname,email_verified,marketing_opt_in_updated_at,privacy_accepted_at,privacy_version';

export function escapeCsvCell(value: string | boolean | null | undefined): string {
	if (value === null || value === undefined) {
		return '';
	}
	let raw = String(value);
	// Guard against spreadsheet formula injection when opened in Excel or Google Sheets.
	if (/^[=+\-@\t\r]/.test(raw)) {
		raw = `'${raw}`;
	}
	if (/[",\n\r]/.test(raw)) {
		return `"${raw.replaceAll('"', '""')}"`;
	}
	return raw;
}

export function formatMarketingContactsCsv(contacts: MarketingContact[]): string {
	const rows = contacts.map((contact) =>
		[
			escapeCsvCell(contact.email),
			escapeCsvCell(contact.nickname),
			escapeCsvCell(contact.emailVerified),
			escapeCsvCell(contact.marketingOptInUpdatedAt),
			escapeCsvCell(contact.privacyAcceptedAt),
			escapeCsvCell(contact.privacyVersion)
		].join(',')
	);
	return [CSV_HEADER, ...rows].join('\n');
}
