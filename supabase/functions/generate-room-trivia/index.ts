// Supabase Edge Function: grows the bank of trivia used by multiplayer rooms (table room_questions).
//
// Why it differs from generate-trivia (which feeds Daily Trivia and is untouched):
//   - Every question is assigned a specific SUBTOPIC and a region or era, picked from the least-used ones, so the
//     bank spreads across a large map of topics instead of drifting to the same famous facts.
//   - Every question also names its SUBJECT (the specific thing it asks about). A subject is stored once per
//     category, so the same fact can't come back in other words.
//   - The model is told which subjects each subtopic already covers.
//
// Secrets: the same as generate-trivia (GEMINI_API_KEY, optional GEMINI_MODEL, CRON_SECRET).
// Deploy:  supabase functions deploy generate-room-trivia --no-verify-jwt
// Run now: curl -X POST "$SUPABASE_URL/functions/v1/generate-room-trivia" -H "x-cron-secret: $CRON_SECRET" \
//            -H "Content-Type: application/json" -d '{"category": "Science"}'
// Options (JSON body): { "category": "Science", "subtopics": 8 }   // omit category to do all (slow: prefer one per call)

import { createClient } from 'npm:@supabase/supabase-js@2'

const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash'

/** Keep the category names in sync with src/games/rapid-run/questions.ts. */
const SUBTOPICS: Record<string, string[]> = {
  Science: [
    'human anatomy', 'genetics and DNA', 'chemistry of everyday things', 'the periodic table', 'physics of motion and forces',
    'light, sound and waves', 'electricity and magnetism', 'astronomy and the solar system', 'stars, galaxies and cosmology',
    'earth science and geology', 'weather and climate', 'oceans and marine life', 'mammals', 'birds', 'insects and arachnids',
    'reptiles and amphibians', 'plants and fungi', 'microbiology and diseases', 'medicine and discoveries', 'famous scientists',
    'scientific instruments and units', 'nutrition and the body', 'ecology and conservation', 'space exploration',
    'prehistoric life and dinosaurs', 'materials and metals', 'energy and fuels',
  ],
  History: [
    'ancient Egypt', 'ancient Greece', 'the Roman Empire', 'medieval Europe', 'the Islamic Golden Age', 'African kingdoms and empires',
    'the Mongol Empire', 'imperial China', 'Japan through the ages', 'India through the ages', 'pre-Columbian Americas',
    'the Renaissance', 'the Age of Exploration', 'colonialism and independence movements', 'the American Revolution and early USA',
    'the French Revolution and Napoleon', 'the Industrial Revolution', 'World War I', 'World War II', 'the Cold War',
    'civil rights and social movements', 'famous battles', 'explorers and voyages', 'inventions that changed history',
    'revolutions and coups', 'historic treaties and documents', 'rulers, queens and kings', 'ancient Mesopotamia and Persia',
  ],
  Geography: [
    'capital cities', 'countries of Africa', 'countries of Asia', 'countries of Europe', 'countries of the Americas',
    'Oceania and the Pacific', 'rivers', 'mountains and volcanoes', 'deserts', 'lakes and seas', 'islands and archipelagos',
    'borders and landlocked countries', 'flags', 'national symbols and languages', 'cities and landmarks', 'climate zones',
    'populations and megacities', 'famous natural wonders', 'maps, oceans and continents', 'straits, canals and bridges',
    'national parks and reserves', 'time zones and the globe', 'regions and states within countries', 'polar regions',
  ],
  Mathematics: [
    'arithmetic and number sense', 'fractions and percentages', 'geometry and shapes', 'angles and triangles', 'algebra basics',
    'prime numbers and factors', 'sequences and patterns', 'probability and chance', 'statistics and averages', 'famous mathematicians',
    'mathematical constants such as pi and e', 'units and measurement', 'logic puzzles and paradoxes', 'Roman numerals and number systems',
    'history of mathematics', 'large numbers and powers', 'calculus ideas explained simply', 'coordinate geometry and graphs',
    'money and everyday maths', 'binary and number bases',
  ],
  Technology: [
    'the history of computers', 'the internet and the web', 'programming languages', 'famous tech companies and founders',
    'smartphones and gadgets', 'video game history', 'artificial intelligence', 'social media history', 'operating systems and software',
    'hardware and chips', 'robotics', 'telecommunications and radio', 'aviation and aircraft', 'cars and transport engineering',
    'trains, ships and bridges', 'energy and power technology', 'cybersecurity and cryptography', 'inventions and inventors',
    'space technology', 'medical technology', 'photography and film technology', 'keyboard, typing and input devices',
  ],
  Sports: [
    'football (soccer)', 'basketball', 'tennis', 'cricket', 'athletics and track', 'swimming and diving', 'the Olympic Games',
    'boxing and martial arts', 'rugby', 'American football and baseball', 'golf', 'motorsport and cycling', 'winter sports',
    'the FIFA World Cup', 'famous athletes', 'sports rules and equipment', 'sports in Africa', 'sports in Asia', 'combat and strength sports',
    'chess and board sports', 'esports', 'team nicknames and stadiums', 'sports records',
  ],
  'Pop Culture': [
    'classic movies', 'modern blockbusters', 'animated films and cartoons', 'television series', 'sitcoms and comedy', 'pop music',
    'hip-hop', 'afrobeats and African music', 'rock and bands', 'K-pop and music from Asia', 'Bollywood and world cinema', 'Nollywood',
    'celebrities and award shows', 'video games and characters', 'comics and superheroes', 'fashion and style', 'food and drink culture',
    'internet culture and memes', 'toys, fads and trends', 'musicals and theatre', 'books turned into films', 'fandoms and franchises',
    'dance and festivals', 'famous quotes and slogans',
  ],
  Literature: [
    'classic novels', 'modern fiction', 'poetry and poets', 'Shakespeare and drama', 'African literature', 'Asian literature',
    'European literature', 'Latin American literature', 'children\'s books', 'fantasy and science fiction', 'mystery and crime fiction',
    'myths and legends', 'fairy tales and folklore', 'the Bible and religious texts', 'philosophy and philosophers', 'Nobel Prize in Literature',
    'authors and their pen names', 'famous characters', 'first lines and famous quotes', 'literary awards and movements',
    'grammar, words and etymology', 'languages of the world', 'journalism and newspapers', 'plays and playwrights',
  ],
  Nigeria: [
    'pre-colonial kingdoms and empires of Nigeria', 'colonial Nigeria and independence', 'Nigerian political history since 1960',
    'the Nigerian Civil War', 'states and state capitals', 'cities and landmarks', 'rivers, mountains and natural features',
    'wildlife and national parks', 'ethnic groups and their traditions', 'Nigerian languages and proverbs', 'Nigerian Pidgin and slang',
    'food and drinks', 'festivals', 'traditional dress and crafts', 'ancient art such as Nok, Ife and Benin works',
    'afrobeat and afrobeats', 'highlife, juju, fuji and other music', 'Nollywood', 'Nigerian television and comedy',
    'Nigerian literature and authors', 'football and the Super Eagles', 'Nigerian athletes in other sports',
    'economy, oil and natural resources', 'Nigerian businesses and entrepreneurs', 'currency and national symbols',
    'government and the constitution', 'education and universities', 'famous Nigerians in science and the arts',
  ],
}

/** Extra variety: each subtopic is nudged towards one of these so questions don't all centre on the same places and times. */
const ANGLES = [
  'Africa', 'Asia', 'Europe', 'North America', 'South America', 'the Middle East', 'Oceania',
  'the ancient world', 'the medieval period', 'the 1800s', 'the 1900s', 'the 2000s', 'women in this field', 'record-breakers and firsts',
  'surprising or little-known facts', 'everyday life', 'no particular angle',
]

/** The world-wide regions above don't fit a single-country category, so Nigeria gets its own. */
const NIGERIA_ANGLES = [
  'the North West', 'the North East', 'the North Central', 'the South West', 'the South East', 'the South South', 'Lagos',
  'the pre-colonial period', 'the colonial period', 'the 1960s to 1990s', 'the 2000s', 'women in this field', 'record-breakers and firsts',
  'surprising or little-known facts', 'everyday life', 'no particular angle',
]

const SUBTOPICS_PER_RUN = 8

interface Generated {
  subtopic: string
  difficulty: 'normal' | 'expert'
  subject: string
  text: string
  answer: string
  wrong: string[]
}

const questionSchema = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          subtopic: { type: 'string' },
          difficulty: { type: 'string', enum: ['normal', 'expert'] },
          subject: { type: 'string' },
          text: { type: 'string' },
          answer: { type: 'string' },
          wrong: { type: 'array', items: { type: 'string' } },
        },
        required: ['subtopic', 'difficulty', 'subject', 'text', 'answer', 'wrong'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
}

const verifySchema = {
  type: 'object',
  properties: { certain: { type: 'array', items: { type: 'integer' } } },
  required: ['certain'],
  additionalProperties: false,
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
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: simplify(schema),
          maxOutputTokens: 16000,
          temperature: 1,
        },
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
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
    throw new Error(`Model stopped early: ${candidate.finishReason}`)
  }
  const text = candidate?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
  if (!text) throw new Error('No text in response')
  return JSON.parse(text) as T
}

const keyOf = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

function isValid(q: Generated, subtopics: string[]): boolean {
  const options = [q.answer, ...q.wrong]
  return (
    subtopics.includes(q.subtopic) &&
    (q.difficulty === 'normal' || q.difficulty === 'expert') &&
    keyOf(q.subject).length >= 2 &&
    q.subject.length <= 80 &&
    q.text.length > 8 &&
    q.text.length <= 220 &&
    q.wrong.length === 3 &&
    options.every((o) => o.trim().length > 0 && o.length <= 70) &&
    new Set(options.map((o) => keyOf(o))).size === 4
  )
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** The subtopics the bank has covered least, so every part of the map fills in before any one repeats. */
async function leastUsedSubtopics(category: string, count: number): Promise<string[]> {
  const { data } = await supabase.from('room_questions').select('subtopic').eq('category', category).limit(20000)
  const used = new Map<string, number>()
  for (const row of (data ?? []) as { subtopic: string }[]) used.set(row.subtopic, (used.get(row.subtopic) ?? 0) + 1)
  return shuffle(SUBTOPICS[category])
    .sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0))
    .slice(0, count)
}

async function generateCategory(category: string, subtopics: string[]): Promise<Generated[]> {
  const { data: covered } = await supabase
    .from('room_questions')
    .select('subtopic, subject')
    .eq('category', category)
    .in('subtopic', subtopics)
    .order('created_at', { ascending: false })
    .limit(300)

  const jobs = shuffle(category === 'Nigeria' ? NIGERIA_ANGLES : ANGLES).slice(0, subtopics.length)
  const plan = subtopics
    .map((subtopic, i) => {
      const done = ((covered ?? []) as { subtopic: string; subject: string }[])
        .filter((r) => r.subtopic === subtopic)
        .map((r) => r.subject)
        .slice(0, 40)
      return `- Subtopic: "${subtopic}". Lean towards: ${jobs[i]}.${done.length > 0 ? ` Already covered, so pick something different: ${done.join('; ')}.` : ''}`
    })
    .join('\n')

  const { questions } = await askJson<{ questions: Generated[] }>(
    `Write fresh trivia questions for a party game that people play to learn. Category: ${category}.${category === 'Nigeria' ? ' Every question must be specifically about Nigeria or Nigerians.' : ''}

For EACH subtopic below write exactly 2 questions: one "normal" (most adults could get about half right) and one "expert" (hard, for enthusiasts). The two must be about different subjects.

${plan}

Every question has one correct answer and exactly 3 plausible but clearly wrong answers.

Rules:
- "subtopic" must be copied exactly from the list. "subject" is the specific person, place, thing or fact the question is about, in 1 to 5 words.
- Only include facts you are completely certain about. The answer must be unambiguous and not change over time (no "current" records, office-holders or prices).
- Each question must be readable in a couple of seconds: one short sentence, no multi-part questions.
- Answers and wrong options are short (a few words at most), of the same type as the answer, and never "all of the above" or "none of the above".
- Prefer interesting, less obvious facts over the single most famous one. Aim for questions a curious person would enjoy learning from.`,
    questionSchema,
  )
  return questions.filter((q) => isValid(q, subtopics))
}

/** A second, independent pass that keeps only questions the model is certain about. */
async function verify(category: string, questions: Generated[]): Promise<Generated[]> {
  if (questions.length === 0) return []
  const { certain } = await askJson<{ certain: number[] }>(
    `You are fact-checking ${category} trivia questions. For each, decide whether the marked answer is definitely correct, none of the wrong options could also be considered correct, and the question has one clear answer that does not change over time.

Return the indexes (0-based) of ONLY the questions that pass. If you have any doubt about one, leave it out.

${questions
  .map((q, i) => `${i}. ${q.text}\n   Answer: ${q.answer}\n   Wrong: ${q.wrong.join(' | ')}`)
  .join('\n')}`,
    verifySchema,
  )
  const keep = new Set(certain)
  return questions.filter((_, i) => keep.has(i))
}

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    return new Response('Unauthorized', { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const all = Object.keys(SUBTOPICS)
  const categories = typeof body.category === 'string' ? all.filter((c) => c === body.category) : all
  if (categories.length === 0) return Response.json({ error: 'Unknown category', allowed: all }, { status: 400 })
  const perRun = Math.min(12, Math.max(1, Number(body.subtopics) || SUBTOPICS_PER_RUN))

  const results = await Promise.allSettled(
    categories.map(async (category) => {
      const subtopics = await leastUsedSubtopics(category, perRun)
      const drafted = await generateCategory(category, subtopics)
      const checked = await verify(category, drafted)

      // One question per subject: drop repeats within this batch, and let the database drop ones already in the bank.
      const seen = new Set<string>()
      const rows = checked
        .map((q) => ({
          category,
          subtopic: q.subtopic,
          difficulty: q.difficulty,
          subject: q.subject.trim(),
          subject_key: keyOf(q.subject),
          text: q.text.trim(),
          answer: q.answer.trim(),
          wrong: q.wrong.map((w) => w.trim()),
        }))
        .filter((r) => !seen.has(r.subject_key) && seen.add(r.subject_key))

      let saved = 0
      if (rows.length > 0) {
        const { data, error } = await supabase
          .from('room_questions')
          .upsert(rows, { onConflict: 'category,subject_key', ignoreDuplicates: true })
          .select('id')
        if (error) throw error
        saved = data?.length ?? 0
      }
      return { category, subtopics, drafted: drafted.length, checked: checked.length, saved }
    }),
  )

  const summary = results.map((r, i) =>
    r.status === 'fulfilled' ? r.value : { category: categories[i], error: String(r.reason) },
  )
  return Response.json({ model: MODEL, summary })
})
