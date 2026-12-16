export interface LeadCampaign {
  key: string;
  label: string;
  labelFa?: string;
  programSlug: string;
  landingPath: string;
  thankYouPath: string;
  /** form_submissions.source used for the main registration */
  regSource: string;
  /** optional secondary sources (interest, recovery email, etc.) */
  extraSources: string[];
  /** Meta pixel custom event fired on signup */
  metaEvent: string;
  /** Edge function that sends the confirmation email */
  confirmationFunction?: string;
  emailOnly?: boolean;
}

export const LEAD_CAMPAIGNS: LeadCampaign[] = [
  {
    key: 'powerfree',
    label: 'PowerFree (Razie)',
    labelFa: 'وبینار رایگان قدرت دو زبانه',
    programSlug: 'powerfree',
    landingPath: '/r/powerfree',
    thankYouPath: '/r/powerfree/thankyou',
    regSource: 'powerfree_registration',
    extraSources: ['powerfree_waitlist'],
    metaEvent: 'PowerFreeLead',
    confirmationFunction: 'send-sixtraps-confirmation',
  },
  {
    key: 'startads',
    label: 'Start Ads (Session 1 free)',
    labelFa: 'شروع تبلیغات اینستاگرامی — جلسه اول رایگان',
    programSlug: 'startads',
    landingPath: '/l/startads',
    thankYouPath: '/l/startads/thankyou',
    regSource: 'startads_registration',
    extraSources: ['startads_waitlist'],
    metaEvent: 'StartAdsLead',
    confirmationFunction: 'send-sixtraps-confirmation',
  },
  {
    key: 'igthree',
    label: 'IG Three (video)',
    programSlug: 'customerwithigads',
    landingPath: '/l/igthree',
    thankYouPath: '/l/igthree/watch',
    regSource: 'igthree_video',
    extraSources: ['igthree_waitlist', 'igthree_program_waitlist'],
    metaEvent: 'IGThreeLead',
  },
  {
    key: 'igadsin',
    label: 'IG Ads In (email → program)',
    programSlug: 'casigads',
    landingPath: '/l/igadsin',
    thankYouPath: '/l/igadsprogram',
    regSource: 'igadsin_signup',
    extraSources: [],
    metaEvent: 'IGAdsInLead',
    emailOnly: true,
  },
  {
    key: 'audit2027',
    label: 'Audit 2027 (30-min analysis applications)',
    labelFa: 'مشاوره آنالیز ۳۰ دقیقه‌ای بیزینس',
    programSlug: 'audit2027',
    landingPath: '/l/audit2027',
    thankYouPath: '/l/audit2027/thankyou',
    regSource: 'audit2027_application',
    extraSources: [],
    metaEvent: 'none',
  },
  {
    key: 'assertive',
    label: 'Assertive Expression (video)',
    labelFa: 'ویدیو بیان اسرتیو برای خانم‌های مهاجر',
    programSlug: 'customerwithigads',
    landingPath: '/l/assertive',
    thankYouPath: '/l/assertive',
    regSource: 'assertive_waitlist',
    extraSources: [],
    metaEvent: 'AssertiveLead',
  },
  {
    key: 'sixtraps',
    label: '6 Instagram Traps',
    labelFa: 'وبینار ۶ تله اینستاگرام',
    programSlug: 'instagram6traps',
    landingPath: '/sixtraps',
    thankYouPath: '/thankyousixtraps',
    regSource: 'sixtraps_registration',
    extraSources: ['presixtraps_interest', 'sixtraps_additional_email'],
    metaEvent: 'SixTrapsLead',
    confirmationFunction: 'send-sixtraps-confirmation',
  },
  {
    key: 'smartinsta',
    label: 'Smart Instagram Framework',
    labelFa: 'فریم‌ورک هوشمند اینستاگرام',
    programSlug: 'smartinstagramframework',
    landingPath: '/smartinstaframework',
    thankYouPath: '/thankyousmartinstaframework',
    regSource: 'smartinsta_registration',
    extraSources: ['smartinsta_additional_email'],
    metaEvent: 'SmartInstaLead',
    confirmationFunction: 'send-sixtraps-confirmation',
    emailOnly: true,
  },
  {
    key: 'igads',
    label: 'Instagram Ads',
    labelFa: 'وبینار جذب مشتری با اینستاگرام ادز',
    programSlug: 'igadsfree',
    landingPath: '/l/igadsfree',
    thankYouPath: '/l/igadsfree/thankyou',
    regSource: 'igads_registration',
    extraSources: ['preigads_interest', 'igads_additional_email', 'igads_waitlist'],
    metaEvent: 'IGAdsFreeLead',
    confirmationFunction: 'send-sixtraps-confirmation',
  },
  {
    key: 'igfreewebinar',
    label: 'IG Free Webinar',
    labelFa: 'وبینار رایگان افزایش مشتری ۲۰۲۷',
    programSlug: 'igfreewebinar',
    landingPath: '/l/igfreewebinar',
    thankYouPath: '/l/igfreewebinar/thankyou',
    regSource: 'igfreewebinar_registration',
    extraSources: ['igfreewebinar_waitlist'],
    metaEvent: 'IGAdsFreeLead',
    confirmationFunction: 'send-sixtraps-confirmation',
  },
  {
    key: 'igfreewebinarali',
    label: 'IG Free Webinar Ali',
    labelFa: 'وبینار رایگان افزایش مشتری ۲۰۲۷ (علی)',
    programSlug: 'igfreewebinar',
    landingPath: '/l/igfreewebinarali',
    thankYouPath: '/l/igfreewebinarali/thankyou',
    regSource: 'igfreewebinarali_registration',
    extraSources: ['igfreewebinarali_waitlist'],
    metaEvent: 'IGAdsFreeLead',
    confirmationFunction: 'send-sixtraps-confirmation',
  },
  {
    key: 'aliagads',
    label: 'Instagram Ads (Ali)',
    labelFa: 'وبینار اینستاگرام ادز (علی)',
    programSlug: 'igadsfree',
    landingPath: '/l/aliagads',
    thankYouPath: '/l/aliagads/thankyou',
    regSource: 'aliagads_registration',
    extraSources: ['aliagads_waitlist'],
    metaEvent: 'IGAdsFreeLead',
    confirmationFunction: 'send-sixtraps-confirmation',
  },
  {
    key: 'customerwithigads',
    label: 'Customers with Instagram (video)',
    labelFa: 'ویدیو بهترین روش جذب مشتری از اینستاگرام',
    programSlug: 'customerwithigads',
    landingPath: '/l/customerwithigads',
    thankYouPath: '/l/customerwithigads',
    regSource: 'customerwithigads_waitlist',
    extraSources: [],
    metaEvent: 'CustomerWithIgAdsLead',
  },
];

export const ALL_LEAD_SOURCES = LEAD_CAMPAIGNS.flatMap((c) => [c.regSource, ...c.extraSources]);

export function campaignBySource(source: string | null): LeadCampaign | undefined {
  if (!source) return undefined;
  return LEAD_CAMPAIGNS.find((c) => c.regSource === source || c.extraSources.includes(source));
}
