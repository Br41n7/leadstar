-- 0005_phase2.sql
-- Allow authenticated workspace managers to create tracked background jobs.
-- Worker-side status/result updates continue to use the service-role client.

drop policy if exists background_jobs_insert on public.background_jobs;
create policy background_jobs_insert on public.background_jobs
  for insert to authenticated
  with check (
    org_id is not null
    and public.has_org_role(org_id, array['owner', 'admin', 'manager'])
  );
