import { describe, expect, it } from 'vitest';
import {
	findMatchingSurveyBucket,
	italianStemKey,
	normalizeSurveyAnswer,
	type SurveyBucketCandidate
} from '../src/lib/surveyNormalizer.js';

describe('surveyNormalizer', () => {
	it('normalizes articles, elisions, accents, punctuation, and rejects invalid spam', () => {
		expect(normalizeSurveyAnswer("  l'ombrellone!  ")).toEqual({
			valid: true,
			canonicalKey: 'ombrellone',
			displayLabel: 'Ombrellone'
		});
		expect(normalizeSurveyAnswer('La Crema Solare')).toEqual({
			valid: true,
			canonicalKey: 'crema solare',
			displayLabel: 'Crema solare'
		});
		expect(normalizeSurveyAnswer('del caffè')).toEqual({
			valid: true,
			canonicalKey: 'caffe',
			displayLabel: 'Caffe'
		});

		expect(normalizeSurveyAnswer('a').valid).toBe(false);
		expect(normalizeSurveyAnswer('12345').valid).toBe(false);
		expect(normalizeSurveyAnswer('https://spam.it').valid).toBe(false);
		expect(normalizeSurveyAnswer('aaaaaa').valid).toBe(false);
		expect(normalizeSurveyAnswer('una risposta con davvero troppe parole extra').valid).toBe(false);
	});

	it('deduplicates singular/plural, aliases, typos, and multi-word subsets without false positives', () => {
		expect(italianStemKey('scarpe')).toBe(italianStemKey('scarpa'));
		expect(italianStemKey('ombrelloni')).toBe(italianStemKey('ombrellone'));

		const buckets: SurveyBucketCandidate[] = [
			{
				id: 'b1',
				canonicalKey: 'asciugamano',
				displayLabel: 'Asciugamano',
				aliases: ['telo mare'],
				votesCount: 12
			},
			{
				id: 'b2',
				canonicalKey: 'crema solare',
				displayLabel: 'Crema solare',
				aliases: ['protezione solare'],
				votesCount: 9
			},
			{
				id: 'b3',
				canonicalKey: 'ombrellone',
				displayLabel: 'Ombrellone',
				aliases: [],
				votesCount: 5
			}
		];

		expect(findMatchingSurveyBucket('telo mare', buckets)?.id).toBe('b1');
		expect(findMatchingSurveyBucket('ombrelloni', buckets)?.id).toBe('b3');
		expect(findMatchingSurveyBucket('ombrelone', buckets)?.id).toBe('b3'); // typo distance 1
		expect(findMatchingSurveyBucket('crema', buckets)?.id).toBe('b2'); // token subset

		// Must NOT match "sci" inside "asciugamano" or unrelated short word
		expect(findMatchingSurveyBucket('sci', buckets)).toBeNull();
		expect(findMatchingSurveyBucket('mare', buckets)).toBeNull();
	});
});
