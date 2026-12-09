# FitTracker 🏋️‍♂️

**App per il tracciamento allenamenti in palestra** — built with Angular 22 + Capacitor + Supabase.

Gestisci le tue schede (Upper/Lower/Full Body), importa da PDF/Excel/CSV, traccia progressi e statistiche RPG.

---

## ✨ Funzionalità principali

| Feature | Descrizione |
|---------|-------------|
| 📋 **Schede multi-giorno** | Upper / Lower / Full Body / Custom con drag-reorder |
| 📥 **Smart Import** | PDF, Excel (.xlsx/.xls), CSV, TSV, Testo incollato |
| 🤖 **AI Parser** | Estrae esercizi, serie, ripetizioni, recupero, gruppi muscolari |
| 📊 **Statistiche RPG** | XP, livelli, medaglie, streak, volume per gruppo muscolare |
| ⏱ **Rest Timer** | Timer recupero integrato con vibrazione/suono |
| ☁️ **Sync Supabase** | Backup cloud, multi-device, offline-first |
| 🔄 **Auto-update** | Controllo versioni via Supabase Storage (APK) |
| 🎨 **UI Cyberpunk** | Tailwind CSS + Material Symbols, dark mode nativo |

---

## 🚀 Quick Start

### Prerequisiti
- **Node.js 20+** (consigliato `nvm` / `fnm`)
- **Android Studio** + SDK (per build APK / emulatore)
- **Account Supabase** (gratuito)

### Installazione
```bash
# Clona
git clone https://github.com/lukaferro/FitTracker.git
cd FitTracker

# Installa dipendenze
npm ci

# Configura environment
cp src/environments/environment.example.ts src/environments/environment.ts
# Modifica environment.ts con le tue credenziali Supabase

# Sync Capacitor
npx cap sync android

# Avvia dev server (browser)
npm start
# → http://localhost:4200
```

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
  "version": "1.2.0",
  "versionCode": 3,
  "apkUrl": "https://<PROJECT>.supabase.co/storage/v1/object/public/app-releases/app-release.apk",
  "changelog": "Fix import multi-giorno + PDF parsing",
  "publishedAt": "2026-12-09T18:00:00.000Z"
}
```

### Pubblicare una release (manuale)
```bash
# 1. Incrementa versione in src/app/core/version.ts
export const APP_VERSION = '1.2.0';
export const APP_VERSION_CODE = 3;

# 2. Build release APK
npm run build && npx cap sync android
cd android && ./gradlew assembleRelease

# 3. Imposta secret Supabase
export SUPABASE_SERVICE_ROLE_KEY="eyJ..."

# 4. Pubblica (usa script esistente)
npm run android:publish-release "Changelog opzionale"
```

---

## 🤖 GitHub Actions - Release Automatica

Ogni push su `main` con tag `v*` triggera:
1. Build Angular produzione
2. Build APK Release (firmato)
3. Upload APK + `version.json` su Supabase Storage

### Setup secrets (GitHub → Settings → Secrets → Actions)
| Secret | Descrizione |
|--------|-------------|
| `SUPABASE_URL` | `https://xxxxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (da Supabase Dashboard → Settings → API) |
| `ANDROID_KEYSTORE_BASE64` | Keystore firmato (base64) |
| `ANDROID_KEYSTORE_PASSWORD` | Password keystore |
| `ANDROID_KEY_ALIAS` | Alias chiave |
| `ANDROID_KEY_PASSWORD` | Password chiave |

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
git tag v1.2.0
git push origin v1.2.0
# GitHub Actions fa tutto il resto ✨
```

---

## 🏗 Architettura

```
src/
├── app/
│   ├── core/
│   │   ├── models/           # Workout, Exercise, SplitType, Session
│   │   ├── services/
│   │   │   ├── workout.service.ts      # CRUD schede + esercizi
│   │   │   ├── supabase.service.ts     # Client Supabase + auth
│   │   │   ├── ai-coach.service.ts     # Edge Function AI parser
│   │   │   ├── app-update.service.ts   # Auto-update da Supabase
│   │   │   └── timer.service.ts        # Rest timer
│   │   └── version.ts        # APP_VERSION, APP_VERSION_CODE
│   ├── features/
│   │   ├── home/             # Dashboard + quick actions
│   │   ├── workout/          # Active workout + exercise cards
│   │   ├── history/          # Cronologia sessioni + stats
│   │   ├── character/        # Profilo RPG (XP, level, medals)
│   │   ├── import/           # Smart Import Modal + Parser
│   │   │   ├── smart-import-modal.component.ts
│   │   │   └── plan-import.service.ts  # PDF/Excel/CSV parsing
│   │   ├── onboarding/       # Wizard prima configurazione
│   │   └── shared/           # UI components (HUD, i18n, etc.)
│   └── environments/         # environment.ts (Supabase config)
├── supabase/
│   ├── functions/ai-coach/   # Edge Function (Deno) - AI parser
│   └── migrations/           # Schema DB (workouts, exercises, sessions)
└── scripts/
    └── publish-android-release.mjs  # Upload APK + manifest su Supabase
```

---

## 🗄 Database Schema (Supabase)

```sql
-- Workouts (schede)
create table workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  name text not null,
  description text,
  split_type text check (split_type in ('UPPER','LOWER','FULL_BODY','CUSTOM')) not null,
  order_index int default 0,
  is_active boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Exercises (esercizi per scheda)
create table exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid references workouts on delete cascade not null,
  name text not null,
  muscle_group text not null,
  target_sets int not null default 3,
  target_reps text not null default '8-12',
  rest_seconds int not null default 90,
  notes text,
  order_index int not null,
  created_at timestamptz default now()
);

-- Sessions (sessioni completate)
create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  workout_id uuid references workouts not null,
  started_at timestamptz not null,
  completed_at timestamptz,
  duration_seconds int,
  total_volume_kg numeric,
  xp_earned int default 0,
  created_at timestamptz default now()
);

-- Session exercises (dettaglio serie per esercizio)
create table session_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions on delete cascade not null,
  exercise_id uuid references exercises not null,
  exercise_name text not null,
  muscle_group text not null,
  target_sets int not null,
  target_reps text not null,
  rest_seconds int not null,
  completed_sets jsonb not null default '[]', -- [{set, reps, weight, rpe, completed}]
  order_index int not null
);
```

**RLS attivo** — ogni utente vede solo i propri dati.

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
| `minSdkVersion` | 24 (Android 7.0) |
| `targetSdkVersion` | 34 (Android 14) |
| `compileSdkVersion` | 34 |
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