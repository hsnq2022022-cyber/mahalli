-- Uploading a logo failed in production: storage upserts (and INSERT ... RETURNING) need a SELECT policy, and there was none.
-- Owners may read the objects in their own business folder (the bucket is public for display anyway).
drop policy if exists logos_select on storage.objects;
create policy logos_select on storage.objects for select to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] in (
    select id::text from public.businesses where owner_id = (select auth.uid())));
