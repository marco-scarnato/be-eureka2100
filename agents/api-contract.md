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
			"modes": [
				{
					"mode": "marathon",
					"label": "Maratona",
					"metricUnit": "points",
					"sortDirection": "desc"
				},
				{
					"mode": "sprint40",
					"label": "Sprint 40 Righe",
					"metricUnit": "seconds",
					"sortDirection": "asc"
				},
				{ "mode": "turbo", "label": "Turbo", "metricUnit": "points", "sortDirection": "desc" }
			]
		}
	],
	"authProviders": { "emailPassword": true, "google": false }
}
```

---

## 2. Autenticazione (`/api/auth/*` — Better Auth)

### `POST /api/auth/sign-up/email`

Body:

```json
{
	"email": "player@example.com",
	"password": "password123",
	"name": "PlayerOne",
	"nickname": "PlayerOne"
}
```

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
		"image": null
	}
}
```

### `PATCH /api/v1/users/me` (Autenticata)

Body: `{ "nickname": "NuovoNick" }`

- Verifica formato e unicità case-insensitive, imposta `nicknameConfirmed: true`.
- **200 OK**: `{ "user": { ... } }`
- **409 Conflict** se già usato da un altro account.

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
