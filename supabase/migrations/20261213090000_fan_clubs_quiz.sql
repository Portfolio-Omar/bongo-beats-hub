-- Bongo Beats: Fan Clubs and Quiz leaderboard
create table if not exists public.fan_club_members (
  id uuid primary key default gen_random_uuid(),
  club_slug text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  constraint fan_club_members_unique unique (club_slug, user_id)
);
create index if not exists fan_club_members_club_idx on public.fan_club_members(club_slug);
alter table public.fan_club_members enable row level security;
grant select on public.fan_club_members to anon, authenticated;
grant insert, delete on public.fan_club_members to authenticated;
drop policy if exists "Fan club memberships are public" on public.fan_club_members;
create policy "Fan club memberships are public" on public.fan_club_members for select using (true);
drop policy if exists "Users can join fan clubs" on public.fan_club_members;
create policy "Users can join fan clubs" on public.fan_club_members for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can leave their fan clubs" on public.fan_club_members;
create policy "Users can leave their fan clubs" on public.fan_club_members for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.fan_club_posts (
  id uuid primary key default gen_random_uuid(),
  club_slug text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_name text not null,
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists fan_club_posts_slug_created_idx on public.fan_club_posts(club_slug, created_at desc);
alter table public.fan_club_posts enable row level security;
grant select on public.fan_club_posts to anon, authenticated;
grant insert on public.fan_club_posts to authenticated;
drop policy if exists "Fan club posts are public" on public.fan_club_posts;
create policy "Fan club posts are public" on public.fan_club_posts for select using (true);
drop policy if exists "Authenticated fans can post" on public.fan_club_posts;
create policy "Authenticated fans can post" on public.fan_club_posts for insert to authenticated with check (auth.uid() = user_id);

create table if not exists public.bongo_quiz_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_name text not null,
  score integer not null check (score between 0 and 100),
  total_questions integer not null default 10,
  created_at timestamptz not null default now()
);
create index if not exists bongo_quiz_scores_leaderboard_idx on public.bongo_quiz_scores(score desc, created_at asc);
alter table public.bongo_quiz_scores enable row level security;
grant select on public.bongo_quiz_scores to anon, authenticated;
grant insert on public.bongo_quiz_scores to authenticated;
drop policy if exists "Quiz leaderboard is public" on public.bongo_quiz_scores;
create policy "Quiz leaderboard is public" on public.bongo_quiz_scores for select using (true);
drop policy if exists "Users can submit their own quiz scores" on public.bongo_quiz_scores;
create policy "Users can submit their own quiz scores" on public.bongo_quiz_scores for insert to authenticated with check (auth.uid() = user_id);
