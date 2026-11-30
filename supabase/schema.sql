-- Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 하세요. (한 번만)

create table if not exists public.forms (
  id         text primary key,
  slug       text not null unique,
  data       jsonb not null,
  version    int  not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.responses (
  id           uuid primary key default gen_random_uuid(),
  form_id      text not null references public.forms(id) on delete cascade,
  answers      jsonb not null default '{}'::jsonb,
  readable     jsonb not null default '{}'::jsonb,
  outcome      text,
  form_version int,
  created_at   timestamptz not null default now()
);
create index if not exists responses_form_created_idx on public.responses (form_id, created_at desc);

-- 이 앱은 서버에서 service_role 키로만 접근합니다.
-- RLS 를 켜고 정책을 만들지 않으면, 브라우저(anon 키)로는 아무것도 읽거나 쓸 수 없어 안전합니다.
alter table public.forms     enable row level security;
alter table public.responses enable row level security;
