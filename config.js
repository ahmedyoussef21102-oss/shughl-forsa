/* =========================================================
   شُغل — إعدادات الاتصال بقاعدة البيانات
   الملف ده فيه حاجتين بس، وهما اللي بتوصل الموقع بـ Supabase.

   الاتنين متلصقين جاهزين، مش محتاج تلمس حاجة.
   لو احتجت تغيّرهم: Supabase → Project Settings → API

   المفتاح بتجيبه من: Supabase → Project Settings → API → anon public
   (ده مفتاح عام مخصص للمتصفح، مش سر، وعادي يبقى في الملف ده)
   ========================================================= */

// 1) رابط المشروع (Project URL)
const SUPABASE_URL = 'https://adxptlghsrlyxhsxxgpi.supabase.co';

// 2) المفتاح العام (anon public) — الصقه بين العلامتين، من غير مسافات زيادة
const SUPABASE_ANON_KEY = 'sb_publishable_Ft2y3hdipl-tKG03uN63VA_yhPqSaSO';
