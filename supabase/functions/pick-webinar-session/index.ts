import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { PICK_SOURCES, verifyPick } from "../_shared/pick-session.ts";

const SITE = "https://ladybosslook.com";
const UUID = /^[0-9a-f-]{36}$/i;

// One-tap session choice from the reminder email. The link is signed for one
// signup row and one round, so it cannot change anyone else's registration.
Deno.serve(async (req) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  const roundId = url.searchParams.get("round") ?? "";
  const sig = url.searchParams.get("sig") ?? "";
  const fail = (path = "/l/igfreewebinar") => Response.redirect(`${SITE}${path}`, 302);
  if (!UUID.test(id) || !UUID.test(roundId) || !/^[a-f0-9]{64}$/.test(sig)) return fail();
  if (!(await verifyPick(id, roundId, sig))) return fail();

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: row } = await supabase.from("form_submissions").select("id, email, source, meta").eq("id", id).maybeSingle();
  const base = row ? PICK_SOURCES[row.source] : undefined;
  if (!row || !base) return fail();
  const { data: round } = await supabase.from("program_rounds").select("id, status, first_session_date").eq("id", roundId).maybeSingle();
  if (!round || round.status !== "active" || new Date(round.first_session_date).getTime() < Date.now()) return fail(base);

  const meta = { ...(row.meta ?? {}) } as Record<string, unknown>;
  const already = meta.signup_step === "round" || meta.signup_step === "complete";
  if (!already) meta.signup_step = "round";
  meta.picked_via_email = true;
  await supabase.from("form_submissions").update({ round_id: roundId, meta }).eq("id", id);

  const thankYou = `${SITE}${base}/thankyou?round=${roundId}&email=${encodeURIComponent(row.email)}`;
  // Same confirmation email (calendar + session link) as picking on the page.
  await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-sixtraps-confirmation`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}` },
    body: JSON.stringify({ name: "دوست", email: row.email, programSlug: "igfreewebinar", prereqUrl: thankYou, sources: [row.source], roundId }),
  }).catch((e) => console.error("confirmation failed", e));

  return Response.redirect(thankYou, 302);
});
