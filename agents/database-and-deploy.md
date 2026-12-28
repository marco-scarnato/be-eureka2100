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
   - Ogni push su `main` eseguirà `lint`, `typecheck`, `test`, `build`, `vercel pull --environment=production`, migrazioni Drizzle + `db:seed-gamification` verso Neon `eureka2100-db` e `vercel deploy --prebuilt --prod`.

## Ambiente di Pre-Prod (`pre-prod`)

Il backend replica il flusso di pre-prod del frontend usando il branch `pre-prod` e risorse Vercel/Neon completamente isolate dalla produzione:

- **Dominio custom**: `https://api-preprod.console-eureka-2100.com` (collegato al branch `pre-prod` su Vercel per evitare il blocco SSO Protection dei domini `*.vercel.app` nelle chiamate browser dal frontend `https://preprod.console-eureka-2100.com`).
- **Database Neon separato**: `eureka2100-db-preprod` (regione `fra1`), collegato esclusivamente all'environment Vercel **Preview** (`eureka2100-db` è ristretto a **Production**).
- **Environment Variables Preview su Vercel**:
  - `APP_ENV=production` (necessario per cookie Better Auth `SameSite=None; Secure` cross-origin su HTTPS)
  - `BETTER_AUTH_URL=https://api-preprod.console-eureka-2100.com`
  - `BETTER_AUTH_SECRET=<segreto dedicato preview, distinto da produzione>`
  - `FRONTEND_URL=https://preprod.console-eureka-2100.com`
  - `CORS_ORIGINS=["https://preprod.console-eureka-2100.com","http://localhost:5173","http://localhost:5174"]`
  - `EMAIL_FROM`, `RESEND_API_KEY`, `CRON_SECRET` (condivisi tra Production e Preview)
- **Pipeline CI/CD (`deploy-preprod` in `.github/workflows/deploy.yml`)**: ogni push su `pre-prod` esegue `verify` (`lint`, `typecheck`, `test`, `build`), `vercel pull --environment=preview --git-branch=pre-prod`, `npm run db:migrate` e `npm run db:seed-gamification` sul DB di pre-prod, `vercel build`, `vercel deploy --prebuilt` e infine `vercel alias set <url> api-preprod.console-eureka-2100.com`.
- **Seeding iniziale contenuti / admin su pre-prod**: `npm run db:seed-content` è eseguito manualmente in fase di bootstrap del DB preview (ed è idempotente); per creare un account admin di test su pre-prod usare `npm run admin:bootstrap` puntato a `eureka2100-db-preprod`.
