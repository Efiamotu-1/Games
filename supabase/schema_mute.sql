-- Lets the host mute a player's voice in the room call. Run once in the Supabase SQL Editor.

alter table room_players add column if not exists muted boolean not null default false;

-- If an earlier version of this file was run, put the chat insert rule back to how schema_chat.sql had it.
drop policy if exists "room_messages insertable" on room_messages;
create policy "room_messages insertable" on room_messages
  for insert with check (true);
