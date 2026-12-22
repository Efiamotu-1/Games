// How a Special Edition is scored and who won it. Used by the app (ranking, claim button) and by the claim-prize Edge
// Function (to decide a claim), so both always agree. It follows src/shared/ranking.ts: keep them in step.

export interface PrizeRow {
  session: string
  game_id: string
  player_key: string
  /** The browser it came from. Missing on results recorded before emails. */
  device_key?: string | null
  nickname: string
  placement: number
  points: number
  created_at: string
}

export interface Edition {
  id: string
  room_code: string
  title: string
  message: string
  prize: number
  games: string[]
  max_games: number
  min_players: number
  scoring: 'standard' | 'podium'
  /** voting: the players are still choosing the games; running: games count; ended: over. */
  status: 'voting' | 'running' | 'ended'
  started_at: string
  ended_at: string | null
}

export interface Standing {
  /** The key the ranking knows them by (an email code, or their browser). */
  key: string
  nickname: string
  points: number
  wins: number
  /** Every key their results were written under: their browser, their email code, their player id. */
  aliases: string[]
}

export interface EditionResult {
  /** Everyone, best first. */
  standings: Standing[]
  /** Everyone tied for first: usually one player. */
  winners: Standing[]
  /** How many different players took part. */
  players: number
  /** Games that counted so far. */
  games: number
  /** Finished: the host ended it, or all of its games have been played. */
  over: boolean
}

/** 10, 6, 4 and 2 for first to fourth; 1 for anyone after that. */
export const PODIUM = [10, 6, 4, 2]

const pointsFor = (row: PrizeRow, scoring: Edition['scoring']) => (scoring === 'podium' ? (PODIUM[row.placement - 1] ?? 1) : row.points)

/** Points earned in a browser before its player added an email count for that email. */
function followEmails(rows: PrizeRow[]): { row: PrizeRow; key: string }[] {
  const emails = new Map<string, Set<string>>()
  for (const row of rows) {
    if (!row.player_key.startsWith('e:') || !row.device_key) continue
    emails.set(row.device_key, (emails.get(row.device_key) ?? new Set()).add(row.player_key))
  }
  return rows.map((row) => {
    const used = emails.get(row.player_key)
    return { row, key: used?.size === 1 ? [...used][0] : row.player_key }
  })
}

/** The edition's ranking, from ALL of the room's results (earlier results decide whose email is whose). */
export function editionResult(allRows: PrizeRow[], edition: Edition): EditionResult {
  const from = Date.parse(edition.started_at)
  const to = edition.ended_at ? Date.parse(edition.ended_at) : Infinity
  const rows = followEmails(allRows).filter(({ row }) => {
    const at = Date.parse(row.created_at)
    return at >= from && at <= to && (edition.games.length === 0 || edition.games.includes(row.game_id))
  })

  // The games in the order they finished. Only the first `max_games` count.
  const firstSeen = new Map<string, number>()
  for (const { row } of rows) firstSeen.set(row.session, Math.min(firstSeen.get(row.session) ?? Infinity, Date.parse(row.created_at)))
  const sessions = [...firstSeen.entries()].sort((a, b) => a[1] - b[1]).map(([session]) => session)
  const counted = new Set(edition.max_games > 0 ? sessions.slice(0, edition.max_games) : sessions)
  const inGames = rows.filter(({ row }) => counted.has(row.session))

  // One result per person per game: if two of theirs ended up in the same game, the better one counts.
  const best = new Map<string, { row: PrizeRow; key: string }>()
  for (const r of inGames) {
    const id = `${r.row.session}|${r.key}`
    const other = best.get(id)
    if (!other || pointsFor(r.row, edition.scoring) > pointsFor(other.row, edition.scoring)) best.set(id, r)
  }
  const totals = new Map<string, Standing>()
  for (const { row, key } of [...best.values()].sort((a, b) => Date.parse(a.row.created_at) - Date.parse(b.row.created_at))) {
    const entry = totals.get(key) ?? { key, nickname: row.nickname, points: 0, wins: 0, aliases: [] }
    entry.nickname = row.nickname
    entry.points += pointsFor(row, edition.scoring)
    if (row.placement === 1) entry.wins += 1
    totals.set(key, entry)
  }
  for (const { row, key } of inGames) {
    const entry = totals.get(key)
    if (entry) entry.aliases.push(row.player_key, ...(row.device_key ? [row.device_key] : []))
  }
  const standings = [...totals.values()]
    .map((s) => ({ ...s, aliases: [...new Set([s.key, ...s.aliases])] }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.nickname.localeCompare(b.nickname))
  const top = standings[0]
  return {
    standings,
    winners: top ? standings.filter((s) => s.points === top.points && s.wins === top.wins) : [],
    players: totals.size,
    games: counted.size,
    over: edition.status === 'ended' || (edition.max_games > 0 && sessions.length >= edition.max_games),
  }
}

/** Whether someone holding any of the `own` keys is this player. */
export function isWinner(winner: Standing, own: string[]): boolean {
  return own.some((k) => k && winner.aliases.includes(k))
}
