import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildIgFreeGiftWhatsAppUrl } from "./igFreeGiftMessage";

test("email alone opens the campaign WhatsApp with the checklist PDF link", () => {
  const url = new URL(buildIgFreeGiftWhatsAppUrl({ email: " Ali@Example.com " }));
  assert.equal(url.origin + url.pathname, "https://wa.me/16265028538");
  const message = url.searchParams.get("text") ?? "";
  assert.ok(message.includes("ali@example.com"));
  assert.ok(message.includes("https://ladybosslook.com/igads-checklist"));
  assert.ok(message.includes("https://ladybosslook.com/casigads/ig-ads-webinar"));
});

test("invalid email cannot create a WhatsApp gift submission", () => {
  assert.throws(() => buildIgFreeGiftWhatsAppUrl({ email: "invalid" }));
});