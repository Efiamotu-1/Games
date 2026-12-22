-- Special Edition: a promotion the host switches on in a room, with its own rules, its own ranking and one prize for
-- the winner. Run once in the Supabase SQL Editor, after schema_ranking.sql and schema_player_email.sql.
--
-- You fund the prize; players pay nothing. Editions are created and ended only by the special-edition Edge Function,
-- which needs your owner passcode, so no ordinary host can set up a prize you would then owe.

create table if not exists special_editions (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  title text not null default 'Special Edition',
  -- Shown under the prize, e.g. "Thank you for playing with us!".
  message text not null default '',
  -- Naira, paid to the winner.
  prize int not null check (prize > 0),
  -- The games that count (and can be picked) during the edition. Empty means any game.
  games text[] not null default '{}',
  -- It ends after this many games. 0 means it runs until the host ends it.
  max_games int not null default 0 check (max_games between 0 and 50),
  -- No winner unless at least this many different players took part.
  min_players int not null default 3 check (min_players between 2 and 12),
  -- standard: 1 point for playing plus 1 for each player you beat. podium: 10, 6, 4, 2 for 1st to 4th, 1 after.
  scoring text not null default 'standard' check (scoring in ('standard', 'podium')),
  status text not null default 'running' check (status in ('running', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create index if not exists special_editions_room_idx on special_editions(room_code, started_at desc);
-- A room can only have one edition running at a time.
create unique index if not exists special_editions_one_running on special_editions(room_code) where status = 'running';

alter table special_editions enable row level security;
drop policy if exists "special_editions readable" on special_editions;
create policy "special_editions readable" on special_editions for select using (true);
-- No insert/update/delete policy on purpose: only the Edge Function (service role) can change editions.

-- Claims. Bank details are private: nobody can read this table from the app.
create table if not exists prize_claims (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references special_editions(id) on delete cascade,
  room_code text not null,
  player_key text not null,
  nickname text not null,
  amount int not null,
  bank_name text not null,
  account_number text not null,
  account_name text not null,
  -- pending: waiting for you. paid: sent. rejected: not valid (delete the row to let the real winner claim again).
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  -- Set when players tied for first, so you can decide who is paid.
  note text not null default '',
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  -- One claim per edition.
  unique (edition_id)
);

alter table prize_claims enable row level security;
-- No policies at all: the app's key can neither read nor write this table. Only the Edge Function (service role) can.

-- The app may ask only whether an edition's prize has been claimed, never who by or where it was sent.
create or replace function prize_claim_status(p_edition uuid)
returns text
language sql stable security definer set search_path = public as $$
  select status from prize_claims where edition_id = p_edition
$$;
grant execute on function prize_claim_status(uuid) to anon, authenticated;

-- ---- Seeing and paying claims ----
--   select c.created_at, e.title, c.room_code, c.nickname, c.amount, c.bank_name, c.account_number, c.account_name, c.status, c.note, c.id
--     from prize_claims c join special_editions e on e.id = c.edition_id order by c.created_at desc;
--   update prize_claims set status = 'paid', paid_at = now() where id = '<the claim id>';
