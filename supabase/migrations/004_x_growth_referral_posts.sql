-- X Growth drafts/check-ins for referral_posts

alter table public.referral_posts
  add column if not exists task_id uuid references public.tasks(id) on delete set null,
  add column if not exists target_id uuid references public.reply_targets(id) on delete set null,
  add column if not exists post_type text,
  add column if not exists source text default 'manual',
  add column if not exists external_url text;

create index if not exists referral_posts_task_idx on public.referral_posts(task_id);
create index if not exists referral_posts_target_idx on public.referral_posts(target_id);
create index if not exists referral_posts_post_type_idx on public.referral_posts(post_type);
create index if not exists referral_posts_source_idx on public.referral_posts(source);

alter table public.referral_posts enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'referral_posts'
      and policyname = 'Full access referral_posts'
  ) then
    create policy "Full access referral_posts"
      on public.referral_posts
      for all
      using (true)
      with check (true);
  end if;
end $$;
