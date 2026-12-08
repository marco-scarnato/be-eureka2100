import { attachDatabasePool } from '@vercel/functions';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env.js';
import * as schema from './schema.js';

export type AppDatabase = NodePgDatabase<typeof schema>;

let poolInstance: Pool | null = null;
let dbInstance: AppDatabase | null = null;

export function getPool(): Pool {
	if (!poolInstance) {
		const env = getEnv();
		poolInstance = new Pool({
			connectionString: env.DATABASE_URL,
			max: 10
		});
		attachDatabasePool(poolInstance);
	}
	return poolInstance;
}

export function getDb(): AppDatabase {
	if (!dbInstance) {
		dbInstance = drizzle(getPool(), { schema });
	}
	return dbInstance;
}

export async function checkDbHealth(): Promise<boolean> {
	try {
		await getPool().query('SELECT 1');
		return true;
	} catch {
		return false;
	}
}

export async function closeDb(): Promise<void> {
	if (poolInstance) {
		const pool = poolInstance;
		poolInstance = null;
		dbInstance = null;
		await pool.end();
	}
}
