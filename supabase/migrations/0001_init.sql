-- Movement Judgment System · fase 1 · cuentas, eventos, inscripciones, pagos
create extension if not exists pgcrypto;

-- ============ PERFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  phone text not null default '',
  city text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ EVENTOS ============
create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  venue text not null default '',
  starts_on date,
  currency text not null default 'MXN',
  fees jsonb not null default '{"solo":0,"pareja":0,"grupo":0}',
  fee_mode text not null default 'persona' check (fee_mode in ('persona','rutina')),
  payee text not null default '',
  pay_gate boolean not null default false,
  criteria jsonb not null default '[]',
  owner_id uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.event_staff (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin','editor')),
  primary key (event_id, user_id)
);

create or replace function public.is_staff(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from events e where e.id = eid and e.owner_id = auth.uid())
      or exists (select 1 from event_staff s where s.event_id = eid and s.user_id = auth.uid());
$$;

-- ============ CATEGORÍAS, JUECES, INSCRIPCIONES ============
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  kind text not null default 'solo' check (kind in ('solo','pareja','grupo')),
  start_time text,
  slot_minutes int not null default 4,
  created_at timestamptz not null default now()
);

create table public.judges (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  pin text,
  created_at timestamptz not null default now()
);

create table public.category_judges (
  category_id uuid not null references public.categories(id) on delete cascade,
  judge_id uuid not null references public.judges(id) on delete cascade,
  primary key (category_id, judge_id)
);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  members int not null default 1 check (members >= 1),
  discount numeric not null default 0 check (discount >= 0),
  run_order int,
  flow_state text not null default 'espera' check (flow_state in ('espera','pista','listo','ausente')),
  music_status text not null default 'pendiente',
  created_at timestamptz not null default now()
);

create table public.entry_members (
  entry_id uuid not null references public.entries(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (entry_id, user_id)
);

create table public.scores (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries(id) on delete cascade,
  judge_id uuid not null references public.judges(id) on delete cascade,
  values jsonb not null default '{}',
  penalty numeric not null default 0,
  unique (entry_id, judge_id)
);

-- ============ PAGOS ============
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  entry_id uuid not null references public.entries(id) on delete cascade,
  amount numeric not null check (amount > 0),
  currency text not null default 'MXN',
  method text not null default 'transferencia',
  paid_on date,
  reference text,
  source text not null default 'manual' check (source in ('manual','perfil','online')),
  status text not null default 'revision' check (status in ('revision','verificado','rechazado')),
  verified_by text check (verified_by in ('auto','admin')),
  ai jsonb,
  reasons jsonb,
  receipt_path text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index on public.payments(event_id);
create index on public.payments(entry_id);

-- ============ RLS ============
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_staff enable row level security;
alter table public.categories enable row level security;
alter table public.judges enable row level security;
alter table public.category_judges enable row level security;
alter table public.entries enable row level security;
alter table public.entry_members enable row level security;
alter table public.scores enable row level security;
alter table public.payments enable row level security;

-- profiles: cada quien el suyo; el staff ve a los competidores de su evento
create policy profiles_self on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_staff_read on public.profiles for select using (
  exists (select 1 from entry_members m join entries en on en.id = m.entry_id
          where m.user_id = profiles.id and public.is_staff(en.event_id)));

-- events: lectura pública (cartelera); escritura staff
create policy events_read on public.events for select using (true);
create policy events_insert on public.events for insert with check (owner_id = auth.uid());
create policy events_update on public.events for update using (public.is_staff(id));
create policy events_delete on public.events for delete using (owner_id = auth.uid());

create policy staff_read on public.event_staff for select
  using (user_id = auth.uid() or public.is_staff(event_id));
create policy staff_write on public.event_staff for all
  using (exists (select 1 from events e where e.id = event_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from events e where e.id = event_id and e.owner_id = auth.uid()));

create policy categories_read on public.categories for select using (true);
create policy categories_write on public.categories for all
  using (public.is_staff(event_id)) with check (public.is_staff(event_id));

create policy judges_staff on public.judges for all
  using (public.is_staff(event_id)) with check (public.is_staff(event_id));
create policy cj_staff on public.category_judges for all
  using (exists (select 1 from categories c where c.id = category_id and public.is_staff(c.event_id)))
  with check (exists (select 1 from categories c where c.id = category_id and public.is_staff(c.event_id)));

create policy entries_read on public.entries for select using (true);
create policy entries_write on public.entries for all
  using (public.is_staff(event_id)) with check (public.is_staff(event_id));

create policy em_read on public.entry_members for select using (
  user_id = auth.uid()
  or exists (select 1 from entries en where en.id = entry_id and public.is_staff(en.event_id)));
create policy em_link on public.entry_members for insert with check (user_id = auth.uid());
create policy em_unlink on public.entry_members for delete using (user_id = auth.uid());

create policy scores_staff on public.scores for all
  using (exists (select 1 from entries en where en.id = entry_id and public.is_staff(en.event_id)))
  with check (exists (select 1 from entries en where en.id = entry_id and public.is_staff(en.event_id)));

-- payments: el staff todo; el competidor ve lo de sus inscripciones y solo
-- puede crear su comprobante en revisión (nunca marcarlo verificado)
create policy payments_select on public.payments for select using (
  public.is_staff(event_id)
  or exists (select 1 from entry_members m where m.entry_id = payments.entry_id and m.user_id = auth.uid()));
create policy payments_staff_write on public.payments for all
  using (public.is_staff(event_id)) with check (public.is_staff(event_id));
create policy payments_competitor_insert on public.payments for insert with check (
  source = 'perfil' and status = 'revision' and verified_by is null and ai is null
  and created_by = auth.uid()
  and exists (select 1 from entry_members m where m.entry_id = payments.entry_id and m.user_id = auth.uid()));
create policy payments_competitor_delete on public.payments for delete using (
  created_by = auth.uid() and source = 'perfil' and status = 'revision');

-- ============ STORAGE (comprobantes privados) ============
insert into storage.buckets (id, name, public) values ('receipts','receipts', false)
on conflict (id) do nothing;
-- ruta: <event_id>/<user_id>/<payment_id>.<ext>
create policy receipts_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[2] = auth.uid()::text);
create policy receipts_owner_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[2] = auth.uid()::text);
create policy receipts_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[2] = auth.uid()::text);
create policy receipts_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_staff(((storage.foldername(name))[1])::uuid));

-- ============ REALTIME ============
alter publication supabase_realtime add table public.entries, public.payments, public.scores;
