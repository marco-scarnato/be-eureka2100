import { describe, expect, it } from 'vitest';
import { normalizeDatabaseUrl, parseCorsOrigins } from '../src/config/env.js';
import { nicknameSchema, sanitizeNicknameBase } from '../src/lib/validation.js';

describe('validation and env helpers', () => {
	it('normalizes postgresql+asyncpg URLs to postgresql://', () => {
		expect(normalizeDatabaseUrl('postgresql+asyncpg://eureka:pwd@postgres:5432/eureka_db')).toBe(
			'postgresql://eureka:pwd@postgres:5432/eureka_db'
		);
		expect(normalizeDatabaseUrl('postgresql://eureka:pwd@localhost:5432/eureka_db')).toBe(
			'postgresql://eureka:pwd@localhost:5432/eureka_db'
		);
	});

	it('parses CORS_ORIGINS from JSON array or CSV', () => {
		expect(parseCorsOrigins('["http://localhost:3000","http://localhost:5173"]')).toEqual([
			'http://localhost:3000',
			'http://localhost:5173'
		]);
		expect(parseCorsOrigins('https://app.example.com, http://localhost:5173')).toEqual([
			'https://app.example.com',
			'http://localhost:5173'
		]);
		expect(parseCorsOrigins(undefined)).toEqual(['http://localhost:3000', 'http://localhost:5173']);
	});

	it('validates nicknames strictly', () => {
		expect(nicknameSchema.parse('  Marco_2100  ')).toBe('Marco_2100');
		expect(nicknameSchema.safeParse('ab').success).toBe(false);
		expect(nicknameSchema.safeParse('a'.repeat(21)).success).toBe(false);
		expect(nicknameSchema.safeParse('Marco Rossi').success).toBe(false);
		expect(nicknameSchema.safeParse('Marco!').success).toBe(false);
	});

	it('sanitizes OAuth display names into safe nickname bases', () => {
		expect(sanitizeNicknameBase('Marco Rossi')).toBe('MarcoRossi');
		expect(sanitizeNicknameBase('Àlè!')).toBe('Ale');
		expect(sanitizeNicknameBase('!!')).toBe('player');
	});
});
