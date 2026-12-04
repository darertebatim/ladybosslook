import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildWebinarSupportMessage, buildWebinarThankYouUrl } from "./webinarSupportMessage";

test("thank-you link preserves the registrant's exact round and email", () => {
  assert.equal(
    buildWebinarThankYouUrl("/l/igfreewebinar", "round-123", "ali@example.com"),
    "https://ladybosslook.com/l/igfreewebinar/thankyou?round=round-123&email=ali%40example.com",
  );
});

test("private thank-you link carries the recovery token without putting the name in the URL", () => {
  const url = buildWebinarThankYouUrl(
    "/l/igfreewebinar",
    "round-123",
    "ali@example.com",
    "a".repeat(64),
  );
  assert.equal(
    url,
    `https://ladybosslook.com/l/igfreewebinar/thankyou?round=round-123&email=ali%40example.com&access=${"a".repeat(64)}`,
  );
  assert.doesNotMatch(url, /name=/i);
});

test("WhatsApp message includes identity, round, both session times, and thank-you link", () => {
  const message = buildWebinarSupportMessage({
    title: "وبینار رایگان افزایش مشتری ۲۰۲۷",
    name: "Ali",
    business: "Ali Bakery",
    email: "ali@example.com",
    roundNumber: 2,
    roundName: "Evening",
    localDateTime: "4:00 PM, Wednesday\n(America/Vancouver), November 18, 2026",
    losAngelesDateTime: "Wed, Nov 18, 2026, 4:00 PM PT",
    meetUrl: "https://meet.google.com/nqc-gztw-imp",
    thankYouUrl: "https://ladybosslook.com/l/igfreewebinar/thankyou?round=round-123&email=ali%40example.com",
    reserveLiveGifts: true,
  });

  assert.match(message, /نام: Ali/);
  assert.match(message, /بیزینس: Ali Bakery/);
  assert.match(message, /ایمیل: ali@example\.com/);
  assert.doesNotMatch(message, /شهر:/);
  assert.match(message, /سانس: 2 — Evening/);
  assert.match(message, /به وقت من: 4:00 PM, Wednesday — \(America\/Vancouver\), November 18, 2026/);
  assert.match(message, /به وقت لس‌آنجلس: Wed, Nov 18, 2026, 4:00 PM PT/);
  assert.match(message, /لینک ورود \(Google Meet\):\nhttps:\/\/meet\.google\.com\/nqc-gztw-imp/);
  assert.ok(message.includes("https://ladybosslook.com/l/igfreewebinar/thankyou?round=round-123&email=ali%40example.com"));
});

test("WhatsApp message omits the meeting line when the round has no Meet link", () => {
  const message = buildWebinarSupportMessage({
    title: "وبینار رایگان افزایش مشتری ۲۰۲۷",
    email: "ali@example.com",
    meetUrl: "",
    thankYouUrl: "https://ladybosslook.com/l/igfreewebinar/thankyou",
  });

  assert.doesNotMatch(message, /Google Meet/);
  assert.ok(message.includes("https://ladybosslook.com/l/igfreewebinar/thankyou"));
});
