import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/createApp.js';
import { createUnsubscribeToken, verifyUnsubscribeToken } from '../src/lib/unsubscribe.js';
import type { UserProfile, UserRepository } from '../src/repositories/userRepository.js';

const TEST_SECRET = 'unsubscribe-test-secret-0123456789abcdef';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
		id: 'user-42',
		email: 'player@example.com',
		name: 'Player',
		nickname: 'Player42',
		nicknameConfirmed: true,
		role: 'user',
		emailVerified: true,
		image: null,
		avatarId: null,
		profilePublic: true,
		pinnedAchievementIds: [],
		privacyAccepted: true,
		privacyAcceptedAt: '2026-12-09T09:00:00.000Z',
		privacyVersion: '2026-12-10',
		marketingOptIn: true,
		marketingOptInUpdatedAt: '2026-12-09T09:00:00.000Z',
		createdAt: '2026-12-09T09:00:00.000Z',
		...overrides
	};
}

describe('Signed 1-click & manual email unsubscribe', () => {
	it('creates and verifies HMAC tokens and rejects tampered tokens', () => {
		const token = createUnsubscribeToken('u-1', 'marco@example.com', TEST_SECRET);
		expect(verifyUnsubscribeToken(token, TEST_SECRET)).toEqual({
			userId: 'u-1',
			email: 'marco@example.com'
		});

		expect(verifyUnsubscribeToken(`${token}x`, TEST_SECRET)).toBeNull();
		expect(verifyUnsubscribeToken('invalid-token', TEST_SECRET)).toBeNull();
	});

	it('revokes marketing opt-in via GET and POST /api/v1/unsubscribe', async () => {
		const updatePreferences = vi.fn(async () => null);
		const userRepo: UserRepository = {
			findById: async (): Promise<UserProfile | null> => null,
			findByEmail: async (): Promise<UserProfile | null> => null,
			isNicknameTaken: async () => false,
			updateNickname: async () => null,
			updatePreferences,
			listMarketingContacts: async () => [],
			deleteById: async () => false
		};

		const app = createApp({
			corsOrigins: ['http://localhost:5173'],
			isGoogleOAuthConfigured: false,
			unsubscribeSecret: TEST_SECRET,
			checkDbHealth: async () => true,
			resolveSession: async () => null,
			userRepository: userRepo
		});

		const token = createUnsubscribeToken('user-42', 'player@example.com', TEST_SECRET);

		const getRes = await app.request(`/api/v1/unsubscribe?token=${encodeURIComponent(token)}`);
		expect(getRes.status).toBe(200);
		expect(await getRes.text()).toContain('Disiscrizione completata');
		expect(updatePreferences).toHaveBeenCalledWith('user-42', { marketingOptIn: false });

		const postRes = await app.request(`/api/v1/unsubscribe?token=${encodeURIComponent(token)}`, {
			method: 'POST'
		});
		expect(postRes.status).toBe(200);
		expect(await postRes.json()).toEqual({ unsubscribed: true, email: 'player@example.com' });

		const badRes = await app.request('/api/v1/unsubscribe?token=tampered.signature');
		expect(badRes.status).toBe(400);

		const xssToken = createUnsubscribeToken(
			'user-99',
			'<script>alert(1)</script>@x.it',
			TEST_SECRET
		);
		const xssRes = await app.request(`/api/v1/unsubscribe?token=${encodeURIComponent(xssToken)}`);
		expect(xssRes.status).toBe(200);
		const html = await xssRes.text();
		expect(html).not.toContain('<script>');
		expect(html).toContain('&lt;script&gt;');
	});

	it('handles public manual email unsubscribe without leaking account existence', async () => {
		const existingUser = makeUser();
		const updatePreferences = vi.fn(async () => ({ ...existingUser, marketingOptIn: false }));
		const userRepo: UserRepository = {
			findById: async (id) => (id === existingUser.id ? existingUser : null),
			findByEmail: async (email) =>
				email.toLowerCase() === existingUser.email.toLowerCase() ? existingUser : null,
			isNicknameTaken: async () => false,
			updateNickname: async () => null,
			updatePreferences,
			listMarketingContacts: async () => [],
			deleteById: async () => false
		};

		const app = createApp({
			corsOrigins: ['http://localhost:5173'],
			isGoogleOAuthConfigured: false,
			unsubscribeSecret: TEST_SECRET,
			checkDbHealth: async () => true,
			resolveSession: async () => null,
			userRepository: userRepo
		});

		const knownRes = await app.request('/api/v1/unsubscribe/by-email', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
			body: JSON.stringify({ email: 'PLAYER@example.com' })
		});
		expect(knownRes.status).toBe(200);
		expect(await knownRes.json()).toMatchObject({ unsubscribed: true });
		expect(updatePreferences).toHaveBeenCalledWith('user-42', { marketingOptIn: false });

		const unknownRes = await app.request('/api/v1/unsubscribe/by-email', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
			body: JSON.stringify({ email: 'ghost@example.com' })
		});
		expect(unknownRes.status).toBe(200);
		expect(await unknownRes.json()).toMatchObject({ unsubscribed: true });
		expect(updatePreferences).toHaveBeenCalledTimes(1);

		// Honeypot silently returns 200 without modifying DB
		const botRes = await app.request('/api/v1/unsubscribe/by-email', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
			body: JSON.stringify({ email: 'player@example.com', website: 'http://spam.example' })
		});
		expect(botRes.status).toBe(200);
		expect(updatePreferences).toHaveBeenCalledTimes(1);

		const invalidRes = await app.request('/api/v1/unsubscribe/by-email', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
			body: JSON.stringify({ email: 'not-an-email' })
		});
		expect(invalidRes.status).toBe(400);
	});
});
