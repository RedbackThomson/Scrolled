-- Saved characters, mirrored from the local `characters` table.
--
-- `key` is client-minted so a character made offline converges on one row; the
-- name is the user-visible identity, so a same-name insert under another key is
-- a merge signal rather than a duplicate. `job_id` is a number in whichever
-- dataset the player uses and deliberately references nothing.
--
-- Protocol bumps to 5: a v4 client rejects any pull page naming an entity it
-- doesn't know, so older clients must update before characters reach them.

create table if not exists public.sync_characters (
  account_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  key           text   not null,
  name          text   not null,
  job_id        int,
  level         int    not null default 1,
  stat_str      int,
  stat_dex      int,
  stat_int      int,
  stat_luk      int,
  color         text,
  last_used_at  bigint not null default 0,
  created_at    bigint not null,
  updated_at    bigint not null,
  origin_device text   not null default '',
  deleted_at    timestamptz,
  seq           bigint not null,
  server_time   timestamptz not null,
  primary key (account_id, key)
);

create unique index if not exists sync_characters_name_uniq
  on public.sync_characters (account_id, name)
  where deleted_at is null;

create index if not exists sync_characters_cursor_idx
  on public.sync_characters (account_id, server_time);

drop trigger if exists sync_characters_stamp on public.sync_characters;
create trigger sync_characters_stamp before insert or update on public.sync_characters
  for each row execute function public.sync_stamp_row();

drop trigger if exists sync_characters_poke on public.sync_characters;
create trigger sync_characters_poke after insert or update on public.sync_characters
  for each row execute function public.sync_poke();

alter table public.sync_characters enable row level security;

drop policy if exists sync_characters_own on public.sync_characters;
create policy sync_characters_own on public.sync_characters for all to authenticated
  using (account_id = (select auth.uid()))
  with check (account_id = (select auth.uid()));

grant select, insert, update, delete on public.sync_characters to authenticated;

update public.sync_protocol
   set protocol_version = 5,
       min_client_revision = 5
 where id = 1;
