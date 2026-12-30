import { z } from 'zod';
import { AUDIT_QUESTIONS, AUDIT_QUESTION_KEYS, auditOptionLabel } from './audit2027';
export const SPECIAL_SOURCE = 'special_application';
export const SMS_CONSENT_TEXT = 'I agree to receive recurring automated marketing and informational text messages from Ladybosslook LLC about free business analysis sessions, webinars, reminders and related offers at the number provided. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Consent is not a condition of purchase or applying for a free session.';
export const SPECIAL_CONSENT_VERSION = 'special-sms-v1';
export function normalizeSpecialPhone(value: string) {
  const clean = value.trim().replace(/[\s().-]/g, '');
  if (!clean) return '';
  if (/^\d{10}$/.test(clean)) return '+1' + clean;
  if (/^1\d{10}$/.test(clean)) return '+' + clean;
  return clean;
}
const choice = (key: keyof typeof AUDIT_QUESTIONS) => z.string().refine(v => AUDIT_QUESTIONS[key].options.some(o => o.value === v), 'Please select an option.');
export const specialApplicationSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(100),
  email: z.string().trim().toLowerCase().email('Please enter a valid email.').max(254),
  business: z.string().trim().min(2, 'Please enter your business and niche.').max(150),
  years: choice('years'), team: choice('team'), revenue: choice('revenue'), acquisition: choice('acquisition'),
  mainQuestion: z.string().trim().max(600).default(''),
  phone: z.string().max(40).transform(normalizeSpecialPhone).refine(v => !v || /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(v), 'Please enter a valid US or Canadian number.'),
  smsConsent: z.boolean().default(false),
}).superRefine((v, ctx) => { if (v.smsConsent && !v.phone) ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Enter a phone number to opt in to SMS.' }); });
export type SpecialApplication = z.infer<typeof specialApplicationSchema>;
export function specialWhatsAppUrl(a: SpecialApplication) {
  return 'https://wa.me/16265028538?text=' + encodeURIComponent([
    'Hi Ali, I submitted my application for a free 30-minute business analysis session.',
    `Name: ${a.name}\nBusiness: ${a.business}\nEmail: ${a.email}`,
    ...AUDIT_QUESTION_KEYS.map(k => `${AUDIT_QUESTIONS[k].en}: ${auditOptionLabel(k, a[k])}`),
    ...(a.mainQuestion ? [`My main question: ${a.mainQuestion}`] : []),
    'If selected, I would like to arrange a session.',
  ].join('\n\n'));
}
