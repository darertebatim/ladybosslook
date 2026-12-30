import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { specialApplicationSchema } from './specialApplication';
const application = { name: 'Test Client', email: 'test@example.com', business: 'Test Clinic', years: '1_3', team: 'solo', revenue: '50_150k', acquisition: 'referrals', phone: '', smsConsent: false };
test('allows applying without phone or SMS consent', () => assert.equal(specialApplicationSchema.safeParse(application).success, true));
test('requires phone when SMS is selected', () => assert.equal(specialApplicationSchema.safeParse({ ...application, smsConsent: true }).success, false));
test('normalizes US/Canada phone', () => assert.equal(specialApplicationSchema.parse({ ...application, phone: '(626) 502-8538', smsConsent: true }).phone, '+16265028538'));
test('rejects an invalid supplied phone even without consent', () => assert.equal(specialApplicationSchema.safeParse({ ...application, phone: '123' }).success, false));
