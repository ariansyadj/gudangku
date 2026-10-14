-- Migrasi 002: identitas item opname = (opname,produk,rak,level,slot).
-- Jalankan SETELAH schema.sql, sekali saja (aman diulang: IF NOT EXISTS).
alter table public.gk_scan_log
  add column if not exists level integer not null default 0,
  add column if not exists slot text not null default '';
