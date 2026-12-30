import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { loadOwnerStats, type DayRow, type OwnerStats as Stats } from '../shared/ownerStats'
import { forgetPasscode, rememberPasscode, savedPasscode } from '../shared/specialEdition'
import { GAMES } from '../games/registry'

const METRICS: { key: keyof Omit<DayRow, 'day'>; label: string }[] = [
  { key: 'visitors', label: 'Visitors' },
  { key: 'rooms', label: 'Rooms' },
  { key: 'players', label: 'Players' },
  { key: 'games', label: 'Games' },
]

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' })
  } catch {
    return null
  }
})()

const countryName = (code: string) => {
  try {
    return regionNames?.of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

const gameName = (id: string) => GAMES.find((g) => g.id === id)?.name ?? id

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export default function OwnerStats({ onExit }: { onExit: () => void }) {
  const [passcode, setPasscode] = useState(() => savedPasscode())
  const [remember, setRemember] = useState(true)
  const [days, setDays] = useState(30)
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(
    async (code: string, range: number, save: boolean) => {
      setLoading(true)
      setError('')
      try {
        setStats(await loadOwnerStats(code, range))
        if (save) rememberPasscode(code)
      } catch (e) {
        setStats(null)
        setError(e instanceof Error ? e.message : 'Something went wrong.')
        if (savedPasscode() === code) forgetPasscode()
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  // Opens straight away when a passcode was saved on this device.
  useEffect(() => {
    const saved = savedPasscode()
    if (saved) void load(saved, 30, false)
  }, [load])

  function submit(e: FormEvent) {
    e.preventDefault()
    if (passcode.trim()) void load(passcode.trim(), days, remember)
  }

  function changeRange(range: number) {
    setDays(range)
    void load(passcode, range, false)
  }

  function lock() {
    forgetPasscode()
    setPasscode('')
    setStats(null)
  }

  if (!stats) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
          <h1 className="text-lg font-bold text-white">Owner numbers</h1>
          <p className="text-sm text-neutral-400">Only for the owner. Enter the passcode.</p>
          <input
            type="password"
            autoComplete="off"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Passcode"
            className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-white"
          />
          <label className="flex items-center gap-2 text-sm text-neutral-400">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Remember on this device
          </label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={loading || !passcode.trim()}
            className="w-full rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white disabled:opacity-50"
          >
            {loading ? 'Checking…' : 'Open'}
          </button>
          <button type="button" onClick={onExit} className="w-full text-sm text-neutral-500">
            Back to the games
          </button>
        </form>
      </div>
    )
  }

  const t = stats.totals
  const last7 = stats.by_day.slice(-7)
  const sum = (rows: DayRow[], key: keyof Omit<DayRow, 'day'>) => rows.reduce((n, r) => n + r[key], 0)
  const today = stats.by_day[stats.by_day.length - 1]
  const e = stats.editions
  const rw = stats.rewards

  return (
    <div className="min-h-screen px-4 py-6 text-neutral-200">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-white">Party Arcade numbers</h1>
            <p className="text-xs text-neutral-500">
              Updated {when(stats.generated_at)} (Lagos time)
              {t.tracking_since ? ` · visits counted since ${when(t.tracking_since)}` : ' · no visits counted yet'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            {[7, 30, 90].map((range) => (
              <button
                key={range}
                onClick={() => changeRange(range)}
                className={`rounded-full px-3 py-1 ${days === range ? 'bg-violet-600 text-white' : 'bg-neutral-800 text-neutral-300'}`}
              >
                {range}d
              </button>
            ))}
            <button onClick={() => void load(passcode, days, false)} className="rounded-full bg-neutral-800 px-3 py-1">
              {loading ? '…' : 'Refresh'}
            </button>
            <button onClick={lock} className="rounded-full bg-neutral-800 px-3 py-1">
              Lock
            </button>
            <button onClick={onExit} className="rounded-full bg-neutral-800 px-3 py-1">
              Exit
            </button>
          </div>
        </header>
        {error && <p className="text-sm text-red-400">{error}</p>}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card label="Visitors today" value={today?.visitors ?? 0} note={`${sum(last7, 'visitors')} this week`} />
          <Card label="Rooms today" value={today?.rooms ?? 0} note={`${sum(last7, 'rooms')} this week · ${t.rooms} ever`} />
          <Card label="Players today" value={today?.players ?? 0} note={`${sum(last7, 'players')} this week · ${t.players} ever`} />
          <Card label="Games today" value={today?.games ?? 0} note={`${sum(last7, 'games')} this week · ${t.games} ever`} />
        </section>

        <Panel title={`Last ${stats.days} days`}>
          <DayChart rows={stats.by_day} />
        </Panel>

        <div className="grid gap-4 sm:grid-cols-2">
          <Panel title="Where visitors are">
            <Bars
              rows={stats.countries.map((c) => ({ label: countryName(c.country), value: c.visitors }))}
              empty="No locations yet. They appear once the site has had visitors since this was switched on."
            />
          </Panel>
          <Panel title="Cities">
            <Bars rows={stats.cities.map((c) => ({ label: `${c.city}, ${c.country}`, value: c.visitors }))} empty="No cities yet." />
          </Panel>
          <Panel title="How they found you">
            <Bars rows={stats.sources.map((s) => ({ label: s.source, value: s.visitors }))} empty="No visits yet." />
            <p className="mt-2 text-xs text-neutral-500">
              Links shared on WhatsApp usually show as "direct". Add ?ref=whatsapp to a link you share to tell them apart.
            </p>
          </Panel>
          <Panel title="Phone or computer">
            <Bars rows={stats.devices.map((d) => ({ label: d.device, value: d.visitors }))} empty="No visits yet." />
            <div className="mt-3">
              <Bars rows={stats.kinds.map((k) => ({ label: `opened a ${k.kind} page first`, value: k.visitors }))} empty="" />
            </div>
          </Panel>
          <Panel title="Games played together">
            <Bars
              rows={stats.games.map((g) => ({ label: gameName(g.game_id), value: g.plays, note: `${g.players} players` }))}
              empty="No finished games yet."
            />
          </Panel>
          <Panel title="Room sizes">
            <Bars rows={stats.room_sizes.buckets.map((b) => ({ label: b.label, value: b.rooms }))} empty="No rooms yet." />
            <p className="mt-2 text-xs text-neutral-500">
              Average {stats.room_sizes.average} players · largest {stats.room_sizes.largest}
            </p>
          </Panel>
        </div>

        <Panel title="People">
          <div className="grid grid-cols-3 gap-3 text-center">
            <Mini label="Made a room" value={stats.people.hosts} />
            <Mini label="Joined someone's room" value={stats.people.joiners} />
            <Mini label="Came back another day" value={stats.people.returning} />
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            Joins are kept for good from the day the join log was switched on. Before that, only people who were still in a room when it was read are counted, and older rooms may show smaller sizes than they really had.
          </p>
        </Panel>

        <div className="grid gap-4 sm:grid-cols-2">
          <Panel title="Special Editions">
            <Rows
              rows={[
                ['Editions run', e.total],
                ['Voting now', e.voting],
                ['Running now', e.running],
                ['Ended', e.ended],
                ['Cash prizes waiting', e.prizes_pending],
                ['Cash prizes paid', e.prizes_paid],
              ]}
            />
          </Panel>
          <Panel title="Airtime and data rewards">
            <Rows
              rows={[
                ['Claims', rw.claims],
                ['Sent', rw.sent],
                ['Still sending', rw.processing],
                ['Failed', rw.failed],
                ['Airtime / data', `${rw.airtime} / ${rw.data}`],
                ['Naira sent', `₦${rw.naira_sent.toLocaleString('en-NG')}`],
              ]}
            />
          </Panel>
        </div>

        <Panel title="Latest rooms">
          <ul className="divide-y divide-neutral-800 text-sm">
            {stats.recent_rooms.map((r) => (
              <li key={r.code} className="flex items-center justify-between py-1.5">
                <span>
                  <span className="font-mono text-white">{r.code}</span> · {gameName(r.game_id)}
                </span>
                <span className="text-neutral-400">
                  up to {r.players} {r.players === 1 ? 'player' : 'players'} · {r.status} · {when(r.created_at)}
                </span>
              </li>
            ))}
            {stats.recent_rooms.length === 0 && <li className="py-2 text-neutral-500">No rooms yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
      <h2 className="mb-3 text-sm font-semibold text-white">{title}</h2>
      {children}
    </section>
  )
}

function Card({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-3">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="text-3xl font-bold text-white">{value}</p>
      <p className="text-xs text-neutral-500">{note}</p>
    </div>
  )
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-2xl font-bold text-white">{value}</p>
      <p className="text-xs text-neutral-400">{label}</p>
    </div>
  )
}

function Rows({ rows }: { rows: [string, string | number][] }) {
  return (
    <dl className="space-y-1 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between">
          <dt className="text-neutral-400">{label}</dt>
          <dd className="font-semibold text-white">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Bars({ rows, empty }: { rows: { label: string; value: number; note?: string }[]; empty: string }) {
  if (rows.length === 0) return empty ? <p className="text-sm text-neutral-500">{empty}</p> : null
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="flex justify-between">
            <span className="truncate pr-2">{r.label}</span>
            <span className="text-neutral-400">
              {r.value}
              {r.note ? ` · ${r.note}` : ''}
            </span>
          </div>
          <div className="mt-0.5 h-1.5 rounded-full bg-neutral-800">
            <div className="h-1.5 rounded-full bg-violet-500" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function DayChart({ rows }: { rows: DayRow[] }) {
  const [metric, setMetric] = useState<keyof Omit<DayRow, 'day'>>('visitors')
  const max = Math.max(1, ...rows.map((r) => r[metric]))
  const total = rows.reduce((n, r) => n + r[metric], 0)
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {METRICS.map((m) => (
          <button
            key={m.key}
            onClick={() => setMetric(m.key)}
            className={`rounded-full px-3 py-1 ${metric === m.key ? 'bg-violet-600 text-white' : 'bg-neutral-800 text-neutral-300'}`}
          >
            {m.label}
          </button>
        ))}
        <span className="ml-auto self-center text-neutral-500">{total} in this period</span>
      </div>
      <div className="flex h-32 items-end gap-px">
        {rows.map((r) => (
          <div
            key={r.day}
            title={`${r.day}: ${r[metric]}`}
            className="flex-1 rounded-t bg-violet-500/80"
            style={{ height: `${Math.max(r[metric] > 0 ? 4 : 1, (r[metric] / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-neutral-500">
        <span>{rows[0]?.day}</span>
        <span>{rows[rows.length - 1]?.day}</span>
      </div>
    </div>
  )
}
