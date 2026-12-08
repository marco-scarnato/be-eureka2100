import type { Context } from 'hono';
import { z } from 'zod';
import { AppError } from './errors.js';

export const NICKNAME_REGEX = /^[a-zA-Z0-9_-]{3,20}$/;

export const nicknameSchema = z
	.string()
	.trim()
	.min(3, 'Il nickname deve avere almeno 3 caratteri')
	.max(20, 'Il nickname può avere al massimo 20 caratteri')
	.regex(NICKNAME_REGEX, 'Il nickname può contenere solo lettere, numeri, _ e -');

export function sanitizeNicknameBase(raw: string | undefined | null): string {
	const cleaned = (raw ?? '')
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-zA-Z0-9_-]/g, '')
		.slice(0, 14);
	return cleaned.length >= 3 ? cleaned : 'player';
}

export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
	c: Context,
	schema: TSchema
): Promise<z.infer<TSchema>> {
	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		throw new AppError(400, 'INVALID_JSON', 'Body JSON non valido o mancante');
	}
	return schema.parse(body);
}
