import { serve } from '@hono/node-server';
import { getEnv } from './config/env.js';
import { createApp } from './createApp.js';

const env = getEnv();
const app = createApp();

serve(
	{
		fetch: app.fetch,
		hostname: '0.0.0.0',
		port: env.API_PORT
	},
	(info) => {
		console.log(`[be-eureka2100] Server listening on http://0.0.0.0:${info.port}`);
	}
);
