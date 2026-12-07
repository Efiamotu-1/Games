-- Daily ranking across every game a room plays. Run once in the Supabase SQL Editor, after schema_rooms.sql.

-- An id that stays with a player's browser, so leaving and rejoining doesn't split their points.
alter table room_players add column if not exists device_id text;

-- One row per player per game played.
create table if not exists game_results (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references rooms(code) on delete cascade,
  -- Identifies one game played; a device writing the same result twice is ignored.
  session text not null,
  game_id text not null,
  -- Days run midnight to midnight in Lagos, decided by the server's clock.
  day date not null default ((now() at time zone 'Africa/Lagos')::date),
  player_id text not null,
  player_key text not null,
  nickname text not null,
  placement int not null check (placement >= 1),
  players int not null check (players >= 2),
  points int not null check (points between 1 and 50),
  created_at timestamptz not null default now(),
  unique (room_code, session, player_id)
);

create index if not exists game_results_room_day_idx on game_results(room_code, day);

alter table game_results enable row level security;

drop policy if exists "game_results readable" on game_results;
create policy "game_results readable" on game_results for select using (true);
drop policy if exists "game_results insertable" on game_results;
create policy "game_results insertable" on game_results for insert with check (true);

do $$
begin
  alter publication supabase_realtime add table game_results;
exception when duplicate_object then null;
end $$;
