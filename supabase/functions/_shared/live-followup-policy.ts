/** IG Free now sells Acquisition in the same webinar; its old invites are off. */
export function liveFollowupsEnabled(programSlug: string): boolean {
  return programSlug !== "igfreewebinar";
}