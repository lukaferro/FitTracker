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

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'] as const;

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

  for (const model of GEMINI_MODELS) {
    const text = await callGeminiModel(model, apiKey, prompt);
    if (text) {
      return new Response(JSON.stringify({ briefing: text }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  return new Response(
    JSON.stringify({ error: 'All Gemini models failed to generate briefing.' }),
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
): Promise<string | null> {
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 280,
        },
      }),
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text =
      payload.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join(' ')
        .trim() ?? '';

    return text.length > 0 ? text : null;
  } catch {
    return null;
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
