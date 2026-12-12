-- Lets the host mute a player in the room chat. Run once in the Supabase SQL Editor, after schema_chat.sql.

alter table room_players add column if not exists muted boolean not null default false;

-- A muted player can't post, even if they bypass the app.
drop policy if exists "room_messages insertable" on room_messages;
create policy "room_messages insertable" on room_messages
  for insert with check (
    not exists (select 1 from room_players p where p.id = room_messages.player_id and p.muted)
  );
