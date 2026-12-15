export interface EmailTemplateVars {
	nickname: string;
	name?: string;
	email: string;
	unsubscribeUrl: string;
	unsubscribeFormUrl: string;
	siteUrl?: string;
	year?: string;
}

export interface RenderedEmailTemplate {
	html: string;
	text: string;
	injectedUnsubscribeFooter: boolean;
}

const PLACEHOLDER_REGEX = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export const SUPPORTED_TEMPLATE_VARIABLES = [
	'nickname',
	'name',
	'email',
	'unsubscribe_url',
	'unsubscribe_form_url',
	'site_url',
	'year'
] as const;

function escapeHtml(raw: string): string {
	return raw
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

function safeHref(url: string): string {
	const trimmed = url.trim();
	if (/^https?:\/\//i.test(trimmed)) {
		return escapeHtml(trimmed);
	}
	return 'https://www.console-eureka-2100.com';
}

/**
 * Extracts unique {{variable}} placeholder keys declared inside an HTML template.
 */
export function extractTemplateVariables(html: string): string[] {
	const found = new Set<string>();
	for (const match of html.matchAll(PLACEHOLDER_REGEX)) {
		const key = match[1]?.trim().toLowerCase();
		if (key) {
			found.add(key);
		}
	}
	return [...found];
}

/**
 * Strips executable elements, inline event handlers, and javascript: URIs
 * while keeping full HTML email structure (<head>, <style>, tables, inline CSS).
 */
export function sanitizeUploadedEmailHtml(rawHtml: string): string {
	let cleaned = rawHtml.trim();

	// Remove script, iframe, object, embed, form, meta refresh tags
	cleaned = cleaned
		.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
		.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
		.replace(/<(?:object|embed|applet|base)\b[^>]*>[\s\S]*?<\/(?:object|embed|applet|base)>/gi, '')
		.replace(/<(?:script|iframe|object|embed|applet|base)\b[^>]*\/?>/gi, '')
		.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '');

	// Remove inline JS event handlers (onclick, onerror, onload, ...)
	cleaned = cleaned.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

	// Neutralize javascript: / vbscript: / data:text/html URIs in href/src
	cleaned = cleaned.replace(
		/\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
		'$1=$2#$2'
	);

	return cleaned;
}

export function isFullHtmlDocument(html: string): boolean {
	return /<!doctype\s+html|<html\b/i.test(html);
}

function buildComplianceFooter(unsubscribeUrl: string, unsubscribeFormUrl: string): string {
	const safeUnsub = safeHref(unsubscribeUrl);
	const safeForm = safeHref(unsubscribeFormUrl);
	return [
		'<div style="max-width:600px;margin:24px auto 0;padding:18px 20px;border-top:1px solid #23304f;font-family:Inter,system-ui,-apple-system,sans-serif;text-align:center;color:#94a3b8;font-size:12px;line-height:1.6;">',
		'<p style="margin:0 0 12px;">Ricevi questa email perché hai acconsentito alle comunicazioni marketing di Eureka 2100!.</p>',
		`<a href="${safeUnsub}" style="display:inline-block;padding:10px 18px;border-radius:8px;border:1px solid #38bdf8;color:#7dd3fc;text-decoration:none;font-weight:600;font-size:13px;">Disiscriviti</a>`,
		`<p style="margin:12px 0 0;font-size:11px;color:#64748b;">In alternativa puoi gestire o revocare la tua iscrizione inserendo la tua email su <a href="${safeForm}" style="color:#7dd3fc;text-decoration:underline;">${safeForm}</a>.</p>`,
		'</div>'
	].join('');
}

export function htmlToPlainText(html: string): string {
	return html
		.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
		.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, ' ')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/(?:p|div|li|tr|h[1-6]|section|article)>/gi, '\n')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/gi, ' ')
		.replace(/&amp;/gi, '&')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n[ \t]+/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.replace(/[ \t]{2,}/g, ' ')
		.trim();
}

/**
 * Renders an uploaded HTML email template with recipient data, guarantees an
 * unsubscribe button/link is present for GDPR compliance, and builds a plain-text fallback.
 */
export function renderEmailTemplate(
	rawHtml: string,
	vars: EmailTemplateVars
): RenderedEmailTemplate {
	const sanitized = sanitizeUploadedEmailHtml(rawHtml);
	const siteUrl = vars.siteUrl ?? 'https://www.console-eureka-2100.com';
	const year = vars.year ?? String(new Date().getUTCFullYear());

	const valueMap: Record<string, string> = {
		nickname: escapeHtml(vars.nickname),
		name: escapeHtml(vars.name?.trim() || vars.nickname),
		email: escapeHtml(vars.email),
		unsubscribe_url: safeHref(vars.unsubscribeUrl),
		unsubscribe_form_url: safeHref(vars.unsubscribeFormUrl),
		site_url: safeHref(siteUrl),
		year: escapeHtml(year)
	};

	const hadUnsubscribePlaceholder = /\{\{\s*(?:unsubscribe_url|unsubscribe_form_url)\s*\}\}/i.test(
		sanitized
	);

	let renderedHtml = sanitized.replace(PLACEHOLDER_REGEX, (fullMatch, rawKey: string) => {
		const key = rawKey.trim().toLowerCase();
		return key in valueMap ? valueMap[key]! : fullMatch;
	});

	let injectedUnsubscribeFooter = false;
	if (!hadUnsubscribePlaceholder) {
		const footer = buildComplianceFooter(vars.unsubscribeUrl, vars.unsubscribeFormUrl);
		if (/<\/body>/i.test(renderedHtml)) {
			renderedHtml = renderedHtml.replace(/<\/body>/i, `${footer}</body>`);
		} else {
			renderedHtml = `${renderedHtml}\n${footer}`;
		}
		injectedUnsubscribeFooter = true;
	}

	const plainBody = htmlToPlainText(renderedHtml);
	const text = `${plainBody}\n\n---\nDisiscriviti subito: ${vars.unsubscribeUrl}\nOppure gestisci con la tua email: ${vars.unsubscribeFormUrl}`;

	return {
		html: renderedHtml,
		text,
		injectedUnsubscribeFooter
	};
}

export function slugifyTemplateName(name: string): string {
	const base = name
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
	return base || 'template';
}
