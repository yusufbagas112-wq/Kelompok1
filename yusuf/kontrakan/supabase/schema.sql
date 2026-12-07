-- =========================================================
-- KONTRAKAN - skema database + keamanan (RLS) + penjadwal pengingat
-- Jalankan seluruh file ini di Supabase: SQL Editor > New query > Run
-- =========================================================

create extension if not exists pgcrypto;
create extension if not exists pg_cron;   -- untuk penjadwal pengingat

-- ---------- TABEL ----------
create table if not exists kontrakan (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  jumlah_penghuni int not null default 1 check (jumlah_penghuni > 0),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Siapa saja yang boleh mengakses sebuah kontrakan
create table if not exists kontrakan_akses (
  kontrakan_id uuid not null references kontrakan(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (kontrakan_id, user_id)
);

-- Anggota kontrakan (boleh tanpa akun, untuk keperluan split bill)
create table if not exists penghuni (
  id uuid primary key default gen_random_uuid(),
  kontrakan_id uuid not null references kontrakan(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  nama text not null,
  created_at timestamptz not null default now()
);

create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  kontrakan_id uuid not null references kontrakan(id) on delete cascade,
  nama text not null,
  kategori text not null default 'Lainnya',
  nominal bigint not null check (nominal > 0),
  jatuh_tempo date not null,
  berulang boolean not null default false,
  status text not null default 'belum' check (status in ('belum', 'lunas')),
  paid_at timestamptz,
  bukti_path text,
  created_at timestamptz not null default now()
);
create index if not exists bills_kontrakan_tempo on bills (kontrakan_id, jatuh_tempo);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,
  kontrakan_id uuid not null references kontrakan(id) on delete cascade,
  nominal bigint not null check (nominal > 0),
  dibayar_at timestamptz not null default now()
);
create index if not exists payments_kontrakan_waktu on payments (kontrakan_id, dibayar_at desc);

create table if not exists bill_splits (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,
  kontrakan_id uuid not null references kontrakan(id) on delete cascade,
  penghuni_id uuid not null references penghuni(id) on delete cascade,
  nominal bigint not null check (nominal >= 0),
  lunas boolean not null default false,
  unique (bill_id, penghuni_id)
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  kontrakan_id uuid not null references kontrakan(id) on delete cascade,
  bill_id uuid references bills(id) on delete cascade,
  tipe text not null,
  pesan text not null,
  tanggal date not null default current_date,
  dibaca boolean not null default false,
  created_at timestamptz not null default now(),
  unique (bill_id, tipe, tanggal)   -- mencegah pengingat dobel
);

-- ---------- RLS ----------
create or replace function is_akses(kid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kontrakan_akses where kontrakan_id = kid and user_id = auth.uid());
$$;

-- Pemilik otomatis mendapat akses saat kontrakan dibuat
create or replace function tambah_pemilik() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into kontrakan_akses (kontrakan_id, user_id) values (new.id, new.owner_id);
  return new;
end $$;
drop trigger if exists kontrakan_pemilik on kontrakan;
create trigger kontrakan_pemilik after insert on kontrakan
  for each row execute function tambah_pemilik();

alter table kontrakan enable row level security;
alter table kontrakan_akses enable row level security;
alter table penghuni enable row level security;
alter table bills enable row level security;
alter table payments enable row level security;
alter table bill_splits enable row level security;
alter table notifications enable row level security;

create policy "kontrakan: lihat jika berhak" on kontrakan for select using (is_akses(id));
create policy "kontrakan: buat sebagai diri sendiri" on kontrakan for insert with check (owner_id = auth.uid());
create policy "kontrakan: ubah jika pemilik" on kontrakan for update using (owner_id = auth.uid());
create policy "kontrakan: hapus jika pemilik" on kontrakan for delete using (owner_id = auth.uid());

create policy "akses: lihat milik sendiri" on kontrakan_akses for select using (user_id = auth.uid());

create policy "penghuni: akses kontrakan" on penghuni for all using (is_akses(kontrakan_id)) with check (is_akses(kontrakan_id));
create policy "bills: akses kontrakan" on bills for all using (is_akses(kontrakan_id)) with check (is_akses(kontrakan_id));
create policy "payments: akses kontrakan" on payments for all using (is_akses(kontrakan_id)) with check (is_akses(kontrakan_id));
create policy "splits: akses kontrakan" on bill_splits for all using (is_akses(kontrakan_id)) with check (is_akses(kontrakan_id));
create policy "notif: akses kontrakan" on notifications for all using (is_akses(kontrakan_id)) with check (is_akses(kontrakan_id));

-- ---------- STORAGE BUKTI PEMBAYARAN (bucket privat) ----------
insert into storage.buckets (id, name, public) values ('bukti', 'bukti', false) on conflict do nothing;
create policy "bukti: akses kontrakan" on storage.objects for all to authenticated
  using (bucket_id = 'bukti' and is_akses((split_part(name, '/', 1))::uuid))
  with check (bucket_id = 'bukti' and is_akses((split_part(name, '/', 1))::uuid));

-- ---------- PENJADWAL PENGINGAT ----------
-- Dijalankan tiap hari pukul 08:00 WIB (01:00 UTC).
-- Membuat notifikasi H-3, H-1, hari H, dan terlambat. Idempotent berkat unique constraint.
create or replace function buat_pengingat() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (kontrakan_id, bill_id, tipe, pesan, tanggal)
  select b.kontrakan_id, b.id,
    case
      when b.jatuh_tempo < current_date then 'terlambat'
      when b.jatuh_tempo = current_date then 'hari_h'
      when b.jatuh_tempo - current_date = 1 then 'h_min_1'
      else 'h_min_3'
    end,
    case
      when b.jatuh_tempo < current_date then 'Tagihan ' || b.nama || ' sudah terlambat. Segera dibayar.'
      when b.jatuh_tempo = current_date then 'Hari ini jatuh tempo: ' || b.nama
      when b.jatuh_tempo - current_date = 1 then 'Besok jatuh tempo: ' || b.nama
      else b.nama || ' jatuh tempo 3 hari lagi'
    end,
    current_date
  from bills b
  where b.status = 'belum'
    and (b.jatuh_tempo - current_date in (0, 1, 3) or b.jatuh_tempo < current_date)
  on conflict (bill_id, tipe, tanggal) do nothing;
end $$;

select cron.schedule('kontrakan-pengingat-harian', '0 1 * * *', $$select buat_pengingat();$$);

-- Untuk mengirim email, buat Supabase Edge Function yang membaca notifications
-- dengan dibaca = false, lalu kirim lewat Resend/SendGrid. Lihat README.
