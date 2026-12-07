import { useState } from 'react'
import { looksLikeEmail, rememberedEmail } from '../shared/email'
import { saveEmail } from '../shared/roomApi'

/** In the lobby: add or change the email your points are tied to, without leaving the room. */
export default function PlayerEmail({ roomCode, playerId, saved }: { roomCode: string; playerId: string; saved: boolean }) {
  const [editing, setEditing] = useState(false)
  const [email, setEmail] = useState(rememberedEmail)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    if (email.trim() && !looksLikeEmail(email)) return setError("That doesn't look like an email address.")
    setBusy(true)
    setError(null)
    try {
      await saveEmail(roomCode, playerId, email)
      setEditing(false)
    } catch {
      setError('Could not save it. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <p className="text-center text-xs text-neutral-500">
        {saved ? `Your points are tied to ${rememberedEmail() || 'your email'}. ` : 'Switching phone or browser? '}
        <button onClick={() => setEditing(true)} className="text-violet-300 hover:text-violet-200 underline underline-offset-2">
          {saved ? 'Change' : 'Add your email to keep your points'}
        </button>
      </p>
    )
  }

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 space-y-2">
      <label className="block text-sm font-medium text-neutral-300">Email (optional)</label>
      <div className="flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          placeholder="you@example.com"
          autoCapitalize="off"
          autoCorrect="off"
          className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-violet-400"
        />
        <button onClick={save} disabled={busy} className="rounded-xl bg-violet-500 hover:bg-violet-400 px-4 text-sm font-semibold text-white disabled:opacity-50">
          Save
        </button>
      </div>
      {error && <p className="text-xs text-rose-400">{error}</p>}
      <p className="text-xs text-neutral-500">It can be made up. Choose one only you would use and remember it, because your points are tied to it. We never save the address itself. Leave it empty to remove it.</p>
    </div>
  )
}
