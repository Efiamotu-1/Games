-- Word Blitz: AI-generated daily rack, plus the room leaderboard entry type. Run in the Supabase SQL Editor.
-- Rows are written only by the generate-word-blitz Edge Function (service role); everyone can read them.

create table if not exists word_blitz_daily (
  day date primary key,
  letters text not null check (letters ~ '^[a-z]{9}$'),
  seed_word text not null,
  theme text not null,
  theme_words jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table word_blitz_daily enable row level security;

drop policy if exists "word_blitz_daily readable" on word_blitz_daily;
create policy "word_blitz_daily readable" on word_blitz_daily
  for select using (true);

-- Let the room leaderboard store Word Blitz results.
alter table room_leaderboard drop constraint if exists room_leaderboard_entry_type_check;
alter table room_leaderboard add constraint room_leaderboard_entry_type_check
  check (entry_type in ('race', 'tournament', 'categories', 'word-blitz'));

-- ---------------------------------------------------------------------------------------------
-- OPTIONAL: prepare tomorrow's rack every night at 21:50 UTC (22:50 in Lagos).
-- Replace YOUR-CRON-SECRET with the value of your CRON_SECRET secret, then run it once.
-- (Better: copy the secret from an existing job instead of pasting it, as with the trivia jobs.)

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'word-blitz-daily',
  '50 21 * * *',
  $job$select net.http_post(
    url := 'https://sxvftcevakpassorpwcc.supabase.co/functions/v1/generate-word-blitz',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "YOUR-CRON-SECRET"}'::jsonb,
    body := '{}'::jsonb
  )$job$);
-- ---------------------------------------------------------------------------------------------
