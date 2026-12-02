-- AI-written scenes for Phantom Witness. Run in the Supabase SQL Editor.
-- Rows are written only by the generate-scenes Edge Function (service role); everyone can read them.
--
-- A scene is the setting and story of one round: where it happens, what the vehicle, cargo, display and signal
-- are called, the palette and time of day, and the detective's opening line. The game builds each one from a
-- fixed set of procedural 3D pieces, so a scene can only ever pick from things the game knows how to draw. If this
-- table is empty, or can't be reached, the game plays the scenes built into it.

create table if not exists phantom_scenes (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  spec jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists phantom_scenes_day_idx on phantom_scenes(day);

alter table phantom_scenes enable row level security;

drop policy if exists "phantom_scenes readable" on phantom_scenes;
create policy "phantom_scenes readable" on phantom_scenes
  for select using (true);

-- No insert/update/delete policy on purpose: the anon key can't write here.

-- ---------------------------------------------------------------------------------------------
-- OPTIONAL: write tomorrow's scenes every night, one setting at a time, a few minutes apart (this stays inside
-- Edge Function time limits) and after the trivia jobs, which start at 21:00 UTC. Deploy the function first:
--   supabase functions deploy generate-scenes --no-verify-jwt
-- It uses the same secrets as generate-trivia (GEMINI_API_KEY, CRON_SECRET), so there is nothing new to set.
-- Replace YOUR-CRON-SECRET with the value of your CRON_SECRET secret, then run this once. Running it again
-- updates the existing jobs.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  settings text[] := array['rooftop','dock','platform'];
  i int;
begin
  for i in 1..array_length(settings, 1) loop
    perform cron.schedule(
      'phantom-scenes-' || settings[i],
      (30 + (i - 1) * 5) || ' 21 * * *',
      format(
        $job$select net.http_post(
          url := 'https://sxvftcevakpassorpwcc.supabase.co/functions/v1/generate-scenes',
          headers := '{"Content-Type": "application/json", "x-cron-secret": "YOUR-CRON-SECRET"}'::jsonb,
          body := '{"setting": "%s"}'::jsonb
        )$job$, settings[i]));
  end loop;
end $$;
-- ---------------------------------------------------------------------------------------------
