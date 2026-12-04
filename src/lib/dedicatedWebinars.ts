/** Dedicated-round webinar campaigns sharing the Start Ads landing / thank-you / gift pages. */
export interface DedicatedWebinar {
  slug: string;
  /** Lead Center / round-routing key when a page reuses another program (defaults to slug). */
  campaignKey?: string;
  basePath: string;
  regSource: string;
  waitlistSource: string;
  giftSource: string;
  metaEvent: string;
  metaContentName: string;
  liveContentName: string;
  defaultTitle: string;
  hostLine: string;
  icsName: string;
  /** Dedicated WhatsApp support number (digits only, no +). */
  whatsappNumber?: string;
  /** Display name used in email/page sender lines. */
  senderName?: string;
  /** Exact copy of the /l/igadsfree pages (same copy, video and pixel events), only slug/sources/paths differ. */
  igadsClone?: boolean;
  /** Thank-you page video (YouTube ID or URL) for this campaign. */
  thankYouVideoId?: string;
}

export const STARTADS_WEBINAR: DedicatedWebinar = {
  slug: "startads",
  basePath: "/l/startads",
  regSource: "startads_registration",
  waitlistSource: "startads_waitlist",
  giftSource: "igads_gifts",
  metaEvent: "StartAdsLead",
  metaContentName: "StartAds Session 1 Registration",
  liveContentName: "IG Ads Webinar Live",
  defaultTitle: "شروع تبلیغات اینستاگرامی",
  hostLine: "با علی لطفی · موسس Rilo",
  icsName: "startads.ics",
  whatsappNumber: "16265028538",
};

export const POWERFREE_WEBINAR: DedicatedWebinar = {
  slug: "powerfree",
  basePath: "/r/powerfree",
  regSource: "powerfree_registration",
  waitlistSource: "powerfree_waitlist",
  giftSource: "powerfree_gifts",
  metaEvent: "PowerFreeLead",
  metaContentName: "PowerFree Webinar Registration",
  liveContentName: "PowerFree Webinar Live",
  defaultTitle: "وبینار رایگان قدرت دو زبانه",
  hostLine: "با راضیه لیدی‌باس",
  icsName: "powerfree.ics",
  senderName: "Razie Ladyboss - Ladyboss Academy",
};

/** /l/igfreewebinar — duplicate of /l/igadsfree on its own program, with WhatsApp support. */
export const IGFREE_WEBINAR: DedicatedWebinar = {
  slug: "igfreewebinar",
  basePath: "/l/igfreewebinar",
  regSource: "igfreewebinar_registration",
  waitlistSource: "igfreewebinar_waitlist",
  giftSource: "igads_gifts",
  metaEvent: "IGAdsFreeLead",
  metaContentName: "Instagram Ads Webinar Registration",
  liveContentName: "IG Ads Webinar Live",
  defaultTitle: "وبینار رایگان افزایش مشتری ۲۰۲۷",
  hostLine: "",
  icsName: "igads-webinar.ics",
  whatsappNumber: "16265028538",
  igadsClone: true,
  thankYouVideoId: "GFinP-x2KXw",
};

/** /l/igfreewebinarali — test copy of IG Free Webinar on the same program and emails, with its own address, signups and round mode. */
export const IGFREE_ALI_WEBINAR: DedicatedWebinar = {
  ...IGFREE_WEBINAR,
  campaignKey: "igfreewebinarali",
  basePath: "/l/igfreewebinarali",
  regSource: "igfreewebinarali_registration",
  waitlistSource: "igfreewebinarali_waitlist",
};
