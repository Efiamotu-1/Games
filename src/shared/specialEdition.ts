import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { emailKey } from './email'
import type { Player } from './types'
import { PODIUM, editionResult, type Edition, type EditionResult, type PrizeRow } from '../../supabase/functions/_shared/prizeRanking'
import type { ResultRow } from './ranking'

export type { Edition, EditionResult }
export { isWinner } from '../../supabase/functions/_shared/prizeRanking'

export const naira = (amount: number) => `₦${amount.toLocaleString('en-NG')}`

/** How long an ended edition stays on screen, so its winner has time to claim. */
const SHOW_ENDED_MS = 3 * 86_400_000
const CHANGED = 'special-edition-changed'

/** Tells every part of the screen to look again, after an edition is started or ended. */
export const editionChanged = () => window.dispatchEvent(new Event(CHANGED))

/** This room's Special Edition: the running one, or the latest one if it ended recently. Null if there is none. */
export function useSpecialEdition(roomCode: string): Edition | null {
  const [edition, setEdition] = useState<Edition | null>(null)
  // While players are voting for games, look more often so the host sees the lock-in on everyone's screen quickly.
  const voting = edition?.status === 'voting'

  useEffect(() => {
    let cancelled = false
    function load() {
      supabase
        .from('special_editions')
        .select('*')
        .eq('room_code', roomCode)
        .order('started_at', { ascending: false })
        .limit(1)
        .then(({ data }) => {
          // The table may not exist yet (schema_special_edition.sql not run): that just means no edition.
          const latest = (data as Edition[] | null)?.[0] ?? null
          const recent = latest && (latest.status === 'running' || latest.status === 'voting' || Date.now() - Date.parse(latest.ended_at ?? latest.started_at) < SHOW_ENDED_MS)
          if (!cancelled) setEdition(recent ? latest : null)
        })
    }
    load()
    const timer = window.setInterval(load, voting ? 3000 : 8000)
    window.addEventListener(CHANGED, load)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.removeEventListener(CHANGED, load)
    }
  }, [roomCode, voting])

  return edition
}

/** The edition's own ranking from the room's results. */
export function rankEdition(rows: ResultRow[], edition: Edition): EditionResult {
  return editionResult(rows as unknown as PrizeRow[], edition)
}

/** pending / paid / rejected, or null if nobody has claimed it. */
export async function claimStatus(editionId: string): Promise<string | null> {
  const { data } = await supabase.rpc('prize_claim_status', { p_edition: editionId })
  return (data as string | null) ?? null
}

// ---- Things only the owner can do ----

/** Only the host who has added this email to their player can set up a Special Edition. */
export const OWNER_EMAIL = 'abani@kanda.co'

/**
 * Whether this player may run a Special Edition: they must be the host AND have added the owner's email in this room.
 * The email is only kept as a scrambled code, so it is compared the same way. (Email isn't proof of who someone is.
 * The owner passcode, checked on the server, is the real lock; the server checks both conditions again too.)
 */
export function useCanRunSpecialEdition(roomCode: string, self: Player | undefined): boolean {
  const [allowed, setAllowed] = useState(false)
  const isHost = !!self?.isHost
  const key = self?.emailKey
  useEffect(() => {
    if (!roomCode || !isHost || !key) return setAllowed(false)
    let cancelled = false
    emailKey(roomCode, OWNER_EMAIL).then((expected) => !cancelled && setAllowed(expected === key))
    return () => {
      cancelled = true
    }
  }, [roomCode, isHost, key])
  return allowed
}

const PASSCODE_KEY = 'party-arcade-owner-passcode'

export function savedPasscode(): string {
  try {
    return localStorage.getItem(PASSCODE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function rememberPasscode(passcode: string): void {
  try {
    localStorage.setItem(PASSCODE_KEY, passcode)
  } catch {
    // Not saved: the passcode is asked for again next time.
  }
}

export function forgetPasscode(): void {
  try {
    localStorage.removeItem(PASSCODE_KEY)
  } catch {
    // Nothing was saved.
  }
}

export async function ask<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  // A refusal comes back as an error response with the reason in its body.
  const reason = (data as { error?: string } | null)?.error ?? (await readReason(error))
  if (reason) throw new Error(reason)
  if (error) throw new Error('Could not reach the server. Check your connection and try again.')
  return data as T
}

async function call(name: string, body: Record<string, unknown>): Promise<void> {
  await ask(name, body)
}

async function readReason(error: unknown): Promise<string | null> {
  const response = (error as { context?: Response } | null)?.context
  if (!response || typeof response.json !== 'function') return null
  try {
    return ((await response.json()) as { error?: string }).error ?? null
  } catch {
    return null
  }
}

export interface EditionRules {
  title: string
  message: string
  prize: number
  games: string[]
  maxGames: number
  minPlayers: number
  scoring: 'standard' | 'podium'
  /** Players vote for the games first, and the host locks in the top ones. `games` is ignored. */
  voting?: boolean
}

export async function startEdition(passcode: string, roomCode: string, playerId: string, rules: EditionRules): Promise<void> {
  await call('special-edition', { action: 'create', passcode, roomCode, playerId, ...rules })
  try {
    localStorage.setItem(PASSCODE_KEY, passcode)
  } catch {
    // Not saved: the passcode is asked for again next time.
  }
  editionChanged()
}

/** The host locks in the voted games: the edition starts now, and only these games can be played. */
export async function lockEdition(passcode: string, editionId: string, playerId: string, games: string[]): Promise<void> {
  await call('special-edition', { action: 'lock', passcode, editionId, playerId, games })
  editionChanged()
}

export async function endEdition(passcode: string, editionId: string, playerId: string): Promise<void> {
  await call('special-edition', { action: 'end', passcode, editionId, playerId })
  editionChanged()
}

export interface Bank {
  name: string
  code: string
}

export interface ClaimDetails {
  bankName: string
  /** From the bank list. Missing when automatic payment is not available and the bank was typed. */
  bankCode?: string
  accountNumber: string
  accountName: string
}

/** The banks the prize can be sent to, or null if automatic payment is not available and the bank is typed. */
export async function fetchBanks(): Promise<Bank[] | null> {
  const { banks } = await ask<{ banks: Bank[] | null }>('claim-prize', { action: 'banks' })
  return banks
}

/** Who owns this account, as the bank says. */
export async function resolveAccount(editionId: string, own: string[], bankCode: string, bankName: string, accountNumber: string): Promise<string> {
  const { accountName } = await ask<{ accountName: string }>('claim-prize', { action: 'resolve', editionId, ownKeys: own, bankCode, bankName, accountNumber })
  return accountName
}

/** Claims the prize. Says where it stands: paid, processing (on its way) or pending (the host pays it by hand). */
export async function submitClaim(editionId: string, own: string[], details: ClaimDetails): Promise<string> {
  const { status } = await ask<{ status: string }>('claim-prize', { action: 'claim', editionId, ownKeys: own, ...details })
  editionChanged()
  return status
}

// ---- Free airtime or data for everyone who played ----

export type RewardNetwork = 'mtn' | 'airtel' | 'glo' | '9mobile'
export const REWARD_NETWORKS: { id: RewardNetwork; label: string }[] = [
  { id: 'mtn', label: 'MTN' },
  { id: 'airtel', label: 'Airtel' },
  { id: 'glo', label: 'Glo' },
  { id: '9mobile', label: '9mobile' },
]
export interface DataBundle {
  code: string
  name: string
}

/** Whether rewards are switched on, and what each one is worth (naira). */
export async function rewardInfo(): Promise<{ enabled: boolean; amount: number }> {
  return ask<{ enabled: boolean; amount: number }>('claim-reward', { action: 'info' })
}

/** The data bundles a network has at exactly the reward price. */
export async function rewardBundles(network: RewardNetwork): Promise<DataBundle[]> {
  return (await ask<{ bundles: DataBundle[] }>('claim-reward', { action: 'bundles', network })).bundles
}

/** sent / processing / failed / pending, or null if this player has not claimed. Never says which number it went to. */
export async function rewardStatus(editionId: string, own: string[]): Promise<string | null> {
  const { data } = await supabase.rpc('reward_claim_status', { p_edition: editionId, p_keys: own })
  return (data as string | null) ?? null
}

export interface RewardChoice {
  kind: 'airtime' | 'data'
  network: RewardNetwork
  phone: string
  /** Data only. */
  variationCode?: string
}

/** Asks for the reward to be sent. Throws with a reason the player can read if it cannot be. */
export async function claimReward(editionId: string, own: string[], choice: RewardChoice): Promise<{ status: string; phone: string }> {
  const out = await ask<{ status: string; phone: string }>('claim-reward', { action: 'claim', editionId, ownKeys: own, ...choice })
  editionChanged()
  return out
}

/** Asks what became of a reward that was still on its way. */
export async function checkReward(editionId: string, own: string[]): Promise<string | null> {
  return (await ask<{ status: string | null }>('claim-reward', { action: 'check', editionId, ownKeys: own })).status
}

/** What a Special Edition says about its own scoring, for the rules line. */
export const scoringText = (scoring: Edition["scoring"]) =>
  scoring === 'podium' ? `Points per game: ${PODIUM.map((p, i) => `${['1st', '2nd', '3rd', '4th'][i]} ${p}`).join(', ')}, then 1.` : 'Points per game: 1 for playing, plus 1 for each player you beat.'
