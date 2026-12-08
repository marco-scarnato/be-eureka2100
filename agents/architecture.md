# Architettura `be-eureka2100`

## Flusso delle richieste

```text
HTTP Request
  └─> src/createApp.ts (secureHeaders, cors, error handler)
        ├─> /api/auth/*   ──> Better Auth handler (email+password, Google OAuth, session/bearer)
        └─> /api/v1/*     ──> routes/* (validazione Zod + middleware optionalAuth/requireAuth)
                                └─> services/* (regole di dominio, ranking, controlli)
                                      └─> repositories/* (query Drizzle su PostgreSQL)
```

## Entrypoint

- **Vercel (`src/index.ts`)**: esporta di default l'app Hono (`export default createApp()`), rilevata automaticamente da Vercel su Fluid Compute (Node.js).
- **Locale / Docker (`src/dev.ts`)**: avvia il server HTTP con `@hono/node-server` in ascolto su `0.0.0.0:${API_PORT}`.
- **Test (`src/createApp.ts`)**: esporta `createApp(deps?)` con dependency injection opzionale (`userService`, `leaderboardService`, `checkDbHealth`, `resolveSession`, `authHandler`) per eseguire test HTTP in-memory tramite `app.request()` senza aprire porte o richiedere un DB attivo.

## Configurazione e Normalizzazione Env (`src/config/env.ts`)

`getEnv()` carica `.env` (in modo non bloccante se assente su Vercel) e valida le variabili tramite Zod:

- **`DATABASE_URL`**: privilegia `DATABASE_URL_POOLED ?? DATABASE_URL`. Converte automaticamente `postgresql+asyncpg://` in `postgresql://` e, se mancante, compone la URL da `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`.
- **`CORS_ORIGINS`**: accetta sia JSON array (`["http://localhost:3000","http://localhost:5173"]`) sia stringa CSV separata da virgole.
- **`BETTER_AUTH_SECRET`**: usa `BETTER_AUTH_SECRET`, con fallback a `JWT_SECRET_KEY` per compatibilità con `.env` preesistenti.
- **Google OAuth**: abilitato automaticamente solo quando `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` sono entrambi valorizzati (`isGoogleOAuthConfigured`).

## Gestione Errori (`src/lib/errors.ts`)

Tutti gli errori attesi usano `AppError(status, code, message, details?)`.
Il gestore globale `handleAppError` traduce automaticamente:

- `AppError` → HTTP `status` con `{ error: { code, message, details } }`
- `ZodError` → `400 VALIDATION_ERROR`
- Postgres unique violation (`23505`) → `409 CONFLICT`
- Eccezioni impreviste → `500 INTERNAL_ERROR` (con log lato server, senza esporre dettagli interni al client).
