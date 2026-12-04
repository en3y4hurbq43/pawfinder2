begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('pawfinder-web-photos', 'pawfinder-web-photos', true, 500000, array['image/jpeg'])
  on conflict (id) do nothing;
drop policy if exists pawfinder_web_upload on storage.objects;
create policy pawfinder_web_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'pawfinder-web-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists pawfinder_web_remove on storage.objects;
create policy pawfinder_web_remove on storage.objects for delete to authenticated using (
  bucket_id = 'pawfinder-web-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
drop policy if exists pawfinder_web_owner_photo on storage.objects;
create policy pawfinder_web_owner_photo on storage.objects for select to authenticated using (
  bucket_id = 'pawfinder-web-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create or replace function public.pawfinder_set_photo(report uuid, object_path text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if split_part(object_path, '/', 1) <> (select auth.uid())::text
    or split_part(object_path, '/', 2) <> report::text
    or not exists (select 1 from storage.objects where bucket_id = 'pawfinder-web-photos' and name = object_path)
  then return false;
  end if;
  update public.pawfinder_reports set payload = jsonb_set(payload, '{photoPath}', to_jsonb(object_path))
    where id = report and owner_id = (select auth.uid()) and nullif(payload->>'photo', '') is null
      and nullif(payload->>'photoPath', '') is null;
  return found;
end;
$$;
revoke all on function public.pawfinder_set_photo(uuid,text) from public;
grant execute on function public.pawfinder_set_photo(uuid,text) to authenticated;
commit;
