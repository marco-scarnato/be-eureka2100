import { Hono } from 'hono';
import { createApp } from './createApp.js';

const inner = createApp();
const app = new Hono();

app.all('*', (c) => inner.fetch(c.req.raw));

export default app;
