alter policy aero_storage on storage.objects with check (
 bucket_id='aerolab-files' and (storage.foldername(objects.name))[1]=(select auth.uid()::text)
 and exists(select 1 from public.aero_projects p where p.owner_id=(select auth.uid()) and p.id::text=(storage.foldername(objects.name))[2])
);
