import { createHmac, timingSafeEqual } from 'node:crypto';

export interface UnsubscribePayload {
	userId: string;
	email: string;
}

function signPayload(encodedPayload: string, secret: string): string {
	return createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

const UNSUBSCRIBE_TOKEN_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export function createUnsubscribeToken(userId: string, email: string, secret: string): string {
	const encodedPayload = Buffer.from(
		JSON.stringify({ u: userId, e: email, iat: Date.now() }),
		'utf8'
	).toString('base64url');
	const signature = signPayload(encodedPayload, secret);
	return `${encodedPayload}.${signature}`;
}

export function verifyUnsubscribeToken(token: string, secret: string): UnsubscribePayload | null {
	const parts = token.trim().split('.');
	if (parts.length !== 2) {
		return null;
	}
	const encodedPayload = parts[0];
	const signature = parts[1];
	if (!encodedPayload || !signature) {
		return null;
	}

	const expected = signPayload(encodedPayload, secret);
	const a = Buffer.from(signature, 'utf8');
	const b = Buffer.from(expected, 'utf8');
	if (a.length !== b.length || !timingSafeEqual(a, b)) {
		return null;
	}

	try {
		const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
			u?: unknown;
			e?: unknown;
			iat?: unknown;
		};
		if (typeof parsed.iat === 'number') {
			if (!Number.isFinite(parsed.iat) || Date.now() - parsed.iat > UNSUBSCRIBE_TOKEN_MAX_AGE_MS) {
				return null;
			}
		}
		if (typeof parsed.u === 'string' && parsed.u.length > 0 && typeof parsed.e === 'string') {
			return { userId: parsed.u, email: parsed.e };
		}
		return null;
	} catch {
		return null;
	}
}
