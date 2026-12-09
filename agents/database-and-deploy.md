# Database, Docker Locale e Deploy su Vercel

## Schema PostgreSQL (`src/db/schema.ts`)

1. **Tabelle Auth (Better Auth + Drizzle adapter)**:
   - `users`: `id`, `name`, `email` (unique), `email_verified`, `image`, `nickname`, `nickname_confirmed`, `created_at`, `updated_at` + indice unico case-insensitive `idx_users_nickname_lower` su `LOWER(nickname)`.
   - `sessions`: `id`, `expires_at`, `token` (unique), `ip_address`, `user_agent`, `user_id` (FK → `users.id` cascade).
   - `accounts`: `id`, `account_id`, `provider_id`, `user_id` (FK → `users.id` cascade), token OAuth / password hash.
   - `verifications`: `id`, `identifier`, `value`, `expires_at`.
2. **Tabella `leaderboard_entries`**:
   - `id` (`uuid` PK), `user_id` (FK → `users.id` cascade), `game_id`, `mode`, `score` (`double precision`), `attempts_count`, `metadata` (`jsonb`), `achieved_at`, `updated_at`.
   - Vincolo `UNIQUE (user_id, game_id, mode)`.
   - Indici composti `(game_id, mode, score DESC, achieved_at ASC)` e `(game_id, mode, score ASC, achieved_at ASC)`.

## Sviluppo Locale con Docker Compose

```bash
# Avvia PostgreSQL + API su http://localhost:8000 (applica automaticamente le migrazioni Drizzle)
docker compose up -d --build

# Verifica stato e log
docker compose ps
docker compose logs -f api

# Arresto (mantiene il volume Postgres)
docker compose down
```

Per sviluppare con hot-reload su host tenendo solo Postgres in Docker:

```bash
docker compose up -d postgres
npm run db:push
npm run dev
```

Comandi Drizzle:

- `npm run db:generate` — genera una nuova migrazione SQL in `drizzle/` dopo una modifica a `src/db/schema.ts`.
- `npm run db:migrate` — esegue le migrazioni pendenti in `drizzle/`.
- `npm run db:push` — allinea rapidamente lo schema su un DB di sviluppo.

## Deploy su Vercel + Neon Postgres + CI/CD

1. Collega la repo su Vercel (`vercel link`) lasciando il Framework Preset su **Other / Auto** (Vercel rileva automaticamente `src/index.ts` con Hono su Node.js Fluid Compute).
2. Provisiona **Neon Postgres** dal Vercel Marketplace (`vercel integration add neon`) nella regione EU `fra1` (Francoforte) per allinearla a `vercel.json` (`"regions": ["fra1"]`). Neon inietta automaticamente `DATABASE_URL` (pooled) nel progetto Vercel.
3. Configura le Environment Variables su Vercel (Production e Preview):
   - `APP_ENV=production`
   - `BETTER_AUTH_SECRET=<stringa casuale >= 32 byte, es. openssl rand -hex 32>`
   - `BETTER_AUTH_URL=https://<dominio-backend>.vercel.app`
   - `CORS_ORIGINS=["https://<dominio-frontend>","https://www.console-eureka-2100.com"]`
   - `RESEND_API_KEY=<chiave Resend>` e `EMAIL_FROM=Eureka 2100! <noreply@console-eureka-2100.com>` (per invio codici OTP di verifica email)
   - _(Opzionali per Google OAuth)_ `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, registrando su Google Cloud Console l'URI di redirect `https://<dominio-backend>.vercel.app/api/auth/callback/google`.
4. Configura i secrets GitHub nella repo `be-eureka2100` per `.github/workflows/deploy.yml`:
   - `VERCEL_TOKEN`
   - `VERCEL_ORG_ID`
   - `VERCEL_PROJECT_ID`
     Ogni push su `main` eseguirà `lint`, `typecheck`, `test`, `build`, `vercel pull`, migrazioni Drizzle verso Neon e `vercel deploy --prebuilt --prod`.
