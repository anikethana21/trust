-- Enable pgvector for RAG knowledge base
create extension if not exists vector;

-- 1. Five Allowlisted Trustees
create table if not exists allowed_trustees (
  email text primary key,
  full_name text not null,
  role text default 'trustee',
  created_at timestamptz default now()
);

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
  author_en text default 'Sri Panchajanya Team',
  event_date timestamptz not null default now(),
  featured_until timestamptz,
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

-- 7. Manual Donations Ledger
create table if not exists donations (
  id uuid primary key default gen_random_uuid(),
  donor_name text not null,
  donor_contact text,
  amount_inr numeric not null,
  utr_reference text,
  status text not null default 'pending' check (status in ('pending', 'verified')),
  verified_by text,
  receipt_no text,
  created_at timestamptz default now()
);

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
  embedding vector(768),
  updated_at timestamptz default now()
);

create index if not exists rag_documents_embedding_idx
  on rag_documents using ivfflat (embedding vector_cosine_ops)
  with (lists = 50);

create or replace function match_rag_documents (
  query_embedding vector(768),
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
