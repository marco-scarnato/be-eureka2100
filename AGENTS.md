# Regole del progetto — be-eureka2100

## Identità

`be-eureka2100` è il backend REST di **Eureka 2100!**, sviluppato interamente in **Node.js 22+ + TypeScript strict**.
Tutte le modifiche di backend vivono esclusivamente dentro questa repository (`be-eureka2100/`).

## Stack Vincolante

- **Runtime**: Node.js 22+ (ESM, `"type": "module"`, TypeScript `strict: true`).
- **Framework HTTP**: **Hono** (`hono` + `@hono/node-server` in locale, entrypoint `src/index.ts` zero-config su Vercel).
- **Database**: **PostgreSQL** gestito con **Drizzle ORM** + `pg` (`Pool` + `attachDatabasePool` da `@vercel/functions`).
- **Autenticazione**: **Better Auth** (`better-auth`, self-hosted su PostgreSQL) con `emailAndPassword` (nickname + email + password), **Google OAuth 2.0** opzionale e plugin `bearer()`.
- **Validazione**: **Zod** (`src/config/env.ts`, `src/lib/validation.ts`).
- **Test & Qualità**: Vitest, ESLint, Prettier.

## Principi di Sviluppo (DRY & Minimalità)

- **Single Source of Truth per i giochi**: `src/config/games.ts` è l'unico file in cui dichiarare giochi, modalità, metrica (`points` / `seconds`) e direzione di ordinamento (`desc` / `asc`). Vietato duplicare switch/case per singolo gioco nelle route o nei repository.
- **Layer separati**: `routes → middleware → services → repositories → db`.
  - Le route validano l'input e delegano ai service.
  - I repository isolano le query Drizzle/SQL.
  - Le funzioni pure (es. calcolo rank e `Top xx%` in `src/lib/ranking.ts`) restano prive di I/O per test rapidi.
- **Gestione errori uniforme**: usare sempre `AppError` (`src/lib/errors.ts`), serializzato dall'error handler globale nel formato `{ error: { code, message, details? } }`.

## Regole Vercel Fluid Compute (Obbligatorie)

- Usare **esclusivamente runtime Node.js** (mai `runtime = 'edge'`).
- **Nessuna scrittura su filesystem locale** (`fs.writeFile` ecc.): il filesystem serverless è effimero.
- **Inizializzazione lazy del DB senza `Proxy`**: usare `getPool()` / `getDb()` (`src/db/index.ts`) con `attachDatabasePool(pool)`.
- Regione target configurata in `vercel.json`: `fra1` (Francoforte).

## Documentazione per Agenti (`agents/`)

Prima di estendere il backend, consultare le guide modulari in `agents/`:

- [`agents/architecture.md`](./agents/architecture.md) — Architettura a layer, DI in `createApp`, normalizzazione env ed errori.
- [`agents/api-contract.md`](./agents/api-contract.md) — Contratto REST completo (`/api/auth/*` e `/api/v1/*`).
- [`agents/database-and-deploy.md`](./agents/database-and-deploy.md) — Schema Postgres, migrazioni Drizzle, Docker Compose locale e deploy Vercel/Neon.
- [`agents/adding-a-game.md`](./agents/adding-a-game.md) — Playbook per aggiungere un nuovo gioco o una nuova modalità.

## Verifica Obbligatoria prima del merge su `main`

Prima di considerare completata qualsiasi modifica o fare merge su `main`, devono passare tutti i seguenti controlli:

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
