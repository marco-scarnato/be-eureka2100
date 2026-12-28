# Contratto API REST — Fase 1

Tutte le risposte di errore seguono il formato uniforme:

```json
{
	"error": {
		"code": "STRING_CODE",
		"message": "Messaggio leggibile",
		"details": {}
	}
}
```

Per l'autenticazione da SPA cross-origin o client API, Better Auth supporta sia **cookie `HttpOnly`** sia **`Authorization: Bearer <token>`** (il token viene restituito nell'header `set-auth-token` su login/signup e accettato su tutte le route protette).

---

## 1. Sistema & Catalogo

### `GET /api/v1/health` (Pubblica)

- **200 OK** (o **503** se `db: "error"`):

```json
{
	"status": "ok",
	"db": "ok",
	"authProviders": { "emailPassword": true, "google": false },
	"timestamp": "2026-12-07T19:00:00.000Z"
}
```

### `GET /api/v1/games` (Pubblica)

Restituisce tutti i giochi e modalità registrati in `src/config/games.ts` + i provider auth attivi:

```json
{
	"games": [
		{
			"gameId": "tetromix",
			"title": "Tetromix",
			"category": "arcade",
			"isNew": false,
			"modes": [
				{
					"mode": "marathon",
					"label": "Maratona",
					"metricUnit": "points",
					"sortDirection": "desc"
				}
			]
		}
	],
	"authProviders": { "emailPassword": true, "google": false }
}
```

### `GET /api/v1/games/popular` (Pubblica)

Restituisce la classifica di popolarità dei giochi ordinata per `playsCount` decrescente (combinazione di `game_play_stats` e `leaderboard_entries`):

```json
{
	"games": [
		{
			"gameId": "wordle",
			"title": "Wordle",
			"category": "parole",
			"isNew": false,
			"playsCount": 148,
			"playersCount": 32
		}
	]
}
```

### `POST /api/v1/games/:gameId/play` (Pubblica)

Incrementa atomicamente il contatore `plays_count` di un gioco valido in `game_play_stats` (ritorna `404 GAME_NOT_FOUND` se `gameId` non esiste):

- **200 OK**: `{ "gameId": "wordle", "playsCount": 149 }`

---

## 2. Autenticazione (`/api/auth/*` — Better Auth)

### `POST /api/auth/sign-up/email`

Body:

```json
{
	"email": "player@example.com",
	"password": "password123",
	"name": "PlayerOne",
	"nickname": "PlayerOne",
	"privacyAccepted": true,
	"marketingOptIn": false
}
```

- Richiede `privacyAccepted: true` (altrimenti `400 BAD_REQUEST`) e salva timestamp + versione informativa (`privacyAcceptedAt`, `privacyVersion`).
- `marketingOptIn` è facoltativo (default `false`); se `true` salva `marketingOptInUpdatedAt`.
- Valida `nickname` (3–20 caratteri `[a-zA-Z0-9_-]`, univoco case-insensitive).
- Invia automaticamente un codice OTP a 6 cifre via email (scadenza 10 minuti, max 5 tentativi) e ritorna `token: null` fino alla verifica.
- `409 Conflict` se email o nickname risultano già registrati.

### `POST /api/auth/email-otp/verify-email`

Body: `{ "email": "player@example.com", "otp": "123456" }`

- Verifica il codice OTP, imposta `emailVerified: true` e autentica automaticamente l'utente (`token` + cookie di sessione).

### `POST /api/auth/email-otp/send-verification-otp`

Body: `{ "email": "player@example.com", "type": "email-verification" }`

- Rigenera e reinvia un nuovo codice OTP a 6 cifre (rate-limitato).

### `POST /api/auth/sign-in/email`

Body: `{ "email": "...", "password": "..." }`

- Imposta cookie di sessione ed espone l'header `set-auth-token` per uso Bearer.
- Ritorna `403` (`EMAIL_NOT_VERIFIED`) se l'account non ha ancora confermato il codice OTP.

### `POST /api/auth/sign-in/social` & `GET /api/auth/callback/google`

Body: `{ "provider": "google", "callbackURL": "http://localhost:5173/" }`

- Al primo login genera automaticamente un nickname univoco provvisorio con `nicknameConfirmed: false`.

### `POST /api/auth/request-password-reset`

Body: `{ "email": "player@example.com", "redirectTo": "https://www.console-eureka-2100.com/reset-password" }`

- Invia via Resend un link sicuro a `${FRONTEND_URL}/reset-password?token=...` (valido 1 ora). Risponde sempre positivamente per prevenire email enumeration.

### `POST /api/auth/reset-password`

Body: `{ "newPassword": "nuovaPassword123!", "token": "..." }`

- Valida il token monouso, aggiorna la password e revoca il token.

### `POST /api/auth/sign-out`

Revoca la sessione corrente.

### `GET /api/auth/get-session`

Restituisce la sessione corrente o `null`.

---

## 3. Profilo Utente (`/api/v1/users/*`)

### `GET /api/v1/users/nickname-available?nickname=PlayerOne` (Pubblica)

- **200 OK**: `{ "nickname": "PlayerOne", "available": true }` (oppure `available: false` con `reason`: `"invalid_format"` | `"taken"`).

### `GET /api/v1/users/me` (Autenticata)

- **200 OK**:

```json
{
	"user": {
		"id": "usr_123",
		"email": "player@example.com",
		"name": "PlayerOne",
		"nickname": "PlayerOne",
		"nicknameConfirmed": true,
		"image": null,
		"privacyAccepted": true,
		"privacyAcceptedAt": "2026-12-09T09:55:00.000Z",
		"privacyVersion": "2026-12-09",
		"marketingOptIn": false,
		"marketingOptInUpdatedAt": null
	}
}
```

### `PATCH /api/v1/users/me` (Autenticata)

Body (almeno un campo richiesto):

```json
{
	"nickname": "NuovoNick",
	"marketingOptIn": true,
	"privacyAccepted": true
}
```

- Verifica formato e unicità case-insensitive se presente `nickname` (imposta `nicknameConfirmed: true`).
- Aggiorna consenso email marketing (`marketingOptIn` + timestamp `marketingOptInUpdatedAt`) e/o accettazione privacy.
- **200 OK**: `{ "user": { ... } }`
- **409 Conflict** se il nickname è già usato da un altro account.

### `DELETE /api/v1/users/me` (Autenticata)

Elimina definitivamente l'account corrente e tutti i dati associati (profilo, sessioni, account OAuth, verifiche OTP e record classifica in cascata).

Body: `{ "confirmation": "Confermo Eliminazione" }`

- **200 OK**: `{ "deleted": true }`
- **400 Bad Request** (`VALIDATION_ERROR`) se la frase di conferma non corrisponde esattamente a `"Confermo Eliminazione"`.
- **401 Unauthorized** se non autenticato.

---

## 4. Punteggi e Classifiche

### `POST /api/v1/scores` (Autenticata)

Invia il risultato di una partita terminata. Mantiene **1 riga per `(userId, gameId, mode)`** con il miglior risultato personale:

```json
{
	"gameId": "tetromix",
	"mode": "marathon",
	"score": 19500,
	"metadata": { "levelReached": 8, "linesCleared": 74 }
}
```

- **200 OK**:

```json
{
	"gameId": "tetromix",
	"mode": "marathon",
	"score": 19500,
	"bestScore": 19500,
	"isNewRecord": true,
	"attemptsCount": 4,
	"rank": 27,
	"totalPlayers": 142,
	"topPercent": 20,
	"topPercentLabel": "Top 20%",
	"inTopTen": false,
	"achievedAt": "2026-12-07T18:30:00.000Z"
}
```

### `GET /api/v1/leaderboards/:gameId/:mode` (Opzionalmente Autenticata)

Restituisce la classifica pubblica **Top 1–10** e la riga personale **`me`** (con `Top xx%`) se il chiamante è autenticato ed ha almeno un risultato registrato:

```json
{
	"gameId": "tetromix",
	"mode": "marathon",
	"title": "Tetromix",
	"modeLabel": "Maratona",
	"sortDirection": "desc",
	"metricUnit": "points",
	"totalPlayers": 142,
	"top": [
		{
			"rank": 1,
			"nickname": "Marco",
			"score": 48200,
			"achievedAt": "2026-12-07T18:00:00.000Z",
			"isCurrentUser": false
		}
	],
	"me": {
		"rank": 27,
		"nickname": "PlayerOne",
		"score": 19500,
		"topPercent": 20,
		"topPercentLabel": "Top 20%",
		"inTopTen": false,
		"achievedAt": "2026-12-07T18:30:00.000Z"
	}
}
```

Formula percentuale:
`topPercent = Math.max(1, Math.min(100, Math.ceil((rank / totalPlayers) * 100)))`.

---

## 5. Admin, Analytics, Newsletter & Disiscrizione

### Autenticazione Admin (`/api/v1/admin/*`)

Ogni endpoint admin accetta **in alternativa**:

- Sessione / token Bearer di un utente autenticato con `role = "admin"` oppure `"super_admin"`.
- Header `x-admin-api-key: <ADMIN_API_KEY>` (oppure `Authorization: Bearer <ADMIN_API_KEY>`), trattato come `super_admin`.

Errori:

- **401 Unauthorized** se mancano credenziali o la chiave API non è valida.
- **403 Forbidden** se l'utente autenticato ha ruolo `user` (o `admin` su rotte riservate a `super_admin`).

### Endpoints Admin disponibili

- `GET /api/v1/admin/me` — Profilo attore admin corrente (`kind`, `role`, `email`).
- `GET /api/v1/admin/analytics/overview` — KPI utenti (totali, verificati, opt-in marketing, ultimi 7/30 giorni, trend giornaliero), metriche classifiche per gioco/modalità e riepilogo campagne.
- `GET /api/v1/admin/users?search=&role=&emailVerified=&marketingOptIn=&page=1&pageSize=25` — Lista paginata utenti con contatore punteggi.
- `GET /api/v1/admin/users/:id` — Dettaglio utente e relativi punteggi in classifica.
- `DELETE /api/v1/admin/users/:id` — Eliminazione utente (impedisce auto-eliminazione e cancellazione dell'ultimo `super_admin`).
- `DELETE /api/v1/admin/scores/:entryId` — Rimozione singolo record di classifica (moderazione).
- `GET /api/v1/admin/admins` — Lista utenti con ruolo `admin` o `super_admin`.
- `POST /api/v1/admin/admins` (**solo `super_admin`**) — Crea nuovo admin (`{ mode: "create", email, password, nickname, role }`) o promuove un utente esistente (`{ mode: "promote", email, role }`).
- `PATCH /api/v1/admin/admins/:id/role` (**solo `super_admin`**) — Aggiorna ruolo (`user` | `admin` | `super_admin`).
- `GET /api/v1/admin/audit-logs?limit=50` — Storico azioni amministrative (`admin_audit_logs`).
- `GET /api/v1/admin/email-templates` & `POST /api/v1/admin/email-templates` — Libreria template HTML caricati dal CRM con sanitizzazione server-side e auto-rilevamento `{{variabili}}`.
- `PATCH /api/v1/admin/email-templates/:id` & `DELETE /api/v1/admin/email-templates/:id` — Aggiornamento o eliminazione di un template HTML.
- `POST /api/v1/admin/email-templates/:id/preview` — Anteprima server-side con dati di esempio e verifica automatica del footer di disiscrizione.
- `GET /api/v1/admin/campaigns` & `POST /api/v1/admin/campaigns` — Lista e creazione campagne (da `templateId` o HTML diretto, con supporto audience `all_verified_opt_in`, `game:<id>`, `emails:<lista>` e pianificazione opzionale `scheduledAt`).
- `POST /api/v1/admin/campaigns/:id/test` (`{ testEmail }`) — Invio email di prova `[TEST]`.
- `POST /api/v1/admin/campaigns/:id/send` — Invio immediato o pianificazione ibrida (Resend nativo `scheduled_at` entro 72h -> `scheduled_provider`; coda DB -> `scheduled` oltre 72h). Garantisce sempre bottone "Disiscriviti" e header `List-Unsubscribe`.
- `POST /api/v1/admin/campaigns/:id/cancel` — Annulla una campagna pianificata su DB (`status = "scheduled"`).
- `GET /api/v1/admin/game-insights/survey` & `DELETE /api/v1/admin/game-insights/survey/:bucketId` — Dati reali raccolti dal gioco Survey e moderazione bucket.
- `GET /api/v1/admin/marketing-contacts?format=json|csv&includeUnverified=true` — Export contatti JSON/CSV (default solo verificati con opt-in).

### Disiscrizione GDPR (`GET`/`POST /api/v1/unsubscribe` & `POST /api/v1/unsubscribe/by-email`)

- `GET` / `POST /api/v1/unsubscribe?token=...` — Endpoint pubblico firmato HMAC-SHA256 per revocare immediatamente `marketing_opt_in = false` senza richiedere login (supporta sia link email che `List-Unsubscribe=One-Click` RFC 8058).
- `POST /api/v1/unsubscribe/by-email` (`{ "email": "...", "website": "" }`) — Endpoint pubblico rate-limitato (con honeypot anti-bot e risposta anti-enumeration) per permettere la disiscrizione inserendo manualmente la propria email senza autenticazione.

### Cron Interno (`GET` / `POST /api/v1/internal/cron/dispatch-campaigns`)

- Protetto da `Authorization: Bearer <CRON_SECRET>` (invocato automaticamente da Vercel Cron). Invia le campagne con `status = "scheduled"` e `scheduled_at <= now()`.

---

## 6. Sfide del Giorno (`/api/v1/daily/*`) & Raccolta Dati Survey (`/api/v1/survey/*`)

### `GET /api/v1/daily` & `GET /api/v1/daily/:gameId` (Pubblica, `Cache-Control: no-store`)

- Restituisce la configurazione giornaliera sincronizzata dal database (`daily_challenges`, fuso orario `Europe/Rome`) per `wordle`, `quartets`, `scale`, `survey` con `dateKey`, `challengeNumber`, `seed`, `overrideKey`, `serverNowIso` e `nextResetAtIso`.

### `POST /api/v1/survey/responses` (Pubblica)

- Body: `{ "questionId": "sv-01", "answer": "l'ombrellone", "matchedLabel": "Ombrellone", "source": "gameplay" | "postgame" }`.
- Normalizza l'input ed esegue deduplicazione per chiave canonica, alias, radice singolare/plurale italiana e typo tolleranti in `survey_answer_buckets`.

### `GET /api/v1/survey/stats/:questionId` (Pubblica) & `GET /api/v1/survey/export` (Solo Admin)

- Restituiscono i bucket aggregati e le percentuali calcolate dai voti reali raccolti.

---

## 7. Gamification, Profilo Ricco & Avatar (`/api/v1/gamification/*`, `/api/v1/profiles/*`)

### `PATCH /api/v1/users/me` (estensione gamification)

Accetta anche:

- `avatarId`: `string | null` — slug avatar selezionato (validato su DB: deve essere attivo e sbloccato; **403 `AVATAR_LOCKED`** se raro non sbloccato).
- `profilePublic`: `boolean` — abilita/disabilita la visibilità del profilo pubblico `/api/v1/profiles/:nickname`.
- `pinnedAchievementIds`: `string[]` (max 3 UUID) — trofei sbloccati fissati in bacheca.

### `POST /api/v1/scores` (estensione additiva)

La risposta include opzionalmente `gamification: { streaks, todayDaily, unlockedAchievements, unlockedAvatars }` aggiornata lato server (`Europe/Rome`).

### `GET /api/v1/leaderboards/:gameId/:mode` (estensione additiva)

Ogni entry in `top[]` e la riga `me` includono `avatarId: string | null`.

### `GET /api/v1/gamification/catalog` (Pubblica)

Restituisce il catalogo degli avatar attivi (`avatars[]`) e degli obiettivi/trofei attivi (`achievements[]`, con titolo/descrizione mascherati se `isSecret = true`).

### `GET /api/v1/gamification/me` (Autenticata, `no-store`)

Restituisce il profilo gamification completo dell'utente corrente (con backfill retroattivo automatico al primo accesso se `retroactive_synced_at` è nullo): `user`, `rank`, `stats`, `streaks`, `todayDaily`, `pinnedAchievementIds`, `achievements` (con progresso `progressCurrent/progressTarget/progressPct`), `avatars` (con flag `unlocked`), `records`.

### `POST /api/v1/gamification/matches` (Autenticata)

Registra il completamento di una partita anche senza punteggio valido in classifica (es. Wordle persa, 0 pt; esclude gli abbandoni):
`{ "gameId": "wordle", "mode": "daily", "outcome": "lost", "score": 0, "isDaily": true }` -> restituisce `GamificationDelta`.

### `GET /api/v1/profiles/:nickname` (Opzionalmente Autenticata, `no-store`)

Restituisce il profilo pubblico condivisibile per nickname (case-insensitive, **senza** email o campi GDPR). Restituisce `404 PROFILE_NOT_FOUND` se l'utente non esiste o ha `profilePublic = false` (tranne al proprietario autenticato).

### Endpoints Admin Gamification (`/api/v1/admin/*`)

- `GET /api/v1/admin/gamification/overview` — KPI streak, sblocchi totali/7gg/30gg, unlock rate per trofeo, adozione avatar.
- `GET /api/v1/admin/gamification/achievements` — Lista completa trofei con conteggio e % di sblocco.
- `POST /api/v1/admin/gamification/achievements` — Crea nuovo trofeo.
- `PATCH /api/v1/admin/gamification/achievements/:id` — Aggiorna soglia, punti, tier, testi IT/EN, `isActive`, `isSecret`, `rewardAvatarId`.
- `DELETE /api/v1/admin/gamification/achievements/:id` — Elimina trofeo.
- `GET /api/v1/admin/gamification/avatars` & `PATCH /api/v1/admin/gamification/avatars/:slug` — Gestione metadati avatar, `unlockAchievementSlug`, `isActive`, `sortOrder`.
- `POST /api/v1/admin/gamification/backfill` — Backfill retroattivo su tutti gli utenti.
- `POST /api/v1/admin/users/:id/achievements` (`{ achievementId }`), `DELETE /api/v1/admin/users/:id/achievements/:achievementId`, `POST /api/v1/admin/users/:id/streaks/reset` — Moderazione e assegnazione manuale (audit logged).
- `GET /api/v1/admin/users/:id` — Arricchito opzionalmente con `gamification: { streaks, unlockedAchievements }`.
