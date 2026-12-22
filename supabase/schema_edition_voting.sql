-- Special Edition voting: before an edition starts, every player in the room votes for up to 3 games, everyone sees the
-- ranking, and the host locks in the top ones. Run once in the Supabase SQL Editor, after schema_special_edition.sql.

-- An edition can now be 'voting' (players choosing games) before it is 'running'.
alter table special_editions drop constraint if exists special_editions_status_check;
alter table special_editions add constraint special_editions_status_check check (status in ('voting', 'running', 'ended'));

-- A room can still only have one edition going at a time, whether it is voting or running.
drop index if exists special_editions_one_running;
create unique index if not exists special_editions_one_active on special_editions(room_code) where status in ('voting', 'running');

-- One row per player per game they voted for. Only the edition-vote Edge Function writes here (it checks the player is
-- in the room and has at most 3 votes), so the app's key can read but not write.
create table if not exists edition_votes (
  edition_id uuid not null references special_editions(id) on delete cascade,
  player_id text not null,
  game_id text not null,
  created_at timestamptz not null default now(),
  primary key (edition_id, player_id, game_id)
);

alter table edition_votes enable row level security;
drop policy if exists "edition_votes readable" on edition_votes;
create policy "edition_votes readable" on edition_votes for select using (true);
