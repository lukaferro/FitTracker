import { Injectable, signal } from '@angular/core';

export type AppLang = 'it' | 'en';

export const LANG_STORAGE_KEY = 'fittracker_lang_v1';

const TRANSLATIONS = {
  it: {
    // Header & Bottom Nav
    'header.player': 'GIOCATORE 1',
    'header.homeTitle': 'LEVEL UP',
    'header.statsTitle': 'AI COACH',
    'header.scoresTitle': 'PUNTEGGI',
    'header.characterTitle': 'PERSONAGGIO',
    'nav.arcade': 'ARCADE',
    'nav.stats': 'STATS',
    'nav.scores': 'STORICO',

    // Home HUD
    'home.offline': 'OFFLINE',
    'home.sync': 'SYNC',
    'home.activeMission': 'MISSIONE ATTIVA',
    'home.started': 'AVVIATA',
    'home.resume': 'RIPRENDI',
    'home.retry': 'RIPROVA',
    'home.weeklyHp': 'HP SETTIMANALE',
    'home.volume': 'VOLUME',
    'home.highScore': 'PUNTEGGIO MAX',
    'home.insertCoin': 'INSERT COIN',
    'home.exercises': 'esercizi',
    'home.startMission': 'INIZIA MISSIONE',
    'home.resumeMission': 'RIPRENDI MISSIONE',
    'home.switchSplit': 'CAMBIA CARTUCCIA',
    'home.closeSwitcher': 'CHIUDI',
    'home.chooseSplitHint': 'Seleziona una scheda alternativa per oggi:',
    'home.recommended': 'CONSIGLIATA',
    'home.autoRecommended': 'AUTO',
    'home.noCartridges': 'NESSUNA SCHEDA TROVATA',
    'home.noCartridgesDesc': 'Importa la tua prima scheda da PDF, Excel o foto per iniziare.',
    'home.loadCartridge': '+ CARICA SCHEDA',
    'home.selectCartridge': 'SELEZIONA CARTUCCIA',
    'home.ready': 'PRONTI',
    'home.live': 'ATTIVA',
    'home.rotationSync': 'ROTAZIONE SCHEDE',
    'home.importBtn': '+ IMPORTA',
    'home.firstMission': 'Pronto per la prima missione',
    'home.lastPrefix': 'Ultima',
    'home.lastSessionPrefix': 'Ultima seduta',
    'home.previewBtn': 'ANTEPRIMA',
    'home.previewTitle': 'ANTEPRIMA CARTUCCIA',
    'home.previewRest': 'RECUPERO',
    'home.previewSets': 'serie',
    'home.closePreview': 'CHIUDI',
    'home.ghostTitle': 'SESSIONE FANTASMA RILEVATA',
    'home.ghostDesc': 'Questa sessione è attiva da più di 4 ore. Cosa vuoi fare?',
    'home.ghostComplete': 'COMPLETA & ARCHIVIA',
    'home.ghostReset': 'AZZERA TIMER',
    'home.ghostDiscard': 'SCARTA',

    // Active Workout & Stage Clear
    'workout.stage': 'STAGE',
    'workout.loading': 'Caricamento...',
    'workout.clear': 'FINE',
    'workout.combo': 'COMBO',
    'workout.sets': 'SERIE',
    'workout.offlineBanner': 'MODO OFFLINE · Serie salvate in cache locale',
    'workout.syncQueue': 'CODA SYNC',
    'workout.returnHome': 'TORNA ALLA HOME',
    'workout.wave': 'ONDA',
    'workout.rest': 'REC',
    'workout.lvlUp': 'LVL UP · +2 / +2.5 KG',
    'workout.set': 'Serie',
    'workout.prev': 'Prec.',
    'workout.kg': 'KG',
    'workout.reps': 'Reps',
    'workout.ok': 'OK',
    'workout.addSet': 'AGGIUNGI SERIE',
    'workout.missionDebrief': 'RIEPILOGO MISSIONE',
    'workout.stageClear': 'STAGE COMPLETATO!',
    'workout.completedIn': 'completato in',
    'workout.xpGained': 'XP GUADAGNATI',
    'workout.totalVolume': 'VOLUME TOTALE',
    'workout.statBoosts': 'BONUS STATISTICHE',
    'workout.newPr': 'NUOVO RECORD PERSONALE',
    'workout.notesLabel': 'NOTE DI SESSIONE (OPZIONALE)',
    'workout.notesPlaceholder': 'Es. Ottime sensazioni su panca, spalla ok...',
    'workout.savingSupabase': 'SALVATAGGIO SU SUPABASE...',
    'workout.claimContinue': 'RISCATTA E CONTINUA',
    'workout.backToStage': 'CONTINUA',
    'workout.abort': 'ANNULLA',

    // Rest Timer
    'timer.paused': 'PAUSA',
    'timer.go': 'VAI!',
    'timer.rest': 'RECUPERO',

    // Stats & AI Coach
    'stats.aiCoach': 'AI TACTICAL COACH',
    'stats.online': 'ONLINE',
    'stats.scanPrefix': '> SCANSIONE DOPPIA PROGRESSIONE:',
    'stats.readiness': 'PRONTI',
    'stats.nextTip': 'PROSSIMO CONSIGLIO',
    'stats.loadCartridge': '+ CARICA NUOVA CARTUCCIA',
    'stats.importTitle': 'Importa Scheda Allenamento',
    'stats.importDesc': 'Converti PDF, Excel o foto della scheda in stage giocabili.',
    'stats.photo': 'FOTO',
    'stats.loadout': 'EQUIPAGGIAMENTO',
    'stats.statsGear': 'Stats & Gear',
    'stats.records': 'RECORD',
    'stats.highScores': 'Punteggi & PR',
    'stats.categoriesTitle': 'CATEGORIE & COLORI',
    'stats.categoriesDesc': 'Personalizza i colori delle categorie in tutta l’app.',
    'stats.addCategory': '+ NUOVA CATEGORIA',
    'stats.categoryName': 'NOME CATEGORIA',
    'stats.categoryPlaceholder': 'Es. Push, Pull, Cardio...',
    'stats.categoryColor': 'COLORE UNIVOCO',
    'stats.saveCategory': 'SALVA CATEGORIA',
    'stats.cloudSynced': 'CLOUD SYNC',
    'stats.localCache': 'CACHE LOCALE',
    'stats.archivedPlansTitle': 'SCHEDE ARCHIVIATE / STORICO PIANI',
    'stats.archivedPlansEmpty': 'Nessuna scheda archiviata al momento.',
    'stats.restorePlan': 'RIPRISTINA COME ATTIVA',
    'stats.planRestored': 'Scheda ripristinata nella Home!',

    // History / Scores
    'history.noLogs': 'NESSUN LOG PRESENTE',
    'history.emptyTitle': 'Nessun allenamento archiviato',
    'history.emptyDesc': 'Completa la tua prima seduta da Arcade per sbloccare PR Leaderboard, grafici di volume e Stage Log.',
    'history.goArcade': 'VAI SU ARCADE',
    'history.prLeaderboard': 'CLASSIFICA PR',
    'history.allTime': 'SEMPRE',
    'history.totalVolume': 'VOLUME TOTALE',
    'history.loadTrend': 'TREND CARICHI',
    'history.stages': 'sessioni',
    'history.volumeTab': 'VOLUME',
    'history.loadsTab': 'CARICHI',
    'history.noTrends': 'Nessun log disponibile per tracciare le progressioni.',
    'history.stageLog': 'REGISTRO STAGE',
    'history.cleared': 'COMPLETATO',
    'history.allCategories': 'TUTTE',

    // Character & Gear
    'char.xpToLevel': 'XP al Livello',
    'char.stagesCleared': 'Stage Completati',
    'char.statsTitle': 'STATISTICHE PERSONAGGIO',
    'char.autoSync': 'SYNC AUTO',
    'char.str': 'STR · FORZA',
    'char.end': 'END · RESISTENZA',
    'char.agi': 'AGI · AGILITÀ',
    'char.vit': 'VIT · COSTANZA',
    'char.equippedGear': 'EQUIPAGGIAMENTO',
    'char.slots': 'SLOT',
    'char.addGearBtn': '+ AGGIUNGI EQUIPAGGIAMENTO',
    'char.customGearTitle': 'NUOVO SLOT CUSTOM',
    'char.gearNameLabel': 'NOME OGGETTO',
    'char.gearNamePlaceholder': 'Es. Straps, Borraccia, Cintura...',
    'char.gearBonusLabel': 'BONUS / EFFETTO',
    'char.gearBonusPlaceholder': 'Es. +10% Presa Stacco',
    'char.gearIconLabel': 'ICONA',
    'char.addConfirm': 'AGGIUNGI',
    'char.cancel': 'ANNULLA',
    'char.customTag': 'CUSTOM',
    'char.saveLoadout': 'SALVA EQUIPAGGIAMENTO',
    'char.loadoutSaved': 'EQUIPAGGIAMENTO SALVATO',
    'char.on': 'ON',
    'char.off': 'OFF',

    // Smart Import Modal
    'import.modalTitle': 'Nuova Scheda da File / Foto',
    'import.photoBtn': 'Foto Scheda',
    'import.showPaste': '+ Oppure incolla testo scheda',
    'import.hidePaste': '− Nascondi incolla testo',
    'import.analyzeText': 'ANALIZZA TESTO',
    'import.planName': 'Nome Scheda',
    'import.split': 'Split Rotazione',
    'import.description': 'Descrizione (opzionale)',
    'import.exercises': 'Esercizi',
    'import.addExercise': '+ AGGIUNGI',
    'import.cancel': 'ANNULLA',
    'import.saving': 'SALVATAGGIO...',
    'import.saveCartridge': 'SALVA SCHEDA',
    'import.modeLabel': 'Modalità Importazione',
    'import.replaceCurrent': 'Sostituisci scheda attuale (archivia la precedente)',
    'import.appendCurrent': 'Aggiungi alla scheda attuale',
  },
  en: {
    // Header & Bottom Nav
    'header.player': 'PLAYER 1',
    'header.homeTitle': 'LEVEL UP',
    'header.statsTitle': 'AI COACH',
    'header.scoresTitle': 'HIGH SCORES',
    'header.characterTitle': 'CHARACTER',
    'nav.arcade': 'ARCADE',
    'nav.stats': 'STATS',
    'nav.scores': 'SCORES',

    // Home HUD
    'home.offline': 'OFFLINE',
    'home.sync': 'SYNC',
    'home.activeMission': 'ACTIVE MISSION',
    'home.started': 'STARTED',
    'home.resume': 'RESUME',
    'home.retry': 'RETRY',
    'home.weeklyHp': 'WEEKLY HP',
    'home.volume': 'VOLUME',
    'home.highScore': 'HIGH SCORE',
    'home.insertCoin': 'INSERT COIN',
    'home.exercises': 'exercises',
    'home.startMission': 'START MISSION',
    'home.resumeMission': 'RESUME MISSION',
    'home.switchSplit': 'SWITCH SPLIT',
    'home.closeSwitcher': 'CLOSE',
    'home.chooseSplitHint': 'Select an alternative cartridge for today:',
    'home.recommended': 'NEXT UP',
    'home.autoRecommended': 'AUTO',
    'home.noCartridges': 'NO CARTRIDGES FOUND',
    'home.noCartridgesDesc': 'Import your first workout plan from PDF, Excel, or photo to begin.',
    'home.loadCartridge': '+ LOAD CARTRIDGE',
    'home.selectCartridge': 'SELECT CARTRIDGE',
    'home.ready': 'READY',
    'home.live': 'LIVE',
    'home.rotationSync': 'ROTATION SYNC',
    'home.importBtn': '+ IMPORT',
    'home.firstMission': 'Ready for your first mission',
    'home.lastPrefix': 'Last',
    'home.lastSessionPrefix': 'Last session',
    'home.previewBtn': 'PREVIEW',
    'home.previewTitle': 'CARTRIDGE PREVIEW',
    'home.previewRest': 'REST',
    'home.previewSets': 'sets',
    'home.closePreview': 'CLOSE',
    'home.ghostTitle': 'GHOST SESSION DETECTED',
    'home.ghostDesc': 'This workout has been open for over 4 hours. Choose an action:',
    'home.ghostComplete': 'COMPLETE & ARCHIVE',
    'home.ghostReset': 'RESET TIMER',
    'home.ghostDiscard': 'DISCARD',

    // Active Workout & Stage Clear
    'workout.stage': 'STAGE',
    'workout.loading': 'Loading...',
    'workout.clear': 'CLEAR',
    'workout.combo': 'COMBO',
    'workout.sets': 'SETS',
    'workout.offlineBanner': 'OFFLINE MODE · Sets cached locally',
    'workout.syncQueue': 'SYNC QUEUE',
    'workout.returnHome': 'RETURN HOME',
    'workout.wave': 'WAVE',
    'workout.rest': 'REST',
    'workout.lvlUp': 'LVL UP · +2 / +2.5 KG',
    'workout.set': 'Set',
    'workout.prev': 'Prev',
    'workout.kg': 'KG',
    'workout.reps': 'Reps',
    'workout.ok': 'OK',
    'workout.addSet': 'ADD SET',
    'workout.missionDebrief': 'MISSION DEBRIEF',
    'workout.stageClear': 'STAGE CLEAR!',
    'workout.completedIn': 'completed in',
    'workout.xpGained': 'XP GAINED',
    'workout.totalVolume': 'TOTAL VOLUME',
    'workout.statBoosts': 'STAT BOOSTS',
    'workout.newPr': 'NEW PERSONAL RECORD',
    'workout.notesLabel': 'MISSION LOG NOTES (OPTIONAL)',
    'workout.notesPlaceholder': 'e.g. Strong bench press sets, shoulder felt solid...',
    'workout.savingSupabase': 'SAVING TO SUPABASE...',
    'workout.claimContinue': 'CLAIM & CONTINUE',
    'workout.backToStage': 'BACK TO STAGE',
    'workout.abort': 'ABORT',

    // Rest Timer
    'timer.paused': 'PAUSED',
    'timer.go': 'GO!',
    'timer.rest': 'REST',

    // Stats & AI Coach
    'stats.aiCoach': 'AI TACTICAL COACH',
    'stats.online': 'ONLINE',
    'stats.scanPrefix': '> DOUBLE-PROGRESSION SCAN:',
    'stats.readiness': 'READINESS',
    'stats.nextTip': 'NEXT TIP',
    'stats.loadCartridge': '+ LOAD NEW CARTRIDGE',
    'stats.importTitle': 'Import Training Plan',
    'stats.importDesc': 'Convert spreadsheets, PDFs, or whiteboard photos into arcade stages.',
    'stats.photo': 'PHOTO',
    'stats.loadout': 'LOADOUT',
    'stats.statsGear': 'Stats & Gear',
    'stats.records': 'RECORDS',
    'stats.highScores': 'High Scores',
    'stats.categoriesTitle': 'CATEGORIES & COLORS',
    'stats.categoriesDesc': 'Customize workout categories and propagate colors app-wide.',
    'stats.addCategory': '+ NEW CATEGORY',
    'stats.categoryName': 'CATEGORY NAME',
    'stats.categoryPlaceholder': 'e.g. Push, Pull, Conditioning...',
    'stats.categoryColor': 'UNIQUE COLOR',
    'stats.saveCategory': 'SAVE CATEGORY',
    'stats.cloudSynced': 'CLOUD SYNC',
    'stats.localCache': 'LOCAL CACHE',
    'stats.archivedPlansTitle': 'ARCHIVED PLANS / PLAN HISTORY',
    'stats.archivedPlansEmpty': 'No archived workout plans yet.',
    'stats.restorePlan': 'RESTORE AS ACTIVE',
    'stats.planRestored': 'Plan restored to Home!',

    // History / Scores
    'history.noLogs': 'NO MISSION LOGS YET',
    'history.emptyTitle': 'No workouts archived',
    'history.emptyDesc': 'Complete your first session from Arcade to unlock PR Leaderboard, volume charts, and Stage Log.',
    'history.goArcade': 'GO TO ARCADE',
    'history.prLeaderboard': 'PR LEADERBOARD',
    'history.allTime': 'ALL-TIME',
    'history.totalVolume': 'TOTAL VOLUME',
    'history.loadTrend': 'LOAD TREND',
    'history.stages': 'stages',
    'history.volumeTab': 'VOLUME',
    'history.loadsTab': 'LOADS',
    'history.noTrends': 'No logs available to chart load progression.',
    'history.stageLog': 'STAGE LOG',
    'history.cleared': 'CLEARED',
    'history.allCategories': 'ALL',

    // Character & Gear
    'char.xpToLevel': 'XP to Level',
    'char.stagesCleared': 'Stages Cleared',
    'char.statsTitle': 'CHARACTER STATS',
    'char.autoSync': 'AUTO SYNC',
    'char.str': 'STR · POWER',
    'char.end': 'END · STAMINA',
    'char.agi': 'AGI · TEMPO',
    'char.vit': 'VIT · STREAK',
    'char.equippedGear': 'EQUIPPED GEAR',
    'char.slots': 'SLOTS',
    'char.addGearBtn': '+ ADD CUSTOM GEAR',
    'char.customGearTitle': 'NEW CUSTOM SLOT',
    'char.gearNameLabel': 'GEAR NAME',
    'char.gearNamePlaceholder': 'e.g. Lifting Straps, Bottle, Belt...',
    'char.gearBonusLabel': 'BONUS / EFFECT',
    'char.gearBonusPlaceholder': 'e.g. +10% Deadlift Grip',
    'char.gearIconLabel': 'ICON',
    'char.addConfirm': 'ADD GEAR',
    'char.cancel': 'CANCEL',
    'char.customTag': 'CUSTOM',
    'char.saveLoadout': 'SAVE LOADOUT',
    'char.loadoutSaved': 'LOADOUT SAVED',
    'char.on': 'ON',
    'char.off': 'OFF',

    // Smart Import Modal
    'import.modalTitle': 'New Plan from File / Photo',
    'import.photoBtn': 'Plan Photo',
    'import.showPaste': '+ Or paste plan text',
    'import.hidePaste': '− Hide paste text',
    'import.analyzeText': 'ANALYZE TEXT',
    'import.planName': 'Plan Name',
    'import.split': 'Rotation Split',
    'import.description': 'Description (optional)',
    'import.exercises': 'Exercises',
    'import.addExercise': '+ ADD',
    'import.cancel': 'CANCEL',
    'import.saving': 'SAVING...',
    'import.saveCartridge': 'SAVE CARTRIDGE',
    'import.modeLabel': 'Import Mode',
    'import.replaceCurrent': 'Replace current plan (archive previous)',
    'import.appendCurrent': 'Add to current plan',
  },
} as const;

export type TranslationKey = keyof (typeof TRANSLATIONS)['it'];

@Injectable({
  providedIn: 'root',
})
export class I18nService {
  readonly lang = signal<AppLang>(this.readStoredLang());

  toggleLang(): void {
    const next: AppLang = this.lang() === 'it' ? 'en' : 'it';
    this.setLang(next);
  }

  setLang(lang: AppLang): void {
    this.lang.set(lang);
    this.writeStoredLang(lang);
  }

  t(key: TranslationKey): string {
    return TRANSLATIONS[this.lang()][key];
  }

  private readStoredLang(): AppLang {
    if (typeof localStorage === 'undefined') {
      return 'it';
    }
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'en' ? 'en' : 'it';
    } catch {
      return 'it';
    }
  }

  private writeStoredLang(lang: AppLang): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage quota errors
    }
  }
}
