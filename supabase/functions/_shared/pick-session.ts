// Signed one-tap links that let a webinar signup who left before choosing a
// session pick one straight from an email.
export const PICK_SOURCES: Record<string, string> = {
  igfreewebinar_registration: "/l/igfreewebinar",
  igfreewebinarali_registration: "/l/igfreewebinarali",
};

async function key(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! + ":pick-session"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function signPick(rowId: string, roundId: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await key(), new TextEncoder().encode(`${rowId}.${roundId}`));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyPick(rowId: string, roundId: string, sig: string): Promise<boolean> {
  const expected = await signPick(rowId, roundId);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

/** LA calendar day of a round start, used to group same-day session choices. */
export const laDay = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(iso));
