// Email-first auth helpers.
//
// The auth screen asks for the email first, then decides which form to show:
// Sign in for an email that already has an account, Create account for a new one.
// These helpers keep that decision pure and testable.

export type AuthMode = 'login' | 'signup' | 'unknown';

export interface AccountCheckResult {
  exists?: boolean;
  hasPassword?: boolean;
}

export interface AuthDecision {
  mode: AuthMode;
  /** True when the account exists but was created with Apple/Google and has no password. */
  socialOnly: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return email.length > 0 && email.length <= 255 && EMAIL_RE.test(email);
}

export function resolveAuthMode(result: AccountCheckResult | null | undefined): AuthDecision {
  if (!result || typeof result.exists !== 'boolean') {
    // The lookup failed — fall back to the combined form so nobody gets stuck.
    return { mode: 'unknown', socialOnly: false };
  }
  if (!result.exists) return { mode: 'signup', socialOnly: false };
  return { mode: 'login', socialOnly: result.hasPassword === false };
}
