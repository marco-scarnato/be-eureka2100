import { defineConfig } from 'drizzle-kit';
import { getEnv } from './src/config/env.js';

export default defineConfig({
	schema: './src/db/schema.ts',
	out: './drizzle',
	dialect: 'postgresql',
	dbCredentials: {
		url: getEnv().DIRECT_DATABASE_URL
	}
});
