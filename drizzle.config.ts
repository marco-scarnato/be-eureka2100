import { defineConfig } from 'drizzle-kit';
import { resolveDirectDatabaseUrl } from './src/config/env.js';

export default defineConfig({
	schema: './src/db/schema.ts',
	out: './drizzle',
	dialect: 'postgresql',
	dbCredentials: {
		url: resolveDirectDatabaseUrl()
	}
});
