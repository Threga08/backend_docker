create table if not exists public.items (
  id text primary key,
  title text not null check (char_length(title) <= 120),
  description text not null default '' check (char_length(description) <= 500),
  status text not null check (status in ('open', 'in-progress', 'done')),
  created_at timestamptz not null default now()
);

alter table public.items enable row level security;
