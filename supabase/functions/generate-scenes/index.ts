// Supabase Edge Function: has Gemini write one day's scenes for Phantom Witness and stores them in phantom_scenes.
//
// A scene is the setting and story of one round. The model only chooses from kinds the game can draw (see
// _shared/sceneSpec.ts) and writes short text and colours around them. Everything it returns is checked and
// repaired by parseScene before it is stored, so a bad answer can never put anything unsafe or undrawable in the game.
//
// Secrets it needs (the same ones generate-trivia uses):
//   GEMINI_API_KEY      a key from aistudio.google.com/api-keys
//   GEMINI_MODEL        optional; defaults to gemini-2.5-flash
//   CRON_SECRET         any long random string; callers must send it in the x-cron-secret header
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to Edge Functions automatically.
//
// Deploy:  supabase functions deploy generate-scenes --no-verify-jwt
// Run now: curl -X POST "$SUPABASE_URL/functions/v1/generate-scenes" -H "x-cron-secret: $CRON_SECRET"
// Options (JSON body): { "day": "2026-12-03", "setting": "dock", "count": 6, "force": true }

import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  CARGO_KINDS,
  DISPLAY_KINDS,
  SETTINGS,
  SIGNAL_KINDS,
  SIGNAL_VERBS,
  VEHICLES_FOR,
  parseScene,
  type Setting,
} from '../_shared/sceneSpec.ts'

const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash'
// The day starts at midnight in this time zone (Lagos has no daylight saving). Keep in sync with generate-trivia.
const TIME_ZONE = 'Africa/Lagos'
const dateIn = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date) // YYYY-MM-DD
const PER_SETTING = 6

const sceneSchema = {
  type: 'object',
  properties: {
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          setting: { type: 'string', enum: SETTINGS },
          title: { type: 'string' },
          blurb: { type: 'string' },
          detective: { type: 'string' },
          palette: {
            type: 'object',
            properties: {
              key: { type: 'string' },
              accent: { type: 'string' },
              haze: { type: 'number' },
              sky: { type: 'string' },
              ambient: { type: 'number' },
            },
            required: ['key', 'accent', 'haze', 'sky', 'ambient'],
          },
          vehicle: {
            type: 'object',
            properties: { kind: { type: 'string', enum: ['truck', 'van', 'tram'] }, noun: { type: 'string' } },
            required: ['kind', 'noun'],
          },
          cargo: {
            type: 'object',
            properties: { kind: { type: 'string', enum: CARGO_KINDS }, noun: { type: 'string' }, plural: { type: 'string' } },
            required: ['kind', 'noun', 'plural'],
          },
          display: {
            type: 'object',
            properties: { kind: { type: 'string', enum: DISPLAY_KINDS }, noun: { type: 'string' }, idle: { type: 'string' } },
            required: ['kind', 'noun', 'idle'],
          },
          signal: {
            type: 'object',
            properties: { kind: { type: 'string', enum: SIGNAL_KINDS }, noun: { type: 'string' }, verb: { type: 'string', enum: [...SIGNAL_VERBS] } },
            required: ['kind', 'noun', 'verb'],
          },
        },
        required: ['setting', 'title', 'blurb', 'detective', 'palette', 'vehicle', 'cargo', 'display', 'signal'],
      },
    },
  },
  required: ['scenes'],
}

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

/** Gemini's schema dialect is a subset of JSON Schema, so drop keywords it may reject. */
function simplify(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(simplify)
  if (schema && typeof schema === 'object') {
    return Object.fromEntries(
      Object.entries(schema)
        .filter(([k]) => k !== 'additionalProperties')
        .map(([k, v]) => [k, simplify(v)]),
    )
  }
  return schema
}

async function askJson<T>(prompt: string, schema: object): Promise<T> {
  const request = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        // A high temperature on purpose: the whole point is scenes players haven't seen.
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: simplify(schema), maxOutputTokens: 12000, temperature: 1.1 },
      }),
    })
  // Gemini is sometimes briefly overloaded (503) or rate limited (429): retry with growing waits.
  let res = await request()
  for (let attempt = 1; attempt <= 5 && (res.status === 503 || res.status === 429 || res.status === 500); attempt++) {
    await new Promise((r) => setTimeout(r, attempt * 4000))
    res = await request()
  }
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = await res.json()
  const candidate = data.candidates?.[0]
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') throw new Error(`Model stopped early: ${candidate.finishReason}`)
  const text = candidate?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
  if (!text) throw new Error('No text in response')
  return JSON.parse(text) as T
}

function prompt(setting: Setting, count: number, avoid: string[]): string {
  const vehicles = VEHICLES_FOR[setting].join(' or ')
  return `You are writing scene settings for a party game called Phantom Witness. Players watch a seven-second incident through a police bodycam, then are asked questions about it. A scene is the place and story around one incident. Write ${count} different scenes, all with setting "${setting}".

What happens in every incident is fixed by the game: a vehicle drives across the scene flashing its headlights, a few things drop to the ground, a signal sounds, and a three-digit code flashes up on a display. You only decide where it happens and what these things are called and look like.

For each scene:
- title: a specific, evocative place name, under 40 characters (for example "Pier 9, Harbor Row"). Invented places only. No real people, brands, or real street addresses.
- blurb: one or two sentences setting the mood and hinting at what is going on, under 200 characters.
- detective: one sentence the detective says to open the questioning, under 130 characters.
- palette.key: the colour of the main light as a hex code (#rrggbb). palette.accent: the colour of glowing signs. Pick colours that suit the place and the time of day.
- palette.sky: the colour of the sky and fog, as a hex code, which sets the time of day. Near-black like #070b14 for midnight, a dark blue-violet like #2a2540 for dusk, a muted grey-blue like #7d8a99 for overcast or dawn. Use a mix across the scenes, not all midnight.
- palette.ambient: how bright the general light is, from 0.8 to 3.5. Use about 1.5 for midnight, 2.4 for dusk, 3 for overcast.
- palette.haze: fog density from 0.03 (clear) to 0.075 (thick).
- vehicle.kind: ${vehicles}. vehicle.noun: a short lowercase name for it that completes "What color was the ___?", such as "delivery van" or "night tram". At most 24 letters.
- cargo.kind: one of ${CARGO_KINDS.join(', ')}. cargo.noun and cargo.plural: short lowercase names for what drops, for example "fish crate" and "fish crates".
- display.kind: one of ${DISPLAY_KINDS.join(', ')} (vending is a vending machine, board is an LED board). display.noun: what to call it, such as "departure board". display.idle: what it shows when no code is up, in capital letters, at most 10 characters, for example "DELAYED".
- signal.kind: one of ${SIGNAL_KINDS.join(', ')}. signal.noun: what to call it, such as "warning bell". signal.verb: one of ${SIGNAL_VERBS.join(', ')}, the sound it makes.

Rules:
- Family-friendly. Mysterious or tense is good. No violence, injury, weapons, drugs, or anything gruesome.
- Make the scenes very different from one another: different places, times of day, moods, and names for things.
- Nouns are plain lowercase words with no numbers or punctuation.
${avoid.length > 0 ? `- Do not reuse these recent places or anything close to them:\n${avoid.map((t) => `  * ${t}`).join('\n')}` : ''}`
}

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    return new Response('Unauthorized', { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  // Default: the date it will be in 3 hours, so a nightly run prepares tomorrow's set and a daytime run prepares today's.
  const day: string = typeof body.day === 'string' ? body.day : dateIn(new Date(Date.now() + 3 * 60 * 60 * 1000))
  const count = Math.min(10, Math.max(1, Number(body.count) || PER_SETTING))
  const force = body.force === true
  const wanted: Setting[] = typeof body.setting === 'string' ? [body.setting as Setting] : [...SETTINGS]
  const settings = SETTINGS.filter((s) => wanted.includes(s))
  if (settings.length === 0) return Response.json({ error: 'Unknown setting', allowed: SETTINGS }, { status: 400 })

  const { data: recent } = await supabase.from('phantom_scenes').select('spec').order('created_at', { ascending: false }).limit(120)
  const recentTitles = (recent ?? []).map((r) => (r.spec as { title?: string; setting?: string })).filter((s) => s.title)

  const results = await Promise.allSettled(
    settings.map(async (setting) => {
      if (!force) {
        // One run per setting per day: skip if today's set for it is already there.
        const { data: existing } = await supabase.from('phantom_scenes').select('spec').eq('day', day)
        if ((existing ?? []).some((r) => (r.spec as { setting?: string }).setting === setting)) return { setting, skipped: 'already generated' }
      }
      const avoid = recentTitles.filter((s) => s.setting === setting).map((s) => s.title as string).slice(0, 30)
      const { scenes } = await askJson<{ scenes: unknown[] }>(prompt(setting, count, avoid), sceneSchema)

      // Every scene is checked and repaired here, and anything unusable is dropped. Titles must be new.
      const seen = new Set(recentTitles.map((s) => s.title!.toLowerCase()))
      const rows = []
      for (const raw of scenes ?? []) {
        const scene = parseScene(raw, 'pending')
        if (!scene || scene.setting !== setting || seen.has(scene.title.toLowerCase())) continue
        seen.add(scene.title.toLowerCase())
        const { id: _id, ...spec } = scene
        rows.push({ day, spec })
      }
      if (rows.length > 0) {
        const { error } = await supabase.from('phantom_scenes').insert(rows)
        if (error) throw error
      }
      return { setting, asked: scenes?.length ?? 0, saved: rows.length }
    }),
  )

  const summary = results.map((r, i) => (r.status === 'fulfilled' ? r.value : { setting: settings[i], error: String(r.reason) }))
  return Response.json({ day, model: MODEL, summary })
})
