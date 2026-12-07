-- Optional email so a player's points follow them across browsers and devices. Run once in the Supabase SQL Editor,
-- after schema_ranking.sql.
--
-- The email address itself is never stored: only a scrambled code made from it (and the room code) in the
-- player's browser.

alter table room_players add column if not exists email_key text;

-- The browser a result came from, so points earned there before an email was added can be moved to it.
alter table game_results add column if not exists device_key text;
