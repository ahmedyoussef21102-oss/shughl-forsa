/* =========================================================
   شُغل — النسخة الرابعة (v4)
   راوتر بسيط بالـ hash + 4 صفحات:
   #/board  لوحة الطلبات (بحث + فلاتر + حفظ + إخفاء)
   #/job/id تفاصيل الطلب
   #/profile البروفايل (الاسم، المهارات، المحفوظ)
   #/login  حساب جديد / تسجيل دخول (Supabase Auth)

   الطلبات بتيجي من Supabase عن طريق db.js، ولو مش متصل
   بتظهر البيانات التجريبية مع ملاحظة «أوفلاين».
   الحساب حقيقي: إيميل + باسورد، والاسم من public.profiles،
   والمحفوظ من public.saved_jobs.
   ========================================================= */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const fmt = new Intl.NumberFormat('en-US');

/* صيغة الجمع العربي للأعداد الصغيرة: 1 طلب، 2 طلبان، 3-10 طلبات، 11+ طلب */
const plural = (n, one, two, few, many) => {
  const k = Math.abs(n) % 100;
  if (k === 1) return one;
  if (k === 2) return two;
  if (k >= 3 && k <= 10) return few;
  return many;
};

const esc = (str) =>
  String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const toEGP = (amount, currency) => amount * (FX_TO_EGP[currency] ?? 1);

const budgetRangeEGP = (job) => ({
  min: toEGP(job.budget.min, job.budget.currency),
  max: toEGP(job.budget.max, job.budget.currency),
});

const band = (key) => BUDGET_BANDS.find((b) => b.key === key) || BUDGET_BANDS[0];

const budgetMatches = (job, bandKey) => {
  const b = band(bandKey);
  if (b.key === 'all') return true;
  const r = budgetRangeEGP(job);
  return r.min <= b.max && r.max >= b.min;
};

const catLabel = (key) => (CATEGORIES.find((c) => c.key === key) || {}).label || key;

const postedLabel = (hours) => {
  if (hours < 1) return 'النهارده';
  if (hours < 24) return hours === 1 ? 'منذ ساعة' : hours === 2 ? 'منذ ساعتين' : `منذ ${hours} ساعة`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'منذ يوم' : days === 2 ? 'منذ يومين' : `منذ ${days} أيام`;
};

const budgetMain = (job) => {
  const { min, max, currency } = job.budget;
  const cur = CURRENCY_LABEL[currency] || currency;
  return min === max ? `${fmt.format(min)} ${cur}` : `${fmt.format(min)} – ${fmt.format(max)} ${cur}`;
};

const budgetLabel = (job) => {
  const { min, max, currency } = job.budget;
  const cur = CURRENCY_LABEL[currency] || currency;
  const main = min === max ? `${fmt.format(min)} ${cur}` : `${fmt.format(min)} – ${fmt.format(max)} ${cur}`;
  if (currency === 'EGP') return main;
  const lo = Math.round(toEGP(min, currency));
  const hi = Math.round(toEGP(max, currency));
  const approx = lo === hi ? `${fmt.format(lo)} ج.م` : `${fmt.format(lo)} – ${fmt.format(hi)} ج.م`;
  return `${main} <em>≈ ${approx}</em>`;
};

const sourceClass = (source) => ({ 'خمسات': 'khamsat', 'مستقل': 'mostaql', 'تليجرام': 'telegram' }[source] || 'other');

/* شارة «مثال تجريبي» — بتظهر بس على الطلب اللي isDemo بتاعته true */
const demoBadge = (job) => (job.isDemo ? '<span class="demo-badge">مثال تجريبي</span>' : '');

const jobById = (id) => JOBS.find((j) => j.id === id) || null;

/* الطلب بيفتح على موقعه الأصلي بس لو فيه رابط حقيقي */
const hasUrl = (job) => /^https?:\/\//i.test(String(job.url || ''));

const detailsOf = (job) => (typeof JOB_DETAILS !== 'undefined' && JOB_DETAILS[job.id]) || job.desc;

/* ---------- حالة اللوحة ---------- */

const state = {
  q: '',
  category: 'all',
  budget: 'all',
  country: 'all',
  remote: false,
  savedOnly: false,
};

let authMode = 'signup'; // signup | signin
let authBusy = false;

/* ---------- الراوتر ---------- */

function currentRoute() {
  let raw = location.hash.replace(/^#/, '');
  try {
    raw = decodeURIComponent(raw);
  } catch {
    /* لو الترميز بايظ نسيبها زي ما هي */
  }
  raw = raw || '/board';

  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  const seg = path.split('/').filter(Boolean);

  if (seg[0] === 'job' && seg[1]) return { name: 'job', id: seg[1], params };
  if (seg[0] === 'profile') return { name: 'profile', params };
  if (seg[0] === 'login') return { name: 'login', params };
  return { name: 'board', params };
}

const go = (path) => {
  const target = `#${path}`;
  if (location.hash === target) renderRoute();
  else location.hash = target;
};

let urlSync = true;

function boardHash() {
  const p = new URLSearchParams();
  if (state.q.trim()) p.set('q', state.q.trim());
  if (state.category !== 'all') p.set('cat', state.category);
  if (state.country !== 'all') p.set('country', state.country);
  if (state.budget !== 'all') p.set('budget', state.budget);
  if (state.remote) p.set('remote', '1');
  if (state.savedOnly) p.set('saved', '1');
  const qs = p.toString();
  return `/board${qs ? `?${qs}` : ''}`;
}

/* بنحدّث الرابط من غير ما نعمل دخول جديد في الهيستوري.
   لو المتصفح رافض (بيفضل يحصل لما تفتح الملف من الديسكتوب بـ file://)
   بنبطّل مزامنة الرابط، والفلاتر تكمل شغلها عادي. */
function syncHash() {
  if (!urlSync) return;
  const target = `#${boardHash()}`;
  if (location.hash === target) return;
  try {
    history.replaceState(null, '', target);
  } catch {
    urlSync = false;
  }
}

/* ---------- الهيدر ---------- */

function updateHeader() {
  const user = Store.user();
  const savedCount = Store.saved().size;
  const r = currentRoute();

  $('#saved-count').textContent = fmt.format(savedCount);
  $('#saved-toggle').setAttribute('aria-pressed', String(state.savedOnly && r.name === 'board'));
  $('#saved-toggle').classList.toggle('is-on', state.savedOnly && r.name === 'board');
  $('#saved-toggle').setAttribute('href', state.savedOnly && r.name === 'board' ? '#/board' : '#/board?saved=1');

  const account = $('#account');
  if (user) {
    const first = String(user.name || '').split(' ')[0] || 'حسابي';
    $('#account-name').textContent = first;
    $('#avatar').textContent = first.slice(0, 1);
    account.setAttribute('href', '#/profile');
    account.setAttribute('title', `${user.name} — ${user.email}`);
    account.classList.add('is-in');
  } else {
    $('#account-name').textContent = 'تسجيل الدخول';
    $('#avatar').textContent = '؟';
    account.setAttribute('href', '#/login');
    account.setAttribute('title', 'تسجيل دخول أو حساب جديد');
    account.classList.remove('is-in');
  }

  $$('.nav-link').forEach((el) => {
    const target = el.dataset.nav;
    const active = (target === 'board' && r.name === 'board') || (target === 'profile' && r.name === 'profile');
    if (active) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
}

/* ---------- ملاحظة حالة الاتصال بالداتابيز ---------- */

function paintDbNote() {
  const el = $('#db-note');
  if (!el) return;

  const info = Db.info();
  el.hidden = false;

  if (info.state === 'live') {
    el.className = 'db-note is-live';
    el.innerHTML = `<span class="db-dot"></span>متصل بالداتابيز · ${fmt.format(info.count)} ${plural(info.count, 'طلب', 'طلبين', 'طلبات', 'طلب')}`;
    el.title = 'الطلبات بتتقرا من Supabase مباشرة';
    return;
  }

  el.className = 'db-note is-offline';

  if (info.state === 'loading') {
    el.innerHTML = `<span class="db-dot"></span>بيحاول يوصل للداتابيز…`;
    el.title = 'استنى ثانية';
    return;
  }

  el.innerHTML = `<span class="db-dot"></span>أوفلاين`;
  el.title =
    info.state === 'demo'
      ? 'المفتاح في config.js لسه مش متظبط، فبنيظهر البيانات التجريبية'
      : `مش قادر يوصل للداتابيز. اتأكد إن فيه نت وإن المفتاح متلصق صح.\n(تفاصيل: ${info.error || 'سبب غير معروف'})`;
}

/* ---------- التوست ---------- */

let toastTimer;
function toast(message, actionLabel, onAction) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${actionLabel ? `<button class="toast-action" type="button">${esc(actionLabel)}</button>` : ''}`;
  el.classList.add('is-visible');
  if (actionLabel && onAction) {
    el.querySelector('.toast-action').addEventListener('click', () => {
      onAction();
      el.classList.remove('is-visible');
    });
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 5000);
}

/* ---------- عناصر مشتركة ---------- */

const chip = (group, value, label, active) =>
  `<button class="chip${active ? ' is-active' : ''}" type="button" data-group="${group}" data-value="${esc(value)}" aria-pressed="${active}">${esc(label)}</button>`;

const saveButton = (job, extraClass = '') => {
  const on = Store.isSaved(job.id);
  return `<button class="icon-btn save${on ? ' is-on' : ''} ${extraClass}" type="button" data-action="save" data-id="${job.id}"
    aria-pressed="${on}" title="${on ? 'شيل من المحفوظ' : 'احفظ الطلب'}" aria-label="حفظ">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>
  </button>`;
};

const saveWideButton = (job) => {
  const on = Store.isSaved(job.id);
  return `<button class="btn btn-ghost save${on ? ' is-on' : ''}" type="button" data-action="save" data-id="${job.id}"
    aria-pressed="${on}" title="${on ? 'شيل من المحفوظ' : 'احفظ الطلب'}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>
    <span class="btn-label">${on ? 'محفوظ' : 'احفظ الطلب'}</span>
  </button>`;
};

const hideButton = (job) => `
  <button class="icon-btn hide" type="button" data-action="hide" data-id="${job.id}" title="اخفي الطلب" aria-label="إخفاء">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.4 3"/><path d="M6.3 7.9C4.2 9.4 3 12 3 12s4 6 9 6a9 9 0 0 0 3.4-.7"/></svg>
  </button>`;

/* ---------- صفحة اللوحة ---------- */

function applyParams(params) {
  const cat = params.get('cat');
  const country = params.get('country');
  const budget = params.get('budget');
  const q = params.get('q');

  state.category = cat && CATEGORIES.some((c) => c.key === cat) ? cat : 'all';
  state.country = country && COUNTRIES.some((c) => c.key === country) ? country : 'all';
  state.budget = budget && BUDGET_BANDS.some((b) => b.key === budget) ? budget : 'all';
  state.q = q || '';
  state.remote = params.get('remote') === '1';
  state.savedOnly = params.get('saved') === '1';
}

function renderBoard(r) {
  applyParams(r.params);

  $('#view').innerHTML = `
    <section class="hero">
      <h1>طلبات فريلانس من خمسات ومستقل وتليجرام، مفلترة على اللي انت شاطر فيه.</h1>
      <p>الموقع بيجمع الطلبات وبيعرضها في مكان واحد. اضغط على الطلب تشوف تفاصيله، أو «افتح الطلب» وكمّل على الموقع الأصلي.</p>
    </section>

    <section class="filters" id="filters" aria-label="الفلاتر"></section>

    <div class="results-bar">
      <div class="results-left">
        <span id="result-count">…</span>
        <span class="db-note" id="db-note" hidden></span>
      </div>
      <button class="link-btn" type="button" id="reset-hidden" hidden>رجّع الطلبات المخفية (<span id="hidden-count">0</span>)</button>
    </div>

    <section class="grid" id="grid" aria-live="polite"></section>

    <div class="empty" id="empty" hidden>
      <div class="empty-icon">🔍</div>
      <h2>مفيش طلبات مطابقة</h2>
      <p>جرّب تشيل فلتر أو تغيّر كلمة البحث.</p>
      <button class="btn btn-ghost" type="button" id="clear-filters">امسح كل الفلاتر</button>
    </div>
  `;

  renderFilters();
  renderGrid();
  paintDbNote();
}

function renderFilters() {
  const groups = [
    { key: 'category', label: 'المجال', options: CATEGORIES, current: state.category },
    { key: 'budget', label: 'الميزانية', options: BUDGET_BANDS, current: state.budget },
    { key: 'country', label: 'الدولة', options: COUNTRIES, current: state.country },
  ];

  let html = groups
    .map(
      (g) => `
      <div class="filter-group">
        <span class="filter-label">${g.label}</span>
        <div class="chips">${g.options.map((o) => chip(g.key, o.key, o.label, g.current === o.key)).join('')}</div>
      </div>`
    )
    .join('');

  html += `
    <div class="filter-group">
      <span class="filter-label">نوع العمل</span>
      <div class="chips">
        <button class="chip chip-toggle${state.remote ? ' is-active' : ''}" type="button" data-toggle="remote" aria-pressed="${state.remote}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>
          عن بعد فقط
        </button>
      </div>
    </div>`;

  $('#filters').innerHTML = html;
}

function cardHTML(job) {
  return `
  <article class="card" data-id="${job.id}">
    <div class="card-top">
      <div class="card-badges">
        <span class="source source-${sourceClass(job.source)}">${esc(job.source)}</span>
        ${demoBadge(job)}
      </div>
      <span class="posted">${postedLabel(job.postedHours)}</span>
    </div>

    <h3 class="card-title"><a href="#/job/${job.id}">${esc(job.title)}</a></h3>
    <p class="card-desc">${esc(job.desc)}</p>

    <div class="tags">${job.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>

    <div class="card-meta">
      <span class="budget">${budgetLabel(job)}</span>
      <span class="meta-item">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>
        ${esc(COUNTRY_LABEL[job.country])}
      </span>
      <span class="meta-item">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8"/></svg>
        ${job.remote ? 'عن بعد' : 'من المكتب'}
      </span>
    </div>

    <div class="card-actions">
      ${
        hasUrl(job)
          ? `<a class="btn btn-primary" href="${esc(job.url)}" target="_blank" rel="noopener noreferrer">
        افتح الطلب
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/></svg>
      </a>`
          : `<span class="btn btn-primary is-off" aria-disabled="true" title="الطلب ده لسه من غير رابط أصلي">
        الرابط لسه مش متاح
      </span>`
      }
      ${saveButton(job)}
      ${hideButton(job)}
    </div>

    <a class="card-more" href="#/job/${job.id}">
      شوف التفاصيل
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
    </a>
  </article>`;
}

function visibleJobs() {
  const q = state.q.trim().toLowerCase();
  const hidden = Store.hidden();
  const saved = Store.saved();

  return JOBS.filter((job) => {
    if (hidden.has(job.id)) return false;
    if (state.savedOnly && !saved.has(job.id)) return false;
    if (state.category !== 'all' && job.category !== state.category) return false;
    if (state.country !== 'all' && job.country !== state.country) return false;
    if (state.remote && !job.remote) return false;
    if (!budgetMatches(job, state.budget)) return false;

    if (q) {
      const haystack = [job.title, job.desc, job.tags.join(' '), job.source, catLabel(job.category), COUNTRY_LABEL[job.country]]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => a.postedHours - b.postedHours);
}

function renderGrid() {
  const grid = $('#grid');
  if (!grid) return;

  const jobs = visibleJobs();
  const hiddenCount = Store.hidden().size;

  grid.innerHTML = jobs.map(cardHTML).join('');
  $('#empty').hidden = jobs.length > 0;

  const total = JOBS.length - hiddenCount;
  const jobWord = plural(jobs.length, 'طلب', 'طلبين', 'طلبات', 'طلب');
  $('#result-count').innerHTML = jobs.length
    ? `<strong>${fmt.format(jobs.length)}</strong> ${jobWord}${state.savedOnly ? ' محفوظ' : ''} من ${fmt.format(total)} متاح`
    : 'مفيش نتايج';

  $('#hidden-count').textContent = fmt.format(hiddenCount);
  $('#reset-hidden').hidden = hiddenCount === 0;

  $('#saved-count').textContent = fmt.format(Store.saved().size);
  $('#saved-toggle').classList.toggle('is-on', state.savedOnly);
  $('#saved-toggle').setAttribute('aria-pressed', String(state.savedOnly));
  $('#saved-toggle').setAttribute('href', state.savedOnly ? '#/board' : '#/board?saved=1');

  $$('.filter-group .chip').forEach((el) => {
    const group = el.dataset.group;
    if (!group) return;
    const active = state[group] === el.dataset.value;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-pressed', String(active));
  });

  const remoteBtn = $('[data-toggle="remote"]');
  if (remoteBtn) {
    remoteBtn.classList.toggle('is-active', state.remote);
    remoteBtn.setAttribute('aria-pressed', String(state.remote));
  }
}

/* ---------- صفحة تفاصيل الطلب ---------- */

function relatedJobs(job) {
  const same = JOBS.filter((j) => j.id !== job.id && j.category === job.category);
  const others = JOBS.filter((j) => j.id !== job.id && j.category !== job.category);
  return [...same, ...others].slice(0, 3);
}

function renderJob(r) {
  const job = jobById(r.id);

  if (!job) {
    $('#view').innerHTML = `
      <div class="empty">
        <div class="empty-icon">🤔</div>
        <h2>الطلب ده مش موجود</h2>
        <p>ممكن الرابط قديم أو الطلب اتشال من النسخة التجريبية.</p>
        <a class="btn btn-ghost" href="#/board">رجوع للوحة الطلبات</a>
      </div>`;
    return;
  }

  const related = relatedJobs(job);
  const detail = detailsOf(job);

  $('#view').innerHTML = `
    <a class="back-link" href="#/board">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
      رجوع للطلبات
    </a>

    <div class="job-layout">
      <article class="job-main">
        <div class="job-top">
          <div class="card-badges">
            <span class="source source-${sourceClass(job.source)}">${esc(job.source)}</span>
            ${demoBadge(job)}
          </div>
          <span class="posted">${postedLabel(job.postedHours)}</span>
        </div>

        <h1 class="job-title">${esc(job.title)}</h1>

        <div class="tags">${job.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>

        <section class="job-section">
          <h2>وصف الطلب</h2>
          <p class="job-desc">${esc(job.desc)}</p>
          ${detail && detail !== job.desc ? `<p class="job-desc">${esc(detail)}</p>` : ''}
        </section>

        <section class="job-section">
          <h2>المطلوب تسليمه</h2>
          <p class="job-desc muted">التسليم والدفع بيتفقوا بينك وبين صاحب الطلب على الموقع الأصلي. شُغل بيعرض الطلب بس، ومش بيتدخل في الاتفاق.</p>
        </section>

        ${
          job.isDemo
            ? `<div class="notice">${
                hasUrl(job)
                  ? `<strong>مثال تجريبي:</strong> الطلب ده بيانات عرض، ورابطه على شكل روابط خمسات / مستقل / تليجرام الحقيقية، فممكن يفتح صفحة مش موجودة.`
                  : `<strong>مثال تجريبي:</strong> الطلب ده بيانات عرض ولسه متربطش برابطه على الموقع الأصلي.`
              }</div>`
            : hasUrl(job)
              ? ''
              : `<div class="notice"><strong>مفيش رابط أصلي:</strong> الطلب ده لسه متربطش برابطه على الموقع الأصلي.</div>`
        }
      </article>

      <aside class="job-side">
        <div class="panel job-box">
          <div class="job-budget">${budgetLabel(job)}</div>
          <p class="job-budget-note">الميزانية اللي كتبها صاحب الطلب</p>

          <dl class="facts">
            <div class="fact"><dt>المصدر</dt><dd>${esc(job.source)}</dd></div>
            <div class="fact"><dt>الدولة</dt><dd>${esc(COUNTRY_LABEL[job.country])}</dd></div>
            <div class="fact"><dt>نوع العمل</dt><dd>${job.remote ? 'عن بعد' : 'من المكتب'}</dd></div>
            <div class="fact"><dt>المجال</dt><dd>${esc(catLabel(job.category))}</dd></div>
            <div class="fact"><dt>النشر</dt><dd>${postedLabel(job.postedHours)}</dd></div>
          </dl>

          ${
            hasUrl(job)
              ? `<a class="btn btn-primary btn-block" href="${esc(job.url)}" target="_blank" rel="noopener noreferrer">
            افتح الطلب الأصلي
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/></svg>
          </a>`
              : `<span class="btn btn-primary btn-block is-off" aria-disabled="true">الرابط لسه مش متاح</span>`
          }

          <div class="job-actions">
            ${saveWideButton(job)}
            <button class="btn btn-ghost hide" type="button" data-action="hide" data-id="${job.id}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.4 3"/><path d="M6.3 7.9C4.2 9.4 3 12 3 12s4 6 9 6a9 9 0 0 0 3.4-.7"/></svg>
              <span>اخفي</span>
            </button>
          </div>
          <p class="job-actions-hint">${
            Store.isSignedIn() ? 'المحفوظ بيتخزن على حسابك.' : 'الحفظ والإخفاء بيتخزنوا على جهازك — سجّل دخول عشان يتحفظوا على حسابك.'
          }</p>
        </div>
      </aside>
    </div>

    <section class="related">
      <h2 class="section-title">طلبات شبه ده</h2>
      <div class="related-grid">
        ${related
          .map(
            (j) => `
          <a class="related-card" href="#/job/${j.id}">
            <div class="card-badges">
              <span class="source source-${sourceClass(j.source)}">${esc(j.source)}</span>
              ${demoBadge(j)}
            </div>
            <strong>${esc(j.title)}</strong>
            <span class="related-budget">${budgetMain(j)}</span>
          </a>`
          )
          .join('')}
      </div>
    </section>
  `;
}

/* ---------- صفحة البروفايل ---------- */

function renderProfile() {
  const user = Store.user();
  const signedIn = Boolean(user);
  const name = signedIn ? user.name : 'زائر';
  const email = signedIn ? user.email : 'مش مسجل دخول';
  const skills = Store.skills();
  const savedCount = Store.saved().size;

  const notice = signedIn
    ? `<strong>حسابك حقيقي:</strong> الاسم والإيميل محفوظين في قاعدة البيانات، والطلبات اللي بتحفظها بتتخزن على حسابك — هتلاقيها على أي جهاز تدخل منه.`
    : `<strong>انت داخل كضيف:</strong> المحفوظ والمهارات على الجهاز ده بس. اعمل حساب (إيميل + باسورد) عشان يفضلوا معاك على أي جهاز.`;

  $('#view').innerHTML = `
    <div class="page-head">
      <h1>البروفايل</h1>
      <p>اسمك ومهاراتك والطلبات اللي حفظتها.</p>
    </div>

    <div class="notice notice-inline">${notice}</div>

    <section class="panel profile-head">
      <div class="avatar-lg${signedIn ? '' : ' is-guest'}">${esc(String(name).slice(0, 1))}</div>
      <div class="profile-id">
        <h2>${esc(name)}</h2>
        <p class="muted" dir="auto">${esc(email)}</p>
        <div class="profile-stats" id="profile-stats">
          <span><strong id="stat-saved">${fmt.format(savedCount)}</strong> طلب محفوظ</span>
          <span><strong id="stat-skills">${fmt.format(skills.length)}</strong> مهارة</span>
        </div>
      </div>
      <div class="profile-cta">
        ${
          signedIn
            ? `<button class="btn btn-ghost" type="button" data-action="signout">تسجيل خروج</button>`
            : `<a class="btn btn-primary" href="#/login">تسجيل الدخول / حساب جديد</a>`
        }
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>المهارات</h2>
        <span class="muted small">اضغط × تشيل مهارة، أو اكتب مهارة جديدة وضيفها.</span>
      </div>

      <div class="skills" id="skills-box">${skillsHTML(skills)}</div>

      <form class="skill-form" id="skill-form">
        <input class="input" id="skill-input" type="text" placeholder="مثال: Kubernetes، Terraform" maxlength="28" autocomplete="off">
        <button class="btn btn-ghost" type="submit">ضيف مهارة</button>
      </form>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>الطلبات المحفوظة</h2>
        <a class="link-btn" href="#/board">روح للطلبات</a>
      </div>
      <div id="saved-list">${savedListHTML()}</div>
    </section>
  `;
}

function skillsHTML(skills) {
  if (!skills.length) {
    return `<p class="muted small">مفيش مهارات لسه — ضيف أول مهارة من تحت.</p>`;
  }
  return skills
    .map(
      (s) => `
      <span class="skill">
        ${esc(s)}
        <button class="skill-x" type="button" data-action="skill-remove" data-skill="${esc(s)}" aria-label="شيل ${esc(s)}">×</button>
      </span>`
    )
    .join('');
}

function savedListHTML() {
  const saved = Store.saved();
  const jobs = JOBS.filter((j) => saved.has(j.id)).sort((a, b) => a.postedHours - b.postedHours);

  if (!jobs.length) {
    return `<div class="saved-empty">
      <p>مفيش طلبات محفوظة لسه.</p>
      <a class="btn btn-ghost" href="#/board">اتفرج على الطلبات واحفظ اللي يعجبك</a>
    </div>`;
  }

  return `<ul class="saved-list">
    ${jobs
      .map(
        (j) => `
      <li class="saved-row">
        <span class="source source-${sourceClass(j.source)}">${esc(j.source)}</span>
        <a class="saved-title" href="#/job/${j.id}">${esc(j.title)}</a>
        <span class="saved-budget">${budgetMain(j)}</span>
        <span class="saved-country">${esc(COUNTRY_LABEL[j.country])}</span>
        ${
          hasUrl(j)
            ? `<a class="saved-open" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer" title="افتح الطلب الأصلي">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/></svg>
        </a>`
            : `<span class="saved-open is-off" title="الرابط لسه مش متاح"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5"/><path d="M19 5l-8 8"/></svg></span>`
        }
        <button class="icon-btn save is-on" type="button" data-action="unsave" data-id="${j.id}" title="شيل من المحفوظ" aria-label="شيل من المحفوظ">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>
        </button>
      </li>`
      )
      .join('')}
  </ul>`;
}

function refreshProfileBits() {
  const skillsBox = $('#skills-box');
  if (skillsBox) skillsBox.innerHTML = skillsHTML(Store.skills());
  const list = $('#saved-list');
  if (list) list.innerHTML = savedListHTML();
  const statSaved = $('#stat-saved');
  if (statSaved) statSaved.textContent = fmt.format(Store.saved().size);
  const statSkills = $('#stat-skills');
  if (statSkills) statSkills.textContent = fmt.format(Store.skills().length);
  $('#saved-count').textContent = fmt.format(Store.saved().size);
}

/* ---------- صفحة الدخول / الحساب الجديد ---------- */

function renderLogin() {
  const user = Store.user();

  if (user) {
    $('#view').innerHTML = `
      <div class="auth-wrap">
        <div class="panel auth-card">
          <div class="avatar-lg">${esc(String(user.name).slice(0, 1))}</div>
          <h1>انت داخل بالفعل</h1>
          <p class="muted" dir="auto">${esc(user.name)} — ${esc(user.email)}</p>
          <div class="auth-actions">
            <a class="btn btn-primary" href="#/profile">روح للبروفايل</a>
            <button class="btn btn-ghost" type="button" data-action="signout">تسجيل خروج</button>
          </div>
        </div>
      </div>`;
    return;
  }

  const signup = authMode === 'signup';

  $('#view').innerHTML = `
    <div class="auth-wrap">
      <div class="panel auth-card">
        <div class="auth-tabs" role="tablist" aria-label="حساب جديد أو دخول">
          <button class="auth-tab${signup ? ' is-active' : ''}" type="button" role="tab" aria-selected="${signup}"
            data-action="auth-mode" data-mode="signup">حساب جديد</button>
          <button class="auth-tab${signup ? '' : ' is-active'}" type="button" role="tab" aria-selected="${!signup}"
            data-action="auth-mode" data-mode="signin">تسجيل دخول</button>
        </div>

        <h1>${signup ? 'اعمل حساب' : 'تسجيل الدخول'}</h1>
        <p class="muted">${signup ? 'إيميل وباسورد، وبيتحفظ معاك على أي جهاز.' : 'ادخل بإيميلك والباسورد.'}</p>

        ${
          Store.getClient()
            ? ''
            : `<div class="notice notice-inline">الحساب محتاج اتصال بالنت — الموقع شغال كضيف دلوقتي. جرّب تاني بعد شوية.</div>`
        }

        <form id="auth-form" novalidate>
          <label class="field" id="name-field"${signup ? '' : ' hidden'}>
            <span>الاسم</span>
            <input class="input" id="auth-name" type="text" placeholder="أحمد" autocomplete="name" maxlength="40">
          </label>

          <label class="field">
            <span>الإيميل</span>
            <input class="input" id="auth-email" type="email" placeholder="ahmed@example.com" autocomplete="email" dir="ltr" maxlength="80">
          </label>

          <label class="field">
            <span>الباسورد</span>
            <input class="input" id="auth-password" type="password" placeholder="6 حروف أو أرقام على الأقل" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="6">
          </label>

          <p class="form-error" id="auth-error" hidden></p>
          <p class="auth-ok" id="auth-ok" hidden></p>

          <button class="btn btn-primary btn-block" id="auth-submit" type="submit"${authBusy ? ' disabled' : ''}>${
            authBusy ? 'لحظة…' : signup ? 'اعمل الحساب' : 'دخول'
          }</button>
        </form>

        <p class="auth-hint muted small">${
          signup
            ? 'عندك حساب؟ اضغط «تسجيل دخول» فوق.'
            : 'لسه معندكش حساب؟ اضغط «حساب جديد» فوق. وتقدر تستخدم الموقع كضيف من غير حساب.'
        }</p>
      </div>
    </div>`;

  const emailInput = $('#auth-email');
  if (emailInput && !authBusy) emailInput.focus();
}

function showAuthResult(html) {
  const card = $('.auth-card');
  if (!card) return;
  card.innerHTML = html;
}

/* ---------- راوتر العرض ---------- */

const TITLES = {
  board: 'شُغل — كل طلبات الفريلانس في مكان واحد',
  profile: 'البروفايل — شُغل',
  login: 'الحساب — شُغل',
};

function renderRoute() {
  const r = currentRoute();

  if (r.name === 'board') {
    renderBoard(r);
    $('#search').value = state.q;
    document.title = TITLES.board;
  } else if (r.name === 'job') {
    renderJob(r);
    const job = jobById(r.id);
    document.title = job ? `${job.title} — شُغل` : 'الطلب مش موجود — شُغل';
  } else if (r.name === 'profile') {
    renderProfile();
    document.title = TITLES.profile;
  } else {
    renderLogin();
    document.title = TITLES.login;
  }

  updateHeader();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

/* ---------- الأحداث ---------- */

window.addEventListener('hashchange', renderRoute);

$('#search').addEventListener('input', (e) => {
  const value = e.target.value;
  if (currentRoute().name !== 'board') return;
  state.q = value;
  renderGrid();
  syncHash();
});

$('#search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#search').value.trim();
  go(q ? `/board?q=${encodeURIComponent(q)}` : '/board');
});

$('#view').addEventListener('click', async (e) => {
  /* فلاتر اللوحة */
  const toggle = e.target.closest('[data-toggle="remote"]');
  if (toggle) {
    state.remote = !state.remote;
    renderGrid();
    syncHash();
    return;
  }

  const chipEl = e.target.closest('.chip[data-group]');
  if (chipEl) {
    state[chipEl.dataset.group] = chipEl.dataset.value;
    renderGrid();
    syncHash();
    return;
  }

  if (e.target.closest('#reset-hidden')) {
    Store.clearHidden();
    renderGrid();
    toast('رجّعنا كل الطلبات المخفية');
    return;
  }

  if (e.target.closest('#clear-filters')) {
    Object.assign(state, { q: '', category: 'all', budget: 'all', country: 'all', remote: false, savedOnly: false });
    $('#search').value = '';
    renderFilters();
    renderGrid();
    syncHash();
    return;
  }

  /* أزرار الكروت والصفحات */
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;

  if (action === 'auth-mode') {
    authMode = btn.dataset.mode === 'signin' ? 'signin' : 'signup';
    renderLogin();
    return;
  }

  if (action === 'save') {
    const id = btn.dataset.id;
    const job = jobById(id);
    btn.disabled = true;
    const res = await Store.toggleSaved(id, job ? job.dbId : null);
    btn.disabled = false;
    const on = res.on;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? 'شيل من المحفوظ' : 'احفظ الطلب';
    const label = btn.querySelector('.btn-label');
    if (label) label.textContent = on ? 'محفوظ' : 'احفظ الطلب';
    $('#saved-count').textContent = fmt.format(Store.saved().size);
    if (state.savedOnly && currentRoute().name === 'board') renderGrid();
    if (res.mode === 'local' && Store.isSignedIn()) toast('اتحفظ على الجهاز — الطلب ده مش من الداتابيز');
    else toast(on ? 'الطلب اتحفظ' : 'شيلنا الطلب من المحفوظ');
    return;
  }

  if (action === 'hide') {
    const id = btn.dataset.id;
    const job = jobById(id);
    Store.hide(id);
    toast(job ? `اتخفي: ${job.title}` : 'الطلب اتخفي', 'تراجع', () => {
      Store.unhide(id);
      if (currentRoute().name === 'board') renderGrid();
      toast('رجّعنا الطلب');
    });
    if (currentRoute().name === 'board') renderGrid();
    else go('/board');
    return;
  }

  if (action === 'unsave') {
    const id = btn.dataset.id;
    const job = jobById(id);
    await Store.unsave(id, job ? job.dbId : null);
    refreshProfileBits();
    toast('شيلنا الطلب من المحفوظ');
    return;
  }

  if (action === 'skill-remove') {
    await Store.removeSkill(btn.dataset.skill);
    refreshProfileBits();
    return;
  }

  if (action === 'signout') {
    await Store.signOut();
    updateHeader();
    go('/board');
    toast('خرجت من الحساب');
    return;
  }
});

$('#view').addEventListener('submit', async (e) => {
  if (e.target.id === 'skill-form') {
    e.preventDefault();
    const input = $('#skill-input');
    const value = input.value;
    if (!value.trim()) return;
    if (await Store.addSkill(value)) {
      refreshProfileBits();
      input.value = '';
      input.focus();
      toast(`ضفنا: ${value.trim()}`);
    } else {
      toast('المهارة دي موجودة بالفعل');
      input.value = '';
      input.focus();
    }
    return;
  }

  if (e.target.id === 'auth-form') {
    e.preventDefault();
    if (authBusy) return;

    const signup = authMode === 'signup';
    const name = signup ? $('#auth-name').value.trim() : '';
    const email = $('#auth-email').value.trim();
    const password = $('#auth-password').value;
    const errorEl = $('#auth-error');

    const fail = (msg) => {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    };

    if (signup && name.length < 2) return fail('اكتب اسمك (حرفين على الأقل).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('اكتب إيميل صحيح، زي ahmed@example.com.');
    if (password.length < 6) return fail('الباسورد لازم 6 حروف أو أرقام على الأقل.');

    errorEl.hidden = true;
    authBusy = true;
    const submit = $('#auth-submit');
    const original = submit.textContent;
    submit.textContent = 'لحظة…';
    submit.disabled = true;

    const result = signup ? await Store.signUp({ name, email, password }) : await Store.signIn({ email, password });

    authBusy = false;
    // ممكن الصفحة تكون اتعاد رسمها في النص (تغيير حالة الحساب)
    if (submit.isConnected) {
      submit.textContent = original;
      submit.disabled = false;
    }

    if (!result.ok) {
      if (submit.isConnected) fail(result.error || 'حصل خطأ، جرّب تاني.');
      else toast(result.error || 'حصل خطأ، جرّب تاني.');
      return;
    }

    if (result.needsConfirm) {
      showAuthResult(`
        <div class="avatar-lg">✉️</div>
        <h1>بعتنا لك إيميل تأكيد</h1>
        <p class="muted" dir="auto">افتح إيميل <strong>${esc(result.email || email)}</strong>، اضغط لينك التأكيد، وبعدين ارجع سجّل دخول.</p>
        <div class="auth-actions">
          <button class="btn btn-primary" type="button" data-action="auth-mode" data-mode="signin">تمام، سجّل دخول</button>
          <a class="btn btn-ghost" href="#/board">رجوع للطلبات</a>
        </div>
        <p class="auth-hint muted small">لو الإيميل مش في الوارد، بص في Spam.</p>
      `);
      return;
    }

    updateHeader();
    go('/profile');
    toast(`أهلاً ${String(Store.user() ? Store.user().name : name).split(' ')[0]} 👋`);
    return;
  }
});

/* ---------- إقلاع ---------- */

$('#today').textContent = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

if (!location.hash) {
  try {
    history.replaceState(null, '', '#/board');
  } catch {
    location.hash = '#/board';
  }
}

renderRoute();

/* أي تغيير في الحساب (دخول/خروج/تجديد) بيعيد رسم الصفحة */
Store.onChange(() => {
  updateHeader();
  renderRoute();
});

/* نجرّب نجيب الطلبات من الداتابيز، ونجيب الحساب، وبعدين نعيد الرسم */
(async () => {
  await Store.init();
  updateHeader();

  const info = await Db.load();

  if (Store.isSignedIn()) {
    await Store.mergeGuestSaved();
    await Store.reloadSaved();
  }

  if (currentRoute().name === 'board') {
    renderGrid();
    paintDbNote();
    updateHeader();
  } else {
    renderRoute();
  }

  if (info.state === 'offline') paintDbNote();
})();
