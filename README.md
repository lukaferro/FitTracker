# FitTracker 🏋️‍♂️

[![Android Release](https://github.com/lukaferro/FitTracker/actions/workflows/release-android.yml/badge.svg)](https://github.com/lukaferro/FitTracker/actions/workflows/release-android.yml)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-9-119EFF?logo=capacitor&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Edge%20Functions-3ECF8E?logo=supabase&logoColor=white)

**Aegis Arcade HUD Fitness Tracker** — app mobile/web per il tracciamento degli allenamenti in palestra realizzata con **Angular 22**, **Capacitor 9** e **Supabase**.

Gestisci le tue schede (Upper/Lower/Full Body/Custom), importa file PDF, Excel (`.xlsx`/`.xls`), CSV o Google Fogli con divisione automatica multi-scheda AI, traccia serie/recuperi e scala i livelli RPG.

---

## ✨ Funzionalità principali

| Feature | Descrizione |
|---------|-------------|
| 📋 **Schede multi-giorno** | Rotazione continua Upper / Lower / Full Body / Custom (nessun reset settimanale) |
| 🔀 **Varianti esercizi** | Selettore varianti con pesi/storico separati + aggiunta al volo durante l'allenamento |
| 📥 **Smart Import** | PDF, Excel (.xlsx/.xls), CSV, TSV, testo con riconoscimento varianti multi-divisore |
| 💡 **Coach in-workout** | Suggerimento peso/rep per serie successiva, note per esercizio, riordino reale e animazione completamento |
| 🤖 **AI Tactical Coach** | Consigli su progressioni/stalli, deload, varianti e riordino giorni per palestra, affollamento e abitudini (con conferma esplicita) |
| 📊 **Statistiche RPG** | XP, livelli, medaglie, streak, volume per gruppo muscolare |
| ⏱ **Rest Timer Android** | Avviso tipo sveglia, HUD cyberpunk, rimozione automatica all'apertura e tap diretto sull'esercizio in corso |
| 🔔 **Promemoria** | Notifiche configurabili per giorni di allenamento, streak a rischio e richiami (max 1/giorno per tipo) |
| ☁️ **Sync Supabase** | Backup cloud, multi-device, offline-first |
| 🔄 **Auto-update** | Controllo versioni via Supabase Storage (APK) |
| 🎨 **UI Cyberpunk** | Tailwind CSS + Material Symbols, dark mode nativo |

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
L'app non include alcuna schermata di registrazione: tutte le tabelle dati (`workouts`, `exercises`, `workout_sessions`, `set_logs`, `user_preferences`, `workout_categories`) e l'Edge Function `ai-coach` richiedono un utente autenticato (`authenticated`).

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
  "version": "1.5.0",
  "versionCode": 10500,
  "apkUrl": "https://<PROJECT>.supabase.co/storage/v1/object/public/app-releases/app-release.apk",
  "changelog": "Release v1.5.0",
  "publishedAt": "2026-12-21T15:00:00.000Z"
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

Ogni push di un tag `v*` (es. `v1.5.0`) esegue:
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
git tag -a v1.5.0 -m "Release v1.5.0"
git push origin v1.5.0
# GitHub Actions fa tutto il resto ✨
```

---

## 🏗 Architettura

```
src/
├── app/
│   ├── core/
│   │   ├── guards/           # authGuard, guestOnlyGuard (route protette)
│   │   ├── models/           # Workout, Exercise, Session, CoachContext, Reminders, Varianti, Suggerimenti serie
│   │   ├── services/
│   │   │   ├── auth.service.ts         # Login email/password + sessione offline
│   │   │   ├── workout.service.ts      # CRUD schede + coda offline protetta + varianti/note/ordine
│   │   │   ├── supabase.service.ts     # Client Supabase + persistenza sessione
│   │   │   ├── ai-coach.service.ts     # AI Tactical Coach + context palestra/affollamento
│   │   │   ├── reminder.service.ts     # Promemoria allenamento e streak (anti-spam)
│   │   │   ├── app-update.service.ts   # Auto-update da Supabase
│   │   │   └── timer.service.ts        # Rest timer + bridge nativo Android
│   │   └── version.ts        # APP_VERSION, APP_VERSION_CODE
│   ├── features/
│   │   ├── auth/             # LoginComponent (solo accesso, no registrazione)
│   │   ├── home/             # Dashboard + proposta Coach AI con conferma esplicita
│   │   ├── workout/          # Active workout, varianti, note, riordino, suggerimenti serie
│   │   ├── history/          # Cronologia sessioni + ordine reale + note per esercizio
│   │   ├── stats/            # Coach AI, profilo palestra/affollamento, promemoria
│   │   ├── character/        # Profilo RPG (XP, level, medals)
│   │   ├── import/           # Smart Import Modal + Parser varianti multi-divisore
│   │   │   ├── smart-import-modal.component.ts
│   │   │   └── plan-import.service.ts  # PDF/Excel/CSV parsing
│   │   ├── onboarding/       # Wizard prima configurazione
│   │   └── shared/           # UI components (HUD, i18n, etc.)
│   └── environments/         # environment.ts (Supabase config)
├── android/app/src/main/java/com/lucaferro/fittracker/
│   ├── RestTimerController.java        # Sveglia recupero, HUD cyberpunk, auto-dismiss foreground
│   ├── RestTimerNativePlugin.java      # Bridge Capacitor timer + promemoria
│   ├── RestTimerStore.java             # Persistenza stato timer & deep-link esercizio
│   ├── RestTimerActionReceiver.java    # Azioni notifica, sveglia e promemoria
│   └── WorkoutReminderController.java  # Promemoria allenamento/streak anti-spam
├── supabase/
│   ├── functions/ai-coach/   # Edge Function (Deno) - AI Coach & parser varianti
│   └── migrations/           # Schema DB (workouts, exercises, sessions, session_exercise_logs)
└── scripts/
    └── publish-android-release.mjs  # Upload APK + manifest su Supabase
```

---

## 🗄 Database Schema & Storage (Supabase)

Lo schema completo è versionato in [supabase/migrations/](supabase/migrations):
- `workouts`: schede di allenamento (`split_type`, `is_active`, `order_index`)
- `exercises`: esercizi collegati a ciascuna scheda (`target_sets`, `target_reps`, `rest_seconds`, `muscle_group`, `variants`)
- `workout_sessions`: sessioni svolte (`started_at`, `completed_at`, `duration_minutes`)
- `set_logs`: serie registrate (`weight_kg`, `reps`, `rpe`, `is_warmup`, `variant_name`, `execution_order`)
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
| `npm run android:sync` | Build + cap sync |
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

## 📄 Licenza

MIT License — vedi [LICENSE](LICENSE) per dettagli.

---

## 🙏 Crediti

- **Angular** + **Capacitor** + **Supabase** stack
- **Tailwind CSS** per styling
- **pdfjs-dist** per parsing PDF
- **SheetJS (xlsx)** per parsing Excel/CSV
- **Material Symbols** per icone
- **Vitest** per testing

---

**Made with 💪 by [Luca Ferro](https://github.com/lukaferro)**