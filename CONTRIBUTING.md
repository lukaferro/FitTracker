# Contribuire a FitTracker

Grazie per l'interesse in FitTracker! Questo documento spiega come proporre
correzioni e miglioramenti in modo semplice e ordinato.

## Prima di iniziare

- Controlla le [issue aperte](https://github.com/lukaferro/FitTracker/issues)
  per verificare che il problema o l'idea non siano già stati segnalati.
- Per cambiamenti grandi o nuove funzionalità, apri prima una issue per
  discuterne: evita di lavorare a vuoto su qualcosa che potrebbe non essere
  in linea con la direzione del progetto.
- Rispetta il [Codice di condotta](CODE_OF_CONDUCT.md).

## Setup locale

I prerequisiti e i passaggi completi sono nel [README](README.md#quick-start).
In sintesi:

```bash
git clone https://github.com/lukaferro/FitTracker.git
cd FitTracker
npm ci
npm start
# → http://localhost:4200
```

Servono Node.js 24+, npm 11+ e un progetto Supabase proprio (vedi README per
la configurazione dell'autenticazione single-user). Non committare mai chiavi,
token o file `environment.ts` con credenziali reali.

## Flusso di lavoro

1. Fai un fork del repo.
2. Crea un branch descrittivo: `git checkout -b feature/amazing-feature`
   (oppure `fix/...`, `docs/...`).
3. Fai le modifiche, tenendole piccole e mirate: una PR, un argomento.
4. Verifica in locale:
   - `npm test` — unit test (Vitest)
   - `npm run build` — build di produzione
5. Committa seguendo le convenzioni qui sotto.
6. Pusha il branch e apri una Pull Request verso `main`, compilando il
   template.

## Convenzioni commit (Conventional Commits)

```
feat:     nuova funzionalità
fix:      bug fix
docs:     documentazione
style:    formattazione (prettier)
refactor: rifattoring
test:     test
chore:    manutenzione (deps, config)
```

Esempi: `feat(timer): avviso di fine recupero come sveglia`,
`fix(import): riconosci divisori multipli tra varianti`.

## Issue

Usa i template disponibili:

- **Bug report** per malfunzionamenti: descrivi cosa succede, cosa ti
  aspettavi e come riprodurlo.
- **Feature request** per idee e miglioramenti: descrivi il problema che
  risolve e come immagini la soluzione.

## Licenza

Contribuendo accetti che il tuo contributo sia rilasciato sotto la licenza
[MIT](LICENSE) del progetto.
