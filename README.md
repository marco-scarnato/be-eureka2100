# be-eureka2100

Backend REST di **Eureka 2100!**, sviluppato in **Node.js 22+ + TypeScript strict** con **Hono**, **PostgreSQL**, **Drizzle ORM** e **Better Auth**, progettato per girare in container locale (Docker Compose) e in produzione serverless su **Vercel Functions (Fluid Compute)** con **Neon Postgres**.

## Funzionalità principali (Fase 1)

- **Autenticazione & Profilo Giocatore**:
  - Registrazione e login con **nickname + email + password** oppure accesso diretto tramite **Google OAuth 2.0**.
  - Supporto sia per sessioni cookie `HttpOnly` che per token `Authorization: Bearer`.
  - Gestione e verifica disponibilità nickname (univoco case-insensitive).
- **Classifiche per gioco e modalità**:
  - Registro unico dichiarativo ([src/config/games.ts](./src/config/games.ts)) per tutti i **9 giochi** di Eureka 2100! (`cocktail-guesser`, `wordle`, `sudoku`, `chess-mover`, `vita-da-imperatore`, `naughty-list-desk`, `tetromix`, `pac-maze`, `dice-of-destiny`) e le rispettive modalità.
  - Storico del miglior risultato personale per `(utente, gioco, modalità)` con supporto a classifiche crescenti (es. `tetromix/sprint40` in secondi) e decrescenti (punteggio).
  - Classifica pubblica **Top 1–10** + riga personale del giocatore autenticato con posizione e percentuale **`Top xx%`** sul totale dei partecipanti.

## Stack tecnico

- **Runtime & HTTP**: Node.js 22+, TypeScript `strict`, [Hono](https://hono.dev/) (`@hono/node-server` in locale, entrypoint [src/index.ts](./src/index.ts) su Vercel).
- **Database**: PostgreSQL 16 + Drizzle ORM + `pg` (`attachDatabasePool` da `@vercel/functions`).
- **Autenticazione**: Better Auth (self-hosted su PostgreSQL, plugin `bearer()`).
- **Validazione & Test**: Zod, Vitest, ESLint, Prettier.

## Comandi

```sh
npm run dev         # Avvia il server locale in watch mode (tsx)
npm test            # Esegue la suite di test Vitest
npm run typecheck   # Verifica TypeScript strict (tsc --noEmit)
npm run lint        # Verifica formattazione Prettier e regole ESLint
npm run format      # Formatta il codebase con Prettier
npm run build       # Verifica compilazione TypeScript
npm run db:generate # Genera una nuova migrazione SQL Drizzle
npm run db:migrate  # Applica le migrazioni pendenti in drizzle/
npm run db:push     # Allinea rapidamente lo schema sul DB di sviluppo
```

### Avvio rapido in locale con Docker Compose

```sh
docker compose up -d --build
```

Avvia **PostgreSQL 16** (`:5432`), applica automaticamente le migrazioni Drizzle e avvia l'API su `http://localhost:8000`.

## Struttura delle cartelle

```text
be-eureka2100/
├── AGENTS.md                        # Regole del backend per agenti e collaboratori
├── agents/                          # Documentazione modulare (architettura, API, DB/deploy, nuovi giochi)
├── drizzle/                         # Migrazioni SQL generate da Drizzle Kit
├── src/
│   ├── index.ts                     # Entrypoint Vercel (import Hono + export default app)
│   ├── dev.ts                       # Server Node locale (@hono/node-server)
│   ├── createApp.ts                 # Factory createApp() con CORS, secureHeaders, error handler e DI
│   ├── auth/                        # Configurazione Better Auth (email/password, Google OAuth, hook nickname)
│   ├── config/                      # Validazione .env (env.ts) e registro giochi/modalità (games.ts)
│   ├── db/                          # Pool Postgres lazy + attachDatabasePool, schema Drizzle e migrate.ts
│   ├── lib/                         # AppError, helper Zod e calcolo ranking Top xx%
│   ├── middleware/                  # optionalAuth e requireAuth
│   ├── repositories/                # Query Drizzle isolate (users, leaderboard_entries)
│   ├── services/                    # Logica di business disaccoppiata da HTTP
│   └── routes/                      # Router Hono /api/v1/* (health, games, users, scores, leaderboards)
├── tests/                           # Test unitari e HTTP API (Vitest)
├── Dockerfile                       # Immagine Node 22 per sviluppo locale
├── docker-compose.yml               # Stack locale PostgreSQL + API
└── vercel.json                      # Configurazione regione Vercel (fra1)
```

## Endpoint principali

| Metodo & Path                            | Auth          | Descrizione                                                                          |
| ---------------------------------------- | ------------- | ------------------------------------------------------------------------------------ |
| `GET /api/v1/health`                     | Pubblica      | Stato applicativo, ping DB e provider auth attivi                                    |
| `GET /api/v1/games`                      | Pubblica      | Catalogo giochi, modalità, metrica e ordinamento                                     |
| `POST /api/auth/sign-up/email`           | Pubblica      | Registrazione (`email`, `password`, `nickname`, `privacyAccepted`, `marketingOptIn`) |
| `POST /api/auth/sign-in/email`           | Pubblica      | Login email + password                                                               |
| `POST /api/auth/sign-in/social`          | Pubblica      | Avvio login Google OAuth 2.0                                                         |
| `GET /api/auth/get-session`              | Opzionale     | Stato sessione corrente                                                              |
| `POST /api/auth/sign-out`                | Autenticata   | Logout e revoca sessione                                                             |
| `GET /api/v1/users/nickname-available`   | Pubblica      | Controllo disponibilità nickname (`?nickname=...`)                                   |
| `GET /api/v1/users/me`                   | Autenticata   | Profilo giocatore autenticato                                                        |
| `PATCH /api/v1/users/me`                 | Autenticata   | Aggiornamento nickname, privacy e opt-in marketing                                   |
| `DELETE /api/v1/users/me`                | Autenticata   | Eliminazione definitiva account e dati in cascata                                    |
| `GET /api/v1/admin/*`                    | Admin / Key   | Analytics, gestione utenti/admin, audit log, newsletter e export CSV                 |
| `GET / POST /api/v1/unsubscribe`         | Pubblica HMAC | Disiscrizione 1-click dalle comunicazioni marketing                                  |
| `POST /api/v1/scores`                    | Autenticata   | Invio punteggio con risposta record, rank e `Top xx%`                                |
| `GET /api/v1/leaderboards/:gameId/:mode` | Opzionale     | Classifica pubblica Top 1–10 + riga personale `me`                                   |

Per il dettaglio completo dei payload e dei codici di errore consulta [agents/api-contract.md](./agents/api-contract.md).

## Deploy su Vercel & CI/CD

- **Produzione live**: `https://be-eureka2100.vercel.app` (regione `fra1` con **Neon Postgres** collegato via Vercel Marketplace).
- **Pipeline GitHub Actions** ([.github/workflows/deploy.yml](./.github/workflows/deploy.yml)):
  - Su PR e push verso `main`: esegue `lint`, `typecheck`, `test` e `build`.
  - Su push verso `main`: scarica le env da Vercel (`vercel pull`), applica le migrazioni Drizzle (`npm run db:migrate`) e pubblica con `vercel deploy --prebuilt --prod`.

Secrets richiesti su GitHub (_Settings → Secrets and variables → Actions_):

- `VERCEL_TOKEN`: token account/team Vercel.
- `VERCEL_ORG_ID`: ID organizzazione/team (`team_...`).
- `VERCEL_PROJECT_ID`: ID progetto Vercel (`prj_...`).

PRIMA BUILD SU VERCEL: 08-12-2026
