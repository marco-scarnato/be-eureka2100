import { getEnv } from '../config/env.js';
import { isFullHtmlDocument, renderEmailTemplate } from './templateRenderer.js';

export type OtpEmailType = 'sign-in' | 'email-verification' | 'forget-password' | 'change-email';

export interface SendOtpEmailInput {
	to: string;
	otp: string;
	type: OtpEmailType;
}

export interface SendOtpEmailOptions {
	apiKey?: string | undefined;
	from?: string;
	fetchFn?: typeof fetch;
}

function getEmailCopy(
	otp: string,
	type: OtpEmailType
): {
	subject: string;
	heading: string;
	intro: string;
} {
	if (type === 'forget-password') {
		return {
			subject: `${otp} — Ripristino password su Eureka 2100!`,
			heading: 'Ripristina la tua password',
			intro: 'Usa questo codice a 6 cifre per confermare il ripristino della password:'
		};
	}
	return {
		subject: `${otp} — Conferma la tua email su Eureka 2100!`,
		heading: 'Conferma il tuo profilo su Eureka 2100!',
		intro:
			'Inserisci questo codice a 6 cifre nella schermata di registrazione per attivare il tuo account:'
	};
}

export async function sendOtpEmail(
	input: SendOtpEmailInput,
	options: SendOtpEmailOptions = {}
): Promise<void> {
	const env = options.apiKey !== undefined && options.from !== undefined ? null : getEnv();
	const apiKey = options.apiKey !== undefined ? options.apiKey : env?.RESEND_API_KEY;
	const from = options.from ?? env?.EMAIL_FROM ?? 'Eureka 2100! <noreply@console-eureka-2100.com>';
	const fetchImpl = options.fetchFn ?? fetch;

	if (!apiKey) {
		console.info(
			`[be-eureka2100][DEV EMAIL OTP] to=${input.to} type=${input.type} otp=${input.otp}`
		);
		return;
	}

	const { subject, heading, intro } = getEmailCopy(input.otp, input.type);

	const text = `${heading}\n\n${intro}\n\n${input.otp}\n\nIl codice scade tra 10 minuti. Se non hai richiesto tu questa operazione, puoi ignorare questa email.`;
	const html = [
		'<div style="font-family:Inter,system-ui,sans-serif;background:#070a12;color:#eef4ff;padding:24px;border-radius:12px;max-width:480px;margin:0 auto;border:1px solid #23304f;">',
		`<h1 style="margin:0 0 12px;font-size:20px;color:#7dd3fc;">${heading}</h1>`,
		`<p style="margin:0 0 18px;font-size:15px;line-height:1.5;color:#eef4ff;">${intro}</p>`,
		`<div style="font-size:32px;font-weight:700;letter-spacing:0.24em;text-align:center;padding:14px 16px;background:#101626;border:1px solid #38bdf8;border-radius:8px;color:#7dd3fc;">${input.otp}</div>`,
		'<p style="margin:18px 0 0;font-size:13px;line-height:1.45;color:#94a3b8;">Il codice scade tra 10 minuti. Se non hai richiesto tu questa operazione, puoi ignorare questa email.</p>',
		'</div>'
	].join('');

	const response = await fetchImpl('https://api.resend.com/emails', {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${apiKey}`,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			from,
			to: [input.to],
			subject,
			html,
			text
		})
	});

	if (!response.ok) {
		const errBody = await response.text().catch(() => '');
		throw new Error(`Resend API error (${response.status}): ${errBody}`);
	}
}

export interface SendPasswordResetEmailInput {
	to: string;
	resetUrl: string;
	nickname?: string | null;
}

export async function sendPasswordResetEmail(
	input: SendPasswordResetEmailInput,
	options: SendOtpEmailOptions = {}
): Promise<void> {
	const env = options.apiKey !== undefined && options.from !== undefined ? null : getEnv();
	const apiKey = options.apiKey !== undefined ? options.apiKey : env?.RESEND_API_KEY;
	const from = options.from ?? env?.EMAIL_FROM ?? 'Eureka 2100! <noreply@console-eureka-2100.com>';
	const fetchImpl = options.fetchFn ?? fetch;

	if (!apiKey) {
		console.info(`[be-eureka2100][DEV PASSWORD RESET] to=${input.to} url=${input.resetUrl}`);
		return;
	}

	const safeName = input.nickname ? escapeHtml(input.nickname) : 'giocatore';
	const safeUrl = escapeHtml(input.resetUrl);
	const subject = 'Reimposta la tua password su Eureka 2100!';
	const text = `Ciao ${input.nickname || 'giocatore'},\n\nAbbiamo ricevuto una richiesta per reimpostare la password del tuo account su Eureka 2100!.\n\nApri questo link per scegliere una nuova password (valido per 1 ora):\n${input.resetUrl}\n\nSe non hai richiesto tu il ripristino, puoi ignorare questa email.`;
	const html = [
		'<div style="font-family:Inter,system-ui,sans-serif;background:#070a12;color:#eef4ff;padding:28px 20px;">',
		'<div style="max-width:520px;margin:0 auto;background:#101626;border:1px solid #23304f;border-top:3px solid #38bdf8;border-radius:14px;padding:28px;">',
		'<div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#7dd3fc;margin-bottom:10px;">Eureka 2100! · Sicurezza Account</div>',
		'<h1 style="margin:0 0 12px;font-size:21px;color:#f8fafc;">Reimposta la tua password</h1>',
		`<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#cbd5e1;">Ciao <strong style="color:#f8fafc;">@${safeName}</strong>, abbiamo ricevuto una richiesta di ripristino della password per il tuo account.</p>`,
		`<p style="margin:22px 0;text-align:center;"><a href="${safeUrl}" style="display:inline-block;padding:13px 24px;border-radius:10px;background:#38bdf8;color:#070a12;font-weight:700;font-size:15px;text-decoration:none;">Scegli una nuova password</a></p>`,
		'<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#94a3b8;">Il link scade tra 60 minuti. Se il pulsante non funziona, copia e incolla questo indirizzo nel browser:</p>',
		`<p style="margin:8px 0 0;font-size:12px;word-break:break-all;color:#7dd3fc;">${safeUrl}</p>`,
		'<p style="margin:18px 0 0;font-size:12px;color:#64748b;">Se non hai richiesto tu questa operazione, ignora pure questa email: la tua password attuale resterà invariata.</p>',
		'</div>',
		'</div>'
	].join('');

	const response = await fetchImpl('https://api.resend.com/emails', {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${apiKey}`,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			from,
			to: [input.to],
			subject,
			html,
			text
		})
	});

	if (!response.ok) {
		const errBody = await response.text().catch(() => '');
		throw new Error(`Resend API error (${response.status}): ${errBody}`);
	}
}

export interface NewsletterEmailMessage {
	to: string;
	subject: string;
	previewText?: string | null;
	bodyHtml: string;
	bodyText: string;
	nickname: string;
	name?: string;
	unsubscribeUrl: string;
	listUnsubscribeUrl?: string;
	unsubscribeFormUrl?: string;
	siteUrl?: string;
	scheduledAt?: string | null;
}

export interface NewsletterBatchResult {
	sentCount: number;
	failedCount: number;
	errors: string[];
	batchIds?: string[];
}

function escapeHtml(text: string): string {
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

export function renderNewsletterHtml(input: {
	subject: string;
	previewText?: string | null;
	bodyHtml: string;
	nickname: string;
	unsubscribeUrl: string;
}): string {
	const safeSubject = escapeHtml(input.subject);
	const safePreview = input.previewText ? escapeHtml(input.previewText) : '';
	const safeNickname = escapeHtml(input.nickname);
	const safeUnsubscribe = escapeHtml(input.unsubscribeUrl);

	return [
		'<div style="font-family:Inter,system-ui,sans-serif;background:#070a12;color:#eef4ff;padding:28px 20px;">',
		safePreview
			? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreview}</div>`
			: '',
		'<div style="max-width:600px;margin:0 auto;background:#101626;border:1px solid #23304f;border-radius:14px;padding:28px;">',
		'<div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#7dd3fc;margin-bottom:10px;">Eureka 2100! · Newsletter</div>',
		`<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;color:#f8fafc;">${safeSubject}</h1>`,
		`<p style="margin:0 0 14px;font-size:14px;color:#94a3b8;">Ciao <strong style="color:#eef4ff;">@${safeNickname}</strong>,</p>`,
		`<div style="font-size:15px;line-height:1.65;color:#e2e8f0;">${input.bodyHtml}</div>`,
		'<hr style="border:0;border-top:1px solid #23304f;margin:26px 0 16px;" />',
		'<p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8;">',
		'Ricevi questa email perché hai acconsentito alle comunicazioni su Eureka 2100!. ',
		`<a href="${safeUnsubscribe}" style="color:#7dd3fc;text-decoration:underline;">Disiscriviti con un clic</a> `,
		'oppure gestisci le preferenze dal tuo account.',
		'</p>',
		'</div>',
		'</div>'
	].join('');
}

export interface SendNewsletterOptions extends SendOtpEmailOptions {
	scheduledRequestDelayMs?: number;
}

interface ResendEmailPayload {
	from: string;
	to: string[];
	subject: string;
	html: string;
	text: string;
	scheduled_at?: string;
	headers: {
		'List-Unsubscribe': string;
		'List-Unsubscribe-Post': string;
	};
}

function buildNewsletterEmailPayload(
	msg: NewsletterEmailMessage,
	from: string,
	includeScheduledAt: boolean
): ResendEmailPayload {
	const siteUrl = msg.siteUrl ?? 'https://www.console-eureka-2100.com';
	const unsubscribeFormUrl = msg.unsubscribeFormUrl ?? `${siteUrl}/disiscrizione`;
	const useRawTemplate =
		isFullHtmlDocument(msg.bodyHtml) || /\{\{\s*[a-zA-Z0-9_]+\s*\}\}/.test(msg.bodyHtml);

	let finalHtml: string;
	let finalText: string;

	if (useRawTemplate) {
		const rendered = renderEmailTemplate(msg.bodyHtml, {
			nickname: msg.nickname,
			name: msg.name ?? msg.nickname,
			email: msg.to,
			unsubscribeUrl: msg.unsubscribeUrl,
			unsubscribeFormUrl,
			siteUrl
		});
		finalHtml = rendered.html;
		finalText = rendered.text;
	} else {
		finalHtml = renderNewsletterHtml({
			subject: msg.subject,
			previewText: msg.previewText ?? null,
			bodyHtml: msg.bodyHtml,
			nickname: msg.nickname,
			unsubscribeUrl: msg.unsubscribeUrl
		});
		finalText = `${msg.bodyText}\n\n---\nPer non ricevere più email: ${msg.unsubscribeUrl}\nOppure gestisci con la tua email: ${unsubscribeFormUrl}`;
	}

	return {
		from,
		to: [msg.to],
		subject: msg.subject,
		html: finalHtml,
		text: finalText,
		...(includeScheduledAt && msg.scheduledAt ? { scheduled_at: msg.scheduledAt } : {}),
		headers: {
			'List-Unsubscribe': `<${msg.listUnsubscribeUrl ?? msg.unsubscribeUrl}>`,
			'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
		}
	};
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendNewsletterBatch(
	messages: NewsletterEmailMessage[],
	options: SendNewsletterOptions = {}
): Promise<NewsletterBatchResult> {
	if (messages.length === 0) {
		return { sentCount: 0, failedCount: 0, errors: [] };
	}

	const env = options.apiKey !== undefined && options.from !== undefined ? null : getEnv();
	const apiKey = options.apiKey !== undefined ? options.apiKey : env?.RESEND_API_KEY;
	const from = options.from ?? env?.EMAIL_FROM ?? 'Eureka 2100! <noreply@console-eureka-2100.com>';
	const fetchImpl = options.fetchFn ?? fetch;
	const scheduledDelayMs = options.scheduledRequestDelayMs ?? 550;

	if (!apiKey) {
		console.info(
			`[be-eureka2100][DEV NEWSLETTER BATCH] count=${messages.length} firstTo=${messages[0]?.to} subject="${messages[0]?.subject}"`
		);
		return { sentCount: messages.length, failedCount: 0, errors: [] };
	}

	let sentCount = 0;
	let failedCount = 0;
	const errors: string[] = [];
	const batchIds: string[] = [];

	const immediateMessages = messages.filter((msg) => !msg.scheduledAt);
	const scheduledMessages = messages.filter((msg) => Boolean(msg.scheduledAt));

	const CHUNK_SIZE = 100;
	for (let i = 0; i < immediateMessages.length; i += CHUNK_SIZE) {
		const chunk = immediateMessages.slice(i, i + CHUNK_SIZE);
		const payload = chunk.map((msg) => buildNewsletterEmailPayload(msg, from, false));

		try {
			const response = await fetchImpl('https://api.resend.com/emails/batch', {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${apiKey}`,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(payload)
			});

			if (!response.ok) {
				const errBody = await response.text().catch(() => '');
				failedCount += chunk.length;
				errors.push(`Resend batch HTTP ${response.status}: ${errBody}`);
			} else {
				const parsed = (await response.json().catch(() => null)) as {
					data?: Array<{ id?: string }>;
				} | null;
				if (Array.isArray(parsed?.data)) {
					for (const item of parsed.data) {
						if (typeof item.id === 'string') {
							batchIds.push(item.id);
						}
					}
				}
				sentCount += chunk.length;
			}
		} catch (err) {
			failedCount += chunk.length;
			errors.push(err instanceof Error ? err.message : String(err));
		}
	}

	// Resend's POST /emails/batch does not support scheduled_at; scheduled emails must use POST /emails
	for (let i = 0; i < scheduledMessages.length; i += 1) {
		if (i > 0 && scheduledDelayMs > 0) {
			await sleep(scheduledDelayMs);
		}
		const msg = scheduledMessages[i]!;
		const payload = buildNewsletterEmailPayload(msg, from, true);

		try {
			const response = await fetchImpl('https://api.resend.com/emails', {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${apiKey}`,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(payload)
			});

			if (!response.ok) {
				const errBody = await response.text().catch(() => '');
				failedCount += 1;
				errors.push(`Resend email HTTP ${response.status} (${msg.to}): ${errBody}`);
			} else {
				const parsed = (await response.json().catch(() => null)) as { id?: string } | null;
				if (typeof parsed?.id === 'string') {
					batchIds.push(parsed.id);
				}
				sentCount += 1;
			}
		} catch (err) {
			failedCount += 1;
			errors.push(
				`Resend email error (${msg.to}): ${err instanceof Error ? err.message : String(err)}`
			);
		}
	}

	return { sentCount, failedCount, errors, batchIds };
}
