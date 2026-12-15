import 'dotenv/config';
import { z } from 'zod';

export function normalizeDatabaseUrl(rawUrl: string): string {
	return rawUrl.trim().replace(/^postgresql\+asyncpg:\/\//i, 'postgresql://');
}

export function parseCorsOrigins(raw: string | undefined): string[] {
	if (!raw || raw.trim() === '') {
		return ['http://localhost:3000', 'http://localhost:5173'];
	}
	const trimmed = raw.trim();
	if (trimmed.startsWith('[')) {
		try {
			const parsed = JSON.parse(trimmed) as unknown;
			if (Array.isArray(parsed)) {
				return parsed.map((item) => String(item).trim()).filter(Boolean);
			}
		} catch {
			// Fall back to comma-separated parsing below
		}
	}
	return trimmed
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
}

function resolveDatabaseUrl(env: NodeJS.ProcessEnv): string {
	const directOrPooled = env.DATABASE_URL_POOLED ?? env.DATABASE_URL;
	if (directOrPooled && directOrPooled.trim() !== '') {
		return normalizeDatabaseUrl(directOrPooled);
	}

	const user = env.POSTGRES_USER ?? 'eureka';
	const password = env.POSTGRES_PASSWORD ?? 'eureka_dev_password';
	const host = env.POSTGRES_HOST ?? 'localhost';
	const port = env.POSTGRES_PORT ?? '5432';
	const db = env.POSTGRES_DB ?? 'eureka_db';
	return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${db}`;
}

export function resolveDirectDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
	const direct = env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL;
	if (direct && direct.trim() !== '') {
		return normalizeDatabaseUrl(direct);
	}
	return resolveDatabaseUrl(env);
}

const rawEnvSchema = z.object({
	APP_NAME: z.string().min(1).default('be-eureka2100'),
	APP_ENV: z.enum(['development', 'test', 'production']).default('development'),
	API_PORT: z.coerce.number().int().positive().default(8000),
	CORS_ORIGINS: z.string().optional(),
	BETTER_AUTH_SECRET: z.string().optional(),
	JWT_SECRET_KEY: z.string().optional(),
	BETTER_AUTH_URL: z.string().optional(),
	GOOGLE_CLIENT_ID: z.string().optional(),
	GOOGLE_CLIENT_SECRET: z.string().optional(),
	RESEND_API_KEY: z.string().optional(),
	EMAIL_FROM: z.string().optional(),
	ADMIN_API_KEY: z.string().optional(),
	FRONTEND_URL: z.string().optional(),
	CRON_SECRET: z.string().optional()
});

export interface AppEnv {
	APP_NAME: string;
	APP_ENV: 'development' | 'test' | 'production';
	API_PORT: number;
	CORS_ORIGINS: string[];
	DATABASE_URL: string;
	DIRECT_DATABASE_URL: string;
	BETTER_AUTH_SECRET: string;
	BETTER_AUTH_URL: string | undefined;
	FRONTEND_URL: string;
	GOOGLE_CLIENT_ID: string | undefined;
	GOOGLE_CLIENT_SECRET: string | undefined;
	isGoogleOAuthConfigured: boolean;
	RESEND_API_KEY: string | undefined;
	EMAIL_FROM: string;
	isEmailSendingConfigured: boolean;
	ADMIN_API_KEY: string | undefined;
	CRON_SECRET: string | undefined;
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
	if (cachedEnv) {
		return cachedEnv;
	}

	const parsed = rawEnvSchema.parse(process.env);
	const secret = (parsed.BETTER_AUTH_SECRET ?? parsed.JWT_SECRET_KEY ?? '').trim();
	if (secret.length < 16) {
		throw new Error(
			'BETTER_AUTH_SECRET (or JWT_SECRET_KEY) must be configured with at least 16 characters.'
		);
	}

	const googleClientId = parsed.GOOGLE_CLIENT_ID?.trim() || undefined;
	const googleClientSecret = parsed.GOOGLE_CLIENT_SECRET?.trim() || undefined;
	const resendApiKey = parsed.RESEND_API_KEY?.trim() || undefined;
	const emailFrom = parsed.EMAIL_FROM?.trim() || 'Eureka 2100! <noreply@console-eureka-2100.com>';
	const adminApiKey = parsed.ADMIN_API_KEY?.trim() || undefined;
	if (adminApiKey && adminApiKey.length < 24) {
		throw new Error('ADMIN_API_KEY must be at least 24 characters long when configured.');
	}
	const betterAuthUrl =
		parsed.BETTER_AUTH_URL?.trim() ||
		(parsed.APP_ENV === 'development' ? `http://localhost:${parsed.API_PORT}` : undefined);
	const frontendUrl = (
		parsed.FRONTEND_URL?.trim() ||
		(parsed.APP_ENV === 'production'
			? 'https://www.console-eureka-2100.com'
			: 'http://localhost:5173')
	).replace(/\/+$/, '');
	const cronSecret = parsed.CRON_SECRET?.trim() || undefined;

	cachedEnv = {
		APP_NAME: parsed.APP_NAME,
		APP_ENV: parsed.APP_ENV,
		API_PORT: parsed.API_PORT,
		CORS_ORIGINS: parseCorsOrigins(parsed.CORS_ORIGINS),
		DATABASE_URL: resolveDatabaseUrl(process.env),
		DIRECT_DATABASE_URL: resolveDirectDatabaseUrl(process.env),
		BETTER_AUTH_SECRET: secret,
		BETTER_AUTH_URL: betterAuthUrl,
		FRONTEND_URL: frontendUrl,
		GOOGLE_CLIENT_ID: googleClientId,
		GOOGLE_CLIENT_SECRET: googleClientSecret,
		isGoogleOAuthConfigured: Boolean(googleClientId && googleClientSecret),
		RESEND_API_KEY: resendApiKey,
		EMAIL_FROM: emailFrom,
		isEmailSendingConfigured: Boolean(resendApiKey),
		ADMIN_API_KEY: adminApiKey,
		CRON_SECRET: cronSecret
	};

	return cachedEnv;
}

export function resetEnvCache(): void {
	cachedEnv = null;
}
