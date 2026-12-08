# Come Aggiungere un Nuovo Gioco o Modalità

Grazie al registro dichiarativo in [`src/config/games.ts`](../src/config/games.ts), aggiungere un nuovo gioco (es. `slot-10`) o una nuova modalità non richiede nuove route, nuove tabelle SQL o nuove query.

## Passi sul Backend (`be-eureka2100`)

1. **Aggiungi la voce in `GAME_REGISTRY`** dentro `src/config/games.ts`:
   ```ts
   {
     gameId: 'nuovo-gioco',
     title: 'Nuovo Gioco',
     modes: [
       {
         mode: 'classic',
         label: 'Classica',
         metricUnit: 'points', // oppure 'seconds'
         sortDirection: 'desc', // 'desc' = punteggio più alto vince; 'asc' = tempo più basso vince
         minScore: 0,
         maxScore: 1_000_000
       }
     ]
   }
   ```
2. **Aggiorna i test** in `tests/games.test.ts` se necessario.
3. **Esegui la verifica completa**:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```

Automaticamente diventano attivi:

- `GET /api/v1/games` con il nuovo gioco/modalità;
- `POST /api/v1/scores` con validazione range e metriche;
- `GET /api/v1/leaderboards/nuovo-gioco/classic` con Top 1–10 + riga giocatore + `Top xx%`.

## Passo sul Frontend (`project-c-ckguesser-fe-svelte`)

Aggiungi il mapping del nuovo gioco dentro `src/lib/services/scoreMapper.ts` (funzioni `extractScoreFromScreen` e `getGameModesCatalog`), senza modificare nessuna schermata di gioco esistente.
