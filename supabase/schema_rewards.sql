-- Free airtime or data for everyone who played a Special Edition, paid through the Flutterwave Bills API. Run once in the Supabase SQL
-- Editor, after schema_special_edition.sql.
--
-- Phone numbers are private: this table has no policies, so the app's key can neither read nor write it. Only the
-- claim-reward Edge Function (service role) can.
--
-- Claim states:
--   pending     collected: the player's network, number and choice are saved and nobody has sent it yet. This is the
--               state every claim is left in while rewards are collect-only (the default): send it by hand, then mark it sent.
--   processing  sent to Flutterwave, no final answer yet. Do NOT also send it by hand until you have checked Flutterwave.
--   sent        Flutterwave delivered it.
--   failed      refused (wrong number, low wallet ...). The player may try again. See note.

create table if not exists reward_claims (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references special_editions(id) on delete cascade,
  room_code text not null,
  -- The key the ranking knows the player by, and every key their results were written under.
  player_key text not null,
  aliases text[] not null default '{}',
  nickname text not null,
  phone text not null,
  kind text not null check (kind in ('airtime', 'data')),
  network text not null check (network in ('mtn', 'airtel', 'glo', '9mobile')),
  bundle_code text not null default '',
  bundle_name text not null default '',
  amount int not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'sent', 'failed')),
  -- What happened, in plain words, for you to read.
  note text not null default '',
  -- The reference Flutterwave knows the latest try by (a new one for each try), and how many tries there have been.
  request_id text not null default '',
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  -- One reward per player, and one per phone number, per edition.
  unique (edition_id, player_key),
  unique (edition_id, phone)
);

alter table reward_claims enable row level security;

-- The app may ask only whether the reward for these keys was claimed, never the number it went to.
create or replace function reward_claim_status(p_edition uuid, p_keys text[])
returns text
language sql stable security definer set search_path = public as $$
  select status from reward_claims where edition_id = p_edition and (player_key = any(p_keys) or aliases && p_keys) limit 1
$$;
grant execute on function reward_claim_status(uuid, text[]) to anon, authenticated;

-- ---- Seeing what was sent ----
--   select c.created_at, e.title, c.nickname, c.phone, c.kind, c.network, c.bundle_name, c.amount, c.status, c.note, c.request_id
--     from reward_claims c join special_editions e on e.id = c.edition_id order by c.created_at desc;
--   Cost so far per edition:  select edition_id, count(*), sum(amount) from reward_claims where status in ('sent','processing') group by 1;
--   To send by hand: every claim still waiting to be sent, oldest first
--     select c.id, c.created_at, c.room_code, c.nickname, c.network, c.phone, c.kind, c.amount, c.note
--       from reward_claims c where c.status = 'pending' order by c.created_at;
--   Then, once sent:  update reward_claims set status = 'sent', sent_at = now() where id = '<the id above>';
