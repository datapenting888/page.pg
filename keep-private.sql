-- Folder PRIVATE khusus owner. Jalankan SEKALI di Supabase > SQL Editor.

alter table public.keep_folders add column if not exists is_private boolean not null default false;

create or replace function public.keep_is_owner() returns boolean
language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in ('rikismb888@gmail.com', 'rikiandika1911@gmail.com')
$$;

create or replace function public.keep_is_private(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_private from public.keep_folders where id = fid), false)
$$;

-- akun yang sudah login tetap bisa memakai Keep seperti biasa
drop policy if exists "keep_notes login" on public.keep_notes;
create policy "keep_notes login" on public.keep_notes for all to authenticated using (true) with check (true);
drop policy if exists "keep_folders login" on public.keep_folders;
create policy "keep_folders login" on public.keep_folders for all to authenticated using (true) with check (true);
drop policy if exists "keep images login insert" on storage.objects;
create policy "keep images login insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'screenshots' and name like 'keep/%');
drop policy if exists "keep images login delete" on storage.objects;
create policy "keep images login delete" on storage.objects for delete to authenticated
  using (bucket_id = 'screenshots' and name like 'keep/%');

-- PENGUNCI: folder private dan isinya hanya untuk owner
drop policy if exists "keep_folders private" on public.keep_folders;
create policy "keep_folders private" on public.keep_folders as restrictive for all to public
  using (not is_private or public.keep_is_owner())
  with check (not is_private or public.keep_is_owner());

drop policy if exists "keep_notes private" on public.keep_notes;
create policy "keep_notes private" on public.keep_notes as restrictive for all to public
  using (not public.keep_is_private(folder_id) or public.keep_is_owner())
  with check (not public.keep_is_private(folder_id) or public.keep_is_owner());

-- folder private tidak bisa dihapus (supaya isinya tidak pindah ke Utama)
drop policy if exists "keep_folders private nodelete" on public.keep_folders;
create policy "keep_folders private nodelete" on public.keep_folders as restrictive for delete to public
  using (not is_private);

insert into public.keep_folders (name, is_private)
select 'PRIVATE', true
where not exists (select 1 from public.keep_folders where is_private);
