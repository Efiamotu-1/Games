import { useEffect, useMemo, useRef, useState } from 'react'
import BackToLobbyButton from '../../arcade/BackToLobbyButton'
import { hasHostControls } from '../../shared/hosting'
import { recordGameResult } from '../../shared/ranking'
import { leaveRoom } from '../../shared/roomApi'
import { serverNow, syncServerTime } from '../../shared/serverTime'
import type { Player, Room } from '../../shared/types'
import { useNow } from '../../shared/useNow'
import { useRaceProgress } from '../../shared/useRaceProgress'
import type { MultiplayerGameProps } from '../registry'
import RaceCountdown, { isCountingDown } from '../typing-wars/RaceCountdown'
import { finishTimedRun, isTimedPayload, type TimedPayload } from '../timed-run/runApi'
import { DEFAULT_ACCENT, sanitizeVibe, type Layout, type Vibe } from '../../shared/vibe'
import { startVoteGame, type VoteKind } from './themeApi'
import { fetchOwnVotes, saveVotes, votesFrom, type Votes } from './voteApi'

/** How long the result of each round stays up before the next one. */
export const REVEAL_MS = 7000
/** After the last reveal, how long to wait before the game closes. */
const GRACE_MS = 3000

export interface VoteMode {
  /** Seconds to vote in each round. */
  seconds: number
  rounds: number
  /** What the prompts should be about. Empty means the built-in ones. */
  theme: string
}

export interface Option {
  id: string
  label: string
  color?: string
}

interface Config<P> {
  kind: VoteKind
  title: string
  hint: string
  toMode: (mode: Record<string, unknown>) => VoteMode
  /** The prompts for a game: the same, in the same order, for everyone with this seed. */
  promptsFor: (seed: number, count: number) => P[]
  /** Checks prompts that came from the server, and returns the usable ones. */
  parsePrompts: (value: unknown) => P[]
  /** The big text of a round. */
  headline: (prompt: P) => { lead?: string; text: string }
  optionsFor: (prompt: P, players: Player[]) => Option[]
  /** If two options tie for the most votes, nobody scores. Otherwise everyone who picked a leader does. */
  strict: boolean
  /** What leading a round is called. */
  leaderLabel: string
  /** Name for the winner's title, e.g. "Most in sync". */
  winnerTitle: string
  /** Show who got the most votes overall (for games where the options are the players). */
  showMostVoted?: boolean
}

interface Round {
  counts: Record<string, number>
  voters: Record<string, Player[]>
  leaders: string[]
  total: number
}

/**
 * A room playing a voting game. Every round shows a prompt, everyone votes, then the votes are revealed. Rounds
 * run on the room's shared clock, so nobody has to press anything to move on. You score a point for each round
 * you voted with the room.
 */
export default function makeVoteMatch<P>(config: Config<P>) {
  const { kind, title, hint, toMode, promptsFor, parsePrompts, headline, optionsFor, strict, leaderLabel, winnerTitle, showMostVoted } = config

  function Match({ room, payload, startedAt, selfId, onExit }: MultiplayerGameProps & { payload: TimedPayload; startedAt: number }) {
    const seed = payload.seed
    const mode = toMode(room.mode)
    const progress = useRaceProgress(room.code)
    const isHost = hasHostControls(room.players.find((p) => p.id === selfId))
    const finished = room.status === 'finished'
    const now = useNow(250, serverNow)
    const [mine, setMine] = useState<Votes | null>(null)
    const [error, setError] = useState<string | null>(null)
    // Prompts written for the theme come first; the built-in ones fill in if there are too few.
    const prompts = useMemo(() => {
      const themed = parsePrompts(payload.prompts).slice(0, mode.rounds)
      return themed.length >= mode.rounds ? themed : [...themed, ...promptsFor(seed, mode.rounds)].slice(0, mode.rounds)
    }, [payload.prompts, seed, mode.rounds])

    // How the screen looks for the theme. Without one (or if it can't be used) the normal look stays.
    const vibe = useMemo(() => sanitizeVibe(payload.vibe), [payload.vibe])
    const accent = vibe?.accent ?? DEFAULT_ACCENT

    const voteMs = mode.seconds * 1000
    const roundMs = voteMs + REVEAL_MS
    const totalMs = mode.rounds * roundMs
    const elapsed = Math.max(0, now - startedAt)
    const over = elapsed >= totalMs
    const index = Math.min(mode.rounds - 1, Math.floor(elapsed / roundMs))
    const within = elapsed - index * roundMs
    const voting = !over && within < voteMs

    useEffect(() => {
      void syncServerTime()
      let cancelled = false
      fetchOwnVotes(selfId, seed)
        .catch(() => null)
        .then((saved) => {
          if (!cancelled) setMine(saved ?? {})
        })
      return () => {
        cancelled = true
      }
      // Once per game.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seed, selfId])

    const votesOf = (player: Player): Votes => (player.id === selfId ? mine : votesFrom(progress.find((p) => p.playerId === player.id)?.result, seed)) ?? {}

    function roundResult(r: number): Round {
      const options = optionsFor(prompts[r], room.players)
      const counts: Record<string, number> = Object.fromEntries(options.map((o) => [o.id, 0]))
      const voters: Record<string, Player[]> = Object.fromEntries(options.map((o) => [o.id, []]))
      let total = 0
      for (const p of room.players) {
        const v = votesOf(p)[r]
        if (v === undefined || !(v in counts)) continue
        counts[v]++
        voters[v].push(p)
        total++
      }
      const max = Math.max(0, ...Object.values(counts))
      let leaders = max > 0 ? Object.keys(counts).filter((id) => counts[id] === max) : []
      if (total < 2 || (strict && leaders.length > 1)) leaders = []
      return { counts, voters, leaders, total }
    }

    // A round counts once its result is on screen.
    const settled = (r: number) => over || r < index || (r === index && !voting)
    const results = prompts.map((_, r) => (settled(r) ? roundResult(r) : null))
    const points = new Map<string, number>()
    for (const p of room.players) {
      points.set(
        p.id,
        results.reduce((sum, res, r) => (res && res.leaders.includes(votesOf(p)[r]) ? sum + 1 : sum), 0),
      )
    }
    const rows = room.players.map((player) => ({ player, score: points.get(player.id) ?? 0 })).sort((a, b) => b.score - a.score)

    // The game closes shortly after the last reveal. The host does it; anyone else covers if the host has not.
    const closing = now > startedAt + totalMs + GRACE_MS
    useEffect(() => {
      if (finished || !closing) return
      const id = window.setTimeout(() => finishTimedRun(room.code).catch(() => {}), isHost ? 500 : 4000)
      return () => window.clearTimeout(id)
    }, [finished, closing, isHost, room.code])

    // Add the game to the room's ranking. Every device may try; it is recorded once.
    const recorded = useRef(false)
    useEffect(() => {
      if (!finished || recorded.current) return
      recorded.current = true
      recordGameResult(room, rows).catch(() => {})
    })

    function vote(optionId: string) {
      if (!voting || !mine) return
      const next = { ...mine, [index]: optionId }
      setMine(next)
      setError(null)
      saveVotes(room.code, selfId, seed, next).catch(() => setError('Could not save your vote. Check your connection.'))
    }

    function leave() {
      leaveRoom(selfId).catch(() => {})
      onExit()
    }

    const prompt = prompts[index]
    const options = optionsFor(prompt, room.players)
    const myVote = mine?.[index]
    const result = settled(index) ? results[index] : null
    const votedCount = room.players.filter((p) => votesOf(p)[index] !== undefined).length
    const top = rows[0]
    const tied = rows.length > 1 && rows[1].score === top.score
    const secondsLeft = Math.max(0, Math.ceil((voteMs - within) / 1000))

    return (
      <div
        className="relative min-h-screen flex flex-col items-center overflow-hidden px-4 py-8"
        style={vibe ? { background: `linear-gradient(160deg, ${vibe.bg1}, ${vibe.bg2})` } : undefined}
      >
        {vibe && <FloatingEmoji emoji={vibe.emoji} />}
        <header className="relative w-full max-w-md flex items-center justify-between mb-6">
          <p className="text-sm font-semibold tracking-tight">
            {vibe && <span className="mr-1.5">{vibe.emoji[0]}</span>}
            {title}
          </p>
          {!finished && (
            <button onClick={leave} className="text-sm text-neutral-500 hover:text-neutral-300">
              ← Leave
            </button>
          )}
        </header>

        <main className="relative w-full max-w-md space-y-6 pb-24">
          {over ? (
            <Final
              rows={rows}
              winnerTitle={winnerTitle}
              headline={top.score === 0 ? 'Thanks for playing! 🎉' : tied ? "It's a tie! 🤝" : `${top.player.nickname} wins! 🎉`}
              mostVoted={showMostVoted ? mostVoted(results, room.players) : null}
            />
          ) : (
            <>
              <div className="text-center space-y-1">
                <p className="text-xs uppercase tracking-widest text-neutral-500">
                  Round {index + 1} of {mode.rounds}
                  {payload.theme && !payload.themeFailed && <span style={{ color: accent }}> · {payload.theme}</span>}
                </p>
                {payload.themeFailed && index === 0 && (
                  <p className="text-xs text-neutral-500">Could not write prompts for that theme, so here are the classic ones.</p>
                )}
                {voting && (
                  <>
                    <p className={`text-3xl font-bold tabular-nums ${secondsLeft <= 5 ? 'text-rose-300' : 'text-amber-300'}`}>{secondsLeft}</p>
                    <div className="mx-auto h-1 w-full max-w-xs overflow-hidden rounded-full bg-neutral-800">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-[width] duration-200 ease-linear"
                        style={{ width: `${((voteMs - within) / voteMs) * 100}%`, ...(vibe ? { backgroundColor: vibe.accent2 } : {}) }}
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-2xl border border-neutral-800 bg-neutral-950/70 px-5 py-7 text-center space-y-1 animate-pop-in" key={index}>
                {headline(prompt).lead && <p className="text-sm text-neutral-400">{headline(prompt).lead}</p>}
                <p className="text-2xl font-semibold leading-snug">{headline(prompt).text}</p>
                {vibe?.voteLine && voting && <p className="pt-1 text-sm italic" style={{ color: vibe.accent }}>{vibe.voteLine}</p>}
              </div>

              {voting ? (
                <>
                  <Choices options={options} layout={vibe?.layout ?? 'list'} accent={accent} emoji={vibe?.emoji} myVote={myVote} disabled={!mine} onVote={vote} />
                  <p className="text-center text-xs text-neutral-500">
                    {votedCount} of {room.players.length} voted · you can change your vote until time is up
                  </p>
                </>
              ) : (
                result && <Reveal options={options} result={result} myVote={myVote} selfId={selfId} leaderLabel={leaderLabel} vibe={vibe} />
              )}
            </>
          )}

          {error && <p className="text-center text-sm text-rose-400">{error}</p>}

          {!over && (
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-widest text-neutral-500">{winnerTitle}</p>
              {rows.map(({ player, score }) => (
                <div key={player.id} className={`flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/40 px-4 py-2 text-sm ${player.id === selfId ? 'ring-1 ring-violet-400/40' : ''}`}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
                  <span className="min-w-0 flex-1 truncate font-medium">{player.nickname}</span>
                  <span className="tabular-nums text-neutral-300">{score}</span>
                </div>
              ))}
            </div>
          )}

          {finished && <Actions room={room} selfId={selfId} isHost={isHost} onLeave={leave} kind={kind} />}
        </main>
      </div>
    )
  }

  return function VoteMatch({ room, selfId, onExit }: MultiplayerGameProps) {
    const [, forceTick] = useState(0)
    const payload = isTimedPayload(room.roundPayload) ? room.roundPayload : null

    if (!payload || !room.startedAt) {
      return (
        <div className="min-h-screen flex items-center justify-center px-4">
          <p className="text-neutral-400 animate-pulse">Shuffling…</p>
        </div>
      )
    }
    if (room.status !== 'finished' && isCountingDown(room.startedAt)) {
      return <RaceCountdown startedAt={room.startedAt} label={title} hint={hint} onDone={() => forceTick((n) => n + 1)} />
    }
    return <Match key={`${payload.seed}:${room.startedAt}`} room={room} payload={payload} startedAt={room.startedAt} selfId={selfId} onExit={onExit} />
  }
}

function Reveal({
  options,
  result,
  myVote,
  selfId,
  leaderLabel,
  vibe,
}: {
  options: Option[]
  result: Round
  myVote: string | undefined
  selfId: string
  leaderLabel: string
  vibe: Vibe | null
}) {
  const crown = vibe?.emoji[0] ?? '👑'
  const accent = vibe?.accent ?? '#a78bfa'
  const max = Math.max(1, ...Object.values(result.counts))
  const scored = myVote !== undefined && result.leaders.includes(myVote)
  return (
    <div className="space-y-3 animate-pop-in">
      <div className="space-y-2">
        {options.map((o) => {
          const leading = result.leaders.includes(o.id)
          return (
            <div
              key={o.id}
              className={`rounded-xl border px-4 py-2.5 ${leading ? 'border-amber-400/60 bg-amber-400/5' : 'border-neutral-800 bg-neutral-900/40'}`}
              style={leading && vibe ? { borderColor: vibe.accent, backgroundColor: `${vibe.accent}14` } : undefined}
            >
              <div className="flex items-center gap-2 text-sm">
                {o.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />}
                <span className="min-w-0 flex-1 truncate font-medium">
                  {leading && `${crown} `}
                  {o.label}
                </span>
                <span className="tabular-nums text-neutral-300">{result.counts[o.id]}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-800">
                <div className="h-full rounded-full bg-violet-400 transition-[width] duration-500" style={{ width: `${(result.counts[o.id] / max) * 100}%`, ...(vibe ? { backgroundColor: accent } : {}) }} />
              </div>
              {result.voters[o.id].length > 0 && (
                <p className="mt-1.5 text-xs text-neutral-500">
                  {result.voters[o.id].map((p) => (p.id === selfId ? 'You' : p.nickname)).join(', ')}
                </p>
              )}
            </div>
          )
        })}
      </div>
      <p className="text-center text-sm text-neutral-400">
        {result.leaders.length === 0
          ? result.total < 2
            ? 'Not enough votes this round.'
            : 'A tie: no points this round.'
          : myVote === undefined
            ? `You didn't vote. ${crown} is the ${leaderLabel}.`
            : scored
              ? `+1 — you voted with the room!`
              : `You were not with the ${leaderLabel} this time.`}
      </p>
      {vibe?.revealLine && (
        <p className="text-center text-sm italic" style={{ color: accent }}>
          {vibe.revealLine}
        </p>
      )}
    </div>
  )
}

/** Theme emoji drifting up behind everything. Decoration only. */
function FloatingEmoji({ emoji }: { emoji: string[] }) {
  const items = Array.from({ length: 8 }, (_, i) => ({ e: emoji[i % emoji.length], left: 6 + ((i * 37) % 88), size: 22 + ((i * 13) % 22), delay: (i * 1.7) % 9, duration: 14 + ((i * 5) % 9) }))
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {items.map((it, i) => (
        <span key={i} className="vibe-float absolute bottom-0" style={{ left: `${it.left}%`, fontSize: it.size, opacity: 0, animation: `vibe-float ${it.duration}s linear ${it.delay}s infinite` }}>
          {it.e}
        </span>
      ))}
    </div>
  )
}

/** The answers to pick from, laid out as the vibe asks: stacked rows, big cards, or round pills. */
function Choices({
  options,
  layout,
  accent,
  emoji,
  myVote,
  disabled,
  onVote,
}: {
  options: Option[]
  layout: Layout
  accent: string
  emoji: string[] | undefined
  myVote: string | undefined
  disabled: boolean
  onVote: (id: string) => void
}) {
  const shape =
    layout === 'cards'
      ? 'flex-col justify-center gap-2 rounded-2xl px-3 py-6 text-center'
      : layout === 'bubbles'
        ? 'justify-center gap-2 rounded-full px-5 py-3 text-center'
        : 'gap-3 rounded-xl px-4 py-3 text-left'
  return (
    <div className={layout === 'cards' && options.length > 2 ? 'grid grid-cols-2 gap-3' : layout === 'bubbles' ? 'flex flex-col gap-2.5' : 'space-y-2'}>
      {options.map((o, i) => {
        const picked = myVote === o.id
        return (
          <button
            key={o.id}
            type="button"
            disabled={disabled}
            onClick={() => onVote(o.id)}
            className={`flex w-full items-center border font-medium transition-all active:scale-[0.99] ${shape} ${
              picked ? 'text-white' : 'border-neutral-800 bg-neutral-900/40 hover:border-neutral-600'
            }`}
            style={picked ? { borderColor: accent, backgroundColor: `${accent}26` } : undefined}
          >
            {emoji && layout !== 'list' && <span className={layout === 'cards' ? 'text-2xl' : 'text-lg'}>{emoji[i % emoji.length]}</span>}
            {o.color && layout === 'list' && <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />}
            <span className={layout === 'list' ? 'min-w-0 flex-1' : 'min-w-0'}>{o.label}</span>
            {picked && (
              <span className="text-xs" style={{ color: accent }}>
                {layout === 'cards' ? '✓ Your vote' : 'Your vote'}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function mostVoted(results: (Round | null)[], players: Player[]): { player: Player; votes: number } | null {
  const totals = new Map<string, number>()
  for (const r of results) if (r) for (const [id, n] of Object.entries(r.counts)) totals.set(id, (totals.get(id) ?? 0) + n)
  const best = [...totals.entries()].sort((a, b) => b[1] - a[1])[0]
  const player = best && players.find((p) => p.id === best[0])
  return player && best[1] > 0 ? { player, votes: best[1] } : null
}

function Final({
  rows,
  headline,
  winnerTitle,
  mostVoted: most,
}: {
  rows: { player: Player; score: number }[]
  headline: string
  winnerTitle: string
  mostVoted: { player: Player; votes: number } | null
}) {
  return (
    <div className="space-y-5">
      <div className="text-center space-y-1 animate-pop-in">
        <p className="text-sm uppercase tracking-widest text-neutral-500">Game over</p>
        <h1 className="text-2xl font-semibold">{headline}</h1>
        {most && (
          <p className="text-sm text-neutral-400">
            {most.player.nickname} got the most votes overall ({most.votes}).
          </p>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-neutral-500">{winnerTitle}</p>
        {rows.map(({ player, score }, i) => (
          <div key={player.id} className="flex items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900/40 px-4 py-2.5 text-sm">
            <span className="w-4 text-neutral-500 tabular-nums">{i + 1}</span>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: player.color }} />
            <span className="min-w-0 flex-1 truncate font-medium">{player.nickname}</span>
            <span className="tabular-nums text-neutral-300">{score}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Actions({ room, selfId, isHost, onLeave, kind }: { room: Room; selfId: string; isHost: boolean; onLeave: () => void; kind: VoteKind }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      {isHost && (
        <button
          onClick={() => {
            setBusy(true)
            startVoteGame(room.code, kind).catch(() => setBusy(false))
          }}
          disabled={busy}
          className="w-full rounded-xl border border-neutral-700 py-3 text-sm font-medium hover:border-neutral-500 disabled:opacity-50"
        >
          {busy ? 'Starting…' : 'Play again'}
        </button>
      )}
      <div className="flex gap-3">
        <BackToLobbyButton room={room} selfId={selfId} />
        <button onClick={onLeave} className="flex-1 rounded-2xl bg-violet-500 py-3 font-semibold text-white hover:bg-violet-400">
          Leave room
        </button>
      </div>
    </div>
  )
}
