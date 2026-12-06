// Supabase Edge Function: has Gemini design one day's Word Blitz rack and stores it in word_blitz_daily.
//
// Secrets: GEMINI_API_KEY, GEMINI_MODEL (optional), CRON_SECRET — the same ones generate-trivia uses.
//
// Deploy:  supabase functions deploy generate-word-blitz --no-verify-jwt
// Run now: curl -X POST "$SUPABASE_URL/functions/v1/generate-word-blitz" -H "x-cron-secret: $CRON_SECRET"
// Options (JSON body): { "day": "2026-12-07", "force": true }

import { createClient } from 'npm:@supabase/supabase-js@2'

const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash'
const TIME_ZONE = 'Africa/Lagos'
const dateIn = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date)

const schema = {
  type: 'object',
  properties: {
    theme: { type: 'string' },
    seedWord: { type: 'string' },
    extraLetters: { type: 'string' },
    themeWords: { type: 'array', items: { type: 'string' } },
  },
  required: ['theme', 'seedWord', 'extraLetters', 'themeWords'],
}

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

async function ask(prompt: string): Promise<{ theme: string; seedWord: string; extraLetters: string; themeWords: string[] }> {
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
  let lastProblem = ''
  for (let attempt = 1; attempt <= 4; attempt++) {
    const out = await ask(`You design the daily rack for a word game for friends. Players get 9 letter tiles and make as many English words of 3+ letters as they can.

Quiz date: ${day}.

Pick:
- "theme": a fun, specific two to four word theme for the day (like "Kitchen and cooking", "Lagos street life", "Outer space", "Football match day", "Rainy season"). Nigerian themes are welcome now and then.
- "seedWord": one common everyday English word with exactly 7 or 8 letters, lowercase, no proper nouns, no plurals ending in s, fitting the theme if possible.
- "extraLetters": enough more lowercase letters so the rack totals 9 tiles. Choose them so the rack has several vowels and is easy to play (include at least one extra vowel when the seed word has fewer than 3 vowels).
- "themeWords": 6 to 10 common lowercase English words (3 to 9 letters) related to the theme that can be spelled using ONLY the 9 tiles (each tile used at most once). Double check each one letter by letter.
${lastProblem ? `\nYour previous answer had a problem: ${lastProblem}. Fix it.\n` : ''}${avoid.length ? `\nDo not reuse these recent themes or words:\n${avoid.map((a) => `- ${a}`).join('\n')}` : ''}`)

    const seedWord = out.seedWord.trim().toLowerCase()
    const extra = out.extraLetters.trim().toLowerCase()
    const letters = seedWord + extra
    if (!/^[a-z]{7,8}$/.test(seedWord)) {
      lastProblem = 'seedWord must be 7 or 8 lowercase letters'
      continue
    }
    if (!/^[a-z]{9}$/.test(letters)) {
      lastProblem = `seedWord + extraLetters must be exactly 9 letters, got ${letters.length}`
      continue
    }
    const themeWords = [...new Set(out.themeWords.map((w) => w.trim().toLowerCase()))].filter(
      (w) => /^[a-z]{3,9}$/.test(w) && canMake(w, letters),
    )
    if (themeWords.length < 4) {
      lastProblem = 'fewer than 4 themeWords can be spelled from the 9 tiles'
      continue
    }
    const theme = out.theme.trim().slice(0, 40)
    const { error } = await supabase
      .from('word_blitz_daily')
      .upsert({ day, letters, seed_word: seedWord, theme, theme_words: themeWords }, { onConflict: 'day' })
    if (error) throw error
    return Response.json({ day, model: MODEL, theme, seedWord, letters, themeWords })
  }
  return Response.json({ day, error: lastProblem }, { status: 502 })
})
