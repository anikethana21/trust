-- Enable pgvector in extensions schema for RAG knowledge base
create extension if not exists vector with schema extensions;

-- 1. Five Allowlisted Trustees (Email and/or Phone)
create table if not exists allowed_trustees (
  email text primary key,
  phone text,
  full_name text not null,
  role text default 'trustee',
  created_at timestamptz default now()
);
alter table allowed_trustees add column if not exists phone text;
create unique index if not exists allowed_trustees_phone_idx on allowed_trustees (phone) where phone is not null;

-- 2. Site Settings (Hero, Contact, 80G/12A)
create table if not exists site_settings (
  id text primary key default 'main',
  hero_title_kn text not null,
  hero_title_en text not null,
  hero_desc_kn text not null,
  hero_desc_en text not null,
  trust_address text not null,
  trust_email text not null,
  trust_phone text not null,
  upi_id text default 'panchajanya@upi',
  is_placeholder boolean default true,
  updated_at timestamptz default now()
);

-- 3. Impact Stats (4 Cards)
create table if not exists impact_stats (
  id uuid primary key default gen_random_uuid(),
  value_text text not null,
  label_kn text not null,
  label_en text not null,
  motif text default 'crown',
  sort_order int not null default 0,
  is_manual_override boolean default false,
  is_placeholder boolean default true,
  updated_at timestamptz default now()
);

-- 4. Dynamic Categories
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name_kn text not null,
  name_en text not null,
  motif text default 'feather',
  sort_order int not null default 0,
  is_visible boolean default true,
  is_placeholder boolean default true,
  created_at timestamptz default now()
);

-- 5. Posts (Photos + Videos, with 10-day Featured Spotlight rule)
create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id) on delete cascade,
  media_url text not null,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  title_kn text not null,
  title_en text not null,
  caption_kn text not null,
  caption_en text not null,
  location text default 'Bengaluru',
  author_kn text default 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ತಂಡ',
  author_en text default 'Shree Paanchajanya Team',
  event_date timestamptz not null default now(),
  featured_until timestamptz,
  impact_count int,
  sort_order int not null default 0,
  likes_count int not null default 0,
  is_placeholder boolean default true,
  created_by text,
  created_at timestamptz default now()
);

-- 6. Trust Diary Entries
create table if not exists diary_entries (
  id uuid primary key default gen_random_uuid(),
  title_kn text not null,
  title_en text not null,
  excerpt_kn text not null,
  excerpt_en text not null,
  body_kn text not null,
  body_en text not null,
  entry_date date not null default current_date,
  read_minutes int default 3,
  is_placeholder boolean default true,
  created_by text,
  created_at timestamptz default now()
);

-- 7. Donations & 80G Receipts Ledger (UPI + Razorpay Online Gateway)
create table if not exists donations (
  id uuid primary key default gen_random_uuid(),
  donor_name text not null,
  donor_contact text,
  donor_pan text,
  amount_inr numeric not null,
  utr_reference text,
  payment_gateway text default 'upi_manual',
  payment_order_id text,
  status text not null default 'pending' check (status in ('pending', 'verified')),
  verified_by text,
  receipt_no text,
  created_at timestamptz default now()
);

alter table donations add column if not exists donor_pan text;
alter table donations add column if not exists payment_gateway text default 'upi_manual';
alter table donations add column if not exists payment_order_id text;

-- 8. Immutable Audit Log (Tracks every Trustee edit/upload/reorder)
create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz default now()
);

-- 9. RAG Knowledge Base (Auto-updated on publish/edit)
create table if not exists rag_documents (
  id uuid primary key default gen_random_uuid(),
  source_type text not null,
  source_id text not null,
  content text not null,
  embedding extensions.vector(768),
  updated_at timestamptz default now()
);

create index if not exists rag_documents_embedding_idx
  on rag_documents using ivfflat (embedding extensions.vector_cosine_ops)
  with (lists = 50);

create or replace function match_rag_documents (
  query_embedding extensions.vector(768),
  match_threshold float default 0.5,
  match_count int default 5
)
returns table (
  id uuid,
  source_type text,
  source_id text,
  content text,
  similarity float
)
language sql stable
set search_path = public, extensions
as $$
  select
    rag_documents.id,
    rag_documents.source_type,
    rag_documents.source_id,
    rag_documents.content,
    1 - (rag_documents.embedding <=> query_embedding) as similarity
  from rag_documents
  where 1 - (rag_documents.embedding <=> query_embedding) > match_threshold
  order by rag_documents.embedding <=> query_embedding
  limit match_count;
$$;

-- 10. Confidential Trustee-Only Activity Expenses Ledger (Never exposed publicly or indexed in RAG)
create table if not exists activity_expenses (
  id uuid primary key default gen_random_uuid(),
  activity_date date not null default current_date,
  category_id uuid references categories(id) on delete set null,
  category_name text not null,
  activity_title text not null,
  vendor_or_payee text default '',
  amount_spent_inr numeric not null default 0,
  payment_mode text not null default 'UPI',
  notes text default '',
  recorded_by text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists posts_category_id_idx on posts (category_id);
create index if not exists activity_expenses_category_id_idx on activity_expenses (category_id);

-- ============================================================================
-- STRICT ROW LEVEL SECURITY (RLS)
-- Protects confidential expenses, donor PAN/contacts, audit logs & trustee list
-- even if NEXT_PUBLIC_SUPABASE_ANON_KEY is ever inspected in a browser.
-- Server routes use SUPABASE_SERVICE_ROLE_KEY which bypasses RLS safely.
-- ============================================================================
alter table allowed_trustees enable row level security;
alter table site_settings enable row level security;
alter table impact_stats enable row level security;
alter table categories enable row level security;
alter table posts enable row level security;
alter table diary_entries enable row level security;
alter table donations enable row level security;
alter table audit_logs enable row level security;
alter table rag_documents enable row level security;
alter table activity_expenses enable row level security;

-- Public read-only access ONLY to non-sensitive storefront content
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'site_settings' and policyname = 'Public read site_settings') then
    create policy "Public read site_settings" on site_settings for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'impact_stats' and policyname = 'Public read impact_stats') then
    create policy "Public read impact_stats" on impact_stats for select using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'categories' and policyname = 'Public read visible categories') then
    create policy "Public read visible categories" on categories for select using (is_visible = true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'posts' and policyname = 'Public read visible posts') then
    create policy "Public read visible posts" on posts for select using (
      exists (select 1 from categories c where c.id = posts.category_id and c.is_visible = true)
    );
  end if;
  if not exists (select 1 from pg_policies where tablename = 'diary_entries' and policyname = 'Public read diary_entries') then
    create policy "Public read diary_entries" on diary_entries for select using (true);
  end if;
end $$;
-- NOTE: No public policies are created on activity_expenses, donations,
-- audit_logs, allowed_trustees, or rag_documents (fully locked down to service_role).

-- ============================================================================
-- EXPLICIT SCHEMA & TABLE PRIVILEGES (Supabase Postgres / Data API)
-- ============================================================================
grant usage on schema public to postgres, anon, authenticated, service_role;
grant usage on schema extensions to postgres, anon, authenticated, service_role;

grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant all privileges on all routines in schema public to postgres, service_role;

alter default privileges in schema public grant all on tables to postgres, service_role;
alter default privileges in schema public grant all on sequences to postgres, service_role;
alter default privileges in schema public grant all on routines to postgres, service_role;

grant select on public.site_settings, public.impact_stats, public.categories, public.posts, public.diary_entries to anon, authenticated;

-- ============================================================================
-- PUBLIC MEDIA BUCKET ("trust-media") FOR SUPABASE STORAGE
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('trust-media', 'trust-media', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'Public read trust-media'
  ) then
    create policy "Public read trust-media"
      on storage.objects for select
      using (bucket_id = 'trust-media');
  end if;
end $$;
