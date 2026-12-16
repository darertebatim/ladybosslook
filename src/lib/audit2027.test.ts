import { test } from "node:test";
import { strict as assert } from "node:assert";
import { AUDIT_STEPS, validateAuditStep, auditApplicationSchema, buildAuditSubmissionRow, buildAuditWhatsAppUrl } from "./audit2027";

const valid = {
  name: " Sara Ahmadi ",
  email: " Sara@Example.com ",
  business: "Skin clinic",
  years: "3_5",
  team: "small",
  revenue: "150_300k",
  acquisition: "referrals",
  bottleneck: "Clients only come from referrals",
};

test("each popup step requires its own answers without requiring later answers", () => {
  const answers: Partial<typeof valid> = {};
  AUDIT_STEPS.forEach((fields, step) => {
    assert.deepEqual(Object.keys(validateAuditStep(step, answers)), fields);
    fields.forEach((field) => { answers[field] = valid[field]; });
    assert.deepEqual(validateAuditStep(step, answers), {});
  });
  assert.equal(auditApplicationSchema.safeParse(answers).success, true);
});

test("an application is saved with its stage answers and no phone or city", () => {
  const row = buildAuditSubmissionRow(valid);
  assert.equal(row.source, "audit2027_application");
  assert.equal(row.email, "sara@example.com");
  assert.equal(row.name, "Sara Ahmadi");
  assert.equal(row.phone, "");
  assert.equal(row.city, "");
  assert.deepEqual(row.meta, {
    business: "Skin clinic",
    years: "3_5",
    team: "small",
    revenue: "150_300k",
    acquisition: "referrals",
    bottleneck: "Clients only come from referrals",
  });
});

test("the WhatsApp message goes to Ali with the applicant's name, business and answers", () => {
  const url = new URL(buildAuditWhatsAppUrl(valid));
  assert.equal(url.origin + url.pathname, "https://wa.me/16265028538");
  const message = url.searchParams.get("text") ?? "";
  assert.ok(message.startsWith("سلام استاد علی"));
  assert.ok(message.includes("مشاوره آنالیز ۳۰ دقیقه‌ای"));
  assert.ok(message.includes("Sara Ahmadi"));
  assert.ok(message.includes("Skin clinic"));
  assert.ok(message.includes("sara@example.com"));
  assert.ok(message.includes("۳ تا ۵ سال"));
  assert.ok(message.includes("۱۵۰ تا ۳۰۰ هزار دلار"));
  assert.ok(message.includes("Clients only come from referrals"));
});

test("every stage question must be answered with one of its options", () => {
  for (const key of ["years", "team", "revenue", "acquisition"] as const) {
    assert.equal(auditApplicationSchema.safeParse({ ...valid, [key]: undefined }).success, false);
    assert.equal(auditApplicationSchema.safeParse({ ...valid, [key]: "something_else" }).success, false);
  }
  assert.equal(auditApplicationSchema.safeParse({ ...valid, email: "invalid" }).success, false);
  assert.equal(auditApplicationSchema.safeParse({ ...valid, bottleneck: "" }).success, false);
});
