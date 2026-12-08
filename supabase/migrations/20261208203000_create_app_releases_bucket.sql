-- Public storage bucket for Android APK releases & version.json manifest
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'app-releases',
  'app-releases',
  true,
  104857600,
  array[
    'application/json',
    'application/vnd.android.package-archive',
    'application/octet-stream'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "app_releases_public_read" on storage.objects;
create policy "app_releases_public_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'app-releases');
