import { asc, desc, sql } from 'drizzle-orm';
import {
	boolean,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';

export const users = pgTable(
	'users',
	{
		id: text('id').primaryKey(),
		name: text('name').notNull(),
		email: text('email').notNull().unique(),
		emailVerified: boolean('email_verified').notNull().default(false),
		image: text('image'),
		nickname: text('nickname').notNull(),
		nicknameConfirmed: boolean('nickname_confirmed').notNull().default(true),
		privacyAccepted: boolean('privacy_accepted').notNull().default(false),
		privacyAcceptedAt: timestamp('privacy_accepted_at', { withTimezone: true }),
		privacyVersion: text('privacy_version'),
		marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
		marketingOptInUpdatedAt: timestamp('marketing_opt_in_updated_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('idx_users_nickname_lower').on(sql`lower(${table.nickname})`),
		index('idx_users_marketing_opt_in').on(table.marketingOptIn, table.emailVerified)
	]
);

export const sessions = pgTable('sessions', {
	id: text('id').primaryKey(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	token: text('token').notNull().unique(),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	ipAddress: text('ip_address'),
	userAgent: text('user_agent'),
	userId: text('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' })
});

export const accounts = pgTable('accounts', {
	id: text('id').primaryKey(),
	accountId: text('account_id').notNull(),
	providerId: text('provider_id').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	accessToken: text('access_token'),
	refreshToken: text('refresh_token'),
	idToken: text('id_token'),
	accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
	refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
	scope: text('scope'),
	password: text('password'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const verifications = pgTable('verifications', {
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow()
});

export const leaderboardEntries = pgTable(
	'leaderboard_entries',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		gameId: text('game_id').notNull(),
		mode: text('mode').notNull(),
		score: doublePrecision('score').notNull(),
		attemptsCount: integer('attempts_count').notNull().default(1),
		metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
		achievedAt: timestamp('achieved_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('uq_lb_user_game_mode').on(table.userId, table.gameId, table.mode),
		index('idx_lb_game_mode_score_desc').on(
			table.gameId,
			table.mode,
			desc(table.score),
			asc(table.achievedAt)
		),
		index('idx_lb_game_mode_score_asc').on(
			table.gameId,
			table.mode,
			asc(table.score),
			asc(table.achievedAt)
		)
	]
);
