-- =========================================================
-- Migrasi 002: pembayaran per penghuni via Xendit
-- Jalankan setelah schema.sql
-- =========================================================

alter table penghuni add column if not exists email text;

alter table bill_splits
  add column if not exists paid_at timestamptz,
  add column if not exists paid_by text,          -- nama penghuni yang membayar, atau 'Tunai'
  add column if not exists metode text,           -- contoh: QRIS, BCA_VIRTUAL_ACCOUNT, CASH
  add column if not exists invoice_id text,
  add column if not exists invoice_url text;

alter table payments
  add column if not exists split_id uuid references bill_splits(id) on delete set null,
  add column if not exists penghuni_id uuid references penghuni(id) on delete set null,
  add column if not exists nama_pembayar text,
  add column if not exists metode text;

-- Status tagihan mengikuti status pembagiannya: lunas hanya jika semua bagian sudah lunas
create or replace function sinkron_tagihan() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  bid uuid := coalesce(new.bill_id, old.bill_id);
  masih_belum boolean;
begin
  select exists (select 1 from bill_splits where bill_id = bid and not lunas) into masih_belum;
  update bills
     set status = case when masih_belum then 'belum' else 'lunas' end,
         paid_at = case when masih_belum then null else now() end
   where id = bid and exists (select 1 from bill_splits where bill_id = bid);
  return new;
end $$;

drop trigger if exists sinkron_tagihan_trg on bill_splits;
create trigger sinkron_tagihan_trg after insert or update of lunas on bill_splits
  for each row execute function sinkron_tagihan();
