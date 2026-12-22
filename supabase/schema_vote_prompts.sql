-- Themed prompts for Most Likely To and Would You Rather. Run once in the Supabase SQL Editor.
-- One row per generation, so the generate-vote-prompts function can limit how often a room (and the app) can ask.
-- Nobody can read or write this from the app: only the Edge Function (service role) can.

create table if not exists vote_prompt_usage (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  created_at timestamptz not null default now()
);

create index if not exists vote_prompt_usage_room_idx on vote_prompt_usage(room_code, created_at desc);
create index if not exists vote_prompt_usage_time_idx on vote_prompt_usage(created_at desc);

alter table vote_prompt_usage enable row level security;
-- No policies at all, on purpose.
