import { test } from "node:test";
import { strict as assert } from "node:assert";
import { decodeAuditEmailParam, AUDIT_STEPS, validateAuditStep, auditApplicationSchema, buildAuditSubmissionRow, buildAuditWhatsAppUrl } from "./audit2027";

const valid = {
  name: " Sara Ahmadi ",
  email: " Sara@Example.com ",
  business: "Skin clinic",
  years: "3_5",
  team: "small",
  revenue: "150_300k",
  acquisition: "referrals",
  bottleneck: ["inconsistent_clients", "ineffective_ads"],
  mainQuestion: "How can I make client flow predictable?",
};

test("each popup step requires its own answers without requiring later answers", () => {
  const answers: Partial<typeof valid> = {};
  AUDIT_STEPS.forEach((fields, step) => {
    assert.deepEqual(Object.keys(validateAuditStep(step, answers)), fields.filter((field) => field !== "mainQuestion"));
    fields.forEach((field) => { Object.assign(answers, { [field]: valid[field] }); });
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
    bottleneck: "ورودی مشتری‌هام منظم و قابل پیش‌بینی نیست؛ تبلیغاتم نتیجه کافی نمیاره",
    bottleneck_choices: ["inconsistent_clients", "ineffective_ads"],
    mainQuestion: "How can I make client flow predictable?",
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
  assert.ok(message.includes("ورودی مشتری‌هام منظم و قابل پیش‌بینی نیست"));
  assert.ok(message.includes("تبلیغاتم نتیجه کافی نمیاره"));
  assert.ok(message.includes(valid.mainQuestion));
});

test("every stage question must be answered with one of its options", () => {
  for (const key of ["years", "team", "revenue", "acquisition"] as const) {
    assert.equal(auditApplicationSchema.safeParse({ ...valid, [key]: undefined }).success, false);
    assert.equal(auditApplicationSchema.safeParse({ ...valid, [key]: "something_else" }).success, false);
  }
  assert.equal(auditApplicationSchema.safeParse({ ...valid, email: "invalid" }).success, false);
  assert.equal(auditApplicationSchema.safeParse({ ...valid, bottleneck: [] }).success, true);
});

test("the final step asks only the optional question and permits submission without bottlenecks", () => {
  assert.deepEqual(AUDIT_STEPS[AUDIT_STEPS.length - 1], ["mainQuestion"]);
  assert.deepEqual(validateAuditStep(AUDIT_STEPS.length - 1, {}), {});
  const input = { ...valid, bottleneck: undefined, mainQuestion: "" };
  assert.equal(auditApplicationSchema.safeParse(input).success, true);
  assert.deepEqual(buildAuditSubmissionRow(input).meta.bottleneck_choices, []);
  const message = new URL(buildAuditWhatsAppUrl(input)).searchParams.get("text") ?? "";
  assert.equal(message.includes("🚧"), false);
  assert.equal(message.includes("❓"), false);
});

test("multiple bottlenecks are accepted, deduplicated and unknown options are rejected", () => {
  assert.deepEqual(auditApplicationSchema.parse({ ...valid, bottleneck: ["capacity", "capacity", "ineffective_ads"] }).bottleneck, ["capacity", "ineffective_ads"]);
  assert.equal(auditApplicationSchema.safeParse({ ...valid, bottleneck: ["unknown"] }).success, false);
});

test("the main session question is optional and included only when supplied", () => {
  for (const mainQuestion of [undefined, "", "  "]) {
    const input = { ...valid, mainQuestion };
    assert.equal(auditApplicationSchema.safeParse(input).success, true);
    assert.equal(buildAuditSubmissionRow(input).meta.mainQuestion, "");
    assert.equal(decodeURIComponent(buildAuditWhatsAppUrl(input)).includes("❓"), false);
  }
  assert.equal(auditApplicationSchema.safeParse({ ...valid, mainQuestion: "x".repeat(601) }).success, false);
});

test("the offer email link pre-fills the applicant's email and ignores anything else", () => {
  assert.equal(decodeAuditEmailParam("c2FyYStiaXpAZXhhbXBsZS5jb20"), "sara+biz@example.com");
  assert.equal(decodeAuditEmailParam(btoa(" Sara@Example.com ")), "sara@example.com");
  assert.equal(decodeAuditEmailParam(btoa("not an email")), "");
  assert.equal(decodeAuditEmailParam("%%%"), "");
  assert.equal(decodeAuditEmailParam(null), "");
});
