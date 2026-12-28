import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Keep this cheap: one person typing an email should not be able to hammer
// the auth admin API.
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW = 60_000;
const MAX_REQUESTS = 12;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = rateLimitStore.get(ip);

  if (!record || now > record.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return true;
  }

  if (record.count >= MAX_REQUESTS) return false;
  record.count += 1;
  return true;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    if (!checkRateLimit(ip)) {
      return json({ error: "Too many requests. Please try again later." }, 429);
    }

    const { email } = await req.json();
    const clean = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!clean || clean.length > 255 || !EMAIL_RE.test(clean)) {
      return json({ error: "Invalid email format" }, 400);
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // profiles is the app's own email index, so this stays a single indexed
    // lookup instead of paging through every auth user.
    const { data, error } = await admin
      .from("profiles")
      .select("id")
      .eq("email", clean)
      .limit(1);

    if (error) {
      console.error("check-account-exists profile lookup failed:", error.message);
      return json({ error: "Could not check this email. Please try again." }, 500);
    }

    const profile = data?.[0];
    if (!profile?.id) {
      return json({ exists: false });
    }

    // Know the sign-up method too: an Apple/Google account has no password, and
    // asking for one would only confuse the person.
    let hasPassword = true;
    try {
      const { data: userData } = await admin.auth.admin.getUserById(profile.id);
      const providers = new Set<string>();
      const appProvider = userData?.user?.app_metadata?.provider;
      if (typeof appProvider === "string") providers.add(appProvider);
      for (const identity of userData?.user?.identities ?? []) {
        if (typeof identity.provider === "string") providers.add(identity.provider);
      }
      if (providers.size > 0) hasPassword = providers.has("email");
    } catch (err) {
      console.error("check-account-exists provider lookup failed:", err);
    }

    return json({ exists: true, hasPassword });
  } catch (err) {
    console.error("check-account-exists failed:", err);
    return json({ error: "Could not check this email. Please try again." }, 500);
  }
});
