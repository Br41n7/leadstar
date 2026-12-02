-- SYNTHETIC DEMO DATA ONLY
-- Every company and lead below is fictional. Domains use the reserved .example TLD
-- and personal names are deliberately non-real placeholders. Never present this data
-- as real prospect information.

do $$
declare
  v_user_id uuid;
  v_org_id uuid := '11111111-1111-4111-8111-111111111111';
  v_profile_id uuid := '22222222-2222-4222-8222-222222222222';
  v_icp_id uuid := '33333333-3333-4333-8333-333333333333';
  v_company_a uuid := '44444444-4444-4444-8444-444444444444';
  v_company_b uuid := '55555555-5555-4555-8555-555555555555';
begin
  select id into v_user_id from auth.users order by created_at limit 1;
  if v_user_id is null then
    raise notice 'No auth user found. Create an account first, then run this seed.';
    return;
  end if;

  insert into public.organizations (id, name, slug, created_by, is_demo, demo_source)
  values (v_org_id, 'Demo Workspace', 'demo-workspace', v_user_id, true, 'synthetic-seed')
  on conflict (id) do nothing;

  insert into public.organization_members (org_id, user_id, role, status)
  values (v_org_id, v_user_id, 'owner', 'active')
  on conflict (org_id, user_id) do nothing;

  insert into public.wallets (org_id, balance_credits, currency)
  values (v_org_id, 250, 'USD')
  on conflict (org_id) do nothing;

  insert into public.business_profiles (
    id, org_id, name, website, description, products_services,
    ideal_customer, target_regions, value_propositions, status,
    is_demo, demo_source, created_by
  ) values (
    v_profile_id, v_org_id, 'Demo Fleet Software', 'https://demo-fleet.example',
    'A fictional fleet management software vendor used for demonstration.',
    '[{"name":"Fleet tracking","description":"Synthetic demo product"}]'::jsonb,
    '{"industries":["Logistics"],"countries":["United Kingdom"],"employee_range":[50,500]}'::jsonb,
    array['United Kingdom'],
    '[{"claim":"Reduce fleet operating costs (demo claim)"}]'::jsonb,
    'completed', true, 'synthetic-seed', v_user_id
  ) on conflict (id) do nothing;

  insert into public.icp_profiles (
    id, org_id, business_profile_id, name, description, criteria,
    status, is_demo, demo_source, created_by
  ) values (
    v_icp_id, v_org_id, v_profile_id, 'Demo UK Logistics ICP',
    'Synthetic ideal customer profile for demonstration only.',
    '{"industries":["Logistics","Freight"],"countries":["United Kingdom"],"employee_min":50,"employee_max":500,"job_titles":["Operations Director","Fleet Manager"],"seniority":["Director","Manager"]}'::jsonb,
    'active', true, 'synthetic-seed', v_user_id
  ) on conflict (id) do nothing;

  insert into public.companies (
    id, org_id, name, domain, website, industry, country, city,
    employee_count, business_category, source, is_demo, demo_source
  ) values
    (v_company_a, v_org_id, 'Aster Logistics Ltd', 'aster-logistics.example',
     'https://aster-logistics.example', 'Logistics', 'United Kingdom', 'Manchester',
     180, 'Fleet operator', 'synthetic-seed', true, 'synthetic-seed'),
    (v_company_b, v_org_id, 'Beacon Freight Co', 'beacon-freight.example',
     'https://beacon-freight.example', 'Freight', 'United Kingdom', 'Leeds',
     320, 'Freight forwarder', 'synthetic-seed', true, 'synthetic-seed')
  on conflict (id) do nothing;

  insert into public.leads (
    org_id, company_id, first_name, last_name, full_name, job_title,
    company_name, company_website, company_domain, industry, country, city,
    professional_profile_url, business_email, email_verification_status,
    lead_source, source_url, fit_score, status, is_demo, demo_source, research_summary
  ) values
    (v_org_id, v_company_a, 'Demo', 'Contact Alpha', 'Demo Contact Alpha',
     'Fleet Manager', 'Aster Logistics Ltd', 'https://aster-logistics.example',
     'aster-logistics.example', 'Logistics', 'United Kingdom', 'Manchester',
     'https://profiles.example/demo-alpha', 'demo.alpha@aster-logistics.example',
     'unknown', 'synthetic-seed', 'https://aster-logistics.example', 82, 'new',
     true, 'synthetic-seed', '{"summary":"Synthetic demo record, not a real person."}'::jsonb),
    (v_org_id, v_company_b, 'Demo', 'Contact Beta', 'Demo Contact Beta',
     'Operations Director', 'Beacon Freight Co', 'https://beacon-freight.example',
     'beacon-freight.example', 'Freight', 'United Kingdom', 'Leeds',
     'https://profiles.example/demo-beta', 'demo.beta@beacon-freight.example',
     'unknown', 'synthetic-seed', 'https://beacon-freight.example', 76, 'new',
     true, 'synthetic-seed', '{"summary":"Synthetic demo record, not a real person."}'::jsonb)
  on conflict do nothing;

  raise notice 'Synthetic demo data seeded for organization %', v_org_id;
end $$;
