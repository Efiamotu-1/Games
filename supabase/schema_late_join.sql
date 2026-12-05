-- Lets people join a room after its game has started. Run once in the Supabase SQL Editor.
-- A late joiner is marked as waiting and sits out until the next round or game begins.

alter table room_players add column if not exists waiting boolean not null default false;

create or replace function admit_waiting_players() returns trigger
language plpgsql as $$
begin
  if new.round_number is distinct from old.round_number
     or new.started_at is distinct from old.started_at
     or (new.status = 'lobby' and old.status is distinct from 'lobby') then
    update room_players set waiting = false where room_code = new.code and waiting;
  end if;
  return new;
end $$;

drop trigger if exists rooms_admit_waiting_players on rooms;
create trigger rooms_admit_waiting_players
  after update on rooms
  for each row execute function admit_waiting_players();
