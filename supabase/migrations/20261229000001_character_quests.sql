-- Quests a character has finished, mirrored from the local `character_quests`
-- table. Keyed naturally by (character, quest), so two devices ticking the same
-- quest write the same row. `quest_id` is a bare number in whichever dataset
-- the player uses and deliberately references nothing.
--
-- Ships in the same release as `sync_characters` under protocol 5, so it needs
-- no bump of its own.

create table if not exists public.sync_character_quests (
  account_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  character_key text   not null,
  quest_id      bigint not null,
  done_at       bigint not null default 0,
  updated_at    bigint not null,
  origin_device text   not null default '',
  deleted_at    timestamptz,
  seq           bigint not null,
  server_time   timestamptz not null,
  primary key (account_id, character_key, quest_id),
  foreign key (account_id, character_key)
    references public.sync_characters (account_id, key) on delete cascade
);

create index if not exists sync_character_quests_cursor_idx
  on public.sync_character_quests (account_id, server_time);

drop trigger if exists sync_character_quests_stamp on public.sync_character_quests;
create trigger sync_character_quests_stamp before insert or update on public.sync_character_quests
  for each row execute function public.sync_stamp_row();

drop trigger if exists sync_character_quests_poke on public.sync_character_quests;
create trigger sync_character_quests_poke after insert or update on public.sync_character_quests
  for each row execute function public.sync_poke();

alter table public.sync_character_quests enable row level security;

drop policy if exists sync_character_quests_own on public.sync_character_quests;
create policy sync_character_quests_own on public.sync_character_quests for all to authenticated
  using (account_id = (select auth.uid()))
  with check (account_id = (select auth.uid()));

grant select, insert, update, delete on public.sync_character_quests to authenticated;
