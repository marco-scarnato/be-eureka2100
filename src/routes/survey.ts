import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import type { SurveyRepository } from '../repositories/surveyRepository.js';

export interface SurveyRouteDeps {
	surveyRepository: SurveyRepository;
	requireAdmin: MiddlewareHandler;
}

const recordSurveySchema = z.object({
	questionId: z
		.string()
		.trim()
		.min(1)
		.max(64)
		.regex(/^[a-z0-9-]+$/i),
	answer: z.string().trim().min(1).max(80),
	matchedLabel: z.string().trim().min(1).max(80).optional(),
	source: z.enum(['gameplay', 'postgame']).default('gameplay')
});

export function createSurveyRouter(deps: SurveyRouteDeps): Hono {
	const router = new Hono();

	router.post('/responses', async (c) => {
		let rawBody: unknown;
		try {
			rawBody = await c.req.json();
		} catch {
			throw new AppError(400, 'INVALID_JSON', 'Corpo JSON non valido');
		}

		const parsed = recordSurveySchema.parse(rawBody);
		const outcome = await deps.surveyRepository.recordResponse({
			questionId: parsed.questionId,
			rawAnswer: parsed.answer,
			matchedLabel: parsed.matchedLabel,
			source: parsed.source
		});

		return c.json(outcome, 200);
	});

	router.get('/stats/:questionId', async (c) => {
		const { questionId } = c.req.param();
		if (!/^[a-z0-9-]+$/i.test(questionId) || questionId.length > 64) {
			throw new AppError(400, 'INVALID_QUESTION_ID', 'ID domanda non valido');
		}

		const stats = await deps.surveyRepository.getQuestionStats(questionId);
		return c.json(stats, 200);
	});

	router.get('/export', deps.requireAdmin, async (c) => {
		const questions = await deps.surveyRepository.exportAllStats();
		return c.json(
			{
				generatedAt: new Date().toISOString(),
				totalQuestions: questions.length,
				questions
			},
			200
		);
	});

	return router;
}
