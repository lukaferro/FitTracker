import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface AiCoachRequestBody {
  action?: 'tactical_briefing' | 'parse_workout';
  lang?: 'it' | 'en';
  rawText?: string;
  fileName?: string;
  volumeTrend?: {
    current7dVolumeKg?: number;
    previous7dVolumeKg?: number;
    deltaPercent?: number | null;
    avgSessionVolumeKg?: number;
    topMuscleGroups?: Array<{ muscleGroup: string; workingSets: number }>;
  };
  doubleProgressionTargets?: Array<{
    exerciseName: string;
    currentWeightKg: number;
    nextWeightKg: number;
    suggestedIncrementKg: number;
    targetSets: number;
    targetReps: string;
  }>;
  stalledExercises?: Array<{
    exerciseName: string;
    plateauWeightKg: number;
    sessionsWithoutProgress: number;
  }>;
  recentSessionSummary?: {
    totalSessions?: number;
    sessionsLast7Days?: number;
    lastWorkoutName?: string | null;
    lastSessionVolumeKg?: number | null;
  };
  gymContext?: {
    gymName?: string;
    todayWeekday?: number;
    crowdLevel?: 'low' | 'medium' | 'high';
    busyEquipmentNotes?: string;
    dayRecommendation?: {
      recommendedWorkoutName?: string;
      baseRotationWorkoutName?: string;
      isReorderSuggested?: boolean;
      reasonsIt?: string[];
      reasonsEn?: string[];
    } | null;
    exerciseReorderInsights?: Array<{
      exerciseName: string;
      planOrder: number;
      avgActualOrder: number;
      timesMoved: number;
    }>;
  };
}

interface ParsedWorkoutExerciseOutput {
  name: string;
  sets: number;
  reps: string;
  restSeconds?: number;
  notes?: string;
  variants?: string[];
}

interface ParsedWorkoutOutput {
  title: string;
  category: string;
  exercises: ParsedWorkoutExerciseOutput[];
}

const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-flash-latest',
] as const;

type GeminiCallResult =
  | { ok: true; text: string }
  | { ok: false; reason: string };

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      { error: 'Supabase auth environment is not configured on server.' },
      500
    );
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!apiKey) {
    return jsonResponse(
      { error: 'GEMINI_API_KEY is not configured on server.' },
      500
    );
  }

  let body: AiCoachRequestBody = {};
  try {
    body = (await req.json()) as AiCoachRequestBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const lang = body.lang === 'en' ? 'en' : 'it';

  if (body.action === 'parse_workout') {
    return handleParseWorkout(body, apiKey, lang);
  }

  const prompt = buildTacticalPrompt(body, lang);
  const errors: string[] = [];

  for (const model of GEMINI_MODELS) {
    const result = await callGeminiModel(model, apiKey, prompt, {
      temperature: 0.4,
      maxOutputTokens: 512,
    });
    if (result.ok) {
      return jsonResponse({ briefing: result.text }, 200);
    }
    errors.push(result.reason);
  }

  return jsonResponse(
    {
      error: 'All Gemini models failed to generate briefing.',
      details: errors,
    },
    502
  );
});

async function handleParseWorkout(
  body: AiCoachRequestBody,
  apiKey: string,
  lang: 'it' | 'en'
): Promise<Response> {
  const rawText = (body.rawText ?? '').trim();
  if (!rawText) {
    return jsonResponse({ error: 'rawText is required.' }, 400);
  }

  const prompt = buildWorkoutParserPrompt(rawText, body.fileName, lang);
  const errors: string[] = [];

  for (const model of GEMINI_MODELS) {
    const result = await callGeminiModel(model, apiKey, prompt, {
      temperature: 0.1,
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
    });

    if (!result.ok) {
      errors.push(result.reason);
      continue;
    }

    const workouts = parseWorkoutsJson(result.text);
    if (workouts.length > 0) {
      return jsonResponse({ workouts }, 200);
    }
    errors.push(`${model}: returned empty or invalid workouts JSON`);
  }

  return jsonResponse(
    {
      error: 'All Gemini models failed to parse workout text.',
      details: errors,
    },
    502
  );
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  prompt: string,
  generationConfig: Record<string, unknown>
): Promise<GeminiCallResult> {
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig,
      }),
    });

    if (!response.ok) {
      let errMsg = response.statusText || 'request failed';
      try {
        const errPayload = (await response.json()) as {
          error?: { message?: string; status?: string };
        };
        const status = errPayload.error?.status;
        const message = errPayload.error?.message;
        if (status || message) {
          errMsg = [status, message].filter(Boolean).join(': ');
        }
      } catch {
        // Ignore JSON parse errors on error bodies
      }
      return {
        ok: false,
        reason: `${model}: HTTP ${response.status} ${errMsg}`.trim(),
      };
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text =
      payload.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join(' ')
        .trim() ?? '';

    if (text.length > 0) {
      return { ok: true, text };
    }

    const finishReason = payload.candidates?.[0]?.finishReason ?? 'UNKNOWN';
    return {
      ok: false,
      reason: `${model}: empty text (finishReason=${finishReason})`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network error';
    return { ok: false, reason: `${model}: ${message}` };
  }
}

function buildTacticalPrompt(
  body: AiCoachRequestBody,
  lang: 'it' | 'en'
): string {
  const vt = body.volumeTrend ?? {};
  const targets = (body.doubleProgressionTargets ?? [])
    .slice(0, 4)
    .map(
      (t) =>
        `${t.exerciseName} (${t.targetSets}x${t.targetReps}): ${t.currentWeightKg}kg -> ${t.nextWeightKg}kg (+${t.suggestedIncrementKg}kg)`
    )
    .join('; ');

  const stalls = (body.stalledExercises ?? [])
    .slice(0, 3)
    .map(
      (s) =>
        `${s.exerciseName} stalled ${s.sessionsWithoutProgress}x at ${s.plateauWeightKg}kg`
    )
    .join('; ');

  const muscles = (vt.topMuscleGroups ?? [])
    .map((m) => `${m.muscleGroup}(${m.workingSets} sets)`)
    .join(', ');

  const summary = body.recentSessionSummary ?? {};
  const gymCtx = body.gymContext;
  const dayRec = gymCtx?.dayRecommendation;
  const reorderSummary = (gymCtx?.exerciseReorderInsights ?? [])
    .slice(0, 2)
    .map(
      (r) =>
        `${r.exerciseName} (plan #${r.planOrder} -> actual #${r.avgActualOrder}, ${r.timesMoved}x)`
    )
    .join('; ');

  const lines = [
    'You are Aegis Arcade Tactical Coach, a concise cyber-arcade strength & hypertrophy coach.',
    `Write in ${lang === 'en' ? 'English' : 'Italian'}. Max 3 crisp sentences, tactical terminal tone, no markdown bullets or hashtags.`,
    'Never instruct automatic plan changes; frame any day swap, deload, or reorder strictly as a suggestion awaiting user confirmation.',
    `7d volume: ${vt.current7dVolumeKg ?? 0}kg (delta vs prev week: ${vt.deltaPercent ?? 'n/a'}%), avg session: ${vt.avgSessionVolumeKg ?? 0}kg.`,
    `Recent sessions: total=${summary.totalSessions ?? 0}, last7d=${summary.sessionsLast7Days ?? 0}, lastWorkout=${summary.lastWorkoutName ?? 'none'} (${summary.lastSessionVolumeKg ?? 0}kg).`,
    `Top muscles: ${muscles || 'none'}.`,
    `Double progression targets ready: ${targets || 'none'}.`,
    `Stalled exercises: ${stalls || 'none'}.`,
  ];

  if (gymCtx) {
    lines.push(
      `Gym context: name=${gymCtx.gymName ?? 'FitActive'}, crowdToday=${gymCtx.crowdLevel ?? 'unknown'}, notes=${gymCtx.busyEquipmentNotes || 'none'}.`
    );
  }
  if (dayRec?.isReorderSuggested) {
    const reason =
      lang === 'en'
        ? dayRec.reasonsEn?.[0] ?? ''
        : dayRec.reasonsIt?.[0] ?? '';
    lines.push(
      `Suggested day swap: ${dayRec.recommendedWorkoutName ?? ''} instead of ${dayRec.baseRotationWorkoutName ?? ''} (${reason}).`
    );
  }
  if (reorderSummary) {
    lines.push(`Frequently reordered exercises in gym: ${reorderSummary}.`);
  }

  return lines.join('\n');
}

function buildWorkoutParserPrompt(
  rawText: string,
  fileName: string | undefined,
  lang: 'it' | 'en'
): string {
  const truncated = rawText.slice(0, 22000);
  return [
    'You are an expert strength-training program parser.',
    'Analyze the extracted workout text/tables (which may contain multiple sheets prefixed with === SHEET: ... ===, tab-separated Google Sheets/Excel tables, CSV, or multi-day splits like Upper, Lower, Full, Push/Pull/Legs, Giorno A/B/C).',
    'Split distinct workout days/splits into separate objects inside the "workouts" array.',
    'If an exercise lists alternative options separated by "/", ",", "oppure", "o", "or", "-", "+", ";", or newlines, put the primary option in "name" and all alternative options in "variants": ["..."]. Omit or leave "variants": [] when there are no alternatives.',
    'If the text only has one workout day, return a single object in "workouts".',
    `Respond ONLY with valid JSON (no markdown, no explanation) matching this exact schema (keep titles and notes concise, language=${lang}; use UPPER, LOWER, FULL_BODY for classic splits, or the specific concise focus name like BRACCIA, GAMBE, PUSH, PULL, SPALLE, PETTO, DORSO, CORE, CARDIO, OPZIONALE instead of generic CUSTOM):`,
    '{"workouts":[{"title":"string","category":"UPPER | LOWER | FULL_BODY | BRACCIA | GAMBE | PUSH | PULL | SPALLE | PETTO | DORSO | CORE | CARDIO | OPZIONALE","exercises":[{"name":"string","variants":["optional alternative"],"sets":4,"reps":"8-10","restSeconds":90,"notes":""}]}]}',
    `Source filename: ${fileName ?? 'pasted-text'}`,
    'Input text:',
    truncated,
  ].join('\n');
}

function parseWorkoutsJson(raw: string): ParsedWorkoutOutput[] {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return [];
  }

  const candidateList = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as { workouts?: unknown[] }).workouts)
      ? (parsed as { workouts: unknown[] }).workouts
      : [];

  const workouts: ParsedWorkoutOutput[] = [];
  for (const item of candidateList) {
    if (typeof item !== 'object' || item === null) {
      continue;
    }
    const obj = item as Record<string, unknown>;
    const rawExercises = Array.isArray(obj['exercises']) ? obj['exercises'] : [];
    const exercises: ParsedWorkoutExerciseOutput[] = [];

    for (const exItem of rawExercises) {
      if (typeof exItem !== 'object' || exItem === null) {
        continue;
      }
      const exObj = exItem as Record<string, unknown>;
      const name = typeof exObj['name'] === 'string' ? exObj['name'].trim() : '';
      if (!name) {
        continue;
      }
      const setsNum = Number(exObj['sets']);
      const sets =
        Number.isFinite(setsNum) && setsNum >= 1 && setsNum <= 20
          ? Math.round(setsNum)
          : 3;
      const repsRaw = exObj['reps'];
      const reps =
        typeof repsRaw === 'string' && repsRaw.trim()
          ? repsRaw.trim()
          : typeof repsRaw === 'number' && Number.isFinite(repsRaw)
            ? String(repsRaw)
            : '8-12';
      const restNum = Number(exObj['restSeconds']);
      const restSeconds =
        Number.isFinite(restNum) && restNum >= 15 && restNum <= 600
          ? Math.round(restNum)
          : 90;
      const notes =
        typeof exObj['notes'] === 'string' ? exObj['notes'].trim() : '';
      const rawVariants = Array.isArray(exObj['variants'])
        ? exObj['variants']
        : [];
      const seenVariants = new Set<string>([name.toLowerCase()]);
      const variants: string[] = [];
      for (const v of rawVariants) {
        if (typeof v !== 'string') {
          continue;
        }
        const cleanedVariant = v.trim().replace(/\s+/g, ' ');
        if (!cleanedVariant || seenVariants.has(cleanedVariant.toLowerCase())) {
          continue;
        }
        seenVariants.add(cleanedVariant.toLowerCase());
        variants.push(cleanedVariant);
      }

      exercises.push({
        name,
        sets,
        reps,
        restSeconds,
        ...(notes ? { notes } : {}),
        ...(variants.length > 0 ? { variants } : {}),
      });
    }

    if (exercises.length === 0) {
      continue;
    }

    const title =
      typeof obj['title'] === 'string' && obj['title'].trim()
        ? obj['title'].trim()
        : `Scheda ${workouts.length + 1}`;
    const category =
      typeof obj['category'] === 'string' && obj['category'].trim()
        ? obj['category'].trim().toUpperCase()
        : 'FULL_BODY';

    workouts.push({ title, category, exercises });
  }

  return workouts;
}
