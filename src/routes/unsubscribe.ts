import { Hono } from 'hono';
import { z } from 'zod';
import { verifyUnsubscribeToken } from '../lib/unsubscribe.js';
import type { UserRepository } from '../repositories/userRepository.js';

export interface UnsubscribeRouteDeps {
	userRepository: UserRepository;
	secret: string;
}

const byEmailSchema = z.object({
	email: z.string().trim().email('Inserisci un indirizzo email valido'),
	website: z.string().optional()
});

const RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX_REQUESTS = 15;

function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function renderHtmlPage(title: string, message: string): string {
	const safeTitle = escapeHtml(title);
	const safeMessage = escapeHtml(message);
	return `<!doctype html>
<html lang="it">
<head>
	<meta charset="utf-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1" />
	<title>${safeTitle} — Eureka 2100!</title>
	<style>
		body { margin: 0; font-family: Inter, system-ui, sans-serif; background: #070a12; color: #eef4ff; display: grid; place-items: center; min-height: 100vh; padding: 24px; }
		main { max-width: 460px; background: #101626; border: 1px solid #23304f; border-top: 3px solid #38bdf8; border-radius: 14px; padding: 28px; }
		h1 { margin: 0 0 12px; font-size: 20px; color: #7dd3fc; }
		p { margin: 0; line-height: 1.55; color: #cbd5e1; font-size: 15px; }
	</style>
</head>
<body>
	<main>
		<h1>${safeTitle}</h1>
		<p>${safeMessage}</p>
	</main>
</body>
</html>`;
}

export function createUnsubscribeRouter(deps: UnsubscribeRouteDeps): Hono {
	const router = new Hono();
	const rateBucket = new Map<string, { count: number; resetAt: number }>();

	function checkRateLimit(clientKey: string): boolean {
		const now = Date.now();
		const entry = rateBucket.get(clientKey);
		if (!entry || entry.resetAt <= now) {
			rateBucket.set(clientKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
			return true;
		}
		if (entry.count >= RATE_MAX_REQUESTS) {
			return false;
		}
		entry.count += 1;
		return true;
	}

	router.get('/', async (c) => {
		const token = c.req.query('token') ?? '';
		const payload = verifyUnsubscribeToken(token, deps.secret);
		if (!payload) {
			return c.html(
				renderHtmlPage(
					'Link non valido',
					'Il link di disiscrizione non è valido o è stato alterato. Puoi comunque gestire le preferenze email accedendo al tuo account su Eureka 2100!.'
				),
				400
			);
		}

		await deps.userRepository.updatePreferences(payload.userId, { marketingOptIn: false });
		return c.html(
			renderHtmlPage(
				'Disiscrizione completata',
				`L'indirizzo ${payload.email} è stato rimosso dalla lista newsletter di Eureka 2100!. Puoi riattivare le comunicazioni in qualsiasi momento dal tuo profilo.`
			),
			200
		);
	});

	router.post('/', async (c) => {
		let token = c.req.query('token') ?? '';
		if (!token) {
			const contentType = c.req.header('content-type') ?? '';
			if (contentType.includes('application/json')) {
				const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
				if (body && typeof body.token === 'string') {
					token = body.token;
				}
			} else if (contentType.includes('application/x-www-form-urlencoded')) {
				const body = await c.req.parseBody().catch(() => null);
				const parsedToken = body && 'token' in body ? body.token : undefined;
				if (typeof parsedToken === 'string') {
					token = parsedToken;
				}
			}
		}

		const payload = verifyUnsubscribeToken(token, deps.secret);
		if (!payload) {
			return c.json({ error: { code: 'INVALID_TOKEN', message: 'Token non valido' } }, 400);
		}

		await deps.userRepository.updatePreferences(payload.userId, { marketingOptIn: false });
		return c.json({ unsubscribed: true, email: payload.email }, 200);
	});

	router.post('/by-email', async (c) => {
		const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
		if (!checkRateLimit(forwarded)) {
			return c.json(
				{
					error: {
						code: 'RATE_LIMITED',
						message: 'Troppe richieste in poco tempo. Riprova tra qualche minuto.'
					}
				},
				429
			);
		}

		const rawBody = await c.req.json().catch(() => null);
		const parsed = byEmailSchema.safeParse(rawBody);
		if (!parsed.success) {
			return c.json(
				{
					error: {
						code: 'VALIDATION_ERROR',
						message: parsed.error.issues[0]?.message ?? 'Indirizzo email non valido'
					}
				},
				400
			);
		}

		if (parsed.data.website && parsed.data.website.trim().length > 0) {
			return c.json(
				{
					unsubscribed: true,
					message:
						"Se l'indirizzo email era presente nella nostra lista marketing, è stato disiscritto correttamente."
				},
				200
			);
		}

		const existing = await deps.userRepository.findByEmail(parsed.data.email);
		if (existing && existing.marketingOptIn) {
			await deps.userRepository.updatePreferences(existing.id, { marketingOptIn: false });
		}

		// Anti-enumeration response: always acknowledge cleanly without disclosing account existence
		return c.json(
			{
				unsubscribed: true,
				message:
					"Se l'indirizzo email era presente nella nostra lista marketing, è stato disiscritto correttamente."
			},
			200
		);
	});

	return router;
}
