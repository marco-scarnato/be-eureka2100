import { and, eq, ilike, ne, sql } from 'drizzle-orm';
import { getDb, type AppDatabase } from '../db/index.js';
import { users, verifications } from '../db/schema.js';

export interface UserProfile {
	id: string;
	email: string;
	name: string;
	nickname: string;
	nicknameConfirmed: boolean;
	image: string | null;
}

export interface UserRepository {
	findById(userId: string): Promise<UserProfile | null>;
	isNicknameTaken(nickname: string, excludeUserId?: string): Promise<boolean>;
	updateNickname(userId: string, nickname: string): Promise<UserProfile | null>;
	deleteById(userId: string): Promise<boolean>;
}

function toUserProfile(row: typeof users.$inferSelect): UserProfile {
	return {
		id: row.id,
		email: row.email,
		name: row.name,
		nickname: row.nickname,
		nicknameConfirmed: row.nicknameConfirmed,
		image: row.image ?? null
	};
}

export function createUserRepository(dbProvider: () => AppDatabase = getDb): UserRepository {
	return {
		async findById(userId: string): Promise<UserProfile | null> {
			const db = dbProvider();
			const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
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
