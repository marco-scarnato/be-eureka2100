import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { resolveDirectDatabaseUrl } from '../config/env.js';
import * as schema from '../db/schema.js';
import { createGamificationRepository } from '../repositories/gamificationRepository.js';
import { createGamificationService } from '../services/gamificationService.js';

async function main(): Promise<void> {
	const pool = new Pool({ connectionString: resolveDirectDatabaseUrl() });
	try {
		const db = drizzle(pool, { schema });
		const repo = createGamificationRepository(() => db);
		const service = createGamificationService({ repo });
		const result = await service.backfillAllUsers();
		console.log(
			`[be-eureka2100] Retroactive backfill complete: ${result.usersProcessed} users processed, ${result.achievementsUnlocked} achievements unlocked.`
		);
	} finally {
		await pool.end();
	}
}

main().catch((err) => {
	console.error('[be-eureka2100] Gamification backfill failed:', err);
	process.exit(1);
});
