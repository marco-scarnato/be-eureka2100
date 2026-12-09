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
