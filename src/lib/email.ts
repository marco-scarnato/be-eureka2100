import { getEnv } from '../config/env.js';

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

export interface NewsletterEmailMessage {
	to: string;
	subject: string;
	previewText?: string | null;
	bodyHtml: string;
	bodyText: string;
	nickname: string;
	unsubscribeUrl: string;
}

export interface NewsletterBatchResult {
	sentCount: number;
	failedCount: number;
	errors: string[];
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

export async function sendNewsletterBatch(
	messages: NewsletterEmailMessage[],
	options: SendOtpEmailOptions = {}
): Promise<NewsletterBatchResult> {
	if (messages.length === 0) {
		return { sentCount: 0, failedCount: 0, errors: [] };
	}

	const env = options.apiKey !== undefined && options.from !== undefined ? null : getEnv();
	const apiKey = options.apiKey !== undefined ? options.apiKey : env?.RESEND_API_KEY;
	const from = options.from ?? env?.EMAIL_FROM ?? 'Eureka 2100! <noreply@console-eureka-2100.com>';
	const fetchImpl = options.fetchFn ?? fetch;

	if (!apiKey) {
		console.info(
			`[be-eureka2100][DEV NEWSLETTER BATCH] count=${messages.length} firstTo=${messages[0]?.to} subject="${messages[0]?.subject}"`
		);
		return { sentCount: messages.length, failedCount: 0, errors: [] };
	}

	let sentCount = 0;
	let failedCount = 0;
	const errors: string[] = [];

	const CHUNK_SIZE = 100;
	for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
		const chunk = messages.slice(i, i + CHUNK_SIZE);
		const payload = chunk.map((msg) => ({
			from,
			to: [msg.to],
			subject: msg.subject,
			html: renderNewsletterHtml({
				subject: msg.subject,
				previewText: msg.previewText ?? null,
				bodyHtml: msg.bodyHtml,
				nickname: msg.nickname,
				unsubscribeUrl: msg.unsubscribeUrl
			}),
			text: `${msg.bodyText}\n\n---\nPer non ricevere più email: ${msg.unsubscribeUrl}`,
			headers: {
				'List-Unsubscribe': `<${msg.unsubscribeUrl}>`,
				'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
			}
		}));

		try {
			const response = await fetchImpl('https://api.resend.com/batch', {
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
				sentCount += chunk.length;
			}
		} catch (err) {
			failedCount += chunk.length;
			errors.push(err instanceof Error ? err.message : String(err));
		}
	}

	return { sentCount, failedCount, errors };
}
