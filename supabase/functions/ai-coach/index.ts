import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface AiCoachRequestBody {
  lang?: 'it' | 'en';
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
}

const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-flash-latest',
] as const;

type GeminiCallResult =
  | { ok: true; text: string }
  | { ok: false; reason: string };

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'GEMINI_API_KEY is not configured on server.' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }

  let body: AiCoachRequestBody = {};
  try {
    body = (await req.json()) as AiCoachRequestBody;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const lang = body.lang === 'en' ? 'en' : 'it';
  const prompt = buildTacticalPrompt(body, lang);
  const errors: string[] = [];

  for (const model of GEMINI_MODELS) {
    const result = await callGeminiModel(model, apiKey, prompt);
    if (result.ok) {
      return new Response(JSON.stringify({ briefing: result.text }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    errors.push(result.reason);
  }

  return new Response(
    JSON.stringify({
      error: 'All Gemini models failed to generate briefing.',
      details: errors,
    }),
    {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    }
  );
});

async function callGeminiModel(
  model: string,
  apiKey: string,
  prompt: string
): Promise<GeminiCallResult> {
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const generationConfig: Record<string, unknown> = {
      temperature: 0.4,
      maxOutputTokens: 512,
    };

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

  return [
    'You are Aegis Arcade Tactical Coach, a concise cyber-arcade strength & hypertrophy coach.',
    `Write in ${lang === 'en' ? 'English' : 'Italian'}. Max 3 crisp sentences, tactical terminal tone, no markdown bullets or hashtags.`,
    `7d volume: ${vt.current7dVolumeKg ?? 0}kg (delta vs prev week: ${vt.deltaPercent ?? 'n/a'}%), avg session: ${vt.avgSessionVolumeKg ?? 0}kg.`,
    `Recent sessions: total=${summary.totalSessions ?? 0}, last7d=${summary.sessionsLast7Days ?? 0}, lastWorkout=${summary.lastWorkoutName ?? 'none'} (${summary.lastSessionVolumeKg ?? 0}kg).`,
    `Top muscles: ${muscles || 'none'}.`,
    `Double progression targets ready: ${targets || 'none'}.`,
    `Stalled exercises: ${stalls || 'none'}.`,
  ].join('\n');
}
