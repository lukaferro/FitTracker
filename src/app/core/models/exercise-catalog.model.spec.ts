import { describe, expect, it } from 'vitest';
import {
  type CompactCatalogExercise,
  getLocalizedEquipmentLabel,
  getLocalizedTargetLabel,
  mapCatalogToFitTrackerMuscleGroup,
  matchCatalogExercise,
  searchCatalogExercises,
  suggestCatalogVariants,
} from './exercise-catalog.model';

const MINI_CATALOG: CompactCatalogExercise[] = [
  {
    id: '0025',
    n: 'barbell bench press',
    c: 'chest',
    e: 'barbell',
    t: 'pectorals',
    s: ['triceps', 'shoulders'],
    m: '0025.gif',
    i: '0025.jpg',
    it: ['Sdraiati sulla panca e spingi il bilanciere verso l\'alto.'],
    en: ['Lie on the bench and press the barbell upward.'],
  },
  {
    id: '0289',
    n: 'dumbbell bench press',
    c: 'chest',
    e: 'dumbbell',
    t: 'pectorals',
    s: ['triceps', 'shoulders'],
    m: '0289.gif',
    i: '0289.jpg',
    it: ['Spinte con manubri su panca piana.'],
    en: ['Press dumbbells on a flat bench.'],
  },
  {
    id: '0314',
    n: 'dumbbell incline bench press',
    c: 'chest',
    e: 'dumbbell',
    t: 'pectorals',
    s: ['shoulders', 'triceps'],
    m: '0314.gif',
    i: '0314.jpg',
    it: ['Spinte con manubri su panca inclinata.'],
    en: ['Press dumbbells on an incline bench.'],
  },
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
    en: ['Pull the bar down to your chest.'],
  },
  {
    id: '0334',
    n: 'dumbbell lateral raise',
    c: 'shoulders',
    e: 'dumbbell',
    t: 'delts',
    s: ['traps'],
    m: '0334.gif',
    i: '0334.jpg',
    it: ['Alza lateralmente i manubri fino all\'altezza delle spalle.'],
    en: ['Raise dumbbells laterally to shoulder height.'],
  },
  {
    id: '0085',
    n: 'barbell romanian deadlift',
    c: 'upper legs',
    e: 'barbell',
    t: 'hamstrings',
    s: ['glutes', 'spine'],
    m: '0085.gif',
    i: '0085.jpg',
    it: ['Fletti il busto mantenendo la schiena dritta.'],
    en: ['Hinge at the hips keeping the spine neutral.'],
  },
  {
    id: '0739',
    n: 'sled 45° leg press',
    c: 'upper legs',
    e: 'sled machine',
    t: 'quads',
    s: ['glutes', 'hamstrings'],
    m: '0739.gif',
    i: '0739.jpg',
    it: ['Spingi la pedana con i piedi alla larghezza delle spalle.'],
    en: ['Push the sled platform with feet shoulder-width apart.'],
  },
  {
    id: '9001',
    n: 'chest bench stretch',
    c: 'chest',
    e: 'body weight',
    t: 'pectorals',
    s: [],
    m: '9001.gif',
    i: '9001.jpg',
    it: ['Allungamento dei pettorali.'],
    en: ['Stretch your pectorals.'],
  },
];

describe('exercise-catalog.model', () => {
  it('matches common Italian gym coach exercise names', () => {
    expect(matchCatalogExercise('Panca piana bilanciere', MINI_CATALOG)?.exercise.id).toBe('0025');
    expect(matchCatalogExercise('Spinte manubri su panca inclinata', MINI_CATALOG)?.exercise.id).toBe('0314');
    expect(matchCatalogExercise('Lat machine avanti', MINI_CATALOG)?.exercise.id).toBe('0197');
    expect(matchCatalogExercise('Alzate laterali manubri', MINI_CATALOG)?.exercise.id).toBe('0334');
    expect(matchCatalogExercise('Stacco rumeno bilanciere', MINI_CATALOG)?.exercise.id).toBe('0085');
    expect(matchCatalogExercise('Leg press 45', MINI_CATALOG)?.exercise.id).toBe('0739');
  });

  it('returns null for gibberish or empty queries', () => {
    expect(matchCatalogExercise('xyzqwerty 123', MINI_CATALOG)).toBeNull();
    expect(matchCatalogExercise('', MINI_CATALOG)).toBeNull();
  });

  it('filters catalog exercises by target and equipment', () => {
    const chestDumbbells = searchCatalogExercises(MINI_CATALOG, {
      target: 'pectorals',
      equipment: 'dumbbell',
    });
    expect(chestDumbbells.map((e) => e.id)).toEqual(['0289', '0314']);

    const byItalianTarget = searchCatalogExercises(MINI_CATALOG, {
      query: 'femorali',
    });
    expect(byItalianTarget.map((e) => e.id)).toContain('0085');
  });

  it('suggests same-target different-equipment variants and excludes stretches', () => {
    const bench = MINI_CATALOG[0];
    const variants = suggestCatalogVariants(bench, MINI_CATALOG, 5);
    expect(variants.map((v) => v.id)).toEqual(['0289', '0314']);
    expect(variants.some((v) => v.id === '9001')).toBe(false);
    expect(variants.every((v) => v.t === 'pectorals' && v.e !== 'barbell')).toBe(true);
  });

  it('localizes target/equipment labels and maps muscle groups to Italian', () => {
    expect(getLocalizedTargetLabel('pectorals', 'it')).toBe('Pettorali');
    expect(getLocalizedEquipmentLabel('dumbbell', 'it')).toBe('Manubri');
    expect(mapCatalogToFitTrackerMuscleGroup(MINI_CATALOG[3])).toBe('Dorso');
    expect(mapCatalogToFitTrackerMuscleGroup(MINI_CATALOG[5])).toBe('Femorali');
  });
});
