import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-timezone",
  "Cache-Control": "no-store",
};

const ALLOWED_SOURCES = new Set([
  "igads_registration",
  "aliagads_registration",
  "igadsfree_registration",
  "igfreewebinar_registration",
  "igfreewebinarali_registration",
  "startads_registration",
  "powerfree_registration",
]);

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Recovery requires the high-entropy token from the registrant's private link.
// An email address alone never reveals a name or any other registration detail.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ found: false }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const source = typeof body?.source === "string" ? body.source : "";
    const accessToken = typeof body?.accessToken === "string" ? body.accessToken : "";
    const roundId = typeof body?.roundId === "string" ? body.roundId : "";

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 255 ||
      !ALLOWED_SOURCES.has(source) ||
      !/^[a-f0-9]{64}$/.test(accessToken) ||
      (roundId && !/^[0-9a-f-]{36}$/i.test(roundId))
    ) {
      return json({ found: false }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const tokenHash = await hashToken(accessToken);
    let query = supabase
      .from("form_submissions")
      .select("name, meta")
      .eq("email", email)
      .eq("source", source)
      .eq("meta->>registration_access_token_hash", tokenHash)
      .order("submitted_at", { ascending: false })
      .limit(1);
    if (roundId) query = query.eq("round_id", roundId);

    const { data, error } = await query.maybeSingle();
    if (error) {
      console.error("Private webinar registration recovery failed", error);
      return json({ found: false }, 500);
    }

    return json(data ? { found: true, name: data.name, business: (data.meta as any)?.business ?? null } : { found: false });
  } catch (error) {
    console.error("Private webinar registration recovery failed", error);
    return json({ found: false }, 500);
  }
});
