import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { bearer } from 'better-auth/plugins/bearer';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { getEnv } from '../config/env.js';
import { getDb } from '../db/index.js';
import { accounts, sessions, users, verifications } from '../db/schema.js';
import { sendOtpEmail } from '../lib/email.js';
import { nicknameSchema, sanitizeNicknameBase } from '../lib/validation.js';
import type { AuthUserContext } from '../middleware/auth.js';
import { userRepository } from '../repositories/userRepository.js';

async function generateUniqueNickname(seedText: string | undefined): Promise<string> {
	const base = sanitizeNicknameBase(seedText);
	for (let attempt = 0; attempt < 10; attempt += 1) {
		const suffix = Math.floor(1000 + Math.random() * 9000);
		const candidate = `${base.slice(0, 15)}_${suffix}`;
		if (!(await userRepository.isNicknameTaken(candidate))) {
			return candidate;
		}
	}
	return `player_${Date.now().toString(36).slice(-8)}`;
}

function createAuthInstance() {
	const env = getEnv();

	return betterAuth({
		appName: env.APP_NAME,
		basePath: '/api/auth',
		secret: env.BETTER_AUTH_SECRET,
		...(env.BETTER_AUTH_URL ? { baseURL: env.BETTER_AUTH_URL } : {}),
		trustedOrigins: env.CORS_ORIGINS,
		database: drizzleAdapter(getDb(), {
			provider: 'pg',
			schema: {
				user: users,
				session: sessions,
				account: accounts,
				verification: verifications
			}
		}),
		emailAndPassword: {
			enabled: true,
			minPasswordLength: 8,
			requireEmailVerification: true
		},
		emailVerification: {
			autoSignInAfterVerification: true
		},
		...(env.isGoogleOAuthConfigured && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
			? {
					socialProviders: {
						google: {
							clientId: env.GOOGLE_CLIENT_ID,
							clientSecret: env.GOOGLE_CLIENT_SECRET
						}
					}
				}
			: {}),
		plugins: [
			bearer(),
			emailOTP({
				otpLength: 6,
				expiresIn: 600,
				allowedAttempts: 5,
				sendVerificationOnSignUp: true,
				overrideDefaultEmailVerification: true,
				storeOTP: 'hashed',
				sendVerificationOTP: async ({ email, otp, type }) => {
					await sendOtpEmail({ to: email, otp, type });
				}
			})
		],
		session: {
			cookieCache: {
				enabled: true,
				maxAge: 5 * 60
			}
		},
		...(env.APP_ENV === 'production'
			? {
					advanced: {
						defaultCookieAttributes: {
							sameSite: 'none' as const,
							secure: true
						}
					}
				}
			: {}),
		user: {
			additionalFields: {
				nickname: {
					type: 'string',
					required: false,
					input: true
				},
				nicknameConfirmed: {
					type: 'boolean',
					required: false,
					defaultValue: false,
					input: false
				}
			}
		},
		databaseHooks: {
			user: {
				create: {
					before: async (user) => {
						const rawNickname =
							typeof (user as Record<string, unknown>).nickname === 'string'
								? ((user as Record<string, unknown>).nickname as string).trim()
								: '';

						if (rawNickname.length > 0) {
							const parsed = nicknameSchema.safeParse(rawNickname);
							if (!parsed.success) {
								throw new APIError('BAD_REQUEST', {
									message: parsed.error.issues[0]?.message ?? 'Nickname non valido'
								});
							}
							if (await userRepository.isNicknameTaken(parsed.data)) {
								throw new APIError('CONFLICT', {
									message: 'Questo nickname è già in uso'
								});
							}
							return {
								data: {
									...user,
									nickname: parsed.data,
									nicknameConfirmed: true
								}
							};
						}

						const generated = await generateUniqueNickname(user.name || user.email?.split('@')[0]);
						return {
							data: {
								...user,
								nickname: generated,
								nicknameConfirmed: false
							}
						};
					}
				}
			}
		}
	});
}

export type AppAuth = ReturnType<typeof createAuthInstance>;

let authInstance: AppAuth | null = null;

export function getAuth(): AppAuth {
	if (!authInstance) {
		authInstance = createAuthInstance();
	}
	return authInstance;
}

export async function resolveAuthSession(headers: Headers): Promise<AuthUserContext | null> {
	const result = await getAuth().api.getSession({ headers });
	if (!result?.user) {
		return null;
	}
	const u = result.user as typeof result.user & {
		nickname?: string;
		nicknameConfirmed?: boolean;
	};
	return {
		id: u.id,
		email: u.email,
		name: u.name,
		nickname: u.nickname ?? u.name,
		nicknameConfirmed: Boolean(u.nicknameConfirmed),
		image: u.image ?? null
	};
}
