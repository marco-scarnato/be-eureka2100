import { and, asc, desc, eq, ilike, ne, sql } from 'drizzle-orm';
import { CURRENT_PRIVACY_POLICY_VERSION } from '../config/privacy.js';
import { getDb, type AppDatabase } from '../db/index.js';
import { users, verifications, type UserRole } from '../db/schema.js';

export interface UserProfile {
	id: string;
	email: string;
	name: string;
	nickname: string;
	nicknameConfirmed: boolean;
	role: UserRole;
	emailVerified: boolean;
	image: string | null;
	avatarId: string | null;
	profilePublic: boolean;
	pinnedAchievementIds: string[];
	privacyAccepted: boolean;
	privacyAcceptedAt: string | null;
	privacyVersion: string | null;
	marketingOptIn: boolean;
	marketingOptInUpdatedAt: string | null;
	createdAt: string;
}

export interface MarketingContact {
	email: string;
	nickname: string;
	emailVerified: boolean;
	marketingOptInUpdatedAt: string | null;
	privacyAcceptedAt: string | null;
	privacyVersion: string | null;
}

export interface UpdateUserPreferencesInput {
	marketingOptIn?: boolean;
	privacyAccepted?: true;
	privacyVersion?: string;
	avatarId?: string | null;
	profilePublic?: boolean;
	pinnedAchievementIds?: string[];
}

export interface UserRepository {
	findById(userId: string): Promise<UserProfile | null>;
	findByEmail(email: string): Promise<UserProfile | null>;
	isNicknameTaken(nickname: string, excludeUserId?: string): Promise<boolean>;
	updateNickname(userId: string, nickname: string): Promise<UserProfile | null>;
	updatePreferences(userId: string, input: UpdateUserPreferencesInput): Promise<UserProfile | null>;
	listMarketingContacts(options?: { onlyVerified?: boolean }): Promise<MarketingContact[]>;
	deleteById(userId: string): Promise<boolean>;
}

export function normalizeUserRole(raw: string | null | undefined): UserRole {
	if (raw === 'admin' || raw === 'super_admin') {
		return raw;
	}
	return 'user';
}

export function toUserProfile(row: typeof users.$inferSelect): UserProfile {
	return {
		id: row.id,
		email: row.email,
		name: row.name,
		nickname: row.nickname,
		nicknameConfirmed: row.nicknameConfirmed,
		role: normalizeUserRole(row.role),
		emailVerified: row.emailVerified,
		image: row.image ?? null,
		avatarId: row.avatarId ?? null,
		profilePublic: row.profilePublic ?? true,
		pinnedAchievementIds: Array.isArray(row.pinnedAchievementIds) ? row.pinnedAchievementIds : [],
		privacyAccepted: row.privacyAccepted,
		privacyAcceptedAt: row.privacyAcceptedAt ? row.privacyAcceptedAt.toISOString() : null,
		privacyVersion: row.privacyVersion ?? null,
		marketingOptIn: row.marketingOptIn,
		marketingOptInUpdatedAt: row.marketingOptInUpdatedAt
			? row.marketingOptInUpdatedAt.toISOString()
			: null,
		createdAt: row.createdAt.toISOString()
	};
}

export function createUserRepository(dbProvider: () => AppDatabase = getDb): UserRepository {
	return {
		async findById(userId: string): Promise<UserProfile | null> {
			const db = dbProvider();
			const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
			return row ? toUserProfile(row) : null;
		},

		async findByEmail(email: string): Promise<UserProfile | null> {
			const db = dbProvider();
			const normalized = email.trim().toLowerCase();
			if (!normalized) return null;
			const [row] = await db
				.select()
				.from(users)
				.where(sql`lower(${users.email}) = ${normalized}`)
				.limit(1);
			return row ? toUserProfile(row) : null;
		},

		async isNicknameTaken(nickname: string, excludeUserId?: string): Promise<boolean> {
			const db = dbProvider();
			const lowerCondition = sql`lower(${users.nickname}) = lower(${nickname})`;
			const whereClause = excludeUserId
				? and(lowerCondition, ne(users.id, excludeUserId))
				: lowerCondition;
			const [row] = await db.select({ id: users.id }).from(users).where(whereClause).limit(1);
			return Boolean(row);
		},

		async updateNickname(userId: string, nickname: string): Promise<UserProfile | null> {
			const db = dbProvider();
			const [updated] = await db
				.update(users)
				.set({
					nickname,
					nicknameConfirmed: true,
					updatedAt: new Date()
				})
				.where(eq(users.id, userId))
				.returning();
			return updated ? toUserProfile(updated) : null;
		},

		async updatePreferences(
			userId: string,
			input: UpdateUserPreferencesInput
		): Promise<UserProfile | null> {
			const db = dbProvider();
			const now = new Date();
			const setPatch: Partial<typeof users.$inferInsert> = {
				updatedAt: now
			};

			if (input.marketingOptIn !== undefined) {
				setPatch.marketingOptIn = input.marketingOptIn;
				setPatch.marketingOptInUpdatedAt = now;
			}
			if (input.privacyAccepted === true) {
				setPatch.privacyAccepted = true;
				setPatch.privacyAcceptedAt = now;
				setPatch.privacyVersion = input.privacyVersion ?? CURRENT_PRIVACY_POLICY_VERSION;
			}
			if (input.avatarId !== undefined) {
				setPatch.avatarId = input.avatarId;
			}
			if (input.profilePublic !== undefined) {
				setPatch.profilePublic = input.profilePublic;
			}
			if (input.pinnedAchievementIds !== undefined) {
				setPatch.pinnedAchievementIds = input.pinnedAchievementIds;
			}

			const [updated] = await db
				.update(users)
				.set(setPatch)
				.where(eq(users.id, userId))
				.returning();
			return updated ? toUserProfile(updated) : null;
		},

		async listMarketingContacts(options?: { onlyVerified?: boolean }): Promise<MarketingContact[]> {
			const db = dbProvider();
			const onlyVerified = options?.onlyVerified ?? true;
			const whereClause = onlyVerified
				? and(eq(users.marketingOptIn, true), eq(users.emailVerified, true))
				: eq(users.marketingOptIn, true);

			const rows = await db
				.select({
					email: users.email,
					nickname: users.nickname,
					emailVerified: users.emailVerified,
					marketingOptInUpdatedAt: users.marketingOptInUpdatedAt,
					privacyAcceptedAt: users.privacyAcceptedAt,
					privacyVersion: users.privacyVersion
				})
				.from(users)
				.where(whereClause)
				.orderBy(desc(users.marketingOptInUpdatedAt), asc(users.email));

			return rows.map((row) => ({
				email: row.email,
				nickname: row.nickname,
				emailVerified: row.emailVerified,
				marketingOptInUpdatedAt: row.marketingOptInUpdatedAt
					? row.marketingOptInUpdatedAt.toISOString()
					: null,
				privacyAcceptedAt: row.privacyAcceptedAt ? row.privacyAcceptedAt.toISOString() : null,
				privacyVersion: row.privacyVersion ?? null
			}));
		},

		async deleteById(userId: string): Promise<boolean> {
			const db = dbProvider();
			const [existing] = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(eq(users.id, userId))
				.limit(1);
			if (!existing) {
				return false;
			}

			// Clean verification/OTP rows referencing this user's email (no FK cascade on verifications).
			const escapedEmail = existing.email.replace(/[\\%_]/g, '\\$&');
			await db.delete(verifications).where(ilike(verifications.identifier, `%${escapedEmail}%`));

			const deleted = await db
				.delete(users)
				.where(eq(users.id, userId))
				.returning({ id: users.id });
			return deleted.length > 0;
		}
	};
}

export const userRepository = createUserRepository();
