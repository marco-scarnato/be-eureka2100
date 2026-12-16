import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendNewsletterBatch, sendOtpEmail } from '../src/lib/email.js';

describe('email OTP sender', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('logs OTP to console when RESEND_API_KEY is not configured', async () => {
		const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
		const fetchMock = vi.fn();

		await sendOtpEmail(
			{ to: 'local@example.com', otp: '123456', type: 'email-verification' },
			{ apiKey: '', from: 'Eureka 2100! <noreply@console-eureka-2100.com>', fetchFn: fetchMock }
		);

		expect(fetchMock).not.toHaveBeenCalled();
		expect(infoSpy).toHaveBeenCalledWith(
			'[be-eureka2100][DEV EMAIL OTP] to=local@example.com type=email-verification otp=123456'
		);
	});

	it('sends transactional email via Resend API when API key is present', async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(
			new Response(JSON.stringify({ id: 'email_123' }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			})
		);

		await sendOtpEmail(
			{ to: 'marco@example.com', otp: '654321', type: 'email-verification' },
			{
				apiKey: 're_test_key',
				from: 'Eureka 2100! <noreply@console-eureka-2100.com>',
				fetchFn: fetchMock
			}
		);

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe('https://api.resend.com/emails');
		expect(init.method).toBe('POST');
		expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test_key');

		const body = JSON.parse(String(init.body)) as {
			from: string;
			to: string[];
			subject: string;
			text: string;
			html: string;
		};
		expect(body.from).toBe('Eureka 2100! <noreply@console-eureka-2100.com>');
		expect(body.to).toEqual(['marco@example.com']);
		expect(body.subject).toContain('654321');
		expect(body.html).toContain('654321');
		expect(body.text).toContain('654321');
	});

	it('throws when Resend responds with non-2xx status', async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(new Response('Forbidden', { status: 403 }));

		await expect(
			sendOtpEmail(
				{ to: 'marco@example.com', otp: '111222', type: 'email-verification' },
				{
					apiKey: 're_bad_key',
					from: 'Eureka 2100! <noreply@console-eureka-2100.com>',
					fetchFn: fetchMock
				}
			)
		).rejects.toThrow('Resend API error (403): Forbidden');
	});
});

describe('newsletter batch sender', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('sends immediate newsletter messages via POST https://api.resend.com/emails/batch', async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(
			new Response(JSON.stringify({ data: [{ id: 'email_1' }, { id: 'email_2' }] }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			})
		);

		const result = await sendNewsletterBatch(
			[
				{
					to: 'alice@example.com',
					subject: 'Novità Eureka 2100',
					bodyHtml: '<p>Ciao Alice!</p>',
					bodyText: 'Ciao Alice!',
					nickname: 'Alice',
					unsubscribeUrl: 'https://www.console-eureka-2100.com/disiscrizione?token=tok1'
				},
				{
					to: 'bob@example.com',
					subject: 'Novità Eureka 2100',
					bodyHtml: '<p>Ciao Bob!</p>',
					bodyText: 'Ciao Bob!',
					nickname: 'Bob',
					unsubscribeUrl: 'https://www.console-eureka-2100.com/disiscrizione?token=tok2'
				}
			],
			{
				apiKey: 're_test_key',
				from: 'Eureka 2100! <noreply@console-eureka-2100.com>',
				fetchFn: fetchMock
			}
		);

		expect(result).toEqual({
			sentCount: 2,
			failedCount: 0,
			errors: [],
			batchIds: ['email_1', 'email_2']
		});
		expect(fetchMock).toHaveBeenCalledTimes(1);

		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe('https://api.resend.com/emails/batch');
		expect(init.method).toBe('POST');
		const payload = JSON.parse(String(init.body)) as Array<Record<string, unknown>>;
		expect(payload).toHaveLength(2);
		expect(payload[0]?.to).toEqual(['alice@example.com']);
		expect(payload[0]).not.toHaveProperty('scheduled_at');
		expect(payload[1]?.to).toEqual(['bob@example.com']);
		expect(payload[1]).not.toHaveProperty('scheduled_at');
	});

	it('captures batch HTTP errors cleanly without throwing', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response('{"message":"Invalid domain"}', { status: 403 }));

		const result = await sendNewsletterBatch(
			[
				{
					to: 'alice@example.com',
					subject: 'Test',
					bodyHtml: '<p>Ciao</p>',
					bodyText: 'Ciao',
					nickname: 'Alice',
					unsubscribeUrl: 'https://www.console-eureka-2100.com/disiscrizione?token=tok1'
				}
			],
			{
				apiKey: 're_test_key',
				from: 'Eureka 2100! <noreply@console-eureka-2100.com>',
				fetchFn: fetchMock
			}
		);

		expect(result.sentCount).toBe(0);
		expect(result.failedCount).toBe(1);
		expect(result.errors).toEqual(['Resend batch HTTP 403: {"message":"Invalid domain"}']);
	});

	it('sends scheduled newsletter messages individually via POST https://api.resend.com/emails with scheduled_at', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ id: 'sched_1' }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			)
			.mockResolvedValueOnce(new Response('{"message":"Rate limit"}', { status: 429 }));

		const scheduledAt = '2026-12-17T10:00:00.000Z';
		const result = await sendNewsletterBatch(
			[
				{
					to: 'alice@example.com',
					subject: 'Campagna pianificata',
					bodyHtml: '<p>A domani!</p>',
					bodyText: 'A domani!',
					nickname: 'Alice',
					unsubscribeUrl: 'https://www.console-eureka-2100.com/disiscrizione?token=tok1',
					scheduledAt
				},
				{
					to: 'bob@example.com',
					subject: 'Campagna pianificata',
					bodyHtml: '<p>A domani!</p>',
					bodyText: 'A domani!',
					nickname: 'Bob',
					unsubscribeUrl: 'https://www.console-eureka-2100.com/disiscrizione?token=tok2',
					scheduledAt
				}
			],
			{
				apiKey: 're_test_key',
				from: 'Eureka 2100! <noreply@console-eureka-2100.com>',
				fetchFn: fetchMock,
				scheduledRequestDelayMs: 0
			}
		);

		expect(fetchMock).toHaveBeenCalledTimes(2);
		const [url1, init1] = fetchMock.mock.calls[0] as [string, RequestInit];
		const [url2, init2] = fetchMock.mock.calls[1] as [string, RequestInit];
		expect(url1).toBe('https://api.resend.com/emails');
		expect(url2).toBe('https://api.resend.com/emails');

		const body1 = JSON.parse(String(init1.body)) as Record<string, unknown>;
		const body2 = JSON.parse(String(init2.body)) as Record<string, unknown>;
		expect(body1.to).toEqual(['alice@example.com']);
		expect(body1.scheduled_at).toBe(scheduledAt);
		expect(body2.to).toEqual(['bob@example.com']);
		expect(body2.scheduled_at).toBe(scheduledAt);

		expect(result).toEqual({
			sentCount: 1,
			failedCount: 1,
			errors: ['Resend email HTTP 429 (bob@example.com): {"message":"Rate limit"}'],
			batchIds: ['sched_1']
		});
	});
});
