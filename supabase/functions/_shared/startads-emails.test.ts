import assert from "node:assert/strict";
import { buildStartAdsHtml } from "./startads-emails.ts";

const base = {
  name: "Sara",
  sessionStart: new Date("2026-12-03T00:00:00Z"),
  meetUrl: "https://meet.google.com/nqc-gztw-imp",
  thankYouUrl: "https://ladybosslook.com/l/startads/thankyou?round=2",
  calendarUrl: "https://calendar.google.com/",
};

for (const kind of ["after3h", "after24h"] as const) {
  Deno.test(`${kind} directs purchases to the December special offer`, () => {
    const html = buildStartAdsHtml({ ...base, kind });
    const urls = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    assert.ok(urls.includes("https://ladybosslook.com/casigads/december-special"));
    assert.ok(!urls.includes("https://ladybosslook.com/startads"));
  });
}