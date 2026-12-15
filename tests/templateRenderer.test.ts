import { describe, expect, it } from 'vitest';
import {
	extractTemplateVariables,
	htmlToPlainText,
	renderEmailTemplate,
	sanitizeUploadedEmailHtml,
	slugifyTemplateName
} from '../src/lib/templateRenderer.js';

describe('templateRenderer', () => {
	it('extracts unique normalized variables from HTML templates', () => {
		const html = '<p>Ciao {{ nickname }}, {{name}} ({{ NICKNAME }}) - {{unsubscribe_url}}</p>';
		expect(extractTemplateVariables(html)).toEqual(['nickname', 'name', 'unsubscribe_url']);
	});

	it('strips scripts, iframes, inline event handlers and javascript: URIs while keeping email styles', () => {
		const raw = [
			'<!DOCTYPE html><html><head><style>.btn{color:#fff}</style></head>',
			'<body onload="evil()">',
			'<script>alert(1)</script>',
			'<iframe src="https://evil.example"></iframe>',
			'<a href="javascript:alert(2)" onclick="steal()">Link</a>',
			'<p class="btn">Ciao {{nickname}}</p>',
			'</body></html>'
		].join('');

		const clean = sanitizeUploadedEmailHtml(raw);
		expect(clean).not.toContain('<script');
		expect(clean).not.toContain('<iframe');
		expect(clean).not.toContain('onload=');
		expect(clean).not.toContain('onclick=');
		expect(clean).not.toContain('javascript:');
		expect(clean).toContain('<style>.btn{color:#fff}</style>');
		expect(clean).toContain('Ciao {{nickname}}');
	});

	it('substitutes variables with HTML escaping and auto-injects GDPR unsubscribe button when missing', () => {
		const raw = '<html><body><h1>Ciao {{nickname}}</h1><p>Email: {{email}}</p></body></html>';
		const rendered = renderEmailTemplate(raw, {
			nickname: '<Marco>',
			email: 'marco@example.com',
			unsubscribeUrl: 'https://www.console-eureka-2100.com/disiscrizione?token=abc',
			unsubscribeFormUrl: 'https://www.console-eureka-2100.com/disiscrizione',
			siteUrl: 'https://www.console-eureka-2100.com',
			year: '2026'
		});

		expect(rendered.injectedUnsubscribeFooter).toBe(true);
		expect(rendered.html).toContain('&lt;Marco&gt;');
		expect(rendered.html).toContain('Disiscriviti');
		expect(rendered.html).toContain('https://www.console-eureka-2100.com/disiscrizione?token=abc');
		expect(rendered.text).toContain('Disiscriviti subito:');
	});

	it('does not inject duplicate footer when template already includes {{unsubscribe_url}}', () => {
		const raw = '<p>Ciao {{nickname}}</p><a href="{{unsubscribe_url}}">Esci</a>';
		const rendered = renderEmailTemplate(raw, {
			nickname: 'Elena',
			email: 'elena@example.com',
			unsubscribeUrl: 'https://www.console-eureka-2100.com/disiscrizione?token=xyz',
			unsubscribeFormUrl: 'https://www.console-eureka-2100.com/disiscrizione'
		});

		expect(rendered.injectedUnsubscribeFooter).toBe(false);
		expect(rendered.html).toContain(
			'href="https://www.console-eureka-2100.com/disiscrizione?token=xyz"'
		);
	});

	it('generates clean plain text and slugs', () => {
		expect(htmlToPlainText('<style>.a{}</style><h1>Titolo</h1><p>Uno &amp; Due</p>')).toBe(
			'Titolo\nUno & Due'
		);
		expect(slugifyTemplateName('Promo Natale 2026 — Speciale!')).toBe('promo-natale-2026-speciale');
	});
});
