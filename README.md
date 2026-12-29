# FitTracker 🏋️‍♂️

[![Android Release](https://github.com/lukaferro/FitTracker/actions/workflows/release-android.yml/badge.svg)](https://github.com/lukaferro/FitTracker/actions/workflows/release-android.yml)
[![GitHub Release](https://img.shields.io/github/v/release/lukaferro/FitTracker?color=06B6D4&label=Release)](https://github.com/lukaferro/FitTracker/releases)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-9-119EFF?logo=capacitor&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Edge%20Functions-3ECF8E?logo=supabase&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-F59E0B)

**Aegis Arcade HUD Fitness Tracker** — app mobile Android e web per il tracciamento degli allenamenti in palestra realizzata con **Angular 22**, **Capacitor 9** e **Supabase**.

Gestisci le tue schede (Upper/Lower/Full Body/Custom) con rotazione continua e scelta manuale persistente, esplora il **Codex da 1.324 esercizi** con istruzioni in italiano e GIF animate on-demand, importa schede da PDF/Excel/CSV con parsing AI, traccia serie e recuperi affidabili a schermo spento (`+EXTRA`) e scala i livelli RPG con emblemi evolutivi.

---

## 📸 Anteprima dell'App

| Home Dashboard | Workout HUD & Rest Timer | Guida Esercizio & GIF |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" width="240" alt="Home Dashboard FitTracker" /> | <img src="docs/screenshots/workout.png" width="240" alt="Allenamento attivo con selettore varianti e timer recupero" /> | <img src="docs/screenshots/exercise-guide.png" width="240" alt="Modale guida esercizio con GIF e istruzioni in italiano" /> |
| Rotazione schede, obiettivo settimanale, XP e scelta manuale | Serie, suggerimenti live, varianti inline e barra recupero | Istruzioni passo-passo IT e GIF 180×180 (`© Gym visual`) |

| Codex 1.324 Esercizi | AI Tactical Coach | Profilo RPG & Emblemi |
| :---: | :---: | :---: |
| <img src="docs/screenshots/codex.png" width="240" alt="Codex 1324 esercizi con ricerca e filtri" /> | <img src="docs/screenshots/stats-coach.png" width="240" alt="AI Tactical Coach e progressioni pronte" /> | <img src="docs/screenshots/character.png" width="240" alt="Profilo personaggio RPG con emblema evolutivo" /> |
| Ricerca bilingue IT/EN, filtri muscolo/attrezzo e cache offline | Progressioni pronte, volume 7G e analisi palestra/affollamento | Emblemi evolutivi a 6 tier, statistiche STR/END/AGI/VIT e gear |

---

## ✨ Funzionalità principali

| Feature | Descrizione |
|---------|-------------|
| 📋 **Schede multi-giorno** | Rotazione continua Upper / Lower / Full Body / Custom (nessun reset settimanale) con **scelta manuale persistente** in Home |
| 🔀 **Varianti esercizi** | Selettore a tendina compatto con salvataggio diretto su Supabase, aggiunta al volo, **rinomina ed eliminazione inline** e storico separato |
| 📚 **Codex 1.324 Esercizi** | Catalogo navigabile (`/exercises`) con ricerca IT/EN, filtri muscolo/attrezzo, varianti intelligenti, istruzioni in italiano e **GIF 180×180 on-demand** con cache offline |
| 📥 **Smart Import** | Importazione da PDF, Excel (`.xlsx`/`.xls`), CSV, TSV e testo con multi-scheda AI, riconoscimento varianti multi-divisore e auto-match sul Codex |
| 💡 **Coach in-workout** | Suggerimento peso/rep per la serie successiva, note per esercizio, riordino reale e modale guida sopra l'header sticky |
| ⏱ **Rest Timer Android affidabile** | Sveglia esatta (`setAlarmClock`) anche a schermo spento/Doze, notifica con **countdown centrale grande**, barra in-app e tracciamento recupero effettivo con **overtime positivo (`+EXTRA`)** |
| 🤖 **AI Tactical Coach** | Consigli su progressioni, stalli, deload, varianti e riordino giorni in base a palestra, affollamento e abitudini (con conferma esplicita) |
| 🏅 **Progressione RPG & Emblemi** | XP, livelli, streak, volume settimanale, equipaggiamento ed **emblemi evolutivi a 6 tier** stile COD |
| 🔔 **Promemoria intelligenti** | Notifiche per giorni di allenamento, streak a rischio e richiami (max 1/giorno per tipo), salvataggio automatico istantaneo e diagnostica batteria Android |
| 🚀 **Avvio nativo pulito** | Splash screen con glitch animato solo sul logo (senza sovrapposizioni sulla UI) e skeleton HUD istantaneo al primo avvio |
| ☁️ **Sync Supabase offline-first** | Backup cloud, coda offline protetta, multi-device e persistenza sessione locale |
| 🔄 **Auto-update APK** | Controllo versioni in-app via Supabase Storage (`app-releases`) |
| 🎨 **UI Cyberpunk** | Tailwind CSS + Material Symbols, dark mode nativo ottimizzato per schermi AMOLED |

---

## 🚀 Quick Start

### Prerequisiti
- **Node.js 24+** e **npm 11+**
- **JDK 21+** (incluso in Android Studio JBR) + **Android SDK**
- **Progetto Supabase** (Database, Edge Functions e Storage)

### Installazione
```bash
# Clona
git clone https://github.com/lukaferro/FitTracker.git
cd FitTracker

# Installa dipendenze (su npm 12+ abilitare tarball remoto per xlsx)
npm ci --allow-remote=all

# Crea src/environments/environment.ts e environment.development.ts
# con supabaseUrl e supabaseKey del tuo progetto Supabase

# Applica schema DB e bucket Storage (con Supabase CLI collegata)
npx supabase db push --remote --yes

# Avvia dev server (browser)
npm start
# → http://localhost:4200
```

### Configurazione Autenticazione (Single-User)
L'app non include alcuna schermata di registrazione: tutte le tabelle dati (`workouts`, `exercises`, `workout_sessions`, `set_logs`, `session_exercise_logs`, `user_preferences`, `workout_categories`) e l'Edge Function `ai-coach` richiedono un utente autenticato (`authenticated`).

Dopo aver clonato il repo e collegato il tuo progetto Supabase:
1. Vai su **Supabase Dashboard → Authentication → Users → Add user → Create new user** e crea il tuo unico account (email + password).
2. Vai su **Authentication → Sign In / Providers** (o **Settings**) e:
   - **Disattiva** `Allow new users to sign up` (nessuno potrà registrarsi usando la `anon` key).
   - **Disattiva** `Allow anonymous sign-ins` (nessuno potrà ottenere una sessione anonima).
3. Apri l'app e accedi con l'email e la password create al punto 1. La sessione resta salvata localmente per funzionare anche offline.

### Sviluppo su dispositivo (Live Reload)
```bash
# Telefono con Debug USB attivo
npx cap run android -l --external
```

---

## 📦 Build & Release

### Build produzione (web)
```bash
npm run build
# Output in dist/FitTracker/
```

### Build APK Debug
```bash
npm run android:apk
# APK in: android/app/build/outputs/apk/debug/app-debug.apk
```

### Build APK Release (firmato)
```bash
# 1. Configura keystore in android/gradle.properties
# 2. Build
cd android && ./gradlew assembleRelease
# APK in: app/build/outputs/apk/release/app-release.apk
```

---

## 🔄 Sistema Auto-Update (Supabase)

L'app controlla aggiornamenti all'avvio leggendo `version.json` dal bucket **app-releases** su Supabase Storage.

### Struttura bucket `app-releases`
```
app-releases/
├── app-release.apk        # APK firmato (production)
├── app-debug.apk          # APK debug (testing)
└── version.json           # Manifest versione
```

### `version.json` format
```json
{
  "version": "1.7.1",
  "versionCode": 10701,
  "apkUrl": "https://<PROJECT>.supabase.co/storage/v1/object/public/app-releases/app-release.apk",
  "changelog": "Release v1.7.1",
  "publishedAt": "2026-12-29T23:00:00.000Z"
}
```

### Pubblicare una release (manuale)
```bash
# 1. Aggiorna version.ts o usa il tag GitHub vX.Y.Z
# 2. Build APK release
npm run android:sync
cd android && ./gradlew assembleRelease

# 3. Pubblica su Supabase Storage (opzionale da locale)
export SUPABASE_SERVICE_ROLE_KEY="eyJ..."
npm run android:publish-release "Changelog opzionale"
```

---

## 🤖 GitHub Actions - Release Automatica

Ogni push di un tag `v*` (es. `v1.7.1`) esegue:
1. Generazione `environment.ts` / `environment.development.ts` dai secret e test Vitest (`npx ng test --watch=false`)
2. Build Angular produzione + `npx cap sync android`
3. Build APK Release firmato con keystore (`./gradlew assembleRelease`)
4. Upload di `app-release.apk` e `version.json` su Supabase Storage (`app-releases`) + creazione GitHub Release

### Setup secrets
**GitHub → Settings → Secrets and variables → Actions**

| Secret | Descrizione |
|--------|-------------|
| `SUPABASE_URL` | `https://xxxxx.supabase.co` |
| `SUPABASE_ANON_KEY` | Publishable / Anon key del progetto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (usata solo per upload su Storage) |
| `ANDROID_KEYSTORE_BASE64` | Keystore `.keystore` codificato in base64 |
| `ANDROID_KEYSTORE_PASSWORD` | Password del keystore |
| `ANDROID_KEY_ALIAS` | Alias della chiave (`fit-tracker`) |
| `ANDROID_KEY_PASSWORD` | Password della chiave |

**Supabase Edge Function Secret (`ai-coach`)**: impostare `GEMINI_API_KEY` su Supabase (`npx supabase secrets set GEMINI_API_KEY=...`) per abilitare l'AI Tactical Coach e il parsing AI multi-scheda.

### Creare keystore (una volta)
```bash
keytool -genkeypair -v -keystore fit-tracker-release.keystore \
  -alias fit-tracker -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass <PASSWORD> -keypass <PASSWORD> \
  -dname "CN=FitTracker, OU=Dev, O=FitTracker, L=City, S=State, C=IT"

# Converti in base64 per GitHub secret
base64 -w 0 fit-tracker-release.keystore
```

### Trigger release
```bash
git tag -a v1.7.1 -m "Release v1.7.1"
git push origin v1.7.1
# GitHub Actions fa tutto il resto ✨
```

---

## 🏗 Architettura

```
src/
├── app/
│   ├── core/
│   │   ├── guards/                    # authGuard, guestOnlyGuard (route protette)
│   │   ├── models/                    # Workout, Exercise, Session, ExerciseCatalog, CoachContext, Reminders
│   │   ├── services/
│   │   │   ├── auth.service.ts             # Login email/password + sessione offline
│   │   │   ├── workout.service.ts          # CRUD schede + coda offline + varianti (save/rename/delete)/note/ordine
│   │   │   ├── user-preferences.service.ts # Lingua, onboarding, coach_context, reminder_preferences, categorie
│   │   │   ├── exercise-catalog.service.ts # Codex 1.324 esercizi + ricerca/matching/cache GIF
│   │   │   ├── supabase.service.ts         # Client Supabase + persistenza sessione
│   │   │   ├── ai-coach.service.ts         # AI Tactical Coach + context palestra/affollamento
│   │   │   ├── reminder.service.ts         # Promemoria allenamento e streak (auto-save, anti-spam)
│   │   │   ├── app-update.service.ts       # Auto-update da Supabase Storage
│   │   │   └── timer.service.ts            # Rest timer + tracking +EXTRA + bridge nativo Android
│   │   └── version.ts                 # APP_VERSION, APP_VERSION_CODE
│   ├── features/
│   │   ├── auth/                      # LoginComponent (solo accesso, no registrazione)
│   │   ├── home/                      # Dashboard + scelta manuale persistente + proposta Coach AI
│   │   ├── workout/                   # Active workout, varianti inline, note, riordino, suggerimenti serie
│   │   ├── exercises/                 # Codex 1.324 esercizi (/exercises) con filtri IT/EN
│   │   ├── history/                   # Cronologia sessioni + ordine reale + note per esercizio
│   │   ├── stats/                     # Coach AI, profilo palestra/affollamento, promemoria, diagnostica batteria
│   │   ├── character/                 # Profilo RPG (XP, livello, emblema evolutivo, statistiche, gear)
│   │   ├── import/                    # Smart Import Modal + parser varianti + auto-match Codex
│   │   ├── onboarding/                # Wizard prima configurazione
│   │   └── shared/                    # HUD, i18n, level-emblem, exercise-guide-modal, profile-medal
│   └── environments/                  # environment.ts (Supabase config)
├── public/
│   └── data/exercise-catalog.json     # Indice compatto Codex (1.324 esercizi, ~224 KB gzip)
├── android/app/src/main/java/com/lucaferro/fittracker/
│   ├── MainActivity.java              # Bridge Capacitor + splash screen glitch nativo pulito
│   ├── AppUpdaterPlugin.java          # Download & installazione APK in-app
│   ├── RestTimerController.java       # Sveglia recupero setAlarmClock + notifica countdown centrale
│   ├── RestTimerLiveService.java      # Foreground service leggero (cambio colore -5s ciano → ambra)
│   ├── RestTimerAlarmService.java     # Audio/vibrazione sveglia recupero
│   ├── RestTimerNativePlugin.java     # Bridge Capacitor timer, promemoria e batteria
│   ├── RestTimerStore.java            # Persistenza stato timer & deep-link esercizio
│   ├── RestTimerActionReceiver.java   # Azioni notifica, sveglia e promemoria
│   ├── WorkoutReminderController.java # Promemoria allenamento/streak anti-spam
│   └── ReminderBootReceiver.java      # Ripristino promemoria al riavvio dispositivo
├── supabase/
│   ├── functions/ai-coach/            # Edge Function (Deno) - AI Coach & parser varianti
│   └── migrations/                    # Schema DB e bucket Storage (incl. actual_rest_seconds)
└── scripts/
    ├── build-exercise-catalog.mjs     # Genera public/data/exercise-catalog.json dal dataset
    └── publish-android-release.mjs    # Upload APK + manifest su Supabase Storage
```

---

## 🗄 Database Schema & Storage (Supabase)

Lo schema completo è versionato in [supabase/migrations/](supabase/migrations):
- `workouts`: schede di allenamento (`split_type`, `is_active`, `order_index`)
- `exercises`: esercizi collegati a ciascuna scheda (`target_sets`, `target_reps`, `rest_seconds`, `muscle_group`, `variants`)
- `workout_sessions`: sessioni svolte (`started_at`, `completed_at`, `duration_minutes`)
- `set_logs`: serie registrate (`weight_kg`, `reps`, `rpe`, `is_warmup`, `variant_name`, `execution_order`, **`actual_rest_seconds`**)
- `session_exercise_logs`: note per singolo esercizio, variante selezionata e ordine reale eseguito per sessione
- `user_preferences`: lingua (`it`/`en`), equipaggiamento, flag onboarding, `coach_context` (palestra/affollamento/abitudini) e `reminder_preferences`
- `workout_categories`: categorie personalizzate con colore associato
- Storage bucket pubblico `app-releases`: distribuzione di `app-release.apk` e `version.json`

**RLS abilitato** su tutte le tabelle pubbliche con accesso consentito esclusivamente al ruolo `authenticated` (nessun accesso `anon`). Il bucket `app-releases` resta in sola lettura pubblica per il controllo aggiornamenti APK.

---

## 🌐 Deploy Web (Opzionale)

### Vercel / Netlify / Firebase Hosting
```bash
npm run build
# Deploy dist/FitTracker/ folder
```

### Variabili ambiente produzione
```env
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
```

---

## 🛠 Script utili

| Comando | Descrizione |
|---------|-------------|
| `npm start` | Dev server (localhost:4200) |
| `npm run build` | Build produzione |
| `npm run catalog:build` | Rigenera `public/data/exercise-catalog.json` (1.324 esercizi) |
| `npm run android:sync` | Build + `cap sync android` |
| `npm run android:apk` | Build APK debug |
| `npm run android:publish-release "changelog"` | Upload APK + manifest su Supabase |
| `npm test` | Unit tests (Vitest) |
| `npx cap open android` | Apri in Android Studio |
| `npx cap run android -l --external` | Live reload su device |

---

## 📱 Requisiti Android

| Requisito | Versione |
|-----------|----------|
| `minSdkVersion` | 26 (Android 8.0) |
| `targetSdkVersion` | 37 |
| `compileSdkVersion` | 37 |
| Architetture | arm64-v8a, armeabi-v7a |

---

## 🤝 Contribuire

1. Fork del repo
2. Crea branch: `git checkout -b feature/amazing-feature`
3. Commit: `git commit -m "feat: amazing feature"`
4. Push: `git push origin feature/amazing-feature`
5. Apri Pull Request

### Convenzioni commit (Conventional Commits)
```
feat:     nuova funzionalità
fix:      bug fix
docs:     documentazione
style:    formattazione (prettier)
refactor: rifattoring
test:     test
chore:    manutenzione (deps, config)
```

---

## 📄 Licenza & Crediti

**MIT License** per il codice sorgente — vedi [LICENSE](LICENSE) per dettagli.

### Dataset & Media Esercizi
- Metadati e istruzioni esercizi basati su [`hasaneyldrm/exercises-dataset`](https://github.com/hasaneyldrm/exercises-dataset) (licenza **MIT**).
- Le GIF e immagini dimostrative 180×180 caricate on-demand dal Codex sono **© Gym visual — [https://gymvisual.com/](https://gymvisual.com/)**.

### Stack & Librerie
- **Angular 22** + **Capacitor 9** + **Supabase**
- **Tailwind CSS** per styling
- **pdfjs-dist** per parsing PDF
- **SheetJS (xlsx)** per parsing Excel/CSV
- **Material Symbols** per icone
- **Vitest** per testing

---

**Made with 💪 by [Luca Ferro](https://github.com/lukaferro)**
