import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

// Public, read-only: returns only an aggregate count for a webinar's live/next round. No personal data.
const PROGRAMS: Record<string, string[]> = {
  igfreewebinar: ["igfreewebinar_registration", "igfreewebinarali_registration"],
};
const LIVE_WINDOW_MS = 3 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "public, max-age=60" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const program = typeof body?.program === "string" ? body.program : "";
  const sources = PROGRAMS[program];
  if (!sources) return json({ error: "unknown program" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const since = new Date(Date.now() - LIVE_WINDOW_MS).toISOString();
  const { data: rounds, error } = await db.from("program_rounds")
    .select("id, round_name, first_session_date")
    .eq("program_slug", program).neq("status", "cancelled")
    .gte("first_session_date", since)
    .order("first_session_date", { ascending: true }).limit(1);
  if (error) return json({ error: "lookup failed" }, 500);
  const round = rounds?.[0];
  if (!round) return json({ count: 0, round: null });

  const emails = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await db.from("form_submissions").select("email")
      .eq("round_id", round.id).in("source", sources).range(from, from + 999);
    if (e) return json({ error: "count failed" }, 500);
    for (const r of data ?? []) if (r.email) emails.add(String(r.email).trim().toLowerCase());
    if (!data || data.length < 1000) break;
  }
  const live = new Date(round.first_session_date).getTime() <= Date.now();
  return json({ count: emails.size, startsAt: round.first_session_date, live });
});
