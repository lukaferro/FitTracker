import type { WorkoutWithExercises } from './workout.model';

export interface ParsedExerciseVariants {
  primaryName: string;
  variants: string[];
}

export interface LegacyVariantMigrationCandidate {
  workoutId: string;
  workoutName: string;
  exerciseId: string;
  originalName: string;
  primaryName: string;
  variants: string[];
}

const TECHNICAL_MODIFIER_PREFIX =
  /^(?:presa|fermo|sedut[oaie]|in piedi|unilateral[ei]|bilateral[ei]|lent[oaie]|controllat[oaie]|con\s|senza\s|pausa|tempo|iso(?:metric[oa])?|negativ[oa]|eccentric[oa]|esplosiv[oa]|parzial[ei]|stretching|grip|pause|slow|seated|standing|strict|wide|narrow|close|neutral|supin[oa]|pron[oa]|neutr[oa])/i;

const EQUIPMENT_SHORT_REGEX =
  /^(?:(?:ai|al|alla|agli|alle|con|su|a)\s+)?(?:manubri[o]?|cavi|cavo|bilanciere|macchina|machine|multipower|smith(?:\s+machine)?|kettlebell|kb|elastico|elastici|band|banda|cable|cables|dumbbell[s]?|db|barbell|bb|ez(?:\s+bar)?|corda|rope|asta|bar|sbarra|barra|panca|trx|anelli|rings|corpo\s+libero|bodyweight|bw|leg\s+press|hack|pressa|piastra|plate|disco|disco\s+olimpico)$/i;

const TRAILING_EQUIPMENT_REGEX =
  /^(.*?\S)\s+((?:ai|al|alla|agli|alle|con|su|a)\s+)?(manubri[o]?|cavi|cavo|bilanciere|macchina|machine|multipower|smith(?:\s+machine)?|kettlebell|kb|elastico|elastici|band|banda|cable|cables|dumbbell[s]?|db|barbell|bb|ez(?:\s+bar)?|corda|rope|asta|bar|sbarra|barra|trx|anelli|rings|corpo\s+libero|bodyweight|bw|piastra|plate|disco)$/i;

const MODIFIER_SHORTHAND_GROUPS: ReadonlyArray<readonly string[]> = [
  ['piana', 'inclinata', 'declinata'],
  ['avanti', 'dietro'],
  ['larga', 'stretta', 'media', 'neutra', 'supina', 'prona'],
  ['corda', 'asta', 'sbarra', 'barra', 'triangolo'],
  ['seduto', 'seduta', 'in piedi', 'sdraiato', 'sdraiata'],
  ['unilaterale', 'bilaterale'],
];

const INLINE_SETS_REPS_TRAILING_REGEX =
  /\s+\d+\s*[x×]\s*\d+(?:\s*[-–/]\s*\d+)?(?:\s+\d+\s*(?:s|sec|secondi|min|m|'))?\s*$/i;

/**
 * Normalizes a selected variant name relative to the primary exercise name.
 * Returns null if empty or case-insensitively equal to primaryName.
 */
export function normalizeVariantName(
  primaryName: string,
  selectedVariant: string | null | undefined
): string | null {
  const cleaned = (selectedVariant ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return null;
  }
  const normalizedPrimary = primaryName.trim().replace(/\s+/g, ' ').toLowerCase();
  if (cleaned.toLowerCase() === normalizedPrimary) {
    return null;
  }
  return cleaned;
}

/**
 * Builds a stable map/grouping key for an (exerciseId, variantName) pair.
 */
export function buildVariantKey(
  exerciseId: string,
  variantName: string | null | undefined
): string {
  const cleaned = (variantName ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  return cleaned ? `${exerciseId}::${cleaned}` : exerciseId;
}

/**
 * Returns trimmed, case-insensitively deduplicated variants excluding primaryName.
 */
export function getExerciseVariants(
  primaryName: string,
  rawVariants?: readonly string[] | null
): string[] {
  if (!rawVariants || rawVariants.length === 0) {
    return [];
  }
  const seen = new Set<string>([
    primaryName.trim().replace(/\s+/g, ' ').toLowerCase(),
  ]);
  const result: string[] = [];
  for (const raw of rawVariants) {
    const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

/**
 * Splits an exercise label into a primary name and alternative variants.
 * Supports:
 * - Parenthetical lists: "Alzate laterali (cavi / manubri / macchina)"
 * - Explicit delimiters: `/`, `|`, `;`, `oppure`, `in alternativa`, `o`, `or`, ` + `, spaced ` - ` / ` – ` / ` — `
 * - Commas when each segment looks like an alternative (not a technical cue like "fermo 1s")
 * - Short equipment shorthands: "Alzate laterali ai cavi / ai manubri" -> expands base name
 * Does NOT split hyphenated words such as "Pull-up", "T-Bar Row", or "Push-down".
 */
export function parseExerciseVariants(rawName: string): ParsedExerciseVariants {
  const newlineNormalized = rawName
    .replace(/\r?\n+/g, ' / ')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!newlineNormalized) {
    return { primaryName: '', variants: [] };
  }
  const trimmed = newlineNormalized;

  // 1. Check parenthetical list of alternatives, e.g. "Alzate laterali (cavi / manubri / macchina)"
  const parenMatch = /^(.+?)\s*\(([^()]+)\)\s*$/.exec(trimmed);
  if (parenMatch) {
    const base = parenMatch[1].trim();
    const inner = parenMatch[2].trim();
    const innerParts = splitByDelimiters(inner, true);
    if (base.length >= 2 && innerParts.length >= 2) {
      const expanded = innerParts.map((part) => `${base} (${part})`);
      const [primaryName, ...rest] = deduplicateNames(expanded);
      return {
        primaryName: primaryName ?? trimmed,
        variants: rest,
      };
    }
  }

  // 2. Split top-level alternatives by explicit non-comma delimiters first
  let parts = splitByDelimiters(trimmed, false);

  // 3. If not split yet, try comma-splitting with technical-modifier guard
  if (parts.length < 2 && trimmed.includes(',')) {
    const commaParts = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (
      commaParts.length >= 2 &&
      commaParts.every((p) => p.length >= 3) &&
      !commaParts.slice(1).some((p) => TECHNICAL_MODIFIER_PREFIX.test(p))
    ) {
      parts = commaParts;
    }
  }

  if (parts.length < 2) {
    return { primaryName: trimmed, variants: [] };
  }

  // 4. Expand short equipment & modifier shorthands on the shared base name
  const cleanedParts = parts.map((p) =>
    p.replace(INLINE_SETS_REPS_TRAILING_REGEX, '').trim()
  );
  const expanded = expandEquipmentShorthand(
    cleanedParts.filter((p) => p.length > 0)
  );
  const unique = deduplicateNames(expanded);
  const [primaryName, ...variants] = unique;
  return {
    primaryName: primaryName ?? trimmed,
    variants,
  };
}

/**
 * Finds exercises in existing workouts whose stored `name` still contains
 * inline alternative variants separated by `/`, `oppure`, etc. (Issue #16).
 */
export function detectLegacyUnparsedVariants(
  workouts: readonly WorkoutWithExercises[]
): LegacyVariantMigrationCandidate[] {
  const candidates: LegacyVariantMigrationCandidate[] = [];
  for (const workout of workouts) {
    for (const ex of workout.exercises) {
      const parsed = parseExerciseVariants(ex.name);
      if (parsed.variants.length > 0) {
        const mergedVariants = getExerciseVariants(parsed.primaryName, [
          ...parsed.variants,
          ...(ex.variants ?? []),
        ]);
        if (mergedVariants.length > 0) {
          candidates.push({
            workoutId: workout.id,
            workoutName: workout.name,
            exerciseId: ex.id,
            originalName: ex.name,
            primaryName: parsed.primaryName,
            variants: mergedVariants,
          });
        }
      }
    }
  }
  return candidates;
}

function splitByDelimiters(input: string, allowComma: boolean): string[] {
  // Split on: `/`, `\`, `|`, `;`, `\s+(oppure|in alternativa|alt\.?|vel|o|or)\s+`, `\s+\+\s+`, `\s+[-–—]\s+`
  // Only split outside parentheses.
  const regex = allowComma
    ? /(?:\s*(?:\/|\\|\||;|,)\s*|\s+(?:oppure|in alternativa|alt\.?|vel|o|or)\s+|\s+\+\s+|\s+[-–—]\s+)/gi
    : /(?:\s*(?:\/|\\|\||;)\s*|\s+(?:oppure|in alternativa|alt\.?|vel|o|or)\s+|\s+\+\s+|\s+[-–—]\s+)/gi;

  const segments: string[] = [];
  let depth = 0;
  let lastIndex = 0;

  // Walk characters to skip inside parentheses, then match delimiters only at depth 0
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === '(') {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }
    if (depth === 0) {
      regex.lastIndex = i;
      const m = regex.exec(input);
      if (m && m.index === i) {
        const piece = input.slice(lastIndex, i).trim();
        if (piece) {
          segments.push(piece);
        }
        lastIndex = i + m[0].length;
        i = lastIndex;
        continue;
      }
    }
    i += 1;
  }

  const tail = input.slice(lastIndex).trim();
  if (tail) {
    segments.push(tail);
  }

  // Avoid splitting purely short fragments like "A / B" when first part is 1 char
  if (segments.length >= 2 && segments.some((s) => s.length < 2)) {
    return [input];
  }

  return segments;
}

function expandEquipmentShorthand(parts: string[]): string[] {
  if (parts.length < 2) {
    return parts;
  }

  const first = parts[0];

  // Check modifier/angle shorthands (e.g. "Panca piana / inclinata", "Lat machine presa larga / stretta")
  for (const group of MODIFIER_SHORTHAND_GROUPS) {
    const pattern = new RegExp(`^(.*?\\S)\\s+(${group.join('|')})$`, 'i');
    const firstModMatch = pattern.exec(first);
    if (!firstModMatch) {
      continue;
    }
    const base = firstModMatch[1].trim();
    if (base.length < 3) {
      continue;
    }
    const modRegex = new RegExp(`^(?:${group.join('|')})$`, 'i');
    const expandedMods: string[] = [first];
    let anyExpanded = false;
    for (let idx = 1; idx < parts.length; idx += 1) {
      const candidate = parts[idx].trim();
      if (modRegex.test(candidate)) {
        expandedMods.push(`${base} ${candidate}`.replace(/\s+/g, ' ').trim());
        anyExpanded = true;
      } else {
        expandedMods.push(candidate);
      }
    }
    if (anyExpanded) {
      return expandedMods;
    }
  }

  const trailingMatch = TRAILING_EQUIPMENT_REGEX.exec(first);
  if (!trailingMatch) {
    return parts;
  }

  const base = trailingMatch[1].trim();
  const baseWords = base.split(/\s+/).filter(Boolean);
  if (baseWords.length < 2) {
    // e.g. "Alzate cavi" has base "Alzate" (1 word) -> still expand if trailing is equipment
    if (base.length < 3) {
      return parts;
    }
  }

  const firstEquipWithPrep = `${trailingMatch[2] ?? ''}${trailingMatch[3]}`.trim();
  if (!EQUIPMENT_SHORT_REGEX.test(firstEquipWithPrep)) {
    return parts;
  }

  const result: string[] = [first];
  for (let idx = 1; idx < parts.length; idx += 1) {
    const candidate = parts[idx].trim();
    if (EQUIPMENT_SHORT_REGEX.test(candidate)) {
      result.push(`${base} ${candidate}`.replace(/\s+/g, ' ').trim());
    } else {
      result.push(candidate);
    }
  }
  return result;
}

function deduplicateNames(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const cleaned = name.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}
