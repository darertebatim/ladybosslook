import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { z } from 'npm:zod@3.23.8';
import { notifyOwner } from 'npm:@lovable.dev/email-js@0.12.0';
const CONSENT = 'I agree to receive recurring automated marketing and informational text messages from Ladybosslook LLC about free business analysis sessions, webinars, reminders and related offers at the number provided. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Consent is not a condition of purchase or applying for a free session.';
const schema = z.object({
  name: z.string().trim().min(2).max(100), email: z.string().trim().toLowerCase().email().max(254), business: z.string().trim().min(2).max(150),
  years: z.enum(['under_1','1_3','3_5','5_plus']), team: z.enum(['solo','small','staffed']), revenue: z.enum(['under_50k','50_150k','150_300k','300k_plus']), acquisition: z.enum(['referrals','organic','ads']),
  mainQuestion: z.string().trim().max(600).default(''), phone: z.string().max(40).refine(v => !v || /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(v)), smsConsent: z.boolean().default(false), trap: z.string().max(1000).default(''),
}).refine(v => !v.smsConsent || !!v.phone, { path: ['phone'], message: 'A phone number is needed for SMS consent.' });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid application', fields: parsed.error.flatten().fieldErrors }, 400);
    const a = parsed.data;
    if (a.trap) return json({ ok: true });
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { error } = await db.from('form_submissions').insert({ id, name: a.name, email: a.email, phone: a.phone, city: '', round_id: null, source: 'special_application', meta: {
      business: a.business, years: a.years, team: a.team, revenue: a.revenue, acquisition: a.acquisition, mainQuestion: a.mainQuestion,
      language: 'en', landing_page: '/l/special', sms_consent: a.smsConsent,
      sms_consent_at: a.smsConsent ? now : null, sms_consent_text: a.smsConsent ? CONSENT : null, sms_consent_version: 'special-sms-v1', sms_sending_enabled: false,
    } });
    if (error) { console.error('Special application insert failed', error.code); return json({ error: 'Application could not be saved' }, 500); }
    try {
    const result = await notifyOwner({ subject: 'New Special business analysis application', text: `Name: ${a.name}\nEmail: ${a.email}\nBusiness: ${a.business}\nYears: ${a.years}\nTeam: ${a.team}\nAnnual revenue: ${a.revenue}\nClient source: ${a.acquisition}\nQuestion: ${a.mainQuestion || 'Not provided'}\nSMS consent: ${a.smsConsent ? 'Yes' : 'No'}\n\nView in Lead Center → Audit 2027 applications (Special page).`, replyTo: a.email }, { apiKey: Deno.env.get('LOVABLE_API_KEY')!, idempotencyKey: `special-${id}` });
    console.log('owner notification', JSON.stringify(result));
    } catch { console.error('Owner notification unavailable; application saved'); }
    return json({ ok: true });
  } catch { console.error('Special application handler failed'); return json({ error: 'Application could not be saved' }, 500); }
});
