/* =========================================================
   شُغل — طبقة البيانات (v4)
   بتجيب الطلبات من جدول public.jobs في Supabase.
   لو المفتاح في config.js لسه مش متظبط، أو الاتصال فشل،
   الموقع بيكمل بالبيانات التجريبية اللي في data.js
   (يعني الصفحة عمرها ما تبقى فاضية أو مكسورة).
   العميل نفسه جاي من Store (نفس الاتصال اللي بيستخدمه الحساب).
   ========================================================= */

const Db = (() => {
  const TABLE = 'jobs';

  /* الأعمدة اللي الموقع محتاجها بس */
  const COLUMNS_BASE = [
    'id',
    'external_id',
    'title',
    'description',
    'long_description',
    'category',
    'budget_min',
    'budget_max',
    'currency',
    'country',
    'remote',
    'source',
    'source_url',
    'tags',
    'posted_at',
  ];

  const COLUMNS = [...COLUMNS_BASE, 'is_demo'].join(', ');
  const COLUMNS_NO_DEMO = COLUMNS_BASE.join(', ');

  /* لو سكربت SQL ماتشغّلش لسه، عمود is_demo مش هيكون موجود — بنكمل من غيره
     بدل ما الموقع كله يقع على البيانات الاحتياطية */
  const missingDemoColumn = (err) => {
    const msg = String((err && (err.message || err.details || err.hint)) || err || '');
    return (err && err.code === '42703') || /is_demo/i.test(msg) || /column .* does not exist/i.test(msg);
  };

  const selectJobs = (client, columns, controller) => {
    let query = client
      .from(TABLE)
      .select(columns)
      .eq('is_active', true)
      .order('posted_at', { ascending: false })
      .limit(500);

    if (controller && typeof query.abortSignal === 'function') query = query.abortSignal(controller.signal);
    return query;
  };

  const str = (v) => (typeof v === 'string' ? v.trim() : '');

  /* demo = مفيش مفتاح | loading | live = بيانات الداتابيز | offline = فشل الاتصال */
  const status = { state: 'loading', count: 0, error: '' };

  /* لو النت بطيء أو مقفول، بنستسلم بعد 8 ثواني ونكمل بالبيانات التجريبية */
  const TIMEOUT_MS = 8000;

  const hoursSince = (iso) => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return 0;
    return Math.max(0, Math.round((Date.now() - t) / 36e5));
  };

  /* الرابط بيتقبل بس لو http(s) حقيقي، عشان الـ placeholder ما يبقاش لينك بايظ */
  const cleanUrl = (raw) => {
    const url = str(raw);
    if (!/^https?:\/\//i.test(url)) return '';
    if (/REPLACE_WITH|PLACEHOLDER|example\.com/i.test(url)) return '';
    return url;
  };

  /* is_demo بييجي boolean من الداتابيز، وبنقبل كمان النص 'true' والرقم 1 */
  const truthy = (v) => v === true || v === 1 || v === 'true' || v === '1';

  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  /* صف الداتابيز -> نفس شكل الطلب اللي الواجهة بتفهمه */
  const mapRow = (row) => {
    const min = num(row.budget_min);
    const max = num(row.budget_max);
    const lo = min === null ? (max === null ? 0 : max) : min;
    const hi = max === null ? lo : max;

    return {
      id: String(row.external_id || row.id),
      dbId: String(row.id || ''),
      category: str(row.category) || 'web',
      title: str(row.title),
      desc: str(row.description),
      long: str(row.long_description) || str(row.description),
      tags: Array.isArray(row.tags) ? row.tags.filter(Boolean) : [],
      budget: { min: lo, max: hi, currency: str(row.currency) || 'SAR' },
      country: str(row.country) || 'ANY',
      remote: row.remote !== false,
      source: str(row.source) || 'أخرى',
      url: cleanUrl(row.source_url),
      postedHours: hoursSince(row.posted_at),
      isDemo: truthy(row.is_demo) || truthy(row.isDemo),
    };
  };

  const apply = (rows) => {
    const jobs = rows.map(mapRow).filter((job) => job.title);
    const details = {};
    const index = {};

    jobs.forEach((job) => {
      details[job.id] = job.long;
      if (job.dbId) index[job.dbId] = job.id;
    });

    JOBS = jobs;
    JOB_DETAILS = details;
    if (typeof Store !== 'undefined' && Store.setJobIndex) Store.setJobIndex(index);
    status.count = jobs.length;
    return jobs.length;
  };

  const load = async () => {
    const client = typeof Store !== 'undefined' && Store.getClient ? Store.getClient() : null;

    if (!client) {
      status.state = 'demo';
      status.error = typeof Store !== 'undefined' && Store.error ? Store.error() : '';
      return { ...status };
    }

    status.state = 'loading';

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;

    try {
      let res = await selectJobs(client, COLUMNS, controller);

      /* العمود لسه مش موجود في الداتابيز؟ بنجيب الطلبات من غيره */
      if (res.error && missingDemoColumn(res.error)) {
        res = await selectJobs(client, COLUMNS_NO_DEMO, controller);
      }

      const { data, error } = res;
      if (timer) clearTimeout(timer);

      if (error) throw error;
      if (!Array.isArray(data)) throw new Error('رد غير متوقع من الداتابيز');
      if (!data.length) throw new Error('جدول jobs فاضي');

      apply(data);
      status.state = 'live';
      status.error = '';
      return { ...status };
    } catch (e) {
      if (timer) clearTimeout(timer);
      status.state = 'offline';
      const aborted = e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')));
      status.error = aborted
        ? 'الاتصال أخد وقت طويل'
        : String((e && (e.message || e.error_description || e.details)) || e || 'فشل الاتصال');
      return { ...status };
    }
  };

  const info = () => ({ ...status });

  return { load, info };
})();
