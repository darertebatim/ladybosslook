export interface WebinarSupportMessageInput {
  title: string;
  name?: string;
  business?: string;
  email?: string;
  roundNumber?: number | null;
  roundName?: string | null;
  localDateTime?: string;
  losAngelesDateTime?: string;
  meetUrl?: string;
  thankYouUrl: string;
  reserveLiveGifts?: boolean;
}

export function buildWebinarThankYouUrl(
  basePath: string,
  roundId?: string,
  email?: string,
  accessToken?: string,
): string {
  const params = new URLSearchParams();
  if (roundId) params.set("round", roundId);
  if (email) params.set("email", email);
  if (accessToken) params.set("access", accessToken);
  const query = params.toString();
  return `https://ladybosslook.com${basePath}/thankyou${query ? `?${query}` : ""}`;
}

export function buildWebinarSupportMessage({
  title,
  name,
  business,
  email,
  roundNumber,
  roundName,
  localDateTime,
  losAngelesDateTime,
  meetUrl,
  thankYouUrl,
  reserveLiveGifts = false,
}: WebinarSupportMessageInput): string {
  const round = roundNumber != null
    ? `${roundNumber}${roundName ? ` — ${roundName}` : ""}`
    : roundName;
  const divider = "──────────";
  const identity = [
    name && `👤 نام: ${name}`,
    business && `💼 بیزینس: ${business}`,
    email && `📧 ایمیل: ${email}`,
  ].filter(Boolean);
  const session = [
    round && `📅 سانس: ${round}`,
    localDateTime && `🕒 به وقت من: ${localDateTime.replace(/\n/g, " — ")}`,
    losAngelesDateTime && `🌎 به وقت لس‌آنجلس: ${losAngelesDateTime}`,
  ].filter(Boolean);

  const blocks: string[] = [
    [
      "سلام استاد علی 🌷",
      reserveLiveGifts
        ? `در «${title}» ثبت‌نام کردم. لطفاً جای من و هدایای حاضرین لایو رو رزرو کنید و لینک ورود رو برام بفرستید.`
        : `در «${title}» ثبت‌نام کردم. لطفاً لینک ورود و جزئیات جلسه رو برام بفرستید.`,
    ].join("\n"),
  ];
  if (identity.length) blocks.push([divider, ...identity].join("\n"));
  if (session.length) blocks.push([divider, ...session].join("\n"));
  if (meetUrl) blocks.push(`🎥 لینک ورود (Google Meet):\n${meetUrl}`);
  blocks.push(`🔗 جزئیات ثبت‌نام من:\n${thankYouUrl}`);
  blocks.push("ممنونم 🌺✅");
  return blocks.join("\n\n");
}
