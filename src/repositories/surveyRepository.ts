import { asc, desc, eq, sql } from 'drizzle-orm';
import { getDb, type AppDatabase } from '../db/index.js';
import { surveyAnswerBuckets } from '../db/schema.js';
import {
	findMatchingSurveyBucket,
	normalizeSurveyAnswer,
	type SurveyBucketCandidate
} from '../lib/surveyNormalizer.js';

export type SurveyResponseSource = 'gameplay' | 'postgame';

export interface RecordSurveyInput {
	questionId: string;
	rawAnswer: string;
	matchedLabel?: string | undefined;
	source: SurveyResponseSource;
}

export interface RecordSurveyOutcome {
	accepted: boolean;
	merged?: boolean;
	reason?: string;
	bucket?: {
		canonicalKey: string;
		displayLabel: string;
		votesCount: number;
	};
}

export interface SurveyStatEntry {
	id?: string;
	canonicalKey: string;
	displayLabel: string;
	votesCount: number;
	percent: number;
	aliases: string[];
	gameplayVotes: number;
	postgameVotes: number;
}

export interface SurveyQuestionStats {
	questionId: string;
	totalVotes: number;
	gameplayVotes: number;
	postgameVotes: number;
	uniqueAnswers: number;
	answers: SurveyStatEntry[];
}

export interface SurveyRepository {
	recordResponse(input: RecordSurveyInput): Promise<RecordSurveyOutcome>;
	getQuestionStats(questionId: string): Promise<SurveyQuestionStats>;
	exportAllStats(): Promise<SurveyQuestionStats[]>;
	deleteBucket(bucketId: string): Promise<boolean>;
}

const MAX_ALIASES_PER_BUCKET = 30;

export function buildQuestionStats(
	questionId: string,
	rows: Array<{
		id?: string;
		canonicalKey: string;
		displayLabel: string;
		aliases: string[];
		votesCount: number;
		gameplayVotes: number;
		postgameVotes: number;
	}>
): SurveyQuestionStats {
	const sorted = [...rows].sort((a, b) => b.votesCount - a.votesCount);
	const totalVotes = sorted.reduce((sum, r) => sum + r.votesCount, 0);
	const gameplayVotes = sorted.reduce((sum, r) => sum + r.gameplayVotes, 0);
	const postgameVotes = sorted.reduce((sum, r) => sum + r.postgameVotes, 0);
	return {
		questionId,
		totalVotes,
		gameplayVotes,
		postgameVotes,
		uniqueAnswers: sorted.length,
		answers: sorted.map((row) => ({
			...(row.id ? { id: row.id } : {}),
			canonicalKey: row.canonicalKey,
			displayLabel: row.displayLabel,
			votesCount: row.votesCount,
			percent: totalVotes > 0 ? Math.round((row.votesCount / totalVotes) * 100) : 0,
			aliases: row.aliases,
			gameplayVotes: row.gameplayVotes,
			postgameVotes: row.postgameVotes
		}))
	};
}

export function createSurveyRepository(dbProvider: () => AppDatabase = getDb): SurveyRepository {
	return {
		async recordResponse(input: RecordSurveyInput): Promise<RecordSurveyOutcome> {
			const normalized = normalizeSurveyAnswer(input.rawAnswer);
			if (!normalized.valid) {
				return { accepted: false, reason: normalized.reason };
			}

			let canonicalKey = normalized.canonicalKey;
			let displayLabel = normalized.displayLabel;
			const hintAliases: string[] = [];

			if (input.matchedLabel) {
				const hintNormalized = normalizeSurveyAnswer(input.matchedLabel);
				if (hintNormalized.valid) {
					if (hintNormalized.canonicalKey !== canonicalKey) {
						hintAliases.push(canonicalKey);
					}
					canonicalKey = hintNormalized.canonicalKey;
					displayLabel = hintNormalized.displayLabel;
				}
			}

			const db = dbProvider();
			const existingRows = await db
				.select({
					id: surveyAnswerBuckets.id,
					canonicalKey: surveyAnswerBuckets.canonicalKey,
					displayLabel: surveyAnswerBuckets.displayLabel,
					aliases: surveyAnswerBuckets.aliases,
					votesCount: surveyAnswerBuckets.votesCount
				})
				.from(surveyAnswerBuckets)
				.where(eq(surveyAnswerBuckets.questionId, input.questionId));

			const candidates: SurveyBucketCandidate[] = existingRows.map((row) => ({
				id: row.id,
				canonicalKey: row.canonicalKey,
				displayLabel: row.displayLabel,
				aliases: Array.isArray(row.aliases) ? row.aliases : [],
				votesCount: row.votesCount
			}));

			const matched = findMatchingSurveyBucket(
				normalized.canonicalKey,
				candidates,
				input.matchedLabel
			);

			const isGameplay = input.source === 'gameplay';
			const gameplayInc = isGameplay ? 1 : 0;
			const postgameInc = isGameplay ? 0 : 1;

			if (matched) {
				const nextAliases = [...matched.aliases];
				for (const candidateAlias of [normalized.canonicalKey, ...hintAliases]) {
					if (
						candidateAlias !== matched.canonicalKey &&
						!nextAliases.includes(candidateAlias) &&
						nextAliases.length < MAX_ALIASES_PER_BUCKET
					) {
						nextAliases.push(candidateAlias);
					}
				}

				const [updated] = await db
					.update(surveyAnswerBuckets)
					.set({
						votesCount: sql`${surveyAnswerBuckets.votesCount} + 1`,
						gameplayVotes: sql`${surveyAnswerBuckets.gameplayVotes} + ${gameplayInc}`,
						postgameVotes: sql`${surveyAnswerBuckets.postgameVotes} + ${postgameInc}`,
						aliases: nextAliases,
						updatedAt: sql`NOW()`
					})
					.where(eq(surveyAnswerBuckets.id, matched.id))
					.returning({
						canonicalKey: surveyAnswerBuckets.canonicalKey,
						displayLabel: surveyAnswerBuckets.displayLabel,
						votesCount: surveyAnswerBuckets.votesCount
					});

				return {
					accepted: true,
					merged: true,
					bucket: updated ?? {
						canonicalKey: matched.canonicalKey,
						displayLabel: matched.displayLabel,
						votesCount: matched.votesCount + 1
					}
				};
			}

			const [inserted] = await db
				.insert(surveyAnswerBuckets)
				.values({
					questionId: input.questionId,
					canonicalKey,
					displayLabel,
					aliases: hintAliases,
					votesCount: 1,
					gameplayVotes: gameplayInc,
					postgameVotes: postgameInc
				})
				.onConflictDoUpdate({
					target: [surveyAnswerBuckets.questionId, surveyAnswerBuckets.canonicalKey],
					set: {
						votesCount: sql`${surveyAnswerBuckets.votesCount} + 1`,
						gameplayVotes: sql`${surveyAnswerBuckets.gameplayVotes} + ${gameplayInc}`,
						postgameVotes: sql`${surveyAnswerBuckets.postgameVotes} + ${postgameInc}`,
						updatedAt: sql`NOW()`
					}
				})
				.returning({
					canonicalKey: surveyAnswerBuckets.canonicalKey,
					displayLabel: surveyAnswerBuckets.displayLabel,
					votesCount: surveyAnswerBuckets.votesCount
				});

			return {
				accepted: true,
				merged: false,
				bucket: inserted ?? {
					canonicalKey,
					displayLabel,
					votesCount: 1
				}
			};
		},

		async getQuestionStats(questionId: string): Promise<SurveyQuestionStats> {
			const db = dbProvider();
			const rows = await db
				.select({
					id: surveyAnswerBuckets.id,
					canonicalKey: surveyAnswerBuckets.canonicalKey,
					displayLabel: surveyAnswerBuckets.displayLabel,
					aliases: surveyAnswerBuckets.aliases,
					votesCount: surveyAnswerBuckets.votesCount,
					gameplayVotes: surveyAnswerBuckets.gameplayVotes,
					postgameVotes: surveyAnswerBuckets.postgameVotes
				})
				.from(surveyAnswerBuckets)
				.where(eq(surveyAnswerBuckets.questionId, questionId))
				.orderBy(desc(surveyAnswerBuckets.votesCount));

			return buildQuestionStats(
				questionId,
				rows.map((r) => ({ ...r, aliases: Array.isArray(r.aliases) ? r.aliases : [] }))
			);
		},

		async exportAllStats(): Promise<SurveyQuestionStats[]> {
			const db = dbProvider();
			const rows = await db
				.select({
					id: surveyAnswerBuckets.id,
					questionId: surveyAnswerBuckets.questionId,
					canonicalKey: surveyAnswerBuckets.canonicalKey,
					displayLabel: surveyAnswerBuckets.displayLabel,
					aliases: surveyAnswerBuckets.aliases,
					votesCount: surveyAnswerBuckets.votesCount,
					gameplayVotes: surveyAnswerBuckets.gameplayVotes,
					postgameVotes: surveyAnswerBuckets.postgameVotes
				})
				.from(surveyAnswerBuckets)
				.orderBy(asc(surveyAnswerBuckets.questionId), desc(surveyAnswerBuckets.votesCount));

			const grouped = new Map<
				string,
				Array<{
					id: string;
					canonicalKey: string;
					displayLabel: string;
					aliases: string[];
					votesCount: number;
					gameplayVotes: number;
					postgameVotes: number;
				}>
			>();

			for (const row of rows) {
				const list = grouped.get(row.questionId) ?? [];
				list.push({
					id: row.id,
					canonicalKey: row.canonicalKey,
					displayLabel: row.displayLabel,
					aliases: Array.isArray(row.aliases) ? row.aliases : [],
					votesCount: row.votesCount,
					gameplayVotes: row.gameplayVotes,
					postgameVotes: row.postgameVotes
				});
				grouped.set(row.questionId, list);
			}

			return [...grouped.entries()].map(([qId, qRows]) => buildQuestionStats(qId, qRows));
		},

		async deleteBucket(bucketId: string): Promise<boolean> {
			const db = dbProvider();
			const deleted = await db
				.delete(surveyAnswerBuckets)
				.where(eq(surveyAnswerBuckets.id, bucketId))
				.returning({ id: surveyAnswerBuckets.id });
			return deleted.length > 0;
		}
	};
}

export const surveyRepository = createSurveyRepository();
