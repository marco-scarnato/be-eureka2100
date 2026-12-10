import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/createApp.js';
import { createUnsubscribeToken, verifyUnsubscribeToken } from '../src/lib/unsubscribe.js';
import type { UserProfile, UserRepository } from '../src/repositories/userRepository.js';

const TEST_SECRET = 'unsubscribe-test-secret-0123456789abcdef';

describe('Signed 1-click unsubscribe', () => {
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
});
