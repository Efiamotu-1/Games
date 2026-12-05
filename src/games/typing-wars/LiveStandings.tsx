import type { Room, RaceProgress } from '../../shared/types'

interface LiveStandingsProps {
  players: Room['players']
  progress: RaceProgress[]
  total: number
  selfId: string
}

/** The race board, reordered live: leader on top, with your position and the gap you need to close. */
export default function LiveStandings({ players, progress, total, selfId }: LiveStandingsProps) {
  const rows = players
    .map((player) => ({ player, pr: progress.find((x) => x.playerId === player.id) }))
    .sort((a, b) => {
      const out = Number(a.pr?.result?.eliminated ?? false) - Number(b.pr?.result?.eliminated ?? false)
      if (out !== 0) return out
      const ahead = (b.pr?.charsTyped ?? 0) - (a.pr?.charsTyped ?? 0)
      if (ahead !== 0) return ahead
      return (a.pr?.finishedAt ?? Infinity) - (b.pr?.finishedAt ?? Infinity) || 0
    })
  const place = rows.findIndex((r) => r.player.id === selfId)
  const chars = (i: number) => rows[i]?.pr?.charsTyped ?? 0

  let callout = ''
  if (place >= 0 && rows.length > 1) {
    callout =
      place === 0
        ? `You're in the lead by ${Math.max(0, chars(0) - chars(1))} characters`
        : `You're #${place + 1}: ${Math.max(0, chars(place - 1) - chars(place))} characters behind ${rows[place - 1].player.nickname}`
  }

  return (
    <div className="space-y-2">
      {callout && (
        <p className={`text-xs font-medium ${place === 0 ? 'text-amber-300' : 'text-violet-300'}`}>{callout}</p>
      )}
      {rows.map(({ player, pr }, i) => (
        <div key={player.id} className="flex items-center gap-3">
          <span className="w-5 text-xs font-semibold text-neutral-500 shrink-0">{i + 1}</span>
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: player.color, boxShadow: `0 0 6px 1px ${player.color}66` }}
          />
          <span
            className={`text-xs w-20 shrink-0 truncate ${player.id === selfId ? 'text-neutral-100 font-semibold' : 'text-neutral-400'}`}
          >
            {player.nickname}
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${total > 0 ? Math.min(100, ((pr?.charsTyped ?? 0) / total) * 100) : 0}%`,
                backgroundColor: player.color,
              }}
            />
          </div>
          <span className="text-xs text-neutral-500 w-10 text-right shrink-0">{pr?.wpm ?? 0}</span>
          <span className="w-4 text-xs shrink-0">{pr?.finished ? (pr.result?.eliminated ? '💀' : '🏁') : ''}</span>
        </div>
      ))}
    </div>
  )
}
