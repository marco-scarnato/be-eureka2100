import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendOtpEmail } from '../src/lib/email.js';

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
