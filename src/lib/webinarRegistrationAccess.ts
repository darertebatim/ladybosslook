const HEX = "0123456789abcdef";

/** A high-entropy capability link lets only the registrant recover their own details. */
export function createWebinarRegistrationAccessToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => HEX[byte >> 4] + HEX[byte & 15]).join("");
}

/** Store only a hash so database reads never expose a usable recovery link. */
export async function hashWebinarRegistrationAccessToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
