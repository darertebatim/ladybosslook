/** Notifications have no navigation state; their check-ins finish on Path. */
export function getMoodReturnTo(state: { from?: string } | null | undefined): string {
  return state?.from || '/app/path';
}