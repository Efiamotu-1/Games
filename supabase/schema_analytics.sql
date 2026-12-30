-- Owner stats: a log of visits (with country and city from Vercel) plus one function that adds everything up for the
-- owner-only /owner page. Run once in the Supabase SQL Editor.
--
-- No IP address is ever stored. Vercel works out country/region/city from the IP on its side and hands them to
-- /api/geo; only those three words are saved, next to a random id that lives in the visitor's browser.

create table if not exists visits (
  id uuid primary key default gen_random_uuid(),
  device_id text not null check (char_length(device_id) between 1 and 64),
  country text check (char_length(country) <= 2),
  region text check (char_length(region) <= 60),
  city text check (char_length(city) <= 80),
  -- Which kind of page they landed on first.
  kind text not null default 'home' check (kind in ('home', 'room', 'solo')),
  -- Where they came from: a ?ref= tag, the referring site, or 'direct'.
  source text check (char_length(source) <= 80),
  device text check (device in ('mobile', 'desktop')),
  created_at timestamptz not null default now()
);

create index if not exists visits_created_idx on visits(created_at);
create index if not exists visits_device_idx on visits(device_id);

alter table visits enable row level security;
-- The app may add a visit but never read any back; only the owner-stats function (service role) reads them.
drop policy if exists "visits insert only" on visits;
create policy "visits insert only" on visits for insert with check (true);

-- Every time someone joins a room, one row is kept here for good. room_players loses a row the moment a player leaves,
-- so on its own it can't say how big a room once was.
create table if not exists room_joins (
  id uuid primary key default gen_random_uuid(),
  room_code text not null check (char_length(room_code) <= 12),
  player_id text not null check (char_length(player_id) <= 64),
  device_id text check (char_length(device_id) <= 64),
  is_host boolean not null default false,
  joined_at timestamptz not null default now()
);

create index if not exists room_joins_room_idx on room_joins(room_code);

alter table room_joins enable row level security;
drop policy if exists "room_joins insert only" on room_joins;
create policy "room_joins insert only" on room_joins for insert with check (true);

-- Everyone who has joined a room: the current players plus the permanent log. Only the owner function reads it.
create or replace view all_joins with (security_invoker = true) as
  select room_code, coalesce(device_id, id) as who, is_host, joined_at from room_players
  union all
  select room_code, coalesce(device_id, player_id) as who, is_host, joined_at from room_joins;
revoke all on all_joins from public, anon, authenticated;
grant select on all_joins to service_role;

-- Everything the owner page shows, in one call. Only the owner-stats Edge Function (service role) may run it.
create or replace function owner_stats(p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n_days int := greatest(1, least(coalesce(p_days, 30), 180));
  today date := (now() at time zone 'Africa/Lagos')::date;
  totals jsonb;
  by_day jsonb;
  games jsonb;
  countries jsonb;
  cities jsonb;
  sources jsonb;
  devices jsonb;
  kinds jsonb;
  room_sizes jsonb;
  people jsonb;
  editions jsonb;
  rewards jsonb;
  recent jsonb;
begin
  select jsonb_build_object(
    'rooms', (select count(*) from rooms),
    'players', (select count(distinct who) from all_joins),
    'games', (select count(*) from (select distinct room_code, session from game_results) g),
    'messages', (select count(*) from room_messages),
    'visits', (select count(*) from visits),
    'visitors', (select count(distinct device_id) from visits),
    'tracking_since', (select min(created_at) from visits)
  ) into totals;

  with d as (
    select generate_series(today - (n_days - 1), today, interval '1 day')::date as day
  ),
  v as (
    select (created_at at time zone 'Africa/Lagos')::date as day, count(distinct device_id) as n
    from visits group by 1
  ),
  r as (
    select (created_at at time zone 'Africa/Lagos')::date as day, count(*) as n from rooms group by 1
  ),
  p as (
    select (joined_at at time zone 'Africa/Lagos')::date as day, count(distinct who) as n
    from all_joins group by 1
  ),
  g as (
    select (t at time zone 'Africa/Lagos')::date as day, count(*) as n
    from (select min(created_at) as t from game_results group by room_code, session) s group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'day', d.day,
    'visitors', coalesce(v.n, 0),
    'rooms', coalesce(r.n, 0),
    'players', coalesce(p.n, 0),
    'games', coalesce(g.n, 0)
  ) order by d.day), '[]'::jsonb)
  into by_day
  from d left join v on v.day = d.day left join r on r.day = d.day left join p on p.day = d.day left join g on g.day = d.day;

  select coalesce(jsonb_agg(x order by x.plays desc), '[]'::jsonb) into games from (
    select game_id, count(distinct (room_code, session)) as plays, count(distinct player_key) as players
    from game_results group by game_id
  ) x;

  select coalesce(jsonb_agg(x order by x.visitors desc), '[]'::jsonb) into countries from (
    select country, count(distinct device_id) as visitors from visits
    where coalesce(country, '') <> '' group by country order by 2 desc limit 15
  ) x;

  select coalesce(jsonb_agg(x order by x.visitors desc), '[]'::jsonb) into cities from (
    select city, country, count(distinct device_id) as visitors from visits
    where coalesce(city, '') <> '' group by city, country order by 3 desc limit 15
  ) x;

  select coalesce(jsonb_agg(x order by x.visitors desc), '[]'::jsonb) into sources from (
    select coalesce(nullif(source, ''), 'direct') as source, count(distinct device_id) as visitors from visits
    group by 1 order by 2 desc limit 10
  ) x;

  select coalesce(jsonb_agg(x order by x.visitors desc), '[]'::jsonb) into devices from (
    select coalesce(device, 'unknown') as device, count(distinct device_id) as visitors from visits group by 1
  ) x;

  select coalesce(jsonb_agg(x order by x.visitors desc), '[]'::jsonb) into kinds from (
    select kind, count(distinct device_id) as visitors from visits group by 1
  ) x;

  -- A player who leaves a room is deleted from room_players, so a finished room soon looks empty. Each finished game
  -- remembers how many played it (game_results.players), so a room's size is the larger of who is there now and the
  -- most who ever played a game in it.
  with cur as (
    select room_code, count(distinct who) as n from all_joins group by 1
  ),
  peak as (
    select room_code, max(players) as n from game_results group by 1
  ),
  s as (
    select coalesce(c.room_code, k.room_code) as room_code, greatest(coalesce(c.n, 0), coalesce(k.n, 0)) as n
    from cur c full join peak k on k.room_code = c.room_code
  )
  select jsonb_build_object(
    'average', coalesce(round(avg(n)::numeric, 1), 0),
    'largest', coalesce(max(n), 0),
    'buckets', jsonb_build_array(
      jsonb_build_object('label', '1 player', 'rooms', count(*) filter (where n = 1)),
      jsonb_build_object('label', '2-3', 'rooms', count(*) filter (where n between 2 and 3)),
      jsonb_build_object('label', '4-6', 'rooms', count(*) filter (where n between 4 and 6)),
      jsonb_build_object('label', '7-11', 'rooms', count(*) filter (where n between 7 and 11)),
      jsonb_build_object('label', '12+', 'rooms', count(*) filter (where n >= 12))
    )
  ) into room_sizes from s;

  select jsonb_build_object(
    'hosts', (select count(distinct who) from all_joins where is_host),
    'joiners', (select count(distinct who) from all_joins where not is_host),
    'returning', (
      select count(*) from (
        select who from all_joins
        group by 1 having count(distinct (joined_at at time zone 'Africa/Lagos')::date) > 1
      ) t
    )
  ) into people;

  select jsonb_build_object(
    'total', count(*),
    'voting', count(*) filter (where status = 'voting'),
    'running', count(*) filter (where status = 'running'),
    'ended', count(*) filter (where status = 'ended'),
    'prizes_pending', (select count(*) from prize_claims where status = 'pending'),
    'prizes_paid', (select count(*) from prize_claims where status = 'paid')
  ) into editions from special_editions;

  select jsonb_build_object(
    'claims', count(*),
    'sent', count(*) filter (where status = 'sent'),
    'processing', count(*) filter (where status = 'processing'),
    'failed', count(*) filter (where status = 'failed'),
    'airtime', count(*) filter (where kind = 'airtime'),
    'data', count(*) filter (where kind = 'data'),
    'naira_sent', coalesce(sum(amount) filter (where status = 'sent'), 0)
  ) into rewards from reward_claims;

  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) into recent from (
    select r.code, r.game_id, r.status, r.created_at,
           greatest(
             (select count(distinct j.who) from all_joins j where j.room_code = r.code),
             coalesce((select max(g.players) from game_results g where g.room_code = r.code), 0)
           ) as players
    from rooms r order by r.created_at desc limit 12
  ) x;

  return jsonb_build_object(
    'generated_at', now(),
    'days', n_days,
    'totals', totals,
    'by_day', by_day,
    'games', games,
    'countries', countries,
    'cities', cities,
    'sources', sources,
    'devices', devices,
    'kinds', kinds,
    'room_sizes', room_sizes,
    'people', people,
    'editions', editions,
    'rewards', rewards,
    'recent_rooms', recent
  );
end;
$$;

revoke all on function owner_stats(int) from public, anon, authenticated;
grant execute on function owner_stats(int) to service_role;
