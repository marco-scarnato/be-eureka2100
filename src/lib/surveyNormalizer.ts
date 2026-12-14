export interface NormalizedSurveyInput {
	valid: true;
	canonicalKey: string;
	displayLabel: string;
}

export interface InvalidSurveyInput {
	valid: false;
	reason: string;
}

export interface SurveyBucketCandidate {
	id: string;
	canonicalKey: string;
	displayLabel: string;
	aliases: string[];
	votesCount: number;
}

const LEADING_FILLER_TOKENS = new Set([
	'il',
	'lo',
	'la',
	'i',
	'gli',
	'le',
	'un',
	'uno',
	'una',
	'del',
	'dello',
	'della',
	'dei',
	'degli',
	'delle',
	'al',
	'allo',
	'alla',
	'ai',
	'agli',
	'alle',
	'nel',
	'nello',
	'nella',
	'nei',
	'negli',
	'nelle',
	'con',
	'per',
	'di',
	'da',
	'in',
	'su'
]);

const LEADING_ELISIONS = /^(?:l'|un'|dell'|all'|nell'|sull'|d')/i;

function stripDiacriticsAndPunctuation(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/['’`]/g, ' ')
		.replace(/[^a-z0-9\s]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function capitalizePhrase(text: string): string {
	const cleaned = text.replace(/\s+/g, ' ').trim();
	if (!cleaned) return '';
	return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Validates and normalizes user-submitted Italian survey answers so articles,
 * punctuation, extra whitespace, and spam are filtered before aggregation.
 */
export function normalizeSurveyAnswer(raw: string): NormalizedSurveyInput | InvalidSurveyInput {
	const trimmed = raw.trim().replace(/\s+/g, ' ');
	if (trimmed.length < 2) {
		return { valid: false, reason: 'Risposta troppo corta' };
	}
	if (trimmed.length > 60) {
		return { valid: false, reason: 'Risposta troppo lunga' };
	}
	if (/https?:\/\/|www\.|\.(?:com|it|org|net|io)\b/i.test(trimmed)) {
		return { valid: false, reason: 'I link non sono consentiti' };
	}
	if (/(.)\1{4,}/i.test(trimmed)) {
		return { valid: false, reason: 'Testo non valido' };
	}

	const withoutElision = trimmed.replace(LEADING_ELISIONS, '').trim();
	const ascii = stripDiacriticsAndPunctuation(withoutElision);
	if (!ascii || !/[a-z]/.test(ascii) || /^\d+$/.test(ascii)) {
		return { valid: false, reason: 'Inserisci una parola o breve frase valida' };
	}

	const rawTokens = ascii.split(' ').filter(Boolean);
	while (rawTokens.length > 1 && LEADING_FILLER_TOKENS.has(rawTokens[0]!)) {
		rawTokens.shift();
	}

	if (rawTokens.length === 0 || rawTokens.length > 5) {
		return { valid: false, reason: 'Usa una risposta sintetica (massimo 5 parole)' };
	}

	const canonicalKey = rawTokens.join(' ');
	if (canonicalKey.length < 2) {
		return { valid: false, reason: 'Risposta troppo corta' };
	}

	const displayLabel = capitalizePhrase(canonicalKey);
	return {
		valid: true,
		canonicalKey,
		displayLabel
	};
}

function stemItalianToken(token: string): string {
	if (token.length < 4) {
		return token;
	}
	if (token.length >= 6 && (token.endsWith('ioni') || token.endsWith('ione'))) {
		return token.slice(0, -1);
	}
	if (token.length >= 5 && (token.endsWith('chi') || token.endsWith('che'))) {
		return `${token.slice(0, -3)}c`;
	}
	if (token.length >= 5 && (token.endsWith('ghi') || token.endsWith('ghe'))) {
		return `${token.slice(0, -3)}g`;
	}
	if (token.length >= 5 && token.endsWith('ie')) {
		return `${token.slice(0, -2)}i`;
	}
	if (/[aeiou]$/.test(token) && token.length - 1 >= 3) {
		return token.slice(0, -1);
	}
	return token;
}

/**
 * Produces a lightweight Italian stem signature per word so singular/plural
 * variants ("scarpa" vs "scarpe", "ombrellone" vs "ombrelloni") converge.
 */
export function italianStemKey(normalizedKey: string): string {
	return normalizedKey.split(/\s+/).filter(Boolean).map(stemItalianToken).join(' ');
}

function levenshtein(a: string, b: string): number {
	const m = a.length;
	const n = b.length;
	const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
	for (let i = 0; i <= m; i += 1) dp[i]![0] = i;
	for (let j = 0; j <= n; j += 1) dp[0]![j] = j;
	for (let i = 1; i <= m; i += 1) {
		for (let j = 1; j <= n; j += 1) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
		}
	}
	return dp[m]![n]!;
}

function tokensSubsetMatch(a: string, b: string): boolean {
	if (a.length < 5 || b.length < 5) {
		return false;
	}
	const tokensA = a.split(/\s+/).filter(Boolean);
	const tokensB = b.split(/\s+/).filter(Boolean);
	if (tokensA.length === 1 && tokensB.length === 1) {
		return false;
	}
	const [shorter, longer] =
		tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
	const longerSet = new Set(longer.map(stemItalianToken));
	return shorter.every((tok) => tok.length >= 3 && longerSet.has(stemItalianToken(tok)));
}

function keysForBucket(bucket: SurveyBucketCandidate): string[] {
	return [bucket.canonicalKey, ...bucket.aliases].filter(Boolean);
}

/**
 * Finds an existing bucket matching the candidate answer by exact key, alias,
 * matchedLabel hint, Italian singular/plural stem, multi-word token subset, or
 * conservative Levenshtein typo tolerance.
 */
export function findMatchingSurveyBucket<T extends SurveyBucketCandidate>(
	candidateKey: string,
	buckets: readonly T[],
	matchedLabelHint?: string
): T | null {
	if (matchedLabelHint) {
		const hintNorm = normalizeSurveyAnswer(matchedLabelHint);
		if (hintNorm.valid) {
			const hinted = buckets.find(
				(b) => b.canonicalKey === hintNorm.canonicalKey || b.aliases.includes(hintNorm.canonicalKey)
			);
			if (hinted) {
				return hinted;
			}
		}
	}

	// 1. Exact canonical or alias match
	for (const bucket of buckets) {
		if (bucket.canonicalKey === candidateKey || bucket.aliases.includes(candidateKey)) {
			return bucket;
		}
	}

	// 2. Italian singular/plural stem equivalence
	const candidateStem = italianStemKey(candidateKey);
	for (const bucket of buckets) {
		if (keysForBucket(bucket).some((key) => italianStemKey(key) === candidateStem)) {
			return bucket;
		}
	}

	// 3. Multi-word token containment (e.g. "crema solare" vs "crema")
	for (const bucket of buckets) {
		if (keysForBucket(bucket).some((key) => tokensSubsetMatch(candidateKey, key))) {
			return bucket;
		}
	}

	// 4. Conservative typo tolerance (same initial char, >= 5 chars, >= 80% similarity)
	if (candidateKey.length >= 5) {
		let best: { bucket: T; dist: number } | null = null;
		for (const bucket of buckets) {
			for (const key of keysForBucket(bucket)) {
				if (key.length < 5 || key[0] !== candidateKey[0]) {
					continue;
				}
				const maxLen = Math.max(key.length, candidateKey.length);
				const maxDist = maxLen >= 8 ? 2 : 1;
				if (Math.abs(key.length - candidateKey.length) > maxDist) {
					continue;
				}
				const dist = levenshtein(candidateKey, key);
				const similarity = 1 - dist / maxLen;
				if (dist <= maxDist && similarity >= 0.8 && (!best || dist < best.dist)) {
					best = { bucket, dist };
				}
			}
		}
		if (best) {
			return best.bucket;
		}
	}

	return null;
}
