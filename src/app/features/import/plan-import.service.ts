import { inject, Injectable } from '@angular/core';
import * as XLSX from 'xlsx';
import {
  getExerciseVariants,
  mapCatalogToFitTrackerMuscleGroup,
  parseExerciseVariants,
  SplitType,
  Workout,
} from '../../core/models';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { SupabaseService } from '../../core/services/supabase.service';
import { EXERCISE_VARIANTS_CACHE_KEY } from '../../core/services/workout.service';

export interface ImportedExerciseDraft {
  localId: string;
  name: string;
  muscle_group: string;
  target_sets: number;
  target_reps: string;
  rest_seconds: number;
  notes: string;
  variants: string[];
  catalogExerciseId?: string | null;
}

export interface ImportedWorkoutDraft {
  localId?: string;
  name: string;
  description: string;
  split_type: SplitType;
  suggestedCategoryLabel?: string | null;
  exercises: ImportedExerciseDraft[];
}

export interface ParseFileResult {
  sourceType: 'spreadsheet' | 'pdf' | 'image' | 'text';
  draft: ImportedWorkoutDraft;
  drafts: ImportedWorkoutDraft[];
  previewImageUrl: string | null;
  infoMessage: string;
  usedAi?: boolean;
}

export interface SaveImportedWorkoutOptions {
  replaceCurrentPlan?: boolean;
}

interface AiParsedWorkoutExercise {
  name?: string;
  sets?: number;
  reps?: string;
  restSeconds?: number;
  notes?: string;
  variants?: string[];
}

interface AiParsedWorkout {
  title?: string;
  category?: string;
  exercises?: AiParsedWorkoutExercise[];
}

@Injectable({
  providedIn: 'root',
})
export class PlanImportService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly catalogService = inject(ExerciseCatalogService);

  createEmptyExercise(index = 1): ImportedExerciseDraft {
    return {
      localId: `imp_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      muscle_group: 'Generale',
      target_sets: 3,
      target_reps: '8-12',
      rest_seconds: 90,
      notes: '',
      variants: [],
    };
  }

  async parseUploadedFile(file: File): Promise<ParseFileResult> {
    const lowerName = file.name.toLowerCase();
    await this.catalogService.ensureLoaded().catch(() => []);

    if (file.type.startsWith('image/')) {
      const previewImageUrl = URL.createObjectURL(file);
      const baseTitle = this.cleanFileTitle(file.name) || 'Scheda da Foto';
      const draft: ImportedWorkoutDraft = {
        localId: this.createDraftId(0),
        name: baseTitle,
        description: `Importata da immagine (${file.name})`,
        split_type: this.inferSplitType(baseTitle),
        exercises: [this.createEmptyExercise(1)],
      };
      return {
        sourceType: 'image',
        previewImageUrl,
        draft,
        drafts: [draft],
        usedAi: false,
        infoMessage:
          'Foto caricata come riferimento visivo: compila o verifica gli esercizi sotto.',
      };
    }

    if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
      const buffer = await file.arrayBuffer();
      const extractedText = await this.extractPdfText(buffer);
      if (!extractedText.trim()) {
        const emptyDraft: ImportedWorkoutDraft = {
          localId: this.createDraftId(0),
          name: this.cleanFileTitle(file.name) || 'Scheda PDF',
          description: `Importata da ${file.name}`,
          split_type: this.inferSplitType(file.name),
          exercises: [this.createEmptyExercise(1)],
        };
        return {
          sourceType: 'pdf',
          previewImageUrl: null,
          draft: emptyDraft,
          drafts: [emptyDraft],
          usedAi: false,
          infoMessage:
            'PDF compresso o scansionato: nessun testo tabellare leggibile automaticamente. Incolla il testo o aggiungi le righe manualmente.',
        };
      }

      const parsed = await this.parseMultiWorkoutWithAi(extractedText, file.name);
      return {
        sourceType: 'pdf',
        previewImageUrl: null,
        draft: parsed.drafts[0],
        drafts: parsed.drafts,
        usedAi: parsed.usedAi,
        infoMessage: parsed.infoMessage,
      };
    }

    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
      const buffer = await file.arrayBuffer();
      const extractedText = this.extractSpreadsheetText(buffer);
      if (!extractedText.trim()) {
        const emptyDraft: ImportedWorkoutDraft = {
          localId: this.createDraftId(0),
          name: this.cleanFileTitle(file.name) || 'Scheda Excel',
          description: `Importata da ${file.name}`,
          split_type: this.inferSplitType(file.name),
          exercises: [this.createEmptyExercise(1)],
        };
        return {
          sourceType: 'spreadsheet',
          previewImageUrl: null,
          draft: emptyDraft,
          drafts: [emptyDraft],
          usedAi: false,
          infoMessage:
            'Nessuna riga valida trovata nel file Excel. Incolla le righe manualmente.',
        };
      }

      const parsed = await this.parseMultiWorkoutWithAi(extractedText, file.name);
      return {
        sourceType: 'spreadsheet',
        previewImageUrl: null,
        draft: parsed.drafts[0],
        drafts: parsed.drafts,
        usedAi: parsed.usedAi,
        infoMessage: parsed.infoMessage,
      };
    }

    const rawText = await file.text();
    const parsed = await this.parseMultiWorkoutWithAi(rawText, file.name);
    const totalExercises = parsed.drafts.reduce(
      (sum, d) => sum + d.exercises.filter((ex) => ex.name.trim()).length,
      0
    );

    return {
      sourceType: lowerName.endsWith('.txt') ? 'text' : 'spreadsheet',
      previewImageUrl: null,
      draft: parsed.drafts[0],
      drafts: parsed.drafts,
      usedAi: parsed.usedAi,
      infoMessage:
        totalExercises > 0
          ? parsed.infoMessage
          : 'Nessun esercizio riconosciuto automaticamente. Modifica o aggiungi gli esercizi sotto.',
    };
  }

  async parseMultiWorkoutWithAi(
    rawText: string,
    fileName?: string
  ): Promise<{ drafts: ImportedWorkoutDraft[]; usedAi: boolean; infoMessage: string }> {
    await this.catalogService.ensureLoaded().catch(() => []);
    const trimmed = rawText.trim();
    if (!trimmed) {
      const fallback = this.ensureNonEmptyDrafts([
        this.parseTextOrCsv('', fileName),
      ]);
      return {
        drafts: fallback,
        usedAi: false,
        infoMessage: 'Nessun testo da analizzare.',
      };
    }

    const invoke = this.supabase?.functions?.invoke?.bind(this.supabase.functions);
    if (typeof invoke === 'function') {
      try {
        const { data, error } = await invoke('ai-coach', {
          body: {
            action: 'parse_workout',
            rawText: trimmed.slice(0, 22000),
            fileName,
            lang: 'it',
          },
        });

        const workouts = (data as { workouts?: AiParsedWorkout[] } | null)
          ?.workouts;
        if (!error && Array.isArray(workouts) && workouts.length > 0) {
          const aiDrafts = this.mapAiWorkoutsToDrafts(workouts, fileName);
          if (aiDrafts.length > 0) {
            const totalEx = aiDrafts.reduce(
              (acc, d) => acc + d.exercises.length,
              0
            );
            return {
              drafts: aiDrafts,
              usedAi: true,
              infoMessage: `AI Tactical Parser: rilevate ${aiDrafts.length} schede (${totalEx} esercizi totali). Controlla e salva su Supabase.`,
            };
          }
        }
      } catch {
        // Fallback to local parser when offline or Edge Function fails
      }
    }

    const localDrafts = this.ensureNonEmptyDrafts(
      this.parseMultiWorkoutTextLocal(trimmed, fileName)
    );
    const totalEx = localDrafts.reduce(
      (acc, d) => acc + d.exercises.filter((ex) => ex.name.trim()).length,
      0
    );
    return {
      drafts: localDrafts,
      usedAi: false,
      infoMessage:
        totalEx > 0
          ? `Parser locale: rilevate ${localDrafts.length} schede (${totalEx} esercizi). Verifica prima del salvataggio.`
          : 'Nessun esercizio riconosciuto automaticamente. Modifica o aggiungi gli esercizi sotto.',
    };
  }

  parseMultiWorkoutTextLocal(
    rawText: string,
    fileName?: string
  ): ImportedWorkoutDraft[] {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      return [this.parseTextOrCsv('', fileName)];
    }

    const sections: Array<{ title: string | null; lines: string[] }> = [];
    let currentSection: { title: string | null; lines: string[] } = {
      title: null,
      lines: [],
    };

    for (const line of lines) {
      const sectionTitle = this.extractSplitSectionTitle(line);
      if (sectionTitle) {
        if (currentSection.lines.length > 0 || currentSection.title) {
          sections.push(currentSection);
        }
        currentSection = { title: sectionTitle, lines: [] };
        continue;
      }
      currentSection.lines.push(line);
    }

    if (currentSection.lines.length > 0 || currentSection.title) {
      sections.push(currentSection);
    }

    const parsedSections: ImportedWorkoutDraft[] = [];
    for (let i = 0; i < sections.length; i += 1) {
      const sec = sections[i];
      if (sec.lines.length === 0) {
        continue;
      }
      const draft = this.parseTextOrCsv(
        sec.lines.join('\n'),
        sec.title ?? fileName
      );
      if (draft.exercises.length > 0) {
        const finalName = sec.title ? sec.title : draft.name;
        parsedSections.push({
          ...draft,
          localId: this.createDraftId(i),
          name: finalName,
          description: fileName
            ? `Importata da ${fileName}`
            : draft.description,
          split_type: this.inferSplitType(
            `${sec.title ?? ''} ${draft.name} ${sec.lines.slice(0, 3).join(' ')}`
          ),
          suggestedCategoryLabel: this.detectCustomCategoryLabel(finalName),
        });
      }
    }

    if (parsedSections.length > 0) {
      return parsedSections;
    }

    const fallback = this.parseTextOrCsv(rawText, fileName);
    return [
      {
        ...fallback,
        localId: this.createDraftId(0),
        suggestedCategoryLabel: this.detectCustomCategoryLabel(fallback.name),
      },
    ];
  }

  parseTextOrCsv(rawText: string, fileName?: string): ImportedWorkoutDraft {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const baseTitle = fileName
      ? this.cleanFileTitle(fileName)
      : 'Nuova Scheda Importata';

    const delimiter = this.detectCsvDelimiter(lines);
    if (delimiter) {
      const parsedFromTable = this.parseDelimitedLines(lines, delimiter);
      if (parsedFromTable.length > 0) {
        return {
          name: baseTitle,
          description: fileName
            ? `Importata da ${fileName}`
            : 'Importata da tabella',
          split_type: this.inferSplitType(`${baseTitle} ${rawText.slice(0, 120)}`),
          exercises: parsedFromTable,
        };
      }
    }

    const exercises: ImportedExerciseDraft[] = [];
    let inferredTitle = baseTitle;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (
        i === 0 &&
        !this.looksLikeExerciseLine(line) &&
        line.length <= 64
      ) {
        inferredTitle = line.replace(/^#+\s*/, '');
        continue;
      }

      // Attach continuation alternative lines (e.g. "oppure Alzate manubri 3x12", "/ Cable Fly") to previous exercise
      const altLineMatch = /^(?:oppure|in alternativa|o|or|\/|\\|\+|alt(?:ernativa)?\.?:?)\s+(.+)$/i.exec(line);
      if (altLineMatch && exercises.length > 0) {
        const prev = exercises[exercises.length - 1];
        const strippedAlt = altLineMatch[1]
          .replace(/\s+\d+\s*[x×]\s*\d+(?:\s*[-–/]\s*\d+)?(?:\s+\d+\s*(?:s|sec|secondi|min|m|'))?\s*$/i, '')
          .trim();
        const parsedAlt = parseExerciseVariants(strippedAlt);
        const merged = getExerciseVariants(prev.name, [
          ...prev.variants,
          parsedAlt.primaryName,
          ...parsedAlt.variants,
        ]);
        prev.variants = merged;
        continue;
      }

      const parsedLine = this.parseFreeformLine(line, exercises.length + 1);
      if (parsedLine) {
        exercises.push(parsedLine);
      }
    }

    return this.enrichDraftWithCatalog({
      name: inferredTitle || baseTitle,
      description: fileName
        ? `Importata da ${fileName}`
        : 'Importata con Smart Import',
      split_type: this.inferSplitType(
        `${inferredTitle} ${fileName ?? ''} ${rawText.slice(0, 120)}`
      ),
      exercises,
    });
  }

  private enrichDraftWithCatalog(draft: ImportedWorkoutDraft): ImportedWorkoutDraft {
    if (!this.catalogService.isLoaded()) {
      return draft;
    }
    return {
      ...draft,
      exercises: draft.exercises.map((ex) => {
        if (!ex.name.trim()) {
          return ex;
        }
        const match = this.catalogService.matchByName(ex.name);
        if (!match) {
          return ex;
        }
        const upgradedGroup =
          !ex.muscle_group || ex.muscle_group === 'Generale'
            ? mapCatalogToFitTrackerMuscleGroup(match.exercise)
            : ex.muscle_group;
        return {
          ...ex,
          catalogExerciseId: match.exercise.id,
          muscle_group: upgradedGroup,
        };
      }),
    };
  }

  async saveImportedWorkout(
    draft: ImportedWorkoutDraft,
    options: SaveImportedWorkoutOptions = {}
  ): Promise<Workout> {
    const cleanName = draft.name.trim();
    if (!cleanName) {
      throw new Error('Inserisci il nome della scheda.');
    }

    const validExercises = draft.exercises.filter(
      (ex) => ex.name.trim().length > 0
    );
    if (validExercises.length === 0) {
      throw new Error('Aggiungi almeno un esercizio valido.');
    }

    const replaceCurrentPlan = options.replaceCurrentPlan === true;
    let nextOrderIndex = 1;

    if (replaceCurrentPlan) {
      const { error: archiveError } = await this.supabase
        .from('workouts')
        .update({ is_active: false })
        .eq('is_active', true);

      if (archiveError) {
        throw archiveError;
      }
    } else {
      const { data: existingWorkouts, error: orderError } = await this.supabase
        .from('workouts')
        .select('order_index')
        .eq('is_active', true)
        .order('order_index', { ascending: false })
        .limit(1);

      if (orderError) {
        throw orderError;
      }

      const maxOrder =
        existingWorkouts && existingWorkouts.length > 0
          ? (existingWorkouts[0] as { order_index: number }).order_index
          : 0;
      nextOrderIndex = maxOrder + 1;
    }

    const { data: createdWorkout, error: workoutError } = await this.supabase
      .from('workouts')
      .insert({
        name: cleanName,
        description: draft.description.trim() || null,
        split_type: draft.split_type,
        order_index: nextOrderIndex,
        is_active: true,
      })
      .select()
      .single();

    if (workoutError || !createdWorkout) {
      throw workoutError ?? new Error('Errore durante il salvataggio della scheda.');
    }

    const workout = createdWorkout as Workout;

    const exercisePayloads = validExercises.map((ex, idx) => {
      const parsed = parseExerciseVariants(ex.name);
      const primaryName = parsed.primaryName || ex.name.trim();
      const variants = getExerciseVariants(primaryName, [
        ...parsed.variants,
        ...(ex.variants ?? []),
      ]);
      return {
        workout_id: workout.id,
        name: primaryName,
        muscle_group: ex.muscle_group.trim() || this.inferMuscleGroup(primaryName),
        target_sets: Math.max(1, Math.min(20, Math.round(ex.target_sets || 3))),
        target_reps: ex.target_reps.trim() || '8-12',
        rest_seconds: Math.max(15, Math.min(600, Math.round(ex.rest_seconds || 90))),
        notes: ex.notes.trim() || null,
        order_index: idx + 1,
        variants,
      };
    });

    let { error: exError } = await this.supabase
      .from('exercises')
      .insert(exercisePayloads);

    if (exError && this.isMissingVariantsColumnError(exError)) {
      const legacyPayloads = exercisePayloads.map(
        ({ variants: _v, ...rest }) => rest
      );
      const retryRes = await this.supabase
        .from('exercises')
        .insert(legacyPayloads)
        .select('id,order_index');
      exError = retryRes.error;
      if (!exError && Array.isArray(retryRes.data)) {
        this.cacheImportedVariants(
          retryRes.data as Array<{ id: string; order_index: number }>,
          exercisePayloads
        );
      }
    }

    if (exError) {
      await this.supabase.from('workouts').delete().eq('id', workout.id);
      throw exError;
    }

    return workout;
  }

  async saveImportedWorkouts(
    drafts: ImportedWorkoutDraft[],
    options: SaveImportedWorkoutOptions = {}
  ): Promise<Workout[]> {
    const validDrafts = drafts.filter(
      (d) =>
        d.name.trim().length > 0 &&
        d.exercises.some((ex) => ex.name.trim().length > 0)
    );

    if (validDrafts.length === 0) {
      throw new Error('Seleziona almeno una scheda con un esercizio valido.');
    }

    if (options.replaceCurrentPlan === true) {
      const { error: archiveError } = await this.supabase
        .from('workouts')
        .update({ is_active: false })
        .eq('is_active', true);

      if (archiveError) {
        throw archiveError;
      }
    }

    const created: Workout[] = [];
    for (const draft of validDrafts) {
      const saved = await this.saveImportedWorkout(draft, {
        replaceCurrentPlan: false,
      });
      created.push(saved);
    }

    return created;
  }

  inferMuscleGroup(exerciseName: string): string {
    const s = exerciseName.toLowerCase();
    if (/(panca|chest|croci|pectoral|spinte manubri|dips? petto)/.test(s)) {
      return 'Petto';
    }
    if (/(lat\s*machine|rematore|pulley|trazioni|pull-?up|row|dorso)/.test(s)) {
      return 'Dorso';
    }
    if (/(squat|leg\s*press|leg\s*extension|affondi|lunge|hack)/.test(s)) {
      return 'Quadricipiti';
    }
    if (/(leg\s*curl|femorali|hyperextension|glute|hip\s*thrust)/.test(s)) {
      return 'Femorali';
    }
    if (/(shoulder|alzate|spalle|military|lento\s*avanti|face\s*pull|deltoidi)/.test(s)) {
      return 'Spalle';
    }
    if (/(curl|bicipiti|hammer|preacher)/.test(s)) {
      return 'Bicipiti';
    }
    if (/(pushdown|french\s*press|tricipiti|triceps|kickback)/.test(s)) {
      return 'Tricipiti';
    }
    if (/(calf|polpacci)/.test(s)) {
      return 'Polpacci';
    }
    if (/(crunch|plank|addome|abs|leg\s*raise)/.test(s)) {
      return 'Addome';
    }
    return 'Generale';
  }

  detectCustomCategoryLabel(
    title: string,
    categoryHint?: string
  ): string | null {
    const builtIn = new Set(['UPPER', 'LOWER', 'FULL_BODY', 'FULL', 'CUSTOM', 'GENERAL', 'GENERALE']);
    const cleanHint = (categoryHint ?? '').trim();
    if (cleanHint && !builtIn.has(cleanHint.toUpperCase())) {
      return this.formatCategoryLabel(cleanHint);
    }

    const parenMatch = /\(([^()]{2,24})\)/.exec(title);
    if (parenMatch) {
      const inner = parenMatch[1].trim();
      if (!builtIn.has(inner.toUpperCase()) && !/^full\s*body$/i.test(inner)) {
        return this.formatCategoryLabel(inner);
      }
    }

    if (/\b(upper|lower|full\s*body)\b/i.test(title)) {
      return null;
    }

    const focusMatch =
      /\b(braccia|arms|bicipiti|tricipiti|spalle|shoulders|petto|chest|dorso|back|gambe|legs|push|pull|core|addome|abs|cardio|opzionale|optional|richiamo)\b/i.exec(
        title
      );
    if (focusMatch) {
      return this.formatCategoryLabel(focusMatch[1]);
    }

    return null;
  }

  inferSplitType(text: string): SplitType {
    const s = text.toLowerCase();
    if (/\b(upper|petto|dorso|spalle|braccia|push|pull)\b/.test(s)) {
      return 'UPPER';
    }
    if (/\b(lower|gambe|quadricipiti|femorali|glutei|legs)\b/.test(s)) {
      return 'LOWER';
    }
    return 'FULL_BODY';
  }

  private detectCsvDelimiter(lines: string[]): string | null {
    const sample = lines.slice(0, 5);
    for (const sep of ['\t', ';', ',']) {
      const counts = sample.map((l) => l.split(sep).length);
      if (sep === '\t') {
        if (counts.filter((c) => c >= 2).length >= 2) {
          return sep;
        }
      } else if (
        counts.some((c) => c >= 3) &&
        counts.filter((c) => c >= 2).length >= 2
      ) {
        return sep;
      }
    }
    return null;
  }

  private parseDelimitedLines(
    lines: string[],
    delimiter: string
  ): ImportedExerciseDraft[] {
    const rows = lines.map((line) =>
      line.split(delimiter).map((cell) => cell.replace(/^"|"$/g, '').trim())
    );
    if (rows.length === 0) {
      return [];
    }

    const firstRowLower = rows[0].map((c) => c.toLowerCase());
    const hasHeader = firstRowLower.some((c) =>
      /(esercizio|nome|name|exercise|serie|sets|reps|ripetizioni)/.test(c)
    );

    const nameIdx = hasHeader
      ? this.findColIndex(firstRowLower, ['esercizio', 'nome', 'name', 'exercise'])
      : 0;
    const muscleIdx = hasHeader
      ? this.findColIndex(firstRowLower, ['gruppo', 'muscolo', 'muscle', 'muscle_group'])
      : -1;
    const setsIdx = hasHeader
      ? this.findColIndex(firstRowLower, ['serie', 'sets', 'target_sets'])
      : 1;
    const repsIdx = hasHeader
      ? this.findColIndex(firstRowLower, ['ripetizioni', 'reps', 'rep', 'target_reps'])
      : 2;
    const restIdx = hasHeader
      ? this.findColIndex(firstRowLower, ['recupero', 'rest', 'pausa', 'rest_seconds'])
      : 3;
    const notesIdx = hasHeader
      ? this.findColIndex(firstRowLower, ['note', 'notes', 'indicazioni'])
      : 4;
    const variantsIdx = hasHeader
      ? this.findColIndex(firstRowLower, [
          'varianti',
          'variante',
          'alternative',
          'alternativa',
          'variants',
          'alt',
        ])
      : -1;

    const dataRows = hasHeader ? rows.slice(1) : rows;
    const result: ImportedExerciseDraft[] = [];

    for (let i = 0; i < dataRows.length; i += 1) {
      const cells = dataRows[i];
      const rawName = cells[nameIdx >= 0 ? nameIdx : 0] ?? '';
      if (!rawName) {
        continue;
      }

      const rawSets = setsIdx >= 0 ? cells[setsIdx] ?? '' : '';
      const rawReps = repsIdx >= 0 ? cells[repsIdx] ?? '' : '';
      const rawRest = restIdx >= 0 ? cells[restIdx] ?? '' : '';
      const rawMuscle = muscleIdx >= 0 ? cells[muscleIdx] ?? '' : '';
      const rawNotes = notesIdx >= 0 ? cells[notesIdx] ?? '' : '';
      const rawVariantsCell = variantsIdx >= 0 ? cells[variantsIdx] ?? '' : '';

      const altRowMatch = /^(?:oppure|in alternativa|o|or|\/|\\|\+|alt(?:ernativa)?\.?:?)\s+(.+)$/i.exec(
        rawName
      );
      if (altRowMatch && result.length > 0) {
        const prev = result[result.length - 1];
        const parsedAlt = parseExerciseVariants(altRowMatch[1]);
        prev.variants = getExerciseVariants(prev.name, [
          ...prev.variants,
          parsedAlt.primaryName,
          ...parsedAlt.variants,
        ]);
        continue;
      }

      const setsRepsCombo = /(\d+)\s*[x×]\s*(\d+(?:\s*[-–/]\s*\d+)?)/i.exec(
        `${rawSets} ${rawReps}`
      );

      const parsedSets = setsRepsCombo
        ? Number.parseInt(setsRepsCombo[1], 10)
        : Number.parseInt(rawSets, 10);
      const parsedReps = setsRepsCombo
        ? setsRepsCombo[2].replace(/\s+/g, '').replace(/\//g, '-')
        : rawReps.replace(/\s+/g, '').replace(/\//g, '-') || '8-12';
      const parsedRest =
        this.parseRestSeconds(rawRest) ??
        this.parseRestSeconds(`${rawSets} ${rawReps}`) ??
        90;

      const parsedVariants = parseExerciseVariants(rawName);
      const parsedColVariants = rawVariantsCell
        ? parseExerciseVariants(rawVariantsCell)
        : { primaryName: '', variants: [] };
      const primaryName = parsedVariants.primaryName || rawName;
      const mergedVariants = getExerciseVariants(primaryName, [
        ...parsedVariants.variants,
        ...(parsedColVariants.primaryName ? [parsedColVariants.primaryName] : []),
        ...parsedColVariants.variants,
      ]);

      result.push({
        localId: `csv_${Date.now()}_${i}`,
        name: primaryName,
        muscle_group: rawMuscle || this.inferMuscleGroup(primaryName),
        target_sets: Number.isFinite(parsedSets) && parsedSets > 0 ? parsedSets : 3,
        target_reps: parsedReps,
        rest_seconds: parsedRest,
        notes: rawNotes,
        variants: mergedVariants,
      });
    }

    return result;
  }

  private parseFreeformLine(
    line: string,
    index: number
  ): ImportedExerciseDraft | null {
    const cleaned = line.replace(/^[-*•\d.)]+\s*/, '').trim();
    if (cleaned.length < 3) {
      return null;
    }

    const setsRepsRegex = /(\d+)\s*[x×]\s*(\d+(?:\s*[-–/]\s*\d+)?)/i;
    const match = setsRepsRegex.exec(cleaned);

    if (!match) {
      if (cleaned.length < 4) {
        return null;
      }
      const parsed = parseExerciseVariants(cleaned);
      const primaryName = parsed.primaryName || cleaned;
      return {
        localId: `txt_${Date.now()}_${index}`,
        name: primaryName,
        muscle_group: this.inferMuscleGroup(primaryName),
        target_sets: 3,
        target_reps: '8-12',
        rest_seconds: this.parseRestSeconds(cleaned) ?? 90,
        notes: '',
        variants: parsed.variants,
      };
    }

    const targetSets = Number.parseInt(match[1], 10);
    const targetReps = match[2].replace(/\s+/g, '').replace(/\//g, '-');

    const rawNamePart = cleaned
      .slice(0, match.index)
      .replace(/[\s\-–:|]+$/, '')
      .trim();

    const afterMatch = cleaned.slice(match.index + match[0].length);
    const restSeconds = this.parseRestSeconds(afterMatch) ?? 90;

    // Extract inline trailing alternatives like "Panca piana 4x8 / Panca manubri 4x8"
    const inlineAltMatch = /^\s*(?:\/|\\|\||;|oppure|in alternativa|alt\.?|o|or|\+)\s+(.+)$/i.exec(
      afterMatch.trim()
    );
    let inlineVariants: string[] = [];
    let trailingPart = '';

    if (inlineAltMatch) {
      const cleanedAlt = inlineAltMatch[1]
        .replace(/\b\d+\s*[x×]\s*\d+(?:\s*[-–/]\s*\d+)?\b/gi, '')
        .replace(/\b\d+\s*(?:s|sec|secondi|min|m|')\b/gi, '')
        .trim();
      const parsedAlt = parseExerciseVariants(cleanedAlt);
      inlineVariants = [
        ...(parsedAlt.primaryName ? [parsedAlt.primaryName] : []),
        ...parsedAlt.variants,
      ];
    } else {
      trailingPart = afterMatch
        .replace(/\b\d+\s*(?:s|sec|secondi|min|m|')\b/gi, '')
        .replace(/^[\s\-–:|]+/, '')
        .trim();
    }

    const parsedName = parseExerciseVariants(rawNamePart || `Esercizio ${index}`);
    const name = parsedName.primaryName || rawNamePart || `Esercizio ${index}`;
    const variants = getExerciseVariants(name, [
      ...parsedName.variants,
      ...inlineVariants,
    ]);

    return {
      localId: `txt_${Date.now()}_${index}`,
      name,
      muscle_group: this.inferMuscleGroup(name),
      target_sets: Number.isFinite(targetSets) && targetSets > 0 ? targetSets : 3,
      target_reps: targetReps || '8-12',
      rest_seconds: restSeconds,
      notes: trailingPart,
      variants,
    };
  }

  private looksLikeExerciseLine(line: string): boolean {
    return /\d+\s*[x×]\s*\d+/i.test(line);
  }

  private parseRestSeconds(input: string): number | null {
    if (!input) {
      return null;
    }
    const minMatch = /(\d+(?:[.,]\d+)?)\s*(?:min|m|')\b/i.exec(input);
    if (minMatch) {
      const mins = Number.parseFloat(minMatch[1].replace(',', '.'));
      if (Number.isFinite(mins) && mins > 0) {
        return Math.round(mins * 60);
      }
    }
    const secMatch = /(\d+)\s*(?:s|sec|secondi)?\b/i.exec(input);
    if (secMatch) {
      const secs = Number.parseInt(secMatch[1], 10);
      if (Number.isFinite(secs) && secs >= 15 && secs <= 600) {
        return secs;
      }
    }
    return null;
  }

  private findColIndex(headers: string[], candidates: string[]): number {
    return headers.findIndex((h) => candidates.some((c) => h.includes(c)));
  }

  private cleanFileTitle(fileName: string): string {
    return fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();
  }

  resolvePdfWorkerSrc(
    baseUri: string = typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : 'http://localhost/'
  ): string {
    return new URL('assets/pdfjs/pdf.worker.min.mjs', baseUri).toString();
  }

  private async extractPdfText(buffer: ArrayBuffer): Promise<string> {
    try {
      // Dynamic import to avoid SSR issues and reduce bundle size
      const pdfjsLib = await import('pdfjs-dist');
      
      // Configure bundled worker for offline browser/Capacitor environment
      pdfjsLib.GlobalWorkerOptions.workerSrc = this.resolvePdfWorkerSrc();

      const loadingTask = pdfjsLib.getDocument({ data: buffer });
      const pdf = await loadingTask.promise;
      const textContent: string[] = [];

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const lines: string[] = [];
        let currentLine: string[] = [];
        let lastY: number | null = null;

        for (const rawItem of content.items) {
          const item = rawItem as {
            str?: string;
            hasEOL?: boolean;
            transform?: number[];
          };
          const token = (item.str ?? '').trim();
          const currentY =
            Array.isArray(item.transform) && item.transform.length >= 6
              ? item.transform[5]
              : null;

          if (
            lastY !== null &&
            currentY !== null &&
            Math.abs(currentY - lastY) > 3 &&
            currentLine.length > 0
          ) {
            lines.push(currentLine.join(' ').trim());
            currentLine = [];
          }

          if (token.length > 0) {
            currentLine.push(token);
          }

          if (currentY !== null) {
            lastY = currentY;
          }

          if (item.hasEOL && currentLine.length > 0) {
            lines.push(currentLine.join(' ').trim());
            currentLine = [];
          }
        }

        if (currentLine.length > 0) {
          lines.push(currentLine.join(' ').trim());
        }

        const pageText = lines.filter((l) => l.length > 0).join('\n');
        if (pageText) {
          textContent.push(pageText);
        }
      }
      
      return textContent.join('\n');
    } catch (error) {
      console.error('PDF parsing failed, falling back to raw text extraction:', error);
      // Fallback to basic text extraction if pdfjs fails
      const raw = new TextDecoder('latin1').decode(buffer);
      const chunks: string[] = [];
      const literalRegex = /\(([^()\\]{3,160})\)/g;
      let match = literalRegex.exec(raw);
      while (match !== null) {
        const candidate = match[1].replace(/[^\x20-\x7EÀ-ÿ]/g, ' ').trim();
        if (/[a-zA-Z]{2,}/.test(candidate)) {
          chunks.push(candidate);
        }
        match = literalRegex.exec(raw);
      }
      return chunks.join('\n');
    }
  }

  private extractSpreadsheetText(buffer: ArrayBuffer): string {
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sections: string[] = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) {
        continue;
      }
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: false,
        defval: '',
      });
      const textRows = rows
        .map((row) =>
          row.map((cell) =>
            String(cell ?? '')
              .replace(/\r?\n+/g, ' / ')
              .replace(/\s+/g, ' ')
              .trim()
          )
        )
        .filter((cells) => cells.some((c) => c.length > 0))
        .map((cells) => {
          while (cells.length > 0 && cells[cells.length - 1] === '') {
            cells.pop();
          }
          return cells.join('\t');
        });

      if (textRows.length > 0) {
        sections.push(`=== SHEET: ${sheetName} ===`);
        sections.push(...textRows);
      }
    }

    return sections.join('\n');
  }

  private createDraftId(index: number): string {
    return `wrk_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`;
  }

  private ensureNonEmptyDrafts(
    drafts: ImportedWorkoutDraft[]
  ): ImportedWorkoutDraft[] {
    return drafts.map((d, idx) => ({
      ...d,
      localId: d.localId ?? this.createDraftId(idx),
      exercises:
        d.exercises.length > 0 ? d.exercises : [this.createEmptyExercise(1)],
    }));
  }

  private mapAiWorkoutsToDrafts(
    workouts: AiParsedWorkout[],
    fileName?: string
  ): ImportedWorkoutDraft[] {
    const drafts: ImportedWorkoutDraft[] = [];

    for (let i = 0; i < workouts.length; i += 1) {
      const item = workouts[i];
      const rawExercises = Array.isArray(item.exercises) ? item.exercises : [];
      const exercises: ImportedExerciseDraft[] = rawExercises
        .filter((ex) => typeof ex.name === 'string' && ex.name.trim().length > 0)
        .map((ex, exIdx) => {
          const rawName = (ex.name ?? '').trim();
          const parsedName = parseExerciseVariants(rawName);
          const name = parsedName.primaryName || rawName;
          const aiVariants = Array.isArray(ex.variants)
            ? ex.variants.filter((v): v is string => typeof v === 'string')
            : [];
          const variants = getExerciseVariants(name, [
            ...parsedName.variants,
            ...aiVariants,
          ]);
          const sets =
            typeof ex.sets === 'number' && Number.isFinite(ex.sets) && ex.sets > 0
              ? Math.min(20, Math.round(ex.sets))
              : 3;
          const reps =
            typeof ex.reps === 'string' && ex.reps.trim()
              ? ex.reps.trim()
              : '8-12';
          const rest =
            typeof ex.restSeconds === 'number' &&
            Number.isFinite(ex.restSeconds) &&
            ex.restSeconds >= 15
              ? Math.min(600, Math.round(ex.restSeconds))
              : 90;

          return {
            localId: `ai_${Date.now()}_${i}_${exIdx}`,
            name,
            muscle_group: this.inferMuscleGroup(name),
            target_sets: sets,
            target_reps: reps,
            rest_seconds: rest,
            notes: typeof ex.notes === 'string' ? ex.notes.trim() : '',
            variants,
          };
        });

      if (exercises.length === 0) {
        continue;
      }

      const title =
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : `Scheda ${drafts.length + 1}`;
      const categoryHint = typeof item.category === 'string' ? item.category : '';

      drafts.push(
        this.enrichDraftWithCatalog({
          localId: this.createDraftId(i),
          name: title,
          description: fileName
            ? `Importata da ${fileName}`
            : 'Importata con AI Tactical Parser',
          split_type: this.inferSplitType(`${categoryHint} ${title}`),
          suggestedCategoryLabel: this.detectCustomCategoryLabel(
            title,
            categoryHint
          ),
          exercises,
        })
      );
    }

    return drafts;
  }

  private formatCategoryLabel(raw: string): string {
    const cleaned = raw.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      return 'Custom';
    }
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
  }

  private extractSplitSectionTitle(line: string): string | null {
    const sheetMatch = /^===\s*SHEET:\s*(.+?)\s*===$/i.exec(line);
    if (sheetMatch) {
      return sheetMatch[1].trim();
    }

    const mdMatch = /^#{1,3}\s+(.+)$/.exec(line);
    if (mdMatch && !this.looksLikeExerciseLine(mdMatch[1])) {
      return mdMatch[1].trim();
    }

    if (
      line.length > 64 ||
      /[\t;,]/.test(line) ||
      this.looksLikeExerciseLine(line)
    ) {
      return null;
    }

    // NEW: Support "GIORNO 1 (Upper)", "GIORNO 2 (Lower)", "GIORNO 3 (Full Body)", "GIORNO 4 (Opzionale)"
    const giornoParenMatch = /^(?:giorno|day)\s+\d+\s*\([^)]+\)$/i.exec(line.trim());
    if (giornoParenMatch) {
      return giornoParenMatch[0].trim();
    }

    const splitPattern =
      /^(?:(?:giorno|day|scheda|allenamento|split|sessione)\s+[a-z0-9]+(?:\s*[-–:|(].*)?|(?:upper|lower|full\s*body|full|push|pull|legs|braccia|arms|spalle|petto|dorso|gambe|core|cardio|opzionale|petto\s*(?:e|\+|\/)\s*braccia|schiena\s*(?:e|\+|\/)\s*spalle)(?:\s+[a-z0-9]+|\s*\([^)]+\)|\s*[-–:].*)?)$/i;

    if (splitPattern.test(line)) {
      return line.replace(/[:\-–]+$/, '').trim();
    }

    return null;
  }

  private isMissingVariantsColumnError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const errObj = error as { code?: string; message?: string; details?: string };
    const code = errObj.code ?? '';
    const text = `${errObj.message ?? ''} ${errObj.details ?? ''}`.toLowerCase();
    return (
      (code === '42703' || code === 'PGRST204' || text.includes('column')) &&
      text.includes('variants')
    );
  }

  private cacheImportedVariants(
    insertedRows: Array<{ id: string; order_index: number }>,
    payloads: Array<{ order_index: number; variants: string[] }>
  ): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      const raw = localStorage.getItem(EXERCISE_VARIANTS_CACHE_KEY);
      const cache =
        raw && typeof JSON.parse(raw) === 'object'
          ? (JSON.parse(raw) as Record<string, string[]>)
          : {};
      for (const row of insertedRows) {
        const match = payloads.find((p) => p.order_index === row.order_index);
        if (match && match.variants.length > 0) {
          cache[row.id] = match.variants;
        }
      }
      localStorage.setItem(EXERCISE_VARIANTS_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore storage errors
    }
  }
}
