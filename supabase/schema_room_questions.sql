-- A large, ever-growing bank of trivia for MULTIPLAYER rooms only. Run in the Supabase SQL Editor.
-- Daily Trivia keeps using generated_questions; nothing here touches it.
--
-- Rows are written only by the generate-room-trivia Edge Function (service role); everyone can read them.
-- Each question belongs to one subtopic and one "subject" (the specific thing it asks about). A subject is only
-- ever used once per category, so the bank grows wider instead of asking about the same facts again.

create table if not exists room_questions (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  subtopic text not null,
  difficulty text not null check (difficulty in ('normal', 'expert')),
  subject text not null,
  subject_key text not null,
  text text not null,
  answer text not null,
  wrong jsonb not null,
  created_at timestamptz not null default now(),
  unique (category, subject_key)
);

create index if not exists room_questions_category_idx on room_questions(category, difficulty);
create index if not exists room_questions_subtopic_idx on room_questions(category, subtopic);

alter table room_questions enable row level security;

drop policy if exists "room_questions readable" on room_questions;
create policy "room_questions readable" on room_questions
  for select using (true);

-- No insert/update/delete policy on purpose: the anon key can't write here.

-- The host draws a random set for a game. Excludes questions this host has seen recently.
create or replace function sample_room_questions(
  p_difficulty text,
  p_categories text[],
  p_exclude uuid[],
  p_limit int
) returns setof room_questions
language sql stable as $$
  select * from room_questions
  where (p_difficulty = 'mixed' or difficulty = p_difficulty)
    and (coalesce(array_length(p_categories, 1), 0) = 0 or category = any (p_categories))
    and not (id = any (coalesce(p_exclude, '{}')))
  order by random()
  limit least(greatest(p_limit, 1), 500)
$$;

-- Every player loads exactly the questions the host picked.
create or replace function get_room_questions(p_ids uuid[])
returns setof room_questions
language sql stable as $$
  select * from room_questions where id = any (p_ids) order by id
$$;

-- ---------------------------------------------------------------------------------------------
-- OPTIONAL: grow the bank every night. One category every 5 minutes from 20:00 UTC, each run adding about 16
-- new questions in that category (more or less when the model skips ones it isn't sure about).
-- Replace YOUR-CRON-SECRET with the value of your CRON_SECRET secret, then run it once. Running it again
-- updates the existing jobs.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  cats text[] := array['Science','History','Geography','Mathematics','Technology','Sports','Pop Culture','Literature','Nigeria'];
  i int;
begin
  for i in 1..array_length(cats, 1) loop
    perform cron.schedule(
      'room-trivia-' || lower(replace(cats[i], ' ', '-')),
      ((i - 1) * 5) || ' 20 * * *',
      format(
        $job$select net.http_post(
          url := 'https://sxvftcevakpassorpwcc.supabase.co/functions/v1/generate-room-trivia',
          headers := '{"Content-Type": "application/json", "x-cron-secret": "YOUR-CRON-SECRET"}'::jsonb,
          body := '{"category": "%s"}'::jsonb
        )$job$, cats[i]));
  end loop;
end $$;
-- ---------------------------------------------------------------------------------------------
