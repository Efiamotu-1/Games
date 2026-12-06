// Supabase Edge Function: has Gemini design one day's Word Blitz rack and stores it in word_blitz_daily.
//
// Secrets: GEMINI_API_KEY, GEMINI_MODEL (optional), CRON_SECRET — the same ones generate-trivia uses.
//
// Deploy:  supabase functions deploy generate-word-blitz --no-verify-jwt
// Run now: curl -X POST "$SUPABASE_URL/functions/v1/generate-word-blitz" -H "x-cron-secret: $CRON_SECRET"
// Options (JSON body): { "day": "2026-12-07", "force": true }

import { createClient } from 'npm:@supabase/supabase-js@2'
import { SEED_WORDS } from '../_shared/blitzSeedWords.ts'

const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash'
const TIME_ZONE = 'Africa/Lagos'
const dateIn = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date)

const pickSchema = {
  type: 'object',
  properties: { theme: { type: 'string' }, candidates: { type: 'array', items: { type: 'string' } } },
  required: ['theme', 'candidates'],
}
const themeWordsSchema = {
  type: 'object',
  properties: { themeWords: { type: 'array', items: { type: 'string' } } },
  required: ['themeWords'],
}

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

async function ask<T>(prompt: string, schema: object): Promise<T> {
  const request = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: 2000 },
      }),
    })
  let res = await request()
  for (let attempt = 1; attempt <= 4 && [429, 500, 503].includes(res.status); attempt++) {
    await new Promise((r) => setTimeout(r, attempt * 4000))
    res = await request()
  }
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = await res.json()
  const text = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
  if (!text) throw new Error('No text in response')
  return JSON.parse(text)
}

function counts(word: string): Map<string, number> {
  const map = new Map<string, number>()
  for (const ch of word) map.set(ch, (map.get(ch) ?? 0) + 1)
  return map
}

function canMake(word: string, letters: string): boolean {
  const have = counts(letters)
  for (const ch of word) {
    const left = have.get(ch) ?? 0
    if (left === 0) return false
    have.set(ch, left - 1)
  }
  return true
}

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    return new Response('Unauthorized', { status: 401 })
  }
  const body = await req.json().catch(() => ({}))
  // The nightly job prepares tomorrow's rack; a manual run in the daytime prepares today's.
  const day: string = typeof body.day === 'string' ? body.day : dateIn(new Date(Date.now() + 3 * 60 * 60 * 1000))
  const force = body.force === true

  if (!force) {
    const { data } = await supabase.from('word_blitz_daily').select('day').eq('day', day).maybeSingle()
    if (data) return Response.json({ day, skipped: 'already generated' })
  }

  const { data: recent } = await supabase
    .from('word_blitz_daily')
    .select('theme, seed_word')
    .order('day', { ascending: false })
    .limit(30)
  const avoid = (recent ?? []).map((r) => `${r.theme} (${r.seed_word})`)

  // Try a few times: the model has to spell and count letters, which it sometimes gets wrong.
  // The model proposes; this code does the counting, because models miscount letters.
  const picked = await ask<{ theme: string; candidates: string[] }>(
    `You design the daily rack for a word game for friends. Quiz date: ${day}.

Give:
- "theme": a fun, specific two to four word theme for the day (like "Kitchen and cooking", "Lagos street life", "Outer space", "Football match day", "Rainy season"). Nigerian themes are welcome now and then.
- "candidates": 40 very common everyday English words, lowercase, 7 or 8 letters long, no proper nouns, related to the theme where you can. They will be used as the long word hidden in a letter rack, so players must instantly recognise them.
${avoid.length ? `\nDo not reuse these recent themes or words:\n${avoid.map((a) => `- ${a}`).join('\n')}` : ''}`,
    pickSchema,
  )
  const recentWords = new Set((recent ?? []).map((r) => r.seed_word as string))
  // Only words from the common-word list are allowed, so players never see an obscure word as the hidden one.
  const common = new Set(SEED_WORDS)
  const candidates = [...new Set(picked.candidates.map((w) => w.trim().toLowerCase()))].filter(
    (w) => common.has(w) && !recentWords.has(w),
  )
  const fresh = SEED_WORDS.filter((w) => !recentWords.has(w))
  const seedWord = candidates[0] ?? fresh[Math.floor(Math.random() * fresh.length)]

  // Pad to 9 tiles, making sure the rack isn't short of vowels.
  const vowels = 'aeiou'
  const letters = seedWord.split('')
  const consonants = 'bcdfghjklmnprstwy'
  while (letters.length < 9) {
    const vowelCount = letters.filter((c) => vowels.includes(c)).length
    const pool = vowelCount < 3 || Math.random() < 0.4 ? 'aeeiou' : consonants
    letters.push(pool[Math.floor(Math.random() * pool.length)])
  }
  const rack = letters.join('')

  // Second step: theme words, checked here against the finished rack.
  let themeWords: string[] = []
  try {
    const out = await ask<{ themeWords: string[] }>(
      `A word game rack has these 9 letter tiles: ${rack.split('').join(' ')}. The day's theme is "${picked.theme}".
List 12 common lowercase English words (3 to 9 letters) related to the theme that can be spelled using ONLY these tiles, each tile used at most once. Spell-check each one against the tiles letter by letter.`,
      themeWordsSchema,
    )
    themeWords = [...new Set(out.themeWords.map((w) => w.trim().toLowerCase()))].filter((w) => /^[a-z]{3,9}$/.test(w) && canMake(w, rack)).slice(0, 10)
  } catch {
    // Theme words are a bonus; the rack is still good without them.
  }

  const theme = picked.theme.trim().slice(0, 40)
  const { error } = await supabase
    .from('word_blitz_daily')
    .upsert({ day, letters: rack, seed_word: seedWord, theme, theme_words: themeWords }, { onConflict: 'day' })
  if (error) throw error
  return Response.json({ day, model: MODEL, theme, seedWord, letters: rack, themeWords })
})
