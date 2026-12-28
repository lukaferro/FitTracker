import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { SupabaseService } from '../../core/services/supabase.service';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { PlanImportService } from './plan-import.service';

describe('PlanImportService', () => {
  let service: PlanImportService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: { client: {} } }],
    });
    service = TestBed.inject(PlanImportService);
  });

  it('parses semicolon-delimited CSV with Italian headers', () => {
    const csv = [
      'Esercizio;Gruppo;Serie;Ripetizioni;Recupero;Note',
      'Panca Inclinata Multipower;Petto;4;8-10;120;Fermo 1s',
      'Lat Machine Avanti;;4;8-12;90;Controllo eccentrica',
    ].join('\n');

    const result = service.parseTextOrCsv(csv, 'Upper_FitActive.csv');

    expect(result.name).toBe('Upper FitActive');
    expect(result.split_type).toBe('UPPER');
    expect(result.exercises).toHaveLength(2);
    expect(result.exercises[0]).toMatchObject({
      name: 'Panca Inclinata Multipower',
      muscle_group: 'Petto',
      target_sets: 4,
      target_reps: '8-10',
      rest_seconds: 120,
      notes: 'Fermo 1s',
    });
    expect(result.exercises[1].muscle_group).toBe('Dorso');
  });

  it('parses freeform workout lines with sets x reps and rest seconds', () => {
    const text = [
      'Lower Body Focus',
      '1. Hack Squat 4x8-10 120s',
      '2. Leg Curl Seduto - 3x10-12 - 90s',
      '3. Calf Press 4x15 60s',
    ].join('\n');

    const result = service.parseTextOrCsv(text);

    expect(result.name).toBe('Lower Body Focus');
    expect(result.split_type).toBe('LOWER');
    expect(result.exercises).toHaveLength(3);
    expect(result.exercises[0]).toMatchObject({
      name: 'Hack Squat',
      muscle_group: 'Quadricipiti',
      target_sets: 4,
      target_reps: '8-10',
      rest_seconds: 120,
    });
    expect(result.exercises[1]).toMatchObject({
      name: 'Leg Curl Seduto',
      muscle_group: 'Femorali',
      target_sets: 3,
      target_reps: '10-12',
      rest_seconds: 90,
    });
    expect(result.exercises[2].muscle_group).toBe('Polpacci');
  });

  it('infers FULL_BODY split when neither upper nor lower keywords appear', () => {
    expect(service.inferSplitType('Richiamo Completo Giorno 3')).toBe(
      'FULL_BODY'
    );
    expect(service.inferSplitType('Upper Spinta')).toBe('UPPER');
    expect(service.inferSplitType('Gambe e Glutei')).toBe('LOWER');
  });

  it('splits multi-workout text locally into Upper, Lower, and Full drafts', () => {
    const multiText = [
      'Upper A',
      'Panca Piana 4x8 120s',
      'Lat Machine 3x10 90s',
      '',
      'Lower B',
      'Squat 4x6 150s',
      'Leg Curl 3x12 90s',
      '',
      'Full Body C',
      'Military Press 3x8 90s',
      'Leg Press 3x10 120s',
    ].join('\n');

    const drafts = service.parseMultiWorkoutTextLocal(multiText);

    expect(drafts).toHaveLength(3);
    expect(drafts[0].name).toBe('Upper A');
    expect(drafts[0].split_type).toBe('UPPER');
    expect(drafts[0].exercises).toHaveLength(2);
    expect(drafts[1].name).toBe('Lower B');
    expect(drafts[1].split_type).toBe('LOWER');
    expect(drafts[1].exercises).toHaveLength(2);
    expect(drafts[2].name).toBe('Full Body C');
    expect(drafts[2].split_type).toBe('FULL_BODY');
    expect(drafts[2].exercises).toHaveLength(2);
  });

  it('parses Google Sheets tab-separated paste rows', () => {
    const tsv = [
      'Esercizio\tSerie\tRipetizioni\tRecupero\tNote',
      'Panca Inclinata Manubri\t4\t8-10\t120s\tFermo al petto',
      'Rematore Bilanciere\t4\t8\t90s\tControllato',
    ].join('\n');

    const drafts = service.parseMultiWorkoutTextLocal(tsv, 'Google_Sheet');

    expect(drafts).toHaveLength(1);
    expect(drafts[0].exercises).toHaveLength(2);
    expect(drafts[0].exercises[0]).toMatchObject({
      name: 'Panca Inclinata Manubri',
      target_sets: 4,
      target_reps: '8-10',
      rest_seconds: 120,
      notes: 'Fermo al petto',
    });
  });

  it('extracts and splits multi-sheet Excel .xlsx files via SheetJS', async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Esercizio', 'Serie', 'Ripetizioni', 'Recupero'],
        ['Panca Piana', 4, '8-10', '120s'],
      ]),
      'Upper'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Esercizio', 'Serie', 'Ripetizioni', 'Recupero'],
        ['Back Squat', 4, '6-8', '150s'],
      ]),
      'Lower'
    );
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([bytes], 'Scheda_Multi.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const result = await service.parseUploadedFile(file);

    expect(result.sourceType).toBe('spreadsheet');
    expect(result.drafts).toHaveLength(2);
    expect(result.drafts[0].name).toBe('Upper');
    expect(result.drafts[0].split_type).toBe('UPPER');
    expect(result.drafts[1].name).toBe('Lower');
    expect(result.drafts[1].split_type).toBe('LOWER');
  });

  it('detects custom category labels and splits Braccia / Opzionale sections locally', () => {
    expect(service.detectCustomCategoryLabel('Braccia Focus')).toBe('Braccia');
    expect(service.detectCustomCategoryLabel('GIORNO 4 (Opzionale)')).toBe(
      'Opzionale'
    );
    expect(service.detectCustomCategoryLabel('Upper Body A')).toBeNull();
    expect(
      service.detectCustomCategoryLabel('Giorno 2', 'BRACCIA')
    ).toBe('Braccia');

    const multiText = [
      'Upper A',
      'Panca Piana 4x8 120s',
      'Braccia',
      'Curl Bilanciere 3x10 60s',
      'Pushdown Corda 3x12 60s',
    ].join('\n');

    const drafts = service.parseMultiWorkoutTextLocal(multiText);
    expect(drafts).toHaveLength(2);
    expect(drafts[1].name).toBe('Braccia');
    expect(drafts[1].suggestedCategoryLabel).toBe('Braccia');
  });

  it('resolves PDF.js worker locally using document.baseURI without external CDNs', () => {
    const resolvedDefault = service.resolvePdfWorkerSrc();
    const expectedDefault = new URL(
      'assets/pdfjs/pdf.worker.min.mjs',
      document.baseURI
    ).toString();
    expect(resolvedDefault).toBe(expectedDefault);
    expect(resolvedDefault).not.toContain('cdnjs.cloudflare.com');

    const resolvedCapacitor = service.resolvePdfWorkerSrc(
      'https://localhost/index.html'
    );
    expect(resolvedCapacitor).toBe(
      'https://localhost/assets/pdfjs/pdf.worker.min.mjs'
    );
  });

  it('recognizes variants in CSV, multiline Excel cells, and freeform oppure lines', async () => {
    const csv = [
      'Esercizio;Gruppo;Serie;Ripetizioni;Recupero;Note',
      'Alzate laterali ai cavi / ai manubri;Spalle;4;12-15;60;Controllo',
    ].join('\n');
    const csvRes = service.parseTextOrCsv(csv, 'Spalle.csv');
    expect(csvRes.exercises[0].name).toBe('Alzate laterali ai cavi');
    expect(csvRes.exercises[0].variants).toEqual(['Alzate laterali ai manubri']);

    const freeform = [
      'Upper A',
      'Panca piana bilanciere 4x8-10 120s',
      'oppure Panca manubri',
    ].join('\n');
    const freeRes = service.parseTextOrCsv(freeform);
    expect(freeRes.exercises).toHaveLength(1);
    expect(freeRes.exercises[0].name).toBe('Panca piana bilanciere');
    expect(freeRes.exercises[0].variants).toEqual(['Panca manubri']);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Esercizio', 'Serie', 'Ripetizioni', 'Recupero'],
        ['Alzate cavi\nAlzate manubri', 4, '12-15', '60s'],
      ]),
      'Upper'
    );
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([bytes], 'Varianti.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const xlsxRes = await service.parseUploadedFile(file);
    expect(xlsxRes.drafts[0].exercises[0].name).toBe('Alzate cavi');
    expect(xlsxRes.drafts[0].exercises[0].variants).toEqual(['Alzate manubri']);
  });

  it('handles inline sets×reps alternatives, continuation lines with sets, 4x8/10 reps, and variants column (#5)', () => {
    const inlineText = [
      'Upper B',
      'Panca piana 4x8/10 / Panca manubri 4x8 120s',
      'oppure Chest press 3x10',
    ].join('\n');
    const inlineRes = service.parseTextOrCsv(inlineText);
    expect(inlineRes.exercises).toHaveLength(1);
    expect(inlineRes.exercises[0].name).toBe('Panca piana');
    expect(inlineRes.exercises[0].target_sets).toBe(4);
    expect(inlineRes.exercises[0].target_reps).toBe('8-10');
    expect(inlineRes.exercises[0].variants).toEqual([
      'Panca manubri',
      'Chest press',
    ]);

    const csvWithVariantsCol = [
      'Esercizio;Serie;Ripetizioni;Recupero;Varianti',
      'Lat machine;4;10-12;90;Trazioni / Pull-down',
      '/ Pulley alto;;;;',
    ].join('\n');
    const colRes = service.parseTextOrCsv(csvWithVariantsCol, 'Dorso.csv');
    expect(colRes.exercises).toHaveLength(1);
    expect(colRes.exercises[0].name).toBe('Lat machine');
    expect(colRes.exercises[0].variants).toEqual([
      'Trazioni',
      'Pull-down',
      'Pulley alto',
    ]);
  });

  it('auto-links exercises to the catalog and upgrades Generale muscle groups when loaded (#19)', () => {
    const catalogService = TestBed.inject(ExerciseCatalogService);
    catalogService.setCatalogForTesting([
      {
        id: '0197',
        n: 'cable lat pulldown',
        c: 'back',
        e: 'cable',
        t: 'lats',
        s: ['biceps'],
        m: '0197.gif',
        i: '0197.jpg',
        it: ['Tira la barra verso il petto.'],
        en: ['Pull the bar down.'],
      },
      {
        id: '0025',
        n: 'barbell bench press',
        c: 'chest',
        e: 'barbell',
        t: 'pectorals',
        s: ['triceps'],
        m: '0025.gif',
        i: '0025.jpg',
        it: ['Spingi il bilanciere.'],
        en: ['Press the barbell.'],
      },
    ]);

    const res = service.parseTextOrCsv(
      ['Upper Test', 'Lat pulldown 4x10', 'Bench press 4x8'].join('\n')
    );

    expect(res.exercises[0].catalogExerciseId).toBe('0197');
    expect(res.exercises[0].muscle_group).toBe('Dorso');
    expect(res.exercises[1].catalogExerciseId).toBe('0025');
    expect(res.exercises[1].muscle_group).toBe('Petto');
  });
});
