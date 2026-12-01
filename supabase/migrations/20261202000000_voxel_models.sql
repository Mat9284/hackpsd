-- 3D viewer: gzipped voxel model stored in the media bucket next to previews.
alter table public.schematics add column model_key text;

-- Allow the binary model files in the public media bucket.
update storage.buckets
   set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream']
 where id = 'media';
