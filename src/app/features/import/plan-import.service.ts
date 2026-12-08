import { inject, Injectable } from '@angular/core';
import { SplitType, Workout } from '../../core/models';
import { SupabaseService } from '../../core/services/supabase.service';

export interface ImportedExerciseDraft {
  localId: string;
  name: string;
  muscle_group: string;
  target_sets: number;
  target_reps: string;
  rest_seconds: number;
  notes: string;
}

export interface ImportedWorkoutDraft {
  name: string;
  description: string;
  split_type: SplitType;
  exercises: ImportedExerciseDraft[];
}

export interface ParseFileResult {
  sourceType: 'spreadsheet' | 'pdf' | 'image' | 'text';
  draft: ImportedWorkoutDraft;
  previewImageUrl: string | null;
  infoMessage: string;
}

export interface SaveImportedWorkoutOptions {
  replaceCurrentPlan?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class PlanImportService {
  private readonly supabase = inject(SupabaseService).client;

  createEmptyExercise(index = 1): ImportedExerciseDraft {
    return {
      localId: `imp_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      muscle_group: 'Generale',
      target_sets: 3,
      target_reps: '8-12',
      rest_seconds: 90,
      notes: '',
    };
  }

  async parseUploadedFile(file: File): Promise<ParseFileResult> {
    const lowerName = file.name.toLowerCase();

    if (file.type.startsWith('image/')) {
      const previewImageUrl = URL.createObjectURL(file);
      const baseTitle = this.cleanFileTitle(file.name) || 'Scheda da Foto';
      return {
        sourceType: 'image',
        previewImageUrl,
        draft: {
          name: baseTitle,
          description: `Importata da immagine (${file.name})`,
          split_type: this.inferSplitType(baseTitle),
          exercises: [this.createEmptyExercise(1)],
        },
        infoMessage:
          'Foto caricata come riferimento visivo: compila o verifica gli esercizi sotto (OCR AI Vision automatico previsto in Milestone 3).',
      };
    }

    if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
      const buffer = await file.arrayBuffer();
      const extractedText = this.extractPdfText(buffer);
      const draft = this.parseTextOrCsv(extractedText, file.name);
      const hasParsed = draft.exercises.length > 0;

      return {
        sourceType: 'pdf',
        previewImageUrl: null,
        draft: hasParsed
          ? draft
          : {
              ...draft,
              exercises: [this.createEmptyExercise(1)],
            },
        infoMessage: hasParsed
          ? `Estratti ${draft.exercises.length} esercizi dal PDF. Verifica e salva su Supabase.`
          : 'PDF compresso o scansionato: nessun testo tabellare leggibile automaticamente. Incolla il testo o aggiungi le righe manualmente.',
      };
    }

    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
      const buffer = await file.arrayBuffer();
      const extractedText = this.extractSpreadsheetText(buffer);
      const draft = this.parseTextOrCsv(extractedText, file.name);
      const hasParsed = draft.exercises.length > 0;

      return {
        sourceType: 'spreadsheet',
        previewImageUrl: null,
        draft: hasParsed
          ? draft
          : {
              ...draft,
              exercises: [this.createEmptyExercise(1)],
            },
        infoMessage: hasParsed
          ? `Estratti ${draft.exercises.length} esercizi dal foglio di calcolo. Controlla prima del salvataggio.`
          : 'Foglio Excel binario/compresso: esporta in CSV o incolla le righe direttamente nel riquadro testo.',
      };
    }

    const rawText = await file.text();
    const draft = this.parseTextOrCsv(rawText, file.name);
    const hasParsed = draft.exercises.length > 0;

    return {
      sourceType: 'spreadsheet',
      previewImageUrl: null,
      draft: hasParsed
        ? draft
        : {
            ...draft,
            exercises: [this.createEmptyExercise(1)],
          },
      infoMessage: hasParsed
        ? `Rilevati ${draft.exercises.length} esercizi dal file. Verifica e salva su Supabase.`
        : 'Nessun esercizio riconosciuto automaticamente. Modifica o aggiungi gli esercizi sotto.',
    };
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

      const parsedLine = this.parseFreeformLine(line, exercises.length + 1);
      if (parsedLine) {
        exercises.push(parsedLine);
      }
    }

    return {
      name: inferredTitle || baseTitle,
      description: fileName
        ? `Importata da ${fileName}`
        : 'Importata con Smart Import',
      split_type: this.inferSplitType(
        `${inferredTitle} ${fileName ?? ''} ${rawText.slice(0, 120)}`
      ),
      exercises,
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

    const exercisePayloads = validExercises.map((ex, idx) => ({
      workout_id: workout.id,
      name: ex.name.trim(),
      muscle_group: ex.muscle_group.trim() || this.inferMuscleGroup(ex.name),
      target_sets: Math.max(1, Math.min(20, Math.round(ex.target_sets || 3))),
      target_reps: ex.target_reps.trim() || '8-12',
      rest_seconds: Math.max(15, Math.min(600, Math.round(ex.rest_seconds || 90))),
      notes: ex.notes.trim() || null,
      order_index: idx + 1,
    }));

    const { error: exError } = await this.supabase
      .from('exercises')
      .insert(exercisePayloads);

    if (exError) {
      await this.supabase.from('workouts').delete().eq('id', workout.id);
      throw exError;
    }

    return workout;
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
    for (const sep of [';', '\t', ',']) {
      const counts = sample.map((l) => l.split(sep).length);
      if (counts.some((c) => c >= 3) && counts.filter((c) => c >= 2).length >= 2) {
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

      const setsRepsCombo = /(\d+)\s*[x×]\s*(\d+(?:\s*[-–]\s*\d+)?)/i.exec(
        `${rawSets} ${rawReps}`
      );

      const parsedSets = setsRepsCombo
        ? Number.parseInt(setsRepsCombo[1], 10)
        : Number.parseInt(rawSets, 10);
      const parsedReps = setsRepsCombo
        ? setsRepsCombo[2].replace(/\s+/g, '')
        : rawReps.replace(/\s+/g, '') || '8-12';
      const parsedRest = this.parseRestSeconds(rawRest) ?? 90;

      result.push({
        localId: `csv_${Date.now()}_${i}`,
        name: rawName,
        muscle_group: rawMuscle || this.inferMuscleGroup(rawName),
        target_sets: Number.isFinite(parsedSets) && parsedSets > 0 ? parsedSets : 3,
        target_reps: parsedReps,
        rest_seconds: parsedRest,
        notes: rawNotes,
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

    const setsRepsRegex = /(\d+)\s*[x×]\s*(\d+(?:\s*[-–]\s*\d+)?)/i;
    const match = setsRepsRegex.exec(cleaned);

    if (!match) {
      if (cleaned.length < 4) {
        return null;
      }
      return {
        localId: `txt_${Date.now()}_${index}`,
        name: cleaned,
        muscle_group: this.inferMuscleGroup(cleaned),
        target_sets: 3,
        target_reps: '8-12',
        rest_seconds: this.parseRestSeconds(cleaned) ?? 90,
        notes: '',
      };
    }

    const targetSets = Number.parseInt(match[1], 10);
    const targetReps = match[2].replace(/\s+/g, '');

    const rawNamePart = cleaned
      .slice(0, match.index)
      .replace(/[\s\-–:|]+$/, '')
      .trim();

    const afterMatch = cleaned.slice(match.index + match[0].length);
    const restSeconds = this.parseRestSeconds(afterMatch) ?? 90;

    const trailingPart = afterMatch
      .replace(/\b\d+\s*(?:s|sec|secondi|min|m|')\b/gi, '')
      .replace(/^[\s\-–:|]+/, '')
      .trim();

    const name = rawNamePart || `Esercizio ${index}`;

    return {
      localId: `txt_${Date.now()}_${index}`,
      name,
      muscle_group: this.inferMuscleGroup(name),
      target_sets: Number.isFinite(targetSets) && targetSets > 0 ? targetSets : 3,
      target_reps: targetReps || '8-12',
      rest_seconds: restSeconds,
      notes: trailingPart,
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

  private extractPdfText(buffer: ArrayBuffer): string {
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

  private extractSpreadsheetText(buffer: ArrayBuffer): string {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    const cells: string[] = [];
    const xmlTextRegex = /<t[^>]*>([^<]{1,140})<\/t>/g;
    let match = xmlTextRegex.exec(raw);
    while (match !== null) {
      const val = match[1].trim();
      if (val) {
        cells.push(val);
      }
      match = xmlTextRegex.exec(raw);
    }
    return cells.join('\n');
  }
}
