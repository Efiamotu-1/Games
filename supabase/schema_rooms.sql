-- Rooms that move between games. Run once in the Supabase SQL Editor.
--
-- Games clear this table before they start, but without a delete policy the request silently removes nothing, so
-- one game's rows would still be there when the room moves on to the next game.
drop policy if exists "race_progress is publicly deletable" on race_progress;
create policy "race_progress is publicly deletable" on race_progress
  for delete using (true);
