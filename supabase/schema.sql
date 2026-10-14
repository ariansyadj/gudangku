-- GudangKu by iNOX — skema Supabase (gratis)
-- Cara pakai: Supabase Dashboard → SQL Editor → tempel seluruh file → Run.
-- Desain 2 tabel saja (sengaja): 1 tabel generik untuk SEMUA koleksi + 1 log scan.
-- Alasan: store.js punya ~17 koleksi; skema 1-1 bikin migrasi berat. Baris = (kind, id, data JSON).

create table if not exists public.gk_rows (
  kind text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  device text not null default '',
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
create index if not exists gk_rows_updated_idx on public.gk_rows (updated_at);
create index if not exists gk_rows_kind_updated_idx on public.gk_rows (kind, updated_at);

-- Log scan opname (append-only). qty_fisik = jumlah delta, bukan angka absolut.
-- Ini yang bikin 10 HP scan bareng tidak saling timpa.
create table if not exists public.gk_scan_log (
  id text primary key,
  opname_id text not null,
  produk_id text not null,
  rak_id text not null,
  qty_sistem integer not null default 0,
  delta integer not null default 1,
  reset boolean not null default false,
  alasan text not null default '',
  device text not null default '',
  ts timestamptz not null default now()
);
create index if not exists gk_scan_log_ts_idx on public.gk_scan_log (ts);
create index if not exists gk_scan_log_opname_idx on public.gk_scan_log (opname_id, ts);

-- RLS aktif. Kebijakan terbuka untuk anon key (aplikasi punya PIN sendiri).
-- ponytail: ceiling = anon bisa baca/tulis semua baris. Upgrade: Supabase Auth +
-- policy "auth.uid() = ..." per user, atau kunci per lokasi_id di data->>'lokasi_id'.
alter table public.gk_rows enable row level security;
alter table public.gk_scan_log enable row level security;

drop policy if exists "gk_rows_anon_all" on public.gk_rows;
create policy "gk_rows_anon_all" on public.gk_rows
  for all to anon using (true) with check (true);

drop policy if exists "gk_scan_log_anon_all" on public.gk_scan_log;
create policy "gk_scan_log_anon_all" on public.gk_scan_log
  for all to anon using (true) with check (true);
