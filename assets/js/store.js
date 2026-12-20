/* =========================================================
   شُغل — التخزين والحساب (v4)
   الحساب بقى حقيقي: Supabase Auth (إيميل + باسورد).
   - تسجيل جديد / دخول / خروج
   - الاسم من جدول public.profiles
   - المحفوظ في public.saved_jobs لما تكون مسجل دخول
   - والمهارات في profiles.skills
   ولو مش مسجل دخول (زائر) أو الداتابيز مش متاحة،
   كل حاجة بتفضل شغالة على localStorage زي v3 بالظبط.
   ========================================================= */

const Store = (() => {
  const GUEST = 'guest';

  const KEY = {
    saved: (id) => `shughl.saved.v2.${id}`,
    hidden: (id) => `shughl.hidden.v2.${id}`,
    skills: (id) => `shughl.skills.v2.${id}`,
    // مفاتيح النسخة الأولى — بننقلها مرة واحدة
    legacySaved: 'shughl.saved.v1',
    legacyHidden: 'shughl.hidden.v1',
    legacyUser: 'shughl.user.v2',
  };

  const DEFAULT_SKILLS = ['DevOps', 'Docker', 'Linux', 'Git', 'GitHub Actions', 'Packet Tracer'];

  const readJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const val = JSON.parse(raw);
      return val === null || val === undefined ? fallback : val;
    } catch {
      return fallback;
    }
  };

  const writeJSON = (key, val) => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch {
      return false;
    }
  };

  const drop = (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  };

  const normEmail = (email) => String(email || '').trim().toLowerCase();

  /* ---------- عميل Supabase ---------- */

  const cfgUrl = () => String(typeof SUPABASE_URL === 'string' ? SUPABASE_URL : '').trim().replace(/\/+$/, '');
  const cfgKey = () => String(typeof SUPABASE_ANON_KEY === 'string' ? SUPABASE_ANON_KEY : '').trim();

  const urlReady = () => /^https?:\/\/[^\s]+$/i.test(cfgUrl());
  const keyReady = () => cfgKey().length >= 30 && !/PASTE|REPLACE|PUT_KEY|هنا/i.test(cfgKey());
  const libReady = () => typeof supabase !== 'undefined' && supabase && typeof supabase.createClient === 'function';

  let client = null;
  let clientError = '';

  const getClient = () => {
    if (client) return client;
    if (!libReady()) {
      clientError = 'مكتبة Supabase مش محمّلة';
      return null;
    }
    if (!urlReady() || !keyReady()) {
      clientError = 'الإعدادات في config.js لسه مش متظبطة';
      return null;
    }
    try {
      client = supabase.createClient(cfgUrl(), cfgKey(), {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      clientError = '';
      return client;
    } catch (e) {
      clientError = String((e && e.message) || e);
      return null;
    }
  };

  /* ---------- حالة الحساب ---------- */

  const auth = {
    ready: false,      // خلصنا قراءة الجلسة الأولى
    session: null,
    user: null,        // { id, name, email, skills }
    error: '',
  };

  let savedSet = new Set();      // معرّفات الطلبات (شكل الواجهة)
  let savedSource = 'local';     // local | server
  let jobIndex = {};             // uuid الداتابيز -> معرّف الواجهة
  let guestSkills = null;        // مهارات الزائر قبل الدخول (لو فيه)

  const currentId = () => (auth.user && auth.user.id ? auth.user.id : GUEST);

  const user = () => auth.user;
  const session = () => auth.session;
  const isSignedIn = () => Boolean(auth.user && auth.session);
  const savedMode = () => savedSource;
  const error = () => auth.error || clientError;

  /* ---------- فهرس الطلبات (عشان نربط المحفوظ بالـ uuid) ---------- */

  /* معرّف الطلب في الواجهة بيختلف قبل/بعد ما الداتابيز تحمّل:
     البيانات التجريبية بتستخدم j01، والداتابيز بتستخدم demo-j01.
     الدالة دي بتوحّد الشكلين عشان المحفوظ ما يضيعش. */
  const canonical = (id) => {
    const values = Object.values(jobIndex);
    if (!values.length) return id;
    if (values.includes(id)) return id;
    const alt = String(id).startsWith('demo-') ? String(id).slice(5) : `demo-${id}`;
    return values.includes(alt) ? alt : id;
  };

  const setJobIndex = (map) => {
    jobIndex = map || {};
    const next = new Set();
    savedSet.forEach((id) => next.add(canonical(id)));
    savedSet = next;
  };

  const uiIdOf = (dbId) => jobIndex[dbId] || null;
  const dbIdOf = (uiId) => {
    const target = canonical(uiId);
    const hit = Object.keys(jobIndex).find((k) => jobIndex[k] === target);
    return hit || null;
  };

  /* ---------- الحفظ المحلي (زائر أو احتياطي) ---------- */

  const localSet = (id) => {
    const val = readJSON(KEY.saved(id), []);
    return new Set(Array.isArray(val) ? val : []);
  };

  const saveLocalSet = (id, set) => writeJSON(KEY.saved(id), [...set]);

  const saved = () => new Set(savedSet);
  const isSaved = (id) => savedSet.has(id);

  const readSavedFromServer = async () => {
    const c = getClient();
    if (!c || !isSignedIn()) return false;
    const { data, error: err } = await c.from('saved_jobs').select('job_id');
    if (err) {
      auth.error = String(err.message || err);
      return false;
    }
    const ids = new Set();
    (data || []).forEach((row) => {
      const ui = uiIdOf(row.job_id);
      if (ui) ids.add(ui);
    });
    savedSet = ids;
    savedSource = 'server';
    return true;
  };

  /* المحفوظ: بيرجع { on, mode } — mode = server | local */
  const toggleSaved = async (uiId, dbId) => {
    const on = !savedSet.has(uiId);
    const c = getClient();
    const canServer = Boolean(c && isSignedIn() && (dbId || dbIdOf(uiId)));

    if (on) savedSet.add(uiId);
    else savedSet.delete(uiId);

    if (canServer) {
      const jobId = dbId || dbIdOf(uiId);
      try {
        if (on) {
          const { error: err } = await c
            .from('saved_jobs')
            .upsert({ user_id: auth.user.id, job_id: jobId }, { onConflict: 'user_id,job_id', ignoreDuplicates: true });
          if (err) throw err;
        } else {
          const { error: err } = await c.from('saved_jobs').delete().eq('user_id', auth.user.id).eq('job_id', jobId);
          if (err) throw err;
        }
        savedSource = 'server';
        return { on, mode: 'server' };
      } catch (e) {
        auth.error = String((e && e.message) || e);
        // لو السيرفر رفض، بنكمل محليًا عشان الزرار ما يعلّقش
      }
    }

    const local = localSet(currentId());
    if (on) local.add(uiId);
    else local.delete(uiId);
    saveLocalSet(currentId(), local);
    savedSource = savedSource === 'server' ? 'server' : 'local';
    return { on, mode: 'local' };
  };

  const unsave = async (uiId, dbId) => {
    if (!savedSet.has(uiId)) return { on: false, mode: savedSource };
    return toggleSaved(uiId, dbId);
  };

  /* اللي اتحفظ كضيف بيتنقل للحساب أول ما يسجل دخول */
  const mergeGuestSaved = async () => {
    const c = getClient();
    if (!c || !isSignedIn()) return 0;
    const guest = localSet(GUEST);
    if (!guest.size) return 0;
    // لو الداتابيز لسه ما حمّلتش، مش بنقدر نربط الطلبات بالـ uuid — بنستنى
    if (!Object.keys(jobIndex).length) return 0;

    const rows = [];
    guest.forEach((uiId) => {
      const dbId = dbIdOf(canonical(uiId));
      if (dbId) rows.push({ user_id: auth.user.id, job_id: dbId });
    });

    let moved = 0;
    if (rows.length) {
      const { error: err } = await c
        .from('saved_jobs')
        .upsert(rows, { onConflict: 'user_id,job_id', ignoreDuplicates: true });
      if (!err) moved = rows.length;
    }

    drop(KEY.saved(GUEST));
    drop(KEY.hidden(GUEST));
    drop(KEY.skills(GUEST));
    await readSavedFromServer();
    return moved;
  };

  /* ---------- المخفي (على الجهاز زي v3) ---------- */

  const hidden = () => {
    const val = readJSON(KEY.hidden(currentId()), []);
    return new Set(Array.isArray(val) ? val : []);
  };

  const hide = (id) => {
    const set = hidden();
    set.add(id);
    writeJSON(KEY.hidden(currentId()), [...set]);
  };

  const unhide = (id) => {
    const set = hidden();
    set.delete(id);
    writeJSON(KEY.hidden(currentId()), [...set]);
  };

  const clearHidden = () => writeJSON(KEY.hidden(currentId()), []);

  /* ---------- المهارات ---------- */

  const cleanSkill = (label) => String(label || '').trim().replace(/\s+/g, ' ').slice(0, 28);

  const localSkills = () => {
    const list = readJSON(KEY.skills(currentId()), null);
    return Array.isArray(list) ? list : DEFAULT_SKILLS.slice();
  };

  const skills = () => {
    if (isSignedIn() && auth.user && Array.isArray(auth.user.skills)) return auth.user.skills.slice();
    return localSkills();
  };

  const writeSkills = async (list) => {
    if (isSignedIn() && auth.user) {
      auth.user.skills = list;
      const c = getClient();
      if (c) {
        const { error: err } = await c.from('profiles').update({ skills: list }).eq('id', auth.user.id);
        if (err) auth.error = String(err.message || err);
        return !err;
      }
    }
    writeJSON(KEY.skills(currentId()), list);
    return true;
  };

  const addSkill = async (label) => {
    const clean = cleanSkill(label);
    if (!clean) return false;
    const list = skills();
    if (list.some((s) => s.toLowerCase() === clean.toLowerCase())) return false;
    list.push(clean);
    await writeSkills(list);
    return true;
  };

  const removeSkill = async (label) => {
    await writeSkills(skills().filter((s) => s !== label));
    return true;
  };

  /* ---------- البروفايل ---------- */

  const loadProfile = async () => {
    const c = getClient();
    if (!c || !auth.session) return;
    const uid = auth.session.user.id;
    const { data, error: err } = await c
      .from('profiles')
      .select('display_name, skills')
      .eq('id', uid)
      .maybeSingle();

    const meta = (auth.session.user.user_metadata || {});
    const email = auth.session.user.email || '';
    const fallbackName = String(meta.display_name || email.split('@')[0] || 'مستخدم').trim();

    if (err) auth.error = String(err.message || err);

    auth.user = {
      id: uid,
      email,
      name: String((data && data.display_name) || fallbackName).trim() || fallbackName,
      skills: data && Array.isArray(data.skills) ? data.skills : null,
    };
  };

  const setSession = async (sess) => {
    auth.session = sess || null;
    if (!sess) {
      auth.user = null;
      savedSet = localSet(GUEST);
      savedSource = 'local';
      return;
    }
    await loadProfile();
    savedSet = new Set();
    savedSource = 'server';
    const moved = await mergeGuestSaved();
    if (!moved) await readSavedFromServer();
  };

  /* ---------- تسجيل / دخول / خروج ---------- */

  const mapError = (message) => {
    const m = String(message || '').toLowerCase();
    if (m.includes('invalid login credentials')) return 'الإيميل أو الباسورد غلط.';
    if (m.includes('email not confirmed')) return 'لازم تأكد الإيميل الأول — افتح اللينك اللي بعتناه على إيميلك.';
    if (m.includes('user already registered')) return 'الإيميل ده متسجل قبل كده — جرّب تسجيل الدخول.';
    if (m.includes('password should be at least') || m.includes('weak password') || m.includes('password'))
      return 'الباسورد لازم 6 حروف أو أرقام على الأقل.';
    if (m.includes('email_address_invalid') || m.includes('invalid email') || m.includes('unable to validate email'))
      return 'الإيميل ده مش مقبول — جرّب إيميل تاني.';
    if (m.includes('over_email_send_rate_limit') || m.includes('rate limit') || m.includes('too many'))
      return 'بعتنا إيميلات كتير في وقت قصير — استنى دقيقة وجرّب تاني.';
    if (m.includes('signups not allowed') || m.includes('signup_disabled')) return 'التسجيل مقفول في المشروع دلوقتي.';
    if (m.includes('failed to fetch') || m.includes('networkerror')) return 'مفيش اتصال بالنت — جرّب تاني.';
    return String(message || 'حصل خطأ، جرّب تاني.');
  };

  const redirectTo = () => {
    try {
      return `${location.origin}${location.pathname}`;
    } catch {
      return undefined;
    }
  };

  const signUp = async ({ name, email, password }) => {
    const c = getClient();
    if (!c) return { ok: false, error: error() || 'الداتابيز مش متاحة دلوقتي.' };

    const { data, error: err } = await c.auth.signUp({
      email: String(email || '').trim(),
      password: String(password || ''),
      options: {
        data: { display_name: String(name || '').trim() },
        emailRedirectTo: redirectTo(),
      },
    });

    if (err) return { ok: false, error: mapError(err.message || err.error_description || err) };

    if (data && data.session) {
      await setSession(data.session);
      return { ok: true, signedIn: true };
    }
    // مفيش جلسة: المشروع بيطلب تأكيد الإيميل
    return { ok: true, signedIn: false, needsConfirm: true, email: String(email || '').trim() };
  };

  const signIn = async ({ email, password }) => {
    const c = getClient();
    if (!c) return { ok: false, error: error() || 'الداتابيز مش متاحة دلوقتي.' };

    const { data, error: err } = await c.auth.signInWithPassword({
      email: String(email || '').trim(),
      password: String(password || ''),
    });

    if (err) return { ok: false, error: mapError(err.message || err.error_description || err) };
    await setSession(data.session);
    return { ok: true, signedIn: true };
  };

  const signOut = async () => {
    const c = getClient();
    if (c) {
      try {
        await c.auth.signOut();
      } catch {
        /* ignore */
      }
    }
    await setSession(null);
    return true;
  };

  /* ---------- إقلاع ---------- */

  const init = async () => {
    const c = getClient();
    if (!c) {
      auth.ready = true;
      savedSet = localSet(GUEST);
      savedSource = 'local';
      return { signedIn: false, ready: false, error: error() };
    }

    try {
      const { data } = await c.auth.getSession();
      await setSession(data && data.session ? data.session : null);
    } catch (e) {
      auth.error = String((e && e.message) || e);
      savedSet = localSet(GUEST);
    }

    auth.ready = true;

    // أي تغيير في الحساب (دخول/خروج/تجديد) بيحدّث الحالة
    c.auth.onAuthStateChange((event, sess) => {
      if (event === 'INITIAL_SESSION') return;
      setTimeout(async () => {
        await setSession(sess);
        if (typeof authListener === 'function') authListener(event);
      }, 0);
    });

    return { signedIn: isSignedIn(), ready: true, error: auth.error };
  };

  let authListener = null;
  const onChange = (fn) => {
    authListener = fn;
  };

  /* ---------- نقل بيانات النسخة الأولى ---------- */

  const migrateLegacy = () => {
    const guestSaved = KEY.saved(GUEST);
    const guestHidden = KEY.hidden(GUEST);
    const legacySaved = readJSON(KEY.legacySaved, null);
    const legacyHidden = readJSON(KEY.legacyHidden, null);

    if (legacySaved && !localStorage.getItem(guestSaved)) saveLocalSet(GUEST, new Set(legacySaved));
    if (legacyHidden && !localStorage.getItem(guestHidden)) writeJSON(guestHidden, legacyHidden);
    drop(KEY.legacyUser); // الحساب التجريبي القديم اتشال
  };

  savedSet = localSet(GUEST);

  return {
    GUEST,
    DEFAULT_SKILLS,
    getClient,
    init,
    onChange,
    user,
    session,
    isSignedIn,
    error,
    savedMode,
    setJobIndex,
    saved,
    isSaved,
    toggleSaved,
    unsave,
    mergeGuestSaved,
    reloadSaved: () => readSavedFromServer(),
    hidden,
    hide,
    unhide,
    clearHidden,
    skills,
    addSkill,
    removeSkill,
    signUp,
    signIn,
    signOut,
    migrateLegacy,
    ready: () => auth.ready,
  };
})();

Store.migrateLegacy();
