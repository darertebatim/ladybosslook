import { test } from "node:test";
import { strict as assert } from "node:assert";
import { resolveVslProgramOffer } from "./vslProgramOffer";

const program = {
  price_amount: 49700, original_price: 99700, payment_type: "one-time",
  price_presets: [{ id: "special-id", slug: "special", label: "Special offer", price_amount: 29700, original_price: 99700, stripe_price_id: "price_special" }],
};
test("VSL special link resolves its saved price and label", () => {
  const offer = resolveVslProgramOffer(program, "special");
  assert.equal(offer?.now, 297);
  assert.equal(offer?.was, 997);
  assert.equal(offer?.label, "Special offer");
});
test("VSL special checkout carries the saved tier ID", () => {
  assert.equal(resolveVslProgramOffer(program, "special")?.paymentOption, "tier:special-id");
});
test("base VSL keeps program pricing without reserving a tier", () => {
  assert.equal(resolveVslProgramOffer(program)?.now, 497);
  assert.equal(resolveVslProgramOffer(program)?.paymentOption, null);
});
test("unknown VSL offer cannot silently buy at the default price", () => {
  assert.equal(resolveVslProgramOffer(program, "missing"), null);
});