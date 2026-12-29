import { ask } from './specialEdition'

export interface DayRow {
  day: string
  visitors: number
  rooms: number
  players: number
  games: number
}

export interface OwnerStats {
  generated_at: string
  days: number
  totals: {
    rooms: number
    players: number
    games: number
    messages: number
    visits: number
    visitors: number
    tracking_since: string | null
  }
  by_day: DayRow[]
  games: { game_id: string; plays: number; players: number }[]
  countries: { country: string; visitors: number }[]
  cities: { city: string; country: string; visitors: number }[]
  sources: { source: string; visitors: number }[]
  devices: { device: string; visitors: number }[]
  kinds: { kind: string; visitors: number }[]
  room_sizes: { average: number; largest: number; buckets: { label: string; rooms: number }[] }
  people: { hosts: number; joiners: number; returning: number }
  editions: { total: number; voting: number; running: number; ended: number; prizes_pending: number; prizes_paid: number }
  rewards: { claims: number; sent: number; processing: number; failed: number; airtime: number; data: number; naira_sent: number }
  recent_rooms: { code: string; game_id: string; status: string; created_at: string; players: number }[]
}

/** The owner's numbers. The server checks the passcode; a wrong one throws with the reason. */
export function loadOwnerStats(passcode: string, days: number): Promise<OwnerStats> {
  return ask<OwnerStats>('owner-stats', { passcode, days })
}
