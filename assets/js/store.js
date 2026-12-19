/* =========================================================
   شُغل — التخزين المحلي (v2)
   كل حاجة هنا متخزنة في localStorage على الجهاز نفسه:
   - الحساب (اسم + إيميل) وده حساب تجريبي مش تسجيل دخول حقيقي
   - الطلبات المحفوظة والمخفية، مربوطة بالحساب
   - مهارات البروفايل
   ========================================================= */

const Store = (() => {
  const GUEST = 'guest';

  const KEY = {
    user: 'shughl.user.v2',
    saved: (id) => `shughl.saved.v2.${id}`,
    hidden: (id) => `shughl.hidden.v2.${id}`,
    skills: (id) => `shughl.skills.v2.${id}`,
    // مفاتيح النسخة الأولى — بننقلها مرة واحدة عشان اللي اتحفظ قبل كده ما يضيعش
    legacySaved: 'shughl.saved.v1',
    legacyHidden: 'shughl.hidden.v1',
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
      return false; // التخزين متقفل — الشغل هيكمل في الجلسة بس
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

  const user = () => {
    const u = readJSON(KEY.user, null);
    return u && u.email && u.name ? u : null;
  };

  const currentId = () => {
    const u = user();
    return u ? normEmail(u.email) : GUEST;
  };

  const setOf = (key) => {
    const val = readJSON(key, []);
    return new Set(Array.isArray(val) ? val : []);
  };

  const saveSet = (key, set) => writeJSON(key, [...set]);

  /* نقل بيانات النسخة الأولى لجراب الزائر، مرة واحدة بس */
  const migrateLegacy = () => {
    const guestSaved = KEY.saved(GUEST);
    const guestHidden = KEY.hidden(GUEST);
    const legacySaved = readJSON(KEY.legacySaved, null);
    const legacyHidden = readJSON(KEY.legacyHidden, null);

    if (legacySaved && !localStorage.getItem(guestSaved)) saveSet(guestSaved, new Set(legacySaved));
    if (legacyHidden && !localStorage.getItem(guestHidden)) saveSet(guestHidden, new Set(legacyHidden));
  };

  const unionInto = (targetKey, set) => {
    const merged = setOf(targetKey);
    set.forEach((v) => merged.add(v));
    saveSet(targetKey, merged);
  };

  /* ---------- الحساب ---------- */

  const signIn = ({ name, email }) => {
    const account = {
      name: String(name || '').trim(),
      email: String(email || '').trim(),
      at: new Date().toISOString(),
    };
    if (!account.name || !account.email) return null;

    writeJSON(KEY.user, account);

    // اللي اتحفظ قبل تسجيل الدخول (كضيف) بيتنقل للحساب
    const id = normEmail(account.email);
    unionInto(KEY.saved(id), setOf(KEY.saved(GUEST)));
    unionInto(KEY.hidden(id), setOf(KEY.hidden(GUEST)));

    const guestSkills = readJSON(KEY.skills(GUEST), []);
    if (Array.isArray(guestSkills) && guestSkills.length) unionInto(KEY.skills(id), new Set(guestSkills));

    drop(KEY.saved(GUEST));
    drop(KEY.hidden(GUEST));
    drop(KEY.skills(GUEST));

    return account;
  };

  const signOut = () => drop(KEY.user);

  /* ---------- المحفوظ ---------- */

  const saved = () => setOf(KEY.saved(currentId()));
  const isSaved = (id) => saved().has(id);

  const toggleSaved = (id) => {
    const set = saved();
    const on = !set.has(id);
    if (on) set.add(id);
    else set.delete(id);
    saveSet(KEY.saved(currentId()), set);
    return on;
  };

  const unsave = (id) => {
    const set = saved();
    set.delete(id);
    saveSet(KEY.saved(currentId()), set);
  };

  /* ---------- المخفي ---------- */

  const hidden = () => setOf(KEY.hidden(currentId()));

  const hide = (id) => {
    const set = hidden();
    set.add(id);
    saveSet(KEY.hidden(currentId()), set);
  };

  const unhide = (id) => {
    const set = hidden();
    set.delete(id);
    saveSet(KEY.hidden(currentId()), set);
  };

  const clearHidden = () => saveSet(KEY.hidden(currentId()), new Set());

  /* ---------- المهارات ---------- */

  const skills = () => {
    const list = readJSON(KEY.skills(currentId()), null);
    return Array.isArray(list) ? list : DEFAULT_SKILLS.slice();
  };

  const addSkill = (label) => {
    const clean = String(label || '').trim().replace(/\s+/g, ' ').slice(0, 28);
    if (!clean) return false;
    const list = skills();
    if (list.some((s) => s.toLowerCase() === clean.toLowerCase())) return false;
    list.push(clean);
    saveSet(KEY.skills(currentId()), list);
    return true;
  };

  const removeSkill = (label) => {
    const list = skills().filter((s) => s !== label);
    saveSet(KEY.skills(currentId()), list);
  };

  return {
    GUEST,
    DEFAULT_SKILLS,
    user,
    currentId,
    signIn,
    signOut,
    saved,
    isSaved,
    toggleSaved,
    unsave,
    hidden,
    hide,
    unhide,
    clearHidden,
    skills,
    addSkill,
    removeSkill,
    migrateLegacy,
  };
})();

Store.migrateLegacy();
