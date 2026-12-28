import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { resolveDirectDatabaseUrl } from '../config/env.js';
import { SEED_ACHIEVEMENTS, SEED_AVATARS } from '../config/gamificationSeed.js';
import * as schema from '../db/schema.js';
import { achievements, avatars } from '../db/schema.js';
import { createGamificationRepository } from '../repositories/gamificationRepository.js';
import { createGamificationService } from '../services/gamificationService.js';

async function main(): Promise<void> {
	const shouldBackfill = process.argv.includes('--backfill');
	const pool = new Pool({ connectionString: resolveDirectDatabaseUrl() });

	try {
		const db = drizzle(pool, { schema });

		let avatarsInserted = 0;
		for (const avatar of SEED_AVATARS) {
			const rows = await db
				.insert(avatars)
				.values({
					slug: avatar.slug,
					nameIt: avatar.nameIt,
					nameEn: avatar.nameEn,
					stereotypeIt: avatar.stereotypeIt,
					stereotypeEn: avatar.stereotypeEn,
					assetPath: avatar.assetPath,
					accentColor: avatar.accentColor,
					unlockAchievementSlug: avatar.unlockAchievementSlug,
					isActive: true,
					sortOrder: avatar.sortOrder
				})
				.onConflictDoNothing({ target: avatars.slug })
				.returning({ slug: avatars.slug });
			avatarsInserted += rows.length;
		}

		let achievementsInserted = 0;
		for (const ach of SEED_ACHIEVEMENTS) {
			const rows = await db
				.insert(achievements)
				.values({
					slug: ach.slug,
					category: ach.category,
					tier: ach.tier,
					points: ach.points,
					gameId: ach.gameId,
					mode: ach.mode,
					ruleType: ach.ruleType,
					threshold: ach.threshold,
					titleIt: ach.titleIt,
					titleEn: ach.titleEn,
					descriptionIt: ach.descriptionIt,
					descriptionEn: ach.descriptionEn,
					iconKey: ach.iconKey,
					rewardAvatarId: ach.rewardAvatarId,
					isSecret: ach.isSecret,
					isActive: true,
					sortOrder: ach.sortOrder
				})
				.onConflictDoNothing({ target: achievements.slug })
				.returning({ id: achievements.id });
			achievementsInserted += rows.length;
		}

		console.log(
			`[be-eureka2100] Gamification seed complete: +${avatarsInserted} avatars (${SEED_AVATARS.length} defined), +${achievementsInserted} achievements (${SEED_ACHIEVEMENTS.length} defined).`
		);

		if (shouldBackfill) {
			const repo = createGamificationRepository(() => db);
			const service = createGamificationService({ repo });
			const result = await service.backfillAllUsers();
			console.log(
				`[be-eureka2100] Retroactive backfill complete: ${result.usersProcessed} users processed, ${result.achievementsUnlocked} achievements unlocked.`
			);
		}
	} finally {
		await pool.end();
	}
}

main().catch((err) => {
	console.error('[be-eureka2100] Gamification seed failed:', err);
	process.exit(1);
});
