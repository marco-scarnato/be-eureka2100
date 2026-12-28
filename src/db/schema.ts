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

export const USER_ROLES = ['user', 'admin', 'super_admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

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
		role: text('role').notNull().default('user'),
		privacyAccepted: boolean('privacy_accepted').notNull().default(false),
		privacyAcceptedAt: timestamp('privacy_accepted_at', { withTimezone: true }),
		privacyVersion: text('privacy_version'),
		marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
		marketingOptInUpdatedAt: timestamp('marketing_opt_in_updated_at', { withTimezone: true }),
		avatarId: text('avatar_id'),
		profilePublic: boolean('profile_public').notNull().default(true),
		pinnedAchievementIds: jsonb('pinned_achievement_ids').$type<string[]>().notNull().default([]),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('idx_users_nickname_lower').on(sql`lower(${table.nickname})`),
		index('idx_users_marketing_opt_in').on(table.marketingOptIn, table.emailVerified),
		index('idx_users_role').on(table.role)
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

export const emailTemplates = pgTable(
	'email_templates',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		name: text('name').notNull(),
		slug: text('slug').notNull(),
		filename: text('filename').notNull(),
		description: text('description'),
		defaultSubject: text('default_subject').notNull(),
		defaultPreviewText: text('default_preview_text'),
		htmlContent: text('html_content').notNull(),
		variables: jsonb('variables').$type<string[]>().notNull().default([]),
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [uniqueIndex('uq_email_templates_slug').on(table.slug)]
);

export const newsletterCampaigns = pgTable(
	'newsletter_campaigns',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		templateId: uuid('template_id').references(() => emailTemplates.id, { onDelete: 'set null' }),
		subject: text('subject').notNull(),
		previewText: text('preview_text'),
		bodyHtml: text('body_html').notNull(),
		bodyText: text('body_text').notNull(),
		audienceFilter: text('audience_filter').notNull().default('all_verified_opt_in'),
		status: text('status').notNull().default('draft'),
		scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
		resendBatchIds: jsonb('resend_batch_ids').$type<string[] | null>(),
		recipientCount: integer('recipient_count').notNull().default(0),
		sentCount: integer('sent_count').notNull().default(0),
		failedCount: integer('failed_count').notNull().default(0),
		errorSummary: text('error_summary'),
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		sentAt: timestamp('sent_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [index('idx_newsletter_campaigns_scheduled').on(table.status, table.scheduledAt)]
);

export const adminAuditLogs = pgTable(
	'admin_audit_logs',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
		actorLabel: text('actor_label').notNull(),
		action: text('action').notNull(),
		targetType: text('target_type').notNull(),
		targetId: text('target_id'),
		metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [index('idx_admin_audit_logs_created_at').on(desc(table.createdAt))]
);

export const gamePlayStats = pgTable('game_play_stats', {
	gameId: text('game_id').primaryKey(),
	playsCount: integer('plays_count').notNull().default(0),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const dailyChallenges = pgTable(
	'daily_challenges',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		dateKey: text('date_key').notNull(),
		gameId: text('game_id').notNull(),
		lang: text('lang').notNull().default('it'),
		challengeNumber: integer('challenge_number').notNull(),
		seed: text('seed').notNull(),
		overrideKey: text('override_key'),
		pinnedItemKeys: jsonb('pinned_item_keys').$type<string[] | null>(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('uq_daily_challenges_date_game_lang').on(table.dateKey, table.gameId, table.lang)
	]
);

export const gameContentItems = pgTable(
	'game_content_items',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		gameId: text('game_id').notNull(),
		itemType: text('item_type').notNull(),
		itemKey: text('item_key').notNull(),
		lang: text('lang').notNull().default('all'),
		category: text('category'),
		difficulty: text('difficulty'),
		payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
		isActive: boolean('is_active').notNull().default(true),
		timesServed: integer('times_served').notNull().default(0),
		timesCompleted: integer('times_completed').notNull().default(0),
		timesWon: integer('times_won').notNull().default(0),
		totalTurns: integer('total_turns').notNull().default(0),
		totalScore: doublePrecision('total_score').notNull().default(0),
		extraStats: jsonb('extra_stats').$type<Record<string, unknown>>().notNull().default({}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('uq_game_content_item').on(table.gameId, table.itemType, table.itemKey, table.lang),
		index('idx_game_content_least_played').on(
			table.gameId,
			table.lang,
			table.isActive,
			asc(table.timesServed)
		),
		index('idx_game_content_game_type').on(table.gameId, table.itemType, table.lang)
	]
);

export const wordleWords = pgTable(
	'wordle_words',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		lang: text('lang').notNull(),
		wordLength: integer('word_length').notNull(),
		word: text('word').notNull(),
		isSolution: boolean('is_solution').notNull().default(false),
		isActive: boolean('is_active').notNull().default(true),
		timesServed: integer('times_served').notNull().default(0),
		timesCompleted: integer('times_completed').notNull().default(0),
		timesWon: integer('times_won').notNull().default(0),
		totalTurns: integer('total_turns').notNull().default(0),
		extraStats: jsonb('extra_stats').$type<Record<string, unknown>>().notNull().default({}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('uq_wordle_words_lang_len_word').on(table.lang, table.wordLength, table.word),
		index('idx_wordle_words_solution_least_played').on(
			table.lang,
			table.wordLength,
			table.isSolution,
			table.isActive,
			asc(table.timesServed)
		)
	]
);

export const surveyAnswerBuckets = pgTable(
	'survey_answer_buckets',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		questionId: text('question_id').notNull(),
		canonicalKey: text('canonical_key').notNull(),
		displayLabel: text('display_label').notNull(),
		aliases: jsonb('aliases').$type<string[]>().notNull().default([]),
		votesCount: integer('votes_count').notNull().default(1),
		gameplayVotes: integer('gameplay_votes').notNull().default(0),
		postgameVotes: integer('postgame_votes').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('uq_survey_question_canonical').on(table.questionId, table.canonicalKey),
		index('idx_survey_question_votes').on(table.questionId, desc(table.votesCount))
	]
);

export const avatars = pgTable('avatars', {
	slug: text('slug').primaryKey(),
	nameIt: text('name_it').notNull(),
	nameEn: text('name_en').notNull(),
	stereotypeIt: text('stereotype_it').notNull(),
	stereotypeEn: text('stereotype_en').notNull(),
	assetPath: text('asset_path').notNull(),
	accentColor: text('accent_color').notNull().default('#38bdf8'),
	unlockAchievementSlug: text('unlock_achievement_slug'),
	isActive: boolean('is_active').notNull().default(true),
	sortOrder: integer('sort_order').notNull().default(100),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const achievements = pgTable(
	'achievements',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		slug: text('slug').notNull(),
		category: text('category').notNull(),
		tier: text('tier').notNull().default('bronze'),
		points: integer('points').notNull().default(10),
		gameId: text('game_id'),
		mode: text('mode'),
		ruleType: text('rule_type').notNull(),
		threshold: doublePrecision('threshold').notNull().default(1),
		titleIt: text('title_it').notNull(),
		titleEn: text('title_en').notNull(),
		descriptionIt: text('description_it').notNull(),
		descriptionEn: text('description_en').notNull(),
		iconKey: text('icon_key').notNull().default('trophy'),
		rewardAvatarId: text('reward_avatar_id'),
		isSecret: boolean('is_secret').notNull().default(false),
		isActive: boolean('is_active').notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(100),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('uq_achievements_slug').on(table.slug),
		index('idx_achievements_active_cat_sort').on(table.isActive, table.category, table.sortOrder),
		index('idx_achievements_game_mode').on(table.gameId, table.mode)
	]
);

export const userActivityDays = pgTable(
	'user_activity_days',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		dateKey: text('date_key').notNull(),
		gamesPlayed: jsonb('games_played').$type<string[]>().notNull().default([]),
		dailyGamesCompleted: jsonb('daily_games_completed').$type<string[]>().notNull().default([]),
		matchesCount: integer('matches_count').notNull().default(0),
		hasAnyGame: boolean('has_any_game').notNull().default(true),
		hasAllDailies: boolean('has_all_dailies').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		uniqueIndex('uq_user_activity_days_user_date').on(table.userId, table.dateKey),
		index('idx_user_activity_days_user_date_desc').on(table.userId, desc(table.dateKey))
	]
);

export const userStreaks = pgTable('user_streaks', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	anyGameCurrentStreak: integer('any_game_current_streak').notNull().default(0),
	anyGameBestStreak: integer('any_game_best_streak').notNull().default(0),
	anyGameLastDateKey: text('any_game_last_date_key'),
	allDailiesCurrentStreak: integer('all_dailies_current_streak').notNull().default(0),
	allDailiesBestStreak: integer('all_dailies_best_streak').notNull().default(0),
	allDailiesLastDateKey: text('all_dailies_last_date_key'),
	totalActiveDays: integer('total_active_days').notNull().default(0),
	totalDailySweeps: integer('total_daily_sweeps').notNull().default(0),
	totalMatchesCompleted: integer('total_matches_completed').notNull().default(0),
	retroactiveSyncedAt: timestamp('retroactive_synced_at', { withTimezone: true }),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const userAchievements = pgTable(
	'user_achievements',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		achievementId: uuid('achievement_id')
			.notNull()
			.references(() => achievements.id, { onDelete: 'cascade' }),
		unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
		progressSnapshot: doublePrecision('progress_snapshot'),
		grantedByAdminId: text('granted_by_admin_id')
	},
	(table) => [
		uniqueIndex('uq_user_achievements_user_ach').on(table.userId, table.achievementId),
		index('idx_user_achievements_user_unlocked').on(table.userId, desc(table.unlockedAt)),
		index('idx_user_achievements_ach').on(table.achievementId)
	]
);
