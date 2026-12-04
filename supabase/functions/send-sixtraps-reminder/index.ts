import { trackedCalUrl } from "../_shared/calendar-track.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { buildUnsubUrl, unsubHeaders, appendUnsubFooter, fetchUnsubscribed } from "../_shared/unsubscribe.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const resend = new Resend(RESEND_API_KEY);


// Support smart-link: opens the Rilo app support chat on mobile; on desktop
// it redirects to the web support chat (/dashboard/chat). Users can also
// simply reply to the email.
const SUPPORT_URL =
  "https://ladyboss.onelink.me/lt6v?af_xp=custom&pid=email_support&c=lead_email&deep_link_value=support&af_web_dp=https%3A%2F%2Fladybosslook.com%2Fdashboard%2Fchat";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-timezone",
};

const p = (t: string) =>
  `<p dir="rtl" style="margin:0 0 12px;font-size:15px;line-height:2;text-align:right;direction:rtl;">${t}</p>`;

interface Campaign {
  programSlug: string;
  sources: string[];
  prereqUrl: string;
  signupUrl: string;
  fallbackTitle: string;
  reminderHeadline: string;
  reminderClosing: string;
  /** Custom lead paragraphs for the reminder email (replaces the default admin questions). */
  reminderBody?: string[];
  /** Button text for the prereq-video CTA in the reminder email. */
  reminderVideoCta?: string;
  /** Prompt above the add-to-calendar button in the reminder email. */
  reminderCalendarPrompt?: string;
  /** Scarcity box rendered after the calendar button in the reminder email. */
  reminderScarcity?: string;
  subjects: {
    reminder: string;
    joinNow: string;
    morning: string;
    nextSession: string;
    timeChange: string;
  };
  morningBody: string;
  nextSessionBody: string;
  /** Show the multi-city time table in the "next session" email. */
  nextSessionShowTimes?: boolean;
  /** Extra block rendered right after the signup button in the "next session" email. */
  nextSessionAfterCta?: string;
  /** Sender line + signature (defaults to Ali Lotfi). */
  from?: string;
  signoff?: string;
  nextSessionCta?: string;
}

const CAMPAIGNS: Record<string, Campaign> = {
  powerfree: {
    programSlug: "powerfree",
    sources: ["powerfree_registration", "powerfree_waitlist"],
    prereqUrl: "https://ladybosslook.com/r/powerfree/thankyou",
    signupUrl: "https://ladybosslook.com/r/powerfree",
    fallbackTitle: "وبینار رایگان قدرت دو زبانه",
    reminderHeadline: "",
    reminderClosing: "",
    from: "Razie Ladyboss <hi@ladybosslook.com>",
    signoff: "راضیه لیدی‌باس",
    nextSessionCta: "رزرو صندلی در جلسه جدید",
    subjects: {
      reminder: "", joinNow: "", morning: "", timeChange: "",
      nextSession: "خانم رئیس، جات توی وبینار قدرت دو زبانه خالی بود 🤍 (یک فرصت دیگه)",
    },
    morningBody: "",
    nextSessionBody: [
      p("جات توی وبینار زنده <strong>«قدرت دو زبانه»</strong> خالی بود 🤍"),
      p("می‌دونم زندگی بعد از مهاجرت چقدر شلوغه — کار، بچه‌ها، خستگی… و دقیقاً برای همین این وبینار رو ساختم."),
      p("<strong>توی اون ۹۰ دقیقه با هم دیدیم:</strong>"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>چرا بعد از مهاجرت اعتماد به نفس و قدرتمون افت می‌کنه</li>
        <li>۳ باور اشتباهی که ما رو سال‌ها عقب نگه می‌داره</li>
        <li>نقشه راه رسیدن به قدرت ۱۰ برابری در هر دو زبان</li>
        <li>و یک تست قدرت درونی + PDF تحلیلش که فقط به حاضرین هدیه دادیم 🎁</li>
      </ul>`,
      p("ولی یه فرصت دیگه داری — <strong>فقط یکی</strong>: <strong>چهارشنبه شب</strong> آخرین جلسه زنده رو برگزار می‌کنم."),
      p("راستشو بگم: این وبینار <strong>بازپخش نداره</strong>. نه لینکی میاد، نه فایلی می‌مونه. هر کی نیاد، ۹۰ دقیقه تجربه و اون هدیه ویژه حاضرین رو <strong>برای همیشه</strong> از دست داده."),
      p("پس اگه جدی‌ای که می‌خوای قدرتت رو پس بگیری، همین الان صندلیت رو رزرو کن — چون دفعه بعد دیگه خبری نیست ⏳"),
      p("ساعت دقیق جلسه و لینک ورود رو توی صفحه وبینار گذاشتم 👇"),
    ].join(""),
    nextSessionShowTimes: false,
  },
  sixtraps: {
    programSlug: "instagram6traps",
    sources: ["sixtraps_registration", "presixtraps_interest"],
    prereqUrl: "https://ladybosslook.com/thankyousixtraps",
    signupUrl: "https://ladybosslook.com/sixtraps",
    fallbackTitle: "وبینار ۶ تله اینستاگرام",
    reminderHeadline: "میخوام مطمئن بشم وبینار رو از دست نمیدین 🌷",
    reminderClosing: "🌷🌷 منتظرتون هستم",
    subjects: {
      reminder: "یادآوری وبینار + ویدیوی پیش‌نیاز 🌷",
      joinNow: "وبینار در حال شروع است — همین حالا وارد شوید 🚀",
      morning: "امروز: ۶ تله اینستاگرامی بیزینس‌های ایرانی در آمریکا و کانادا 🌷",
      nextSession: "جلسه زنده رو از دست دادی؟ هفته آینده دوباره برگزار می‌شه 🌷",
      timeChange: "مهم: تغییر ساعت وبینار ⏰",
    },
    morningBody: [
      p("ممکن است مرتب در اینستاگرام پست بگذارید،<br>بازدید بگیرید،<br>حتی افراد زیادی وارد پیجتان شوند…"),
      p("اما در نهایت، تعداد مشتری‌ها و درآمدی که از اینستاگرام می‌گیرید، با تمام وقتی که برایش می‌گذارید متناسب نباشد."),
      p("<strong>مشکل لزوماً کم‌کاری شما نیست.</strong>"),
      p("بسیاری از بیزینس‌های ایرانی در آمریکا و کانادا، بدون اینکه متوجه باشند، درگیر چند اشتباه پنهان هستند:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>چرا بازدیدها به مشتری تبدیل نمی‌شوند؟</li>
        <li>چرا افراد وارد پیج می‌شوند، اما پیام نمی‌دهند؟</li>
        <li>چرا بعضی بیزینس‌ها با فالوور کمتر، فروش بیشتری دارند؟</li>
        <li>و چرا روش‌هایی که در ایران جواب می‌دادند، اینجا نتیجه مشابهی نمی‌سازند؟</li>
      </ul>`,
      p("<strong>امروز در وبینار رایگان:</strong>"),
      p("«۶ تله اینستاگرامی بیزینس‌های ایرانی در آمریکا و کانادا»"),
      p("این ۶ اشتباه را قدم‌به‌قدم بررسی می‌کنم و به شما نشان می‌دهم چطور از اینستاگرام برای سه نتیجه واقعی استفاده کنید:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>جذب مشتری بیشتر</li>
        <li>جلوگیری از هدررفتن مشتری‌های بالقوه</li>
        <li>ساختن درآمد بیشتر، بدون اینکه تمام وقتتان را صرف تولید محتوا کنید</li>
      </ul>`,
      p("این وبینار درباره بیشتر پست‌گذاشتن یا دنبال‌کردن ترندها نیست."),
      p("قرار است یاد بگیرید اینستاگرام دقیقاً چه نقشی باید در بیزینس شما داشته باشد و چرا ممکن است روش فعلی‌تان، با وجود تمام زحمتی که می‌کشید، نتیجه‌ای که می‌خواهید را نسازد."),
    ].join(""),
    nextSessionBody: [
      p("وبینار با حضور بیش از ۲۰۰ نفر از ایرانیان، با بالاترین رضایت برگزار شد. اما اگر جلسه زنده را از دست دادید، آخرین فرصت برای تبدیل اینستاگرامتان به یک منبع درآمد باقی مانده است…"),
      p("خبر خوب: هفته آینده یک جلسه دیگه از وبینار «۶ تله اینستاگرام» برگزار می‌شه. کافیه روی دکمه زیر بزنید و برای جلسه جدید ثبت‌نام کنید."),
    ].join(""),
    nextSessionShowTimes: true,
  },
  igads: {
    programSlug: "igadsfree",
    sources: ["igads_registration", "preigads_interest"],
    prereqUrl: "https://ladybosslook.com/l/igadsfree/thankyou",
    signupUrl: "https://ladybosslook.com/l/igadsfree",
    fallbackTitle: "وبینار جذب مشتری با اینستاگرام ادز",
    reminderHeadline: "میخوام مطمئن بشم وبینار اینستاگرام ادز رو از دست نمیدین 🌷",
    reminderClosing: "🌷🌷 منتظرتون هستم",
    reminderBody: [
      p("{{WEEKDAY}} فقط <strong>یک ساعت</strong> از وقت‌تان را بگذارید — نه برای تماشای یک ویدیو، برای جلوگیری از هدر رفتن بودجه تبلیغات‌تان."),
      p("هر روزی که کمپین تبلیغ‌تان درست تنظیم نشده باشد، بودجه‌تان بی‌صدا می‌سوزد: کلیک می‌گیرید، بازدید می‌گیرید… اما مشتری واقعی نمی‌آید."),
      p("در این یک ساعت زنده، قدم‌به‌قدم روی صفحه نشان می‌دهم دقیقاً پول‌تان کجا هدر می‌رود و چطور کمپینی بسازید که مشتری واقعی می‌آورد — همان کاری که بیزینس‌های موفق ایرانی در آمریکا و کانادا انجام می‌دهند."),
      p("ویدیوی ۵ دقیقه‌ای پیش‌نیاز را قبل از جلسه ببینید تا با ذهنی آماده وارد شوید و <strong>۱۰ برابر بیشتر</strong> از جلسه بگیرید."),
    ],
    reminderVideoCta: "دیدن ویدیوی ۵ دقیقه‌ای — قبل از جلسه",
    reminderCalendarPrompt: "جلسه را همین حالا به تقویم‌تان اضافه کنید تا جای‌تان از دست نرود 👇",
    reminderScarcity: "🔥 این آخرین جلسه رایگان این آموزش است — جلسه ضبط نمی‌شود و ظرفیت اتاق زنده محدود است.",
    subjects: {
      reminder: "یادآوری وبینار اینستاگرام ادز + ویدیوی پیش‌نیاز 🌷",
      joinNow: "وبینار در حال شروع است — همین حالا وارد شوید 🚀",
      morning: "امروز: جذب مشتری واقعی با تبلیغات اینستاگرام 🌷",
      nextSession: "آخرین جلسه رایگان اینستاگرام ادز — جای شما خالی بود 🌷",
      timeChange: "مهم: تغییر ساعت وبینار جذب مشتری با تبلیغات اینستاگرام ⏰",
    },
    morningBody: [
      p("ممکن است تا حالا چند بار در اینستاگرام تبلیغ (Ads) اجرا کرده باشید،<br>بودجه گذاشته باشید،<br>حتی کلیک و بازدید گرفته باشید…"),
      p("اما در نهایت مشتری واقعی و فروشی که انتظارش را داشتید، اتفاق نیفتاده."),
      p("<strong>مشکل معمولاً بودجه کم نیست.</strong>"),
      p("بیشتر بیزینس‌های ایرانی در آمریکا و کانادا، بدون اینکه بدانند، بودجه‌شان را جایی هدر می‌دهند:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>چرا تبلیغ کلیک می‌گیرد اما مشتری نمی‌آورد؟</li>
        <li>کدام نوع کمپین برای بیزینس شما درست است؟</li>
        <li>چه بودجه‌ای برای شروع منطقی است؟</li>
        <li>و چطور بفهمید تبلیغ‌تان دارد جواب می‌دهد یا نه؟</li>
      </ul>`,
      p("<strong>امروز در وبینار رایگان:</strong>"),
      p("«جذب مشتری با تبلیغات اینستاگرام»"),
      p("قدم‌به‌قدم نشان می‌دهم چطور یک کمپین درست بسازید تا:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>مشتری واقعی جذب کنید، نه فقط لایک و بازدید</li>
        <li>از هدر رفتن بودجه جلوگیری کنید</li>
        <li>درآمد بیزینس‌تان را بالا ببرید</li>
      </ul>`,
      p("این وبینار درباره ترفندهای زودگذر نیست؛ درباره ساختن یک سیستم تبلیغاتی است که برای بیزینس شما مشتری می‌آورد."),
    ].join(""),
    nextSessionBody: [
      p("جای شما در جلسه زنده وبینار اینستاگرام ادز خالی بود."),
      p("<strong>چیزی که از دست دادید فقط یک ویدیو نبود.</strong> در آن یک ساعت، قدم‌به‌قدم روی صفحه نشان دادم:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>چرا تبلیغ‌های اینستاگرام کلیک می‌گیرند اما مشتری نمی‌آورند — و دقیقاً کجا بودجه هدر می‌رود</li>
        <li>ساختار کمپینی که برای بیزینس‌های ایرانی در آمریکا و کانادا جواب می‌دهد</li>
        <li>با چه بودجه‌ای شروع کنید که نه کم باشد نه سوخته</li>
        <li>چطور در چند روز بفهمید تبلیغ‌تان دارد جواب می‌دهد یا باید خاموشش کنید</li>
        <li>و اشتباهی که ۹ نفر از ۱۰ نفر در همان قدم اول مرتکب می‌شوند</li>
      </ul>`,
      p("شرکت‌کننده‌ها بعد از همان یک ساعت گفتند دیگر می‌دانند پولشان کجا می‌رود و چه چیزی را باید درست کنند."),
      p("<strong>یک ساعت از وقت‌تان</strong> در مقابل ماه‌ها تبلیغ آزمون‌وخطا و بودجه‌ای که بی‌صدا می‌سوزد."),
      p("یک جلسه زنده دیگر برگزار می‌کنیم — <strong>و این آخرین جلسه رایگان این دوره است.</strong> ظرفیت جلسه زنده محدود است و بعد از آن، این آموزش دیگر رایگان در دسترس نخواهد بود."),
      p("اگر واقعاً می‌خواهید اینستاگرام برایتان مشتری بیاورد، همین حالا جای خودتان را نگه دارید 👇"),
    ].join(""),
    nextSessionAfterCta: [
      p("در صفحه ثبت‌نام، <strong>ساعت مناسب منطقه زمانی خودتان</strong> را انتخاب می‌کنید و لینک ورود برایتان ایمیل می‌شود."),
      p("جلسه ضبط‌شده پخش نمی‌شود؛ فقط همان یک ساعت زنده است — پس تقویم‌تان را خالی کنید."),
    ].join(""),
  },
  aliagads: {
    programSlug: "igadsfree",
    sources: ["aliagads_registration", "aliagads_waitlist"],
    prereqUrl: "https://ladybosslook.com/l/aliagads/thankyou",
    signupUrl: "https://ladybosslook.com/l/aliagads",
    fallbackTitle: "وبینار جذب مشتری با اینستاگرام ادز",
    reminderHeadline: "میخوام مطمئن بشم وبینار اینستاگرام ادز رو از دست نمیدین 🌷",
    reminderClosing: "🌷🌷 منتظرتون هستم",
    reminderBody: [
      p("{{WEEKDAY}} فقط <strong>یک ساعت</strong> از وقت‌تان را بگذارید — نه برای تماشای یک ویدیو، برای جلوگیری از هدر رفتن بودجه تبلیغات‌تان."),
      p("هر روزی که کمپین تبلیغ‌تان درست تنظیم نشده باشد، بودجه‌تان بی‌صدا می‌سوزد: کلیک می‌گیرید، بازدید می‌گیرید… اما مشتری واقعی نمی‌آید."),
      p("در این یک ساعت زنده، قدم‌به‌قدم روی صفحه نشان می‌دهم دقیقاً پول‌تان کجا هدر می‌رود و چطور کمپینی بسازید که مشتری واقعی می‌آورد — همان کاری که بیزینس‌های موفق ایرانی در آمریکا و کانادا انجام می‌دهند."),
      p("ویدیوی ۵ دقیقه‌ای پیش‌نیاز را قبل از جلسه ببینید تا با ذهنی آماده وارد شوید و <strong>۱۰ برابر بیشتر</strong> از جلسه بگیرید."),
    ],
    reminderVideoCta: "دیدن ویدیوی ۵ دقیقه‌ای — قبل از جلسه",
    reminderCalendarPrompt: "جلسه را همین حالا به تقویم‌تان اضافه کنید تا جای‌تان از دست نرود 👇",
    reminderScarcity: "🔥 این آخرین جلسه رایگان این آموزش است — جلسه ضبط نمی‌شود و ظرفیت اتاق زنده محدود است.",
    subjects: {
      reminder: "یادآوری وبینار اینستاگرام ادز + ویدیوی پیش‌نیاز 🌷",
      joinNow: "وبینار در حال شروع است — همین حالا وارد شوید 🚀",
      morning: "امروز: جذب مشتری واقعی با تبلیغات اینستاگرام 🌷",
      nextSession: "آخرین جلسه رایگان اینستاگرام ادز — جای شما خالی بود 🌷",
      timeChange: "مهم: تغییر ساعت وبینار جذب مشتری با تبلیغات اینستاگرام ⏰",
    },
    morningBody: [
      p("ممکن است تا حالا چند بار در اینستاگرام تبلیغ (Ads) اجرا کرده باشید،<br>بودجه گذاشته باشید،<br>حتی کلیک و بازدید گرفته باشید…"),
      p("اما در نهایت مشتری واقعی و فروشی که انتظارش را داشتید، اتفاق نیفتاده."),
      p("<strong>مشکل معمولاً بودجه کم نیست.</strong>"),
      p("بیشتر بیزینس‌های ایرانی در آمریکا و کانادا، بدون اینکه بدانند، بودجه‌شان را جایی هدر می‌دهند:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>چرا تبلیغ کلیک می‌گیرد اما مشتری نمی‌آورد؟</li>
        <li>کدام نوع کمپین برای بیزینس شما درست است؟</li>
        <li>چه بودجه‌ای برای شروع منطقی است؟</li>
        <li>و چطور بفهمید تبلیغ‌تان دارد جواب می‌دهد یا نه؟</li>
      </ul>`,
      p("<strong>امروز در وبینار رایگان:</strong>"),
      p("«جذب مشتری با تبلیغات اینستاگرام»"),
      p("قدم‌به‌قدم نشان می‌دهم چطور یک کمپین درست بسازید تا:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>مشتری واقعی جذب کنید، نه فقط لایک و بازدید</li>
        <li>از هدر رفتن بودجه جلوگیری کنید</li>
        <li>درآمد بیزینس‌تان را بالا ببرید</li>
      </ul>`,
      p("این وبینار درباره ترفندهای زودگذر نیست؛ درباره ساختن یک سیستم تبلیغاتی است که برای بیزینس شما مشتری می‌آورد."),
    ].join(""),
    nextSessionBody: [
      p("جای شما در جلسه زنده وبینار اینستاگرام ادز خالی بود."),
      p("<strong>چیزی که از دست دادید فقط یک ویدیو نبود.</strong> در آن یک ساعت، قدم‌به‌قدم روی صفحه نشان دادم:"),
      `<ul style="margin:0 0 14px;padding:0 20px 0 0;font-size:15px;line-height:2;">
        <li>چرا تبلیغ‌های اینستاگرام کلیک می‌گیرند اما مشتری نمی‌آورند — و دقیقاً کجا بودجه هدر می‌رود</li>
        <li>ساختار کمپینی که برای بیزینس‌های ایرانی در آمریکا و کانادا جواب می‌دهد</li>
        <li>با چه بودجه‌ای شروع کنید که نه کم باشد نه سوخته</li>
        <li>چطور در چند روز بفهمید تبلیغ‌تان دارد جواب می‌دهد یا باید خاموشش کنید</li>
        <li>و اشتباهی که ۹ نفر از ۱۰ نفر در همان قدم اول مرتکب می‌شوند</li>
      </ul>`,
      p("شرکت‌کننده‌ها بعد از همان یک ساعت گفتند دیگر می‌دانند پولشان کجا می‌رود و چه چیزی را باید درست کنند."),
      p("<strong>یک ساعت از وقت‌تان</strong> در مقابل ماه‌ها تبلیغ آزمون‌وخطا و بودجه‌ای که بی‌صدا می‌سوزد."),
      p("یک جلسه زنده دیگر برگزار می‌کنیم — <strong>و این آخرین جلسه رایگان این دوره است.</strong> ظرفیت جلسه زنده محدود است و بعد از آن، این آموزش دیگر رایگان در دسترس نخواهد بود."),
      p("اگر واقعاً می‌خواهید اینستاگرام برایتان مشتری بیاورد، همین حالا جای خودتان را نگه دارید 👇"),
    ].join(""),
    nextSessionAfterCta: [
      p("در صفحه ثبت‌نام، <strong>ساعت مناسب منطقه زمانی خودتان</strong> را انتخاب می‌کنید و لینک ورود برایتان ایمیل می‌شود."),
      p("جلسه ضبط‌شده پخش نمی‌شود؛ فقط همان یک ساعت زنده است — پس تقویم‌تان را خالی کنید."),
    ].join(""),
  },
};

// Manual recovery and next-session sends for the IG Free clone. Keep the same
// proven email body as IG Ads, with its own program, links and webinar title.
const igAdsEmailBase = CAMPAIGNS.igads;
CAMPAIGNS.igfreewebinar = {
  ...igAdsEmailBase,
  programSlug: "igfreewebinar",
  sources: ["igfreewebinar_registration", "igfreewebinar_waitlist", "igfreewebinarali_registration", "igfreewebinarali_waitlist"],
  prereqUrl: "https://ladybosslook.com/l/igfreewebinar/thankyou",
  signupUrl: "https://ladybosslook.com/l/igfreewebinar",
  fallbackTitle: "وبینار رایگان افزایش مشتری ۲۰۲۷",
  reminderHeadline: "می‌خواهم مطمئن شوم وبینار افزایش مشتری ۲۰۲۷ را از دست نمی‌دهید 🌷",
  subjects: {
    ...igAdsEmailBase.subjects,
    reminder: "یادآوری وبینار رایگان افزایش مشتری ۲۰۲۷ + ویدیوی پیش‌نیاز 🌷",
    morning: "امروز: وبینار رایگان افزایش مشتری ۲۰۲۷ 🌷",
    nextSession: "وبینار رایگان افزایش مشتری ۲۰۲۷ — جای شما خالی بود 🌷",
    timeChange: "مهم: تغییر ساعت وبینار افزایش مشتری ۲۰۲۷ ⏰",
  },
  morningBody: igAdsEmailBase.morningBody.replaceAll(
    "جذب مشتری با تبلیغات اینستاگرام",
    "افزایش مشتری ۲۰۲۷",
  ),
  nextSessionBody: igAdsEmailBase.nextSessionBody.replaceAll(
    "وبینار اینستاگرام ادز",
    "وبینار رایگان افزایش مشتری ۲۰۲۷",
  ),
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function toIcsDate(d: Date): string {
  return (
    d.getUTCFullYear().toString() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    "T" +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    "Z"
  );
}
function buildGoogleCalendarUrl(
  title: string,
  start: Date,
  minutes: number,
  description: string,
  location: string,
): string {
  const end = new Date(start.getTime() + minutes * 60_000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${toIcsDate(start)}/${toIcsDate(end)}`,
    details: description,
    location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const CITY_ZONES: { label: string; tz: string }[] = [
  { label: "Los Angeles", tz: "America/Los_Angeles" },
  // B.C. stays on UTC-7 year-round since Nov 2026; Whitehorse has the same offset in older tzdata.
  { label: "Vancouver", tz: "America/Whitehorse" },
  { label: "New York / Toronto", tz: "America/New_York" },
  { label: "Chicago / Texas", tz: "America/Chicago" },
  { label: "Sydney", tz: "Australia/Sydney" },
];

function fmtZone(d: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

function zoneRows(startUtc: Date | null): string {
  if (!startUtc) return "";
  return CITY_ZONES.map(
    (z) => `
        <tr>
          <td style="padding:6px 10px;font-size:13px;border-bottom:1px solid #fde68a;">${z.label}</td>
          <td style="padding:6px 10px;font-size:13px;border-bottom:1px solid #fde68a;" dir="ltr"><strong>${fmtZone(startUtc, z.tz)}</strong></td>
        </tr>`,
  ).join("");
}

const FA_WEEKDAYS: Record<string, string> = {
  Saturday: "شنبه",
  Sunday: "یکشنبه",
  Monday: "دوشنبه",
  Tuesday: "سه‌شنبه",
  Wednesday: "چهارشنبه",
  Thursday: "پنجشنبه",
  Friday: "جمعه",
};

/** Persian weekday of the session (Los Angeles time). */
function faWeekday(d: Date | null): string {
  if (!d) return "";
  try {
    const en = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      weekday: "long",
    }).format(d);
    return FA_WEEKDAYS[en] || "";
  } catch {
    return "";
  }
}

/** Replace {{WEEKDAY}} with the session's own weekday (or a neutral phrase). */
function withWeekday(html: string, startUtc: Date | null): string {
  const w = faWeekday(startUtc);
  return html.replaceAll("{{WEEKDAY}}", w || "در این جلسه زنده");
}

function buildHtml(
  c: Campaign,
  name: string,
  startUtc: Date | null,
  meetUrl: string,
  gcalUrl: string,
  supportUrl: string,
): string {
  const rows = zoneRows(startUtc);


  return `
<!doctype html>
<html dir="rtl" lang="fa">
  <body dir="rtl" style="direction:rtl;text-align:right;margin:0;padding:0;background:#fff7ed;font-family:Tahoma,Arial,sans-serif;color:#111827;">
    <div dir="rtl" style="direction:rtl;text-align:right;max-width:560px;margin:0 auto;padding:24px 20px;">
      <h1 style="margin:0 0 14px;font-size:20px;line-height:1.6;">
        سلام ${name}، ${c.reminderHeadline}
      </h1>

      ${
        c.reminderBody
          ? withWeekday(c.reminderBody.join(""), startUtc)
          : `<p style="margin:0 0 10px;font-size:15px;line-height:1.9;">
               آیا ویدیوی ۵ دقیقه‌ای پیش‌نیاز رو نگاه کردین؟
             </p>`
      }
      <p style="text-align:center;margin:16px 0;">
        <a href="${c.prereqUrl}" style="display:inline-block;background:#e11d48;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:15px;">
          ${c.reminderVideoCta ?? "مشاهده جزئیات وبینار و ویدیو"}
        </a>
      </p>

      <p style="margin:18px 0 10px;font-size:15px;line-height:1.9;">
        ${c.reminderCalendarPrompt ?? "آیا جلسه رو به کلندر ادد کردین؟"}
      </p>
      ${
        gcalUrl
          ? `<p style="text-align:center;margin:16px 0;">
               <a href="${gcalUrl}" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:15px;">
                 افزودن به تقویم
               </a>
             </p>`
          : ""
      }

      ${
        c.reminderScarcity
          ? `<div style="border:2px dashed #fda4af;background:#fff1f2;border-radius:14px;padding:12px 16px;margin:18px 0;">
               <p style="margin:0;font-size:14px;line-height:1.9;font-weight:bold;color:#be123c;">${c.reminderScarcity}</p>
             </div>`
          : ""
      }


      ${
        rows
          ? `<div style="background:#ffffff;border:1px solid #fde68a;border-radius:14px;padding:12px;margin:20px 0;">
               <p style="margin:0 0 8px;font-size:14px;font-weight:bold;">⏰ ساعت جلسه در شهرهای مختلف</p>
               <table style="width:100%;border-collapse:collapse;">${rows}</table>
             </div>`
          : ""
      }

      ${
        meetUrl
          ? `<p style="margin:14px 0;font-size:14px;"><strong>🔗 لینک ورود:</strong><br>
               <a href="${meetUrl}" style="color:#e11d48;word-break:break-all;">${meetUrl}</a></p>`
          : ""
      }

      <p style="margin:20px 0 0;font-size:16px;line-height:1.9;font-weight:bold;">
        ${c.reminderClosing}
      </p>

      <p style="margin:18px 0 0;font-size:13px;color:#6b7280;line-height:1.9;">
        سوالی داشتی؟ <a href="${supportUrl}" style="color:#EA5B2B;">از اپ ریلو با ما چت کن 💬</a>
        <br>روی کامپیوتر هستی؟ <a href="https://ladybosslook.com/dashboard/chat" style="color:#EA5B2B;">چت پشتیبانی در داشبورد</a> — یا همین ایمیل را جواب بده.
        <br><br>علی لطفی
      </p>
    </div>
  </body>
</html>`;
}

function buildJoinNowHtml(
  name: string,
  meetUrl: string,
  supportUrl: string,
): string {
  return `
<!doctype html>
<html dir="rtl" lang="fa">
  <body dir="rtl" style="direction:rtl;text-align:right;margin:0;padding:0;background:#fff7ed;font-family:Tahoma,Arial,sans-serif;color:#111827;">
    <div dir="rtl" style="direction:rtl;text-align:right;max-width:560px;margin:0 auto;padding:24px 20px;text-align:center;">
      <h1 style="margin:0 0 14px;font-size:22px;line-height:1.6;">
        سلام ${name} 🌷 وبینار در حال شروع است
      </h1>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.9;">
        همین حالا وارد شوید 👇
      </p>
      ${
        meetUrl
          ? `<p style="margin:18px 0;">
               <a href="${meetUrl}" style="display:inline-block;background:#e11d48;color:#fff;text-decoration:none;padding:16px 32px;border-radius:12px;font-size:18px;font-weight:bold;">
                 ورود به وبینار
               </a>
             </p>
             <p style="margin:8px 0 0;font-size:13px;">
               <a href="${meetUrl}" style="color:#e11d48;word-break:break-all;">${meetUrl}</a>
             </p>`
          : ""
      }
      <p style="margin:22px 0 0;font-size:13px;color:#6b7280;line-height:1.9;">
        مشکلی داشتی؟ <a href="${supportUrl}" style="color:#EA5B2B;">از اپ ریلو با ما چت کن 💬</a>
        <br>روی کامپیوتر هستی؟ <a href="https://ladybosslook.com/dashboard/chat" style="color:#EA5B2B;">چت پشتیبانی در داشبورد</a> — یا همین ایمیل را جواب بده.
        <br><br>علی لطفی
      </p>
    </div>
  </body>
</html>`;
}

function buildMorningHtml(
  c: Campaign,
  name: string,
  startUtc: Date | null,
  meetUrl: string,
  supportUrl: string,
): string {
  const rows = zoneRows(startUtc);

  return `
<!doctype html>
<html dir="rtl" lang="fa">
  <body dir="rtl" style="direction:rtl;text-align:right;margin:0;padding:0;background:#fff7ed;font-family:Tahoma,Arial,sans-serif;color:#111827;">
    <div dir="rtl" style="direction:rtl;text-align:right;max-width:560px;margin:0 auto;padding:24px 20px;">
      ${p(`سلام ${name}،`)}
      ${c.morningBody}

      ${
        rows
          ? `<div style="background:#ffffff;border:1px solid #fde68a;border-radius:14px;padding:12px;margin:20px 0;">
               <p style="margin:0 0 8px;font-size:14px;font-weight:bold;">⏰ زمان برگزاری: امروز</p>
               <table style="width:100%;border-collapse:collapse;">${rows}</table>
             </div>`
          : ""
      }

      ${p("برای ورود به وبینار روی لینک زیر بزنید:")}
      ${
        meetUrl
          ? `<p style="text-align:center;margin:20px 0;">
               <a href="${meetUrl}" style="display:inline-block;background:#e11d48;color:#fff;text-decoration:none;padding:16px 32px;border-radius:12px;font-size:17px;font-weight:bold;">
                 ورود به وبینار رایگان
               </a>
             </p>
             <p style="text-align:center;margin:0 0 8px;font-size:13px;">
               <a href="${meetUrl}" style="color:#e11d48;word-break:break-all;" dir="ltr">${meetUrl}</a>
             </p>`
          : ""
      }

      ${p("امروز منتظرتان هستم،<br><strong>علی لطفی</strong>")}

      <p style="margin:18px 0 0;font-size:13px;color:#6b7280;line-height:1.9;">
        سوالی داشتی؟ <a href="${supportUrl}" style="color:#EA5B2B;">از اپ ریلو با ما چت کن 💬</a>
        <br>روی کامپیوتر هستی؟ <a href="https://ladybosslook.com/dashboard/chat" style="color:#EA5B2B;">چت پشتیبانی در داشبورد</a> — یا همین ایمیل را جواب بده.
      </p>
    </div>
  </body>
</html>`;
}

function buildTimeChangeHtml(
  c: Campaign,
  name: string,
  startUtc: Date | null,
  gcalUrl: string,
  supportUrl: string,
): string {
  const rows = zoneRows(startUtc);

  return `
<!doctype html>
<html dir="rtl" lang="fa">
  <body dir="rtl" style="direction:rtl;text-align:right;margin:0;padding:0;background:#fff7ed;font-family:Tahoma,Arial,sans-serif;color:#111827;">
    <div dir="rtl" style="direction:rtl;text-align:right;max-width:560px;margin:0 auto;padding:24px 20px;">
      <h1 style="margin:0 0 14px;font-size:20px;line-height:1.6;">
        سلام ${name} 🌷
      </h1>

      ${p("امیدواریم عالی و پرانرژی باشید.")}
      ${p("برای اینکه بتوانیم همه پرسش‌ها و تمرین‌ها را با تمرکز و انرژی صددرصدی در یک جمع پرشور برگزار کنیم، <strong>سانس‌های وبینار را ادغام کرده‌ایم</strong> تا همه در یک جلسه زنده و جامع در کنار هم باشیم.")}

      ${
        rows
          ? `<div style="background:#ffffff;border:1px solid #fde68a;border-radius:14px;padding:12px;margin:20px 0;">
               <p style="margin:0 0 8px;font-size:14px;font-weight:bold;">⏰ ساعت جدید و نهایی جلسه</p>
               <table style="width:100%;border-collapse:collapse;">${rows}</table>
             </div>`
          : ""
      }

      ${p("✅ جای شما کاملاً محفوظ است و <strong>نیازی به ثبت‌نام دوباره نیست</strong>.")}
      ${p("لینک ورود به وبینار و یادآوری‌ها دقیقاً پیش از شروع جلسه برایتان ارسال می‌شود.")}

      <p style="margin:18px 0 10px;font-size:15px;line-height:1.9;">
        لطفاً همین حالا ساعت جدید را در تقویم خود ثبت کنید 👇
      </p>
      ${
        gcalUrl
          ? `<p style="text-align:center;margin:16px 0;">
               <a href="${gcalUrl}" style="display:inline-block;background:#111827;color:#fff;text-decoration:none;padding:14px 28px;border-radius:10px;font-size:16px;font-weight:bold;">
                 📅 افزودن به تقویم
               </a>
             </p>`
          : ""
      }

      ${p("به امید دیدار شما در این جلسه زنده و تحول‌آفرین! 🌷")}

      <p style="margin:18px 0 0;font-size:13px;color:#6b7280;line-height:1.9;">
        سوالی داشتی؟ <a href="${supportUrl}" style="color:#EA5B2B;">از اپ ریلو با ما چت کن 💬</a>
        <br>روی کامپیوتر هستی؟ <a href="https://ladybosslook.com/dashboard/chat" style="color:#EA5B2B;">چت پشتیبانی در داشبورد</a> — یا همین ایمیل را جواب بده.
        <br><br>علی لطفی
      </p>
    </div>
  </body>
</html>`;
}

function buildNextSessionHtml(
  c: Campaign,
  name: string,
  startUtc: Date | null,
  supportUrl: string,
): string {
  const rows = zoneRows(startUtc);

  return `
<!doctype html>
<html dir="rtl" lang="fa">
  <body dir="rtl" style="direction:rtl;text-align:right;margin:0;padding:0;background:#fff7ed;font-family:Tahoma,Arial,sans-serif;color:#111827;">
    <div dir="rtl" style="direction:rtl;text-align:right;max-width:560px;margin:0 auto;padding:24px 20px;">
      <h1 style="margin:0 0 14px;font-size:20px;line-height:1.6;">
        سلام ${name} 🌷
      </h1>

      ${c.nextSessionBody}

      <p style="text-align:center;margin:22px 0;">
        <a href="${c.signupUrl}" style="display:inline-block;background:#e11d48;color:#fff;text-decoration:none;padding:16px 32px;border-radius:12px;font-size:17px;font-weight:bold;">
          ${c.nextSessionCta ?? "ثبت‌نام در جلسه جدید"}
        </a>
      </p>

      ${c.nextSessionAfterCta ?? ""}

      ${
        rows && c.nextSessionShowTimes
          ? `<div style="background:#ffffff;border:1px solid #fde68a;border-radius:14px;padding:12px;margin:20px 0;">
               <p style="margin:0 0 8px;font-size:14px;font-weight:bold;">⏰ ساعت جلسه جدید در شهرهای مختلف</p>
               <table style="width:100%;border-collapse:collapse;">${rows}</table>
             </div>`
          : ""
      }

      <p style="margin:18px 0 0;font-size:13px;color:#6b7280;line-height:1.9;">
        سوالی داشتی؟ <a href="${supportUrl}" style="color:#EA5B2B;">از اپ ریلو با ما چت کن 💬</a>
        <br>روی کامپیوتر هستی؟ <a href="https://ladybosslook.com/dashboard/chat" style="color:#EA5B2B;">چت پشتیبانی در داشبورد</a> — یا همین ایمیل را جواب بده.
        <br><br>${c.signoff ?? "علی لطفی"}
      </p>
    </div>
  </body>
</html>`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    console.log("send-sixtraps-reminder request", req.method);
    if (!RESEND_API_KEY) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY missing" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Require an admin caller
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    let userId: string | undefined;
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    userId = userData?.user?.id;
    if (!userId && token.split(".").length === 3) {
      // Fallback for "session_not_found": the JWT itself is still signed and
      // unexpired. Let PostgREST verify the signature/expiry by making a
      // request with the caller's token; only then trust its `sub` claim.
      try {
        const payload = JSON.parse(
          atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
        );
        const sub = String(payload?.sub || "");
        const notExpired = Number(payload?.exp || 0) * 1000 > Date.now();
        if (sub && notExpired) {
          const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
          const userClient = createClient(supabaseUrl, anonKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { error: verifyErr } = await userClient.rpc("has_role", {
            _user_id: sub,
            _role: "admin",
          });
          if (!verifyErr) userId = sub;
          else console.warn("token verify failed", verifyErr.message);
        }
      } catch (e) {
        console.warn("token decode failed", String(e));
      }
    }
    if (!userId) {
      console.warn("unauthorized caller", userErr?.message, "hasToken", token.length > 20);
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    if (!isAdmin) {
      console.warn("forbidden caller", userId);
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const campaignKey = String(body?.campaign || "sixtraps").trim();
    const c = CAMPAIGNS[campaignKey];
    if (!c) {
      return new Response(JSON.stringify({ error: "unknown_campaign" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    console.log("body", JSON.stringify({ ...body, testEmail: body?.testEmail ? "set" : undefined }));
    const PROGRAM_SLUG = c.programSlug;
    let SOURCES = c.sources;

    const testEmail = String(body?.testEmail || "").trim().toLowerCase();
    const requestedRoundId = String(body?.roundId || "").trim();
    const onlyUnsent = body?.onlyUnsent !== false;
    const joinNow = body?.joinNow === true;
    const morningOf = body?.morningOf === true;
    const nextSession = body?.nextSession === true;
    const timeChange = body?.timeChange === true;
    // For the "next session" email, roundId selects the AUDIENCE (people who
    // signed up for that past round); the content uses the upcoming round.
    const audienceRoundId = nextSession
      ? String(body?.audienceRoundId || "").trim()
      : "";
    // Round-scoped sends reach everyone in that round, including people who
    // signed up through another landing page of the same program.
    if (!(nextSession && !audienceRoundId)) {
      SOURCES = [...new Set(Object.values(CAMPAIGNS)
        .filter((x) => x.programSlug === PROGRAM_SLUG)
        .flatMap((x) => x.sources))];
    }

    // Round resolution: explicit -> auto-enrollment round -> earliest active
    const roundCols =
      "id, first_session_date, first_session_duration, google_meet_link, support_link_url";

    // Upcoming rounds (include sessions that started within the last 3h so
    // "join now" / morning-of still work during the live session).
    const cutoff = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const { data: upcomingRounds } = await supabase
      .from("program_rounds")
      .select(roundCols)
      .eq("program_slug", PROGRAM_SLUG)
      .gt("first_session_date", cutoff)
      .order("first_session_date", { ascending: true });
    const roundMap = new Map<string, any>();
    for (const r of upcomingRounds || []) roundMap.set(r.id, r);

    let round: any = null;
    if (nextSession) {
      round = (upcomingRounds || []).find(
        (r: any) => new Date(r.first_session_date) > new Date(),
      ) || null;
    } else if (requestedRoundId) {
      const { data } = await supabase
        .from("program_rounds").select(roundCols).eq("id", requestedRoundId).maybeSingle();
      round = data;
      if (round) roundMap.set(round.id, round);
    } else {
      // Auto: each recipient gets their OWN round; this is only the fallback.
      round = (upcomingRounds || [])[0] || null;
    }
    const autoMode = !nextSession && !requestedRoundId;
    const targetRoundId = round?.id || requestedRoundId || null;

    const { data: prog } = await supabase
      .from("program_catalog")
      .select("title")
      .eq("slug", PROGRAM_SLUG)
      .maybeSingle();

    const title = prog?.title || c.fallbackTitle;
    const supportUrl = SUPPORT_URL;
    const contentFor = (rd: any) => {
      const meetUrl = rd?.google_meet_link || "";
      const durationMinutes = rd?.first_session_duration || 90;
      const startUtc = rd?.first_session_date ? new Date(rd.first_session_date) : null;
      const gcalUrl = startUtc
        ? buildGoogleCalendarUrl(
            title,
            startUtc,
            durationMinutes,
            `ویدیوی پیش‌نیاز: ${c.prereqUrl}\n${meetUrl ? `لینک ورود: ${meetUrl}\n` : ""}پشتیبانی: ${supportUrl}`,
            meetUrl || c.prereqUrl,
          )
        : "";
      return { meetUrl, startUtc, gcalUrl };
    };

    let recipients: { email: string; name: string; roundId: string | null }[] = [];

    if (testEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail)) {
        return new Response(JSON.stringify({ error: "invalid_email" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      recipients = [{ email: testEmail, name: "دوست عزیز", roundId: targetRoundId }];
    } else {
      let query = supabase
        .from("form_submissions")
        .select("email, name, round_id")
        .in("source", SOURCES);
      if (nextSession) {
        if (audienceRoundId) query = query.eq("round_id", audienceRoundId);
        if (onlyUnsent) query = query.is("next_session_sent_at", null);
      } else {
        if (autoMode) {
          // "Starting now" / morning-of only target rounds happening today
          // (within the next 12h), never future rounds.
          const soon = Date.now() + 12 * 60 * 60 * 1000;
          const ids = [...roundMap.values()]
            .filter((r: any) => !(joinNow || morningOf) || new Date(r.first_session_date).getTime() <= soon)
            .map((r: any) => r.id);
          if (!ids.length) {
            console.warn("no_upcoming_round", [...roundMap.keys()]);
            return new Response(JSON.stringify({ error: "no_upcoming_round" }), {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          query = query.in("round_id", ids);
        } else if (targetRoundId) query = query.eq("round_id", targetRoundId);
        if (timeChange) {
          // Only people moved from the cancelled West session (flagged via meta)
          query = query.eq("meta->>time_change_notice", "true");
        }
        if (onlyUnsent && !timeChange) {
          query = joinNow
            ? query.is("join_now_sent_at", null)
            : morningOf
              ? query.is("morning_sent_at", null)
              : query.is("reminder_sent_at", null);
        }
      }
      // Page through results — the API caps each request at 1000 rows.
      query = query.order("id", { ascending: true });
      const rows: any[] = [];
      for (let from = 0; ; from += 1000) {
        const { data: page, error } = await query.range(from, from + 999);
        if (error) throw error;
        rows.push(...(page || []));
        if (!page || page.length < 1000) break;
      }
      // "Missed it": invite each person to the upcoming round in the same
      // time slot they originally picked (e.g. Europe/noon slot -> next
      // Europe/noon slot, US evening -> next US evening). Slot = UTC time of day.
      const slotRound = new Map<string, string>();
      if (nextSession) {
        const futureRounds = (upcomingRounds || []).filter(
          (x: any) => new Date(x.first_session_date) > new Date(),
        );
        const pastIds = [...new Set(rows.map((x: any) => x.round_id).filter(Boolean))];
        if (pastIds.length && futureRounds.length) {
          const { data: pastRounds } = await supabase
            .from("program_rounds").select("id, first_session_date").in("id", pastIds);
          const slot = (d: string) => new Date(d).toISOString().slice(11, 16);
          for (const pr of pastRounds || []) {
            if (!pr.first_session_date) continue;
            const match = futureRounds.find((f: any) => slot(f.first_session_date) === slot(pr.first_session_date));
            if (match) slotRound.set(pr.id, match.id);
          }
        }
      }
      const seen = new Set<string>();
      for (const r of rows || []) {
        const em = String(r.email || "").trim().toLowerCase();
        if (!em || seen.has(em)) continue;
        seen.add(em);
        recipients.push({ email: em, name: (r.name || "دوست عزیز").trim(), roundId: autoMode
          ? (r as any).round_id
          : nextSession
            ? slotRound.get((r as any).round_id) || targetRoundId
            : targetRoundId });
      }
    }

    if (!testEmail && recipients.length) {
      const optedOut = await fetchUnsubscribed(supabase, recipients.map((r) => r.email));
      recipients = recipients.filter((r) => !optedOut.has(r.email.trim().toLowerCase()));
    }

    // "Missed it" email: skip people who already joined the paid
    // Customer Acquisition System course — no point pitching them again.
    if (!testEmail && nextSession && recipients.length) {
      const { data: enrollments } = await supabase
        .from("course_enrollments")
        .select("user_id")
        .eq("program_slug", "casigads");
      const userIds = [...new Set((enrollments || []).map((e: any) => e.user_id).filter(Boolean))];
      if (userIds.length) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("email")
          .in("id", userIds);
        const enrolledEmails = new Set(
          (profs || []).map((p: any) => String(p.email || "").trim().toLowerCase()).filter(Boolean),
        );
        recipients = recipients.filter((r) => !enrolledEmails.has(r.email.trim().toLowerCase()));
      }
    }

    // Batching: large sends are split into chunks so a single request never
    // runs long enough for the browser/gateway to give up (which made the
    // admin retry and double-send). Enforced server-side even if an older
    // admin page doesn't ask for it. Sent rows are marked with their
    // *_sent_at timestamps, so each batch picks up the next unsent people.
    const sentCol: string | null = nextSession
      ? "next_session_sent_at"
      : joinNow
        ? "join_now_sent_at"
        : morningOf
          ? "morning_sent_at"
          : !timeChange
            ? "reminder_sent_at"
            : null;
    const useClaim = !testEmail && onlyUnsent && !!sentCol;
    const requestedBatch = Math.min(Math.max(Number(body?.batchLimit) || 0, 0), 100);
    const batchLimit = useClaim ? requestedBatch || 40 : requestedBatch;
    const totalEligible = recipients.length;
    if (!testEmail && batchLimit > 0 && recipients.length > batchLimit) {
      recipients = recipients.slice(0, batchLimit);
    }

    console.log("recipients", recipients.length, "of", totalEligible);
    let sent = 0;
    let failed = 0;
    let skipped = 0;
    let processed = 0;
    const startedAt = Date.now();
    const TIME_BUDGET_MS = 45_000;

    for (const r of recipients) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) break;
      processed++;
      const rRound = (r.roundId && roundMap.get(r.roundId)) || round;
      const rRoundId = rRound?.id || targetRoundId;

      // Claim this person before sending so two overlapping sends (e.g. a
      // retry while the first is still running) can never email them twice.
      let claimedIds: string[] = [];
      if (useClaim && sentCol) {
        const { data: claimed, error: claimErr } = await supabase
          .from("form_submissions")
          .update({ [sentCol]: new Date().toISOString() })
          .eq("email", r.email)
          .in("source", SOURCES)
          .is(sentCol, null)
          .select("id");
        if (claimErr) console.warn("claim failed", r.email, claimErr.message);
        claimedIds = (claimed || []).map((x: any) => x.id);
        if (!claimErr && !claimedIds.length) {
          skipped++;
          continue;
        }
      }

      const { meetUrl, startUtc, gcalUrl: rawGcal } = contentFor(rRound);
      const gcalUrl = trackedCalUrl(rawGcal, `email:${campaignKey}`, rRoundId, r.email);
      const html = timeChange
        ? buildTimeChangeHtml(c, r.name, startUtc, gcalUrl, supportUrl)
        : nextSession
          ? buildNextSessionHtml(c, r.name, startUtc, supportUrl)
          : joinNow
            ? buildJoinNowHtml(r.name, meetUrl, supportUrl)
            : morningOf
              ? buildMorningHtml(c, r.name, startUtc, meetUrl, supportUrl)
              : buildHtml(c, r.name, startUtc, meetUrl, gcalUrl, supportUrl);
      const unsubUrl = await buildUnsubUrl(r.email);
      const { data: sendData, error } = await resend.emails.send({
        from: c.from ?? "Ali Lotfi - Ladyboss Academy <hi@ladybosslook.com>",
        to: [r.email],
        subject: timeChange
          ? c.subjects.timeChange
          : nextSession
            ? c.subjects.nextSession
            : joinNow
              ? c.subjects.joinNow
              : morningOf
                ? c.subjects.morning
                : c.subjects.reminder,
        html: appendUnsubFooter(c.programSlug === "powerfree" ? html.replaceAll(" — یا همین ایمیل را جواب بده.", ".") : html, unsubUrl),
        headers: unsubHeaders(unsubUrl),
        tags: [{ name: "campaign", value: campaignKey }],
      });

      if (error) {
        failed++;
        if (claimedIds.length && sentCol) {
          await supabase
            .from("form_submissions")
            .update({ [sentCol]: null })
            .in("id", claimedIds);
        }
        console.error("resend error", r.email, error);
        await supabase.from("email_logs").insert({
          recipient_email: r.email,
          status: "failed",
          error_message: String(error),
        });
      } else {
        sent++;
        await supabase.from("email_logs").insert({
          recipient_email: r.email,
          resend_id: (sendData as any)?.id ?? null,
          status: "success",
        });
        if (!testEmail && nextSession) {
          await supabase
            .from("form_submissions")
            .update({
              next_session_sent_at: new Date().toISOString(),
              next_session_round_id: rRoundId,
            })
            .eq("email", r.email)
            .in("source", SOURCES);
        } else if (!testEmail && joinNow) {
          await supabase
            .from("form_submissions")
            .update({
              join_now_sent_at: new Date().toISOString(),
              join_now_round_id: rRoundId,
            })
            .eq("email", r.email)
            .in("source", SOURCES);
        } else if (!testEmail && morningOf) {
          await supabase
            .from("form_submissions")
            .update({
              morning_sent_at: new Date().toISOString(),
              morning_round_id: rRoundId,
            })
            .eq("email", r.email)
            .in("source", SOURCES);
        } else if (!testEmail && !timeChange) {
          await supabase
            .from("form_submissions")
            .update({
              reminder_sent_at: new Date().toISOString(),
              reminder_round_id: rRoundId,
            })
            .eq("email", r.email)
            .in("source", SOURCES);
        }
      }
      // gentle pacing for Resend rate limits
      await new Promise((res) => setTimeout(res, 120));
    }

    return new Response(
      JSON.stringify({
        ok: true,
        total: recipients.length,
        sent,
        failed,
        skipped,
        remaining: Math.max(totalEligible - processed, 0),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("send-webinar-reminder error", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
