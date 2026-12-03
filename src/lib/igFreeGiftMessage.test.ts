import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildIgFreeGiftWhatsAppUrl } from "./igFreeGiftMessage";

test("gift submission opens the campaign WhatsApp with email, business and checklist PDF link", () => {
  const url = new URL(buildIgFreeGiftWhatsAppUrl({ email: " Ali@Example.com ", business: "Wellness & Care\nToronto" }));
  assert.equal(url.origin + url.pathname, "https://wa.me/16265028538");
  const message = url.searchParams.get("text") ?? "";
  assert.ok(message.includes("ali@example.com"));
  assert.ok(message.includes("Wellness & Care\nToronto"));
  assert.ok(message.includes("https://ladybosslook.com/igads-checklist"));
});

test("invalid email cannot create a WhatsApp gift submission", () => {
  assert.throws(() => buildIgFreeGiftWhatsAppUrl({ email: "invalid", business: "Salon" }));
});

test("business is required for the gift submission", () => {
  assert.throws(() => buildIgFreeGiftWhatsAppUrl({ email: "ali@example.com", business: " " }));
});