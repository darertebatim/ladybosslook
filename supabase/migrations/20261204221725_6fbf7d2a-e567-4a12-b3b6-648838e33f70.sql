CREATE OR REPLACE FUNCTION public.refresh_webinar_exact_email_jobs(p_round_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r record; j record; kind text; due_at timestamptz; run_at timestamptz;
  job_name text; template_command text; send_command text; callback_command text;
BEGIN
  FOR j IN SELECT jobid FROM cron.job WHERE jobname IN (
    'webinar-exact-' || p_round_id || '-onehour', 'webinar-exact-' || p_round_id || '-start',
    'webinar-exact-' || p_round_id || '-2h', 'webinar-exact-' || p_round_id || '-24h'
  ) LOOP PERFORM cron.unschedule(j.jobid); END LOOP;
  SELECT id, program_slug, first_session_date INTO r FROM public.program_rounds WHERE id = p_round_id;
  IF NOT FOUND OR r.program_slug NOT IN ('igadsfree','startads','powerfree','igfreewebinar') OR r.first_session_date IS NULL THEN RETURN; END IF;
  FOREACH kind IN ARRAY CASE WHEN r.program_slug = 'igfreewebinar' THEN ARRAY['onehour','start','2h','24h'] ELSE ARRAY['onehour','start'] END LOOP
    due_at := CASE kind WHEN 'onehour' THEN r.first_session_date - interval '1 hour' WHEN '2h' THEN r.first_session_date + interval '2 hours' WHEN '24h' THEN r.first_session_date + interval '24 hours' ELSE r.first_session_date END;
    IF due_at <= now() THEN CONTINUE; END IF;
    SELECT command INTO template_command FROM cron.job WHERE jobname = CASE WHEN kind IN ('2h','24h') THEN 'send-live-followup-emails-hourly' ELSE 'send-webinar-day-emails-hourly' END AND active LIMIT 1;
    IF template_command IS NULL THEN RAISE EXCEPTION 'Existing authenticated webinar schedule is missing'; END IF;
    run_at := date_trunc('minute', due_at);
    IF run_at < due_at THEN run_at := run_at + interval '1 minute'; END IF;
    job_name := 'webinar-exact-' || p_round_id || '-' || kind;
    send_command := replace(template_command, '''{}''::jsonb', quote_literal(jsonb_build_object('round_id',p_round_id,'kind',kind)::text) || '::jsonb');
    IF send_command = template_command THEN RAISE EXCEPTION 'Unexpected webinar callback template'; END IF;
    send_command := regexp_replace(send_command, 'SELECT\s+net.http_post', 'PERFORM net.http_post', 'i');
    send_command := regexp_replace(send_command, '\s+as\s+request_id', '', 'i');
    callback_command := format('DO $dispatch$ BEGIN IF now() >= %L::timestamptz AND now() < %L::timestamptz + interval ''5 minutes'' THEN %s END IF; PERFORM cron.unschedule(%L); END $dispatch$;', due_at, due_at, send_command, job_name);
    PERFORM cron.schedule(job_name, format('%s %s %s %s *', extract(minute FROM run_at AT TIME ZONE 'UTC')::int, extract(hour FROM run_at AT TIME ZONE 'UTC')::int, extract(day FROM run_at AT TIME ZONE 'UTC')::int, extract(month FROM run_at AT TIME ZONE 'UTC')::int), callback_command);
  END LOOP;
END $function$;
SELECT public.refresh_webinar_exact_email_jobs(id) FROM public.program_rounds WHERE program_slug = 'igfreewebinar' AND first_session_date > now();