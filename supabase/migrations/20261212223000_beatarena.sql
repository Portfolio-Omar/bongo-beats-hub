-- BeatArena: anonymous music battles with database-enforced one-vote-per-browser tokens.
create table if not exists public.arena_battles (
  id uuid primary key default gen_random_uuid(),
  battle_type text not null check (battle_type in ('song', 'artist')),
  title text not null,
  description text,
  left_label text not null,
  right_label text not null,
  left_song_id uuid references public.songs(id) on delete set null,
  right_song_id uuid references public.songs(id) on delete set null,
  left_cover_url text,
  right_cover_url text,
  left_votes integer not null default 0 check (left_votes >= 0),
  right_votes integer not null default 0 check (right_votes >= 0),
  status text not null default 'active' check (status in ('active', 'completed')),
  closes_at timestamptz not null default (now() + interval '24 hours'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists arena_battles_status_created_idx
  on public.arena_battles(status, created_at desc);
create index if not exists arena_battles_closes_idx
  on public.arena_battles(closes_at);

create table if not exists public.arena_votes (
  id uuid primary key default gen_random_uuid(),
  battle_id uuid not null references public.arena_battles(id) on delete cascade,
  voter_token text not null check (length(voter_token) between 32 and 80),
  side text not null check (side in ('left', 'right')),
  created_at timestamptz not null default now(),
  constraint arena_votes_one_per_browser unique (battle_id, voter_token)
);

alter table public.arena_battles enable row level security;
alter table public.arena_votes enable row level security;

grant select on public.arena_battles to anon, authenticated;
grant insert, update, delete on public.arena_battles to authenticated;

drop policy if exists "Anyone can view arena battles" on public.arena_battles;
create policy "Anyone can view arena battles"
  on public.arena_battles for select
  using (status in ('active', 'completed'));

drop policy if exists "Admins can create arena battles" on public.arena_battles;
create policy "Admins can create arena battles"
  on public.arena_battles for insert to authenticated
  with check (
    auth.uid() = created_by
    and exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin')
  );

drop policy if exists "Admins can update arena battles" on public.arena_battles;
create policy "Admins can update arena battles"
  on public.arena_battles for update to authenticated
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'))
  with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'));

drop policy if exists "Admins can delete arena battles" on public.arena_battles;
create policy "Admins can delete arena battles"
  on public.arena_battles for delete to authenticated
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'));

-- Votes are deliberately not directly readable or writable by browser clients.
-- All vote writes go through this atomic function.
create or replace function public.cast_arena_vote(
  p_battle_id uuid,
  p_side text,
  p_voter_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_battle public.arena_battles%rowtype;
  v_vote_id uuid;
  v_existing_side text;
begin
  if p_side not in ('left', 'right') then
    raise exception 'Invalid battle selection';
  end if;
  if p_voter_token is null or length(p_voter_token) < 32 or length(p_voter_token) > 80 then
    raise exception 'Invalid anonymous voting token';
  end if;

  select * into v_battle
  from public.arena_battles
  where id = p_battle_id
  for update;

  if not found then
    raise exception 'Battle not found';
  end if;
  if v_battle.status <> 'active' or v_battle.closes_at <= now() then
    raise exception 'This battle has closed';
  end if;

  insert into public.arena_votes (battle_id, voter_token, side)
  values (p_battle_id, p_voter_token, p_side)
  on conflict (battle_id, voter_token) do nothing
  returning id into v_vote_id;

  if v_vote_id is null then
    select side into v_existing_side from public.arena_votes
    where battle_id = p_battle_id and voter_token = p_voter_token;
    return jsonb_build_object('success', false, 'already_voted', true, 'voted_side', v_existing_side);
  end if;

  if p_side = 'left' then
    update public.arena_battles set left_votes = left_votes + 1 where id = p_battle_id returning * into v_battle;
  else
    update public.arena_battles set right_votes = right_votes + 1 where id = p_battle_id returning * into v_battle;
  end if;

  return jsonb_build_object(
    'success', true,
    'already_voted', false,
    'left_votes', v_battle.left_votes,
    'right_votes', v_battle.right_votes
  );
end;
$$;

revoke all on function public.cast_arena_vote(uuid, text, text) from public;
grant execute on function public.cast_arena_vote(uuid, text, text) to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'arena_battles'
  ) then
    alter publication supabase_realtime add table public.arena_battles;
  end if;
end $$;
