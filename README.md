<div align="center">

<img src="docs/banner.svg" alt="FitTracker — Aegis Arcade HUD Fitness Tracker" width="100%" />

<br />

**App mobile Android e web per il tracciamento degli allenamenti in palestra**, costruita con **Angular 22**, **Capacitor 9** e **Supabase** in stile **Aegis Arcade HUD**.

<!-- AUTO:STACK-BADGES:START -->
[![Release](https://img.shields.io/github/v/release/lukaferro/FitTracker?style=for-the-badge&color=06B6D4&label=Release)](https://github.com/lukaferro/FitTracker/releases)
[![Android Build](https://img.shields.io/github/actions/workflow/status/lukaferro/FitTracker/release-android.yml?style=for-the-badge&label=Android%20Build)](https://github.com/lukaferro/FitTracker/actions/workflows/release-android.yml)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-9-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20AI-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)
<!-- AUTO:STACK-BADGES:END -->

<!-- AUTO:LATEST-RELEASE:START -->
<p><b>Ultima release:</b> <a href="https://github.com/lukaferro/FitTracker/releases/tag/v1.7.1"><code>v1.7.1</code></a> · <code>versionCode 10701</code> · 2026-12-29 · <a href="https://github.com/lukaferro/FitTracker/releases/tag/v1.7.1">Scarica APK</a></p>
<!-- AUTO:LATEST-RELEASE:END -->

<p>
  <a href="#-anteprima-dellapp"><b>📸 Anteprima</b></a> ·
  <a href="#-funzionalità-principali"><b>✨ Funzionalità</b></a> ·
  <a href="#-architettura--flusso-dati"><b>🏗 Architettura</b></a> ·
  <a href="#-quick-start"><b>🚀 Quick Start</b></a> ·
  <a href="#-build-release--auto-update"><b>🔄 Release &amp; CI</b></a> ·
  <a href="#-licenza--crediti"><b>📄 Crediti</b></a>
</p>

</div>

---

## 🎯 I 4 Pilastri di FitTracker

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🏋️ Allenamento Veloce &amp; Varianti</h3>
      Rotazione continua multi-giorno (Upper / Lower / Full Body / Custom) con <b>scelta manuale persistente</b> in Home, selettore varianti compatto con salvataggio diretto su Supabase, rinomina/eliminazione inline, suggerimenti serie live e note per esercizio.
    </td>
    <td width="50%" valign="top">
      <h3>📚 Codex da <!-- AUTO:CODEX-COUNT -->1.324<!-- /AUTO:CODEX-COUNT --> Esercizi</h3>
      Catalogo integrato ricercabile in <b>IT e EN</b> con filtri muscolo/attrezzo, istruzioni passo-passo in italiano, varianti intelligenti e <b>GIF animate 180×180</b> caricate on-demand con cache offline.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⏱ Rest Timer Android Affidabile</h3>
      Sveglia esatta (<code>setAlarmClock</code>) funzionante anche a schermo spento/Doze, notifica con <b>countdown centrale grande</b>, barra in-app anti-taglio e tracciamento del recupero reale con overtime positivo (<code>+EXTRA</code>).
    </td>
    <td width="50%" valign="top">
      <h3>🤖 AI Tactical Coach &amp; RPG</h3>
      Analisi progressioni, stalli e deload tarata su palestra e affollamento (con conferma esplicita), <b>Smart Import</b> da PDF/Excel/CSV con parsing AI e progressione RPG con <b>emblemi evolutivi a 6 tier</b>.
    </td>
  </tr>
</table>

---

## 📸 Anteprima dell'App

### 01 · Allenamento, Varianti & Guida Tecnica

<p align="center">
  <img src="docs/showcase-training.png" alt="FitTracker — Home Dashboard, Workout HUD con Rest Timer e Guida Esercizio con GIF" width="100%" />
</p>

- **Home Dashboard** — rotazione continua Upper/Lower/Full Body/Custom, obiettivo settimanale, XP e scelta manuale persistente.
- **Workout HUD & Rest Timer** — serie, suggerimenti live, menu varianti con rinomina/eliminazione inline e barra recupero (`02:00`) anti-taglio con tracciamento `+EXTRA`.
- **Guida Esercizio & GIF** — modale `z-[70]` sopra l'header sticky con istruzioni passo-passo in italiano e GIF animate 180×180 (`© Gym visual`).

### 02 · Codex 1.324 Esercizi, AI Coach & Profilo RPG

<p align="center">
  <img src="docs/showcase-intelligence.png" alt="FitTracker — Codex 1324 Esercizi, AI Tactical Coach e Profilo RPG" width="100%" />
</p>

- **Codex 1.324 Esercizi** — catalogo integrato con ricerca bilingue IT/EN, filtri per muscolo/attrezzo, varianti intelligenti e cache offline.
- **AI Tactical Coach** — progressioni pronte, volume 7G, stalli/deload e riordino giorni tarato su palestra, affollamento e abitudini.
- **Profilo RPG & Emblemi** — progressione XP, emblemi evolutivi a 6 tier stile COD, statistiche `STR/END/AGI/VIT` ed equipaggiamento sincronizzato.

<details>
<summary><b>🔍 Visualizza i 6 screenshot singoli ad alta risoluzione</b></summary>

- [Home Dashboard](docs/screenshots/home.png)
- [Workout HUD & Rest Timer](docs/screenshots/workout.png)
- [Guida Esercizio & GIF](docs/screenshots/exercise-guide.png)
- [Codex 1.324 Esercizi](docs/screenshots/codex.png)
- [AI Tactical Coach](docs/screenshots/stats-coach.png)
- [Profilo RPG & Emblemi](docs/screenshots/character.png)

</details>

---

## ✨ Funzionalità Principali

| Area | Cosa include |
| :--- | :--- |
| 📋 **Schede multi-giorno** | Rotazione continua senza reset settimanali e scelta manuale persistente dalla Home |
| 🔀 **Varianti esercizi** | Menu a tendina compatto con salvataggio diretto su Supabase, aggiunta al volo, rinomina/eliminazione inline e storico separato |
| 📚 **Codex <!-- AUTO:CODEX-COUNT -->1.324<!-- /AUTO:CODEX-COUNT --> Esercizi** | Percorso `/exercises` con ricerca bilingue, filtri muscolo/attrezzo, varianti intelligenti e GIF on-demand con cache offline |
| 📥 **Smart Import** | Importazione da PDF, Excel (`.xlsx`/`.xls`), CSV, TSV e testo con multi-scheda AI e auto-match sul Codex |
| 💡 **Coach in-workout** | Suggerimento peso/rep live, note per esercizio, riordino reale e modale guida sopra l'header sticky (`z-[70]`) |
| ⏱ **Rest Timer Android** | `setAlarmClock` a schermo spento, notifica con countdown centrale grande e overtime positivo (`+EXTRA` in `actual_rest_seconds`) |
| 🤖 **AI Tactical Coach** | Consigli su progressioni, stalli, deload e riordino giorni per palestra, affollamento e abitudini (conferma esplicita) |
| 🏅 **Progressione RPG** | XP, livelli, streak, volume settimanale, equipaggiamento ed emblemi evolutivi a 6 tier stile COD |
| 🔔 **Promemoria intelligenti** | Giorni allenamento, streak a rischio e richiami (max 1/giorno per tipo), salvataggio automatico istantaneo e diagnostica batteria |
| 🚀 **Avvio nativo pulito** | Splash screen con glitch animato solo sul logo e skeleton HUD immediato al primo caricamento |
| ☁️ **Offline-First &amp; Sync** | Persistenza locale, coda offline protetta e sincronizzazione cloud automatica su Supabase |
| 🔄 **Auto-Update APK** | Controllo versioni in-app e installazione APK direttamente da Supabase Storage |
| 🎨 **UI Cyberpunk AMOLED** | Dark mode nativo `#05070D`, font `Silkscreen` / `Red Hat Mono`, safe-area edge-to-edge Android |

> [!TIP]
> Su Android (specialmente Samsung One UI), puoi verificare e attivare **Notifiche**, **Sveglie esatte**, **Live Updates** e **Esclusione risparmio batteria** direttamente dalla sezione *Notifiche & Promemoria* dentro la tab **Coach** (`/stats`).

---

## 🏗 Architettura & Flusso Dati

<p align="center">
  <img src="docs/architecture.svg" alt="FitTracker — Architettura e flusso dati offline-first" width="100%" />
</p>

<details>
<summary><b>📂 Struttura completa del repository</b></summary>

```text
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

</details>

<details>
<summary><b>🗄 Schema Database &amp; Sicurezza RLS (Supabase)</b></summary>

Lo schema completo è versionato in [supabase/migrations/](supabase/migrations):
- `workouts`: schede di allenamento (`split_type`, `is_active`, `order_index`)
- `exercises`: esercizi collegati a ciascuna scheda (`target_sets`, `target_reps`, `rest_seconds`, `muscle_group`, `variants`)
- `workout_sessions`: sessioni svolte (`started_at`, `completed_at`, `duration_minutes`)
- `set_logs`: serie registrate (`weight_kg`, `reps`, `rpe`, `is_warmup`, `variant_name`, `execution_order`, `actual_rest_seconds`)
- `session_exercise_logs`: note per singolo esercizio, variante selezionata e ordine reale eseguito per sessione
- `user_preferences`: lingua (`it`/`en`), equipaggiamento, flag onboarding, `coach_context` e `reminder_preferences`
- `workout_categories`: categorie personalizzate con colore associato
- Storage bucket pubblico `app-releases`: distribuzione di `app-release.apk` e `version.json`

**RLS abilitato** su tutte le tabelle pubbliche con accesso consentito esclusivamente al ruolo `authenticated` (nessun accesso `anon`). Il bucket `app-releases` resta in sola lettura pubblica per il controllo aggiornamenti APK.

</details>

---

## 🚀 Quick Start

### Prerequisiti
- **Node.js 24+** e **npm 11+**
- **JDK 21+** (incluso in Android Studio JBR) + **Android SDK**
- Un **progetto Supabase** (Database, Edge Functions e Storage)

```bash
# 1. Clona il repository
git clone https://github.com/lukaferro/FitTracker.git
cd FitTracker

# 2. Installa le dipendenze (su npm 12+ abilita tarball remoto per xlsx)
npm ci --allow-remote=all

# 3. Crea src/environments/environment.ts e environment.development.ts
#    con supabaseUrl e supabaseKey del tuo progetto Supabase

# 4. Applica schema DB e bucket Storage (con Supabase CLI collegata)
npx supabase db push --remote --yes

# 5. Avvia il dev server web
npm start
# → http://localhost:4200
```

> [!IMPORTANT]
> **Autenticazione Single-User:** l'app non ha una schermata di registrazione e tutte le tabelle + Edge Function `ai-coach` richiedono un utente autenticato (`authenticated`).
> 1. In **Supabase Dashboard → Authentication → Users → Add user**, crea il tuo unico account email/password.
> 2. In **Authentication → Sign In / Providers**, **disattiva** `Allow new users to sign up` e `Allow anonymous sign-ins`.

<details>
<summary><b>📱 Sviluppo Live Reload su Android &amp; Deploy Web</b></summary>

```bash
# Telefono Android collegato con Debug USB attivo
npx cap run android -l --external

# Build web per Vercel / Netlify / Firebase Hosting
npm run build
# Output in dist/FitTracker/
```

<!-- AUTO:ANDROID-REQS:START -->
| Requisito Android | Versione |
| :--- | :--- |
| `minSdkVersion` | 26 |
| `targetSdkVersion` | 37 |
| `compileSdkVersion` | 37 |
| Architetture | `arm64-v8a`, `armeabi-v7a` |
<!-- AUTO:ANDROID-REQS:END -->

</details>

---

## 🔄 Build, Release & Auto-Update

- **Build locale**: genera facilmente APK debug (`npm run android:apk`) o release firmato (`./gradlew assembleRelease`).
- **Auto-Update in-app**: all'avvio FitTracker controlla `version.json` nel bucket Supabase `app-releases`.
- **CI/CD automatico**: ogni tag `v*` su GitHub esegue i test Vitest, compila l'app Angular + Capacitor, firma l'APK Android, pubblica su Supabase Storage e crea la GitHub Release.

<details>
<summary><b>📦 Comandi Build APK &amp; Auto-Update (<code>version.json</code>)</b></summary>

<!-- AUTO:RELEASE-EXAMPLES:START -->
```bash
# Build APK Debug
npm run android:apk
# → android/app/build/outputs/apk/debug/app-debug.apk

# Build APK Release firmato (dopo aver configurato android/gradle.properties)
npm run android:sync
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk

# Pubblica manualmente su Supabase Storage
export SUPABASE_SERVICE_ROLE_KEY="eyJ..."
npm run android:publish-release "Release v1.7.1"
```

```json
{
  "version": "1.7.1",
  "versionCode": 10701,
  "apkUrl": "https://<PROJECT>.supabase.co/storage/v1/object/public/app-releases/app-release.apk",
  "changelog": "Release v1.7.1",
  "publishedAt": "2026-12-29T00:00:00.000Z"
}
```
<!-- AUTO:RELEASE-EXAMPLES:END -->

</details>

<details>
<summary><b>🤖 Setup GitHub Actions, Secrets &amp; Keystore Android</b></summary>

**GitHub → Settings → Secrets and variables → Actions**

| Secret | Descrizione |
| :--- | :--- |
| `SUPABASE_URL` | `https://xxxxx.supabase.co` |
| `SUPABASE_ANON_KEY` | Publishable / Anon key del progetto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (usata solo per upload su Storage) |
| `ANDROID_KEYSTORE_BASE64` | Keystore `.keystore` codificato in base64 |
| `ANDROID_KEYSTORE_PASSWORD` | Password del keystore |
| `ANDROID_KEY_ALIAS` | Alias della chiave (`fit-tracker`) |
| `ANDROID_KEY_PASSWORD` | Password della chiave |

**Supabase Edge Function Secret (`ai-coach`)**: imposta `GEMINI_API_KEY` con `npx supabase secrets set GEMINI_API_KEY=...`.

```bash
# Genera keystore (una sola volta)
keytool -genkeypair -v -keystore fit-tracker-release.keystore \
  -alias fit-tracker -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass <PASSWORD> -keypass <PASSWORD> \
  -dname "CN=FitTracker, OU=Dev, O=FitTracker, L=City, S=State, C=IT"

# Codifica in base64 per il secret GitHub
base64 -w 0 fit-tracker-release.keystore
```

Trigger release automatica (aggiorna anche `README.md` e `docs/architecture.svg` su `main`):

<!-- AUTO:RELEASE-TAG-CMD:START -->
```bash
git tag -a v1.7.1 -m "Release v1.7.1"
git push origin v1.7.1
```
<!-- AUTO:RELEASE-TAG-CMD:END -->

</details>

---

## 🛠 Script Utili

| Comando | Descrizione |
| :--- | :--- |
| `npm start` | Dev server (`localhost:4200`) |
| `npm run build` | Build produzione web |
| `npm run catalog:build` | Rigenera `public/data/exercise-catalog.json` (<!-- AUTO:CODEX-COUNT -->1.324<!-- /AUTO:CODEX-COUNT --> esercizi) |
| `npm run readme:sync` | Aggiorna automaticamente badge, ultima release, SDK e `architecture.svg` |
| `npm run android:sync` | Build web + `cap sync android` |
| `npm run android:apk` | Build APK debug Android |
| `npm run android:publish-release "msg"` | Upload APK + `version.json` su Supabase Storage |
| `npm test` | Unit tests (Vitest) |
| `npx cap open android` | Apri progetto in Android Studio |
| `npx cap run android -l --external` | Live reload su dispositivo Android |

---

<details>
<summary><b>🤝 Come contribuire &amp; Convenzioni Commit</b></summary>

1. Fork del repository
2. Crea un branch: `git checkout -b feature/nome-feature`
3. Commit in stile Conventional Commits: `feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`
4. Push del branch e apri una Pull Request

</details>

## 📄 Licenza & Crediti

- **Codice sorgente**: rilasciato sotto licenza **MIT** — vedi [LICENSE](LICENSE).
- **Dataset & istruzioni esercizi**: basato su [`hasaneyldrm/exercises-dataset`](https://github.com/hasaneyldrm/exercises-dataset) (licenza **MIT**).
- **Media esercizi (GIF/immagini 180×180)**: caricati on-demand dal Codex — **© Gym visual — [https://gymvisual.com/](https://gymvisual.com/)**.
- **Stack**: Angular 22 · Capacitor 9 · Supabase · Tailwind CSS · `pdfjs-dist` · SheetJS (`xlsx`) · Material Symbols · Vitest.

<div align="center">

<br />

**Made with 💪 by [Luca Ferro](https://github.com/lukaferro)**

</div>
