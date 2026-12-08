import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';
import { Pool } from 'pg';
import { getEnv } from '../config/env.js';

async function runMigrations(): Promise<void> {
	const env = getEnv();
	const pool = new Pool({
		connectionString: env.DIRECT_DATABASE_URL
	});

	try {
		const db = drizzle(pool);
		const migrationsFolder = path.resolve(import.meta.dirname, '../../drizzle');
		await migrate(db, { migrationsFolder });
		console.log('[be-eureka2100] Database migrations applied successfully.');
	} finally {
		await pool.end();
	}
}

runMigrations().catch((err) => {
	console.error('[be-eureka2100] Migration failed:', err);
	process.exit(1);
});
