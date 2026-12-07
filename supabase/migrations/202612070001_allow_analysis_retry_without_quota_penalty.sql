-- Failed provider attempts remain retryable with the same idempotency key and
-- do not consume the monthly quota. Completed scans continue counting once.
begin;
alter table public.analysis_jobs
  drop constraint if exists analysis_jobs_attempt_count_check;
alter table public.analysis_jobs
  add constraint analysis_jobs_attempt_count_check check (attempt_count >= 1);

create or replace function public.reserve_skinsnap_analysis(
  p_user_id uuid,
  p_idempotency_key text,
  p_monthly_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_status text;
  existing_created_at timestamptz;
  existing_attempt_count integer;
  recent_count integer;
begin
  if p_monthly_limit < 1 or char_length(p_idempotency_key) not between 1 and 128 then
    raise exception 'Invalid analysis reservation parameters';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select status, created_at, attempt_count
    into existing_status, existing_created_at, existing_attempt_count
    from public.analysis_jobs
    where user_id = p_user_id and idempotency_key = p_idempotency_key
    for update;

  if found then
    if existing_status = 'completed' then
      return 'existing';
    end if;
    if existing_status = 'processing' and existing_created_at >= now() - interval '5 minutes' then
      return 'existing';
    end if;

    select count(*)::integer
      into recent_count
      from public.analysis_jobs
      where user_id = p_user_id
        and created_at >= now() - interval '30 days'
        and status = 'completed';
    if recent_count >= p_monthly_limit then
      return 'limited';
    end if;

    update public.analysis_jobs
      set status = 'processing', error_code = null, created_at = now(),
          updated_at = now(), completed_at = null
      where user_id = p_user_id and idempotency_key = p_idempotency_key;
    return 'reserved';
  end if;

  select count(*)::integer
    into recent_count
    from public.analysis_jobs
    where user_id = p_user_id
      and created_at >= now() - interval '30 days'
      and status = 'completed';
  if recent_count >= p_monthly_limit then
    return 'limited';
  end if;

  insert into public.analysis_jobs (user_id, idempotency_key, status, attempt_count)
    values (p_user_id, p_idempotency_key, 'processing', 1);
  return 'reserved';
end;
$$;

revoke all on function public.reserve_skinsnap_analysis(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_skinsnap_analysis(uuid, text, integer) to service_role;
commit;
