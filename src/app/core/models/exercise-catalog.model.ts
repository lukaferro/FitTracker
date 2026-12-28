export interface CompactCatalogExercise {
  id: string;
  /** Canonical exercise name (English). */
  n: string;
  /** Category / body part (e.g. "chest", "back", "upper legs"). */
  c: string;
  /** Equipment (e.g. "barbell", "dumbbell", "body weight"). */
  e: string;
  /** Primary target muscle (e.g. "pectorals", "lats", "quads"). */
  t: string;
  /** Secondary muscles. */
  s: string[];
  /** Relative GIF filename under `videos/`. */
  m: string;
  /** Relative thumbnail filename under `images/`. */
  i: string;
  /** Step-by-step instructions in Italian. */
  it: string[];
  /** Step-by-step instructions in English. */
  en: string[];
}

export interface ExerciseCatalogPayload {
  version: number;
  source: string;
  license: string;
  mediaBase: string;
  count: number;
  exercises: CompactCatalogExercise[];
}

export interface CatalogMatchResult {
  exercise: CompactCatalogExercise;
  score: number;
  confidence: 'high' | 'medium';
}

export interface CatalogSearchOptions {
  query?: string;
  category?: string;
  target?: string;
  equipment?: string;
}

export const GYM_VISUAL_ATTRIBUTION = '© Gym visual — https://gymvisual.com/';

const TARGET_LABELS_IT: Record<string, string> = {
  pectorals: 'Pettorali',
  lats: 'Dorsali',
  quads: 'Quadricipiti',
  hamstrings: 'Femorali',
  glutes: 'Glutei',
  delts: 'Deltoidi',
  biceps: 'Bicipiti',
  triceps: 'Tricipiti',
  calves: 'Polpacci',
  abs: 'Addominali',
  traps: 'Trapezi',
  'upper back': 'Centro schiena',
  forearms: 'Avambracci',
  spine: 'Erettori spinali',
  adductors: 'Adduttori',
  abductors: 'Abduttori',
  'serratus anterior': 'Dentato anteriore',
  'levator scapulae': 'Elevatore scapola',
  'cardiovascular system': 'Cardio',
};

const CATEGORY_LABELS_IT: Record<string, string> = {
  chest: 'Petto',
  back: 'Dorso',
  shoulders: 'Spalle',
  'upper arms': 'Braccia',
  'lower arms': 'Avambracci',
  'upper legs': 'Gambe',
  'lower legs': 'Polpacci',
  waist: 'Addome / Core',
  cardio: 'Cardio',
  neck: 'Collo',
};

const EQUIPMENT_LABELS_IT: Record<string, string> = {
  barbell: 'Bilanciere',
  dumbbell: 'Manubri',
  cable: 'Cavi',
  'leverage machine': 'Macchina isotonica',
  'smith machine': 'Multipower',
  'ez barbell': 'Bilanciere EZ',
  'body weight': 'Corpo libero',
  kettlebell: 'Kettlebell',
  band: 'Elastico',
  'resistance band': 'Banda elastica',
  rope: 'Corda',
  'sled machine': 'Pressa / Slitta',
  'trap bar': 'Trap Bar',
  'stability ball': 'Fitball',
  'medicine ball': 'Palla medica',
  'bosu ball': 'Bosu',
  assisted: 'Assistito',
  weighted: 'Zavorrato',
  'olympic barbell': 'Bilanciere olimpico',
  hammer: 'Hammer Strength',
  roller: 'Foam roller',
  'wheel roller': 'Ab wheel',
  tire: 'Pneumatico',
  'stationary bike': 'Cyclette',
  'elliptical machine': 'Ellittica',
  'stepmill machine': 'Step machine',
  'skierg machine': 'SkiErg',
  'upper body ergometer': 'Ergometro braccia',
};

const STOP_WORDS = new Set([
  'con', 'su', 'ai', 'al', 'alla', 'alle', 'da', 'di', 'del', 'della',
  'in', 'per', 'a', 'e', 'o', 'il', 'lo', 'la', 'i', 'gli', 'le',
  'with', 'on', 'the', 'of', 'to', 'and', 'or', 'for', 'at', 'by',
]);

/**
 * Multi-word Italian -> English gym phrase expansions applied before single-token mapping.
 */
const PHRASE_EXPANSIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bpanca\s+piana\b/g, 'bench press'],
  [/\bpanca\s+inclinata\b/g, 'incline bench press'],
  [/\bpanca\s+declinata\b/g, 'decline bench press'],
  [/\bpanca\s+scott\b/g, 'preacher curl'],
  [/\blat\s+machine\b/g, 'pulldown'],
  [/\bfrench\s+press\b/g, 'lying triceps extension'],
  [/\balzate\s+laterali\b/g, 'lateral raise'],
  [/\balzate\s+frontali\b/g, 'front raise'],
  [/\balzate\s+posteriori\b/g, 'rear delt raise'],
  [/\blento\s+avanti\b/g, 'shoulder press'],
  [/\btirate\s+al\s+mento\b/g, 'upright row'],
  [/\bstacco\s+rumeno\b/g, 'romanian deadlift'],
  [/\bsquat\s+bulgaro\b/g, 'split squat'],
  [/\bcorpo\s+libero\b/g, 'body weight'],
  [/\bin\s+piedi\b/g, 'standing'],
  [/\bleg\s+press\b/g, 'leg press'],
  [/\bface\s+pull\b/g, 'face pull'],
  [/\bhip\s+thrust\b/g, 'hip thrust'],
  [/\bcalf\s+raise\b/g, 'calf raise'],
  [/\bin\s+alternativa\b/g, ''],
  [/\ba\s+terra\b/g, 'floor'],
  [/\bsulla\s+panca\b/g, 'bench'],
];

const TOKEN_EXPANSIONS: Record<string, string[]> = {
  spinte: ['press'],
  spinta: ['press'],
  distensioni: ['press'],
  distensione: ['press'],
  croci: ['fly'],
  croce: ['fly'],
  rematore: ['row'],
  pulley: ['cable', 'seated', 'row'],
  trazioni: ['pull', 'up'],
  piegamenti: ['push', 'up'],
  flessioni: ['push', 'up'],
  military: ['shoulder', 'press'],
  scrollate: ['shrug'],
  martello: ['hammer'],
  parallele: ['dip'],
  dips: ['dip'],
  stacco: ['deadlift'],
  stacchi: ['deadlift'],
  rdl: ['romanian', 'deadlift'],
  affondi: ['lunge'],
  affondo: ['lunge'],
  pressa: ['leg', 'press'],
  polpacci: ['calf', 'raise'],
  polpaccio: ['calf', 'raise'],
  addominali: ['crunch', 'abs'],
  addome: ['abs'],
  bilanciere: ['barbell'],
  bil: ['barbell'],
  manubri: ['dumbbell'],
  manubrio: ['dumbbell'],
  man: ['dumbbell'],
  cavi: ['cable'],
  cavo: ['cable'],
  corda: ['rope'],
  macchina: ['leverage', 'machine'],
  multipower: ['smith'],
  smith: ['smith', 'machine'],
  elastico: ['band'],
  banda: ['band'],
  seduto: ['seated'],
  seduta: ['seated'],
  sdraiato: ['lying'],
  sdraiata: ['lying'],
  inclinata: ['incline'],
  inclinato: ['incline'],
  declinata: ['decline'],
  declinato: ['decline'],
  unilaterale: ['one', 'arm'],
  singolo: ['one', 'arm'],
  singola: ['one', 'arm'],
  piana: ['bench'],
  panca: ['bench'],
  petto: ['chest', 'pectorals'],
  pettorali: ['pectorals'],
  dorso: ['back', 'lats'],
  dorsali: ['lats'],
  schiena: ['back'],
  spalle: ['shoulder', 'delts'],
  deltoidi: ['delts'],
  bicipiti: ['biceps', 'curl'],
  tricipiti: ['triceps'],
  quadricipiti: ['quads'],
  femorali: ['hamstrings'],
  glutei: ['glutes'],
  avambracci: ['forearms'],
  trapezi: ['traps'],
  stretching: ['stretch'],
  allungamento: ['stretch'],
  avanti: ['front'],
  presa: ['grip'],
  stretta: ['close', 'grip'],
  larga: ['wide', 'grip'],
  inversa: ['reverse'],
  inverso: ['reverse'],
};

const MOVEMENT_KEYWORDS = new Set([
  'press', 'fly', 'row', 'pulldown', 'curl', 'extension', 'raise',
  'squat', 'lunge', 'deadlift', 'calf', 'crunch', 'shrug', 'dip', 'pullup',
  'pushdown', 'thrust', 'kickback', 'pullover',
]);

const GYM_EQUIPMENT_PRIORITY: Record<string, number> = {
  dumbbell: 10,
  barbell: 9,
  cable: 9,
  'leverage machine': 8,
  'smith machine': 7,
  'ez barbell': 7,
  'body weight': 6,
  kettlebell: 5,
  'sled machine': 5,
  rope: 4,
  band: 3,
  'resistance band': 3,
};

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function getLocalizedTargetLabel(
  target: string,
  lang: 'it' | 'en' = 'it'
): string {
  const key = (target ?? '').trim().toLowerCase();
  if (!key) {
    return '';
  }
  if (lang === 'it' && TARGET_LABELS_IT[key]) {
    return TARGET_LABELS_IT[key];
  }
  return titleCase(key);
}

export function getLocalizedCategoryLabel(
  category: string,
  lang: 'it' | 'en' = 'it'
): string {
  const key = (category ?? '').trim().toLowerCase();
  if (!key) {
    return '';
  }
  if (lang === 'it' && CATEGORY_LABELS_IT[key]) {
    return CATEGORY_LABELS_IT[key];
  }
  return titleCase(key);
}

export function getLocalizedEquipmentLabel(
  equipment: string,
  lang: 'it' | 'en' = 'it'
): string {
  const key = (equipment ?? '').trim().toLowerCase();
  if (!key) {
    return '';
  }
  if (lang === 'it' && EQUIPMENT_LABELS_IT[key]) {
    return EQUIPMENT_LABELS_IT[key];
  }
  return titleCase(key);
}

export function mapCatalogToFitTrackerMuscleGroup(
  entry: CompactCatalogExercise
): string {
  switch ((entry.t ?? '').toLowerCase()) {
    case 'pectorals':
      return 'Petto';
    case 'lats':
    case 'upper back':
    case 'traps':
    case 'spine':
    case 'levator scapulae':
      return 'Dorso';
    case 'quads':
      return 'Quadricipiti';
    case 'hamstrings':
      return 'Femorali';
    case 'glutes':
    case 'adductors':
    case 'abductors':
      return 'Glutei';
    case 'delts':
      return 'Spalle';
    case 'biceps':
      return 'Bicipiti';
    case 'triceps':
      return 'Tricipiti';
    case 'calves':
      return 'Polpacci';
    case 'abs':
    case 'serratus anterior':
      return 'Addome';
    case 'cardiovascular system':
      return 'Cardio';
    case 'forearms':
      return 'Avambracci';
    default:
      break;
  }

  switch ((entry.c ?? '').toLowerCase()) {
    case 'chest':
      return 'Petto';
    case 'back':
      return 'Dorso';
    case 'shoulders':
      return 'Spalle';
    case 'upper legs':
      return 'Quadricipiti';
    case 'lower legs':
      return 'Polpacci';
    case 'waist':
      return 'Addome';
    case 'cardio':
      return 'Cardio';
    default:
      return 'Generale';
  }
}

export function normalizeExerciseSearchTokens(raw: string): string[] {
  if (!raw || !raw.trim()) {
    return [];
  }

  let text = stripDiacritics(raw)
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of PHRASE_EXPANSIONS) {
    text = text.replace(pattern, ` ${replacement} `);
  }

  const rawTokens = text
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !STOP_WORDS.has(t));

  const expanded: string[] = [];
  const seen = new Set<string>();

  for (const token of rawTokens) {
    const mapped = TOKEN_EXPANSIONS[token];
    const items = mapped ? mapped : [token];
    for (const item of items) {
      if (item && !seen.has(item)) {
        seen.add(item);
        expanded.push(item);
      }
    }
  }

  return expanded;
}

function candidateTokensFor(entry: CompactCatalogExercise): string[] {
  return stripDiacritics(`${entry.n} ${entry.e}`)
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function scoreCandidate(
  queryTokens: readonly string[],
  normalizedQuery: string,
  entry: CompactCatalogExercise
): number {
  if (queryTokens.length === 0) {
    return 0;
  }

  const candidateName = stripDiacritics(entry.n).replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (candidateName === normalizedQuery) {
    return 1.0;
  }

  const nameWords = candidateName.split(' ').filter((t) => t.length >= 2);
  const allWords = new Set(candidateTokensFor(entry));
  const querySet = new Set(queryTokens);

  let hits = 0;
  let movementHits = 0;
  for (const q of querySet) {
    if (allWords.has(q)) {
      hits += 1;
      if (MOVEMENT_KEYWORDS.has(q)) {
        movementHits += 1;
      }
    } else if (q.length >= 4) {
      // Soft prefix match (e.g. "inclin" -> "incline", "pulldow" -> "pulldown")
      let foundPartial = false;
      for (const w of allWords) {
        if (w.length >= 4 && (w.startsWith(q) || q.startsWith(w))) {
          hits += 0.7;
          foundPartial = true;
          break;
        }
      }
      if (!foundPartial) {
        // No match for this query token
      }
    }
  }

  if (hits === 0) {
    return 0;
  }

  const recall = hits / querySet.size;
  const precision = hits / Math.max(1, nameWords.length);
  let score = recall * 0.7 + precision * 0.25 + (movementHits > 0 ? 0.1 : 0);

  // Penalize stretches unless user explicitly searched for stretching
  const queryWantsStretch =
    querySet.has('stretch') || querySet.has('stretching') || querySet.has('allungamento');
  if (!queryWantsStretch && nameWords.includes('stretch')) {
    score -= 0.28;
  }

  // Prefer common gym equipment slightly on ties
  const equipBonus = (GYM_EQUIPMENT_PRIORITY[entry.e] ?? 0) * 0.004;
  return Math.max(0, Math.min(0.99, score + equipBonus));
}

export function matchCatalogExercise(
  query: string,
  catalog: readonly CompactCatalogExercise[]
): CatalogMatchResult | null {
  if (!query || !query.trim() || catalog.length === 0) {
    return null;
  }

  const normalizedQuery = stripDiacritics(query)
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const queryTokens = normalizeExerciseSearchTokens(query);
  if (queryTokens.length === 0) {
    return null;
  }

  let bestEntry: CompactCatalogExercise | null = null;
  let bestScore = 0;

  for (const entry of catalog) {
    const score = scoreCandidate(queryTokens, normalizedQuery, entry);
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (!bestEntry || bestScore < 0.45) {
    return null;
  }

  return {
    exercise: bestEntry,
    score: Number(bestScore.toFixed(3)),
    confidence: bestScore >= 0.72 ? 'high' : 'medium',
  };
}

export function searchCatalogExercises(
  catalog: readonly CompactCatalogExercise[],
  opts: CatalogSearchOptions
): CompactCatalogExercise[] {
  const category = (opts.category ?? '').trim().toLowerCase();
  const target = (opts.target ?? '').trim().toLowerCase();
  const equipment = (opts.equipment ?? '').trim().toLowerCase();
  const rawQuery = (opts.query ?? '').trim();

  const filtered = catalog.filter((e) => {
    if (category && e.c.toLowerCase() !== category) {
      return false;
    }
    if (target && e.t.toLowerCase() !== target) {
      return false;
    }
    if (equipment && e.e.toLowerCase() !== equipment) {
      return false;
    }
    return true;
  });

  if (!rawQuery) {
    return filtered;
  }

  const normalizedQuery = stripDiacritics(rawQuery)
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const queryTokens = normalizeExerciseSearchTokens(rawQuery);
  const queryLower = stripDiacritics(rawQuery);

  const scored: Array<{ entry: CompactCatalogExercise; score: number }> = [];

  for (const entry of filtered) {
    let score = scoreCandidate(queryTokens, normalizedQuery, entry);

    if (score === 0) {
      // Fallback: match localized Italian target/equipment or Italian instruction text
      const itMeta = stripDiacritics(
        `${getLocalizedTargetLabel(entry.t, 'it')} ${getLocalizedCategoryLabel(entry.c, 'it')} ${getLocalizedEquipmentLabel(entry.e, 'it')}`
      );
      if (itMeta.includes(queryLower)) {
        score = 0.42;
      } else if (
        queryLower.length >= 4 &&
        entry.it.some((step) => stripDiacritics(step).includes(queryLower))
      ) {
        score = 0.3;
      }
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.entry.n.localeCompare(b.entry.n));
  return scored.map((item) => item.entry);
}

export function suggestCatalogVariants(
  base: CompactCatalogExercise,
  catalog: readonly CompactCatalogExercise[],
  limit = 5
): CompactCatalogExercise[] {
  const baseWords = new Set(
    stripDiacritics(base.n)
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
  const baseIsStretch = baseWords.has('stretch');

  const candidates = catalog
    .filter((e) => e.id !== base.id && e.t === base.t && e.e !== base.e)
    .filter((e) => {
      if (baseIsStretch) {
        return true;
      }
      return !e.n.toLowerCase().includes('stretch');
    })
    .map((entry) => {
      const words = stripDiacritics(entry.n)
        .replace(/[^a-z0-9\s]+/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2);
      let score = GYM_EQUIPMENT_PRIORITY[entry.e] ?? 0;
      for (const w of words) {
        if (baseWords.has(w)) {
          score += MOVEMENT_KEYWORDS.has(w) ? 12 : 3;
        }
      }
      return { entry, score };
    })
    .sort((a, b) => b.score - a.score || a.entry.n.localeCompare(b.entry.n));

  const picked: CompactCatalogExercise[] = [];
  const perEquipment = new Map<string, number>();

  for (const item of candidates) {
    const count = perEquipment.get(item.entry.e) ?? 0;
    if (count >= 2) {
      continue;
    }
    picked.push(item.entry);
    perEquipment.set(item.entry.e, count + 1);
    if (picked.length >= limit) {
      break;
    }
  }

  return picked;
}

export function formatCatalogExerciseTitle(name: string): string {
  const clean = (name ?? '').trim();
  if (!clean) {
    return '';
  }
  return clean.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function titleCase(value: string): string {
  return value.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}
