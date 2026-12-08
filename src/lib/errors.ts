import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';

export class AppError extends Error {
	readonly status: ContentfulStatusCode;
	readonly code: string;
	readonly details?: unknown;

	constructor(status: ContentfulStatusCode, code: string, message: string, details?: unknown) {
		super(message);
		this.name = 'AppError';
		this.status = status;
		this.code = code;
		this.details = details;
	}
}

function isPgUniqueViolation(err: unknown): boolean {
	if (typeof err !== 'object' || err === null) {
		return false;
	}
	const candidate = err as { code?: unknown; cause?: { code?: unknown } };
	return candidate.code === '23505' || candidate.cause?.code === '23505';
}

export function handleAppError(err: unknown, c: Context): Response {
	if (err instanceof AppError) {
		return c.json(
			{
				error: {
					code: err.code,
					message: err.message,
					...(err.details !== undefined ? { details: err.details } : {})
				}
			},
			err.status
		);
	}

	if (err instanceof ZodError) {
		return c.json(
			{
				error: {
					code: 'VALIDATION_ERROR',
					message: 'Dati della richiesta non validi',
					details: err.issues.map((issue) => ({
						path: issue.path.join('.'),
						message: issue.message
					}))
				}
			},
			400
		);
	}

	if (isPgUniqueViolation(err)) {
		return c.json(
			{
				error: {
					code: 'CONFLICT',
					message: 'Valore già esistente'
				}
			},
			409
		);
	}

	console.error('[be-eureka2100] Unhandled error:', err);
	return c.json(
		{
			error: {
				code: 'INTERNAL_ERROR',
				message: 'Errore interno del server'
			}
		},
		500
	);
}
