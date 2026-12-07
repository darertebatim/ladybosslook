import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
};

// Only campaigns that use the step-by-step signup may update their own rows.
const ALLOWED_SOURCES = new Set(["igfreewebinarali_registration", "igfreewebinar_registration"]);

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Updates a signup started on step 1. The caller must hold the private token
// created with that signup; an email address alone cannot change anything.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const source = typeof body?.source === "string" ? body.source : "";
    const accessToken = typeof body?.accessToken === "string" ? body.accessToken : "";
    const roundId = typeof body?.roundId === "string" ? body.roundId : undefined;
    const name = typeof body?.name === "string" ? body.name.trim() : undefined;
    const business = typeof body?.business === "string" ? body.business.trim() : undefined;

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      !ALLOWED_SOURCES.has(source) ||
      !/^[a-f0-9]{64}$/.test(accessToken) ||
      (roundId !== undefined && !/^[0-9a-f-]{36}$/i.test(roundId)) ||
      (name !== undefined && (name.length < 2 || name.length > 100)) ||
      (business !== undefined && business.length > 120)
    ) {
      return json({ ok: false }, 400);
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const tokenHash = await hashToken(accessToken);
    const { data: row, error } = await supabase
      .from("form_submissions")
      .select("id, meta")
      .eq("email", email)
      .eq("source", source)
      .eq("meta->>registration_access_token_hash", tokenHash)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!row) return json({ ok: false }, 404);

    const patch: Record<string, unknown> = {};
    const meta = { ...(row.meta ?? {}) } as Record<string, unknown>;
    if (roundId) {
      const { data: round } = await supabase
        .from("program_rounds")
        .select("id, status")
        .eq("id", roundId)
        .maybeSingle();
      if (!round || round.status !== "active") return json({ ok: false }, 400);
      patch.round_id = roundId;
      meta.signup_step = "round";
    }
    if (name !== undefined) {
      patch.name = name;
      meta.signup_step = "complete";
    }
    if (business !== undefined) meta.business = business;
    patch.meta = meta;

    const { error: upErr } = await supabase.from("form_submissions").update(patch).eq("id", row.id);
    if (upErr) throw upErr;
    return json({ ok: true });
  } catch (err) {
    console.error("update-webinar-registration failed", err);
    return json({ ok: false }, 500);
  }
});
